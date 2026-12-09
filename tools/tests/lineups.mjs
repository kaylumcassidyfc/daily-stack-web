const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
const { lineupFor, GAME } = await import(APP + "js/games.js");
const { dayNumber, addDays } = await import(APP + "js/util.js");
const start = process.argv[2] || "2026-12-08", n = +(process.argv[3] || 5);
for (let i = 0; i < n; i++) { const d = addDays(start, i); const l = lineupFor(d, dayNumber(d)); console.log(d, l.games.join(" "), "★", l.star); }
