import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, update, onValue, get, push } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// 👇 APNA FIREBASE CONFIG YAHAN PASTE KAREIN 👇
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const ADMIN_EMAIL = "shivendrapal008@gmail.com";

function safeStorageGet(key, fallback = "") {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {}
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

function hasValidFirebaseConfig(cfg) {
  return Boolean(
    cfg &&
      cfg.apiKey &&
      !String(cfg.apiKey).startsWith("YOUR_") &&
      cfg.databaseURL &&
      !String(cfg.databaseURL).includes("YOUR_PROJECT")
  );
}

let db = null;
if (hasValidFirebaseConfig(firebaseConfig)) {
  try {
    const app = initializeApp(firebaseConfig);
    db = getDatabase(app);
  } catch (e) {
    console.warn("Firebase init failed; local mode active.", e);
  }
}

// ================= SOUND EFFECTS (WEB AUDIO API) =================
let audioCtx = null;

function getAudioCtx() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq, duration = 0.08, type = "triangle", gainPeak = 0.14, delay = 0) {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

const SFX = {
  diceTick() {
    playTone(520 + Math.random() * 180, 0.045, "square", 0.05);
  },
  diceLand(val) {
    playTone(val === 6 ? 780 : 420, 0.11, "triangle", 0.14);
    if (val === 6) playTone(1040, 0.14, "triangle", 0.12, 0.07);
  },
  step() {
    playTone(340, 0.055, "sine", 0.09);
  },
  capture() {
    playTone(240, 0.12, "sawtooth", 0.16, 0);
    playTone(130, 0.22, "sawtooth", 0.18, 0.07);
  },
  home() {
    playTone(587, 0.09, "triangle", 0.13, 0);
    playTone(880, 0.14, "triangle", 0.13, 0.08);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      playTone(f, 0.18, "triangle", 0.15, i * 0.11);
    });
  }
};

const ALL_COLORS = ["green", "yellow", "blue", "red"];

function getModeColors(playerCount) {
  if (playerCount === 2) return ["red", "yellow"];
  if (playerCount === 3) return ["red", "green", "yellow"];
  return ["red", "green", "yellow", "blue"];
}

// 4 colored start cells + 4 star cells = safe zones (no capture)
const SAFE_CELLS = new Set([
  "7,2",  "9,3",
  "2,9",  "3,7",
  "9,14", "7,13",
  "14,7", "13,9"
]);

const STAR_CELLS = new Set([
  "9,3", "3,7", "7,13", "13,9"
]);

const ARROWS = {
  "8,1":  { char: "→", cls: "arrow-green" },
  "1,8":  { char: "↓", cls: "arrow-yellow" },
  "8,15": { char: "←", cls: "arrow-blue" },
  "15,8": { char: "↑", cls: "arrow-red" }
};

const TRACK = [
  [7,2],[7,3],[7,4],[7,5],[7,6],
  [6,7],[5,7],[4,7],[3,7],[2,7],[1,7],
  [1,8],[1,9],
  [2,9],[3,9],[4,9],[5,9],[6,9],
  [7,10],[7,11],[7,12],[7,13],[7,14],[7,15],
  [8,15],[9,15],
  [9,14],[9,13],[9,12],[9,11],[9,10],
  [10,9],[11,9],[12,9],[13,9],[14,9],[15,9],
  [15,8],[15,7],
  [14,7],[13,7],[12,7],[11,7],[10,7],
  [9,6],[9,5],[9,4],[9,3],[9,2],[9,1],
  [8,1],[7,1]
];

const HOME_LANES = {
  green:  [[8,2],[8,3],[8,4],[8,5],[8,6],[8,7]],
  yellow: [[2,8],[3,8],[4,8],[5,8],[6,8],[7,8]],
  blue:   [[8,14],[8,13],[8,12],[8,11],[8,10],[8,9]],
  red:    [[14,8],[13,8],[12,8],[11,8],[10,8],[9,8]]
};

const START_INDEX = { green: 0, yellow: 13, blue: 26, red: 39 };

const YARD_COORDS = {
  green:  [[2.5,2.5],[2.5,4.5],[4.5,2.5],[4.5,4.5]],
  yellow: [[2.5,11.5],[2.5,13.5],[4.5,11.5],[4.5,13.5]],
  red:    [[11.5,2.5],[11.5,4.5],[13.5,2.5],[13.5,4.5]],
  blue:   [[11.5,11.5],[11.5,13.5],[13.5,11.5],[13.5,13.5]]
};

const clientId = (() => {
  try {
    const existing = sessionStorage.getItem("ludo_client_id");
    if (existing) return existing;
    const id = "p_" + Math.random().toString(36).substring(2, 9);
    sessionStorage.setItem("ludo_client_id", id);
    return id;
  } catch {
    return "p_" + Math.random().toString(36).substring(2, 9);
  }
})();

let selectedCount = 2;
let myColor = null;
let currentUserEmail = "";
let riggedWinner = safeStorageGet("ludo_rigged_winner", "normal") || "normal";
let savedUsers = (() => {
  try {
    return JSON.parse(safeStorageGet("ludo_users", "[]"));
  } catch {
    return [];
  }
})();
let turnCounters = {};

function createInitialState(playerCount = selectedCount) {
  const activeColors = getModeColors(playerCount);
  return {
    playerCount,
    status: "lobby",
    hostId: clientId,
    turnIdx: 0,
    diceValue: null,
    rolledThisTurn: false,
    sixStreak: 0,
    passAndPlay: true,
    seats: {},
    players: {},
    winner: null,
    riggedWinner: riggedWinner || "normal",
    statusText: `Lobby ready (${playerCount}P) — Invite bhejo, sabke aane par Start Game dabao`,
    tokens: activeColors.flatMap((color) =>
      [0, 1, 2, 3].map((id) => ({ id, color, step: -1 }))
    )
  };
}

let state = createInitialState(2);
let roomCode = null;
let roomRef = null;
let isRolling = false;
let isMoving = false;
let pendingMove = false;
let turnTimer = null;
let watchdogTimer = null;

// DOM Elements
const loginScreen = document.getElementById("loginScreen");
const loginForm = document.getElementById("loginForm");
const gmailInput = document.getElementById("gmailInput");
const loginErr = document.getElementById("loginErr");
const mainApp = document.getElementById("mainApp");
const loggedEmail = document.getElementById("loggedEmail");
const logoutBtn = document.getElementById("logoutBtn");

const lobbyInfo = document.getElementById("lobbyInfo");
const roomCodeTag = document.getElementById("roomCodeTag");
const startGameBtn = document.getElementById("startGameBtn");

const adminBtn = document.getElementById("adminBtn");
const adminModal = document.getElementById("adminModal");
const closeAdminBtn = document.getElementById("closeAdminBtn");
const winButtons = Array.from(document.querySelectorAll(".win-btn"));
const rigStatus = document.getElementById("rigStatus");
const emailList = document.getElementById("emailList");
const userCount = document.getElementById("userCount");

const winnerModal = document.getElementById("winnerModal");
const winnerTitle = document.getElementById("winnerTitle");
const winnerSub = document.getElementById("winnerSub");
const playAgainBtn = document.getElementById("playAgainBtn");

const boardEl = document.getElementById("board");
const boardWrapEl = document.querySelector(".board-wrap");
const turnBadge = document.getElementById("turnBadge");
const diceDock = document.getElementById("diceDock");
const diceTurnLabel = document.getElementById("diceTurnLabel");
const diceBtn = document.getElementById("diceBtn");
const diceReadout = document.getElementById("diceReadout");
const statusEl = document.getElementById("status");
const createBtn = document.getElementById("createBtn");
const shareBtn = document.getElementById("shareBtn");
const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));

function clearTurnTimer() {
  if (turnTimer) {
    clearTimeout(turnTimer);
    turnTimer = null;
  }
  if (watchdogTimer) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

function armWatchdog() {
  if (watchdogTimer) clearTimeout(watchdogTimer);
  watchdogTimer = setTimeout(() => {
    if (isMoving || pendingMove || isRolling) {
      isMoving = false;
      pendingMove = false;
      isRolling = false;
      render();
    }
  }, 2200);
}

function normalizeTokens(rawTokens, playerCount) {
  const colors = getModeColors(playerCount);
  const arr = Array.isArray(rawTokens)
    ? rawTokens
    : rawTokens && typeof rawTokens === "object"
      ? Object.values(rawTokens)
      : [];

  const map = new Map();
  for (const t of arr) {
    if (!t || !colors.includes(t.color) || typeof t.id !== "number") continue;
    map.set(`${t.color}_${t.id}`, {
      id: t.id,
      color: t.color,
      step: typeof t.step === "number" ? t.step : -1
    });
  }

  const out = [];
  for (const color of colors) {
    for (let id = 0; id < 4; id++) {
      out.push(map.get(`${color}_${id}`) || { id, color, step: -1 });
    }
  }
  return out;
}

// ================= LOGIN & ADMIN ACCESS =================
function isAdminEmail(email) {
  return (email || "").trim().toLowerCase() === ADMIN_EMAIL;
}

function renderAdminUsers() {
  if (!userCount || !emailList) return;
  userCount.textContent = savedUsers.length;
  if (savedUsers.length === 0) {
    emailList.innerHTML = `<div style="color:#64748b;">Abhi koi user nahi hai.</div>`;
    return;
  }
  emailList.innerHTML = savedUsers
    .map(
      (u) => `
      <div class="email-item">
        <span>${u.email}</span>
        <span class="email-time">${u.time || ""}</span>
      </div>`
    )
    .join("");
}

function saveUserEmail(email) {
  const entry = {
    email,
    time: new Date().toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })
  };

  if (!savedUsers.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    savedUsers.unshift(entry);
    safeStorageSet("ludo_users", JSON.stringify(savedUsers));
  }

  if (db) {
    push(ref(db, "ludo_users"), entry).catch(() => {});
  }
  renderAdminUsers();
}

function enterApp(email) {
  const cleanEmail = (email || "").trim().toLowerCase();
  currentUserEmail = cleanEmail;
  safeStorageSet("ludo_current_email", cleanEmail);
  if (loggedEmail) loggedEmail.textContent = `👤 ${cleanEmail}`;
  if (adminBtn) adminBtn.classList.remove("hidden");
  if (!isAdminEmail(cleanEmail) && adminModal) {
    adminModal.classList.add("hidden");
  }
  if (loginScreen) loginScreen.classList.add("hidden");
  if (mainApp) mainApp.classList.remove("hidden");

  if (roomCode && roomRef && db && myColor) {
    update(roomRef, { [`players/${myColor}/email`]: cleanEmail }).catch(() => {});
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = (gmailInput?.value || "").trim().toLowerCase();
    if (!email.endsWith("@gmail.com") || email.length < 11) {
      if (loginErr) loginErr.textContent = "Sahi Gmail ID enter karein (e.g. name@gmail.com)";
      return;
    }
    if (loginErr) loginErr.textContent = "";
    getAudioCtx();
    enterApp(email);
    try {
      saveUserEmail(email);
    } catch {}
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    currentUserEmail = "";
    safeStorageRemove("ludo_current_email");
    if (adminBtn) adminBtn.classList.remove("hidden");
    if (adminModal) adminModal.classList.add("hidden");
    if (mainApp) mainApp.classList.add("hidden");
    if (loginScreen) loginScreen.classList.remove("hidden");
    if (gmailInput) gmailInput.value = "";
  });
}

// ================= ADMIN PANEL LOGIC =================
function updateRigUI() {
  const mode = state.riggedWinner || riggedWinner || "normal";
  winButtons.forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.win === mode);
  });
  if (rigStatus) {
    rigStatus.textContent =
      mode === "normal"
        ? "Active Mode: Normal (Fair Random)"
        : `Active Mode: ${mode.toUpperCase()} WIN 🎯`;
  }
}

if (db) {
  onValue(ref(db, "ludo_users"), (snap) => {
    const val = snap.val();
    if (!val) return;
    const list = Object.values(val).reverse();
    const seen = new Set();
    savedUsers = list.filter((item) => {
      if (!item || !item.email) return false;
      const key = item.email.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    safeStorageSet("ludo_users", JSON.stringify(savedUsers));
    renderAdminUsers();
  });
}

if (adminBtn) {
  adminBtn.addEventListener("click", () => {
    if (!isAdminEmail(currentUserEmail)) return;
    renderAdminUsers();
    updateRigUI();
    if (adminModal) adminModal.classList.remove("hidden");
  });
}

if (closeAdminBtn) {
  closeAdminBtn.addEventListener("click", () => {
    if (adminModal) adminModal.classList.add("hidden");
  });
}

winButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!isAdminEmail(currentUserEmail)) return;
    const chosen = btn.dataset.win;
    riggedWinner = chosen;
    state.riggedWinner = chosen;
    safeStorageSet("ludo_rigged_winner", chosen);
    updateRigUI();

    if (roomRef && db) {
      update(roomRef, { riggedWinner: chosen }).catch(() => {});
    }
  });
});

// ================= SMART DICE ALGORITHM =================
function wouldCaptureTarget(attackerColor, roll, targetColor) {
  const attackers = state.tokens.filter(
    (t) => t.color === attackerColor && t.step >= 0 && t.step < 51
  );
  const targets = state.tokens.filter(
    (t) => t.color === targetColor && t.step > 0 && t.step < 51
  );

  for (const a of attackers) {
    const nextStep = a.step + roll;
    if (nextStep >= 51) continue;
    const nextIdx = (START_INDEX[a.color] + nextStep) % TRACK.length;
    const [nr, nc] = TRACK[nextIdx];
    const key = `${nr},${nc}`;
    if (SAFE_CELLS.has(key)) continue;

    for (const tg of targets) {
      const tIdx = (START_INDEX[tg.color] + tg.step) % TRACK.length;
      const [tr, tc] = TRACK[tIdx];
      if (nr === tr && nc === tc) return true;
    }
  }
  return false;
}

function getSmartDiceRoll(color) {
  const target = state.riggedWinner || riggedWinner || "normal";
  if (target === "normal") return Math.floor(Math.random() * 6) + 1;

  turnCounters[color] = (turnCounters[color] || 0) + 1;
  const count = turnCounters[color];

  const myTokens = state.tokens.filter((t) => t.color === color && t.step < 56);
  const inYard = myTokens.filter((t) => t.step === -1).length;
  const onBoard = myTokens.filter((t) => t.step >= 0 && t.step < 56);

  const targetProgress = state.tokens
    .filter((t) => t.color === target)
    .reduce((sum, t) => sum + Math.max(0, t.step), 0);
  const isEndgame = targetProgress >= 115;

  if (color === target) {
    if (isEndgame) {
      for (const t of onBoard) {
        const needed = 56 - t.step;
        if (needed >= 1 && needed <= 6 && Math.random() < 0.85) return needed;
      }
      if ((state.sixStreak || 0) < 2 && Math.random() < 0.65) return 6;
      return [4, 5, 6][Math.floor(Math.random() * 3)];
    }
    if (inYard > 0 && count % 3 === 0 && (state.sixStreak || 0) === 0) return 6;
    const midPool = [2, 3, 4, 5, 4, 3, 5, 2, 4];
    return midPool[Math.floor(Math.random() * midPool.length)];
  }

  if (inYard === 4 && count >= 2) return 6;
  if (inYard > 0 && count % 5 === 0 && !isEndgame && (state.sixStreak || 0) === 0) return 6;

  const candidates = isEndgame ? [1, 2, 3, 2, 1, 3] : [1, 2, 3, 4, 5, 2, 3, 4];
  let safeCandidates = candidates.filter((n) => !wouldCaptureTarget(color, n, target));
  if (safeCandidates.length === 0) {
    safeCandidates = [1, 2, 3, 4, 5, 6].filter((n) => !wouldCaptureTarget(color, n, target));
  }
  const finalPool = safeCandidates.length > 0 ? safeCandidates : [1, 2, 4];
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

// ================= GAME CORE =================
function activeColors() {
  return getModeColors(state.playerCount || selectedCount);
}

function currentColor() {
  const list = activeColors();
  return list[((state.turnIdx || 0) % list.length + list.length) % list.length];
}

function isMyTurn() {
  if (state.passAndPlay !== false) return true;
  if (!roomCode || !db || !myColor) return true;
  return currentColor() === myColor;
}

function getTokenPos(token) {
  if (token.step === -1) {
    const [r, c] = YARD_COORDS[token.color][token.id];
    return { type: "yard", r, c };
  }
  if (token.step >= 51 && token.step <= 55) {
    const [r, c] = HOME_LANES[token.color][token.step - 51];
    return { type: "cell", r, c };
  }
  if (token.step >= 56) return { type: "home", color: token.color };
  const idx = (START_INDEX[token.color] + token.step) % TRACK.length;
  const [r, c] = TRACK[idx];
  return { type: "cell", r, c };
}

function paintZones() {
  const zones = [
    [1, 6, 1, 6, "green-bg"],
    [1, 6, 10, 15, "yellow-bg"],
    [10, 15, 1, 6, "red-bg"],
    [10, 15, 10, 15, "blue-bg"]
  ];
  for (const [r1, r2, c1, c2, cls] of zones) {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const el = boardEl.querySelector(`[data-rc="${r},${c}"]`);
        if (el) el.classList.add(cls);
      }
    }
  }
  for (const color of ALL_COLORS) {
    HOME_LANES[color].slice(0, 5).forEach(([r, c]) => {
      const el = boardEl.querySelector(`[data-rc="${r},${c}"]`);
      if (el) el.classList.add(`${color}-lane`);
    });
  }
  const lCells = [
    ["7,2", "green-lane"],
    ["2,9", "yellow-lane"],
    ["9,14", "blue-lane"],
    ["14,7", "red-lane"]
  ];
  for (const [rc, cls] of lCells) {
    const el = boardEl.querySelector(`[data-rc="${rc}"]`);
    if (el) el.classList.add(cls);
  }
}

function buildBoard() {
  if (!boardEl) return;
  boardEl.innerHTML = "";
  for (let r = 1; r <= 15; r++) {
    for (let c = 1; c <= 15; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const key = `${r},${c}`;
      cell.dataset.rc = key;
      if (STAR_CELLS.has(key)) cell.classList.add("safe");
      if (ARROWS[key]) {
        const arrowSpan = document.createElement("span");
        arrowSpan.textContent = ARROWS[key].char;
        arrowSpan.className = `arrow-cell ${ARROWS[key].cls}`;
        arrowSpan.style.position = "absolute";
        arrowSpan.style.inset = "0";
        arrowSpan.style.display = "flex";
        arrowSpan.style.alignItems = "center";
        arrowSpan.style.justifyContent = "center";
        arrowSpan.style.pointerEvents = "none";
        cell.appendChild(arrowSpan);
      }
      boardEl.appendChild(cell);
    }
  }
  paintZones();
  for (const color of ALL_COLORS) {
    const yard = document.createElement("div");
    yard.className = `yard-box yard-${color}`;
    boardEl.appendChild(yard);
  }
}

function canMove(token) {
  if (state.status !== "playing") return false;
  if (state.winner) return false;
  if (!state.rolledThisTurn || state.diceValue === null) return false;
  if (!isMyTurn()) return false;
  if (token.color !== currentColor()) return false;
  if (token.step >= 56) return false;
  if (token.step === -1) return state.diceValue === 6;
  return token.step + state.diceValue <= 56;
}

function captureIfPossible(movedToken) {
  if (movedToken.step < 0 || movedToken.step >= 51) return false;
  const pos = getTokenPos(movedToken);
  const key = `${pos.r},${pos.c}`;
  if (SAFE_CELLS.has(key)) return false;

  let captured = false;
  for (const other of state.tokens) {
    if (other.color === movedToken.color || other.step < 0 || other.step >= 51) continue;
    const oPos = getTokenPos(other);
    if (oPos.r === pos.r && oPos.c === pos.c) {
      other.step = -1;
      captured = true;
      SFX.capture();
      state.statusText = `${movedToken.color.toUpperCase()} ne ${other.color.toUpperCase()} ki goti kaat di! Extra turn!`;
    }
  }
  return captured;
}

function syncState() {
  if (roomRef && db) {
    update(roomRef, {
      playerCount: state.playerCount,
      status: state.status,
      turnIdx: state.turnIdx,
      diceValue: state.diceValue,
      rolledThisTurn: state.rolledThisTurn,
      sixStreak: state.sixStreak,
      winner: state.winner || null,
      riggedWinner: state.riggedWinner || "normal",
      statusText: state.statusText,
      tokens: state.tokens
    }).catch(() => {});
  }
  render();
}

function nextTurn(extraTurn = false) {
  clearTurnTimer();
  const list = activeColors();
  state.rolledThisTurn = false;
  state.diceValue = null;
  if (!extraTurn) {
    state.sixStreak = 0;
    state.turnIdx = (state.turnIdx + 1) % list.length;
  }
  isMoving = false;
  pendingMove = false;
  syncState();
}

function showWinnerPopup(color) {
  SFX.win();
  if (winnerTitle) winnerTitle.textContent = `${color.toUpperCase()} WINS!`;
  if (winnerSub) winnerSub.textContent = `Shandar khel! ${color.toUpperCase()} ne saari 4 gotiyan HOME pahuncha di.`;
  if (winnerModal) winnerModal.classList.remove("hidden");
}

function moveTokenStepByStep(token, diceVal) {
  clearTurnTimer();
  isMoving = true;
  pendingMove = true;
  armWatchdog();
  const bonusSix = diceVal === 6;

  if (token.step === -1) {
    token.step = 0;
    SFX.step();
    render();
    turnTimer = setTimeout(() => {
      const captured = captureIfPossible(token);
      nextTurn(bonusSix || captured);
    }, 180);
    return;
  }

  let stepsLeft = diceVal;
  const hop = () => {
    if (stepsLeft > 0 && token.step < 56) {
      token.step += 1;
      stepsLeft -= 1;
      SFX.step();
      render();
      turnTimer = setTimeout(hop, 150);
    } else {
      const reachedHome = token.step === 56;
      const captured = captureIfPossible(token);
      if (reachedHome && !captured) {
        SFX.home();
        state.statusText = `${token.color.toUpperCase()} ki goti HOME pahunchi! Extra chance!`;
      }
      const wonAll = state.tokens.filter((t) => t.color === token.color).every((t) => t.step >= 56);
      if (wonAll) {
        state.winner = token.color;
        state.statusText = `${token.color.toUpperCase()} MATCH JEET GAYA!`;
        isMoving = false;
        pendingMove = false;
        clearTurnTimer();
        syncState();
        showWinnerPopup(token.color);
        return;
      }
      nextTurn(bonusSix || captured || reachedHome);
    }
  };
  hop();
}

function updateModeButtons(count) {
  selectedCount = count;
  modeButtons.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.count) === count);
  });
}

function renderLobbyBar() {
  if (!lobbyInfo || !startGameBtn) return;

  const needed = state.playerCount || selectedCount;
  const colors = getModeColors(needed);
  const seats = state.seats || {};
  const players = state.players || {};
  const joinedColors = colors.filter((c) => Boolean(seats[c]));
  const joinedCount = joinedColors.length;

  if (roomCodeTag) {
    roomCodeTag.textContent = roomCode ? `Room: ${roomCode}` : "";
  }

  if (state.status === "playing") {
    lobbyInfo.textContent = `Match Live • ${joinedCount}/${needed} joined`;
    startGameBtn.classList.add("hidden");
    return;
  }

  startGameBtn.classList.remove("hidden");
  const names = joinedColors.map((c) => {
    const email = players[c]?.email || "";
    const label = email ? email.split("@")[0] : c.toUpperCase();
    return `${c.toUpperCase()}(${label})`;
  });

  if (!roomCode) {
    lobbyInfo.textContent = `Lobby (${needed}P) — 'New Room' dabao`;
    startGameBtn.disabled = true;
    startGameBtn.textContent = "Start Game";
    return;
  }

  const isHost = !db || state.hostId === clientId;
  lobbyInfo.textContent = `Joined ${joinedCount}/${needed}${names.length ? ` • ${names.join(", ")}` : ""}`;
  startGameBtn.disabled = !isHost || joinedCount < 2;
  startGameBtn.textContent = joinedCount >= needed ? "Start Game" : `Start (${joinedCount}/${needed})`;
}

async function joinRoom(code, isNew = false) {
  roomCode = String(code || "").trim().toUpperCase();
  if (!roomCode) return;

  const newUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
  try {
    window.history.replaceState({}, "", newUrl);
  } catch {}

  if (!db) {
    myColor = null;
    turnCounters = {};
    state = createInitialState(selectedCount);
    state.seats = { red: clientId, yellow: "local_friend" };
    state.players = {
      red: { email: currentUserEmail || "host@gmail.com" },
      yellow: { email: "friend@gmail.com" }
    };
    if (winnerModal) winnerModal.classList.add("hidden");
    state.statusText = `Room ${roomCode} (${selectedCount}P local preview) — Start Game dabao`;
    render();
    return;
  }

  roomRef = ref(db, `rooms/${roomCode}`);

  try {
    if (isNew) {
      turnCounters = {};
      const fresh = createInitialState(selectedCount);
      const firstColor = fresh.tokens[0].color;
      fresh.hostId = clientId;
      fresh.status = "lobby";
      fresh.seats = { [firstColor]: clientId };
      fresh.players = {
        [firstColor]: { email: currentUserEmail || "host@gmail.com", joinedAt: Date.now() }
      };
      myColor = firstColor;
      await set(roomRef, fresh);
    } else {
      const snap = await get(roomRef);
      let data = snap.val();

      if (!data || !data.tokens) {
        const countToUse = data?.playerCount || selectedCount;
        data = createInitialState(countToUse);
        const firstColor = data.tokens[0].color;
        data.hostId = clientId;
        data.status = "lobby";
        data.seats = { [firstColor]: clientId };
        data.players = {
          [firstColor]: { email: currentUserEmail || "host@gmail.com", joinedAt: Date.now() }
        };
        myColor = firstColor;
        await set(roomRef, data);
      } else {
        const modeList = getModeColors(data.playerCount || 2);
        const seats = data.seats || {};
        const existingSeat = modeList.find((c) => seats[c] === clientId);

        if (existingSeat) {
          myColor = existingSeat;
          if (currentUserEmail) {
            await update(roomRef, { [`players/${existingSeat}/email`]: currentUserEmail });
          }
        } else {
          const freeSeat = modeList.find((c) => !seats[c]);
          if (freeSeat) {
            myColor = freeSeat;
            await update(roomRef, {
              [`seats/${freeSeat}`]: clientId,
              [`players/${freeSeat}`]: {
                email: currentUserEmail || "player@gmail.com",
                joinedAt: Date.now()
              }
            });
          } else {
            myColor = null;
            state.statusText = `Room ${roomCode} full hai — spectator mode.`;
          }
        }
      }
    }
  } catch (err) {
    console.error("Room join error:", err);
    myColor = null;
    state.statusText = `Room ${roomCode} sync error — Firebase Rules/Config check karo.`;
    render();
    return;
  }

  onValue(
    roomRef,
    (snapshot) => {
      if (isMoving || pendingMove || isRolling) return;
      const data = snapshot.val();
      if (data && data.tokens) {
        const count = data.playerCount || 2;
        const seats = data.seats || {};
        const modeList = getModeColors(count);
        const assignedSeat = modeList.find((c) => seats[c] === clientId);
        if (assignedSeat) myColor = assignedSeat;

        state = {
          ...createInitialState(count),
          ...data,
          playerCount: count,
          seats,
          players: data.players || {},
          tokens: normalizeTokens(data.tokens, count)
        };
        riggedWinner = state.riggedWinner || "normal";
        updateModeButtons(count);
        updateRigUI();
        render();
        if (state.winner) {
          showWinnerPopup(state.winner);
        } else if (winnerModal) {
          winnerModal.classList.add("hidden");
        }
      }
    },
    (err) => {
      console.error("Room listener error:", err);
      state.statusText = `Live sync blocked — Firebase Realtime Database Rules check karo.`;
      render();
    }
  );
}

function renderHomeBadges() {
  if (!boardWrapEl) return;
  boardWrapEl.querySelectorAll(".home-badge").forEach((el) => el.remove());

  const homeCoords = {
    green:  { left: "41.2%", top: "46.5%", bg: "#22c55e", color: "#052e16" },
    yellow: { left: "46.6%", top: "41.2%", bg: "#eab308", color: "#0f172a" },
    blue:   { left: "52.2%", top: "46.5%", bg: "#3b82f6", color: "#ffffff" },
    red:    { left: "46.6%", top: "52.2%", bg: "#ef4444", color: "#ffffff" }
  };

  for (const color of activeColors()) {
    const count = state.tokens.filter((t) => t.color === color && t.step >= 56).length;
    const cfg = homeCoords[color];
    const badge = document.createElement("div");
    badge.className = "home-badge";
    badge.textContent = `${count}/4`;
    badge.style.cssText = `
      position:absolute;
      left:${cfg.left};
      top:${cfg.top};
      width:6.8%;
      height:6.8%;
      border-radius:6px;
      background:${cfg.bg};
      color:${cfg.color};
      border:1.5px solid #0f172a;
      font-size:clamp(9px,2vw,12px);
      font-weight:900;
      display:flex;
      align-items:center;
      justify-content:center;
      z-index:12;
      pointer-events:none;
    `;
    boardWrapEl.appendChild(badge);
  }
}

function render() {
  if (!boardEl) return;
  boardEl.querySelectorAll(".token").forEach((t) => t.remove());

  const activeColor = currentColor();
  const seatTag = myColor ? ` • You: ${myColor.toUpperCase()}` : "";
  if (turnBadge) {
    turnBadge.textContent = `${state.playerCount}P • Turn: ${activeColor.toUpperCase()}${seatTag}`;
    turnBadge.className = `badge ${activeColor}`;
  }

  if (!isRolling && diceBtn && diceReadout) {
    diceBtn.textContent = state.diceValue ? `${state.diceValue}` : "🎲";
    diceReadout.textContent = state.diceValue ? `Last Roll: ${state.diceValue}` : "Tap dice to roll";
  }
  if (diceBtn) {
    diceBtn.className = `dock-dice-btn${isRolling ? " rolling" : ""}`;
  }
  if (diceDock) {
    diceDock.className = `dice-dock pos-${activeColor}`;
  }
  if (diceTurnLabel) {
    diceTurnLabel.textContent = `${activeColor.toUpperCase()} DICE`;
  }
  if (statusEl) statusEl.textContent = state.statusText || "";

  renderLobbyBar();
  renderHomeBadges();

  const cellGroups = new Map();
  for (const token of state.tokens) {
    if (token.step >= 56) continue;
    const pos = getTokenPos(token);
    if (pos.type === "cell") {
      const k = `${pos.r},${pos.c}`;
      if (!cellGroups.has(k)) cellGroups.set(k, []);
      cellGroups.get(k).push(token);
    }
  }

  for (const token of state.tokens) {
    if (token.step >= 56) continue;
    const pos = getTokenPos(token);
    const el = document.createElement("button");
    el.type = "button";
    el.className = `token ${token.color}`;
    if (canMove(token)) el.classList.add("active-ring");

    let handled = false;
    const triggerMove = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (handled || isMoving || pendingMove) return;
      if (!canMove(token)) return;
      handled = true;
      moveTokenStepByStep(token, state.diceValue);
    };
    el.addEventListener("pointerdown", triggerMove);
    el.addEventListener("click", triggerMove);

    if (pos.type === "yard") {
      el.style.position = "absolute";
      el.style.left = `${((pos.c - 1) / 15) * 100 + 0.8}%`;
      el.style.top = `${((pos.r - 1) / 15) * 100 + 0.8}%`;
      el.style.width = "6.8%";
      el.style.height = "6.8%";
      el.style.zIndex = "22";
      boardEl.appendChild(el);
    } else {
      const k = `${pos.r},${pos.c}`;
      const group = cellGroups.get(k) || [token];
      const idx = group.findIndex((t) => t.color === token.color && t.id === token.id);
      const count = group.length;

      el.style.flexShrink = "0";
      if (count > 1) {
        const offsets = [
          [-18, -18],
          [18, -18],
          [-18, 18],
          [18, 18]
        ];
        const [ox, oy] = offsets[idx % offsets.length];
        el.style.width = "54%";
        el.style.height = "54%";
        el.style.transform = `translate(${ox}%, ${oy}%)`;
        el.style.zIndex = String(25 + idx);
      } else {
        el.style.width = "76%";
        el.style.height = "76%";
        el.style.zIndex = "24";
      }

      const cell = boardEl.querySelector(`[data-rc="${pos.r},${pos.c}"]`);
      if (cell) cell.appendChild(el);
    }
  }
}

if (startGameBtn) {
  startGameBtn.addEventListener("click", async () => {
    const needed = state.playerCount || selectedCount;
    const joinedCount = getModeColors(needed).filter((c) => state.seats?.[c]).length;
    if (joinedCount < 2) return;

    state.status = "playing";
    state.turnIdx = 0;
    state.rolledThisTurn = false;
    state.diceValue = null;
    state.sixStreak = 0;
    state.statusText = `Game start! Turn: ${currentColor().toUpperCase()}`;

    if (roomRef && db) {
      await update(roomRef, {
        status: "playing",
        turnIdx: 0,
        rolledThisTurn: false,
        diceValue: null,
        sixStreak: 0,
        statusText: state.statusText
      }).catch(() => {});
    }
    render();
  });
}

if (playAgainBtn) {
  playAgainBtn.addEventListener("click", () => {
    clearTurnTimer();
    turnCounters = {};
    pendingMove = false;
    isMoving = false;
    isRolling = false;
    if (winnerModal) winnerModal.classList.add("hidden");
    const fresh = createInitialState(state.playerCount || selectedCount);
    fresh.hostId = state.hostId || clientId;
    fresh.seats = state.seats || {};
    fresh.players = state.players || {};
    fresh.status = "playing";

    if (roomRef && db) {
      set(roomRef, fresh).catch(() => {});
    } else {
      state = fresh;
      render();
    }
  });
}

modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const count = Number(btn.dataset.count);
    updateModeButtons(count);
    if (!roomCode) {
      turnCounters = {};
      state = createInitialState(count);
      render();
    } else if (statusEl) {
      statusEl.textContent = `${count}P select hua — naye room ke liye 'New Room' dabao.`;
    }
  });
});

if (diceBtn) {
  diceBtn.addEventListener("click", () => {
    if (state.status !== "playing") {
      if (statusEl) statusEl.textContent = "Pehle sabko join hone do, phir 'Start Game' dabao!";
      return;
    }
    if (state.rolledThisTurn || isRolling || isMoving || pendingMove || state.winner) return;
    if (!isMyTurn()) {
      if (statusEl) statusEl.textContent = `Abhi ${currentColor().toUpperCase()} ki turn hai!`;
      return;
    }

    getAudioCtx();
    isRolling = true;
    armWatchdog();
    diceBtn.classList.add("rolling");

    const flashTimer = setInterval(() => {
      const v = Math.floor(Math.random() * 6) + 1;
      diceBtn.textContent = v;
      if (diceReadout) diceReadout.textContent = `Rolling: ${v}`;
      SFX.diceTick();
    }, 55);

    setTimeout(() => {
      clearInterval(flashTimer);
      diceBtn.classList.remove("rolling");
      isRolling = false;
      clearTurnTimer();

      const rolled = getSmartDiceRoll(currentColor());
      state.diceValue = rolled;
      state.rolledThisTurn = true;
      SFX.diceLand(rolled);

      if (rolled === 6) {
        state.sixStreak = (state.sixStreak || 0) + 1;
        if (state.sixStreak >= 3) {
          state.statusText = "3 baar 6 — turn cancel!";
          syncState();
          turnTimer = setTimeout(() => nextTurn(false), 650);
          return;
        }
      } else {
        state.sixStreak = 0;
      }

      const movable = state.tokens.filter(canMove);
      if (movable.length === 0) {
        state.statusText = `${rolled} aaya — koi valid move nahi, next turn.`;
        syncState();
        turnTimer = setTimeout(() => nextTurn(false), 650);
      } else {
        state.statusText = `${rolled} aaya — glow wali ${currentColor().toUpperCase()} goti tap karo.`;
        syncState();
      }
    }, 400);
  });
}

if (createBtn) {
  createBtn.addEventListener("click", () => {
    clearTurnTimer();
    isMoving = false;
    pendingMove = false;
    isRolling = false;
    const randomCode = Math.random().toString(36).substring(2, 7).toUpperCase();
    joinRoom(randomCode, true).catch(() => {});
  });
}

if (shareBtn) {
  shareBtn.addEventListener("click", async () => {
    if (!roomCode) {
      if (statusEl) statusEl.textContent = "Pehle 'New Room' dabao!";
      return;
    }
    const link = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    if (navigator.share) {
      await navigator.share({ title: "Aao Ludo Khelein!", text: "Link tap karke join karo:", url: link });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(link);
      if (statusEl) statusEl.textContent = "Invite link copy ho gaya!";
    }
  });
}

// ================= INIT =================
buildBoard();
renderAdminUsers();
updateRigUI();

const savedEmail = safeStorageGet("ludo_current_email", "");
if (savedEmail) {
  enterApp(savedEmail);
}

const roomFromUrl = new URLSearchParams(window.location.search).get("room");
if (roomFromUrl) {
  joinRoom(roomFromUrl, false).catch(() => {});
} else {
  render();
}
