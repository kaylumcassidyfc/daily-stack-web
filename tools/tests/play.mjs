const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
import { chromium } from "playwright-core";
const out = SHOTS;
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "light" });
const p = await ctx.newPage();
p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8765/#today", { waitUntil: "networkidle" });
await p.waitForTimeout(500);
await p.screenshot({ path: out + "m-home.png" });
const games = process.argv.slice(2);
for (const id of games) {
  await p.goto("http://127.0.0.1:8765/#unlimited"); await p.waitForTimeout(250);
  await p.click(`[data-practice="${id}"]`); await p.waitForTimeout(250);
  await p.click("[data-start]"); await p.waitForTimeout(1800);
  // a little interaction per engine
  const tryClick = async sel => { const el = await p.$(sel); if (el) { await el.click().catch(() => {}); await p.waitForTimeout(350); } };
  await tryClick(".duel-card");
  await tryClick(".choice");
  await tryClick(".num"); await tryClick(".op"); await p.$$eval(".num", b => b[1]?.click());
  await tryClick(".tile");
  await tryClick(".key[data-k='E']");
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + `g-${id}.png` });
  await p.click("#game-close"); await p.waitForTimeout(200);
}
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
