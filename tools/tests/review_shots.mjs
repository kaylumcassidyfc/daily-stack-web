const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// Screenshot every game a few seconds into play on a phone, for review.
import { chromium } from "playwright-core";
const WEB = APP + "js/";
const G = await import(WEB + "games.js");
const out = SHOTS + "rev/";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", e => errors.push(e.message));
await p.goto("http://127.0.0.1:8765/#unlimited", { waitUntil: "networkidle" });
for (const g of G.ALL_GAMES) {
  if (await p.$("dialog#game[open]")) { await p.tap("#game-close"); await p.waitForTimeout(250); }
  await p.goto("http://127.0.0.1:8765/#unlimited"); await p.waitForTimeout(250);
  await p.tap(`[data-practice="${g.id}"]`); await p.waitForTimeout(300);
  if (g.id === "globe-duel") await p.screenshot({ path: out + `0-intro.png` });
  await p.tap("[data-start]"); await p.waitForTimeout(2200);
  await p.screenshot({ path: out + `${g.cat}-${g.id}.png` });
}
console.log(errors.length ? errors.join("\n") : "no errors");
await browser.close();
