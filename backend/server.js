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
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');
const pino = require('pino');
require('dotenv').config({ path: path.join(__dirname, '.env') });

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
const AUTH_DIR = path.join(__dirname, 'baileys_auth_info');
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
    // Allow non-browser requests (mobile apps, curl, uptime monitors, server-to-server)
    if (!origin) return callback(null, true);

    const cleanOrigin = origin.replace(/\/$/, "");

    // 1. Explicitly configured origins or wildcard
    if (allowedOrigins.includes(cleanOrigin) || process.env.FRONTEND_URL === "*") {
      return callback(null, true);
    }
    // 2. All Vercel deployments (*.vercel.app)
    if (/^https:\/\/[a-zA-Z0-9-._]+\.vercel\.app$/.test(cleanOrigin)) {
      return callback(null, true);
    }
    // 3. All Render deployments (*.onrender.com)
    if (/^https:\/\/[a-zA-Z0-9-._]+\.onrender\.com$/.test(cleanOrigin)) {
      return callback(null, true);
    }
    // 4. Localhost & local network IP addresses in development
    if (/^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(cleanOrigin)) {
      return callback(null, true);
    }

    // Default: allow with permissive headers to prevent preflight 404/500 errors
    return callback(null, true);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"]
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

// Explicit fallback to ensure preflight OPTIONS requests always succeed with 204 No Content
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});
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
  const digits = cleanPhoneDigits(rawPhone).slice(-10);
  if (!digits || digits.length !== 10) return null;
  return `91${digits}@s.whatsapp.net`;
}

function cleanPhoneDigits(rawPhone) {
  if (!rawPhone) return '';
  return String(rawPhone).replace(/[^0-9]/g, '');
}
// --- 30-DAY ESCALATION MESSAGE BUILDER ---
function buildEscalationMessage(bill, debtor) {
  const days = Math.max(1, Number(debtor.daysPending) || 1);
  const baseUrl = (process.env.FRONTEND_URL || FRONTEND_URL || "https://bad-guy-ten.vercel.app").replace(/\/$/, "");
  const billId = bill._id ? bill._id.toString() : (bill.id || "");
  const debtorId = debtor._id ? debtor._id.toString() : (debtor.id || "");
  const payPageUrl = `${baseUrl}/pay/${billId}/${debtorId}`;

  const upiLink = `upi://pay?pa=${encodeURIComponent(bill.upiId || "")}&pn=${encodeURIComponent(bill.payerName || "")}&am=${debtor.amount}&cu=INR&tn=${encodeURIComponent(bill.title || "")}`;

  // Format with Indian commas so WhatsApp doesn't underline 4-digit numbers like 1800 as phone numbers
  const totalFormatted = Number(bill.totalAmount || 0).toLocaleString("en-IN");
  const shareFormatted = Number(debtor.amount || 0).toLocaleString("en-IN");

  // 1st Priority: WhatsApp Mode (default) | 2nd Priority: Website Login Mode
  const isWhatsAppMode = bill.settlementMode !== "website_login";

  const summaryBlock =
    `• *Expense:* ${bill.title} (Total: ₹${totalFormatted})\n` +
    `• *Paid By:* ${bill.payerName}\n` +
    `• *Your Share:* *₹${shareFormatted}*\n` +
    `• *UPI ID:* \`${bill.upiId || ""}\``;

  const actionBlock = isWhatsAppMode
    ? `*Pay via UPI:*\n${upiLink}\n\n` +
    `*Mark Settled:* Reply *PAID* in this chat or confirm at:\n${payPageUrl}`
    : `*View Bill & Pay:*\n${payPageUrl}`;

  // 30-Day Custom Message Schedule
  const dailyTemplates = {
    1: {
      header: `🧾 *BADGUY. // EXPENSE SPLIT*`,
      body: `Hi ${debtor.name}, *${bill.payerName}* split an expense with you for *${bill.title}*.`
    },
    2: {
      header: `🔔 *BADGUY. // DAY 2 REMINDER*`,
      body: `Hi ${debtor.name}, a quick reminder that your share of *₹${shareFormatted}* for *${bill.title}* is pending.`
    },
    3: {
      header: `🔔 *BADGUY. // DAY 3 REMINDER*`,
      body: `Hi ${debtor.name}, following up on your *₹${shareFormatted}* share for *${bill.title}*. Please settle when convenient.`
    },
    4: {
      header: `📌 *BADGUY. // DAY 4 FOLLOW-UP*`,
      body: `Hi ${debtor.name}, your payment of *₹${shareFormatted}* to *${bill.payerName}* is still pending. Please clear this today.`
    },
    5: {
      header: `📌 *BADGUY. // DAY 5 NOTICE*`,
      body: `Hi ${debtor.name}, it has been 5 days since *${bill.payerName}* covered *${bill.title}*. Kindly transfer your share of *₹${shareFormatted}*.`
    },
    6: {
      header: `⏳ *BADGUY. // DAY 6 NOTICE*`,
      body: `Hi ${debtor.name}, your balance of *₹${shareFormatted}* for *${bill.title}* remains unsettled. Please complete the transfer today.`
    },
    7: {
      header: `🗓️ *BADGUY. // 1 WEEK PENDING (DAY 7)*`,
      body: `Hi ${debtor.name}, this split has been open for a full week. Please settle *₹${shareFormatted}* with *${bill.payerName}* today.`
    },
    8: {
      header: `⏳ *BADGUY. // DAY 8 OVERDUE*`,
      body: `Hi ${debtor.name}, your share for *${bill.title}* is now over a week overdue. Please clear *₹${shareFormatted}* at the earliest.`
    },
    9: {
      header: `⏳ *BADGUY. // DAY 9 OVERDUE*`,
      body: `Hi ${debtor.name}, *${bill.payerName}* is still awaiting your *₹${shareFormatted}* transfer for *${bill.title}*.`
    },
    10: {
      header: `⚠️ *BADGUY. // 10 DAYS PENDING*`,
      body: `Hi ${debtor.name}, it has been 10 days since *${bill.title}* was paid. Please prioritize settling *₹${shareFormatted}* today.`
    },
    11: {
      header: `📌 *BADGUY. // DAY 11 OVERDUE*`,
      body: `Hi ${debtor.name}, daily automated reminder: *₹${shareFormatted}* is still due to *${bill.payerName}* for *${bill.title}*.`
    },
    12: {
      header: `📌 *BADGUY. // DAY 12 OVERDUE*`,
      body: `Hi ${debtor.name}, your payment of *₹${shareFormatted}* for *${bill.title}* is delayed by 12 days. Please close this balance today.`
    },
    13: {
      header: `⏳ *BADGUY. // DAY 13 OVERDUE*`,
      body: `Hi ${debtor.name}, please take a moment to transfer *₹${shareFormatted}* to *${bill.payerName}* and mark this bill settled.`
    },
    14: {
      header: `⚠️ *BADGUY. // 2 WEEKS OVERDUE (DAY 14)*`,
      body: `Hi ${debtor.name}, two weeks have passed since *${bill.payerName}* covered *${bill.title}*. Please clear your *₹${shareFormatted}* share immediately.`
    },
    15: {
      header: `⚠️ *BADGUY. // DAY 15 ESCALATION*`,
      body: `Hi ${debtor.name}, half a month has passed. Your share of *₹${shareFormatted}* for *${bill.title}* requires immediate settlement.`
    },
    16: {
      header: `📢 *BADGUY. // DAY 16 ESCALATION*`,
      body: `Hi ${debtor.name}, automated collection notice: *₹${shareFormatted}* remains unpaid to *${bill.payerName}* for *${bill.title}*.`
    },
    17: {
      header: `📢 *BADGUY. // DAY 17 ESCALATION*`,
      body: `Hi ${debtor.name}, delaying small settlements puts an unfair burden on *${bill.payerName}*. Please pay *₹${shareFormatted}* today.`
    },
    18: {
      header: `⚠️ *BADGUY. // DAY 18 ESCALATION*`,
      body: `Hi ${debtor.name}, 18 days overdue. Please transfer *₹${shareFormatted}* for *${bill.title}* to stop these daily alerts.`
    },
    19: {
      header: `⚠️ *BADGUY. // DAY 19 ESCALATION*`,
      body: `Hi ${debtor.name}, your pending balance of *₹${shareFormatted}* for *${bill.title}* is still unverified. Please settle up now.`
    },
    20: {
      header: `❗ *BADGUY. // 20 DAYS OVERDUE*`,
      body: `Hi ${debtor.name}, your payment of *₹${shareFormatted}* to *${bill.payerName}* is now 20 days overdue. Please clear this immediately.`
    },
    21: {
      header: `❗ *BADGUY. // 3 WEEKS OVERDUE (DAY 21)*`,
      body: `Hi ${debtor.name}, it has been three full weeks since *${bill.title}*. Please settle *₹${shareFormatted}* with *${bill.payerName}* today.`
    },
    22: {
      header: `⚠️ *BADGUY. // DAY 22 STRICT NOTICE*`,
      body: `Hi ${debtor.name}, your *₹${shareFormatted}* dues for *${bill.title}* are seriously delayed. Please initiate the UPI transfer now.`
    },
    23: {
      header: `⚠️ *BADGUY. // DAY 23 STRICT NOTICE*`,
      body: `Hi ${debtor.name}, *${bill.payerName}* covered your share 23 days ago. Please return *₹${shareFormatted}* today.`
    },
    24: {
      header: `⏳ *BADGUY. // DAY 24 STRICT NOTICE*`,
      body: `Hi ${debtor.name}, 24 days pending. Automated reminders will continue daily until *₹${shareFormatted}* is settled.`
    },
    25: {
      header: `❗ *BADGUY. // 25 DAYS OVERDUE*`,
      body: `Hi ${debtor.name}, 25 days have elapsed since *${bill.title}*. Please clear your *₹${shareFormatted}* balance without further delay.`
    },
    26: {
      header: `❗ *BADGUY. // DAY 26 DEFAULT NOTICE*`,
      body: `Hi ${debtor.name}, your unpaid share of *₹${shareFormatted}* to *${bill.payerName}* is approaching one full month overdue.`
    },
    27: {
      header: `❗ *BADGUY. // DAY 27 DEFAULT NOTICE*`,
      body: `Hi ${debtor.name}, please settle your long-pending *₹${shareFormatted}* share for *${bill.title}* today.`
    },
    28: {
      header: `🚨 *BADGUY. // 4 WEEKS OVERDUE (DAY 28)*`,
      body: `Hi ${debtor.name}, four weeks have passed and *₹${shareFormatted}* for *${bill.title}* is still unpaid to *${bill.payerName}*.`
    },
    29: {
      header: `🚨 *BADGUY. // DAY 29 FINAL WARNING*`,
      body: `Hi ${debtor.name}, tomorrow marks 30 days of non-payment for *${bill.title}*. Please transfer *₹${shareFormatted}* immediately.`
    },
    30: {
      header: `🚨 *BADGUY. // 30 DAYS OVERDUE — MONTHLY DEFAULT*`,
      body: `Hi ${debtor.name}, your share of *₹${shareFormatted}* for *${bill.title}* has been unpaid for a full month (30 days). Please complete the transfer to *${bill.payerName}* immediately.`
    }
  };

  // Fallback for Day 31+
  const selected = dailyTemplates[days] || {
    header: `🚨 *BADGUY. // CRITICAL OVERDUE (DAY ${days})*`,
    body: `Hi ${debtor.name}, your payment of *₹${shareFormatted}* to *${bill.payerName}* for *${bill.title}* is overdue by ${days} days. Daily alerts will persist until this balance is cleared.`
  };

  return (
    `${selected.header}\n\n` +
    `${selected.body}\n\n` +
    `${summaryBlock}\n\n` +
    `${actionBlock}`
  );
}

function buildReminderMessage(debtor, bill) {
  return buildEscalationMessage(bill, debtor);
}

// --- CENTRALIZED BAILEYS WHATSAPP BUSINESS BOT ---
let isBotReady = false;
let isWhatsAppReady = false;
let PendingWhatsAppQueue = [];
let botStatusMessage = 'INITIALIZING';
let botInitError = null;
let latestQrDataUrl = null;
let latestQR = null;
let botLogs = [];
let sock = null;
let isBotInitializing = false;
const jidToPhoneCache = new Map();
const phoneToJidCache = new Map();

function addBotLog(msg) {
  const time = new Date().toLocaleTimeString('en-US', { hour12: false });
  const line = `[${time}] ${msg}`;
  botLogs.push(line);
  if (botLogs.length > 25) botLogs.shift();
  console.log(line);
}

// --- UNIFIED SEND WHATSAPP MESSAGE HELPER ---
async function sendWhatsAppMessage(rawPhone, text) {
  if (!sock || !isWhatsAppReady) {
    console.error('[BADGUY.BOT] ❌ Cannot send message: Baileys socket is not ready.');
    throw new Error('WhatsApp bot is not connected yet.');
  }

  // Strip all non-digits and take the last 10 digits (Indian mobile number)
  const digits = String(rawPhone || '').replace(/\D/g, '');
  const phone10 = digits.slice(-10);
  if (phone10.length !== 10) {
    console.error(`[BADGUY.BOT] ❌ Invalid phone number: ${rawPhone}`);
    throw new Error(`Invalid 10-digit phone number: ${rawPhone}`);
  }

  const formattedNumber = `91${phone10}`;
  let targetJid = `${formattedNumber}@s.whatsapp.net`;

  try {
    // Verify number on WhatsApp and get exact JID (handles LID/JID mapping)
    const [result] = await sock.onWhatsApp(formattedNumber);
    if (result && result.exists && result.jid) {
      targetJid = result.jid;
    } else {
      console.warn(`[BADGUY.BOT] ⚠️ Number +${formattedNumber} not confirmed via onWhatsApp, attempting direct send to ${targetJid}`);
    }

    // Cache mapping between JID and phone10 so incoming replies from LIDs are instantly resolved
    jidToPhoneCache.set(targetJid, phone10);
    phoneToJidCache.set(phone10, targetJid);

    console.log(`[BADGUY.BOT] 📤 Sending WhatsApp message to ${targetJid}...`);
    const sentMsg = await sock.sendMessage(targetJid, { text: String(text) });
    console.log(`[BADGUY.BOT] ✅ Message delivered to ${targetJid} (ID: ${sentMsg?.key?.id})`);
    return { ...sentMsg, success: true };
  } catch (err) {
    console.error(`[BADGUY.BOT] ❌ Failed to send message to ${targetJid}:`, err.message);
    throw err;
  }
}

// Alias for backwards compatibility across internal code
const dispatchWhatsAppMessage = sendWhatsAppMessage;

async function startWhatsAppBot() {
  if (isBotInitializing) {
    console.log('[BADGUY.BOT] WhatsApp initialization already in progress, skipping duplicate call.');
    return;
  }
  isBotInitializing = true;
  botStatusMessage = 'CONNECTING';
  botInitError = null;
  addBotLog('[BADGUY.BOT] Initializing Baileys WhatsApp client (pure Node.js)...');

  try {
    if (!fs.existsSync(AUTH_DIR)) {
      fs.mkdirSync(AUTH_DIR, { recursive: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version, isLatest } = await fetchLatestBaileysVersion().catch(() => ({
      version: [2, 3000, 1015901307],
      isLatest: false
    }));

    addBotLog(`[BADGUY.BOT] Baileys version: v${version.join('.')}, isLatest: ${isLatest}`);

    if (sock) {
      try {
        sock.ev.removeAllListeners('connection.update');
        sock.ev.removeAllListeners('creds.update');
        sock.ev.removeAllListeners('messages.upsert');
      } catch (e) { }
    }

    sock = makeWASocket({
      version,
      logger: pino({ level: 'silent' }),
      auth: state,
      printQRInTerminal: false,
      browser: ['Badguy Bot', 'Chrome', '1.0.0'],
      syncFullHistory: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        latestQR = qr;
        try {
          latestQrDataUrl = await qrcode.toDataURL(qr);
        } catch (e) { }
        isBotReady = false;
        isWhatsAppReady = false;
        botStatusMessage = 'AWAITING_ADMIN_SCAN';
        console.log('\n=============================================================');
        console.log('[BADGUY.BOT] SCAN THIS QR CODE WITH YOUR WHATSAPP:');
        console.log('=============================================================\n');
        console.log('[BADGUY.BOT] New QR code generated. View it at your /admin/qr route.');
        try {
          qrcodeTerminal.generate(qr, { small: true });
        } catch (e) { }
      }

      if (connection === 'open') {
        isBotReady = true;
        isWhatsAppReady = true;
        latestQR = null;
        latestQrDataUrl = null;
        botStatusMessage = 'CONNECTED';
        console.log('=============================================================');
        console.log('✅ [BADGUY.BOT] Baileys WhatsApp Socket Connected & Ready!');
        console.log('=============================================================');
        addBotLog('✅ [BADGUY.BOT] Baileys WhatsApp Socket Connected & Ready!');
      } else if (connection === 'close') {
        isBotReady = false;
        isWhatsAppReady = false;
        botStatusMessage = 'DISCONNECTED';

        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        console.warn(`[BADGUY.BOT] Baileys connection closed (status: ${statusCode}). Reconnect: ${shouldReconnect}`);
        addBotLog(`[BADGUY.BOT] Disconnected (status: ${statusCode}). Reconnect: ${shouldReconnect}`);

        if (shouldReconnect) {
          setTimeout(() => {
            startWhatsAppBot();
          }, 3000);
        } else {
          console.warn('[BADGUY.BOT] Logged out from WhatsApp. Clear baileys_auth_info and restart.');
          addBotLog('[BADGUY.BOT] Logged out from WhatsApp.');
        }
      }
    });

    // --- TWO-WAY INBOUND WHATSAPP REPLY ENGINE ---
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      try {
        if (!messages || !Array.isArray(messages)) return;
        for (const msg of messages) {
          if (!msg.message || msg.key.fromMe) continue;

          const remoteJid = msg.key.remoteJid;
          if (!remoteJid || remoteJid === 'status@broadcast') continue;

          // Unwrap ephemeral, viewOnce, or media messages to get the text content
          const innerMessage =
            msg.message.ephemeralMessage?.message ||
            msg.message.viewOnceMessage?.message ||
            msg.message.viewOnceMessageV2?.message ||
            msg.message.documentWithCaptionMessage?.message ||
            msg.message;

          const rawBody = (
            innerMessage.conversation ||
            innerMessage.extendedTextMessage?.text ||
            innerMessage.imageMessage?.caption ||
            innerMessage.videoMessage?.caption ||
            innerMessage.buttonsResponseMessage?.selectedButtonId ||
            innerMessage.templateButtonReplyMessage?.selectedId ||
            innerMessage.listResponseMessage?.singleSelectReply?.selectedRowId ||
            ''
          ).trim();
          if (!rawBody) continue;

          const textBody = rawBody.toUpperCase();
          const baseUrl = FRONTEND_URL;

          // Extract sender's 10-digit phone number across normal JIDs and WhatsApp LIDs (@lid)
          const candidateJids = [];
          if (remoteJid) candidateJids.push(remoteJid);
          if (msg.key.remoteJidAlt) candidateJids.push(msg.key.remoteJidAlt);
          if (msg.key.participantAlt) candidateJids.push(msg.key.participantAlt);
          if (msg.key.participant) candidateJids.push(msg.key.participant);

          let senderPhone = '';
          // 1. Check in-memory JID cache (populated when bot sent reminders to debtor)
          for (const jid of candidateJids) {
            if (jidToPhoneCache.has(jid)) {
              senderPhone = jidToPhoneCache.get(jid);
              break;
            }
          }

          // 2. If not found in cache and remoteJid is @lid, try Baileys internal signal LID mapping
          if (!senderPhone && remoteJid.endsWith('@lid') && sock?.signalRepository?.lidMapping?.getPNForLID) {
            try {
              const mappedPn = await sock.signalRepository.lidMapping.getPNForLID(remoteJid);
              if (mappedPn) candidateJids.push(mappedPn);
            } catch (lidErr) { }
          }

          // 3. Extract phone digits from standard @s.whatsapp.net JID
          if (!senderPhone) {
            for (const jid of candidateJids) {
              if (typeof jid === 'string' && jid.endsWith('@s.whatsapp.net')) {
                const digits = jid.replace(/\D/g, '');
                if (digits.length >= 10) {
                  senderPhone = digits.slice(-10);
                  break;
                }
              }
            }
          }

          // 4. Fallback: extract digits from non-LID JIDs
          if (!senderPhone) {
            for (const jid of candidateJids) {
              if (typeof jid === 'string' && !jid.endsWith('@lid')) {
                const digits = jid.split('@')[0].replace(/\D/g, '');
                if (digits.length >= 10) {
                  senderPhone = digits.slice(-10);
                  break;
                }
              }
            }
          }

          console.log(`[BADGUY.BOT] 📩 Inbound WhatsApp from ${remoteJid} (Phone: ${senderPhone || 'unknown'}): "${rawBody}"`);

          const replySender = async (replyText) => {
            try {
              try {
                await sock.sendMessage(remoteJid, { text: replyText }, { quoted: msg });
              } catch (quoteErr) {
                await sock.sendMessage(remoteJid, { text: replyText });
              }
              console.log(`[BADGUY.BOT] 📤 Sent reply to ${remoteJid}`);
            } catch (replyErr) {
              console.error('[BADGUY.BOT] ❌ Error sending reply to', remoteJid, replyErr.message);
            }
          };

          // =========================================================================
          // CASE B: PAYER REPLIES "CONFIRM ..." OR "REJECT ..."
          // =========================================================================
          const isPayerConfirm = textBody.startsWith('CONFIRM') || textBody === 'YES' || textBody.startsWith('YES ');
          const isPayerReject = textBody.startsWith('REJECT') || textBody === 'NO' || textBody.startsWith('NO ');

          if (isPayerConfirm || isPayerReject) {
            let foundBill = null;
            let targetDebtor = null;

            const allBills = isMongoConnected ? await Bill.find({ 'debtors.status': 'claimed_paid' }) : Array.from(memoryDb.bills.values());
            for (const b of allBills) {
              const pDigits = cleanPhoneDigits(b.payerPhone);
              if (senderPhone && pDigits && pDigits.slice(-10) === senderPhone) {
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

            if (foundBill && targetDebtor) {
              if (isPayerConfirm) {
                targetDebtor.status = 'paid';
                targetDebtor.utrNote = `Confirmed by ${foundBill.payerName} via WhatsApp`;
                if (isMongoConnected) await foundBill.save();

                console.log(`[PAYER CONFIRM] ${foundBill.payerName} confirmed payment for ${targetDebtor.name} on "${foundBill.title}"`);

                await replySender(
                  `🎉 Confirmed! *${targetDebtor.name}*'s share of ₹${targetDebtor.amount} for *${foundBill.title}* is now marked SETTLED.`
                );

                await sendWhatsAppMessage(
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

                await replySender(
                  `⚠️ Got it. Marked *${targetDebtor.name}* back to UNPAID and resumed daily reminders.`
                );

                await sendWhatsAppMessage(
                  targetDebtor.phone,
                  `⚠️ *Payment Not Found:* *${foundBill.payerName}* checked their bank account and hasn't received ₹${targetDebtor.amount} for *${foundBill.title}* yet. Daily reminders remain active.`
                ).catch((e) => console.error('[NOTIFY DEBTOR ERROR]', e.message));

                return;
              }
            }
          }

          // =========================================================================
          // CASE A: DEBTOR REPLIES "PAID" (or "paid", "done", "sent", "settled")
          // =========================================================================
          const isDebtorPaid =
            textBody.includes('PAID') ||
            textBody.includes('DONE') ||
            textBody.includes('SENT') ||
            textBody.includes('SETTLED') ||
            textBody.includes('PAYMENT COMPLETED') ||
            textBody.includes('PAYMENT DONE') ||
            textBody.startsWith('PAID') ||
            textBody.startsWith('DONE') ||
            textBody.startsWith('SENT');

          if (isDebtorPaid) {
            let matchedBill = null;
            let matchedDebtor = null;
            let alreadyClaimedDebtor = null;
            let alreadyClaimedBill = null;

            const allBills = isMongoConnected ? await Bill.find() : Array.from(memoryDb.bills.values());
            for (const bill of allBills) {
              for (const debtor of bill.debtors) {
                const dDigits = cleanPhoneDigits(debtor.phone);
                if (senderPhone && dDigits.slice(-10) === senderPhone) {
                  if (debtor.status === 'unpaid' && !matchedBill) {
                    matchedBill = bill;
                    matchedDebtor = debtor;
                  } else if (debtor.status === 'claimed_paid' && !alreadyClaimedBill) {
                    alreadyClaimedBill = bill;
                    alreadyClaimedDebtor = debtor;
                  }
                }
              }
            }

            if (matchedBill && matchedDebtor) {
              // ENFORCE SETTLEMENT MODE
              if (matchedBill.settlementMode === 'website_login') {
                console.log(`[SETTLEMENT MODE ENFORCEMENT] ${matchedDebtor.name} replied PAID, but bill "${matchedBill.title}" requires website confirmation`);
                const bId = matchedBill._id ? matchedBill._id.toString() : (matchedBill.id || '');
                const dId = matchedDebtor._id ? matchedDebtor._id.toString() : (matchedDebtor.id || '');
                const portalPayUrl = `${baseUrl}/pay/${bId}/${dId}`;
                await replySender(
                  `🌐 *Website Confirmation Required:* For *${matchedBill.title}*, *${matchedBill.payerName}* requires you to confirm payment on the website.\n\nPlease log in here to view your bill receipt & click "I Have Paid": ${portalPayUrl}`
                );
                return;
              }

              // Update debtor status to claimed_paid
              matchedDebtor.status = 'claimed_paid';
              matchedDebtor.utrNote = `Replied "${rawBody}" via WhatsApp Chat`;
              if (isMongoConnected) await matchedBill.save();

              console.log(`[DEBTOR PAID REPLY] ${matchedDebtor.name} replied PAID for "${matchedBill.title}"`);

              // Reply to debtor
              await replySender(
                `✅ Got it, *${matchedDebtor.name}*! I've paused your reminders for *${matchedBill.title}* (₹${matchedDebtor.amount}) and notified *${matchedBill.payerName}* to confirm receipt.`
              );

              // Notify payer
              if (matchedBill.payerPhone) {
                const payerAlertText =
                  `🔔 *Payment Claimed!*\n` +
                  `*${matchedDebtor.name}* just replied *PAID* for *${matchedBill.title}* (₹${matchedDebtor.amount}).\n\n` +
                  `Please check your UPI/Bank app:\n` +
                  `✅ Reply *CONFIRM ${matchedDebtor.name}* to mark settled\n` +
                  `❌ Reply *REJECT ${matchedDebtor.name}* to resume their daily reminders\n` +
                  `🔗 Or verify on dashboard: ${baseUrl}`;

                await sendWhatsAppMessage(matchedBill.payerPhone, payerAlertText).catch((e) =>
                  console.error('[NOTIFY PAYER ERROR]', e.message)
                );
              }
            } else if (alreadyClaimedDebtor && alreadyClaimedBill) {
              await replySender(
                `ℹ️ Hi *${alreadyClaimedDebtor.name}*, your payment for *${alreadyClaimedBill.title}* (₹${alreadyClaimedDebtor.amount}) has already been recorded and is awaiting *${alreadyClaimedBill.payerName}*'s confirmation. Reminders are paused!`
              );
            } else {
              console.log(`[BADGUY.BOT] ⚠️ Debtor replied "${rawBody}" but no unpaid bill found for phone "${senderPhone || remoteJid}".`);
              await replySender(
                `👋 Thanks for the message! I received your *"${rawBody}"* confirmation, but I couldn't find an active unpaid bill linked to this WhatsApp number (${senderPhone || 'unknown'}).\n\nIf you recently split a bill, please check with your friend to make sure your exact 10-digit WhatsApp number was registered.`
              );
            }
          }
        }
      } catch (err) {
        console.error('[BADGUY.BOT] Inbound message error:', err.message);
      }
    });

  } catch (err) {
    botStatusMessage = 'ERROR';
    botInitError = err.message;
    addBotLog(`[BADGUY.BOT] WhatsApp init error: ${err.message}`);
    console.error('[BADGUY.BOT] WhatsApp init error:', err);
  } finally {
    isBotInitializing = false;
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
            await sendWhatsAppMessage(debtor.phone, msg);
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
          await sendWhatsAppMessage(debtor.phone, msg).catch(() => { });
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
      `Keep it secret. Don't share it with anyone!`;


    console.log(
      `[WHATSAPP OTP GENERATED] OTP generated for +91${phone} (${req.user.name})`
    );

    const isReady = Boolean(isBotReady || isWhatsAppReady);

    if (!isReady) {
      return res.status(503).json({
        error: 'WhatsApp dispatch bot is currently initializing. Please try again in 5 seconds.'
      });
    }

    try {
      const sendRes = await sendWhatsAppMessage(phone, otpMessage);
      if (!sendRes.success) {
        throw new Error(sendRes.error || sendRes.note || 'Failed to dispatch WhatsApp message');
      }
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
      try {
        await sendWhatsAppMessage(debtor.phone, msg);
      } catch (err) {
        console.error(`[DISPATCH ERROR] Failed for ${debtor.name}:`, err.message);
      }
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
    await sendWhatsAppMessage(debtor.phone, msg);

    res.json({
      success: true,
      message: `Reminder sent to ${debtor.name} via Central WhatsApp Business!`
    });
  } catch (err) {
    console.error('[POST /api/nudge ERROR]', err);
    res.status(500).json({ error: err.message });
  }
});

// 6b. INSTANT NUDGE DEBTOR (URL PARAMETERS ALIAS): POST /api/bills/:billId/nudge/:debtorId
app.post('/api/bills/:billId/nudge/:debtorId', authenticateToken, async (req, res) => {
  req.body = { ...req.body, billId: req.params.billId, debtorId: req.params.debtorId };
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
    await sendWhatsAppMessage(debtor.phone, msg);

    res.json({
      success: true,
      message: `Reminder sent to ${debtor.name} via Central WhatsApp Business!`
    });
  } catch (err) {
    console.error('[POST /api/bills/:billId/nudge/:debtorId ERROR]', err);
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

    // Automatically send an instant WhatsApp message to the bill creator's phone number (bill.payerPhone)
    const baseUrl = FRONTEND_URL;
    if (bill.payerPhone) {
      const payerAlertText =
        `🔔 *Payment Alert!*\n` +
        `*${debtor.name}* just logged in and marked ₹${debtor.amount} as PAID for *${bill.title}*.\n\n` +
        `Check your bank/UPI app and confirm it on your dashboard:\n${baseUrl}`;

      sendWhatsAppMessage(bill.payerPhone, payerAlertText).catch((e) =>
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

  const connectedUser = sock?.user?.id ? sock.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';

  // Case 1: Bot already connected
  if (isBotReady || isWhatsAppReady) {
    return res.send(`
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: #0A0D14; color: #10B981; padding: 40px; text-align: center; box-sizing: border-box;">
          <div style="border: 3px solid #10B981; padding: 30px; background: #111827; border-radius: 8px; max-width: 500px; width: 100%;">
            <h2 style="margin: 0 0 10px 0; color: #10B981;">BADGUY. // BOT ONLINE ✅</h2>
            <p style="color: #94A3B8; font-size: 14px; margin-bottom: 20px;">Baileys WhatsApp Socket is authenticated and ready to dispatch reminders.</p>
            ${connectedUser ? `<p style="font-size: 13px; color: #F59E0B; margin-bottom: 20px;">Connected Device: +${connectedUser}</p>` : ''}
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
            <p style="color: #FCA5A5; font-size: 13px; margin-bottom: 15px;">${botInitError || 'Could not connect WhatsApp socket.'}</p>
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

  // Case 4: Still starting up / connecting socket
  return res.send(`
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: monospace; background: #F4F1EA; color: #111; padding: 30px; box-sizing: border-box;">
        <div style="border: 4px solid #111; padding: 30px; background: white; box-shadow: 6px 6px 0px #2D2D2D; max-width: 480px; width: 100%; text-align: center;">
          <h2 style="border-bottom: 2px solid #111; padding-bottom: 10px; margin-top: 0;">BADGUY. // WHATSAPP QR GATEWAY</h2>
          <div style="margin: 20px 0;">
            <div style="font-size: 24px; margin-bottom: 8px;">⏳</div>
            <div style="font-size: 14px; font-weight: bold; color: #2D2D2D;">Status: ${botStatusMessage}</div>
            <p style="font-size: 12px; color: #666; margin-top: 8px;">Connecting Baileys pure Node.js WhatsApp socket. QR code appears in seconds.</p>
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
    if (sock) {
      sock.end(new Error('Manual restart'));
    }
  } catch (e) { }
  isBotInitializing = false;
  setTimeout(() => {
    startWhatsAppBot();
  }, 1000);
  res.redirect('/admin/qr');
});

// GET BOT STATUS & LIVE QR DATA URL
app.get('/api/bot/status', (req, res) => {
  const botNumber = sock?.user?.id ? sock.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';
  res.json({
    connected: Boolean(isBotReady || isWhatsAppReady),
    status: botStatusMessage,
    qrDataUrl: latestQrDataUrl,
    botNumber: botNumber,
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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`=============================================================`);
  console.log(`🚀 BADGUY.BOT Central Express Backend listening on http://localhost:${PORT}`);
  console.log(`   - Multi-User Auth: Google OAuth + JWT`);
  console.log(`   - Database: MongoDB Atlas / Mongoose`);
  console.log(`   - Central WhatsApp: Baileys pure Node.js (Web QR at /admin/qr)`);
  console.log(`   - Auto Cron: 10:00 AM IST daily escalation`);
  console.log(`=============================================================`);
});
