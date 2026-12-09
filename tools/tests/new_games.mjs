const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// Plays the four new games end to end in Unlimited mode on phone and desktop.
// usage: node new_games.mjs [phone|desk|both] [dark]
import { chromium } from "playwright-core";
const WEB = APP + "js/";
const D = await import(WEB + "data.js");
const { ALBUMS } = await import(WEB + "art.js");
const { BORDERS } = await import(WEB + "world.js");
const out = SHOTS;
const which = process.argv[2] || "both", dark = process.argv[3] === "dark";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

const byName = Object.fromEntries(D.COUNTRIES.map(c => [c.name, c.iso]));
const isoName = Object.fromEntries(D.COUNTRIES.map(c => [c.iso, c.name]));
function route(from, to) {
  const prev = { [from]: null }, q = [from];
  while (q.length) { const a = q.shift(); if (a === to) break; for (const b of BORDERS[a] || []) if (!(b in prev)) { prev[b] = a; q.push(b); } }
  const r = []; for (let x = to; x; x = prev[x]) r.unshift(x); return r;
}
const plain = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const cons = s => plain(s).toUpperCase().replace(/[^A-Z]/g, "").replace(/[AEIOU]/g, "");
const POOLS = {
  "Film": D.FILMS.map(f => f.title), "Country": D.COUNTRIES.map(c => c.name), "Capital city": D.COUNTRIES.filter(c => c.capital).map(c => c.capital),
  "Book": D.BOOKS.map(b => b.title), "Album": ALBUMS.map(a => a.title), "Video game": D.VIDEO_GAMES.map(g => g.title),
  "Song": D.SONGS.map(s => s.answer), "Element": D.ELEMENTS.map(e => e.name)
};
function solve(g) {
  const fits = (k, v) => {
    const r = Math.floor(k / 6), c = k % 6, br = Math.floor(r / 2) * 2, bc = Math.floor(c / 3) * 3;
    for (let i = 0; i < 6; i++) if (g[r * 6 + i] === v || g[i * 6 + c] === v) return false;
    for (let i = br; i < br + 2; i++) for (let j = bc; j < bc + 3; j++) if (g[i * 6 + j] === v) return false;
    return true;
  };
  const go = () => { const k = g.indexOf(0); if (k < 0) return true; for (let v = 1; v <= 6; v++) if (fits(k, v)) { g[k] = v; if (go()) return true; g[k] = 0; } return false; };
  go(); return g;
}

async function run(kind) {
  const phone = kind === "phone";
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: dark ? "dark" : "light" }
    : { viewport: { width: 1280, height: 860 }, colorScheme: dark ? "dark" : "light" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
  await p.goto("http://127.0.0.1:8765/#today", { waitUntil: "networkidle" });
  if (dark) await p.evaluate(() => document.documentElement.dataset.theme = "dark");
  const tap = async sel => { const el = typeof sel === "string" ? await p.waitForSelector(sel) : sel; if (phone) await el.tap(); else await el.click(); };
  const open = async id => {
    if (await p.$("dialog#game[open]")) { await tap("#game-close"); await p.waitForTimeout(300); }
    await p.goto("http://127.0.0.1:8765/#unlimited"); await p.waitForTimeout(300);
    if (dark) await p.evaluate(() => document.documentElement.dataset.theme = "dark");
    await tap(`[data-practice="${id}"]`); await p.waitForTimeout(250);
    await tap("[data-start]"); await p.waitForTimeout(700);
  };
  const result = async (id, label) => {
    await p.waitForSelector(".result", { timeout: 9000 }).catch(() => fails.push(`${kind} ${id}: no result screen`));
    await p.waitForTimeout(1200);
    const txt = await p.$eval(".result", el => el.innerText).catch(() => "");
    console.log(`${kind} ${id}: ${txt.replace(/\s+/g, " ").slice(0, 220)}`);
    await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-${label}.png` });
  };
  const typeAnswer = async text => {
    const input = await p.$(".answer input");
    await input.fill(""); await input.type(text, { delay: 5 }); await p.waitForTimeout(80);
    if (await p.$(".answer input")) await p.keyboard.press("Enter").catch(() => {});
    await p.waitForTimeout(350);
  };

  // ---- Border Hop
  await open("border-hop");
  const [fromN, toN] = await p.$$eval(".hop .ask b", b => b.map(x => x.textContent));
  const r = route(byName[fromN], byName[toN]);
  console.log(`${kind} border-hop: ${fromN} → ${toN}, route ${r.join(" ")}`);
  await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-hop-start.png` });
  await typeAnswer("Japan");
  ok((await p.$eval('[data-hud="wrong"]', e => e.textContent)) === "1", `${kind} hop: wrong turn not counted`);
  await typeAnswer(isoName[r[0]]);
  ok((await p.$$(".hop-stop")).length === 2, `${kind} hop: repeat of the start was added`);
  for (const iso of r.slice(1, -1)) await typeAnswer(isoName[iso]);
  await result("border-hop", "hop");

  // ---- Pin Drop
  await open("pin-drop");
  await p.waitForSelector(".pin-map svg");
  await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-pin-start.png` });
  for (let k = 0; k < 5; k++) {
    await p.waitForSelector(".pin-map svg");
    const box = await (await p.$(".pin-map svg")).boundingBox();
    const x = box.x + box.width * (0.3 + 0.1 * k), y = box.y + box.height * 0.45;
    if (phone) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    await p.waitForTimeout(150);
    ok(await p.$(".pin-mark.mine"), `${kind} pin: no pin after tap in round ${k + 1}`);
    await tap("[data-lock]");
    await p.waitForTimeout(400);
    if (k === 1) await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-pin-reveal.png` });
    const res = await p.$eval(".pin-result", e => e.textContent).catch(() => "");
    ok(/km/.test(res), `${kind} pin: no distance shown in round ${k + 1} (${res})`);
    await p.waitForTimeout(1800);
  }
  await result("pin-drop", "pin");

  // ---- Grid Lock
  await open("grid-lock");
  const given = await p.$$eval(".g6", b => b.map(x => Number(x.textContent) || 0));
  ok(given.filter(Boolean).length >= 10 && given.filter(Boolean).length <= 16, `${kind} grid: ${given.filter(Boolean).length} clues`);
  const sol = solve(given.slice());
  await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-grid-start.png` });
  const cells = await p.$$(".g6");
  const blanks = given.map((v, k) => v ? -1 : k).filter(k => k >= 0);
  // one wrong number first
  await tap(cells[blanks[0]]);
  const wrongN = [1, 2, 3, 4, 5, 6].find(n => n !== sol[blanks[0]]);
  await tap(`[data-n="${wrongN}"]`); await p.waitForTimeout(700);
  ok((await p.$eval('[data-hud="miss"]', e => e.textContent)) === "1/5", `${kind} grid: mistake not counted`);
  for (const k of blanks) {
    await tap(cells[k]);
    if (k === blanks[3]) await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-grid-mid.png` });
    if (phone) await tap(`[data-n="${sol[k]}"]`); else await p.keyboard.press(String(sol[k]));
    await p.waitForTimeout(40);
  }
  await result("grid-lock", "grid");

  // ---- No Vowels
  await open("no-vowels");
  for (let k = 0; k < 6; k++) {
    await p.waitForSelector(".vowel-card");
    const kindName = await p.$eval(".vowel-card .kind", e => e.textContent);
    const letters = (await p.$eval(".vowel-text", e => e.textContent)).replace(/\s/g, "");
    const answer = (POOLS[kindName] || []).map(t => t.replace(/\s*\(.*\)\s*$/, "")).find(t => cons(t) === letters);
    ok(answer, `${kind} vowels: couldn't find ${kindName} ${letters}`);
    if (k === 0) await p.screenshot({ path: out + `n-${kind}${dark ? "-dark" : ""}-vowels-play.png` });
    if (k === 2) { await typeAnswer("Wrong Answer"); await tap("[data-skip]"); await p.waitForTimeout(1500); continue; }
    if (k === 3) { await tap("[data-hint]"); await p.waitForTimeout(150); ok(await p.$eval(".hint-line", e => !e.hidden), `${kind} vowels: hint hidden`); }
    const input = await p.$(".answer input");
    await input.fill(answer.toLowerCase()); await p.waitForTimeout(400);
  }
  await result("no-vowels", "vowels");
  console.log(`${kind}: errors: ${errors.length ? errors.join("\n") : "none"}`);
  if (errors.length) fails.push(...errors);
  await ctx.close();
}
for (const k of which === "both" ? ["phone", "desk"] : [which]) await run(k);
console.log(fails.length ? "FAILS:\n" + fails.join("\n") : "ALL OK");
await browser.close();
