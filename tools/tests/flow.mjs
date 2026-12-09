const APP = new globalThis.URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new globalThis.URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
import { chromium } from "playwright-core";
const out = SHOTS;
const URL = "http://127.0.0.1:8765/";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const errors = [];
const log = (...a) => console.log(...a);
async function newPage(opts) {
  const ctx = await browser.newContext({ ...opts, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.route(/googlesyndication|doubleclick/, r => r.abort());
  const p = await ctx.newPage();
  p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
  return p;
}
const A = await newPage({ viewport: { width: 1280, height: 860 }, colorScheme: "light" });
await A.goto(URL + "#today", { waitUntil: "networkidle" });
await A.waitForTimeout(400);
if (await A.$("[data-dismiss-intro]")) { await A.click("[data-dismiss-intro]"); await A.waitForTimeout(200); }
// 1. play the first daily game and give up partway
const first = await A.$eval("main [data-open]", b => b.dataset.open);
log("first game:", first);
await A.click(`main [data-open="${first}"]`); await A.waitForTimeout(300);
await A.screenshot({ path: out + "f1-intro.png" });
await A.click("[data-start]"); await A.waitForTimeout(1500);
await A.screenshot({ path: out + "f2-playing.png" });
await A.click("#game-giveup"); await A.waitForTimeout(200);
await A.click("#sheet [data-yes]"); await A.waitForTimeout(900);
log("result shown:", !!(await A.$("#game .result")), "verdict:", await A.$eval("#game .verdict", e => e.textContent));
await A.screenshot({ path: out + "f3-result.png" });
// 2. next game, then leave mid-game (locks at 0)
await A.click("#game .result [data-open]"); await A.waitForTimeout(300);
await A.click("[data-start]"); await A.waitForTimeout(800);
await A.click("#game-close"); await A.waitForTimeout(200);
await A.click("#sheet [data-yes]"); await A.waitForTimeout(400);
log("dialog closed:", !(await A.$eval("#game", d => d.open)));
const played = await A.evaluate(() => { const s = JSON.parse(localStorage.getItem("daily-stack-v2")); const k = Object.keys(s.days)[0]; return Object.keys(s.days[k].games).length; });
log("games recorded:", played);
await A.screenshot({ path: out + "f4-home-after2.png" });
// 3. inject the rest of today's results, then open summary
await A.evaluate(async () => {
  const { lineupFor } = await import("/js/games.js");
  const { dateKey, dayNumber } = await import("/js/util.js");
  const k = dateKey();
  const s = JSON.parse(localStorage.getItem("daily-stack-v2"));
  const l = lineupFor(k, dayNumber(k));
  s.days[k] ||= { games: {} };
  l.games.forEach((g, i) => { s.days[k].games[g] ||= { s: [92, 71, 55, 100, 38, 80, 64, 47][i], ms: 40000 + i * 5000, lines: [] }; });
  localStorage.setItem("daily-stack-v2", JSON.stringify(s));
});
await A.reload({ waitUntil: "networkidle" }); await A.waitForTimeout(500);
await A.screenshot({ path: out + "f5-home-done.png", fullPage: false });
const sumBtn = await A.$("main [data-summary]");
log("summary button on home:", !!sumBtn);
if (sumBtn) { await sumBtn.click(); await A.waitForTimeout(1200); await A.screenshot({ path: out + "f6-summary.png" }); }
// 4. challenge friends -> profile -> invite link
await A.click("#game [data-challenge]"); await A.waitForTimeout(300);
await A.fill("#sheet input[name=name]", "Kay");
await A.click("#sheet .avatars label:nth-child(4)");
await A.screenshot({ path: out + "f7-profile.png" });
await A.click("#sheet button[type=submit]"); await A.waitForTimeout(600);
await A.screenshot({ path: out + "f7b-share-sheet.png" });
log("share sheet has WhatsApp:", Boolean(await A.$("#sheet a.share-btn.wa[href^='https://wa.me/?text=']")));
await A.click("#sheet [data-copy-share]"); await A.waitForTimeout(500);
const clip = await A.evaluate(() => navigator.clipboard.readText());
log("clipboard:", clip.replace(/#join=.*/, "#join=…"));
const code = clip.match(/#join=([A-Za-z0-9_-]+)/)?.[1];
log("invite code length:", code?.length);
await A.screenshot({ path: out + "f8-toast.png" });
// 5. friend opens the invite on a phone
const B = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "dark" });
await B.goto(URL + "#join=" + code, { waitUntil: "networkidle" }); await B.waitForTimeout(500);
await B.screenshot({ path: out + "f9-join.png" });
await B.click("[data-accept]"); await B.waitForTimeout(300);
await B.fill("#sheet input[name=name]", "Sam");
await B.click("#sheet button[type=submit]"); await B.waitForTimeout(800);
log("B route:", await B.evaluate(() => location.hash.slice(0, 20)));
await B.screenshot({ path: out + "f10-league.png" });
// friend plays a few games (injected), then shares update back
await B.evaluate(async () => {
  const { lineupFor } = await import("/js/games.js");
  const { dateKey, dayNumber } = await import("/js/util.js");
  const k = dateKey();
  const s = JSON.parse(localStorage.getItem("daily-stack-v2"));
  const l = lineupFor(k, dayNumber(k));
  s.days[k] = { games: {} };
  l.games.forEach((g, i) => { s.days[k].games[g] = { s: [100, 90, 80, 70, 95, 85, 75, 99][i], ms: 30000, lines: [] }; });
  localStorage.setItem("daily-stack-v2", JSON.stringify(s));
});
await B.reload({ waitUntil: "networkidle" }); await B.waitForTimeout(400);
const lgId = await B.evaluate(() => location.hash.replace("#league-", ""));
// a game finish triggers syncLeagues; simulate by opening the profile and saving (also syncs)
await B.goto(URL + "#leagues"); await B.waitForTimeout(300);
await B.goto(URL + "#league-" + lgId); await B.waitForTimeout(300);
await B.click("[data-profile]").catch(() => log("no [data-profile] on league page"));
await B.waitForTimeout(300);
if (await B.$("#sheet[open]")) { await B.click("#sheet button[type=submit]"); await B.waitForTimeout(400); }
await B.click(`[data-copy-league="${lgId}"]`); await B.waitForTimeout(400);
const clipB = await B.evaluate(() => navigator.clipboard.readText().catch(() => ""));
let codeB = clipB.match(/#join=([A-Za-z0-9_-]+)/)?.[1];
if (!codeB) codeB = await B.$eval("#sheet .copy-box", t => t.value.match(/#join=([A-Za-z0-9_-]+)/)?.[1]).catch(() => null);
log("B invite code:", !!codeB);
await B.screenshot({ path: out + "f11-league-b.png" });
// 6. A opens B's link -> merged table
await A.goto(URL + "#join=" + codeB, { waitUntil: "networkidle" }); await A.waitForTimeout(800);
log("A route:", await A.evaluate(() => location.hash.slice(0, 20)));
const rows = await A.$$eval("main .table li, main table tr, main .mini-table li, main ol li", els => els.map(e => e.textContent.replace(/\s+/g, " ").trim()).slice(0, 8));
log("A table rows:", rows);
await A.screenshot({ path: out + "f12-merged.png", fullPage: true });
log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
