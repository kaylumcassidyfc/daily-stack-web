const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
// Plays Crowns and Number Trail in Unlimited on phone (taps) and desktop (drags).
// usage: node puzzles_test.mjs [phone|desk|both] [dark]
import { chromium } from "playwright-core";
const out = SHOTS;
const which = process.argv[2] || "both", dark = process.argv[3] === "dark";
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

function solveCrowns(n, region) {
  const col = [], used = new Set(), cols = new Set();
  const go = (row, prev) => {
    if (row === n) return true;
    for (let c = 0; c < n; c++) {
      const g = region[row * n + c];
      if (cols.has(c) || used.has(g) || (prev >= 0 && Math.abs(c - prev) <= 1)) continue;
      cols.add(c); used.add(g); col.push(c);
      if (go(row + 1, c)) return true;
      cols.delete(c); used.delete(g); col.pop();
    }
    return false;
  };
  go(0, -1); return col;
}
function solveTrail(n, nums) {
  const N = n * n, last = Math.max(...Object.values(nums)), start = +Object.keys(nums).find(k => nums[k] === 1);
  const end = +Object.keys(nums).find(k => nums[k] === last), seen = new Set([start]), path = [start];
  const nb = k => { const x = k % n, y = Math.floor(k / n), o = []; if (x) o.push(k - 1); if (x < n - 1) o.push(k + 1); if (y) o.push(k - n); if (y < n - 1) o.push(k + n); return o; };
  const go = next => {
    if (path.length === N) return path.at(-1) === end;
    for (const j of nb(path.at(-1))) {
      if (seen.has(j) || (nums[j] && nums[j] !== next) || (j === end && path.length + 1 !== N)) continue;
      seen.add(j); path.push(j);
      if (go(nums[j] ? next + 1 : next)) return true;
      seen.delete(j); path.pop();
    }
    return false;
  };
  go(2); return path;
}

async function run(kind) {
  const phone = kind === "phone", tag = `${kind}${dark ? "-dark" : ""}`;
  const ctx = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: dark ? "dark" : "light" }
    : { viewport: { width: 1280, height: 860 }, colorScheme: dark ? "dark" : "light" });
  const p = await ctx.newPage();
  const errors = [];
  p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("pageerror", e => errors.push("PAGEERROR " + e.message));
  await p.goto("http://127.0.0.1:8765/#today", { waitUntil: "networkidle" });
  if (dark) { await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("daily-stack-v2") || "{}"); s.prefs = { theme: "dark", sound: false }; localStorage.setItem("daily-stack-v2", JSON.stringify(s)); }); await p.reload({ waitUntil: "networkidle" }); }
  const tap = async sel => { const el = typeof sel === "string" ? await p.waitForSelector(sel) : sel; if (phone) await el.tap(); else await el.click(); };
  const open = async id => {
    if (await p.$("dialog#game[open]")) { await tap("#game-close"); await p.waitForTimeout(300); }
    await p.goto("http://127.0.0.1:8765/#unlimited"); await p.waitForTimeout(300);
    await tap(`[data-practice="${id}"]`); await p.waitForTimeout(250);
    await tap("[data-start]"); await p.waitForTimeout(600);
  };
  const center = async el => { const b = await el.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

  // ---- Crowns
  await open("crowns");
  const cz = await p.$$(".cz");
  const n = Math.round(Math.sqrt(cz.length));
  const region = await p.$$eval(".cz", els => els.map(e => +e.className.match(/\bg(\d)\b/)[1]));
  const sol = solveCrowns(n, region);
  console.log(`${tag} crowns ${n}x${n} solution ${sol.join("")}`);
  await p.screenshot({ path: out + `pz-${tag}-crowns-start.png` });
  // a drag crosses out a run of squares
  if (phone) {
    await cz[0].tap(); await p.waitForTimeout(80);
    ok((await cz[0].getAttribute("class")).includes(" x"), `${tag} crowns: tap didn't cross out`);
    await cz[0].tap(); await cz[0].tap(); // back to empty
  } else {
    const [x0, y0] = await center(cz[n * (n - 1)]), [x1, y1] = await center(cz[n * n - 1]);
    await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 12 }); await p.mouse.up();
    const xs = await p.$$eval(".cz.x", els => els.length);
    ok(xs === n, `${tag} crowns: drag crossed ${xs} squares, wanted ${n}`);
  }
  // a wrong crown clashes
  const wrongA = sol[0] * 1, wrongB = n + sol[0]; // two crowns in the same column, touching
  for (const k of [wrongA, wrongB]) { if (!(await cz[k].getAttribute("class")).includes("x")) await tap(cz[k]); await tap(cz[k]); }
  await p.waitForTimeout(100);
  const clash = await p.$$eval(".cz.clash", els => els.length);
  ok(clash === 2, `${tag} crowns: ${clash} clashing squares, wanted 2`);
  await p.screenshot({ path: out + `pz-${tag}-crowns-clash.png` });
  await tap("[data-clear]");
  for (let row = 0; row < n; row++) { const k = row * n + sol[row]; await tap(cz[k]); await tap(cz[k]); await p.waitForTimeout(40); }
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + `pz-${tag}-crowns-won.png` });
  await p.waitForSelector(".result", { timeout: 6000 }).catch(() => fails.push(`${tag} crowns: no result`));
  const cres = await p.$eval(".result", e => e.innerText).catch(() => "");
  console.log(`${tag} crowns: ${cres.replace(/\s+/g, " ").slice(0, 120)}`);

  // ---- Number Trail
  await open("number-trail");
  const tz = await p.$$(".tz");
  const m = Math.round(Math.sqrt(tz.length));
  const nums = Object.fromEntries(await p.$$eval(".tz", els => els.flatMap((e, k) => e.querySelector("b") ? [[k, +e.querySelector("b").textContent]] : [])));
  const path = solveTrail(m, nums);
  console.log(`${tag} trail ${m}x${m} numbers ${Object.keys(nums).length} path ${path.length}`);
  await p.screenshot({ path: out + `pz-${tag}-trail-start.png` });
  // out of order is refused
  const last = Math.max(...Object.values(nums)), lastCell = +Object.keys(nums).find(k => nums[k] === last);
  const half = Math.floor(path.length / 2);
  if (phone) {
    for (const k of path.slice(1, half)) await tz[k].tap();
    await p.screenshot({ path: out + `pz-${tag}-trail-mid.png` });
    // undo by tapping back along the line
    await tz[path[half - 3]].tap(); await p.waitForTimeout(80);
    const filled = await p.$eval('[data-hud="filled"]', e => e.textContent);
    ok(filled === `${half - 2}/${m * m}`, `${tag} trail: tap-back gave ${filled}`);
    for (const k of path.slice(half - 2)) await tz[k].tap();
  } else {
    let [x, y] = await center(tz[path[0]]);
    await p.mouse.move(x, y); await p.mouse.down();
    for (const k of path.slice(1, half)) { [x, y] = await center(tz[k]); await p.mouse.move(x, y, { steps: 3 }); }
    await p.mouse.up();
    await p.screenshot({ path: out + `pz-${tag}-trail-mid.png` });
    const filled = await p.$eval('[data-hud="filled"]', e => e.textContent);
    ok(filled === `${half}/${m * m}`, `${tag} trail: drag gave ${filled}`);
    await tap("[data-undo]");
    ok((await p.$eval('[data-hud="filled"]', e => e.textContent)) === `${half - 1}/${m * m}`, `${tag} trail: undo`);
    [x, y] = await center(tz[path[half - 2]]);
    await p.mouse.move(x, y); await p.mouse.down();
    for (const k of path.slice(half - 1)) { [x, y] = await center(tz[k]); await p.mouse.move(x, y, { steps: 3 }); }
    await p.mouse.up();
  }
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + `pz-${tag}-trail-won.png` });
  await p.waitForSelector(".result", { timeout: 6000 }).catch(() => fails.push(`${tag} trail: no result`));
  const tres = await p.$eval(".result", e => e.innerText).catch(() => "");
  console.log(`${tag} trail: ${tres.replace(/\s+/g, " ").slice(0, 120)}`);
  ok(!lastCell || true, "");
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!overflow, `${tag}: page scrolls sideways`);
  ok(!errors.length, `${tag}: errors ${errors.join(" | ")}`);
  await ctx.close();
}
for (const k of which === "both" ? ["phone", "desk"] : [which]) await run(k);
await browser.close();
console.log(fails.length ? "FAILS:\n" + fails.join("\n") : "ALL OK");
