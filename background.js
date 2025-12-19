// background.js
console.log("SenderInsights background service worker loaded");

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";
const CACHE_TTL = 6 * 60 * 60 * 1000; // 6 hours
const MAX_MESSAGES = 200; // safety cap

/* ---------- Auth ---------- */
function getToken(interactive = false) {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, token => {
      if (chrome.runtime.lastError || !token) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(token);
      }
    });
  });
}

/* ---------- Gmail fetch ---------- */
async function gmailFetch(token, url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error(`Gmail API ${res.status}`);
  return res.json();
}

/* ---------- Cache helpers ---------- */
function getCached(email) {
  return new Promise(resolve => {
    chrome.storage.local.get(email, data => {
      const entry = data[email];
      if (!entry) return resolve(null);
      if (Date.now() - entry.timestamp > CACHE_TTL) return resolve(null);
      resolve(entry.data);
    });
  });
}

function setCache(email, data) {
  chrome.storage.local.set({
    [email]: { timestamp: Date.now(), data }
  });
}

/* ---------- Core calculation ---------- */
async function calculateSenderInsights(email) {
  // 1️⃣ Cache first
  const cached = await getCached(email);
  if (cached) return cached;

  const token = await getToken(true);

  const after = Math.floor(Date.now() / 1000) - 30 * 24 * 3600;

  let messages = [];
  let pageToken = null;

  // 2️⃣ Pagination
  do {
    let url =
      `${GMAIL_API}/messages?q=from:${email} after:${after}&maxResults=50`;
    if (pageToken) url += `&pageToken=${pageToken}`;

    const res = await gmailFetch(token, url);
    messages.push(...(res.messages || []));
    pageToken = res.nextPageToken;

  } while (pageToken && messages.length < MAX_MESSAGES);

  let total = messages.length;
  let unread = 0;
  let storageBytes = 0;
  let latestDate = 0;

  // 3️⃣ Metadata scan
  for (const msg of messages) {
    const meta = await gmailFetch(
      token,
      `${GMAIL_API}/messages/${msg.id}?format=metadata`
    );

    if (meta.sizeEstimate) storageBytes += meta.sizeEstimate;
    if (meta.labelIds?.includes("UNREAD")) unread++;

    const ts = Number(meta.internalDate || 0);
    if (ts > latestDate) latestDate = ts;
  }

  const opened = total - unread;
  const viewRate = total ? Math.round((opened / total) * 100) : 0;

  const emailsPerWeek = Math.round((total / 4) * 10) / 10;
  const storageMB = Math.round((storageBytes / 1024 / 1024) * 10) / 10;

  const daysAgo = latestDate
    ? (Date.now() - latestDate) / (1000 * 3600 * 24)
    : 30;
  const recencyScore = Math.max(0, 100 - daysAgo * 3);
  const frequencyScore = Math.min(100, emailsPerWeek * 20);

  const engagement = Math.round(
    0.4 * viewRate +
    0.3 * frequencyScore +
    0.3 * recencyScore
  );

  const result = {
    score: engagement,
    frequency: emailsPerWeek,
    storageMB,
    viewRate
  };

  // 4️⃣ Cache result
  setCache(email, result);

  return result;
}

/* ---------- Messaging ---------- */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "GET_SENDER_INSIGHTS") {
    (async () => {
      try {
        const data = await calculateSenderInsights(msg.email);
        sendResponse({ success: true, data });
      } catch (err) {
        console.error("SenderInsights error:", err);
        sendResponse({ success: false });
      }
    })();
    return true;
  }
});

chrome.runtime.onInstalled.addListener(() => {
  console.log("SenderInsights installed");
});
