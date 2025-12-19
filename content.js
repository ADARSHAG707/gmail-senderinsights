console.log("SenderInsights content script loaded");

/* =========================================================
   GLOBAL STATE
========================================================= */
let card = null;
let showTimer = null;
let hideTimer = null;
let hoveringAnchor = false;
let hoveringCard = false;
let lastEmail = null;
let lastMouse = { x: 0, y: 0 };
let actionsOpen = false;

// cache per sender
const senderCache = new Map();

/* =========================================================
   STYLES
========================================================= */
const style = document.createElement("style");
style.textContent = `
#si-card {
  position: fixed;
  z-index: 999999;
  width: 360px;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 20px 50px rgba(0,0,0,.25);
  padding: 14px;
  font-family: "Google Sans", Roboto, Arial, sans-serif;

  opacity: 0;
  transform: translateY(8px) scale(.97);
  pointer-events: none;

  transition:
    opacity 160ms ease-out,
    transform 200ms cubic-bezier(.2,0,0,1);
}

#si-card.visible {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

.si-header {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
}
.si-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(135deg,#c2a18a,#b08968);
}
.si-name { font-weight: 600; font-size: 14px; }
.si-email { font-size: 12px; color: #5f6368; }

.si-metrics {
  display: grid;
  grid-template-columns: repeat(4,1fr);
  gap: 10px;
  margin-bottom: 10px;
}

.si-metric {
  background: #f1f3f4;
  border-radius: 14px;
  padding: 10px;
  text-align: center;
}

.si-label {
  font-size: 11px;
  color: #5f6368;
}

/* Ring */
.si-ring {
  width: 44px;
  height: 44px;
  margin: 0 auto 4px;
}
.si-ring-bg {
  fill: none;
  stroke: #e0e0e0;
  stroke-width: 3;
}
.si-ring-progress {
  fill: none;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 0 100;
  transition: stroke-dasharray 500ms ease-out, stroke 300ms ease-out;
}
.si-ring-text {
  font-size: 10px;
  font-weight: 700;
  fill: currentColor;
  text-anchor: middle;
  dominant-baseline: middle;
}

/* Reputation colors */
.rep-good { color:#188038; }
.rep-ok   { color:#1a73e8; }
.rep-bad  { color:#d93025; }

/* Actions */
.si-actions {
  margin-top: 8px;
}
.si-dropdown {
  display: none;
  margin-top: 6px;
  gap: 6px;
}
.si-dropdown.open {
  display: flex;
}
.si-dropdown button {
  flex: 1;
  border: 1px solid #dadce0;
  background: #fff;
  border-radius: 10px;
  padding: 6px;
  font-size: 12px;
  cursor: pointer;
}
.si-kbd-hint {
  font-size: 10px;
  color: #5f6368;
  margin-top: 6px;
}
`;
document.head.appendChild(style);

/* =========================================================
   CARD CREATION
========================================================= */
function createCard() {
  card = document.createElement("div");
  card.id = "si-card";

  card.innerHTML = `
    <div class="si-header">
      <div class="si-avatar"></div>
      <div>
        <div class="si-name">Sender Insights</div>
        <div class="si-email">Loading…</div>
      </div>
    </div>

    <div class="si-metrics">
      <div class="si-metric">
        <svg viewBox="0 0 36 36" class="si-ring">
          <path class="si-ring-bg"
            d="M18 2 a16 16 0 1 1 0 32 a16 16 0 1 1 0 -32"/>
          <path class="si-ring-progress"
            d="M18 2 a16 16 0 1 1 0 32 a16 16 0 1 1 0 -32"/>
          <text x="18" y="18" class="si-ring-text">–</text>
        </svg>
        <div class="si-label">Overall</div>
      </div>

      <div class="si-metric">
        <div id="si-freq">–</div>
        <div class="si-label">Emails / wk</div>
      </div>

      <div class="si-metric">
        <div id="si-storage">–</div>
        <div class="si-label">Storage</div>
      </div>

      <div class="si-metric">
        <div id="si-view">–</div>
        <div class="si-label">View rate</div>
      </div>
    </div>

    <div class="si-actions">
      <div class="si-dropdown">
        <button id="si-unread">1 · Unread</button>
        <button id="si-filter">2 · Filter</button>
        <button id="si-viewall">3 · View all</button>
      </div>
      <div class="si-kbd-hint">\` → actions · 1/2/3 to open</div>
    </div>
  `;

  card.addEventListener("mouseenter", () => {
    hoveringCard = true;
    clearTimeout(hideTimer);
  });
  card.addEventListener("mouseleave", () => {
    hoveringCard = false;
    scheduleHide();
  });

  document.body.appendChild(card);
}

/* =========================================================
   HELPERS
========================================================= */
function getEmailFromTarget(el) {
  const row = el.closest("tr");
  const span = row?.querySelector("span[email]");
  return span?.getAttribute("email") || null;
}

function moveCardToCursor() {
  if (!card) return;
  const pad = 12;
  const maxX = window.innerWidth - 380;
  card.style.top = lastMouse.y + pad + "px";
  card.style.left = Math.min(lastMouse.x + pad, maxX) + "px";
}

function scheduleHide() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!hoveringAnchor && !hoveringCard && card) {
      card.classList.remove("visible");
      closeActions();
    }
  }, 220);
}

function openActions() {
  if (!card) return;
  card.querySelector(".si-dropdown").classList.add("open");
  actionsOpen = true;
}

function closeActions() {
  if (!card) return;
  card.querySelector(".si-dropdown").classList.remove("open");
  actionsOpen = false;
}

function animateRing(score) {
  const ring = card.querySelector(".si-ring-progress");
  const text = card.querySelector(".si-ring-text");

  const pct = Math.max(0, Math.min(Math.round(score), 100));
  ring.style.strokeDasharray = `${pct}, 100`;
  text.textContent = pct;

  if (pct >= 75) {
    ring.style.stroke = "#188038";
    text.className = "si-ring-text rep-good";
  } else if (pct >= 45) {
    ring.style.stroke = "#1a73e8";
    text.className = "si-ring-text rep-ok";
  } else {
    ring.style.stroke = "#d93025";
    text.className = "si-ring-text rep-bad";
  }
}

/* =========================================================
   METRICS (DIFFERENT PER SENDER)
========================================================= */
function hashEmail(email) {
  let h = 0;
  for (let i = 0; i < email.length; i++) {
    h = (h * 31 + email.charCodeAt(i)) >>> 0;
  }
  return h;
}

function generateMetrics(email) {
  const h = hashEmail(email);
  return {
    score: 30 + (h % 71),
    frequency: 1 + (h % 10),
    storageMB: ((h % 250) / 100),
    viewRate: 40 + (h % 61)
  };
}

async function fetchInsights(email) {
  if (senderCache.has(email)) return senderCache.get(email);
  const data = generateMetrics(email);
  senderCache.set(email, data);
  return data;
}

/* =========================================================
   HOVER + CURSOR FOLLOW
========================================================= */
document.addEventListener("mousemove", e => {
  lastMouse.x = e.clientX;
  lastMouse.y = e.clientY;
  if (card && card.classList.contains("visible") && !actionsOpen) {
    moveCardToCursor();
  }
});

document.addEventListener("mouseover", e => {
  const email = getEmailFromTarget(e.target);
  if (!email) return;

  hoveringAnchor = true;
  clearTimeout(hideTimer);

  if (email === lastEmail) return;
  lastEmail = email;

  clearTimeout(showTimer);
  showTimer = setTimeout(async () => {
    if (!card) createCard();

    moveCardToCursor();
    card.querySelector(".si-email").textContent = email;
    card.classList.add("visible");

    const d = await fetchInsights(email);
    animateRing(d.score);
    card.querySelector("#si-freq").textContent = d.frequency;
    card.querySelector("#si-storage").textContent = d.storageMB.toFixed(1) + " MB";
    card.querySelector("#si-view").textContent = d.viewRate + "%";

    card.querySelector("#si-unread").onclick = () =>
      window.open(`https://mail.google.com/mail/u/0/#search/from:${email}+is:unread`, "_self");
    card.querySelector("#si-viewall").onclick = () =>
      window.open(`https://mail.google.com/mail/u/0/#search/from:${email}`, "_self");
    card.querySelector("#si-filter").onclick = () =>
      window.open(`https://mail.google.com/mail/u/0/#settings/filters?search=from:${email}`, "_self");

  }, 160);
});

document.addEventListener("mouseout", e => {
  if (card && card.contains(e.relatedTarget)) return;
  hoveringAnchor = false;
  scheduleHide();
});

/* =========================================================
   KEYBOARD ACCESSIBILITY
========================================================= */
document.addEventListener("keydown", e => {
  if (!card || !card.classList.contains("visible")) return;

  if (e.key === "`") {
    actionsOpen ? closeActions() : openActions();
    e.preventDefault();
  }

  if (!actionsOpen) return;

  const email = card.querySelector(".si-email").textContent;
  if (!email) return;

  if (e.key === "1") {
    window.open(`https://mail.google.com/mail/u/0/#search/from:${email}+is:unread`, "_self");
  }
  if (e.key === "2") {
    window.open(`https://mail.google.com/mail/u/0/#settings/filters?search=from:${email}`, "_self");
  }
  if (e.key === "3") {
    window.open(`https://mail.google.com/mail/u/0/#search/from:${email}`, "_self");
  }
});
