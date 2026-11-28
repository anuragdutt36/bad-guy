# REST API, Admin & Bot Reference

Base URL:
- **Local Development**: `http://localhost:4000` (proxied from frontend via `/api`)
- **Production**: Your deployed backend URL (e.g., `https://<service>.onrender.com`)

Protected routes require an `Authorization: Bearer <token>` header containing the JWT issued by `POST /api/auth/google` or `POST /api/auth/verify-whatsapp-otp`.

---

## 1. Health & Bot Diagnostics

### `GET /health` & `GET /api/health`
Public health check endpoint used by Render and uptime monitors.

**Response (`200 OK`)**
```json
{
  "status": "ok",
  "service": "badguy-bot-backend",
  "timestamp": "2026-11-28T16:15:00.000Z",
  "uptimeSeconds": 1240,
  "isMongoConnected": true,
  "isBotReady": true
}
```

### `GET /api/auth/bot-health`
Returns a minimal WhatsApp connection boolean.

**Response (`200 OK`)**
```json
{ "whatsappOnline": true }
```

### `GET /api/bot/status`
Returns live Baileys socket status and QR code data URL (when awaiting scan).

**Response (`200 OK`)**
```json
{
  "connected": false,
  "status": "AWAITING_ADMIN_SCAN",
  "qrDataUrl": "data:image/png;base64,...",
  "botNumber": "919876543210",
  "logs": []
}
```

### `GET /admin/qr` & `GET /admin/restart-bot`
- `GET /admin/qr`: Renders an auto-refreshing HTML page displaying bot status, recent logs, and the scannable WhatsApp QR code.
- `GET /admin/restart-bot`: Ends the current Baileys socket, restarts `startWhatsAppBot()`, and redirects to `/admin/qr`.

---

## 2. Authentication & User Profile

### `POST /api/auth/google`
Authenticates a user via Google OAuth and returns a 7-day JWT.

**Request Body**
```json
{
  "credential": "<optional Google ID token>",
  "isDemo": false,
  "demoUser": {
    "sub": "1092837465...",
    "email": "user@example.com",
    "name": "Anurag Dutt",
    "picture": "https://..."
  }
}
```

**Response (`200 OK`)**
```json
{
  "success": true,
  "token": "<jwt>",
  "user": {
    "id": "66f...",
    "sub": "1092837465...",
    "name": "Anurag Dutt",
    "email": "user@example.com",
    "avatar": "https://...",
    "phone": "9876543210",
    "isPhoneVerified": true,
    "defaultUpiId": "anurag@okhdfcbank"
  }
}
```

### `GET /api/auth/me` *(Auth Required)*
Returns the current authenticated user's latest profile from MongoDB (or `memoryDb`).

### `PATCH /api/auth/profile` & `PUT /api/user/profile` *(Auth Required)*
Updates `defaultUpiId`, `name`, and/or `phone` (normalized to last 10 digits).

**Request Body**
```json
{
  "name": "Anurag Dutt",
  "phone": "9876543210",
  "defaultUpiId": "anurag@okhdfcbank"
}
```

### `POST /api/auth/send-whatsapp-otp` *(Auth Required)*
Generates a 6-digit OTP (valid 10 minutes) and dispatches it via WhatsApp to `+91<phone>`.

**Request Body**
```json
{
  "phone": "9876543210",
  "defaultUpiId": "anurag@okhdfcbank"
}
```

**Errors**
- `400`: Invalid 10-digit phone number or number already linked to another verified account.
- `503`: WhatsApp bot is not ready yet.

### `POST /api/auth/verify-whatsapp-otp` *(Auth Required)*
Verifies the 6-digit OTP, marks `isPhoneVerified: true`, saves `phone` and optional `defaultUpiId`, and issues a refreshed JWT.

**Request Body**
```json
{
  "phone": "9876543210",
  "otpCode": "123456",
  "defaultUpiId": "anurag@okhdfcbank"
}
```

---

## 3. Bills & Ledger

### `GET /api/bills/my-ledger` *(Auth Required)*
Returns both bills created by the user (`owedToMe`) and bills created by others where the user's verified 10-digit phone appears as a debtor (`iOwe`).

**Response (`200 OK`)**
```json
{
  "success": true,
  "owedToMe": [
    {
      "id": "66f...",
      "title": "OCTOBER WIFI",
      "totalAmount": 1800,
      "payerName": "Anurag Dutt",
      "payerPhone": "9876543210",
      "upiId": "anurag@okhdfcbank",
      "createdAt": "17 OCT 2026",
      "settlementMode": "whatsapp_reply",
      "debtors": [
        {
          "id": "66f...",
          "name": "Harsh",
          "phone": "+91 9876511223",
          "amount": 600,
          "status": "unpaid",
          "daysPending": 1,
          "lastNotifiedAt": "2026-10-17T10:00:00.000Z",
          "utrNote": ""
        }
      ]
    }
  ],
  "iOwe": [
    {
      "id": "66e...",
      "title": "DINNER SPLIT",
      "totalAmount": 1200,
      "payerName": "Rohan",
      "payerPhone": "9988776655",
      "upiId": "rohan@ybl",
      "createdAt": "16 OCT 2026",
      "settlementMode": "whatsapp_reply",
      "myDebt": {
        "id": "66e...",
        "name": "Anurag",
        "phone": "9876543210",
        "amount": 400,
        "status": "unpaid",
        "daysPending": 2,
        "utrNote": ""
      }
    }
  ],
  "bills": [],
  "payerProfile": {
    "name": "Anurag Dutt",
    "email": "user@example.com",
    "phone": "9876543210",
    "upiId": "anurag@okhdfcbank"
  }
}
```

### `GET /api/bills` *(Auth Required)*
Backwards-compatible endpoint returning `{ success: true, bills: [...] }` for bills owned by the authenticated user.

### `POST /api/bills` *(Auth Required)*
Creates a new bill, saves updated `upiId` / `payerPhone` to the user profile if provided, and immediately sends Day 1 WhatsApp notifications to every debtor.

**Request Body**
```json
{
  "title": "October Wi-Fi",
  "totalAmount": 1800,
  "upiId": "anurag@okhdfcbank",
  "payerName": "Anurag Dutt",
  "payerPhone": "9876543210",
  "includeSelfInSplit": true,
  "settlementMode": "whatsapp_reply",
  "debtors": [
    { "name": "Harsh", "phone": "+91 9876511223", "amount": 600, "daysPending": 1 }
  ]
}
```

### `POST /api/nudge` & `POST /api/bills/:billId/nudge/:debtorId` *(Auth Required)*
Immediately sends a WhatsApp reminder for the specified debtor (`billId`, `debtorId`) and updates `lastNotifiedAt`. Owner-scoped.

### `PATCH /api/bills/:billId/debtors/:debtorId` *(Auth Required)*
Updates a debtor's `status` (`unpaid`/`settled`/`paid`/`claimed_paid`/`waiting_confirmation`), `daysPending`, or `utrNote`. Owner-scoped.

### `PATCH /api/bills/:billId/debtors/:debtorId/claim-paid` *(Auth Required)*
Used by a debtor logged into the web dashboard (`PAYABLES`) to mark their share as `claimed_paid` and send a WhatsApp alert to `bill.payerPhone`.

### `DELETE /api/bills/:billId` *(Auth Required)*
Deletes an entire bill owned by the authenticated user.

### `DELETE /api/bills/:billId/debtors/:debtorId` *(Auth Required)*
Removes a single debtor subdocument from a bill owned by the authenticated user.

---

## 4. Cron Trigger

### `POST /api/cron/run-now` *(Auth Required)*
Manually executes `runDailyEscalationBatch()`, incrementing `daysPending` and dispatching WhatsApp reminders for all `unpaid` debtors across all bills.

**Response (`200 OK`)**
```json
{
  "success": true,
  "dispatchedCount": 4
}
```

---

## 5. Public Payment Portal Endpoints (No Auth)

### `GET /api/public/bills/:billId/debtors/:debtorId`
Returns sanitized bill and debtor details for rendering the public thermal receipt at `/pay/:billId/:debtorId`.

### `POST /api/public/bills/:billId/debtors/:debtorId/mark-paid`
Marks the debtor's status as `claimed_paid` with an optional `utrNote`.

**Request Body**
```json
{
  "utrNote": "UTR 429100112233"
}
```

---

## 6. Inbound WhatsApp Chat Commands

Handled automatically by the Baileys `messages.upsert` listener in `backend/server.js`:

| Sender Role | Recognized Keywords (Case-Insensitive) | Behavior |
| :--- | :--- | :--- |
| **Debtor** | Contains `PAID`, `DONE`, `SENT`, `SETTLED`, `PAYMENT COMPLETED`, `PAYMENT DONE` | If `settlementMode === 'website_login'`, replies with the `/pay/:billId/:debtorId` link. Otherwise marks first matching `'unpaid'` debt as `'claimed_paid'`, pauses reminders, and notifies `bill.payerPhone`. |
| **Payer** | Starts with `CONFIRM`, `YES` | Matches `bill.payerPhone` and marks matching `'claimed_paid'` debtor (by name if included, otherwise first `'claimed_paid'`) as `'paid'`. Notifies both payer and debtor. |
| **Payer** | Starts with `REJECT`, `NO` | Matches `bill.payerPhone` and reverts matching `'claimed_paid'` debtor back to `'unpaid'`, resuming daily reminders. Notifies both payer and debtor. |
