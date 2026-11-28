# BADGUY.BOT (`BADGUY.`)

**Automated Hostel & Roommate Bill Chaser, 1-Tap UPI Split & WhatsApp Escalation Engine.**

BADGUY.BOT acts as an autonomous, neutral third-party debt enforcer for roommates, hostels, flats, and group expenses. It splits bills, sends thermal-receipt-style payment notices with pre-filled `upi://pay` deep links over WhatsApp, runs a 30-day escalating reminder schedule at **10:00 AM IST**, and supports two-way WhatsApp reply settlement (`PAID`, `CONFIRM`, `REJECT`) as well as a zero-login public payment receipt page.

---

## Documentation Index

- **[System Architecture & Workflows](docs/ARCHITECTURE.md)** — Data models, authentication & WhatsApp OTP flow, Baileys bot reply engine, 30-day escalation matrix, and frontend structure.
- **[REST API & Bot Reference](docs/API.md)** — Complete endpoint specifications, request/response payloads, admin QR routes, and WhatsApp chat commands.

---

## Key Features

- **Google OAuth 2.0 + WhatsApp OTP Verification**: Users sign in with Google and verify their 10-digit `+91` WhatsApp number via a 6-digit OTP sent by the central Baileys bot.
- **Payables & Receivables Ledger**:
  - **Receivables (`owedToMe`)**: Track bills you paid, see who owes what, send instant nudges, confirm/reject payment claims, or remove debtors/bills.
  - **Payables (`iOwe`)**: Automatically syncs any bills across the platform where your verified phone number is listed as a debtor, with 1-tap UPI payment and `MARK PAID` claiming.
- **Equal & Custom Splits**: Split equally (with or without including yourself) or assign custom INR amounts per participant.
- **Two Settlement Verification Modes**:
  - `whatsapp_reply` *(Default)*: Includes a `upi://pay` link and lets debtors reply `PAID` directly in WhatsApp chat.
  - `website_login` *(Strict)*: Requires debtors to open the web portal receipt (`/pay/:billId/:debtorId`) to confirm payment.
- **30-Day Daily Escalation Engine**: Custom daily message templates for Days 1–30 (plus Day 31+ critical notices) triggered daily at `10:00 AM IST` via `node-cron`, or manually from the header.
- **Two-Way WhatsApp Bot (`@whiskeysockets/baileys`)**:
  - Pure Node.js WhatsApp Web socket (no Puppeteer/Chromium required) with live web QR pairing at `/admin/qr`.
  - Handles debtor replies (`PAID`, `DONE`, `SENT`, `SETTLED`) and payer verification replies (`CONFIRM <Name>`, `YES`, `REJECT <Name>`, `NO`).
- **Public Thermal Receipt Portal (`/pay/:billId/:debtorId`)**: Zero-login shareable receipt page with 1-tap UPI link and optional UTR/reference note submission.
- **Resilient In-Memory Fallback**: If MongoDB is temporarily unavailable or unconfigured locally, the backend falls back to an in-memory store (`memoryDb`) so the server remains bootable.

---

## Project Structure

```text
bad-guy-main/
├── package.json                  # Root concurrently scripts (dev, build, install:all)
├── Dockerfile                    # Container image for backend (node:20-slim, port 4000)
├── render.yaml                   # Render blueprint for backend service
├── render-build.sh               # Render build script
├── backend/
│   ├── server.js                 # Express API, Baileys WhatsApp bot, cron scheduler, admin QR UI
│   ├── models/
│   │   ├── User.js               # User schema (Google ID, verified phone, OTP, default UPI VPA)
│   │   └── Bill.js               # Bill & embedded debtor schemas
│   ├── .env.example              # Backend environment template
│   └── package.json
└── frontend/
    ├── index.html                # Space Grotesk + JetBrains Mono fonts, app shell
    ├── vite.config.js            # Dev server (port 3000) + /api proxy to localhost:4000
    ├── vercel.json               # Vercel SPA rewrite + security headers
    ├── tailwind.config.js        # Neo-brutalist color tokens & font families
    ├── .env.example              # Frontend environment template
    └── src/
        ├── main.jsx              # Root mount wrapped in ErrorBoundary
        ├── App.jsx               # Route dispatch (/pay/:billId/:debtorId vs authenticated app)
        ├── api.js                # Fetch client & JWT storage helpers
        ├── index.css             # Neo-brutalist shadows, jagged receipt borders, ticker animation
        └── components/
            ├── Header.jsx                # Top ticker, user strip, metrics scoreboard, tabs
            ├── LoginScreen.jsx           # Two-column landing page & Google OAuth card
            ├── PhoneVerificationModal.jsx# 2-step WhatsApp OTP verification modal
            ├── LedgerTab.jsx             # Payables/Receivables cards, preview pane, escalation matrix
            ├── NewBillTab.jsx            # Bill creation form & local contact directory
            ├── FriendPaymentModal.jsx    # In-app payment portal preview modal
            ├── PublicPaymentPage.jsx     # Standalone public thermal receipt (/pay/:billId/:debtorId)
            ├── ProfileSetupModal.jsx     # Legacy profile modal (unused; superseded by OTP modal)
            └── ErrorBoundary.jsx         # Failsafe runtime error screen
```

---

## Prerequisites

- **Node.js** `>= 18.0.0` and `npm`
- **MongoDB** (MongoDB Atlas URI or local `mongod` on `127.0.0.1:27017`; falls back to in-memory storage if unavailable)
- **Google Cloud OAuth 2.0 Client ID** (for Google Sign-In)
- **A WhatsApp account** on a mobile device to scan the Baileys QR code at `/admin/qr`

---

## Local Setup

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Create `backend/.env` from `backend/.env.example`:

```env
PORT=4000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/settle_os?retryWrites=true&w=majority
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
JWT_SECRET=replace_with_a_strong_secret
FRONTEND_URL=http://localhost:3000
```

Optional backend variables:
- `ALLOWED_ORIGINS`: Comma-separated list of extra CORS origins.

Create `frontend/.env` from `frontend/.env.example`:

```env
VITE_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
# Leave empty in local development to use Vite's /api proxy to http://localhost:4000
VITE_API_URL=
```

### 3. Run Development Servers

Start both the backend (`node --watch server.js` on port `4000`) and frontend (`vite --host` on port `3000`):

```bash
npm run dev
```

Or run them individually:

```bash
npm run dev:backend
npm run dev:frontend
```

### 4. Pair the WhatsApp Bot

1. Open [http://localhost:4000/admin/qr](http://localhost:4000/admin/qr) (or scan the QR printed in the backend terminal).
2. In WhatsApp on your phone, open **Linked Devices → Link a Device** and scan the QR code.
3. Session credentials are saved to `backend/baileys_auth_info/`. Once connected, `/admin/qr` displays `BADGUY. // BOT ONLINE`.

---

## Available Scripts (Root)

| Script | Description |
| :--- | :--- |
| `npm run dev` | Run backend (`--watch`) and frontend (`vite --host`) concurrently |
| `npm start` | Run backend (`node server.js`) and frontend (`vite --host`) concurrently |
| `npm run dev:backend` | Run backend in watch mode |
| `npm run dev:frontend` | Run Vite dev server |
| `npm run install:all` | Install dependencies for root, `backend/`, and `frontend/` |
| `npm run build` | Build the production frontend bundle (`frontend/dist`) |
| `npm run start:backend` | Start backend in production mode |
| `npm run start:frontend` | Preview built frontend bundle |

---

## Deployment

- **Backend (Render)**: Configured via `render.yaml` (`rootDir: backend`, health check at `/health`, `PORT=10000`). Set `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `JWT_SECRET`, and `FRONTEND_URL` in Render environment variables.
  > **Note on WhatsApp Auth Persistence**: Baileys writes session keys to `backend/baileys_auth_info/` on local disk. On ephemeral filesystems (such as Render's free tier without a persistent disk), restarting the container clears the session and requires re-scanning `/admin/qr`.
- **Backend (Docker)**: Build and run using the root `Dockerfile` (`EXPOSE 4000`, `CMD ["node", "server.js"]`).
- **Frontend (Vercel)**: `frontend/vercel.json` rewrites all routes (`/(.*)`) to `/index.html` so `/pay/:billId/:debtorId` works on direct navigation. Set `VITE_API_URL` (e.g., `https://badguy-bot-backend.onrender.com`) and `VITE_GOOGLE_CLIENT_ID` in Vercel project settings.
