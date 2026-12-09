import { $, $$, esc, dateKey, dayNumber, addDays, stackNumber, niceDate, countdownText, formatTime, sfx, sound, confetti, countUp, randomId, clamp } from "./util.js";
import { CATEGORIES, CATEGORY, GAME, ALL_GAMES, ENGINES, lineupFor, puzzleFor } from "./games.js";
import { CONFIG } from "./config.js";
import { adSlot, fillAds, sponsorFor } from "./ads.js";
import * as L from "./leagues.js";
import { renderJourney, journeyBusy, stopJourney, journeyCard, paintJourneyCard, journeyStreak, visited, journeyMarks, flagEmoji } from "./journey.js";
import { renderFooty, stopFooty, footyCard, footyStreak, footyPlayed, footyLine } from "./footy.js";

const KEY = "daily-stack-v2", OLD_KEY = "daily-stack-web-v1", MAX = 900;
const AVATARS = ["🦊", "🐸", "🐙", "🦉", "🐼", "🐯", "🦄", "🐝", "🐢", "🐧", "🦖", "🐳", "🦔", "🐨", "🦁", "🐰"];
const MARK = { g: "🟩", y: "🟨", r: "🟥", x: "⬛", "-": "⬜" };

const ICON = {
  world: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18"/></svg>`,
  film: `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21"/></svg>`,
  games: `<svg viewBox="0 0 24 24"><path d="M7 8h10a5 5 0 0 1 5 5v.5a3.5 3.5 0 0 1-6.3 2.1L14.5 14h-5l-1.2 1.6A3.5 3.5 0 0 1 2 13.5V13a5 5 0 0 1 5-5z"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="16" cy="11.5" r=".6"/><circle cx="18" cy="13.5" r=".6"/></svg>`,
  music: `<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`,
  words: `<svg viewBox="0 0 24 24"><path d="M3.5 19 9 5h2l5.5 14M5.8 13.5h8.4"/><path d="M17 15.5c0-1.6 1.1-2.5 2.5-2.5s2 .9 2 2V19m0-2.5c-1.6 0-4.5 0-4.5 1.5 0 .8.6 1.2 1.4 1.2 1.6 0 3.1-1 3.1-2.7"/></svg>`,
  numbers: `<svg viewBox="0 0 24 24"><path d="M9.5 3 7.5 21M16.5 3l-2 18M4 8.5h17M3 15.5h17"/></svg>`,
  mind: `<svg viewBox="0 0 24 24"><path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/></svg>`,
  knowledge: `<svg viewBox="0 0 24 24"><path d="M3.5 5h6a2.5 2.5 0 0 1 2.5 2.5V20a2 2 0 0 0-2-2H3.5zM20.5 5h-6A2.5 2.5 0 0 0 12 7.5V20a2 2 0 0 1 2-2h6.5z"/></svg>`
};

// ---------------- state ----------------
function fresh() {
  return { v: 2, me: { id: randomId(12), name: "", avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)] }, prefs: { theme: "auto", sound: true }, days: {}, legacy: [], leagues: [], practice: {}, journeys: {}, trips: { plays: 0, best: 0, seen: [] }, footy: {}, kicks: { plays: 0, best: 0 }, trophies: null, seenIntro: false };
}
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode */ }
  s ||= fresh();
  if (!s.migrated) {
    try {
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old?.days) s.legacy = Object.entries(old.days).filter(([, d]) => Object.keys(d.scores || {}).length).map(([k]) => k);
      if (old?.appearance) s.prefs.theme = { dark: "dark", light: "light" }[old.appearance] || "auto";
    } catch { /* nothing to migrate */ }
    s.migrated = true;
  }
  const base = fresh();
  for (const k of Object.keys(base)) s[k] ??= base[k];
  s.me.id ||= randomId(12);
  return s;
}
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } };
sound.enabled = state.prefs.sound !== false;

const today = () => dateKey();
// a game counts as new from when it's added until two weeks after it joins the daily stack
const isNew = g => g.since && dayNumber(today()) < dayNumber(g.since) + 14;
const lineup = day => lineupFor(day, dayNumber(day));
const played = (day, gid) => state.days[day]?.games?.[gid];
const dayTotal = day => { const { games, star } = lineup(day); return games.reduce((s, g) => s + (played(day, g)?.s ?? 0) * (g === star ? 2 : 1), 0); };
const dayDone = day => lineup(day).games.filter(g => played(day, g)).length;
const dayMs = day => lineup(day).games.reduce((s, g) => s + (played(day, g)?.ms ?? 0), 0);
const marks = day => lineup(day).games.map(g => { const p = played(day, g); return !p ? "-" : p.gaveUp ? "x" : p.s >= 80 ? "g" : p.s >= 40 ? "y" : "r"; }).join("");
const onDay = day => Object.values(state.days[day]?.games || {}).some(x => !x.late) || state.legacy.includes(day);
function streak() {
  let n = 0, d = today();
  if (!onDay(d)) d = addDays(d, -1);
  while (onDay(d)) { n++; d = addDays(d, -1); }
  return n;
}
function bestStreak() {
  const days = [...new Set([...Object.keys(state.days).filter(onDay), ...state.legacy])].sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}
const myLeagues = () => state.leagues;

// ---------------- trophies ----------------
// Worked out from saved scores, so they count everything played before they existed.
// state.trophies only remembers which ones were already announced.
function trophyFacts() {
  const recs = Object.entries(state.days).flatMap(([day, d]) => Object.entries(d.games || {}).map(([gid, r]) => ({ day, gid, ...r }))).filter(r => !r.gaveUp);
  const days = Object.keys(state.days);
  const practiced = Object.entries(state.practice).filter(([, p]) => p.plays > 0);
  const cats = new Set([...recs.filter(r => r.s >= 80).map(r => GAME[r.gid]?.cat), ...practiced.filter(([, p]) => p.best >= 80).map(([gid]) => GAME[gid]?.cat)].filter(Boolean));
  const journeys = Object.values(state.journeys || {}), grids = Object.values(state.footy || {});
  const CHARTS = ["box-office-chart", "critics-chart"];
  return {
    played: recs.length,
    full: days.filter(d => dayDone(d) === 8).length,
    bestDay: Math.max(0, ...days.map(dayTotal)),
    perfect: recs.some(r => r.s >= 100),
    star: recs.some(r => r.s >= 100 && lineup(r.day).star === r.gid),
    streak: bestStreak(),
    cats: cats.size,
    tried: new Set([...recs.map(r => r.gid), ...practiced.map(([gid]) => gid)].filter(gid => GAME[gid])).size,
    journeys: journeys.filter(j => j.done).length,
    legend: journeys.some(j => j.a?.some(x => x.t === 4)) || grids.some(g => g.c?.some(x => x?.t === 4)),
    grid: grids.some(g => g.c?.every(Boolean)),
    chart: recs.some(r => CHARTS.includes(r.gid) && r.s >= 90) || CHARTS.some(gid => state.practice[gid]?.best >= 90),
    leagues: state.leagues.length
  };
}
// [id, icon, name, how to get it, facts => [have, need]]
const TROPHIES = [
  ["first", "🧱", "First block", "Finish a daily game", f => [Math.min(f.played, 1), 1]],
  ["full", "🏗️", "Full stack", "Play all eight games in one day", f => [Math.min(f.full, 1), 1]],
  ["ten", "🗼", "Tower block", "Finish ten full stacks", f => [f.full, 10]],
  ["perfect", "💯", "Flawless", "Score 100 in a daily game", f => [+f.perfect, 1]],
  ["star", "⭐", "Star turn", "Score 100 on the double-points game", f => [+f.star, 1]],
  ["big", "🔥", "Big day", "Score 700 in one day", f => [f.bestDay, 700]],
  ["huge", "🚀", "Sky high", "Score 800 in one day", f => [f.bestDay, 800]],
  ["s3", "📅", "Hat-trick", "Play three days in a row", f => [f.streak, 3]],
  ["s7", "🗓️", "Week in", "Play seven days in a row", f => [f.streak, 7]],
  ["s30", "🏆", "Month of stacks", "Play thirty days in a row", f => [f.streak, 30]],
  ["cats", "🎯", "All-rounder", "Score 80+ in every category", f => [f.cats, 8]],
  ["taster", "🎲", "Taster menu", "Try 20 different games", f => [f.tried, 20]],
  ["every", "🧩", "Completionist", "Play every game at least once", f => [f.tried, ALL_GAMES.length]],
  ["roads", "🚗", "Road tripper", "Finish five Daily Journeys", f => [f.journeys, 5]],
  ["legend", "🟠", "Legend", "Give a Legendary answer in the Journey or Footy Grid", f => [+f.legend, 1]],
  ["grid", "⚽", "Full grid", "Fill all nine Footy Grid squares", f => [+f.grid, 1]],
  ["chart", "🎬", "Chart topper", "Score 90+ in Box Office Top 5 or Critics' Top 5", f => [+f.chart, 1]],
  ["squad", "🤝", "Squad goals", "Start or join a league", f => [Math.min(f.leagues, 1), 1]]
];
const trophyState = () => { const f = trophyFacts(); return TROPHIES.map(([id, icon, name, how, test]) => { const [have, need] = test(f); return { id, icon, name, how, have: Math.min(have, need), need, got: have >= need }; }); };
function checkTrophies() {
  const got = trophyState().filter(t => t.got);
  if (!state.trophies) { state.trophies = got.map(t => t.id); save(); return; }
  const fresh = got.filter(t => !state.trophies.includes(t.id));
  if (!fresh.length) return;
  state.trophies.push(...fresh.map(t => t.id)); save();
  setTimeout(() => toast(`${fresh[0].icon} Trophy unlocked: ${fresh[0].name}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""}`), 1300);
}

// ---------------- shell ----------------
const main = $("#main"), dialog = $("#game"), body = $("#game-body"), sheet = $("#sheet");
function applyTheme() {
  const t = state.prefs.theme;
  const dark = t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $('meta[name="theme-color"]').content = dark ? "#16112a" : "#fff4e6";
}
function toast(msg) { const el = $("#toast"); ([...document.querySelectorAll("dialog[open]")].pop() || document.body).append(el); el.textContent = msg; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2400); }

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("join=")) return { name: "join", code: h.slice(5) };
  if (h.startsWith("league-")) return { name: "league", id: h.slice(7) };
  if (/^day-\d{4}-\d{2}-\d{2}$/.test(h)) return { name: "day", day: h.slice(4) };
  return { name: ["today", "journey", "trip", "footy", "kickabout", "unlimited", "leagues", "stats", "settings", "archive"].includes(h) ? h : "today" };
}
function render() {
  const r = route();
  stopJourney(); stopFooty();
  const tab = { day: "today", archive: "today", league: "leagues", join: "leagues", trip: "journey", kickabout: "footy" }[r.name] || r.name;
  $$("[data-tab]").forEach(a => a.classList.toggle("active", a.dataset.tab === tab));
  $("#streak-chip").textContent = streak();
  checkTrophies();
  if (r.name === "join") return renderJoin(r.code);
  if (r.name === "league") return renderLeague(r.id);
  if (r.name === "day") return r.day < today() ? renderDay(r.day, true) : (location.hash = "today");
  ({ today: () => renderDay(today(), false), journey: () => renderJourney(main, journeyCtx), trip: () => renderJourney(main, journeyCtx, { practice: true }), footy: () => renderFooty(main, journeyCtx), kickabout: () => renderFooty(main, journeyCtx, { practice: true }), unlimited: renderUnlimited, leagues: renderLeagues, stats: renderStats, settings: renderSettings, archive: renderArchive })[r.name]();
  fillAds(main);
}
const busy = () => session?.playing || journeyBusy();
const journeyCtx = { state: () => state, save: () => { save(); checkTrophies(); }, today, toast: m => toast(m), share: (text, url, title) => share(text, url, title), siteUrl: CONFIG.siteUrl, adSlot, fillAds, countdown: countdownText };
const go = hash => { if (location.hash === `#${hash}`) render(); else location.hash = hash; window.scrollTo({ top: 0, behavior: "instant" }); };

// ---------------- home / a day's stack ----------------
function blockHTML(day, gid, star, next) {
  const g = GAME[gid], c = CATEGORY[g.cat], p = played(day, gid);
  const pts = p ? (p.gaveUp ? "–" : p.s * (star ? 2 : 1)) : "";
  return `<li><button class="block ${p ? "done" : "todo"} ${next ? "next" : ""}" type="button" style="--c:${c.color}" data-open="${gid}" data-day="${day}">
    <span class="block-ico">${ICON[g.cat]}</span>
    <span class="block-text"><strong>${esc(g.title)}</strong><small>${esc(c.name)} · ${esc(g.tagline)}</small></span>
    ${star ? `<span class="star" title="Double points today">2×</span>` : ""}
    <span class="block-score">${p ? `<b>${pts}</b>` : next ? "Play" : "<i></i>"}</span></button></li>`;
}

function renderDay(day, archive) {
  const { games, star } = lineup(day), done = dayDone(day), total = dayTotal(day);
  const next = games.find(g => !played(day, g));
  const sponsor = sponsorFor(day);
  const leagues = myLeagues();
  main.innerHTML = `
  <section class="hero">
    <div class="hero-copy">
      <p class="kicker">${archive ? "From the archive" : "Today's stack"} <span>#${stackNumber(day)}</span></p>
      <h1>${esc(niceDate(day, { weekday: "long" }))}<span>${esc(niceDate(day, { day: "numeric", month: "long" }))}</span></h1>
      <div class="total"><b data-total>${total}</b><span>/ ${MAX}</span></div>
      <div class="meter" role="progressbar" aria-label="Points today" aria-valuemin="0" aria-valuemax="${MAX}" aria-valuenow="${total}"><i style="width:${total / MAX * 100}%"></i></div>
      <ul class="facts">
        <li><b>${done}/8</b> played</li>
        ${archive ? `<li>Archive plays don't count towards streaks or leagues</li>` : `<li><b>${streak()}</b> day streak</li><li>New stack in <b data-countdown>${countdownText()}</b></li>`}
      </ul>
      ${next ? `<button class="btn primary big" type="button" data-open="${next}" data-day="${day}">${done ? "Next up" : "Start"}: ${esc(GAME[next].title)} <span aria-hidden="true">→</span></button>`
        : `<button class="btn primary big" type="button" data-summary="${day}">See your results <span aria-hidden="true">→</span></button>`}
      ${sponsor ? `<a class="sponsor" href="${esc(sponsor.url || "#")}" target="_blank" rel="noopener sponsored"><span>Today's stack is brought to you by</span><strong>${esc(sponsor.name)}</strong>${sponsor.line ? `<small>${esc(sponsor.line)}</small>` : ""}</a>` : ""}
    </div>
    <div class="tower-wrap">
      <ol class="tower" aria-label="${archive ? "This day's" : "Today's"} eight games, first game at the bottom">${games.map(g => blockHTML(day, g, g === star, g === next)).join("")}</ol>
      <div class="tower-base" aria-hidden="true"></div>
    </div>
  </section>
  ${!state.seenIntro && !archive ? `<section class="intro-strip"><div><strong>New here?</strong> Eight quick games, a fresh stack every day. One game (2×) scores double. Build your tower from the bottom up — then challenge friends in a league.</div><button class="icon-btn" type="button" data-dismiss-intro aria-label="Dismiss">✕</button></section>` : ""}
  <section class="home-grid">
    ${archive ? "" : todayCard(day)}
    ${archive ? "" : journeyCard(state, day)}
    ${archive ? "" : footyCard(state, day)}
    <article class="card league-teaser">
      ${leagues.length ? leagueTeaser(leagues[0]) : `<h2>Play with friends</h2><p>Start a league, send the link to your group chat, and see who builds the tallest stack each day.</p><a class="btn primary" href="#leagues">Start a league</a>`}
    </article>
    <article class="card">
      <h2>Can't wait for tomorrow?</h2><p>Unlimited mode has all ${ALL_GAMES.length} games with a brand-new puzzle every go. Practice scores never touch your daily total.</p><a class="btn" href="#unlimited">Play Unlimited</a>
    </article>
    <article class="card">
      <h2>${archive ? "Back to today" : "Missed a day?"}</h2><p>${archive ? "Today's stack is waiting." : "Every stack from the last 30 days is in the archive."}</p><a class="btn" href="#${archive ? "today" : "archive"}">${archive ? "Today's stack" : "Open the archive"}</a>
    </article>
    ${adSlot("feed")}
  </section>`;
  if (!archive) paintJourneyCard(main);
}

function leagueTeaser(lg) {
  const rows = L.standings(lg, "today", today()).slice(0, 4);
  return `<h2>${esc(lg.name)}</h2>${rows.length ? `<ol class="mini-table">${rows.map((r, k) => `<li class="${r.pid === state.me.id ? "me" : ""}"><span>${k + 1}</span><span>${esc(r.avatar)} ${esc(r.name)}</span><b>${r.score}</b></li>`).join("")}</ol>` : `<p>No scores in yet today. Be the first.</p>`}
    <a class="btn" href="#league-${esc(lg.id)}">Open table</a>`;
}

// ---------------- game overlay ----------------
let session = null;
function openGame(gid, { day = today(), mode = "daily" } = {}) {
  const g = GAME[gid]; if (!g) return;
  if (mode === "daily" && day !== today()) mode = "archive";
  if (session?.playing) session.cleanup?.();
  hidePop();
  session = { gid, day, mode, playing: false };
  dialog.style.setProperty("--c", CATEGORY[g.cat].color);
  $("#game-title").textContent = g.title;
  $("#game-giveup").hidden = true;
  if (!dialog.open) { dialog.showModal(); document.documentElement.classList.add("locked"); }
  const rec = mode !== "practice" && played(day, gid);
  if (rec) showResult(rec.s, rec.lines || [], { gaveUp: rec.gaveUp, link: rec.link, replay: true });
  else showIntro();
}
function showIntro() {
  const { gid, day, mode } = session, g = GAME[gid], c = CATEGORY[g.cat];
  const star = mode !== "practice" && lineup(day).star === gid;
  const best = state.practice[gid]?.best;
  body.innerHTML = `<div class="intro">
    <span class="chip">${esc(c.name)}${mode === "practice" ? " · Unlimited" : mode === "archive" ? " · Archive" : ""}</span>
    <div class="intro-ico">${ICON[g.cat]}</div><h2>${esc(g.title)}</h2><p class="lead">${esc(g.how)}</p>
    ${star ? `<p class="star-note"><span class="star">2×</span> Double points today</p>` : ""}
    ${mode === "practice" && best !== undefined ? `<p class="muted">Your Unlimited best: <b>${best}</b></p>` : ""}
    <button class="btn primary big" type="button" data-start>Start</button>
    <p class="muted keys">${matchMedia("(pointer: fine)").matches ? "Press Enter to start · number keys and arrows work in most games" : "Tap Start when you're ready"}</p></div>`;
  scrollGameTop();
}
function scrollGameTop() { $("#game-scroll").scrollTop = 0; }
function startGame() {
  if (!session || session.playing) return;
  const { gid, day, mode } = session;
  const seed = mode === "practice" ? `practice|${randomId(8)}` : day;
  const puzzle = puzzleFor(gid, seed);
  const host = document.createElement("div"); host.className = "play";
  body.replaceChildren(host);
  // Each run gets a token: callbacks from a closed or finished game are ignored,
  // so a stray timer can never touch the next game.
  const token = {};
  const alive = () => session?.token === token && session.playing;
  const api = {
    finish: (...a) => { if (alive()) finish(...a); },
    feedback: (...a) => { if (alive()) pop(...a); },
    later: (fn, ms) => setTimeout(() => { if (alive()) fn(); }, ms),
    onKey: null, answers: () => []
  };
  Object.assign(session, { api, token, playing: true, started: performance.now() });
  $("#game-giveup").hidden = mode === "practice";
  sfx("tap");
  session.cleanup = ENGINES[GAME[gid].engine](host, puzzle, api);
  scrollGameTop();
}
function finish(score, lines = [], extra = null) {
  if (!session?.playing) return;
  session.playing = false; session.cleanup?.(); $("#game-giveup").hidden = true;
  const { gid, day, mode } = session;
  score = Math.round(clamp(score, 0, 100));
  const ms = Math.round(performance.now() - session.started);
  let personalBest = false;
  if (mode === "practice") {
    const p = state.practice[gid] ||= { best: 0, plays: 0 };
    personalBest = p.plays > 0 && score > p.best; p.plays++; p.best = Math.max(p.best, score);
  } else {
    const rec = { s: score, ms, lines: lines.slice(0, 12) };
    if (mode === "archive") rec.late = true;
    if (extra?.gaveUp) rec.gaveUp = true;
    if (extra?.link) rec.link = extra.link;
    (state.days[day] ||= { games: {} }).games[gid] = rec;
    if (mode === "daily") syncLeagues(day);
  }
  save(); checkTrophies();
  showResult(score, lines, { ...extra, personalBest });
}
function verdict(s) { return s >= 100 ? "Flawless." : s >= 85 ? "Brilliant." : s >= 65 ? "Solid stuff." : s >= 45 ? "Not bad at all." : s >= 20 ? "A tough one." : "Tomorrow's another stack."; }
function showResult(score, lines, extra = {}) {
  const { gid, day, mode } = session, g = GAME[gid], c = CATEGORY[g.cat];
  const star = mode !== "practice" && lineup(day).star === gid;
  const next = mode === "practice" ? null : lineup(day).games.find(x => !played(day, x));
  const allDone = mode !== "practice" && !next;
  body.innerHTML = `<div class="result">
    <span class="chip">${esc(c.name)}</span><h2>${esc(g.title)}</h2>
    <div class="result-score"><b data-count>0</b><span>/100</span></div>
    <div class="pips" aria-hidden="true">${[0, 1, 2, 3, 4].map(k => `<i class="${score >= k * 20 + 10 ? "on" : ""}" style="--d:${k * 90}ms"></i>`).join("")}</div>
    <p class="verdict">${extra.gaveUp ? "Given up — here's what you missed." : extra.personalBest ? "New Unlimited best!" : verdict(score)}</p>
    ${star ? `<p class="star-note"><span class="star">2×</span> Double points: <b>${score * 2}</b> towards today</p>` : ""}
    ${mode !== "practice" && !extra.gaveUp ? `<button class="btn small share-mini" type="button" data-share-game="${gid}" data-day="${day}">${SHARE_ICON.wa} Share this score</button>` : ""}
    ${lines.length ? `<ul class="recap">${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
    ${extra.link ? `<p class="credit"><a href="${esc(extra.link)}" target="_blank" rel="noopener">Photo credit and licence ↗</a></p>` : ""}
    <div class="row center">
      ${mode === "practice" ? `<button class="btn primary" type="button" data-again>Play again</button><button class="btn" type="button" data-close-game>All games</button>`
        : allDone ? `<button class="btn primary" type="button" data-summary="${day}">See ${mode === "archive" ? "the day's" : "today's"} results 🎉</button>`
        : `<button class="btn primary" type="button" data-open="${next}" data-day="${day}">Next: ${esc(GAME[next].title)} →</button><button class="btn" type="button" data-close-game>Back to the stack</button>`}
    </div>
    ${adSlot("result")}
  </div>`;
  countUp($("[data-count]", body), score, 650);
  if (!extra.replay) { sfx(score >= 65 ? "win" : score >= 30 ? "good" : "bad"); if (score >= 90) confetti(); }
  fillAds(body);
  scrollGameTop();
}
function hidePop() { clearTimeout(pop.t); $("#pop").className = "pop"; }
function pop(good, text, big = false, ms = 900) {
  const el = $("#pop"); el.textContent = text; el.className = `pop show ${good ? "good" : "bad"} ${big ? "big" : ""}`;
  clearTimeout(pop.t); pop.t = setTimeout(() => el.classList.remove("show"), ms);
}
async function requestClose() {
  if (session?.playing && session.mode !== "practice") {
    const ok = await ask("Leave this game?", "If you leave now it locks in at 0 points for today.", "Leave", "Keep playing");
    if (!ok) return;
    giveUp(true);
  }
  closeGame();
}
function closeGame() {
  if (session?.playing) session.cleanup?.();
  hidePop();
  session = null;
  if (dialog.open) dialog.close();
  document.documentElement.classList.remove("locked");
  render();
}
async function giveUp(silent = false) {
  if (!session?.playing) return;
  if (!silent && !(await ask("Give up?", "You'll score 0 for this game and see the answers.", "Give up", "Keep going"))) return;
  const answers = session.api.answers?.() || [];
  finish(0, answers, { gaveUp: true });
}

// ---------------- day summary ----------------
function showSummary(day) {
  session = { gid: null, day, mode: "summary", playing: false };
  dialog.style.setProperty("--c", "var(--brand)");
  $("#game-title").textContent = `Stack #${stackNumber(day)}`;
  $("#game-giveup").hidden = true;
  if (!dialog.open) { dialog.showModal(); document.documentElement.classList.add("locked"); }
  const { games, star } = lineup(day), total = dayTotal(day), mine = marks(day);
  const lg = myLeagues()[0];
  const rows = lg ? L.standings(lg, "today", today()) : [];
  body.innerHTML = `<div class="summary">
    <p class="kicker">Stack #${stackNumber(day)} complete</p>
    <div class="result-score"><b data-count>0</b><span>/${MAX}</span></div>
    <p class="emoji-row" aria-label="Your eight results">${[...mine].map(m => MARK[m]).join("")}</p>
    <p class="muted">Played in ${formatTime(dayMs(day))}${day === today() && streak() > 1 ? ` · ${streak()} day streak` : ""}</p>
    <div class="row center"><button class="btn primary" type="button" data-share-day="${day}">Share result</button><button class="btn" type="button" data-challenge>Challenge friends</button></div>
    <ol class="summary-list">${games.map(g => { const p = played(day, g); return `<li style="--c:${CATEGORY[GAME[g].cat].color}"><span class="dot"></span><span>${esc(GAME[g].title)}${g === star ? ` <span class="star">2×</span>` : ""}</span><b>${p?.gaveUp ? "–" : (p?.s ?? 0) * (g === star ? 2 : 1)}</b></li>`; }).join("")}</ol>
    ${lg && day === today() ? `<div class="card inset"><h3>${esc(lg.name)} today</h3><ol class="mini-table">${rows.slice(0, 5).map((r, k) => `<li class="${r.pid === state.me.id ? "me" : ""}"><span>${k + 1}</span><span>${esc(r.avatar)} ${esc(r.name)}</span><b>${r.score}</b></li>`).join("")}</ol><a class="btn small" href="#league-${esc(lg.id)}" data-close-game>Full table</a></div>` : ""}
    ${CONFIG.tipUrl ? `<p class="tip">Enjoying Daily Stack? <a href="${esc(CONFIG.tipUrl)}" target="_blank" rel="noopener">Buy us a coffee ☕</a></p>` : ""}
    ${adSlot("result")}
  </div>`;
  countUp($("[data-count]", body), total, 900);
  sfx("win"); confetti(); fillAds(body); scrollGameTop();
}
// Stack plus Journey in one message, for the "your day" card.
function dayShareText(day) {
  const j = state.journeys?.[day], lines = [`Daily Stack #${stackNumber(day)}`];
  if (dayDone(day)) lines.push(`🧱 Stack ${dayTotal(day)}/${MAX} ${[...marks(day)].map(m => MARK[m]).join("")}`);
  if (j?.done) lines.push(`🚗 Journey ${flagEmoji(j.iso)} ${j.km.toLocaleString("en-IE")} km (${j.s}%) ${journeyMarks(j)}`);
  const f = state.footy?.[day]; if (f?.done) lines.push(footyLine(f));
  const s = streak(); if (s > 1) lines.push(`🔥 ${s} day streak`);
  return lines.join("\n");
}
function todayCard(day) {
  const j = state.journeys?.[day], done = dayDone(day), f = state.footy?.[day];
  if (!done && !j?.done && !f?.done) return "";
  return `<article class="card today-card"><p class="kicker">Your day so far</p>
    <ul class="today-rows">
      <li><span class="tc-ico" aria-hidden="true">🧱</span><span><strong>Stack</strong><small>${done ? `${done}/8 played · ${[...marks(day)].map(m => MARK[m]).join("")}` : "Not started yet"}</small></span><b>${dayTotal(day)}<small>/${MAX}</small></b></li>
      <li><span class="tc-ico" aria-hidden="true">🚗</span><span><strong>Journey ${j?.iso ? flagEmoji(j.iso) : ""}</strong><small>${j?.done ? `${j.s}% of the way` : "Not driven yet"}</small></span><b>${j?.done ? `${j.km.toLocaleString("en-IE")}<small> km</small>` : `<a href="#journey">Go</a>`}</b></li>
      <li><span class="tc-ico" aria-hidden="true">⚽</span><span><strong>Footy Grid</strong><small>${f?.done ? `${f.c.filter(Boolean).length}/9 squares` : "Not played yet"}</small></span><b>${f?.done ? `${f.s}<small> pts</small>` : `<a href="#footy">Go</a>`}</b></li>
    </ul>
    <button class="btn primary" type="button" data-share-today>${SHARE_ICON.wa} Share your day</button></article>`;
}
function shareText(day) {
  const s = streak();
  return `Daily Stack #${stackNumber(day)} — ${dayTotal(day)}/${MAX}\n${[...marks(day)].map(m => MARK[m]).join("")}${day === today() && s > 1 ? `\n🔥 ${s} day streak` : ""}`;
}
// Share sheet: a preview of the message, then WhatsApp, copy, or the phone's own share menu.
const SHARE_ICON = {
  wa: `<svg viewBox="0 0 24 24"><path d="M4.5 19.5l1.2-3.8A8 8 0 1 1 8.6 18.6z"/><path d="M9.2 8.6c.3-.6.9-.6 1.1 0l.5 1.3c.1.3 0 .6-.2.8l-.4.4c.5 1.1 1.4 2 2.6 2.6l.4-.4c.2-.2.5-.3.8-.2l1.3.5c.6.2.6.8 0 1.1-1 .7-2.4.6-4-.5a8 8 0 0 1-2.3-2.3c-1.1-1.6-1.2-3-.5-4z" fill="currentColor" stroke="none"/></svg>`,
  copy: `<svg viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>`,
  more: `<svg viewBox="0 0 24 24"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/></svg>`
};
function share(text, url, title = "Share your score") {
  const full = `${text}\n${url}`;
  sheet.innerHTML = `<div class="sheet-body share-sheet"><h2>${esc(title)}</h2>
    <div class="share-card"><p>${esc(text).replace(/\n/g, "<br>")}</p><span>${esc(url.replace(/^https?:\/\//, ""))}</span></div>
    <div class="share-grid">
      <a class="share-btn wa" href="https://wa.me/?text=${encodeURIComponent(full)}" target="_blank" rel="noopener" data-sent>${SHARE_ICON.wa}<span>WhatsApp</span></a>
      <button class="share-btn" type="button" data-copy-share>${SHARE_ICON.copy}<span>Copy</span></button>
      ${navigator.share ? `<button class="share-btn" type="button" data-native-share>${SHARE_ICON.more}<span>More</span></button>` : ""}
    </div>
    <textarea class="copy-box" readonly hidden>${esc(full)}</textarea>
    <div class="row end"><button class="btn ghost" type="button" data-done>Done</button></div></div>`;
  const close = () => { if (sheet.open) sheet.close(); };
  $("[data-done]", sheet).addEventListener("click", close);
  $("[data-sent]", sheet).addEventListener("click", () => setTimeout(close, 300));
  $("[data-copy-share]", sheet).addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(full); toast("Copied — paste it into your group chat"); setTimeout(close, 900); }
    catch { const box = $(".copy-box", sheet); box.hidden = false; box.select(); toast("Select the text and copy it"); }
  });
  $("[data-native-share]", sheet)?.addEventListener("click", async () => {
    try { await navigator.share({ text: full }); close(); } catch { /* cancelled */ }
  });
  sheet.onclose = null;
  sheet.showModal();
}

// ---------------- leagues ----------------
function entryFor(day) { return [dayTotal(day), dayMs(day), marks(day)]; }
function syncLeagues(day) {
  if (!state.me.name) return;
  const entry = entryFor(day);
  for (const lg of myLeagues()) L.setEntry(lg, state.me, day, entry);
  save();
  L.pushLive(myLeagues(), state.me, day, entry).catch(() => { /* offline: the next sync catches up */ });
}
const inviteUrl = lg => `${CONFIG.siteUrl}#join=${L.inviteCode(lg, today())}`;
async function ensureProfile(reason) {
  if (state.me.name) return true;
  const result = await profileSheet(reason);
  return Boolean(result);
}
function profileSheet(reason = "Pick a name and an animal. Friends see these in league tables.") {
  return new Promise(resolve => {
    sheet.innerHTML = `<form class="sheet-body" method="dialog">
      <h2>Your player card</h2><p>${esc(reason)}</p>
      <label class="field"><span>Name</span><input name="name" maxlength="24" required value="${esc(state.me.name)}" placeholder="e.g. Kay" autocomplete="nickname"></label>
      <fieldset class="avatars"><legend>Avatar</legend>${AVATARS.map(a => `<label><input type="radio" name="avatar" value="${a}" ${a === state.me.avatar ? "checked" : ""}><span>${a}</span></label>`).join("")}</fieldset>
      <div class="row end"><button class="btn ghost" type="button" data-cancel>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
    const form = $("form", sheet);
    const done = value => { sheet.close(); resolve(value); };
    form.addEventListener("submit", e => {
      e.preventDefault();
      const name = form.name.value.replace(/[<>]/g, "").trim().slice(0, 24);
      if (!name) return form.name.focus();
      state.me.name = name; state.me.avatar = form.avatar.value || state.me.avatar; save();
      for (const lg of myLeagues()) if (lg.members[state.me.id]) { lg.members[state.me.id].name = name; lg.members[state.me.id].avatar = state.me.avatar; }
      syncLeagues(today()); done(true);
    });
    $("[data-cancel]", sheet).addEventListener("click", () => done(false));
    sheet.onclose = () => resolve(false);
    sheet.showModal(); setTimeout(() => form.name.focus(), 50);
  });
}
function ask(title, html, yes = "OK", no = "Cancel", raw = false) {
  return new Promise(resolve => {
    sheet.innerHTML = `<div class="sheet-body"><h2>${esc(title)}</h2>${raw ? html : `<p>${esc(html)}</p>`}<div class="row end">${no ? `<button class="btn ghost" type="button" data-no>${esc(no)}</button>` : ""}<button class="btn primary" type="button" data-yes>${esc(yes)}</button></div></div>`;
    const done = v => { sheet.onclose = null; sheet.close(); resolve(v); };
    $("[data-yes]", sheet).addEventListener("click", () => done(true));
    $("[data-no]", sheet)?.addEventListener("click", () => done(false));
    sheet.onclose = () => resolve(false);
    sheet.showModal();
    $(".copy-box", sheet)?.select();
  });
}
async function challenge() {
  if (!(await ensureProfile("Pick a name so friends know who to beat."))) return;
  let lg = myLeagues()[0];
  if (!lg) { lg = L.newLeague(`${state.me.name}'s league`); state.leagues.push(lg); syncLeagues(today()); save(); }
  const d = today();
  share(`I scored ${dayTotal(d)}/${MAX} on Daily Stack #${stackNumber(d)}. Join my league “${lg.name}” and try to beat me:`, inviteUrl(lg), "Challenge friends");
}

function renderLeagues() {
  const t = today();
  main.innerHTML = `<header class="page-head"><h1>Leagues</h1><p>Everyone gets the same stack. Start a league, share the link, and see who builds the tallest tower.</p></header>
    <div class="page-grid">
      <section class="card me-card">${state.me.name ? `<span class="big-avatar">${esc(state.me.avatar)}</span><div><h2>${esc(state.me.name)}</h2><p>That's you in league tables.</p></div><button class="btn small" type="button" data-profile>Edit</button>`
        : `<span class="big-avatar">${esc(state.me.avatar)}</span><div><h2>Set up your player card</h2><p>Choose a name before you join or start a league.</p></div><button class="btn primary small" type="button" data-profile>Set up</button>`}</section>
      ${L.isLive() ? `<section class="card"><h2>Everyone</h2><p>The global table for today's stack.</p>${state.leagues.some(l => l.id === L.GLOBAL_ID) ? `<a class="btn" href="#league-${L.GLOBAL_ID}">Open the global table</a>` : `<button class="btn primary" type="button" data-join-global>Join the global table</button>`}</section>` : ""}
      ${myLeagues().filter(l => l.id !== L.GLOBAL_ID).map(lg => {
        const rows = L.standings(lg, "today", t), mine = rows.findIndex(r => r.pid === state.me.id);
        return `<a class="card league-card" href="#league-${esc(lg.id)}"><h2>${esc(lg.name)}</h2><p>${Object.keys(lg.members).length} player${Object.keys(lg.members).length === 1 ? "" : "s"} · ${mine >= 0 ? `you're ${ordinal(mine + 1)} today` : "you haven't played today"}</p>
          <ol class="mini-table">${rows.slice(0, 3).map((r, k) => `<li class="${r.pid === state.me.id ? "me" : ""}"><span>${k + 1}</span><span>${esc(r.avatar)} ${esc(r.name)}</span><b>${r.score}</b></li>`).join("") || `<li><span></span><span>No scores yet today</span><b></b></li>`}</ol></a>`;
      }).join("")}
      <form class="card" data-create><h2>Start a league</h2><p>Name it, then send the invite link to your friends, family or office chat.</p>
        <div class="inline"><input name="name" maxlength="24" placeholder="e.g. The Office" aria-label="League name" required><button class="btn primary" type="submit">Create</button></div></form>
      <form class="card" data-paste><h2>Got an invite?</h2><p>Open the link, or paste it here.</p>
        <div class="inline"><input name="link" placeholder="Paste invite link" aria-label="Invite link" required><button class="btn" type="submit">Join</button></div></form>
      <section class="card how"><h2>How tables update</h2>${L.isLive()
        ? `<p>Tables are live. Your score posts after every game you finish.</p>`
        : `<p>No sign-up and no server: your scores travel inside invite links. Tap <b>Share update</b> after you play and post it in your group chat — when friends open it, their table updates. Their links update yours the same way.</p>`}</section>
    </div>`;
}
const ordinal = n => `${n}${["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th"}`;
let leagueView = "today", lastPull = {};
function renderLeague(id) {
  const lg = myLeagues().find(l => l.id === id);
  if (!lg) { main.innerHTML = `<header class="page-head"><h1>League not found</h1><p>You may have left it. Ask a friend for a fresh invite link.</p></header><a class="btn" href="#leagues">All leagues</a>`; return; }
  const t = today();
  if (state.me.name && lg.members[state.me.id]) { L.setEntry(lg, state.me, t, entryFor(t)); save(); } // your own row is always current
  const rows = L.standings(lg, leagueView, t), crown = L.crownFor(lg, t);
  const count = Object.keys(lg.members).length;
  main.innerHTML = `<a class="back" href="#leagues">← Leagues</a>
    <header class="page-head"><h1>${esc(lg.id === L.GLOBAL_ID ? "Everyone" : lg.name)}</h1><p>${count} player${count === 1 ? "" : "s"} · Stack #${stackNumber(t)} · ${L.isLive() ? "live table" : "updates when links are shared"}</p></header>
    <div class="seg" role="tablist">${[["today", "Today"], ["week", "This week"], ["all", "All time"]].map(([v, label]) => `<button type="button" role="tab" aria-selected="${v === leagueView}" data-view="${v}">${label}</button>`).join("")}</div>
    <ol class="league-table">${rows.map((r, k) => `<li class="${r.pid === state.me.id ? "me" : ""}"><span class="rank">${k < 3 ? ["🥇", "🥈", "🥉"][k] : k + 1}</span>
      <span class="who"><span class="av">${esc(r.avatar)}</span><span><strong>${esc(r.name)}${crown === r.pid ? ` <span title="Last week's winner">👑</span>` : ""}</strong><small>${leagueView === "today" ? `${[...(r.marks || "")].map(m => MARK[m]).join("")}<span class="t"> · ${formatTime(r.ms)}</span>` : `${r.days} day${r.days === 1 ? "" : "s"}`}</small></span></span>
      <b class="pts">${r.score}</b></li>`).join("") || `<li class="empty">No scores ${leagueView === "today" ? "yet today" : "for this period"}. ${played(t, lineup(t).games[0]) ? "" : "Play today's stack to get on the board."}</li>`}</ol>
    <div class="row">${lg.id === L.GLOBAL_ID ? "" : `<button class="btn primary" type="button" data-share-league="${esc(lg.id)}">${L.isLive() ? "Invite friends" : "Share update"}</button><button class="btn" type="button" data-copy-league="${esc(lg.id)}">Copy invite link</button>`}</div>
    ${!state.me.name ? `<p class="note">Set up your player card to appear in this table. <button class="link" type="button" data-profile>Set up</button></p>` : ""}
    <details class="leave"><summary>Leave this league</summary><p>You can rejoin any time from an invite link.</p><button class="btn danger small" type="button" data-leave="${esc(lg.id)}">Leave ${esc(lg.name)}</button></details>`;
  if (L.isLive() && Date.now() - (lastPull[id] || 0) > 20000) {
    lastPull[id] = Date.now();
    L.pullLive(lg, t, state.me.id).then(n => { save(); if (n && route().id === id) renderLeague(id); }).catch(() => {});
  }
}
async function renderJoin(code) {
  const inv = L.readInvite(code);
  if (!inv) { toast("That invite link looks broken — ask for a new one"); history.replaceState(null, "", "#leagues"); return renderLeagues(); }
  const existing = myLeagues().find(l => l.id === inv.id);
  if (existing) {
    const added = L.mergeLeague(existing, inv, state.me.id); save();
    toast(added ? `Table updated with ${added} new score${added === 1 ? "" : "s"}` : "Table already up to date");
    history.replaceState(null, "", `#league-${inv.id}`); return renderLeague(inv.id);
  }
  const rows = L.standings(inv, "today", today()).slice(0, 5);
  main.innerHTML = `<section class="join card">
    <p class="kicker">You're invited</p><h1>${esc(inv.name)}</h1>
    <p>${Object.keys(inv.members).length} player${Object.keys(inv.members).length === 1 ? "" : "s"} building the daily stack together.</p>
    ${rows.length ? `<ol class="mini-table">${rows.map((r, k) => `<li><span>${k + 1}</span><span>${esc(r.avatar)} ${esc(r.name)}</span><b>${r.score}</b></li>`).join("")}</ol>` : ""}
    <button class="btn primary big" type="button" data-accept>Join ${esc(inv.name)}</button><a class="btn ghost" href="#today">Not now</a></section>`;
  $("[data-accept]", main).addEventListener("click", async () => {
    if (!(await ensureProfile(`Pick the name ${inv.name} will see.`))) return;
    const lg = { id: inv.id, name: inv.name, members: {}, joinedAt: Date.now() };
    L.mergeLeague(lg, inv, state.me.id);
    state.leagues.push(lg); syncLeagues(today()); save();
    sfx("win"); toast(`You're in ${inv.name}!`);
    history.replaceState(null, "", `#league-${lg.id}`); render();
  });
}

// ---------------- unlimited, archive, stats, settings ----------------
function renderUnlimited() {
  const trips = state.trips || {}, kicks = state.kicks || {};
  main.innerHTML = `<header class="page-head"><h1>Unlimited</h1><p>Every game, any time, with a new puzzle each go. Practice scores never touch your daily total or your leagues.</p></header>
    <a class="card trip-card" href="#trip"><span class="trip-ico" aria-hidden="true">🗺️</span><span><strong>Random road trip</strong><small>A Journey through a surprise country: 5 questions, one map.${trips.plays ? ` Best ${trips.best}% · ${trips.plays} trip${trips.plays === 1 ? "" : "s"}` : ""}</small></span><b aria-hidden="true">→</b></a>
    <a class="card trip-card fg-kick-card" href="#kickabout"><span class="trip-ico" aria-hidden="true">⚽</span><span><strong>Random footy grid</strong><small>Nine squares, any grid from the archive of thousands.${kicks.plays ? ` Best ${kicks.best} pts · ${kicks.plays} grid${kicks.plays === 1 ? "" : "s"}` : ""}</small></span><b aria-hidden="true">→</b></a>
    ${CATEGORIES.map(c => `<section class="cat-row" style="--c:${c.color}"><h2><span class="block-ico">${ICON[c.id]}</span>${esc(c.name)}</h2>
      <div class="mini-grid">${ALL_GAMES.filter(g => g.cat === c.id).map(g => { const p = state.practice[g.id]; return `<button class="mini" type="button" data-practice="${g.id}"><strong>${esc(g.title)}${isNew(g) ? ` <span class="new-tag">New</span>` : ""}</strong><small>${esc(g.tagline)}</small>${p ? `<span class="best">Best ${p.best} · ${p.plays} play${p.plays === 1 ? "" : "s"}</span>` : ""}</button>`; }).join("")}</div></section>`).join("")}`;
}
function renderArchive() {
  const t = today();
  const days = Array.from({ length: 30 }, (_, k) => addDays(t, -(k + 1)));
  main.innerHTML = `<header class="page-head"><h1>Archive</h1><p>The last 30 stacks. Archive plays are just for fun — they don't count towards streaks or leagues.</p></header>
    <ol class="archive">${days.map(d => { const n = dayDone(d); return `<li><a href="#day-${d}"><span class="num">#${stackNumber(d)}</span><span>${esc(niceDate(d, { weekday: "short", day: "numeric", month: "short" }))}</span><span class="marks">${n ? [...marks(d)].map(m => MARK[m]).join("") : ""}</span><b>${n ? dayTotal(d) : "Play"}</b></a></li>`; }).join("")}</ol>`;
}
function renderStats() {
  const t = today();
  const days = Object.keys(state.days).filter(d => dayDone(d) > 0).sort();
  const totals = days.map(dayTotal), complete = days.filter(d => dayDone(d) === 8);
  const avg = complete.length ? Math.round(complete.reduce((s, d) => s + dayTotal(d), 0) / complete.length) : 0;
  const best = totals.length ? Math.max(...totals) : 0;
  const last = Array.from({ length: 14 }, (_, k) => addDays(t, k - 13));
  const catAvg = CATEGORIES.map(c => {
    const scores = [];
    for (const d of days) for (const [gid, rec] of Object.entries(state.days[d].games)) if (GAME[gid]?.cat === c.id && !rec.gaveUp) scores.push(rec.s);
    return { c, n: scores.length, avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0 };
  });
  main.innerHTML = `<header class="page-head"><h1>Your stats</h1><p>Saved on this device only.</p></header>
    <section class="stat-tiles">
      <div><b>${streak()}</b><span>Current streak</span></div><div><b>${bestStreak()}</b><span>Best streak</span></div>
      <div><b>${best}</b><span>Best day</span></div><div><b>${avg}</b><span>Average full stack</span></div>
      <div><b>${complete.length}</b><span>Stacks finished</span></div><div><b>${Object.values(state.practice).reduce((s, p) => s + p.plays, 0)}</b><span>Unlimited plays</span></div>
      <div><b>${journeyStreak(state, t)}</b><span>Journey streak</span></div><div><b>${visited(state).length}</b><span>Countries visited</span></div>
      <div><b>${footyStreak(state, t)}</b><span>Footy Grid streak</span></div><div><b>${footyPlayed(state)}</b><span>Grids finished</span></div>
    </section>
    ${(() => { const ts = trophyState(), n = ts.filter(t => t.got).length; return `<section class="card"><h2>Trophies <small class="trophy-count">${n} of ${ts.length}</small></h2>
      <ul class="trophies">${ts.map(t => `<li class="trophy ${t.got ? "got" : ""}"><span class="ico" aria-hidden="true">${t.icon}</span><strong>${esc(t.name)}</strong><small>${esc(t.how)}</small>${t.got ? `<span class="tick">Unlocked</span>` : t.need > 1 ? `<span class="prog" role="img" aria-label="${t.have} of ${t.need}"><i style="width:${Math.round(t.have / t.need * 100)}%"></i></span><span class="prog-n">${t.have.toLocaleString("en-IE")} / ${t.need.toLocaleString("en-IE")}</span>` : ""}</li>`).join("")}</ul></section>`; })()}
    <section class="card"><h2>Last 14 days</h2><div class="bars">${last.map(d => { const v = dayTotal(d); return `<div class="bar" title="${esc(niceDate(d, { day: "numeric", month: "short" }))}: ${v}"><span style="height:${Math.max(2, v / MAX * 100)}%"></span><small>${keyDay(d)}</small></div>`; }).join("")}</div></section>
    <section class="card"><h2>By category</h2><ul class="cat-bars">${catAvg.map(({ c, n, avg: a }) => `<li style="--c:${c.color}"><span>${esc(c.name)}</span><span class="track"><i style="width:${a}%"></i></span><b>${n ? a : "–"}</b></li>`).join("")}</ul><p class="note">Average score out of 100 per game in each category.</p></section>`;
}
const keyDay = d => niceDate(d, { weekday: "narrow" });
let deferredInstall = null;
function renderSettings() {
  const mail = (subject, text) => `mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  main.innerHTML = `<header class="page-head"><h1>Settings</h1></header>
    <div class="page-grid">
      <section class="card"><h2>Player card</h2><div class="setting"><span class="big-avatar">${esc(state.me.avatar)}</span><span>${state.me.name ? esc(state.me.name) : "No name yet"}</span><button class="btn small" type="button" data-profile>Edit</button></div></section>
      <section class="card"><h2>Look and sound</h2>
        <div class="setting"><span>Appearance</span><div class="seg small">${[["auto", "Auto"], ["light", "Day"], ["dark", "Night"]].map(([v, l]) => `<button type="button" aria-pressed="${state.prefs.theme === v}" data-theme="${v}">${l}</button>`).join("")}</div></div>
        <div class="setting"><span>Sound effects</span><button class="switch" type="button" role="switch" aria-checked="${sound.enabled}" data-sound><i></i></button></div></section>
      <section class="card"><h2>Install</h2><p>Add Daily Stack to your home screen or desktop. It opens full screen and works offline.</p><button class="btn" type="button" data-install>Install Daily Stack</button></section>
      <section class="card"><h2>Help and feedback</h2><p>Email <b>${esc(CONFIG.supportEmail)}</b> — your mail app opens a draft.</p>
        <div class="links"><a href="${mail("Daily Stack bug report", `What happened:\n\nGame:\nDevice/browser: ${navigator.userAgent}`)}">Report a bug</a><a href="${mail("Daily Stack idea", "My idea for a game or feature:\n")}">Suggest a game</a><a href="${mail("Daily Stack content correction", "Stack number:\nGame:\nWhat's wrong:\n")}">Report a wrong answer</a><a href="${mail("Sponsoring Daily Stack", "Business name:\nWebsite:\nDates:\n")}">Advertise or sponsor a day</a>${CONFIG.tipUrl ? `<a href="${esc(CONFIG.tipUrl)}" target="_blank" rel="noopener">Buy us a coffee</a>` : ""}</div></section>
      <section class="card"><h2>Privacy</h2><p>No account needed. Scores, streaks and settings stay in this browser. League scores travel only inside the links you choose to share${L.isLive() ? " and on our league server" : ""}. Pictures load from Wikimedia, Apple, TMDB, IGDB and flagcdn.${CONFIG.ads.adsenseClient ? " Ads are served by Google, which may use cookies where you allow it." : ""}</p><a class="btn small" href="privacy.html">Full privacy notice</a></section>
      <section class="card"><h2>Start over</h2><p>Erase every score, streak and league on this device.</p><button class="btn danger" type="button" data-reset>Erase my data</button></section>
    </div>`;
}

// ---------------- events ----------------
document.addEventListener("click", async e => {
  const t = e.target.closest("button, a"); if (!t) return;
  const d = t.dataset;
  if (d.open) { e.preventDefault(); openGame(d.open, { day: d.day || today(), mode: "daily" }); }
  else if (d.practice) openGame(d.practice, { mode: "practice" });
  else if ("start" in d) startGame();
  else if ("again" in d) { const gid = session.gid; openGame(gid, { mode: "practice" }); startGame(); }
  else if ("closeGame" in d) { if (t.tagName === "A") closeGame(); else closeGame(); }
  else if (d.summary) showSummary(d.summary);
  else if (d.shareDay) share(shareText(d.shareDay), CONFIG.siteUrl, "Share your stack");
  else if (d.shareGame) { const p = played(d.day, d.shareGame), g = GAME[d.shareGame], star = lineup(d.day).star === d.shareGame; share(`Daily Stack #${stackNumber(d.day)} · ${g.title}\n${p.s >= 80 ? "🟩" : p.s >= 40 ? "🟨" : "🟥"} ${p.s}/100${star ? ` (2× = ${p.s * 2})` : ""} — can you beat it?`, CONFIG.siteUrl, `Share ${g.title}`); }
  else if ("shareToday" in d) share(dayShareText(today()), CONFIG.siteUrl, "Share your day");
  else if ("challenge" in d) challenge();
  else if ("dismissIntro" in d) { state.seenIntro = true; save(); render(); }
  else if ("profile" in d) { await profileSheet(); render(); }
  else if (d.view) { leagueView = d.view; render(); }
  else if (d.shareLeague) { const lg = myLeagues().find(l => l.id === d.shareLeague); if (!(await ensureProfile("Pick a name so friends know who's who."))) return; syncLeagues(today()); share(`Daily Stack league “${lg.name}” — today I've got ${dayTotal(today())}/${MAX}. Tap to join and see the table:`, inviteUrl(lg), "Share the league"); }
  else if (d.copyLeague) { const lg = myLeagues().find(l => l.id === d.copyLeague); syncLeagues(today()); try { await navigator.clipboard.writeText(inviteUrl(lg)); toast("Invite link copied"); } catch { ask("Copy this link", `<textarea class="copy-box" readonly>${esc(inviteUrl(lg))}</textarea>`, "Done", null, true); } }
  else if (d.leave) { if (await ask("Leave league?", "Your copy of this table is removed from this device.", "Leave", "Stay")) { state.leagues = state.leagues.filter(l => l.id !== d.leave); save(); go("leagues"); } }
  else if ("joinGlobal" in d) { if (!(await ensureProfile("Pick the name everyone will see."))) return; state.leagues.push({ id: L.GLOBAL_ID, name: "Everyone", members: {}, joinedAt: Date.now(), nameLocked: true }); syncLeagues(today()); go(`league-${L.GLOBAL_ID}`); }
  else if (d.theme && t.closest(".seg")) { state.prefs.theme = d.theme; save(); applyTheme(); render(); }
  else if ("sound" in d) { sound.enabled = !sound.enabled; state.prefs.sound = sound.enabled; save(); sfx("good"); render(); }
  else if ("install" in d) installApp();
  else if ("reset" in d) { if (await ask("Erase everything?", "This removes all scores, streaks and leagues on this device. It can't be undone.", "Erase", "Cancel")) { const keep = state.prefs; state = fresh(); state.prefs = keep; state.migrated = true; save(); toast("All local data erased"); go("today"); } }
});
document.addEventListener("submit", async e => {
  const f = e.target;
  if (f.matches("[data-create]")) {
    e.preventDefault();
    if (!(await ensureProfile("Pick a name before starting your league."))) return;
    const lg = L.newLeague(f.name.value); state.leagues.push(lg); syncLeagues(today()); save();
    go(`league-${lg.id}`); setTimeout(() => toast("League created — now invite your friends"), 200);
  } else if (f.matches("[data-paste]")) {
    e.preventDefault();
    const m = f.link.value.match(/#join=([A-Za-z0-9_-]+)/) || f.link.value.trim().match(/^([A-Za-z0-9_-]{20,})$/);
    if (!m) return toast("That doesn't look like an invite link");
    go(`join=${m[1]}`);
  }
});
$("#game-close").addEventListener("click", requestClose);
$("#game-giveup").addEventListener("click", () => giveUp());
dialog.addEventListener("cancel", e => { e.preventDefault(); requestClose(); });
document.addEventListener("keydown", e => {
  if (!dialog.open || sheet.open) return;
  const typing = e.target.matches?.("input[type=text], input:not([type]), textarea");
  if (!session?.playing) {
    if (e.key === "Enter" && !typing && $("[data-start]", body)) { e.preventDefault(); startGame(); }
    return;
  }
  if (typing) return;
  session.api?.onKey?.(e);
});
$("#sound-btn").addEventListener("click", () => { sound.enabled = !sound.enabled; state.prefs.sound = sound.enabled; save(); paintSoundBtn(); if (sound.enabled) sfx("good"); });
function paintSoundBtn() { $("#sound-btn").setAttribute("aria-pressed", String(sound.enabled)); $("#sound-btn").classList.toggle("off", !sound.enabled); }
// Following a link (or pressing Back) while a result or summary is showing closes it.
// A game in progress stays open: leaving one goes through the close button.
window.addEventListener("hashchange", () => { if (dialog.open && !session?.playing) closeGame(); else render(); });
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
async function installApp() {
  if (deferredInstall) { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  ask("Install Daily Stack", ios ? "In Safari, tap the Share button, then “Add to Home Screen”." : "Use your browser menu and choose “Install app” or “Add to Home screen”.", "Got it", null);
}
let shownDay = today();
setInterval(() => {
  $$("[data-countdown]").forEach(el => { el.textContent = countdownText(); });
  if (today() !== shownDay) { shownDay = today(); if (!busy()) render(); }
}, 20000);
window.addEventListener("storage", e => { if (e.key === KEY && !busy()) { state = load(); render(); } });

if ("serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").then(r => r.update()).catch(() => {}));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || busy() || sessionStorage.getItem("ds-reloaded")) return;
    sessionStorage.setItem("ds-reloaded", "1"); location.reload();
  });
}

applyTheme(); paintSoundBtn(); render();
document.documentElement.classList.add("ready");
