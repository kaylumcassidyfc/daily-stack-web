const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
// Plays the December games as daily games: the browser clock is set to a day whose stack
// has each one, so the answers are known here. Checks scores and console errors.
// usage: node more_games.mjs [phone|desk|both] [dark]   (needs the site on http://127.0.0.1:8765)
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
mkdirSync(SHOTS + "more/", { recursive: true });
const G = await import(APP + "js/games.js");
const U = await import(APP + "js/util.js");
const CHARTS = JSON.parse(readFileSync(APP + "data/charts.json", "utf8"));
const SITE = "http://127.0.0.1:8765/";
const which = process.argv[2] || "both", dark = process.argv[3] === "dark";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const dayFor = id => { for (let i = 0; i < 90; i++) { const d = U.addDays("2026-12-10", i); if (G.lineupFor(d, U.dayNumber(d)).games.includes(id)) return d; } };

async function run(kind) {
  const phone = kind === "phone", tag = `${kind}${dark ? "-dark" : ""}`;
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: dark ? "dark" : "light" }
    : { viewport: { width: 1280, height: 860 }, colorScheme: dark ? "dark" : "light" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
  const tap = async sel => { const el = typeof sel === "string" ? await p.waitForSelector(sel) : sel; if (phone) await el.tap(); else await el.click(); };
  const shot = name => p.screenshot({ path: `${SHOTS}more/${name}-${tag}.png` });
  const score = async () => { await p.waitForSelector("#game .result-score", { timeout: 15000 }); await p.waitForTimeout(800); return +(await p.textContent("#game .result-score b")); };
  const open = async id => {
    const day = dayFor(id);
    await p.clock.setFixedTime(new Date(`${day}T12:00:00`));
    await p.goto(SITE + "#today", { waitUntil: "networkidle" });
    if (dark) await p.evaluate(() => document.documentElement.dataset.theme = "dark");
    await tap(`main [data-open="${id}"]`); await p.waitForTimeout(300);
    await tap("[data-start]"); await p.waitForTimeout(600);
    return { day, puzzle: G.puzzleFor(id, day) };
  };
  const close = async () => { await tap("#game-close"); await p.waitForTimeout(300); };

  // every game's daily puzzle must come out the same in the browser as here (no engine-dependent randomness)
  if (!phone) {
    await p.goto(SITE + "#today", { waitUntil: "networkidle" });
    const days = Array.from({ length: 30 }, (_, i) => U.addDays("2026-12-01", i));
    const ids = G.ALL_GAMES.map(g => g.id);
    const there = await p.evaluate(async ([ids, days]) => { const m = await import("./js/games.js"); return ids.map(id => days.map(d => JSON.stringify(m.puzzleFor(id, d)))); }, [ids, days]);
    const differ = ids.filter((id, k) => days.some((d, j) => JSON.stringify(G.puzzleFor(id, d)) !== there[k][j]));
    ok(!differ.length, `browser and Node deal different puzzles: ${differ.join(", ")}`);
  }

  // ---- Box Office Top 5: hints, a miss, a repeat, a typo, then bank ----
  {
    const { puzzle } = await open("box-office-chart");
    const chart = CHARTS.film[puzzle.i];
    await p.waitForSelector(".ch-row");
    ok((await p.textContent(".ch-head b")) === String(chart.y), "chart: year shown");
    ok((await p.$$(".ch-row")).length === 5, "chart: five rows");
    await tap('.ch-row[data-k="0"] .ch-top'); await tap('.ch-row[data-k="0"] [data-hint="genre"]');
    await tap('.ch-row[data-k="1"] .ch-top'); await tap('.ch-row[data-k="1"] [data-hint="pic"]');
    ok(await p.$('.ch-row[data-k="1"] .ch-art.blur'), "chart: blurred poster hint");
    ok((await p.textContent('.ch-row[data-k="0"] .ch-pts')) === "17", "chart: genre hint costs 1");
    const type = async t => { await p.fill(".ch .answer input", t); await p.press(".ch .answer input", "Enter"); await p.waitForTimeout(250); };
    await type("Zzzz Not A Film");
    await type("Zzzz not a film");
    ok((await p.textContent('[data-hud="miss"]')) === "9", "chart: one miss counted, repeat ignored");
    await shot("chart-film-mid");
    const typo = t => t.slice(0, -1) + (t.at(-1) === "q" ? "z" : "q");
    await type(chart.rows[0].t); await type(chart.rows[1].t); await type(chart.rows[2].t);
    await type(chart.rows[3].t.length >= 6 && !/\d$/.test(chart.rows[3].t) ? typo(chart.rows[3].t) : chart.rows[3].t);
    ok((await p.textContent('[data-hud="found"]')) === "4/5", "chart: four found (one with a typo)");
    await tap("[data-bank]"); await tap("[data-bank]");
    await p.waitForSelector("[data-score]"); await shot("chart-film-end");
    await tap("[data-score]");
    const s = await score();
    ok(s === 17 + 14 + 18 + 18 + 7, `chart: film score ${s}, expected 74`);
    await shot("chart-film-result"); await close();
  }
  // ---- Critics' Top 5: a clean sweep ----
  {
    const { puzzle } = await open("critics-chart");
    const chart = CHARTS.game[puzzle.i];
    await p.waitForSelector(".ch-row");
    await tap('.ch-row[data-k="2"] .ch-top'); await shot("chart-game-hints");
    await tap('.ch-row[data-k="2"] .ch-top');
    for (const row of chart.rows) { await p.fill(".ch .answer input", row.t); await p.press(".ch .answer input", "Enter"); await p.waitForTimeout(250); }
    await p.waitForSelector("[data-score]"); await shot("chart-game-end");
    await tap("[data-score]");
    const s = await score(); ok(s === 100, `chart: games sweep scored ${s}`); await close();
  }
  // ---- Sorted: one near miss, then all four ----
  {
    const { puzzle } = await open("sorted");
    const [a, b] = puzzle.groups;
    const pickTiles = async words => { for (const w of words) await tap(`.grp-tile[data-w="${w}"]`); await tap("[data-go]"); await p.waitForTimeout(350); };
    await pickTiles([...a.words.slice(0, 3), b.words[0]]);
    ok((await p.textContent("#pop")).includes("One away"), "sorted: one away shown");
    await tap("[data-clear]");
    await shot("sorted-mid");
    for (const g of puzzle.groups) await pickTiles(g.words);
    const s = await score(); ok(s === 88, `sorted: score ${s}, expected 88`); await close();
  }
  // ---- Sum Thing: solve in one ----
  {
    const { puzzle } = await open("sum-thing");
    await p.waitForSelector(".eq-board");
    for (const ch of puzzle.answer) await tap(`.eq-key[data-k="${ch}"]`);
    await shot("sum-typed");
    await tap('.eq-key[data-k="⏎"]');
    const s = await score(); ok(s === 100, `sum: score ${s}`); await close();
  }
  // ---- Theme Hunt: trace every word (first one by dragging on desktop) ----
  {
    const { puzzle } = await open("theme-hunt");
    await p.waitForSelector(".hunt-cell");
    const centre = async k => { const b = await (await p.$(`.hunt-cell[data-k="${k}"]`)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    for (const [i, w] of puzzle.words.entries()) {
      if (i === 0 && !phone) {
        const pts = []; for (const k of w.cells) pts.push(await centre(k));
        await p.mouse.move(...pts[0]); await p.mouse.down();
        for (const pt of pts.slice(1)) await p.mouse.move(...pt, { steps: 6 });
        await p.mouse.up();
      } else {
        for (const k of w.cells) await tap(`.hunt-cell[data-k="${k}"]`);
        await tap(`.hunt-cell[data-k="${w.cells.at(-1)}"]`);
      }
      await p.waitForTimeout(200);
      if (i === 1) await shot("hunt-mid");
    }
    const s = await score(); ok(s === 100, `hunt: score ${s}`); await close();
  }
  // ---- Pattern Pulse: typed answers on the keypad ----
  {
    const { puzzle } = await open("pattern-pulse");
    ok(puzzle.typed, "pulse: typed from 10 Dec");
    for (const [i, round] of puzzle.rounds.entries()) {
      await p.waitForSelector(".pad-key");
      for (const ch of round.answer) await tap(`.pad-key[data-key="${ch}"]`);
      if (i === 0) await shot("pulse-typed");
      await tap('.pad-key[data-key="ok"]'); await p.waitForTimeout(2300);
    }
    const s = await score(); ok(s >= 60, `pulse: score ${s}`); await close();
  }
  // ---- Album Run: sort with the arrow buttons ----
  {
    const { puzzle } = await open("album-run");
    await p.waitForSelector(".sort-item");
    await shot("album-run");
    const want = [...puzzle.items].sort((x, y) => x.value - y.value).map(x => x.label);
    for (let pass = 0; pass < 6; pass++) {
      const now = await p.$$eval(".sort-item .sort-text strong", els => els.map(e => e.textContent));
      const k = now.findIndex((l, i) => i && want.indexOf(l) < want.indexOf(now[i - 1]));
      if (k < 0) break;
      await tap(`[data-up="${k}"]`); pass--; await p.waitForTimeout(60);
      if (pass < -40) break;
    }
    await tap("[data-lock]");
    const s = await score(); ok(s >= 90, `album run: score ${s}`); await close();
  }
  ok(!errors.length, `console errors (${kind}): ${errors.slice(0, 5).join(" | ")}`);
  await ctx.close();
}
for (const k of which === "both" ? ["phone", "desk"] : [which]) await run(k);
await browser.close();
console.log(fails.length ? `FAIL\n- ${fails.join("\n- ")}` : "more_games: all passed");
process.exit(fails.length ? 1 : 0);
