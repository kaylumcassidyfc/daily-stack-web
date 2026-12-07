// Footy Grid: a new 3×3 football grid every day. Each square needs a player who
// played for the club on its row and the club or country above it. Rarer players
// score more. Players come from Wikidata and load when the page opens.
import { $, $$, esc, dayNumber, addDays, stackNumber, niceDate, sfx, confetti, countUp, norm } from "./util.js";
import { deckOrder } from "./games.js";
import { TEAMS, GRIDS } from "./footy-index.js";
import { TIERS } from "./journey.js";

const GUESSES = 12, MISS = "⬛", EMPTY = "⬜";
const cellPts = t => 8 + t; // Common 8 … Legendary 12
const MAX_PTS = 9 * cellPts(4);

// ---------------- today's grid ----------------
// Grids are dealt from a shuffled deck, so none comes back until every one has had a day.
export function gridFor(day) {
  const n = dayNumber(day), len = GRIDS.length;
  return deckOrder("footy", len, Math.floor(n / len))[n % len];
}
const split = g => ({ rows: GRIDS[g].slice(0, 3), cols: GRIDS[g].slice(3) });

// ---------------- badges ----------------
const flagUrl = iso => `https://flagcdn.com/w80/${iso.toLowerCase()}.png`;
function inkOn(hex) {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1b1530" : "#ffffff";
}
export function badge(k) {
  const t = TEAMS[k];
  if (t.k === "nation") return `<img class="fg-flag" src="${flagUrl(t.iso)}" alt="" width="40" height="30" loading="lazy" decoding="async">`;
  if (t.k === "pos") return `<span class="fg-badge gk" aria-hidden="true">🧤</span>`;
  return `<span class="fg-badge" style="--bc:${t.color};--bt:${inkOn(t.color)}" aria-hidden="true">${esc(t.short)}</span>`;
}
const teamName = k => TEAMS[k].name;
const nick = k => TEAMS[k].nick || TEAMS[k].name;
const andList = items => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
function header(k) {
  return `<div class="fg-head" title="${esc(teamName(k))}">${badge(k)}<span>${esc(nick(k))}</span></div>`;
}
function pickHead(a, b) {
  return `<div class="fg-pick-head"><span>${badge(a)}<b>${esc(teamName(a))}</b></span><span class="fg-x" aria-hidden="true">×</span><span>${badge(b)}<b>${esc(teamName(b))}</b></span></div>
    <button class="icon-btn fg-close" type="button" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
}

// ---------------- players ----------------
let db = null;
export function loadPlayers() {
  db ||= fetch("data/footy.json").then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then(prep)
    .catch(err => { db = null; throw err; });
  return db;
}
const words = s => norm(s).split(" ").filter(Boolean);
function prep(d) {
  const list = d.p.map(([name, born, fame, teams, alias = []], i) => ({ i, name, born, fame, teams: new Set(teams), keys: [name, ...alias].map(words) }));
  const byTeam = TEAMS.map(() => []);
  for (const p of list) for (const t of p.teams) byTeam[t]?.push(p);
  return { list, byTeam };
}
// Every word typed has to start a word of the name, in any order: "van per" finds Robin van Persie.
function search(base, text, limit = 8) {
  const q = words(text);
  if (!q.length || q.join("").length < 2) return [];
  const whole = q.join(" "), hits = [];
  for (const p of base.list) {
    let best = -1;
    for (const k of p.keys) {
      if (!q.every(w => k.some(x => x.startsWith(w)))) continue;
      const kj = k.join(" ");
      best = Math.max(best, kj === whole ? 3 : k.at(-1) === q.at(-1) ? 2 : kj.startsWith(whole) ? 1 : 0);
    }
    if (best >= 0) hits.push([best, p]);
  }
  hits.sort((a, b) => b[0] - a[0] || b[1].fame - a[1].fame);
  return hits.slice(0, limit).map(h => h[1]);
}
const answersFor = (base, a, b) => base.byTeam[a].filter(p => p.teams.has(b)).sort((x, y) => y.fame - x.fame);
// Rarity: how many of the right answers are better known than yours.
function tierOf(list, p) {
  const f = list.filter(x => x.fame > p.fame).length / list.length;
  return f < 0.1 ? 0 : f < 0.3 ? 1 : f < 0.55 ? 2 : f < 0.8 ? 3 : 4;
}

// ---------------- records ----------------
// rec: { g: grid, c: nine cells (null or { n: name, t: tier }), left: guesses left, done, s: score out of 100 }
const scoreOf = rec => Math.round(rec.c.reduce((s, x) => s + (x ? cellPts(x.t) : 0), 0) / MAX_PTS * 100);
const filled = rec => rec.c.filter(Boolean).length;
export const footyMarks = rec => [0, 1, 2].map(r => rec.c.slice(r * 3, r * 3 + 3).map(x => x ? TIERS[x.t].mark : rec.done ? MISS : EMPTY).join("")).join("\n");
export function footyStreak(state, today) {
  const done = d => state.footy?.[d]?.done;
  let n = 0, d = today;
  if (!done(d)) d = addDays(d, -1);
  while (done(d)) { n++; d = addDays(d, -1); }
  return n;
}
export const footyPlayed = state => Object.values(state.footy || {}).filter(r => r.done).length;
export function footyShare(rec, day) {
  return `⚽ Footy Grid #${stackNumber(day)} · ${filled(rec)}/9 · ${rec.s} pts\n${footyMarks(rec)}`;
}
export const footyLine = rec => `⚽ Footy Grid ${filled(rec)}/9 · ${rec.s} pts`;

// The card on the home page: today's six clubs and countries, no player data needed.
export function footyCard(state, day) {
  const rec = state.footy?.[day], g = rec?.g ?? gridFor(day), { rows, cols } = split(g);
  const cell = i => { const x = rec?.c?.[i]; return `<i class="${x ? `t${x.t}` : rec?.done ? "miss" : ""}"></i>`; };
  const who = k => esc(andList(k.map(nick)));
  return `<article class="card fg-card">
    <a class="fg-mini" href="#footy" tabindex="-1" aria-hidden="true"><span></span>${cols.map(badge).join("")}${rows.map((r, ri) => `${badge(r)}${[0, 1, 2].map(ci => cell(ri * 3 + ci)).join("")}`).join("")}</a>
    <div class="fg-card-copy"><p class="kicker">Footy Grid <span>#${stackNumber(day)}</span></p><h2>⚽ Today's grid</h2>
    ${rec?.done ? `<p>You filled <b>${filled(rec)} of 9</b> · ${rec.s} points</p><a class="btn" href="#footy">See your grid</a>`
      : `<p>${who(rows)} meet ${who(cols)}. Name a player for each square: the rarer, the better.</p><a class="btn primary" href="#footy">${rec && filled(rec) ? "Carry on" : "Play the grid"} →</a>`}</div></article>`;
}

// ---------------- the page ----------------
let live = null;
export function stopFooty() { live?.stop(); live = null; }

// ctx: { state(), save(), today(), share(text, url, title), toast(msg), siteUrl, adSlot(name), fillAds(el), countdown() }
export function renderFooty(main, ctx, { practice = false } = {}) {
  stopFooty();
  const state = ctx.state(), day = ctx.today();
  state.footy ||= {}; state.kicks ||= { plays: 0, best: 0 };
  let rec = practice ? null : state.footy[day] || null;
  let g;
  if (practice) { const skip = gridFor(day); do g = Math.floor(Math.random() * GRIDS.length); while (g === skip); }
  else g = rec?.g ?? gridFor(day);
  const { rows, cols } = split(g);
  const streak = footyStreak(state, day), done = footyPlayed(state);
  main.innerHTML = `
  <section class="fg-hero">
    <div class="fg-hero-copy">
      <p class="kicker">${practice ? "Kickabout" : `Footy Grid <span>#${stackNumber(day)}</span>`}</p>
      <h1><span aria-hidden="true">⚽</span> ${practice ? "Random grid" : "Today's grid"}</h1>
      <p class="fg-sub">${practice ? "A bonus grid: it doesn't change today's." : esc(niceDate(day, { weekday: "long", day: "numeric", month: "long" }))}</p>
    </div>
    <ul class="jr-badges fg-badges">
      <li><b>${streak}</b><span>day streak</span></li>
      <li><b>${done}</b><span>grid${done === 1 ? "" : "s"} done</span></li>
    </ul>
  </section>
  <section class="fg-stage">
    <div class="fg-board-card card">
      <div class="fg-hud"><span>Guesses left <b data-fg-left>${GUESSES}</b></span><span>Score <b data-fg-score>0</b></span></div>
      <div class="fg-board" data-fg-board>
        <div class="fg-corner" aria-hidden="true">⚽</div>
        ${cols.map(header).join("")}
        ${rows.map((r, ri) => `${header(r)}${cols.map((c, ci) => `<button class="fg-cell" type="button" data-cell="${ri * 3 + ci}" aria-label="${esc(teamName(r))} and ${esc(teamName(c))}: empty"><span class="fg-plus" aria-hidden="true">+</span></button>`).join("")}`).join("")}
      </div>
      <div class="row center fg-actions"><button class="btn ghost" type="button" data-fg-giveup>Give up</button></div>
    </div>
    <div class="fg-side card" data-fg-side><p class="jr-loading">Pumping up the ball…</p></div>
  </section>
  <section class="jr-foot">${ctx.adSlot("feed")}</section>
  <p class="jr-credit">Players and clubs from <a href="https://www.wikidata.org/" target="_blank" rel="noopener">Wikidata</a> (CC0): any first-team spell counts, loans included. Rarity is our estimate of how well known each player is. Flags from flagcdn. Not linked to any club or league.</p>`;
  ctx.fillAds(main);

  const page = { stopped: false, cleanup: [] };
  page.stop = () => { page.stopped = true; page.cleanup.forEach(fn => fn()); };
  live = page;
  const side = $("[data-fg-side]", main), board = $("[data-fg-board]", main);
  const leftEl = $("[data-fg-left]", main), scoreEl = $("[data-fg-score]", main), giveUp = $("[data-fg-giveup]", main);
  const pick = document.createElement("dialog");
  pick.className = "sheet fg-pick";
  document.body.append(pick);
  page.cleanup.push(() => { if (pick.open) pick.close(); pick.remove(); });

  let base = null;
  const save = () => { if (!practice) { state.footy[day] = rec; ctx.save(); } };
  const legend = `<p class="jr-legend" aria-label="Rarity, from common to legendary">${TIERS.map(t => `<span>${t.mark} ${t.name}</span>`).join("")}</p>`;

  function paint() {
    const r = rec || { c: Array(9).fill(null), left: GUESSES };
    leftEl.textContent = r.left; scoreEl.textContent = rec ? scoreOf(rec) : 0;
    $$(".fg-cell", board).forEach(btn => {
      const i = +btn.dataset.cell, x = r.c[i], a = rows[Math.floor(i / 3)], b = cols[i % 3];
      btn.className = `fg-cell${x ? ` hit t${x.t}` : rec?.done ? " miss" : ""}`;
      btn.innerHTML = x ? `<span class="fg-name">${esc(x.n)}</span><span class="fg-tier">${TIERS[x.t].mark} ${TIERS[x.t].name}</span>`
        : rec?.done ? `<span class="fg-plus" aria-hidden="true">${MISS}</span><span class="fg-tier">See answers</span>` : `<span class="fg-plus" aria-hidden="true">+</span>`;
      btn.setAttribute("aria-label", `${teamName(a)} and ${teamName(b)}: ${x ? `${x.n}, ${TIERS[x.t].name}` : rec?.done ? "see the answers" : "empty"}`);
    });
    giveUp.hidden = !rec || rec.done || !filled(rec) && rec.left === GUESSES;
  }

  function intro() {
    const resuming = rec && !rec.done;
    side.innerHTML = `<div class="fg-intro">
      <span class="chip" style="--c:#7ed957">${practice ? "Kickabout" : "Footy Grid"}</span>
      <h2>${resuming ? "Back on the pitch" : "How it works"}</h2>
      ${resuming ? `<p>${filled(rec)} of 9 squares filled, ${rec.left} guess${rec.left === 1 ? "" : "es"} left. Tap an empty square to carry on.</p>`
        : `<ol class="jr-how"><li><b>Tap a square</b> and name a player who played for <b>both</b> its row and its column (a club, a country or a position)</li><li><b>${GUESSES} guesses</b> for nine squares. A wrong player costs a guess</li><li><b>Rarer players score more.</b> Each player only once per grid</li></ol>${legend}`}
      ${practice ? "" : `<p class="muted small">Everyone gets the same grid today. A new one at midnight.</p>`}</div>`;
  }

  function open(i) {
    if (!base) return ctx.toast("Players are still loading…");
    const a = rows[Math.floor(i / 3)], b = cols[i % 3], list = answersFor(base, a, b);
    if (rec?.done || rec?.c[i]) return reveal(i, list);
    const used = new Set((rec?.c || []).filter(Boolean).map(x => x.n));
    pick.innerHTML = `<div class="sheet-body fg-pick-body">
      ${pickHead(a, b)}
      <form class="jr-answer fg-search" autocomplete="off"><input name="q" type="search" enterkeyhint="search" autocapitalize="words" autocorrect="off" spellcheck="false" maxlength="60" placeholder="Search for a player…" aria-label="Search for a player"></form>
      <p class="fg-said" aria-live="polite">${rec?.left ?? GUESSES} guess${(rec?.left ?? GUESSES) === 1 ? "" : "es"} left. Pick a player from the list.</p>
      <ul class="fg-results" role="listbox" aria-label="Players"></ul></div>`;
    const input = $("input", pick), results = $(".fg-results", pick), said = $(".fg-said", pick), form = $("form", pick);
    let shown = [];
    const draw = () => {
      shown = search(base, input.value);
      results.innerHTML = shown.map((p, k) => `<li><button type="button" role="option" data-k="${k}" ${used.has(p.name) ? "disabled" : ""}><b>${esc(p.name)}</b><small>${p.born ? `born ${p.born}` : ""}${used.has(p.name) ? " · on your grid" : ""}</small></button></li>`).join("")
        || (norm(input.value).length >= 2 ? `<li class="fg-none">No player by that name in our list.</li>` : "");
    };
    input.addEventListener("input", draw);
    form.addEventListener("submit", e => { e.preventDefault(); const first = shown.find(p => !used.has(p.name)); if (first) choose(first); });
    results.addEventListener("click", e => { const btn = e.target.closest("button[data-k]"); if (btn) choose(shown[+btn.dataset.k]); });
    $("[data-close]", pick).addEventListener("click", () => pick.close());
    pick.onclose = () => $(`.fg-cell[data-cell="${i}"]`, board)?.focus({ preventScroll: true });
    pick.showModal();
    input.focus();

    function choose(p) {
      if (!p || used.has(p.name) || page.stopped) return;
      rec ||= { g, c: Array(9).fill(null), left: GUESSES, v: 1 };
      if (p.teams.has(a) && p.teams.has(b)) {
        const t = tierOf(list, p);
        rec.c[i] = { n: p.name, t };
        sfx(t >= 3 ? "win" : "good");
        pick.close();
        const cellEl = $(`.fg-cell[data-cell="${i}"]`, board);
        paint();
        cellEl?.classList.add("fg-pop");
        ctx.toast(`${TIERS[t].mark} ${p.name}: ${TIERS[t].name}! ${list.length} player${list.length === 1 ? "" : "s"} fit`);
        if (filled(rec) === 9) return end(true);
        save();
      } else {
        rec.left -= 1;
        sfx("bad");
        form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
        said.innerHTML = `<b>${esc(p.name)}</b> didn't play for both. ${rec.left} guess${rec.left === 1 ? "" : "es"} left.`;
        input.select();
        paint();
        if (rec.left <= 0) { pick.close(); return end(true); }
        save();
      }
    }
  }

  function reveal(i, list) {
    const a = rows[Math.floor(i / 3)], b = cols[i % 3], x = rec?.c[i];
    const top = list.slice(0, 8), rare = list.length > 10 ? list.slice(-2) : [];
    pick.innerHTML = `<div class="sheet-body fg-pick-body">
      ${pickHead(a, b)}
      <p class="fg-said">${x ? `You said <b>${esc(x.n)}</b>: ${TIERS[x.t].mark} ${TIERS[x.t].name}. ` : ""}${list.length} player${list.length === 1 ? "" : "s"} fit this square.</p>
      <p class="fg-list-label">Best known</p><ul class="fg-answers">${top.map(p => `<li class="${x?.n === p.name ? "you" : ""}">${esc(p.name)}</li>`).join("")}</ul>
      ${rare.length ? `<p class="fg-list-label">Hardly anyone says</p><ul class="fg-answers">${rare.map(p => `<li class="${x?.n === p.name ? "you" : ""}">${esc(p.name)}</li>`).join("")}</ul>` : ""}</div>`;
    $("[data-close]", pick).addEventListener("click", () => pick.close());
    pick.onclose = null;
    pick.showModal();
  }

  function end(fresh) {
    rec.done = true; rec.s = scoreOf(rec);
    if (practice) { state.kicks.plays += 1; state.kicks.best = Math.max(state.kicks.best, rec.s); ctx.save(); } else save();
    paint(); result(fresh);
  }

  function result(fresh) {
    const n = filled(rec);
    const verdict = n === 9 ? (rec.s >= 85 ? "A perfect grid, and a rare one too. Unreal." : "Full grid! Every square filled.") : n >= 6 ? "Great shift. A few squares got away." : n >= 3 ? "Decent effort. Tap a square to see who would have fit." : "Tough one today. Tap a square to see who fit.";
    side.innerHTML = `<div class="jr-result fg-result">
      <span class="chip" style="--c:#7ed957">${practice ? "Kickabout" : `Footy Grid #${stackNumber(day)}`}</span>
      <div class="result-score"><b data-count>0</b><span>pts</span></div>
      <p class="jr-of">${n} of 9 squares · ${GUESSES - rec.left} wrong guess${GUESSES - rec.left === 1 ? "" : "es"}</p>
      <p class="verdict">${esc(verdict)}</p>
      <p class="emoji-row fg-emoji" aria-label="Your grid">${footyMarks(rec).replace(/\n/g, "<br>")}</p>
      <div class="row center">
        ${practice ? `<button class="btn primary" type="button" data-fg-again>Another random grid</button>` : `<button class="btn primary" type="button" data-fg-share>Share your grid</button><a class="btn" href="#kickabout">Play a random grid</a>`}
      </div>
      ${legend}
      <p class="muted small">Tap any square to see who fit.${practice ? "" : ` A new grid in <b data-countdown></b>`}</p></div>`;
    countUp($("[data-count]", side), rec.s, 900);
    $("[data-countdown]", side)?.replaceChildren(document.createTextNode(ctx.countdown()));
    $("[data-fg-share]", side)?.addEventListener("click", () => ctx.share(footyShare(rec, day), `${ctx.siteUrl}#footy`, "Share your grid"));
    $("[data-fg-again]", side)?.addEventListener("click", () => renderFooty(main, ctx, { practice: true }));
    if (fresh) {
      sfx(n >= 6 ? "win" : n >= 3 ? "good" : "bad");
      if (n === 9) confetti(["#0f7a43", "#ffffff", "#ffc400", "#7ed957", "#ff5a36"]);
      if (matchMedia("(max-width: 860px)").matches) requestAnimationFrame(() => side.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  board.addEventListener("click", e => { const c = e.target.closest(".fg-cell"); if (c) open(+c.dataset.cell); });
  // Giving up takes two taps, so a stray one can't end the grid.
  giveUp.addEventListener("click", () => {
    if (!rec || rec.done) return;
    if (!giveUp.dataset.sure) {
      giveUp.dataset.sure = "1"; giveUp.textContent = "Tap again to give up";
      setTimeout(() => { delete giveUp.dataset.sure; giveUp.textContent = "Give up"; }, 3000);
      return;
    }
    end(true);
  });

  paint();
  if (rec?.done) result(false); else intro();
  board.classList.add("loading");
  loadPlayers().then(b => { if (page.stopped) return; base = b; board.classList.remove("loading"); })
    .catch(() => {
      if (page.stopped) return;
      side.innerHTML = `<h2>No signal</h2><p>The players didn't load. Check your connection and try again.</p><button class="btn primary" type="button" data-fg-retry>Try again</button>`;
      $("[data-fg-retry]", side).addEventListener("click", () => renderFooty(main, ctx, { practice }));
    });
}
