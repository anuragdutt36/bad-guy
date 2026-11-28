# Architecture & System Workflows

This document details the internal architecture of **BADGUY.BOT**, covering data schemas, authentication, the Baileys WhatsApp engine, the 30-day escalation matrix, and frontend state management.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    U[User / Payer Browser] -->|Google OAuth + JWT| FE[React + Vite Frontend]
    D[Debtor Browser] -->|/pay/:billId/:debtorId| FE
    FE -->|REST API /api/*| BE[Express Backend]
    BE -->|Mongoose| DB[(MongoDB Atlas / memoryDb fallback)]
    CRON[node-cron 10:00 IST] -->|runDailyEscalationBatch| BE
    BE -->|Baileys WebSocket| WA[WhatsApp Network]
    WA -->|Inbound Replies PAID / CONFIRM / REJECT| BE
    WA -->|Outbound Notices & OTPs| D
    WA -->|Payment Claim Alerts| U
```

---

## 2. Database Schemas & Persistence

### `User` Model (`backend/models/User.js`)

| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `googleId` | `String` | Required, unique, indexed |
| `name` | `String` | Required |
| `email` | `String` | Required |
| `avatar` | `String` | Profile picture URL |
| `defaultUpiId` | `String` | Default receiving VPA (`id@bank`) |
| `phone` | `String` | 10-digit Indian mobile number (last 10 digits), indexed |
| `isPhoneVerified` | `Boolean` | Set to `true` after WhatsApp OTP verification |
| `otpCode` | `String` | Temporary 6-digit numeric OTP |
| `otpExpiresAt` | `Date` | OTP expiry timestamp (10 minutes from generation) |
| `createdAt` | `Date` | Defaults to `Date.now` |

### `Bill` & `Debtor` Models (`backend/models/Bill.js`)

A `Bill` document embeds an array of `debtorSchema` subdocuments:

| Bill Field | Type | Notes |
| :--- | :--- | :--- |
| `userId` | `ObjectId` | Reference to `User` (bill creator), indexed |
| `payerName` | `String` | Display name of the person who paid |
| `payerPhone` | `String` | Payer's phone number (used to send WhatsApp alerts when a debtor claims payment) |
| `upiId` | `String` | Receiving UPI VPA embedded in `upi://pay` links |
| `title` | `String` | Expense title (stored uppercased on creation) |
| `totalAmount` | `Number` | Total bill amount in INR |
| `payerCountIncluded` | `Boolean` | Whether the payer was included in the equal split divisor |
| `settlementMode` | `String` | `'whatsapp_reply'` (default) or `'website_login'` |
| `createdAt` | `Date` | Defaults to `Date.now` |
| `debtors` | `[debtorSchema]` | Embedded list of debtors |

Each embedded debtor contains:
- `name` (`String`), `phone` (`String`), `amount` (`Number`)
- `status`: `'unpaid'` | `'claimed_paid'` | `'paid'`
- `daysPending` (`Number`, defaults to `1`)
- `lastNotifiedAt` (`Date`)
- `utrNote` (`String`, stores UTR/reference notes or automated audit trail messages)

### MongoDB Connection & In-Memory Fallback

On startup, `connectToMongo()` in `backend/server.js`:
1. Connects to `process.env.MONGODB_URI` (database name `settle_os`) if provided and non-placeholder.
2. Otherwise attempts `mongodb://127.0.0.1:27017/settle_os` with a 2-second timeout.
3. If both fail, sets `isMongoConnected = false` and stores users and bills in `memoryDb` (`Map` instances). Data in `memoryDb` does not persist across process restarts.

---

## 3. Authentication & Phone Verification Flow

1. **Google Sign-In (`LoginScreen.jsx` → `POST /api/auth/google`)**:
   - The frontend uses `useGoogleLogin` (`@react-oauth/google`), fetches the user profile from `https://www.googleapis.com/oauth2/v3/userinfo`, and posts `{ isDemo: false, demoUser: { sub, email, name, picture } }` to `POST /api/auth/google`.
   - When `credential` is provided and `GOOGLE_CLIENT_ID` is configured, the backend verifies the ID token via `OAuth2Client.verifyIdToken` (with `jwt.decode` fallback).
   - The backend upserts the `User` record and returns a 7-day JWT signed with `JWT_SECRET`.
2. **WhatsApp OTP Verification (`PhoneVerificationModal.jsx`)**:
   - If `user.isPhoneVerified` is `false` or `user.phone` is empty, `AuthenticatedApp` forces the verification modal open.
   - `POST /api/auth/send-whatsapp-otp` validates that the 10-digit number is not already verified by another user, generates a 6-digit OTP valid for 10 minutes, and sends it via the Baileys WhatsApp bot (`+91<phone>`).
   - `POST /api/auth/verify-whatsapp-otp` validates the code and expiry, sets `isPhoneVerified = true`, persists `phone` and optional `defaultUpiId`, and returns a refreshed JWT.
3. **Cross-User Ledger Sync (`GET /api/bills/my-ledger`)**:
   - Returns `owedToMe` (bills where `bill.userId === req.user.id`) and `iOwe` (bills created by other users where any debtor's last 10 phone digits match the current user's verified phone).

---

## 4. Bill Lifecycle & Settlement State Machine

```mermaid
stateDiagram-v2
    [*] --> unpaid: Bill Created (Day 1 notice sent)
    unpaid --> claimed_paid: Debtor replies PAID (if whatsapp_reply)\nOR submits on web portal / dashboard
    claimed_paid --> paid: Payer clicks CONFIRM\nOR replies CONFIRM / YES on WhatsApp
    claimed_paid --> unpaid: Payer clicks REJECT\nOR replies REJECT / NO on WhatsApp
    paid --> [*]: Reminders permanently stopped
```

### Settlement Mode Enforcement
- **`whatsapp_reply`**: WhatsApp reminders include both a `upi://pay?...` deep link and the `/pay/:billId/:debtorId` URL, plus instructions to reply `PAID`.
- **`website_login`**: WhatsApp reminders omit the `PAID` reply shortcut and direct the debtor to `/pay/:billId/:debtorId`. If a debtor still replies `PAID` on WhatsApp, the bot intercepts it and responds with the portal link without changing status to `claimed_paid`.

---

## 5. Automated Escalation & Baileys WhatsApp Engine

### 30-Day Escalation Matrix (`buildEscalationMessage`)
- **Templates for Days 1–30**: Every day has a dedicated header and escalating copy (from courteous split notice on Day 1, to 1-week/2-week/3-week/4-week overdue warnings, to `30 DAYS OVERDUE — MONTHLY DEFAULT` on Day 30, plus a `CRITICAL OVERDUE (DAY N)` fallback for Day 31+).
- **Formatting**: Amounts are formatted with `toLocaleString("en-IN")` so WhatsApp does not auto-link 4-digit numbers as clickable phone numbers.
- **Scheduler**: `cron.schedule('0 10 * * *', runDailyEscalationBatch, { timezone: 'Asia/Kolkata' })` increments `daysPending` and notifies every debtor with `status === 'unpaid'`.

### Baileys Bot & Inbound Message Engine (`startWhatsAppBot`)
- Uses `@whiskeysockets/baileys` (`useMultiFileAuthState` in `backend/baileys_auth_info`).
- Automatically reconnects on non-`loggedOut` disconnects after 3 seconds.
- Unwraps `ephemeralMessage`, `viewOnceMessage`, `viewOnceMessageV2`, `documentWithCaptionMessage`, button replies, and list responses.
- **Phone / LID Resolution**: Resolves incoming JIDs (including `@lid` privacy IDs) to 10-digit Indian phone numbers using:
  1. `jidToPhoneCache` (populated whenever the bot dispatches an outbound message).
  2. `sock.signalRepository.lidMapping.getPNForLID(remoteJid)`.
  3. Digits extracted from `@s.whatsapp.net` or non-LID JIDs.
- **Inbound Routing**:
  - **Payer Confirmation (`CONFIRM` / `YES` / `REJECT` / `NO`)**: Matches `bill.payerPhone` against `senderPhone` for bills with `'claimed_paid'` debtors (optionally matching debtor name in the message text), updates status, and notifies both payer and debtor.
  - **Debtor Payment Claim (`PAID` / `DONE` / `SENT` / `SETTLED` / `PAYMENT COMPLETED` / `PAYMENT DONE`)**: Matches `debtor.phone` against `senderPhone` for `'unpaid'` debtors, updates status to `'claimed_paid'` (unless `website_login` mode), replies to the debtor, and alerts `bill.payerPhone` with `CONFIRM <Name>` / `REJECT <Name>` instructions.

---

## 6. Frontend Architecture

- **Routing (`frontend/src/App.jsx`)**: Uses `window.location.pathname` directly (no React Router dependency). Paths starting with `/pay/:billId/:debtorId` render `PublicPaymentPage` without authentication; all other paths render `AuthenticatedApp`.
- **API Configuration (`frontend/src/api.js`)**: Uses `VITE_API_URL` in production (appending `/api` if missing) and falls back to `/api` in local development (proxied by `vite.config.js` to `http://localhost:4000`).
- **Known Unwired / Legacy Pieces**:
  - `sendTestMessageApi` (`POST /api/test-message`) and `addContactApi` (`POST /api/contacts`) in `frontend/src/api.js` do not have corresponding endpoints in `backend/server.js`; contacts added in `NewBillTab` remain in React state for the current session.
  - `frontend/src/components/ProfileSetupModal.jsx` and `emailTransporter` (`nodemailer`) in `backend/server.js` are currently unused.
