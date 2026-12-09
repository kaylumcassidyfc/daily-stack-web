const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// Plays today's Footy Grid end to end on phone and desktop (and dark phone).
// usage: node footy_test.mjs [phone|desk|both] [dark]
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const WEB = APP + "";
const { TEAMS, GRIDS } = await import(WEB + "js/footy-index.js");
const { gridFor } = await import(WEB + "js/footy.js");
const data = JSON.parse(readFileSync(WEB + "data/footy.json", "utf8"));
const out = SHOTS;
const which = process.argv[2] || "both", dark = process.argv[3] === "dark";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const key = new Date(); const day = `${key.getFullYear()}-${String(key.getMonth() + 1).padStart(2, "0")}-${String(key.getDate()).padStart(2, "0")}`;
const g = gridFor(day), rows = GRIDS[g].slice(0, 3), cols = GRIDS[g].slice(3);
console.log("today", day, "grid", g, "rows", rows.map(k => TEAMS[k].name).join(", "), "cols", cols.map(k => TEAMS[k].name).join(", "));
const fits = (i) => data.p.filter(p => p[3].includes(rows[Math.floor(i / 3)]) && p[3].includes(cols[i % 3])).sort((a, b) => b[2] - a[2]);
const misfit = i => data.p.find(p => p[2] > 40 && !(p[3].includes(rows[Math.floor(i / 3)]) && p[3].includes(cols[i % 3])));

async function run(kind) {
  const phone = kind === "phone";
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: dark ? "dark" : "light" }
    : { viewport: { width: 1280, height: 860 }, colorScheme: dark ? "dark" : "light" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
  const tag = `${kind}${dark ? "-dark" : ""}`;
  await p.goto("http://127.0.0.1:8765/#today", { waitUntil: "networkidle" });
  if (dark) await p.evaluate(() => { localStorage.setItem("daily-stack-v2", JSON.stringify({ ...JSON.parse(localStorage.getItem("daily-stack-v2") || "{}"), prefs: { theme: "dark", sound: false } })); });
  await p.reload({ waitUntil: "networkidle" });
  ok(await p.$(".fg-card"), `${tag}: no footy card on home`);
  const card = await p.$(".fg-card"); if (card) await card.screenshot({ path: out + `fg-${tag}-card.png` });
  const tap = async sel => { const el = typeof sel === "string" ? await p.waitForSelector(sel) : sel; if (phone) await el.tap(); else await el.click(); };
  await tap('.nav a[href="#footy"]');
  await p.waitForSelector(".fg-board:not(.loading)", { timeout: 15000 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + `fg-${tag}-start.png`, fullPage: true });
  const heads = await p.$$eval(".fg-head", els => els.map(e => e.title));
  ok(heads.join("|") === [...cols, ...rows].map(k => TEAMS[k].name).join("|"), `${tag}: headers ${heads.join(",")}`);

  const pickPlayer = async (i, name) => {
    if (!(await p.$("dialog.fg-pick[open]"))) { await tap(`.fg-cell[data-cell="${i}"]`); await p.waitForSelector("dialog.fg-pick[open] input"); }
    await p.fill("dialog.fg-pick input", "");
    await p.type("dialog.fg-pick input", name, { delay: 4 });
    await p.waitForTimeout(150);
    const btns = await p.$$("dialog.fg-pick .fg-results button");
    let hit = null;
    for (const b of btns) if ((await b.$eval("b", e => e.textContent)) === name) { hit = b; break; }
    ok(hit, `${tag}: ${name} not in search results`);
    if (hit) await tap(hit);
    await p.waitForTimeout(350);
  };
  // a wrong guess costs one
  const bad = misfit(0);
  await pickPlayer(0, bad[0]);
  ok((await p.$eval("[data-fg-left]", e => e.textContent)) === "11", `${tag}: wrong guess not counted`);
  ok(await p.$("dialog.fg-pick[open]"), `${tag}: picker closed after a wrong guess`);
  await p.screenshot({ path: out + `fg-${tag}-wrong.png` });
  // the best-known answer is Common, a rarer one scores a higher tier
  const used = new Set([]);
  for (let i = 0; i < 8; i++) {
    const list = fits(i).filter(x => !used.has(x[0]));
    const choice = i % 2 ? list[Math.floor(list.length * 0.7)] || list[0] : list[0];
    used.add(choice[0]);
    await pickPlayer(i, choice[0]);
    const cls = await p.$eval(`.fg-cell[data-cell="${i}"]`, e => e.className);
    ok(cls.includes("hit"), `${tag}: cell ${i} not filled with ${choice[0]} (${cls})`);
    if (i === 3) await p.screenshot({ path: out + `fg-${tag}-mid.png` });
  }
  // using a player twice is blocked
  await tap(`.fg-cell[data-cell="8"]`); await p.waitForSelector("dialog.fg-pick[open] input");
  const firstUsed = [...used][0];
  await p.type("dialog.fg-pick input", firstUsed, { delay: 4 }); await p.waitForTimeout(150);
  const dis = await p.$$eval("dialog.fg-pick .fg-results button", bs => bs.filter(b => b.disabled).length);
  ok(dis >= 1, `${tag}: used player not disabled`);
  await p.screenshot({ path: out + `fg-${tag}-picker.png` });
  await tap("dialog.fg-pick [data-close]"); await p.waitForTimeout(200);
  // give up with the last square empty (two taps)
  await tap("[data-fg-giveup]"); await p.waitForTimeout(150);
  ok(!(await p.$(".fg-result")), `${tag}: gave up after one tap`);
  await tap("[data-fg-giveup]"); await p.waitForTimeout(1300);
  ok(await p.$(".fg-result"), `${tag}: no result after giving up`);
  const res = await p.$eval(".fg-side", e => e.innerText).catch(() => "");
  console.log(`${tag}: ${res.replace(/\s+/g, " ").slice(0, 200)}`);
  await p.screenshot({ path: out + `fg-${tag}-result.png`, fullPage: true });
  // tap a missed square to see the answers
  await tap(`.fg-cell[data-cell="8"]`); await p.waitForSelector("dialog.fg-pick[open] .fg-answers");
  await p.screenshot({ path: out + `fg-${tag}-answers.png` });
  await tap("dialog.fg-pick [data-close]");
  // it's saved
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(800);
  ok(await p.$(".fg-result"), `${tag}: result not restored after reload`);
  const filledAfter = await p.$$eval(".fg-cell.hit", els => els.length);
  ok(filledAfter === 8, `${tag}: ${filledAfter} cells after reload`);
  // home shows it in "your day" and on the card
  await p.goto("http://127.0.0.1:8765/#today"); await p.waitForTimeout(600);
  const todayTxt = await p.$eval(".today-card", e => e.innerText).catch(() => "");
  ok(/Footy Grid/.test(todayTxt), `${tag}: your-day card missing footy row`);
  const c2 = await p.$(".fg-card"); if (c2) await c2.screenshot({ path: out + `fg-${tag}-card-done.png` });
  // random grid
  await p.goto("http://127.0.0.1:8765/#kickabout"); await p.waitForSelector(".fg-board:not(.loading)", { timeout: 15000 });
  ok((await p.$eval(".fg-hero h1", e => e.textContent)).includes("Random"), `${tag}: kickabout title`);
  // nav fits
  const nav = await p.$$eval(".nav a", as => as.map(a => { const r = a.getBoundingClientRect(); return [a.textContent.trim(), Math.round(r.width), a.scrollWidth > a.clientWidth + 1]; }));
  if (phone) console.log(`${tag} nav`, JSON.stringify(nav));
  ok(!nav.some(n => n[2]), `${tag}: nav label overflows`);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!overflow, `${tag}: page scrolls sideways`);
  ok(!errors.length, `${tag}: errors ${errors.join(" | ")}`);
  await ctx.close();
}
for (const k of which === "both" ? ["phone", "desk"] : [which]) await run(k);
await browser.close();
console.log(fails.length ? "FAILS:\n" + fails.join("\n") : "ALL OK");
