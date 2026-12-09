const APP = new globalThis.URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new globalThis.URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// Live site: new cache, Footy Grid loads players and accepts an answer, new games in Unlimited, no errors.
import { chromium } from "playwright-core";
const URL = "https://kaylumcassidyfc.github.io/daily-stack-web/";
const out = SHOTS;
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errors = [];
p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
await p.goto(URL + "?v=" + Date.now() + "#today", { waitUntil: "networkidle" });
const sw = await p.evaluate(async () => { const r = await fetch("service-worker.js", { cache: "no-store" }); return (await r.text()).match(/daily-stack-v\d+/)[0]; });
console.log("live cache", sw, "| footy card", !!(await p.$(".fg-card")), "| nav", (await p.$$eval(".nav a", a => a.map(x => x.textContent.trim()))).join(","));
await p.goto(URL + "#footy", { waitUntil: "networkidle" });
await p.waitForSelector(".fg-board:not(.loading)", { timeout: 20000 });
const heads = await p.$$eval(".fg-head", e => e.map(x => x.title));
console.log("grid", heads.join(" | "));
await p.tap('.fg-cell[data-cell="0"]'); await p.waitForSelector("dialog.fg-pick[open] input");
await p.type("dialog.fg-pick input", "keane", { delay: 10 }); await p.waitForTimeout(300);
console.log("search 'keane':", (await p.$$eval(".fg-results b", b => b.map(x => x.textContent))).slice(0, 5).join(", "));
await p.screenshot({ path: out + "live-footy-search.png" });
await p.goto(URL + "#unlimited", { waitUntil: "networkidle" });
console.log("unlimited has crowns", !!(await p.$('[data-practice="crowns"]')), "trail", !!(await p.$('[data-practice="number-trail"]')));
const man = await p.evaluate(async () => { const r = await fetch("manifest.webmanifest", { cache: "no-store" }); const m = await r.json(); return [m.icons.map(i => i.sizes).join(" "), m.shortcuts.map(s => s.name).join(", ")]; });
console.log("manifest icons", man[0], "| shortcuts", man[1]);
console.log(errors.length ? "errors " + errors.join(" | ") : "errors: none");
await browser.close();
