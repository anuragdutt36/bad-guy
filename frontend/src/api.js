// Dynamic API Base URL:
// In production (Vercel), points to the Render backend via VITE_API_URL (e.g. https://badguy-backend.onrender.com)
// In local development, falls back to '/api' which Vite proxies to http://localhost:4000
const rawApiUrl = (import.meta.env.VITE_API_URL || "").trim().replace(/\/$/, "");
export const API_BASE = rawApiUrl
  ? (rawApiUrl.endsWith("/api") ? rawApiUrl : `${rawApiUrl}/api`)
  : "/api";

export function getAuthToken() {
  return localStorage.getItem('settle_os_token');
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('settle_os_token', token);
  } else {
    localStorage.removeItem('settle_os_token');
  }
}

export function getAuthHeaders() {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export async function loginWithGoogleApi(credential, isDemo = false, demoUser = null) {
  const res = await fetch(`${API_BASE}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential, isDemo, demoUser })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  const data = await res.json();
  if (data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export async function fetchCurrentUserApi() {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        setAuthToken(null);
      }
      return null;
    }
    return await res.json();
  } catch (err) {
    console.warn('[API] Failed to fetch current user:', err);
    return null;
  }
}

export async function fetchBills() {
  try {
    const res = await fetch(`${API_BASE}/bills`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        setAuthToken(null);
      }
      throw new Error(`HTTP error ${res.status}`);
    }
    return await res.json();
  } catch (err) {
    console.warn('[API] Failed to fetch bills:', err);
    return null;
  }
}

export async function createBillApi(billData) {
  const res = await fetch(`${API_BASE}/bills`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(billData)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function updateDebtorApi(billId, debtorId, updates) {
  const res = await fetch(`${API_BASE}/bills/${billId}/debtors/${debtorId}`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify(updates)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function nudgeDebtorApi(billId, debtorId) {
  const res = await fetch(`${API_BASE}/nudge`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ billId, debtorId })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function runCronNowApi() {
  const res = await fetch(`${API_BASE}/cron/run-now`, {
    method: 'POST',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function fetchBotStatus() {
  try {
    const res = await fetch(`${API_BASE}/bot/status`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('[API] Failed to fetch bot status:', err);
    return null;
  }
}

export async function sendTestMessageApi(payload) {
  const res = await fetch(`${API_BASE}/test-message`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function addContactApi(contactData) {
  const res = await fetch(`${API_BASE}/contacts`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(contactData)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function fetchMyLedgerApi() {
  const res = await fetch(`${API_BASE}/bills/my-ledger`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function claimPaidApi(billId, debtorId) {
  const res = await fetch(`${API_BASE}/bills/${billId}/debtors/${debtorId}/claim-paid`, {
    method: 'PATCH',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function patchProfileApi(profileData) {
  const res = await fetch(`${API_BASE}/auth/profile`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify(profileData)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function sendWhatsappOtpApi(payload) {
  const res = await fetch(`${API_BASE}/auth/send-whatsapp-otp`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function verifyWhatsappOtpApi(payload) {
  const res = await fetch(`${API_BASE}/auth/verify-whatsapp-otp`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function updateProfileApi(profileData) {
  return patchProfileApi(profileData);
}

// Public API for friend payment portal without login
export async function fetchPublicBillApi(billId, debtorId) {
  const res = await fetch(`${API_BASE}/public/bills/${billId}/debtors/${debtorId}`);
  if (!res.ok) {
    throw new Error(`HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function markPaidPublicApi(billId, debtorId, utrNote) {
  const res = await fetch(`${API_BASE}/public/bills/${billId}/debtors/${debtorId}/mark-paid`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ utrNote })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function deleteBillApi(billId) {
  const res = await fetch(`${API_BASE}/bills/${billId}`, {
    method: "DELETE",
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}

export async function deleteDebtorApi(billId, debtorId) {
  const res = await fetch(`${API_BASE}/bills/${billId}/debtors/${debtorId}`, {
    method: "DELETE",
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `HTTP error ${res.status}`);
  }
  return await res.json();
}
