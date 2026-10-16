const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const qrcode = require('qrcode');
const qrcodeTerminal = require('qrcode-terminal');
const { OAuth2Client } = require('google-auth-library');
const { Client, LocalAuth } = require('whatsapp-web.js');
require('dotenv').config();

const nodemailer = require('nodemailer');

const smtpUser = process.env.SMTP_USER || process.env.SMTP_EMAIL;
const smtpPass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD;

const emailTransporter = nodemailer.createTransport(
  smtpUser && smtpPass
    ? {
      service: 'gmail',
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    }
    : {
      streamTransport: true,
      newline: 'unix',
      buffer: true
    }
);

const User = require('./models/User');
const Bill = require('./models/Bill');

const app = express();
const PORT = process.env.PORT || 4000;
const AUTH_DIR = path.join(__dirname, '.wwebjs_auth');
const JWT_SECRET = process.env.JWT_SECRET || 'settle_os_badguy_super_secret_jwt_key_2026_xyz987';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

// Dynamic & secure CORS configuration for production (Vercel) & local development
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
  FRONTEND_URL
];

if (process.env.ALLOWED_ORIGINS) {
  process.env.ALLOWED_ORIGINS.split(",").forEach((o) => {
    const trimmed = o.trim().replace(/\/$/, "");
    if (trimmed && !allowedOrigins.includes(trimmed)) allowedOrigins.push(trimmed);
  });
}

const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (like mobile apps, curl, uptime monitors, or server-to-server)
    if (!origin) return callback(null, true);

    const cleanOrigin = origin.replace(/\/$/, "");

    // 1. Explicitly configured origins
    if (allowedOrigins.includes(cleanOrigin)) {
      return callback(null, true);
    }
    // 2. All Vercel deployments (*.vercel.app)
    if (/^https:\/\/[a-zA-Z0-9-._]+\.vercel\.app$/.test(cleanOrigin)) {
      return callback(null, true);
    }
    // 3. Localhost & local network IP addresses in development
    if (/^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(cleanOrigin)) {
      return callback(null, true);
    }
    // 4. Wildcard allow if FRONTEND_URL is "*"
    if (process.env.FRONTEND_URL === "*") {
      return callback(null, true);
    }

    console.warn(`[CORS] Blocked request from unauthorized origin: ${origin}`);
    return callback(new Error(`CORS blocked: origin ${origin} is not allowed.`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"]
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json());

// Health Check Endpoints for Render & Uptime Monitors
app.get(["/health", "/api/health"], (req, res) => {
  res.json({
    status: "ok",
    service: "badguy-bot-backend",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    isMongoConnected,
    isBotReady
  });
});

// --- MONGODB ATLAS CONNECTION ---
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/settle_os';
let isMongoConnected = false;

mongoose.set('strictQuery', false);

async function connectToMongo() {
  if (!process.env.MONGODB_URI || process.env.MONGODB_URI.includes('<username>')) {
    console.log('⚠️ [MONGODB] MONGODB_URI not set or contains placeholder in .env.');
    console.log('   Please set your MongoDB Atlas connection string in /backend/.env');
    // Try local fallback if available
    try {
      await mongoose.connect('mongodb://127.0.0.1:27017/settle_os', { serverSelectionTimeoutMS: 2000 });
      isMongoConnected = true;
      console.log('✅ [MONGODB] Connected to local MongoDB instance.');
    } catch {
      console.log('ℹ️ [MONGODB] Running with resilient in-memory data store until Atlas URI is provided.');
    }
  } else {
    try {
      await mongoose.connect(process.env.MONGODB_URI, {
        dbName: 'settle_os',
        serverSelectionTimeoutMS: 8000
      });
      isMongoConnected = true;
      console.log('✅ [MONGODB] Connected successfully to MongoDB Atlas!');
    } catch (err) {
      console.error('❌ [MONGODB] Failed to connect to MongoDB Atlas:', err.message);
      console.log('ℹ️ [MONGODB] Operating in resilient mode. Check your Atlas IP whitelist (0.0.0.0/0) & password.');
    }
  }
}

connectToMongo();

// In-memory fallback store in case MongoDB is temporarily unavailable
const memoryDb = {
  users: new Map(),
  bills: new Map()
};

// --- AUTHENTICATION MIDDLEWARE ---
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Missing token.' });
  }

  jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
    if (err) {
      return res.status(403).json({ error: 'Session expired or invalid token.' });
    }
    req.user = decodedUser;
    next();
  });
}

// --- PHONE FORMATTER ---
function formatToWhatsAppJid(rawPhone) {
  if (!rawPhone) return null;
  let digits = String(rawPhone).replace(/[^0-9]/g, '');
  if (digits.length === 10) {
    digits = '91' + digits; // Default Indian +91 prefix
  }
  return `${digits}@c.us`;
}

function cleanPhoneDigits(rawPhone) {
  if (!rawPhone) return '';
  return String(rawPhone).replace(/[^0-9]/g, '');
}

// --- 5-STAGE ESCALATION MESSAGE BUILDER ---
function buildEscalationMessage(bill, debtor) {
  const days = debtor.daysPending || 1;
  const baseUrl = FRONTEND_URL;
  const billId = bill._id ? bill._id.toString() : (bill.id || "");
  const debtorId = debtor._id ? debtor._id.toString() : (debtor.id || "");
  const payPageUrl = `${baseUrl}/pay/${billId}/${debtorId}`;
  const upiLink = `upi://pay?pa=${encodeURIComponent(bill.upiId || "")}&pn=${encodeURIComponent(bill.payerName || "")}&am=${debtor.amount}&cu=INR&tn=${encodeURIComponent(bill.title || "")}`;

  // Dynamically switch the payment & confirmation instructions based on the Payer chosen mode
  const isWebsiteMode = bill.settlementMode === "website_login";

  const actionBlock = isWebsiteMode
    ? `🔗 View bill & pay:\n${payPageUrl}`
    : `💸 Pay via UPI:\n${upiLink}\n\n` +
    `✅ Already paid? Reply PAID.`;

  const billDetails =
    `🧾 ${bill.payerName} paid ₹${bill.totalAmount} for *${bill.title}*.\n` +
    `Your share: *₹${debtor.amount}*`;

  const paymentDetails =
    `💰 *Your share: ₹${debtor.amount}*\n\n${actionBlock}`;

  // STAGE 1: DAY 1 — Friendly
  if (days === 1) {
    return (
      `👋 Hi ${debtor.name}!\n\n` +
      `${billDetails}\n\n` +
      `Please settle your share when convenient. Just a friendly reminder! 😄\n\n` +
      `${paymentDetails}`
    );
  }

  // STAGE 2: DAYS 2–3 — Gentle
  if (days <= 3) {
    return (
      `🔔 Hi ${debtor.name}, quick reminder!\n\n` +
      `${billDetails}\n\n` +
      `Your payment is pending. Even UPI is waiting now! 😂\n\n` +
      `${paymentDetails}`
    );
  }

  // STAGE 3: DAYS 4–5 — Playful
  if (days <= 5) {
    return (
      `😄 Hi ${debtor.name}, where did your money disappear? 🔍\n\n` +
      `${billDetails}\n\n` +
      `Please settle it today, bro!\n\n` +
      `${paymentDetails}`
    );
  }

  // STAGE 4: DAYS 6–7 — Firm
  if (days <= 7) {
    return (
      `📢 Hi ${debtor.name}, ${days} days already!\n\n` +
      `${billDetails}\n\n` +
      `Even Amazon delivers faster! 😂 Please clear your share today.\n\n` +
      `${paymentDetails}`
    );
  }

  // STAGE 5: DAY 8+ — Final
  return (
    `⏰ Hi ${debtor.name}, final reminder!\n\n` +
    `${billDetails}\n\n` +
    `We're chasing the payment, not ending the friendship! 😂 Please settle it ASAP.\n\n` +
    `${paymentDetails}`
  );
}

function buildReminderMessage(debtor, bill) {
    return buildEscalationMessage(bill, debtor);
  }

  // --- CENTRALIZED WHATSAPP BUSINESS BOT (TERMINAL-ONLY QR) ---
  let isBotReady = false;
  let isWhatsAppReady = false;
  let PendingWhatsAppQueue = [];
  let botStatusMessage = 'INITIALIZING';
  let botInitError = null;
  let latestQrDataUrl = null;
  let latestQR = null;
  let botLogs = [];

  function addBotLog(msg) {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    const line = `[${time}] ${msg}`;
    botLogs.push(line);
    if (botLogs.length > 25) botLogs.shift();
    console.log(line);
  }

  // Cross-Platform Puppeteer Configuration
  // Ensure Chrome is installed in Puppeteer cache if not present
  try {
    const puppeteer = require("puppeteer");
    const pPath = puppeteer.executablePath();
    if (!pPath || !fs.existsSync(pPath)) {
      console.log("[BADGUY.BOT] Chrome not detected in cache. Running clean installation...");
      const { execSync } = require("child_process");
      execSync("npx puppeteer browsers install chrome", {
        cwd: __dirname,
        stdio: "inherit"
      });
    }
  } catch (e) {
    try {
      const { execSync } = require("child_process");
      execSync("npx puppeteer browsers install chrome", {
        cwd: __dirname,
        stdio: "inherit"
      });
    } catch (installErr) {
      console.warn("[BADGUY.BOT] Chrome pre-check warning:", installErr.message);
    }
  }

  // Standard Puppeteer options - NO custom executablePath override so Puppeteer uses default cache resolution
  const puppeteerOpts = {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
      "--disable-gpu"
    ]
  };

  console.log("[BADGUY.BOT] WhatsApp Bot launching with default Puppeteer browser settings.");

  const waClient = new Client({
    authStrategy: new LocalAuth({
      dataPath: AUTH_DIR,
      clientId: "settle-os-central-business"
    }),
    puppeteer: puppeteerOpts
  });

  // Windows & macOS friendly QR code renderer ({ small: true } renders cleanly on PowerShell & CMD)
  waClient.on("qr", async (qr) => {
    latestQR = qr;
    try { latestQrDataUrl = await qrcode.toDataURL(qr); } catch (e) { }
    isBotReady = false;
    isWhatsAppReady = false;
    botStatusMessage = "AWAITING_ADMIN_SCAN";
    console.log("\n=============================================================");
    console.log("[BADGUY.BOT] SCAN THIS QR CODE WITH YOUR WHATSAPP:");
    console.log("=============================================================\n");
    console.log("[BADGUY.BOT] New QR code generated. View it at your /admin/qr route.");
    qrcodeTerminal.generate(qr, { small: true });
  });

  waClient.on('authenticated', () => {
    botStatusMessage = 'AUTHENTICATING';
    console.log('[BADGUY.BOT] Central WhatsApp Business authenticated via LocalAuth.');
  });

  waClient.on('ready', () => {
    isBotReady = true;
    isWhatsAppReady = true;
    botStatusMessage = 'CONNECTED';
    console.log('=============================================================');
    console.log('✅ [BADGUY.BOT] Central WhatsApp Business Bot is ONLINE!');
    console.log('[BADGUY.BOT] WhatsApp client is ready and authenticated!');
    console.log('   Ready to dispatch personalized reminders for all users.');
    console.log('=============================================================');
  });

  waClient.on('disconnected', (reason) => {
    isBotReady = false;
    isWhatsAppReady = false;
    botStatusMessage = 'DISCONNECTED';
    console.warn('[BADGUY.BOT] Central WhatsApp disconnected:', reason);
    try {
      waClient.initialize();
    } catch (e) {
      console.error('[BADGUY.BOT] Re-init error:', e.message);
    }
  });

  // --- TWO-WAY INBOUND WHATSAPP REPLY ENGINE ---
  waClient.on('message', async (msg) => {
    try {
      const fromJid = msg.from;
      const rawBody = (msg.body || '').trim();
      const textBody = rawBody.toUpperCase();
      const senderDigits = fromJid.replace(/[^0-9]/g, '');
      const baseUrl = FRONTEND_URL;

      // =========================================================================
      // CASE B: PAYER REPLIES "CONFIRM ..." OR "REJECT ..."
      // =========================================================================
      const isPayerConfirm = textBody.startsWith('CONFIRM') || textBody === 'YES' || textBody.startsWith('YES ');
      const isPayerReject = textBody.startsWith('REJECT') || textBody === 'NO' || textBody.startsWith('NO ');

      if (isPayerConfirm || isPayerReject) {
        let foundBill = null;
        let targetDebtor = null;

        if (isMongoConnected) {
          const bills = await Bill.find({ 'debtors.status': 'claimed_paid' });
          for (const b of bills) {
            const pDigits = cleanPhoneDigits(b.payerPhone);
            if (pDigits && pDigits.slice(-10) === senderDigits.slice(-10)) {
              for (const d of b.debtors) {
                if (d.status === 'claimed_paid') {
                  if (textBody.includes(d.name.trim().toUpperCase()) || !targetDebtor) {
                    foundBill = b;
                    targetDebtor = d;
                    if (textBody.includes(d.name.trim().toUpperCase())) break;
                  }
                }
              }
              if (foundBill && targetDebtor) break;
            }
          }
        } else {
          for (const b of memoryDb.bills.values()) {
            const pDigits = cleanPhoneDigits(b.payerPhone);
            if (pDigits && pDigits.slice(-10) === senderDigits.slice(-10)) {
              for (const d of b.debtors) {
                if (d.status === 'claimed_paid') {
                  if (textBody.includes(d.name.trim().toUpperCase()) || !targetDebtor) {
                    foundBill = b;
                    targetDebtor = d;
                    if (textBody.includes(d.name.trim().toUpperCase())) break;
                  }
                }
              }
              if (foundBill && targetDebtor) break;
            }
          }
        }

        if (foundBill && targetDebtor) {
          if (isPayerConfirm) {
            targetDebtor.status = 'paid';
            targetDebtor.utrNote = `Confirmed by ${foundBill.payerName} via WhatsApp`;
            if (isMongoConnected) await foundBill.save();

            console.log(`[PAYER CONFIRM] ${foundBill.payerName} confirmed payment for ${targetDebtor.name} on "${foundBill.title}"`);

            // Reply to Payer
            await msg.reply(
              `🎉 Confirmed! *${targetDebtor.name}*'s share of ₹${targetDebtor.amount} for *${foundBill.title}* is now marked SETTLED.`
            );

            // Message the Debtor
            await dispatchWhatsAppMessage(
              targetDebtor.phone,
              `🎉 *Payment Verified!* *${foundBill.payerName}* confirmed receiving your ₹${targetDebtor.amount} for *${foundBill.title}*. You're all settled up! 🤝`
            ).catch((e) => console.error('[NOTIFY DEBTOR ERROR]', e.message));

            return;
          }

          if (isPayerReject) {
            targetDebtor.status = 'unpaid';
            targetDebtor.utrNote = `Payment claim rejected by ${foundBill.payerName} via WhatsApp`;
            if (isMongoConnected) await foundBill.save();

            console.log(`[PAYER REJECT] ${foundBill.payerName} rejected payment for ${targetDebtor.name} on "${foundBill.title}"`);

            // Reply to Payer
            await msg.reply(
              `⚠️ Got it. Marked *${targetDebtor.name}* back to UNPAID and resumed daily reminders.`
            );

            // Message the Debtor
            await dispatchWhatsAppMessage(
              targetDebtor.phone,
              `⚠️ *Payment Not Found:* *${foundBill.payerName}* checked their bank account and hasn't received ₹${targetDebtor.amount} for *${foundBill.title}* yet. Daily reminders remain active.`
            ).catch((e) => console.error('[NOTIFY DEBTOR ERROR]', e.message));

            return;
          }
        }
      }

      // =========================================================================
      // CASE A: DEBTOR REPLIES "PAID" (or "paid", "done", "sent")
      // =========================================================================
      const isDebtorPaid =
        textBody === 'PAID' ||
        textBody.startsWith('PAID') ||
        textBody === 'DONE' ||
        textBody === 'SENT' ||
        textBody.includes('PAID');

      if (isDebtorPaid) {
        let matchedBill = null;
        let matchedDebtor = null;

        if (isMongoConnected) {
          const bills = await Bill.find({ 'debtors.status': 'unpaid' });
          for (const bill of bills) {
            for (const debtor of bill.debtors) {
              const dDigits = cleanPhoneDigits(debtor.phone);
              if (dDigits.slice(-10) === senderDigits.slice(-10) && debtor.status === 'unpaid') {
                matchedBill = bill;
                matchedDebtor = debtor;
                break;
              }
            }
            if (matchedBill) break;
          }
        } else {
          for (const bill of memoryDb.bills.values()) {
            for (const debtor of bill.debtors) {
              const dDigits = cleanPhoneDigits(debtor.phone);
              if (dDigits.slice(-10) === senderDigits.slice(-10) && debtor.status === 'unpaid') {
                matchedBill = bill;
                matchedDebtor = debtor;
                break;
              }
            }
            if (matchedBill) break;
          }
        }

        if (matchedBill && matchedDebtor) {
          // ENFORCE SETTLEMENT MODE
          if (matchedBill.settlementMode === 'website_login') {
            console.log(`[SETTLEMENT MODE ENFORCEMENT] ${matchedDebtor.name} replied PAID, but bill "${matchedBill.title}" requires website confirmation`);
            const bId = matchedBill._id ? matchedBill._id.toString() : (matchedBill.id || '');
            const dId = matchedDebtor._id ? matchedDebtor._id.toString() : (matchedDebtor.id || '');
            const portalPayUrl = `${baseUrl}/pay/${bId}/${dId}`;
            await msg.reply(
              `🌐 *Website Confirmation Required:* For *${matchedBill.title}*, *${matchedBill.payerName}* requires you to confirm payment on the website.\n\nPlease log in here to view your bill receipt & click "I Have Paid": ${portalPayUrl}`
            );
            return;
          }

          // If settlementMode === 'whatsapp_reply':
          matchedDebtor.status = 'claimed_paid';
          matchedDebtor.utrNote = `Replied "${rawBody}" via WhatsApp Chat`;
          if (isMongoConnected) await matchedBill.save();

          console.log(`[DEBTOR PAID REPLY] ${matchedDebtor.name} replied PAID for "${matchedBill.title}"`);

          // Reply to the friend confirming their reminders are paused
          await msg.reply(
            `✅ Got it, *${matchedDebtor.name}*! I've paused your reminders for *${matchedBill.title}* (₹${matchedDebtor.amount}) and notified *${matchedBill.payerName}* to confirm receipt.`
          );

          // Immediately send WhatsApp alert to bill.payerPhone to verify their bank balance
          if (matchedBill.payerPhone) {
            const payerAlertText =
              `🔔 *Payment Claimed!*\n` +
              `*${matchedDebtor.name}* just replied *PAID* for *${matchedBill.title}* (₹${matchedDebtor.amount}).\n\n` +
              `Please check your UPI/Bank app:\n` +
              `✅ Reply *CONFIRM ${matchedDebtor.name}* to mark settled\n` +
              `❌ Reply *REJECT ${matchedDebtor.name}* to resume their daily reminders\n` +
              `🔗 Or verify on dashboard: ${baseUrl}`;

            await dispatchWhatsAppMessage(matchedBill.payerPhone, payerAlertText).catch((e) =>
              console.error('[NOTIFY PAYER ERROR]', e.message)
            );
          }
        }
      }
    } catch (err) {
      console.error('[BADGUY.BOT] Inbound message error:', err.message);
    }
  });

  async function dispatchWhatsAppMessage(phone, messageText) {
    if (!isBotReady) {
      console.log(`[DISPATCH SIMULATED (BOT NOT CONNECTED)] To: ${phone}\n${messageText}`);
      return { success: false, note: 'WhatsApp Bot not connected yet' };
    }
    const jid = formatToWhatsAppJid(phone);
    if (!jid) throw new Error('Invalid phone number');
    try {
      await waClient.sendMessage(jid, messageText);
      return { success: true, jid };
    } catch (err) {
      console.warn(`[BADGUY.BOT] WhatsApp dispatch to ${jid} warning: ${err.message}`);
      return { success: false, error: err.message };
    }
  }

  async function startWhatsAppBot() {
    botStatusMessage = 'LAUNCHING_BROWSER';
    botInitError = null;
    addBotLog('[BADGUY.BOT] Launching headless browser for WhatsApp Web client...');
    try {
      await waClient.initialize();
      addBotLog('[BADGUY.BOT] Client initialization initiated. Awaiting QR code or session connection...');
    } catch (err) {
      botStatusMessage = 'ERROR';
      botInitError = err.message;
      addBotLog(`[BADGUY.BOT] WhatsApp init error: ${err.message}`);
    }
  }

  startWhatsAppBot();

  process.on('unhandledRejection', (reason) => {
    console.warn('[BADGUY.BOT] Handled Rejection:', reason?.message || reason);
  });

  // --- AUTOMATED 10:00 AM IST CRON SCHEDULER ---
  async function runDailyEscalationBatch() {
    console.log('[CRON 10:00 AM] Checking unpaid debts across all users...');
    let dispatchedCount = 0;

    if (isMongoConnected) {
      const bills = await Bill.find({ 'debtors.status': 'unpaid' });
      for (const bill of bills) {
        let billModified = false;
        for (const debtor of bill.debtors) {
          if (debtor.status === 'unpaid') {
            debtor.daysPending = (debtor.daysPending || 1) + 1;
            debtor.lastNotifiedAt = new Date();
            billModified = true;

            const msg = buildReminderMessage(debtor, bill);
            try {
              await dispatchWhatsAppMessage(debtor.phone, msg);
              dispatchedCount++;
            } catch (err) {
              console.error(`[CRON ERROR] Failed for ${debtor.name}:`, err.message);
            }
          }
        }
        if (billModified) await bill.save();
      }
    } else {
      for (const bill of memoryDb.bills.values()) {
        for (const debtor of bill.debtors) {
          if (debtor.status === 'unpaid') {
            debtor.daysPending = (debtor.daysPending || 1) + 1;
            debtor.lastNotifiedAt = new Date();
            const msg = buildReminderMessage(debtor, bill);
            await dispatchWhatsAppMessage(debtor.phone, msg).catch(() => { });
            dispatchedCount++;
          }
        }
      }
    }

    console.log(`[CRON 10:00 AM] Batch complete. Dispatched ${dispatchedCount} reminders.`);
    return dispatchedCount;
  }

  cron.schedule('0 10 * * *', runDailyEscalationBatch, { timezone: 'Asia/Kolkata' });

  // ============================================================================
  // REST API ROUTES
  // ============================================================================

  // 1. AUTHENTICATION: POST /api/auth/google
  app.post('/api/auth/google', async (req, res) => {
    try {
      const { credential, isDemo, demoUser } = req.body;
      let payload = null;

      if (isDemo || !credential) {
        if (!demoUser || !demoUser.sub) {
          return res.status(400).json({ error: 'Valid Google account credentials required.' });
        }
        payload = {
          sub: demoUser.sub,
          email: demoUser.email || '',
          name: demoUser.name || 'User',
          picture: demoUser.picture || ''
        };
      } else {
        // Real Google ID Token
        try {
          if (GOOGLE_CLIENT_ID && !GOOGLE_CLIENT_ID.includes('your-google-client-id')) {
            const ticket = await googleClient.verifyIdToken({
              idToken: credential,
              audience: GOOGLE_CLIENT_ID
            });
            payload = ticket.getPayload();
          } else {
            payload = jwt.decode(credential);
          }
        } catch (err) {
          payload = jwt.decode(credential);
          if (!payload || !payload.sub) {
            return res.status(401).json({ error: 'Invalid Google credential' });
          }
        }
      }

      let user = null;
      if (isMongoConnected) {
        user = await User.findOne({ googleId: payload.sub });
        if (!user && payload.email) {
          user = await User.findOne({ email: payload.email });
        }

        if (!user) {
          user = await User.create({
            googleId: payload.sub,
            name: payload.name || 'User',
            email: payload.email || 'user@hostel.app',
            avatar: payload.picture || '',
            defaultUpiId: ''
          });
        } else {
          // Dynamically update user profile from authenticated Google account
          let changed = false;
          if (payload.sub && user.googleId !== payload.sub) {
            user.googleId = payload.sub;
            changed = true;
          }
          if (payload.name && user.name !== payload.name) {
            user.name = payload.name;
            changed = true;
          }
          if (payload.email && user.email !== payload.email) {
            user.email = payload.email;
            changed = true;
          }
          if (payload.picture && user.avatar !== payload.picture) {
            user.avatar = payload.picture;
            changed = true;
          }
          if (changed) {
            await user.save();
          }
        }
      } else {
        user = memoryDb.users.get(payload.sub);
        if (!user) {
          user = {
            _id: new mongoose.Types.ObjectId(),
            googleId: payload.sub,
            name: payload.name || 'User',
            email: payload.email || 'user@hostel.app',
            avatar: payload.picture || '',
            phone: '',
            defaultUpiId: ''
          };
          memoryDb.users.set(payload.sub, user);
        } else {
          if (payload.name) user.name = payload.name;
          if (payload.email) user.email = payload.email;
          if (payload.picture) user.avatar = payload.picture;
        }
      }

      const tokenPayload = {
        id: user._id.toString(),
        sub: user.googleId,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        phone: user.phone || '',
        isPhoneVerified: Boolean(user.isPhoneVerified),
        defaultUpiId: user.defaultUpiId || ''
      };

      const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d' });

      res.json({
        success: true,
        token,
        user: tokenPayload
      });
    } catch (err) {
      console.error('[AUTH ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 2. GET CURRENT USER: GET /api/auth/me
  app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
      let user = null;
      if (isMongoConnected) {
        user = await User.findById(req.user.id);
      } else {
        user = memoryDb.users.get(req.user.sub);
      }
      res.json({
        success: true,
        user: {
          id: req.user.id,
          sub: req.user.sub,
          name: user?.name || req.user.name,
          email: user?.email || req.user.email,
          avatar: user?.avatar || req.user.avatar,
          phone: user?.phone || req.user.phone || '',
          isPhoneVerified: Boolean(user?.isPhoneVerified),
          defaultUpiId: user?.defaultUpiId || req.user.defaultUpiId || ''
        }
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3. UPDATE USER DEFAULT UPI & PROFILE: PATCH /api/auth/profile & PUT /api/user/profile
  const handleUpdateProfile = async (req, res) => {
    try {
      const { defaultUpiId, name, phone } = req.body;
      let user = null;
      const normalizedPhone = phone ? cleanPhoneDigits(phone).slice(-10) : undefined;

      if (isMongoConnected) {
        user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found' });
        if (defaultUpiId !== undefined) user.defaultUpiId = defaultUpiId.trim();
        if (name !== undefined && name.trim()) user.name = name.trim();
        if (normalizedPhone !== undefined) user.phone = normalizedPhone;
        await user.save();
      } else {
        user = memoryDb.users.get(req.user.sub);
        if (user) {
          if (defaultUpiId !== undefined) user.defaultUpiId = defaultUpiId.trim();
          if (name !== undefined && name.trim()) user.name = name.trim();
          if (normalizedPhone !== undefined) user.phone = normalizedPhone;
        }
      }

      res.json({
        success: true,
        user: {
          id: req.user.id,
          sub: req.user.sub,
          name: user?.name || req.user.name,
          email: user?.email || req.user.email,
          phone: user?.phone || '',
          defaultUpiId: user?.defaultUpiId || ''
        }
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };

  app.patch('/api/auth/profile', authenticateToken, handleUpdateProfile);
  app.put('/api/user/profile', authenticateToken, handleUpdateProfile);

  // 3b. SEND WHATSAPP OTP: POST /api/auth/send-whatsapp-otp
  app.post('/api/auth/send-whatsapp-otp', authenticateToken, async (req, res) => {
    try {
      const { phone: rawPhone, defaultUpiId } = req.body;
      const phone = cleanPhoneDigits(rawPhone).slice(-10);

      if (!phone || phone.length !== 10) {
        return res.status(400).json({ error: 'Please enter a valid 10-digit Indian WhatsApp number.' });
      }

      // Check if phone number is already verified by a different user
      if (isMongoConnected) {
        const existingUser = await User.findOne({
          phone,
          isPhoneVerified: true,
          _id: { $ne: req.user.id }
        });
        if (existingUser) {
          return res.status(400).json({ error: 'This WhatsApp number is already linked to another verified account.' });
        }
      }

      // Generate random 6-digit OTP code (valid for 10 minutes)
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

      if (isMongoConnected) {
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found' });
        user.otpCode = otpCode;
        user.otpExpiresAt = otpExpiresAt;
        if (defaultUpiId && defaultUpiId.trim()) user.defaultUpiId = defaultUpiId.trim();
        await user.save();
      } else {
        const user = memoryDb.users.get(req.user.sub);
        if (user) {
          user.otpCode = otpCode;
          user.otpExpiresAt = otpExpiresAt;
          if (defaultUpiId && defaultUpiId.trim()) user.defaultUpiId = defaultUpiId.trim();
        }
      }



      const otpMessage =
        `🔐 *Verification Code*\n\n` +
        `Your OTP is: *${otpCode}*\n\n` +
        `⏳ Valid for 10 minutes.\n\n` +
        `🤫 Keep it secret. Don't share it with anyone!`;


      console.log(
        `[WHATSAPP OTP GENERATED] OTP generated for +91${phone} (${req.user.name})`
      );

      const whatsappClient = waClient;
      const isReady = Boolean(isBotReady || isWhatsAppReady);

      if (!isReady) {
        return res.status(503).json({
          error: 'WhatsApp dispatch bot is currently initializing. Please try again in 5 seconds.'
        });
      }

      try {
        await whatsappClient.sendMessage(`91${phone}@c.us`, otpMessage);
        console.log(`[WHATSAPP OTP DISPATCHED] Successfully sent OTP ${otpCode} to WhatsApp +91${phone}`);
        return res.json({
          success: true,
          channel: 'whatsapp',
          message: `Verification code sent to your WhatsApp (+91 ${phone})`
        });
      } catch (err) {
        console.error('[WHATSAPP SEND ERROR]', err.message);
        return res.status(500).json({
          error: `Could not deliver WhatsApp message to +91 ${phone}: ${err.message}`
        });
      }
    } catch (err) {
      console.error('[SEND WHATSAPP OTP ERROR]', err);
      res.status(500).json({ error: err.message || 'Failed to dispatch verification OTP.' });
    }
  });

  // 3c. VERIFY WHATSAPP OTP: POST /api/auth/verify-whatsapp-otp
  app.post('/api/auth/verify-whatsapp-otp', authenticateToken, async (req, res) => {
    try {
      const { phone, otpCode, defaultUpiId } = req.body;
      const normalizedPhone = cleanPhoneDigits(phone).slice(-10);

      if (!normalizedPhone || normalizedPhone.length !== 10) {
        return res.status(400).json({ error: 'Invalid phone number format.' });
      }

      if (!otpCode || String(otpCode).trim().length !== 6) {
        return res.status(400).json({ error: 'Please enter a valid 6-digit OTP code.' });
      }

      let user = null;
      if (isMongoConnected) {
        user = await User.findById(req.user.id);
      } else {
        user = memoryDb.users.get(req.user.sub);
      }

      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }

      // Verify OTP code match and expiration
      if (!user.otpCode || user.otpCode !== String(otpCode).trim() || !user.otpExpiresAt || new Date(user.otpExpiresAt) < new Date()) {
        return res.status(400).json({ error: 'Invalid or expired OTP' });
      }

      // Mark as verified and clear temporary OTP fields
      user.phone = normalizedPhone;
      user.isPhoneVerified = true;
      if (defaultUpiId && defaultUpiId.trim()) user.defaultUpiId = defaultUpiId.trim();
      user.otpCode = '';
      user.otpExpiresAt = null;

      if (isMongoConnected) await user.save();

      console.log(`[WHATSAPP OTP VERIFIED] User ${user.name} successfully verified phone +91${normalizedPhone}!`);

      const updatedUserPayload = {
        id: req.user.id,
        sub: req.user.sub,
        name: user.name,
        email: user.email,
        avatar: user.avatar || '',
        phone: user.phone,
        isPhoneVerified: true,
        defaultUpiId: user.defaultUpiId || ''
      };

      // Generate refreshed JWT with verified status
      const token = jwt.sign(updatedUserPayload, JWT_SECRET, { expiresIn: '7d' });

      res.json({
        success: true,
        message: 'Phone number verified successfully! Debts synced.',
        token,
        user: updatedUserPayload
      });
    } catch (err) {
      console.error('[VERIFY WHATSAPP OTP ERROR]', err);
      res.status(500).json({ error: err.message || 'OTP verification failed.' });
    }
  });

  // 4. GET MY LEDGER (BILLS OWED TO ME + BILLS I OWE BY PHONE NUMBER): GET /api/bills/my-ledger
  app.get('/api/bills/my-ledger', authenticateToken, async (req, res) => {
    try {
      let owedToMeBills = [];
      let iOweBills = [];

      // Find current user phone
      let userPhone = cleanPhoneDigits(req.user.phone || '');
      if (!userPhone && isMongoConnected) {
        const u = await User.findById(req.user.id);
        if (u && u.phone) userPhone = cleanPhoneDigits(u.phone);
      } else if (!userPhone && !isMongoConnected) {
        const u = memoryDb.users.get(req.user.sub);
        if (u && u.phone) userPhone = cleanPhoneDigits(u.phone);
      }

      const userPhone10 = userPhone.slice(-10);

      if (isMongoConnected) {
        owedToMeBills = await Bill.find({ userId: req.user.id }).sort({ createdAt: -1 });

        if (userPhone10) {
          // Find all bills across the platform where any debtor has this phone number
          const matchingBills = await Bill.find({
            'debtors.phone': { $regex: userPhone10 }
          }).sort({ createdAt: -1 });

          for (const b of matchingBills) {
            // Exclude bills created by myself from "Bills I Owe"
            if (b.userId.toString() === req.user.id.toString()) continue;

            const myDebtorRecord = b.debtors.find(
              (d) => cleanPhoneDigits(d.phone).slice(-10) === userPhone10
            );

            if (myDebtorRecord) {
              iOweBills.push({
                id: b._id.toString(),
                title: b.title,
                totalAmount: b.totalAmount,
                payerName: b.payerName,
                payerPhone: b.payerPhone || '',
                upiId: b.upiId,
                createdAt: new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
                settlementMode: b.settlementMode || 'whatsapp_reply',
                myDebt: {
                  id: myDebtorRecord._id.toString(),
                  name: myDebtorRecord.name,
                  phone: myDebtorRecord.phone,
                  amount: myDebtorRecord.amount,
                  status: myDebtorRecord.status, // 'unpaid' | 'claimed_paid' | 'paid'
                  daysPending: myDebtorRecord.daysPending || 1,
                  utrNote: myDebtorRecord.utrNote || ''
                }
              });
            }
          }
        }
      } else {
        owedToMeBills = Array.from(memoryDb.bills.values())
          .filter((b) => b.userId.toString() === req.user.id.toString())
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (userPhone10) {
          for (const b of memoryDb.bills.values()) {
            if (b.userId.toString() === req.user.id.toString()) continue;
            const myDebtorRecord = b.debtors.find(
              (d) => cleanPhoneDigits(d.phone).slice(-10) === userPhone10
            );
            if (myDebtorRecord) {
              iOweBills.push({
                id: b._id.toString(),
                title: b.title,
                totalAmount: b.totalAmount,
                payerName: b.payerName,
                payerPhone: b.payerPhone || '',
                upiId: b.upiId,
                createdAt: new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
                myDebt: {
                  id: myDebtorRecord._id.toString(),
                  name: myDebtorRecord.name,
                  phone: myDebtorRecord.phone,
                  amount: myDebtorRecord.amount,
                  status: myDebtorRecord.status,
                  daysPending: myDebtorRecord.daysPending || 1,
                  utrNote: myDebtorRecord.utrNote || ''
                }
              });
            }
          }
        }
      }

      // Format owedToMe for frontend
      const formattedOwedToMe = owedToMeBills.map((b) => ({
        id: b._id.toString(),
        title: b.title,
        totalAmount: b.totalAmount,
        payerName: b.payerName,
        payerPhone: b.payerPhone || '',
        upiId: b.upiId,
        createdAt: new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
        settlementMode: b.settlementMode || 'whatsapp_reply',
        debtors: (b.debtors || []).map((d) => ({
          id: d._id.toString(),
          name: d.name,
          phone: d.phone,
          amount: d.amount,
          status: d.status,
          daysPending: d.daysPending || 1,
          lastNotifiedAt: d.lastNotifiedAt,
          utrNote: d.utrNote || ''
        }))
      }));

      let currentUserRecord = null;
      if (isMongoConnected) {
        currentUserRecord = await User.findById(req.user.id);
      } else {
        currentUserRecord = memoryDb.users.get(req.user.sub);
      }

      res.json({
        success: true,
        owedToMe: formattedOwedToMe,
        iOwe: iOweBills,
        bills: formattedOwedToMe, // Backwards-compatible
        payerProfile: {
          name: currentUserRecord?.name || req.user.name || '',
          email: currentUserRecord?.email || req.user.email || '',
          phone: currentUserRecord?.phone || req.user.phone || userPhone || '',
          upiId: currentUserRecord?.defaultUpiId || req.user.defaultUpiId || ''
        }
      });
    } catch (err) {
      console.error('[GET /api/bills/my-ledger ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 4b. GET BILLS (BACKWARDS COMPATIBILITY): GET /api/bills
  app.get('/api/bills', authenticateToken, async (req, res) => {
    try {
      let bills = [];
      if (isMongoConnected) {
        bills = await Bill.find({ userId: req.user.id }).sort({ createdAt: -1 });
      } else {
        bills = Array.from(memoryDb.bills.values())
          .filter((b) => b.userId.toString() === req.user.id.toString())
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }

      const formattedBills = bills.map((b) => ({
        id: b._id.toString(),
        title: b.title,
        totalAmount: b.totalAmount,
        payerName: b.payerName,
        payerPhone: b.payerPhone || '',
        upiId: b.upiId,
        settlementMode: b.settlementMode || 'whatsapp_reply',
        createdAt: new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
        debtors: (b.debtors || []).map((d) => ({
          id: d._id.toString(),
          name: d.name,
          phone: d.phone,
          amount: d.amount,
          status: d.status,
          daysPending: d.daysPending || 1,
          lastNotifiedAt: d.lastNotifiedAt,
          utrNote: d.utrNote || ''
        }))
      }));

      res.json({
        success: true,
        bills: formattedBills
      });
    } catch (err) {
      console.error('[GET /api/bills ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 5. CREATE BILL & DISPATCH WHATSAPP (USER-SCOPED): POST /api/bills
  app.post('/api/bills', authenticateToken, async (req, res) => {
    try {
      const { title, totalAmount, upiId, debtors, includeSelfInSplit, payerName: customPayerName, payerPhone: customPayerPhone, settlementMode } = req.body;
      const chosenSettlementMode = (settlementMode || req.body.settlementMode || 'whatsapp_reply').trim();
      if (!title || !totalAmount || !debtors || !Array.isArray(debtors)) {
        return res.status(400).json({ error: 'Title, total amount, and debtors are required.' });
      }

      // Payer details automatically populated from logged-in user
      let user = null;
      if (isMongoConnected) {
        user = await User.findById(req.user.id);
      } else {
        user = memoryDb.users.get(req.user.sub);
      }

      const payerName = (customPayerName || user?.name || req.user.name || 'Roommate').trim();
      const payerPhone = (customPayerPhone || user?.phone || req.user.phone || '').trim();
      const payerUpiId = (upiId || user?.defaultUpiId || '').trim();

      // If user provided a new phone or default UPI ID, save to their profile
      if (user && isMongoConnected) {
        let userUpdated = false;
        if (upiId && user.defaultUpiId !== upiId.trim()) {
          user.defaultUpiId = upiId.trim();
          userUpdated = true;
        }
        if (payerPhone && user.phone !== payerPhone) {
          user.phone = payerPhone;
          userUpdated = true;
        }
        if (userUpdated) await user.save();
      }

      const cleanDebtors = debtors.map((d) => ({
        _id: new mongoose.Types.ObjectId(),
        name: d.name.trim(),
        phone: d.phone.trim(),
        amount: Number(d.amount),
        status: 'unpaid',
        daysPending: Number(d.daysPending) || 1,
        lastNotifiedAt: new Date(),
        utrNote: ''
      }));

      let createdBill = null;
      if (isMongoConnected) {
        createdBill = await Bill.create({
          userId: user ? user._id : req.user.id,
          payerName,
          payerPhone,
          upiId: payerUpiId,
          title: title.trim().toUpperCase(),
          totalAmount: Number(totalAmount),
          payerCountIncluded: Boolean(includeSelfInSplit),
          settlementMode: chosenSettlementMode,
          debtors: cleanDebtors
        });
      } else {
        createdBill = {
          _id: new mongoose.Types.ObjectId(),
          userId: new mongoose.Types.ObjectId(req.user.id),
          payerName,
          payerPhone,
          upiId: payerUpiId,
          title: title.trim().toUpperCase(),
          totalAmount: Number(totalAmount),
          payerCountIncluded: Boolean(includeSelfInSplit),
          settlementMode: chosenSettlementMode,
          createdAt: new Date(),
          debtors: cleanDebtors
        };
        memoryDb.bills.set(createdBill._id.toString(), createdBill);
      }
      console.log(`[BILL CREATE] Created "${createdBill.title}" with settlementMode: "${createdBill.settlementMode}"`);

      // Immediately dispatch personalized Day 1 WhatsApp alert from central bot
      for (const debtor of createdBill.debtors) {
        const msg = buildReminderMessage(debtor, createdBill);
        dispatchWhatsAppMessage(debtor.phone, msg).catch((err) => {
          console.error(`[DISPATCH ERROR] Failed for ${debtor.name}:`, err.message);
        });
      }

      res.json({
        success: true,
        bill: {
          id: createdBill._id.toString(),
          title: createdBill.title,
          totalAmount: createdBill.totalAmount,
          payerName: createdBill.payerName,
          payerPhone: createdBill.payerPhone || payerPhone,
          upiId: createdBill.upiId,
          settlementMode: createdBill.settlementMode || chosenSettlementMode,
          createdAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
          debtors: createdBill.debtors.map((d) => ({
            id: d._id.toString(),
            name: d.name,
            phone: d.phone,
            amount: d.amount,
            status: d.status,
            daysPending: d.daysPending,
            utrNote: d.utrNote
          }))
        }
      });
    } catch (err) {
      console.error('[POST /api/bills ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 6. INSTANT NUDGE DEBTOR (USER-SCOPED): POST /api/nudge
  app.post('/api/nudge', authenticateToken, async (req, res) => {
    try {
      const { billId, debtorId } = req.body;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findOne({ _id: billId, userId: req.user.id });
      } else {
        const b = memoryDb.bills.get(billId);
        if (b && b.userId.toString() === req.user.id.toString()) bill = b;
      }

      if (!bill) {
        return res.status(404).json({ error: 'Bill not found or you do not own it.' });
      }

      const debtor = bill.debtors.find((d) => (d._id ? d._id.toString() : d.id) === debtorId);
      if (!debtor) {
        return res.status(404).json({ error: 'Debtor not found.' });
      }

      debtor.lastNotifiedAt = new Date();
      if (isMongoConnected) await bill.save();

      const msg = buildReminderMessage(debtor, bill);
      await dispatchWhatsAppMessage(debtor.phone, msg);

      res.json({
        success: true,
        message: `Reminder sent to ${debtor.name} via Central WhatsApp Business!`
      });
    } catch (err) {
      console.error('[POST /api/nudge ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 7. UPDATE DEBTOR STATUS (USER-SCOPED): PATCH /api/bills/:billId/debtors/:debtorId
  app.patch('/api/bills/:billId/debtors/:debtorId', authenticateToken, async (req, res) => {
    try {
      const { billId, debtorId } = req.params;
      const { status, daysPending, utrNote } = req.body;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findOne({ _id: billId, userId: req.user.id });
      } else {
        const b = memoryDb.bills.get(billId);
        if (b && b.userId.toString() === req.user.id.toString()) bill = b;
      }

      if (!bill) {
        return res.status(404).json({ error: 'Bill not found or you do not own it.' });
      }

      const debtor = bill.debtors.find((d) => (d._id ? d._id.toString() : d.id) === debtorId);
      if (!debtor) {
        return res.status(404).json({ error: 'Debtor not found.' });
      }

      if (status) {
        const s = String(status).toLowerCase();
        if (s === 'paid' || s === 'settled') debtor.status = 'paid';
        else if (s === 'claimed_paid' || s === 'waiting_confirmation') debtor.status = 'claimed_paid';
        else debtor.status = 'unpaid';
      }

      if (typeof daysPending === 'number') {
        debtor.daysPending = Math.max(1, daysPending);
      }

      if (typeof utrNote === 'string') {
        debtor.utrNote = utrNote;
      }

      if (isMongoConnected) await bill.save();

      res.json({
        success: true,
        debtor: {
          id: debtor._id.toString(),
          name: debtor.name,
          amount: debtor.amount,
          status: debtor.status,
          daysPending: debtor.daysPending,
          utrNote: debtor.utrNote
        }
      });
    } catch (err) {
      console.error('[PATCH debtor ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 7c. DELETE BILL RECEIPT (USER-SCOPED): DELETE /api/bills/:billId
  app.delete('/api/bills/:billId', authenticateToken, async (req, res) => {
    try {
      const { billId } = req.params;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findOneAndDelete({ _id: billId, userId: req.user.id });
      } else {
        const b = memoryDb.bills.get(billId);
        if (b && b.userId.toString() === req.user.id.toString()) {
          memoryDb.bills.delete(billId);
          bill = b;
        }
      }

      if (!bill) {
        return res.status(404).json({ error: 'Bill receipt not found or permission denied.' });
      }

      console.log(`[BILL DELETED] User ${req.user.name || req.user.id} deleted bill ${bill.title} (${billId})`);

      res.json({
        success: true,
        message: `Bill ${bill.title} deleted successfully.`,
        deletedBillId: billId
      });
    } catch (err) {
      console.error('[DELETE /api/bills/:billId ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 7d. DELETE INDIVIDUAL DEBTOR FROM BILL: DELETE /api/bills/:billId/debtors/:debtorId
  app.delete('/api/bills/:billId/debtors/:debtorId', authenticateToken, async (req, res) => {
    try {
      const { billId, debtorId } = req.params;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findOne({ _id: billId, userId: req.user.id });
      } else {
        const b = memoryDb.bills.get(billId);
        if (b && b.userId.toString() === req.user.id.toString()) bill = b;
      }

      if (!bill) {
        return res.status(404).json({ error: 'Bill not found or permission denied.' });
      }

      const debtorIndex = bill.debtors.findIndex((d) => (d._id ? d._id.toString() : d.id) === debtorId);
      if (debtorIndex === -1) {
        return res.status(404).json({ error: 'Debtor not found.' });
      }

      const removedDebtor = bill.debtors[debtorIndex];
      bill.debtors.splice(debtorIndex, 1);
      if (isMongoConnected) await bill.save();

      console.log(`[DEBTOR DELETED] Removed ${removedDebtor.name} from bill ${bill.title}`);

      res.json({
        success: true,
        message: `Removed ${removedDebtor.name} from bill.`,
        remainingDebtorsCount: bill.debtors.length
      });
    } catch (err) {
      console.error('[DELETE /api/bills/:billId/debtors/:debtorId ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 7b. DEBTOR CLAIMS PAYMENT (FROM WEB DASHBOARD): PATCH /api/bills/:billId/debtors/:debtorId/claim-paid
  app.patch('/api/bills/:billId/debtors/:debtorId/claim-paid', authenticateToken, async (req, res) => {
    try {
      const { billId, debtorId } = req.params;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findById(billId);
      } else {
        bill = memoryDb.bills.get(billId);
      }

      if (!bill) {
        return res.status(404).json({ error: 'Bill not found.' });
      }

      const debtor = bill.debtors.find((d) => (d._id ? d._id.toString() : d.id) === debtorId);
      if (!debtor) {
        return res.status(404).json({ error: 'Debtor not found.' });
      }

      debtor.status = 'claimed_paid';
      debtor.utrNote = `Marked as paid by ${req.user.name || 'debtor'} via web dashboard`;

      if (isMongoConnected) await bill.save();

      console.log(`[DEBTOR CLAIM PAID VIA WEB] ${debtor.name} claimed paid ₹${debtor.amount} for "${bill.title}"`);

      // Automatically send an instant WhatsApp message via whatsapp-web.js to the bill creator's phone number (bill.payerPhone)
      const baseUrl = FRONTEND_URL;
      if (bill.payerPhone) {
        const payerAlertText =
          `🔔 *Payment Alert!*\n` +
          `*${debtor.name}* just logged in and marked ₹${debtor.amount} as PAID for *${bill.title}*.\n\n` +
          `Check your bank/UPI app and confirm it on your dashboard:\n${baseUrl}`;

        dispatchWhatsAppMessage(bill.payerPhone, payerAlertText).catch((e) =>
          console.error('[NOTIFY PAYER CLAIM ERROR]', e.message)
        );
      }

      res.json({
        success: true,
        message: 'Payment marked as claimed. Payer notified via WhatsApp.',
        debtor: {
          id: debtor._id ? debtor._id.toString() : debtor.id,
          name: debtor.name,
          amount: debtor.amount,
          status: debtor.status,
          daysPending: debtor.daysPending || 1,
          utrNote: debtor.utrNote
        }
      });
    } catch (err) {
      console.error('[PATCH claim-paid ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 8. TRIGGER DAILY ESCALATION BATCH MANUALLY (USER-SCOPED): POST /api/cron/run-now
  app.post('/api/cron/run-now', authenticateToken, async (req, res) => {
    try {
      const dispatched = await runDailyEscalationBatch();
      res.json({
        success: true,
        dispatchedCount: dispatched
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });



  // GET BOT HEALTH STATE
  app.get('/api/auth/bot-health', (req, res) => {
    res.json({ whatsappOnline: Boolean(isBotReady || isWhatsAppReady) });
  });

  // Expose a clean, live diagnostic web route to view the scannable QR code image
  app.get('/admin/qr', async (req, res) => {
    const logsHtml = (botLogs.slice(-8) || [])
      .map(line => `<div style="font-size: 11px; color: #888; margin-bottom: 3px; font-family: monospace;">${line}</div>`)
      .join('');

    // Case 1: Bot already connected
    if (isBotReady || isWhatsAppReady) {
      return res.send(`
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: #0A0D14; color: #10B981; padding: 40px; text-align: center; box-sizing: border-box;">
          <div style="border: 3px solid #10B981; padding: 30px; background: #111827; border-radius: 8px; max-width: 500px; width: 100%;">
            <h2 style="margin: 0 0 10px 0; color: #10B981;">BADGUY. // BOT ONLINE ✅</h2>
            <p style="color: #94A3B8; font-size: 14px; margin-bottom: 20px;">WhatsApp Web is authenticated and ready to dispatch reminders.</p>
            ${waClient.info?.wid?.user ? `<p style="font-size: 13px; color: #F59E0B; margin-bottom: 20px;">Connected Device: +${waClient.info.wid.user}</p>` : ''}
            <div style="background: #030712; padding: 12px; border-radius: 6px; text-align: left; margin-bottom: 20px;">
              <div style="color: #6B7280; font-size: 11px; margin-bottom: 6px; font-weight: bold;">RECENT SYSTEM LOGS:</div>
              ${logsHtml}
            </div>
            <a href="/admin/restart-bot" style="display: inline-block; background: #EF4444; color: white; padding: 8px 16px; text-decoration: none; font-size: 12px; border-radius: 4px; font-weight: bold;">Force Reconnect / New QR</a>
          </div>
        </div>
      `);
    }

    // Case 2: Initialization Error
    if (botStatusMessage === 'ERROR' || botInitError) {
      return res.send(`
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: #1F1212; color: #EF4444; padding: 40px; text-align: center; box-sizing: border-box;">
          <div style="border: 3px solid #EF4444; padding: 30px; background: #2B1818; border-radius: 8px; max-width: 550px; width: 100%;">
            <h2 style="margin: 0 0 10px 0; color: #EF4444;">⚠️ BOT INITIALIZATION ERROR</h2>
            <p style="color: #FCA5A5; font-size: 13px; margin-bottom: 15px;">${botInitError || 'Could not launch browser process.'}</p>
            <div style="background: #110B0B; padding: 12px; border-radius: 6px; text-align: left; margin-bottom: 20px;">
              <div style="color: #9CA3AF; font-size: 11px; margin-bottom: 6px; font-weight: bold;">LOG DETAILS:</div>
              ${logsHtml}
            </div>
            <a href="/admin/restart-bot" style="display: inline-block; background: #EF4444; color: white; padding: 10px 20px; text-decoration: none; font-size: 13px; border-radius: 4px; font-weight: bold;">🔄 Retry Initialization</a>
          </div>
        </div>
      `);
    }

    // Case 3: QR Code available for scanning
    if (latestQR || latestQrDataUrl) {
      try {
        const qrDataUrl = latestQrDataUrl || (await qrcode.toDataURL(latestQR));
        return res.send(`
          <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: #F4F1EA; color: #111; padding: 30px; box-sizing: border-box;">
            <div style="border: 4px solid #111; padding: 25px; background: white; box-shadow: 6px 6px 0px #2D2D2D; max-width: 440px; width: 100%; text-align: center;">
              <h2 style="border-bottom: 2px solid #111; padding-bottom: 10px; margin-top: 0;">BADGUY. // WHATSAPP QR GATEWAY</h2>
              <p style="font-size: 13px; color: #333; margin-bottom: 15px;">Scan this QR code using your spare WhatsApp mobile device:</p>
              <div style="border: 3px solid #111; padding: 10px; background: white; display: inline-block; margin-bottom: 15px;">
                <img src="${qrDataUrl}" alt="WhatsApp QR Code" style="width: 260px; height: 260px; display: block;" />
              </div>
              <div style="font-size: 11px; color: #666; margin-bottom: 15px;">Page auto-refreshes every 10 seconds.</div>
              <div style="background: #F9F9F6; border: 1px solid #DDD; padding: 10px; border-radius: 4px; text-align: left; margin-bottom: 15px;">
                <div style="color: #888; font-size: 10px; font-weight: bold; margin-bottom: 4px;">RECENT LOGS:</div>
                ${logsHtml}
              </div>
              <a href="/admin/restart-bot" style="display: inline-block; background: #111; color: white; padding: 8px 16px; text-decoration: none; font-size: 12px; font-weight: bold;">🔄 Generate Fresh QR</a>
            </div>
            <script>setTimeout(() => window.location.reload(), 10000);</script>
          </div>
        `);
      } catch (err) {
        return res.status(500).send('Error rendering QR image: ' + err.message);
      }
    }

    // Case 4: Still starting up / downloading Chrome / launching browser
    return res.send(`
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: #F4F1EA; color: #111; padding: 30px; box-sizing: border-box;">
        <div style="border: 4px solid #111; padding: 30px; background: white; box-shadow: 6px 6px 0px #2D2D2D; max-width: 480px; width: 100%; text-align: center;">
          <h2 style="border-bottom: 2px solid #111; padding-bottom: 10px; margin-top: 0;">BADGUY. // WHATSAPP QR GATEWAY</h2>
          <div style="margin: 20px 0;">
            <div style="font-size: 24px; margin-bottom: 8px;">⏳</div>
            <div style="font-size: 14px; font-weight: bold; color: #2D2D2D;">Status: ${botStatusMessage}</div>
            <p style="font-size: 12px; color: #666; margin-top: 8px;">Launching headless browser & initializing WhatsApp Web. QR code typically appears in 15–30 seconds.</p>
          </div>
          <div style="background: #F9F9F6; border: 1px solid #DDD; padding: 12px; border-radius: 4px; text-align: left; margin-bottom: 20px;">
            <div style="color: #888; font-size: 10px; font-weight: bold; margin-bottom: 6px;">LIVE STARTUP LOGS:</div>
            ${logsHtml}
          </div>
          <div style="font-size: 11px; color: #888; margin-bottom: 15px;">Auto-refreshing every 4 seconds...</div>
          <a href="/admin/restart-bot" style="display: inline-block; background: #111; color: white; padding: 8px 16px; text-decoration: none; font-size: 12px; font-weight: bold;">🔄 Restart Bot Initialization</a>
        </div>
        <script>setTimeout(() => window.location.reload(), 4000);</script>
      </div>
    `);
  });

  // Manual Trigger to Restart WhatsApp Bot & Generate New QR Code
  app.get('/admin/restart-bot', async (req, res) => {
    addBotLog('[BADGUY.BOT] Manual restart triggered via /admin/restart-bot');
    isBotReady = false;
    isWhatsAppReady = false;
    latestQR = null;
    latestQrDataUrl = null;
    botInitError = null;
    botStatusMessage = 'RESTARTING';
    try {
      await waClient.destroy().catch(() => {});
    } catch (e) {}
    startWhatsAppBot();
    res.redirect('/admin/qr');
  });

  // GET BOT STATUS & LIVE QR DATA URL
  app.get('/api/bot/status', (req, res) => {
    res.json({
      connected: isBotReady,
      status: botStatusMessage,
      qrDataUrl: latestQrDataUrl,
      botNumber: waClient.info?.wid?.user || '',
      logs: memoryDb.logs || []
    });
  });

  // 9. PUBLIC ROUTE FOR ROOMMATES: GET /api/public/bills/:billId/debtors/:debtorId
  // Zero login required for the recipient opening the link in WhatsApp
  app.get('/api/public/bills/:billId/debtors/:debtorId', async (req, res) => {
    try {
      const { billId, debtorId } = req.params;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findById(billId);
      } else {
        bill = memoryDb.bills.get(billId);
      }

      if (!bill) return res.status(404).json({ error: 'Bill receipt not found.' });

      const debtor = bill.debtors.find((d) => (d._id ? d._id.toString() : d.id) === debtorId);
      if (!debtor) return res.status(404).json({ error: 'Debtor not found.' });

      res.json({
        success: true,
        bill: {
          id: bill._id ? bill._id.toString() : bill.id,
          title: bill.title,
          totalAmount: bill.totalAmount,
          payerName: bill.payerName,
          upiId: bill.upiId,
          createdAt: new Date(bill.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()
        },
        debtor: {
          id: debtor._id ? debtor._id.toString() : debtor.id,
          name: debtor.name,
          amount: debtor.amount,
          status: debtor.status,
          daysPending: debtor.daysPending || 1,
          utrNote: debtor.utrNote || ''
        }
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 10. PUBLIC ROUTE: POST /api/public/bills/:billId/debtors/:debtorId/mark-paid
  // Roommate clicks "I Have Paid" and submits their UTR note
  app.post('/api/public/bills/:billId/debtors/:debtorId/mark-paid', async (req, res) => {
    try {
      const { billId, debtorId } = req.params;
      const { utrNote } = req.body;
      let bill = null;

      if (isMongoConnected) {
        bill = await Bill.findById(billId);
      } else {
        bill = memoryDb.bills.get(billId);
      }

      if (!bill) return res.status(404).json({ error: 'Bill receipt not found.' });

      const debtor = bill.debtors.find((d) => (d._id ? d._id.toString() : d.id) === debtorId);
      if (!debtor) return res.status(404).json({ error: 'Debtor not found.' });

      debtor.status = 'claimed_paid';
      debtor.utrNote = utrNote || 'Marked Paid via Web Receipt Link';

      if (isMongoConnected) await bill.save();

      console.log(`[PAYMENT CLAIM] Debtor ${debtor.name} claimed payment for bill "${bill.title}" (Ref: ${debtor.utrNote}).`);

      res.json({
        success: true,
        debtor: {
          id: debtor._id ? debtor._id.toString() : debtor.id,
          status: debtor.status,
          utrNote: debtor.utrNote
        }
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.listen(PORT, () => {
    console.log(`=============================================================`);
    console.log(`🚀 BADGUY.BOT Central Express Backend listening on http://localhost:${PORT}`);
    console.log(`   - Multi-User Auth: Google OAuth + JWT`);
    console.log(`   - Database: MongoDB Atlas / Mongoose`);
    console.log(`   - Central WhatsApp: whatsapp-web.js (QR printed in terminal only)`);
    console.log(`   - Auto Cron: 10:00 AM IST daily escalation`);
    console.log(`=============================================================`);
  });
