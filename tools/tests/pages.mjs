const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
import { chromium } from "playwright-core";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const errors = [];
for (const vp of [{ width: 1280, height: 860 }, { width: 360, height: 740, isMobile: true, hasTouch: true }]) {
  const { width, height, ...rest } = vp;
  const ctx = await browser.newContext({ viewport: { width, height }, ...rest });
  await ctx.route(/googlesyndication|doubleclick/, r => r.abort());
  const p = await ctx.newPage();
  p.on("console", m => { if (m.type() === "error") errors.push(`${width} ${m.text()}`); });
  p.on("pageerror", e => errors.push(`${width} PAGEERROR ${e.message}`));
  for (const h of ["#today", "#journey", "#trip", "#unlimited", "#leagues", "#stats", "#settings", "#archive", "#day-2026-12-01", "#join=garbage", "#nonsense"]) {
    await p.goto("http://127.0.0.1:8765/" + h, { waitUntil: "networkidle" }); await p.waitForTimeout(250);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (overflow) errors.push(`${width} horizontal overflow on ${h}`);
  }
  await p.goto("http://127.0.0.1:8765/privacy.html", { waitUntil: "networkidle" });
  await ctx.close();
}
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
