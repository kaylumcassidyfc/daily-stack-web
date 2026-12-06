// Small shared helpers: randomness, dates, text matching, sound and effects.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(value) {
  return String(value ?? "").replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[c]));
}

// ---------- seeded randomness ----------
export function hashString(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = hashString(seed) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const int = (r, min, max) => min + Math.floor(r() * (max - min + 1));
export const pick = (r, list) => list[Math.floor(r() * list.length)];
export function shuffle(r, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
export const sample = (r, list, n) => shuffle(r, list).slice(0, n);
export function randomId(length = 10) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map(b => chars[b % chars.length]).join("");
}

// ---------- dates (always the player's local calendar day) ----------
export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function keyToDate(key) { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12); }
export function dayNumber(key) { const [y, m, d] = key.split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
export function addDays(key, n) { const d = keyToDate(key); d.setDate(d.getDate() + n); return dateKey(d); }
export function stackNumber(key) { return dayNumber(key) - dayNumber("2026-01-01") + 1; }
export function weekStart(key) { const d = keyToDate(key); const offset = (d.getDay() + 6) % 7; d.setDate(d.getDate() - offset); return dateKey(d); }
export function niceDate(key, opts = { weekday: "long", day: "numeric", month: "long" }) { return keyToDate(key).toLocaleDateString(undefined, opts); }
export function msUntilMidnight() { const n = new Date(); const m = new Date(n); m.setHours(24, 0, 0, 0); return m - n; }
export function countdownText() {
  const ms = msUntilMidnight(); const h = Math.floor(ms / 3600000); const m = Math.floor(ms % 3600000 / 60000);
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}
export function formatTime(ms) {
  const s = Math.round(ms / 1000); const m = Math.floor(s / 60);
  return m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

// ---------- forgiving answer matching ----------
export function norm(value) {
  return String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/^(the|a|an) /, "").trim();
}
export function distance(a, b) {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}
// exact: typed text equals an accepted answer. close: one or two typos away.
export function judge(input, answers) {
  const typed = norm(input);
  if (!typed) return "none";
  const options = answers.map(norm);
  if (options.includes(typed)) return "exact";
  const compact = typed.replace(/ /g, "");
  if (options.some(o => o.replace(/ /g, "") === compact)) return "exact";
  for (const o of options) {
    if (o.length < 5) continue;
    const allowed = o.length >= 10 ? 2 : 1;
    if (distance(typed, o) <= allowed) return "close";
  }
  return "none";
}
export function suggestions(input, pool, limit = 5) {
  const typed = norm(input);
  if (typed.length < 2) return [];
  const starts = [], contains = [];
  for (const item of pool) {
    const n = norm(item);
    if (n.startsWith(typed) || n.split(" ").some(w => w.startsWith(typed))) starts.push(item);
    else if (n.includes(typed)) contains.push(item);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

// ---------- scoring helpers ----------
// Full points inside the first quarter of the clock, sliding to 60% at the buzzer.
export function speedPoints(max, elapsed, limit) {
  const late = Math.min(1, Math.max(0, (elapsed - limit * 0.25) / (limit * 0.75)));
  return max * (1 - 0.4 * late);
}
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- timer ----------
export function timer(limitMs, { onTick, onEnd } = {}) {
  let start = performance.now(), stopped = false, extra = 0, raf = 0;
  const loop = () => {
    if (stopped) return;
    const left = Math.max(0, limitMs + extra - (performance.now() - start));
    onTick?.(left, limitMs + extra);
    if (left <= 0) { stopped = true; onEnd?.(); return; }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return {
    stop() { stopped = true; cancelAnimationFrame(raf); },
    elapsed() { return performance.now() - start; },
    left() { return Math.max(0, limitMs + extra - (performance.now() - start)); },
    add(ms) { extra += ms; },
    get stopped() { return stopped; }
  };
}

// ---------- sound (synthesised, no files) ----------
let audio = null;
export const sound = { enabled: true };
function tone(freq, start, dur, type = "sine", gain = 0.07) {
  const ctx = audio; const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime + start);
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + start); o.stop(ctx.currentTime + start + dur + 0.02);
}
export function sfx(name) {
  if (!sound.enabled) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const s = {
      tap: () => tone(520, 0, 0.06, "triangle", 0.04),
      good: () => { tone(660, 0, 0.1, "triangle"); tone(990, 0.08, 0.16, "triangle"); },
      bad: () => { tone(180, 0, 0.18, "square", 0.035); tone(140, 0.09, 0.2, "square", 0.03); },
      tick: () => tone(1200, 0, 0.03, "square", 0.02),
      combo: () => { tone(784, 0, 0.08, "triangle"); tone(1046, 0.06, 0.08, "triangle"); tone(1318, 0.12, 0.14, "triangle"); },
      drop: () => { tone(300, 0, 0.08, "sine", 0.08); tone(220, 0.05, 0.12, "sine", 0.06); },
      win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.25, "triangle", 0.06))
    }[name];
    s?.();
  } catch { /* audio not available */ }
  if (name === "bad" && navigator.vibrate) navigator.vibrate(60);
}

// ---------- confetti ----------
export function confetti(colors = ["#ff5a36", "#ffc800", "#18c29c", "#8b5cf6", "#00a3ff", "#ff5cc8"]) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  canvas.className = "confetti";
  // Open dialogs sit in the browser's top layer, so draw inside the top-most one.
  ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append(canvas);
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const bits = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)]
  }));
  const startedAt = performance.now();
  const frame = now => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += 0.35; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
    }
    if (now - startedAt < 2600) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}

export function countUp(el, to, ms = 700) {
  const from = Number(el.textContent) || 0;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || from === to) { el.textContent = to; return; }
  const start = performance.now();
  const step = now => {
    const t = Math.min(1, (now - start) / ms); const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function b64urlEncode(text) {
  const bytes = new TextEncoder().encode(text); let bin = "";
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(text) {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
