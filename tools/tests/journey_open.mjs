const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// Plays today's Daily Journey with typed answers on desktop and phone; screenshots each stage.
import { chromium } from "playwright-core";
import { mkdirSync } from "fs";
const OUT = SHOTS + "open/"; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const errors = [];
const which = process.argv[2] || "both", hash = process.argv[3] || "#journey", dark = process.argv[4] === "dark";
for (const vp of [{ name: "desk", width: 1280, height: 860 }, { name: "phone", width: 375, height: 760, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]) {
  if (which !== "both" && which !== vp.name) continue;
  const { name, width, height, ...rest } = vp;
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light", ...rest });
  await ctx.route(/googlesyndication|doubleclick/, r => r.abort());
  const p = await ctx.newPage();
  p.on("console", m => { if (m.type() === "error") errors.push(`${name} ${m.text()}`); });
  p.on("pageerror", e => errors.push(`${name} PAGEERROR ${e.message}`));
  let mapJson = null;
  p.on("response", async r => { if (/data\/journey\/[A-Z]{2}\.json/.test(r.url())) mapJson = await r.json().catch(() => null); });
  await p.goto("http://127.0.0.1:8765/" + hash, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  if (dark) await p.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await p.screenshot({ path: OUT + `${name}-intro.png` });
  const iso = await p.evaluate(() => document.querySelector("[data-jr-card]")?.dataset.jrCard || null);
  await p.click("[data-jr-go]"); await p.waitForTimeout(600);
  for (let i = 0; i < 5; i++) {
    const type = await p.evaluate(() => [...document.querySelector(".jr-q").classList].find(c => c.startsWith("jr-q-")).slice(5));
    const q = await p.textContent(".jr-q .ask");
    await p.screenshot({ path: OUT + `${name}-q${i + 1}.png` });
    if (type === "pin") {
      const box = await p.locator(".jr-svg").boundingBox();
      await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5); await p.waitForTimeout(300);
      await p.screenshot({ path: OUT + `${name}-q${i + 1}-pin.png` });
      await p.click("[data-jr-lock]");
    } else {
      // wrong answer first
      await p.fill(".jr-answer input", "Zzyzx Qwerty"); await p.press(".jr-answer input", "Enter"); await p.waitForTimeout(250);
      const said = await p.textContent(".jr-said");
      const ans = mapJson?.ask?.[type];
      const pick = ans ? (i === 0 ? ans.t.findLast(l => l.length)[0] : i === 1 ? ans.t.find(l => l.length)[0] : (ans.t[2][0] || ans.t.find(l => l.length)[0])).split("|")[0] : "";
      let text = pick;
      if (i === 1 && pick.length >= 6) text = pick.slice(0, 2) + pick.slice(3); // a typo: drop the third letter
      await p.fill(".jr-answer input", text); await p.press(".jr-answer input", "Enter"); await p.waitForTimeout(300);
      if (await p.$(".jr-dym")) { await p.screenshot({ path: OUT + `${name}-q${i + 1}-dym.png` }); await p.click(".jr-dym"); }
      console.log(name, i + 1, type, "|", q, "| wrong ->", said.trim(), "| typed:", text);
    }
    await p.waitForTimeout(1600);
    const rv = await p.textContent(".jr-reveal");
    console.log("   reveal:", rv.replace(/\s+/g, " ").trim().slice(0, 160));
    await p.screenshot({ path: OUT + `${name}-q${i + 1}-done.png` });
    await p.click("[data-jr-next]"); await p.waitForTimeout(500);
  }
  await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + `${name}-result.png`, fullPage: name === "desk" });
  console.log(name, "marks", await p.textContent(".emoji-row"), await p.textContent(".jr-of"));
  if (hash === "#journey") {
    await p.click("[data-jr-share]"); await p.waitForTimeout(400);
    console.log(name, "share:", (await p.textContent("#sheet .share-card")).replace(/\s+/g, " ").slice(0, 200));
    await p.screenshot({ path: OUT + `${name}-share.png` });
    await p.click("[data-done]");
    await p.goto("http://127.0.0.1:8765/#today", { waitUntil: "networkidle" }); await p.waitForTimeout(700);
    await p.screenshot({ path: OUT + `${name}-home-after.png`, fullPage: name === "desk" });
  }
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) errors.push(`${name} horizontal overflow`);
  await ctx.close();
}
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
