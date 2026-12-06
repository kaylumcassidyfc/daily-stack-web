// Friend leagues. Works with no server: every invite link carries the league's
// recent scores, and opening a friend's link merges theirs into your table.
// With CONFIG.live filled in, scores also sync through Supabase for live tables.
import { CONFIG } from "./config.js";
import { b64urlEncode, b64urlDecode, randomId, addDays, weekStart } from "./util.js";

export const GLOBAL_ID = "everyone";
export const isLive = () => Boolean(CONFIG.live.supabaseUrl && CONFIG.live.supabaseKey);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const cleanName = v => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 24);
const cleanAvatar = v => [...String(v ?? "")].slice(0, 2).join("");
const cleanMarks = v => String(v ?? "").replace(/[^gyrx-]/g, "").slice(0, 8);
const toInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

export function newLeague(name) {
  return { id: randomId(8), name: cleanName(name) || "My league", members: {}, joinedAt: Date.now() };
}

// One entry per player per day: [score, milliseconds played, marks]
function better(a, b) {
  if (!a) return b; if (!b) return a;
  const done = m => (m[2] || "").replace(/-/g, "").length;
  return done(b) > done(a) || (done(b) === done(a) && b[0] > a[0]) ? b : a;
}

export function setEntry(league, me, day, entry) {
  const m = league.members[me.id] ||= { name: me.name, avatar: me.avatar, days: {} };
  m.name = me.name; m.avatar = me.avatar; m.days[day] = entry;
}

export function inviteCode(league, today) {
  const since = addDays(today, -13);
  const people = Object.entries(league.members).slice(0, 40).map(([pid, m]) => [
    pid, m.name, m.avatar, Object.entries(m.days).filter(([d]) => d >= since).map(([d, e]) => [d, e[0], e[1], e[2]])
  ]);
  return b64urlEncode(JSON.stringify({ v: 2, l: league.id, n: league.name, p: people }));
}

export function readInvite(code) {
  try {
    const o = JSON.parse(b64urlDecode(code));
    if (o?.v !== 2 || typeof o.l !== "string" || !/^[a-z0-9]{4,40}$/.test(o.l)) return null;
    const members = {};
    for (const row of Array.isArray(o.p) ? o.p.slice(0, 60) : []) {
      const [pid, name, avatar, days] = row;
      if (typeof pid !== "string" || !/^[a-z0-9]{6,40}$/.test(pid)) continue;
      const m = { name: cleanName(name) || "Player", avatar: cleanAvatar(avatar), days: {} };
      for (const d of Array.isArray(days) ? days.slice(0, 40) : []) {
        if (!DAY.test(d?.[0])) continue;
        m.days[d[0]] = [toInt(d[1], 0, 900), toInt(d[2], 0, 36e5), cleanMarks(d[3])];
      }
      members[pid] = m;
    }
    return { id: o.l, name: cleanName(o.n) || "League", members };
  } catch { return null; }
}

// Merge another copy of a league into ours. Our own row always stays ours.
export function mergeLeague(target, incoming, myId) {
  let added = 0;
  for (const [pid, m] of Object.entries(incoming.members)) {
    if (pid === myId) continue;
    const mine = target.members[pid] ||= { name: m.name, avatar: m.avatar, days: {} };
    if (m.name) mine.name = m.name; if (m.avatar) mine.avatar = m.avatar;
    for (const [d, e] of Object.entries(m.days)) {
      const next = better(mine.days[d], e);
      if (next !== mine.days[d]) { mine.days[d] = next; added++; }
    }
  }
  return added;
}

export function standings(league, view, today) {
  const from = view === "today" ? today : view === "week" ? weekStart(today) : "0000-00-00";
  return Object.entries(league.members).map(([pid, m]) => {
    let score = 0, ms = 0, days = 0, marks = "";
    for (const [d, e] of Object.entries(m.days)) {
      if (d < from || d > today) continue;
      score += e[0]; ms += e[1]; days++; if (d === today) marks = e[2];
    }
    return { pid, name: m.name, avatar: m.avatar, score, ms, days, marks };
  }).filter(r => r.days > 0).sort((a, b) => b.score - a.score || a.ms - b.ms);
}

// Last week's winner gets a crown (needs at least two players).
export function crownFor(league, today) {
  const end = addDays(weekStart(today), -1), start = weekStart(end);
  const totals = Object.entries(league.members).map(([pid, m]) => [pid, Object.entries(m.days).filter(([d]) => d >= start && d <= end).reduce((s, [, e]) => s + e[0], 0)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
  return totals.length >= 2 && totals[0][1] > totals[1][1] ? totals[0][0] : null;
}

// ---------- optional live sync (Supabase REST) ----------
async function rest(path, options = {}) {
  const base = CONFIG.live.supabaseUrl.replace(/\/$/, ""), key = CONFIG.live.supabaseKey;
  const headers = { apikey: key, "Content-Type": "application/json", ...options.headers };
  if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${base}/rest/v1/${path}`, { ...options, headers });
  if (!res.ok) throw new Error(`Live leagues: ${res.status}`);
  return res.status === 204 || res.status === 201 ? null : res.json();
}

export async function pushLive(leagues, me, day, entry) {
  if (!isLive() || !me.name) return;
  const rows = leagues.map(l => ({ league: l.id, league_name: l.name, player: me.id, name: me.name, avatar: me.avatar, day, score: entry[0], ms: entry[1], marks: entry[2] }));
  if (!rows.length) return;
  await rest("ds_scores?on_conflict=league,player,day", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) });
}

export async function pullLive(league, today, myId) {
  if (!isLive()) return 0;
  const since = addDays(today, -40);
  const rows = await rest(`ds_scores?league=eq.${encodeURIComponent(league.id)}&day=gte.${since}&select=player,name,avatar,day,score,ms,marks,league_name&order=day.desc&limit=3000`);
  const incoming = { members: {} };
  for (const r of rows || []) {
    const m = incoming.members[r.player] ||= { name: cleanName(r.name), avatar: cleanAvatar(r.avatar), days: {} };
    m.days[r.day] = [toInt(r.score, 0, 900), toInt(r.ms, 0, 36e5), cleanMarks(r.marks)];
    if (r.league_name && league.id !== GLOBAL_ID && !league.nameLocked) league.name = cleanName(r.league_name) || league.name;
  }
  return mergeLeague(league, incoming, myId);
}
