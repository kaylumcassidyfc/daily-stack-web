const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// The service worker installs (every CORE file fetches) and the app opens offline.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", e => errors.push(e.message));
await p.goto("http://127.0.0.1:8765/#today", { waitUntil: "networkidle" });
await p.evaluate(() => navigator.serviceWorker.ready);
await p.waitForTimeout(1500);
const info = await p.evaluate(async () => { const keys = await caches.keys(); const c = await caches.open(keys.find(k => k.startsWith("daily-stack"))); return { keys, n: (await c.keys()).length }; });
console.log("caches", JSON.stringify(info));
await p.goto("http://127.0.0.1:8765/#footy", { waitUntil: "networkidle" }); await p.waitForTimeout(800);
await ctx.setOffline(true);
await p.reload(); await p.waitForTimeout(1500);
const offline = await p.evaluate(() => ({ board: !!document.querySelector(".fg-board"), loaded: !!document.querySelector(".fg-board:not(.loading)"), tower: location.hash }));
console.log("offline", JSON.stringify(offline));
await p.goto("http://127.0.0.1:8765/#today"); await p.waitForTimeout(1000);
console.log("offline home blocks", await p.$$eval(".tower .block", b => b.length));
console.log(errors.length ? "errors " + errors.join(" | ") : "errors: none");
await browser.close();
