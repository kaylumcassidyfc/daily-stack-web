const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
// Trophies on the Stats page: a new player, a returning player (no flood of toasts for
// old achievements), and a fresh unlock (one toast). usage: node trophies.mjs [dark]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
mkdirSync(SHOTS + "more/", { recursive: true });
const G = await import(APP + "js/games.js");
const U = await import(APP + "js/util.js");
const SITE = "http://127.0.0.1:8765/";
const dark = process.argv[2] === "dark";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const DAY = "2026-12-12";
const KEY = "daily-stack-v2";

async function page() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: dark ? "dark" : "light" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await p.clock.setFixedTime(new Date(`${DAY}T12:00:00`));
  return { p, ctx, errors };
}
const getState = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const setState = (p, s) => p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, s]);
const toastText = async p => { await p.waitForTimeout(1800); return p.evaluate(() => { const t = document.querySelector("#toast"); return t?.classList.contains("show") ? t.textContent : ""; }); };

// 1. a new player: 18 locked trophies, no toast
{
  const { p, ctx, errors } = await page();
  await p.goto(SITE + "#stats", { waitUntil: "networkidle" });
  ok((await p.$$(".trophy")).length === 18, "new: 18 trophies listed");
  ok((await p.$$(".trophy.got")).length === 0, "new: none unlocked");
  ok(!(await toastText(p)), "new: no toast");
  ok(Array.isArray((await getState(p)).trophies), "new: trophy list saved");

  // 2. a fresh unlock: today's star game scored 100 -> First block, Flawless, Star turn
  const { games, star } = G.lineupFor(DAY, U.dayNumber(DAY));
  const s = await getState(p);
  s.days[DAY] = { games: { [star]: { s: 100, ms: 9000, lines: [] } } };
  await setState(p, s);
  await p.reload({ waitUntil: "networkidle" });
  const t = await toastText(p);
  ok(/Trophy unlocked: First block \(\+2 more\)/.test(t), `unlock: toast was "${t}"`);
  ok((await p.$$(".trophy.got")).length === 3, "unlock: three unlocked on the page");
  await p.reload({ waitUntil: "networkidle" });
  ok(!(await toastText(p)), "unlock: no second toast after reload");
  await p.screenshot({ path: `${SHOTS}more/trophies${dark ? "-dark" : ""}.png`, fullPage: true });
  ok(!errors.length, "errors: " + errors.join(" | "));
  await ctx.close();
}
// 3. a returning player from before trophies: lots already earned, announced silently
{
  const { p, ctx, errors } = await page();
  await p.goto(SITE + "#today", { waitUntil: "networkidle" });
  const s = await getState(p);
  delete s.trophies;
  for (let i = 0; i < 8; i++) {
    const d = U.addDays(DAY, -i - 1), { games } = G.lineupFor(d, U.dayNumber(d));
    s.days[d] = { games: Object.fromEntries(games.map(g => [g, { s: 95, ms: 20000, lines: [] }])) };
  }
  await setState(p, s);
  await p.goto(SITE + "#stats", { waitUntil: "networkidle" }); // only the hash changes, so reload to read the saved data
  await p.reload({ waitUntil: "networkidle" });
  ok(!(await toastText(p)), "returning: no toast for old trophies");
  const got = await p.$$eval(".trophy.got strong", els => els.map(e => e.textContent));
  ok(got.includes("Week in") && got.includes("Full stack") && got.includes("Big day") && got.includes("Sky high"), "returning: earned " + got.join(", "));
  ok((await getState(p)).trophies.length === got.length, "returning: all marked as announced");
  ok(!errors.length, "errors: " + errors.join(" | "));
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `FAIL\n- ${fails.join("\n- ")}` : "trophies: all passed");
process.exit(fails.length ? 1 : 0);
