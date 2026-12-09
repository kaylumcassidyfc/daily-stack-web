const APP = new URL("../../WebApp/", import.meta.url).pathname; // the site folder
const SHOTS = new URL("./shots/", import.meta.url).pathname; // screenshots land here
for (const d of ["", "rev/", "open/"]) (await import("node:fs")).mkdirSync(SHOTS + d, { recursive: true });
const G = await import(APP + "js/games.js");
const U = await import(APP + "js/util.js");
const { BORDERS } = await import(APP + "js/world.js");
const hops = (a, b) => { const d = { [a]: 0 }, q = [a]; while (q.length) { const x = q.shift(); for (const y of BORDERS[x] || []) if (d[y] === undefined) { d[y] = d[x] + 1; q.push(y); } } return d[b]; };
const cons = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z]/g, "").replace(/[AEIOU]/g, "");
function solutions(grid, limit = 2) {
  const g = [...grid].map(Number); let n = 0;
  const fits = (k, v) => { const r = Math.floor(k / 6), c = k % 6, br = Math.floor(r / 2) * 2, bc = Math.floor(c / 3) * 3;
    for (let i = 0; i < 6; i++) if (g[r * 6 + i] === v || g[i * 6 + c] === v) return false;
    for (let i = br; i < br + 2; i++) for (let j = bc; j < bc + 3; j++) if (g[i * 6 + j] === v) return false; return true; };
  const go = () => { const k = g.indexOf(0); if (k < 0) return ++n >= limit; for (let v = 1; v <= 6; v++) if (fits(k, v)) { g[k] = v; if (go()) return true; g[k] = 0; } return false; };
  go(); return n;
}
let problems = 0; const seen = {}; const counts = {};
const start = U.dayNumber("2026-12-06");
for (let n = 0; n < 400; n++) {
  const key = U.addDays("2026-12-06", n - 30);
  const { games, star } = G.lineupFor(key, U.dayNumber(key));
  if (games.length !== 8 || new Set(games).size !== 8 || !games.includes(star)) { problems++; console.log("lineup", key, games); }
  const cats = new Set(games.map(g => G.GAME[g].cat)); if (cats.size !== 8) { problems++; console.log("cats", key); }
  if (n > 0) { const prev = G.lineupFor(U.addDays(key, -1), U.dayNumber(key) - 1).games; for (const g of games) if (prev.includes(g)) { seen.repeat = (seen.repeat || 0) + 1; } }
  for (const g of games) counts[g] = (counts[g] || 0) + 1;
}
for (const game of G.ALL_GAMES) {
  for (let n = 0; n < 150; n++) {
    let p; try { p = G.puzzleFor(game.id, `day-${n}`); } catch (e) { problems++; console.log("BUILD FAIL", game.id, e.message); break; }
    const e = game.engine;
    const bad = m => { problems++; if (problems < 40) console.log("BAD", game.id, n, m); };
    if (e === "duel") { if (p.rounds.length !== 6) bad("rounds " + p.rounds.length); for (const r of p.rounds) if (r.items[0].value === r.items[1].value) bad("tie"); }
    if (e === "sprint") { if (p.items.length < 40) bad("few items"); for (const it of p.items) { if (!it.choices.includes(it.answer)) bad("answer missing"); if (new Set(it.choices).size !== it.choices.length) bad("dup choices " + it.choices); if (it.choices.length !== 4) bad("choices " + it.choices.length); } }
    if (e === "sort") { const v = p.items.map(i => i.value); if (new Set(v).size !== v.length) bad("dup values"); if (p.items.length !== 5) bad("items"); }
    if (e === "peek") { if (!p.image || !p.answer) bad("peek"); }
    if (e === "clues") { if (p.rounds.length !== 4 || new Set(p.rounds.map(r => r.answer)).size !== 4) bad("clue rounds"); }
    if (e === "quiz") { for (const r of p.rounds) { if (!r.choices.includes(r.answer)) bad("quiz answer " + JSON.stringify(r)); if (new Set(r.choices).size !== 4) bad("quiz choices " + JSON.stringify(r.choices)); } }
    if (e === "target") { for (const r of p.rounds) { if (!Number.isInteger(r.target) || r.target <= 0) bad("target " + r.target); if (r.target === 41 && r.nums.join() === "2,3,5,7") bad("fallback"); } }
    if (e === "anagram") { for (const w of p.words) if (w.letters.join("") === w.word) bad("unscrambled"); }
    if (e === "cipher") { if (p.answer.length !== 6) bad("cipher len"); }
    if (e === "hop") { if (p.from === p.to || hops(p.from, p.to) !== p.best + 1) bad(`hop ${p.from}-${p.to} best ${p.best} real ${hops(p.from, p.to)}`); }
    if (e === "pindrop") { if (p.rounds.length !== 5 || new Set(p.rounds.map(r => r.n)).size !== 5) bad("pin rounds"); for (const r of p.rounds) if (!r.country || !Number.isFinite(r.lat) || !Number.isFinite(r.lon)) bad("pin " + JSON.stringify(r)); }
    if (e === "sudoku") { const clues = [...p.grid].filter(c => c !== "0").length; if (p.grid.length !== 36 || clues < 10 || clues > 16) bad("grid clues " + clues); if ([...p.grid].some((c, k) => c !== "0" && c !== p.solution[k])) bad("grid vs solution"); if (solutions(p.grid) !== 1) bad("not unique"); if (solutions(p.solution, 1) !== 1) bad("solution invalid"); }
    if (e === "vowels") { if (p.rounds.length !== 6 || new Set(p.rounds.map(r => r.answer.toLowerCase())).size !== 6) bad("vowel rounds"); for (const r of p.rounds) { if (/[AEIOU]/.test(r.text) || r.text.replace(/ /g, "") !== cons(r.answer)) bad("vowel text " + r.answer + " " + r.text); if (/\(|\b(II|III|IV|V)\b/.test(r.answer)) bad("vowel answer " + r.answer); } }
    if (e === "yearguess") { for (const r of p.rounds) if (r.year < r.min || r.year > r.max) bad("year range " + r.label + " " + r.year); }
  }
}
console.log("problems:", problems, "| same game on consecutive days:", seen.repeat || 0);
console.log("appearances per game over 400 days:", Object.entries(counts).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${k}:${v}`).join(" "));
const sample = G.puzzleFor("target-stack", "2026-12-06"); console.log("target sample", JSON.stringify(sample.rounds));
console.log("pattern sample", JSON.stringify(G.puzzleFor("pattern-pulse", "2026-12-06").rounds.map(r => [r.sequence.join(","), r.answer, r.choices.join("/")])));
console.log("today", JSON.stringify(G.lineupFor("2026-12-06", U.dayNumber("2026-12-06"))));
console.log("judge", U.judge("the lion king", ["The Lion King"]), U.judge("Breakfst Club", ["The Breakfast Club"]), U.judge("Fargo", ["Frozen"]), U.judge("titanc", ["Titanic"]), U.judge("Up", ["Up"]), U.judge("cote d'ivoire", ["Ivory Coast", "cote d ivoire"]));
