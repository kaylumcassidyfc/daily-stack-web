// The game library: 36 games built on 17 engines. Each game's build() turns a
// seeded random generator into one puzzle, so a date always gives the same
// puzzle to every player while the next day is completely different.
import { $, $$, esc, rng, int, pick, shuffle, sample, judge, suggestions, speedPoints, timer, sfx, clamp, dayNumber } from "./util.js";
import * as D from "./data.js";
import { POSTERS, ALBUMS, LANDMARKS, COVERS } from "./art.js";
import { BORDERS, PLACES } from "./world.js";

export const CATEGORIES = [
  { id: "world", name: "World", color: "#18c29c" },
  { id: "film", name: "Film", color: "#ff4d6d" },
  { id: "games", name: "Games", color: "#8b5cf6" },
  { id: "music", name: "Music", color: "#ff8a00" },
  { id: "words", name: "Words", color: "#ffc400" },
  { id: "numbers", name: "Numbers", color: "#2f9bff" },
  { id: "mind", name: "Mind", color: "#ff5cc8" },
  { id: "knowledge", name: "Knowledge", color: "#7ed957" }
];
export const CATEGORY = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

const flag = (iso, w = 160) => `https://flagcdn.com/w${w}/${iso.toLowerCase()}.png`;
const COUNTRY_BY_NAME = Object.fromEntries(D.COUNTRIES.map(c => [c.name, c]));
const aliasesFor = name => D.COUNTRY_ALIASES[name.toLowerCase()] || [];
const fmtPop = v => v >= 1000 ? `${(v / 1000).toFixed(2)}bn` : v >= 10 ? `${Math.round(v)}m` : v >= 1 ? `${v.toFixed(1)}m` : v >= 0.01 ? `${Math.round(v * 1000)}k` : `${Math.round(v * 1e6)}`;
const fmtArea = v => v >= 1000 ? `${(v / 1000).toFixed(2)}m km²` : v >= 1 ? `${Math.round(v)}k km²` : v >= 0.01 ? `${Math.round(v * 1000)} km²` : `${+(v * 1000).toFixed(2)} km²`;
const fmtLat = v => `${Math.abs(v)}°${v >= 0 ? "N" : "S"}`;
const fmtGross = v => v >= 1000 ? `$${(v / 1000).toFixed(2)}bn` : `$${Math.round(v)}m`;

// ---------- the deck: nothing repeats until a pool has been used up ----------
// Each game deals its items from a shuffled deck of the whole pool, picking up
// where its last appearance left off. An item only comes back once every other
// item in the pool has had a turn. When the deck is reshuffled, the items that
// closed the old deck are moved away from the start of the new one.
export function deckOrder(seed, size, round) {
  const ids = [...Array(size).keys()];
  const raw = k => shuffle(rng(`deck|${seed}|${k}`), ids);
  const order = raw(round), guard = Math.floor(size / 3);
  if (guard < 1) return order;
  const recent = new Set(raw(round - 1).slice(size - guard));
  const fresh = order.filter(i => !recent.has(i)), held = order.filter(i => recent.has(i));
  const at = Math.ceil(fresh.length / 2);
  return [...fresh.slice(0, at), ...held, ...fresh.slice(at)];
}
// n counts this game's appearances (one per lineup cycle), so consecutive
// appearances take consecutive slices of the deck. stride = how far the deck
// moves on per appearance (for speed rounds, about how many items a player sees).
function dealer(gameId, n) {
  return (pool, count, { slot = "", stride = count } = {}) => {
    const size = pool.length, want = Math.min(count, size), orders = new Map(), seen = new Set(), out = [];
    let pos = n * stride;
    while (out.length < want) {
      const round = Math.floor(pos / size);
      if (!orders.has(round)) orders.set(round, deckOrder(`${gameId}${slot}`, size, round));
      const i = orders.get(round)[pos % size]; pos++;
      if (!seen.has(i)) { seen.add(i); out.push(pool[i]); }
    }
    return out;
  };
}
// Take items in deck order, skipping any that clash with one already chosen
// (same year, too-close box office...). Tops up from the whole pool if needed.
function spread(r, fresh, pool, n, key, ok) {
  const chosen = [];
  const fits = x => !chosen.includes(x) && chosen.every(c => ok(key(c), key(x)));
  for (const x of fresh) if (chosen.length < n && fits(x)) chosen.push(x);
  for (const x of shuffle(r, pool)) if (chosen.length < n && fits(x)) chosen.push(x);
  return chosen;
}
const yearsApart = gap => (a, b) => Math.abs(a - b) > gap;
function scrambledOrder(r, items, key, asc) {
  const sorted = [...items].sort((a, b) => asc ? key(a) - key(b) : key(b) - key(a));
  let order = shuffle(r, items);
  for (let i = 0; i < 6 && order.every((x, k) => x === sorted[k]); i++) order = shuffle(r, items);
  return order;
}

// Duel pairs that get closer (harder) as the rounds go on.
function duelRounds(r, pool, count, valueOf, closeness, build, fresh = pool) {
  const used = new Set(), rounds = [];
  for (let i = 0; i < count; i++) {
    const band = i < 2 ? "easy" : i < 4 ? "medium" : "hard";
    for (let tries = 0; tries < 600; tries++) {
      const [a, b] = sample(r, tries < 300 ? fresh : pool, 2);
      if (used.has(a) || used.has(b)) continue;
      if (!closeness(valueOf(a), valueOf(b), tries > 400 ? "any" : band)) continue;
      used.add(a); used.add(b); rounds.push(build(a, b)); break;
    }
  }
  return rounds;
}
const ratioBand = (lo, mid, hi) => (x, y, band) => {
  const ratio = Math.max(x, y) / Math.min(x, y);
  if (ratio < lo) return false;
  if (band === "easy") return ratio >= hi;
  if (band === "medium") return ratio >= mid && ratio < hi * 1.5;
  if (band === "hard") return ratio < mid;
  return true;
};

// New games join the daily stack from this date, so stacks already played stay the same.
const NEW_GAMES_FROM = "2026-12-07", NEXT_GAMES_FROM = "2026-12-08";
const GAMES = [
  // ---------------- World ----------------
  { id: "globe-duel", title: "Globe Duel", cat: "world", engine: "duel", tagline: "Bigger, busier or further north?",
    how: "Six head-to-heads between countries. Pick the winner before the clock runs out — faster picks score more.",
    build(r, deal) {
      const kinds = shuffle(r, ["pop", "pop", "area", "area", "north", "north"]);
      const rounds = [];
      const used = new Set();
      const fresh = deal(D.COUNTRIES, 24);
      kinds.forEach((kind, i) => {
        const band = i < 2 ? "easy" : i < 4 ? "medium" : "hard";
        const pool = D.COUNTRIES.filter(c => kind !== "north" || c.capital);
        const near = fresh.filter(c => kind !== "north" || c.capital);
        for (let tries = 0; tries < 600; tries++) {
          const [a, b] = sample(r, tries < 300 ? near : pool, 2);
          if (used.has(a.name) || used.has(b.name)) continue;
          if (kind === "north") {
            const gap = Math.abs(a.lat - b.lat);
            if (gap < 4 || (band === "easy" && gap < 18) || (band === "hard" && gap > 10 && tries < 400)) continue;
          } else {
            const key = kind === "pop" ? "pop" : "area";
            if (!ratioBand(kind === "pop" ? 1.25 : 1.3, 1.7, 3)(a[key], b[key], tries > 400 ? "any" : band)) continue;
          }
          used.add(a.name); used.add(b.name);
          const value = c => kind === "pop" ? c.pop : kind === "area" ? c.area : c.lat;
          const display = c => kind === "pop" ? fmtPop(c.pop) : kind === "area" ? fmtArea(c.area) : fmtLat(c.lat);
          rounds.push({
            prompt: { pop: "Which has more people?", area: "Which is bigger by area?", north: "Whose capital is further north?" }[kind],
            items: [a, b].map(c => ({ label: c.name, sub: kind === "north" ? c.capital : "", img: flag(c.iso), value: value(c), display: display(c) }))
          });
          break;
        }
      });
      return { rounds, seconds: 10 };
    } },
  { id: "capital-rush", title: "Capital Rush", cat: "world", engine: "sprint", tagline: "45 seconds of capital cities",
    how: "Name as many capitals as you can in 45 seconds. Three in a row starts a combo worth extra points.",
    build(r, deal) {
      const pool = D.COUNTRIES.filter(c => c.capital);
      return { seconds: 45, items: deal(pool, pool.length, { stride: 18 }).map(c => {
        const near = pool.filter(o => o !== c && o.continent === c.continent);
        const wrong = sample(r, near.length >= 3 ? near : pool.filter(o => o !== c), 3);
        return { ask: "Capital of", text: c.name, img: flag(c.iso), choices: shuffle(r, [c.capital, ...wrong.map(o => o.capital)]), answer: c.capital };
      }) };
    } },
  { id: "flag-frenzy", title: "Flag Frenzy", cat: "world", engine: "sprint", tagline: "Name the flag, fast",
    how: "Flags flash up for 45 seconds. Pick the country — neighbours make the wrong answers tricky.",
    build(r, deal) {
      return { seconds: 45, items: deal(D.COUNTRIES, D.COUNTRIES.length, { stride: 18 }).map(c => {
        const near = D.COUNTRIES.filter(o => o !== c && o.continent === c.continent);
        const wrong = sample(r, near, 3);
        return { ask: "Whose flag?", img: flag(c.iso, 320), big: true, choices: shuffle(r, [c.name, ...wrong.map(o => o.name)]), answer: c.name };
      }) };
    } },
  { id: "world-window", title: "World Window", cat: "world", engine: "peek", tagline: "Which country is this?",
    how: "A photo uncovers itself tile by tile. Name the country as early as you can — every new tile costs points.",
    build(r, deal) {
      const [spot] = deal(LANDMARKS, 1);
      const country = COUNTRY_BY_NAME[spot.country];
      return { image: spot.image, answer: spot.country, aliases: aliasesFor(spot.country), hint: `${country?.continent || "Somewhere on Earth"} · ${spot.country.length} letters`,
        options: D.COUNTRIES.map(c => c.name), round: true, reveal: `${spot.name}, ${spot.country}`, credit: spot.credit };
    } },

  { id: "border-hop", title: "Border Hop", cat: "world", engine: "hop", since: NEW_GAMES_FROM, tagline: "Cross the map, one border at a time",
    how: "Get from one country to another by naming neighbours. Each country must share a land border with the one before it. The fewer stops, the more points.",
    build(r, deal) {
      const starts = deal(D.COUNTRIES.filter(c => (BORDERS[c.iso] || []).length), 8);
      for (const want of [4, 5, 3]) for (const s of starts) {
        const dist = hopDistances(s.iso);
        const ends = Object.keys(dist).filter(iso => dist[iso] === want).sort();
        if (ends.length) return { from: s.iso, to: pick(r, ends), best: want - 1, seconds: 150 };
      }
      return { from: "PT", to: "PL", best: 3, seconds: 150 };
    } },
  { id: "pin-drop", title: "Pin Drop", cat: "world", engine: "pindrop", since: NEW_GAMES_FROM, tagline: "Find cities on a blank map",
    how: "Five cities and a map with no names on it. Tap where each one is, then lock it in. Within 75 km scores full marks.",
    build(r, deal) {
      const level = k => PLACES.filter(x => x[4] === k);
      const picks = [...deal(level(0), 2, { slot: "a" }), ...deal(level(1), 2, { slot: "b" }), ...deal(level(2), 1, { slot: "c" })];
      return { seconds: 20, rounds: picks.map(([n, iso, lat, lon]) => ({ n, iso, lat, lon, country: COUNTRY_BY_ISO[iso]?.name || iso })) };
    } },

  // ---------------- Film ----------------
  { id: "box-office-bet", title: "Box Office Bet", cat: "film", engine: "duel", tagline: "Which film made more?",
    how: "Six film face-offs. Pick the bigger worldwide box office. They get closer as you go.",
    build(r, deal) {
      const pool = D.FILMS.filter(f => f.gross);
      return { seconds: 10, rounds: duelRounds(r, pool, 6, f => f.gross, ratioBand(1.1, 1.35, 2), (a, b) => ({
        prompt: "Bigger worldwide box office?",
        items: [a, b].map(f => ({ label: f.title, sub: String(f.year), value: f.gross, display: fmtGross(f.gross) }))
      }), deal(pool, 24)) };
    } },
  { id: "release-run", title: "Release Run", cat: "film", engine: "sort", tagline: "Oldest film first",
    how: "Drag five films into release order, oldest at the top. Close counts: every correctly ordered pair scores.",
    build(r, deal) {
      const items = spread(r, deal(D.FILMS, 8), D.FILMS, 5, f => f.year, yearsApart(0)).map(f => ({ label: f.title, value: f.year, display: String(f.year) }));
      return { items: scrambledOrder(r, items, x => x.value, true), asc: true, prompt: "Oldest at the top", seconds: 60 };
    } },
  { id: "poster-peek", title: "Poster Peek", cat: "film", engine: "peek", tagline: "Guess the hidden poster",
    how: "A film poster uncovers itself tile by tile. Type the film — the sooner you get it, the more you score.",
    build(r, deal) {
      const [film] = deal(POSTERS, 1);
      const plain = film.title.replace(/\s*\(\d{4}\)$/, ""); // "The Lion King (2019)" also accepts "The Lion King"
      return { image: film.image, answer: film.title, aliases: [...(film.aliases || []), plain], hint: `Released ${film.year}`, options: D.FILMS.map(f => f.title), square: film.square, reveal: `${plain} (${film.year})` };
    } },
  { id: "box-office-blitz", title: "Box Office Blitz", cat: "film", engine: "sort", tagline: "Rank five blockbusters",
    how: "Rank five films by worldwide box office, biggest at the top.",
    build(r, deal) {
      const pool = D.FILMS.filter(f => f.gross);
      const chosen = spread(r, deal(pool, 8), pool, 5, f => f.gross, (a, b) => Math.max(a, b) / Math.min(a, b) >= 1.06);
      const items = chosen.map(f => ({ label: f.title, sub: String(f.year), value: f.gross, display: fmtGross(f.gross) }));
      return { items: scrambledOrder(r, items, x => x.value, false), asc: false, prompt: "Biggest at the top", seconds: 60 };
    } },

  // ---------------- Games ----------------
  { id: "rating-battle", title: "Rating Battle", cat: "games", engine: "duel", tagline: "Which game did critics prefer?",
    how: "Six video game face-offs. Pick the higher Metacritic score (best-known platform).",
    build(r, deal) {
      const pool = D.VIDEO_GAMES.filter(g => g.score);
      return { seconds: 10, rounds: duelRounds(r, pool, 6, g => g.score, (x, y, band) => {
        const gap = Math.abs(x - y);
        if (gap < 3) return false;
        return band === "easy" ? gap >= 8 : band === "medium" ? gap >= 4 : band === "hard" ? gap <= 5 : true;
      }, (a, b) => ({ prompt: "Higher critic score?", items: [a, b].map(g => ({ label: g.title, sub: String(g.year), value: g.score, display: String(g.score) })) }), deal(pool, 24)) };
    } },
  { id: "release-quest", title: "Release Quest", cat: "games", engine: "sort", tagline: "Put gaming history in order",
    how: "Drag five video games into release order, oldest at the top.",
    build(r, deal) {
      const items = spread(r, deal(D.VIDEO_GAMES, 8), D.VIDEO_GAMES, 5, g => g.year, yearsApart(0)).map(g => ({ label: g.title, value: g.year, display: String(g.year) }));
      return { items: scrambledOrder(r, items, x => x.value, true), asc: true, prompt: "Oldest at the top", seconds: 60 };
    } },
  { id: "cover-peek", title: "Cover Peek", cat: "games", engine: "peek", tagline: "Guess the hidden game cover",
    how: "A game cover uncovers itself tile by tile. Type the game before it's fully revealed.",
    build(r, deal) {
      const [game] = deal(COVERS, 1);
      const options = [...new Set([...D.VIDEO_GAMES.map(g => g.title), ...COVERS.map(g => g.answer)])];
      return { image: game.image, answer: game.answer, aliases: [], hint: game.hint, options, square: game.square, reveal: game.answer };
    } },

  // ---------------- Music ----------------
  { id: "album-peek", title: "Album Peek", cat: "music", engine: "peek", tagline: "Name the hidden album",
    how: "An album cover uncovers itself tile by tile. Type the album title as early as you can.",
    build(r, deal) {
      const [album] = deal(ALBUMS, 1);
      return { image: album.image, answer: album.title, aliases: album.aliases || [], hint: `${album.artist} · ${album.year}`, options: ALBUMS.map(a => a.title), square: true, reveal: `${album.title} — ${album.artist} (${album.year})` };
    } },
  { id: "whos-the-artist", title: "Who's the Artist?", cat: "music", engine: "clues", tagline: "Fewer facts, more points",
    how: "Four mystery musicians. Facts appear one at a time — guess early for the most points.",
    build(r, deal) { return { title: "Who am I?", ladder: true, rounds: deal(D.ARTISTS, 4), options: D.ARTISTS.map(a => a.answer) }; } },
  { id: "lyric-line", title: "Lyric Line", cat: "music", engine: "clues", tagline: "Songs from what they're about",
    how: "Four songs described in plain words. Name each one — the artist hint costs a few points.",
    build(r, deal) { return { title: "Name the song", ladder: false, rounds: deal(D.SONGS, 4).map(s => ({ prompt: s.prompt, answer: s.answer, hint: `By ${s.hint}` })), options: D.SONGS.map(s => s.answer) }; } },

  // ---------------- Words ----------------
  { id: "anagram-sprint", title: "Anagram Sprint", cat: "words", engine: "anagram", tagline: "Unscramble five words",
    how: "Unscramble five words in 90 seconds. Tap letters or type. Hints cost 5 points.",
    build(r, deal) {
      const by = n => D.ANAGRAMS.filter(w => w.length === n);
      const words = [...deal(by(5), 2, { slot: "5" }), ...deal(by(6), 2, { slot: "6" }), ...deal(by(7), 1, { slot: "7" })];
      return { seconds: 90, words: words.map(w => {
        let s = shuffle(r, [...w]);
        for (let i = 0; i < 8 && s.join("") === w; i++) s = shuffle(r, [...w]);
        return { word: w.toUpperCase(), letters: s.map(c => c.toUpperCase()) };
      }) };
    } },
  { id: "cipher-six", title: "Cipher Six", cat: "words", engine: "cipher", tagline: "Crack a six-letter code",
    how: "Five checks to crack the word. Right letters in the right place lock in; letters not in the word go dark.",
    build(r, deal) { return deal(D.CIPHERS, 1)[0]; } },
  { id: "triple-link", title: "Triple Link", cat: "words", engine: "clues", tagline: "One word links all three",
    how: "Find the one word that fits all three clues. Four rounds.",
    build(r, deal) {
      return { title: "What links these?", ladder: false, showAll: true, rounds: deal(D.LINKS, 4).map(l => ({ clues: l.clues, answer: l.answer, hint: `${l.answer.length} letters, starts with ${l.answer[0]}` })) };
    } },
  { id: "clue-drop", title: "Clue Drop", cat: "words", engine: "clues", tagline: "Riddles with falling clues",
    how: "Four riddles. Each extra clue makes it easier — and cheaper.",
    build(r, deal) { return { title: "What am I?", ladder: true, rounds: deal(D.CLUE_DROPS, 4) }; } },
  { id: "no-vowels", title: "No Vowels", cat: "words", engine: "vowels", since: NEW_GAMES_FROM, tagline: "Names with the vowels taken out",
    how: "Six names with every vowel taken out and the gaps moved about, so THL NKNG is The Lion King. Type the full name: quicker answers score more.",
    build(r, deal) {
      const kinds = shuffle(r, VOWEL_SOURCES).slice(0, 6), used = new Set();
      const rounds = kinds.map(src => {
        // a film and a book can share a title, so skip anything already in today's six
        const pool = vowelPool(src);
        const answer = deal(pool, 3, { slot: src.kind, stride: 1 }).find(a => !used.has(plain(a).toLowerCase()));
        used.add(plain(answer).toLowerCase());
        // anything else in the list with the same consonants fits too (Platinum and Plutonium)
        const key = consonants(answer), alt = pool.filter(t => t !== answer && consonants(t) === key);
        return { kind: src.kind, answer, alt, text: vowelText(r, answer) };
      });
      return { rounds: rounds.sort((a, b) => a.text.length - b.text.length) };
    } },

  // ---------------- Numbers ----------------
  { id: "target-stack", title: "Target Stack", cat: "numbers", engine: "target", tagline: "Hit the number",
    how: "Combine the tiles with + − × ÷ to hit the target. Three rounds, each bigger than the last. Close still scores.",
    build(r) {
      const rounds = [4, 5, 6].map((count, k) => {
        for (let tries = 0; tries < 500; tries++) {
          const bigs = k === 0 ? [] : sample(r, [25, 50, 75, 100], k);
          const nums = [...bigs, ...Array.from({ length: count - bigs.length }, () => int(r, 1, 10))];
          let pool = shuffle(r, nums).slice(0, int(r, Math.min(3, count), count));
          let value = pool[0], steps = 0;
          for (const n of pool.slice(1)) {
            const ops = ["+", "-", "×", "÷"].filter(op => op !== "÷" || value % n === 0).filter(op => op !== "-" || value > n).filter(op => op !== "×" || value * n < 1000);
            const op = pick(r, ops);
            value = op === "+" ? value + n : op === "-" ? value - n : op === "×" ? value * n : value / n; steps++;
          }
          const [lo, hi] = [[10, 99], [50, 300], [100, 999]][k];
          if (steps >= 2 && value >= lo && value <= hi && !nums.includes(value)) return { nums: shuffle(r, nums), target: value };
        }
        return { nums: [2, 3, 5, 7], target: 41 };
      });
      return { rounds, seconds: 75 };
    } },
  { id: "quick-maths", title: "Quick Maths", cat: "numbers", engine: "sprint", tagline: "45 seconds of mental maths",
    how: "Sums get harder the longer you last. Combos of three or more score extra.",
    build(r) {
      return { seconds: 45, items: Array.from({ length: 70 }, (_, i) => {
        let text, answer;
        if (i < 5) { const a = int(r, 2, 20), b = int(r, 2, 20); text = `${a} + ${b}`; answer = a + b; }
        else if (i < 10) { const a = int(r, 12, 40), b = int(r, 2, 11); text = `${a} − ${b}`; answer = a - b; }
        else if (i < 18) { const a = int(r, 3, 9), b = int(r, 3, 12); text = `${a} × ${b}`; answer = a * b; }
        else if (i < 26) { const b = int(r, 3, 9), q = int(r, 3, 12); text = `${b * q} ÷ ${b}`; answer = q; }
        else if (i < 36) { const a = int(r, 21, 89), b = int(r, 13, 59); const plus = r() < 0.5; text = plus ? `${a} + ${b}` : `${a + b} − ${b}`; answer = plus ? a + b : a; }
        else { const a = int(r, 3, 12), b = int(r, 3, 12), c = int(r, 2, 30); text = `${a} × ${b} + ${c}`; answer = a * b + c; }
        const wrong = new Set();
        for (const d of shuffle(r, [1, -1, 2, -2, 10, -10, 3, -3])) { if (wrong.size === 3) break; if (answer + d > 0) wrong.add(answer + d); }
        return { ask: "Quick!", text, choices: shuffle(r, [answer, ...wrong].map(String)), answer: String(answer), mono: true };
      }) };
    } },
  { id: "number-trail", title: "Number Trail", cat: "numbers", engine: "trail", since: NEXT_GAMES_FROM, tagline: "One line through every square",
    how: "Draw one line from 1 through every square on the board, reaching the numbers in order and finishing on the last one. Drag or tap; go back over the line to undo.",
    build(r) { const n = r() < 0.5 ? 6 : 7; return { ...trailPuzzle(r, n, n === 6 ? 7 : 9), seconds: 240 }; } },
  { id: "pattern-pulse", title: "Pattern Pulse", cat: "numbers", engine: "quiz", tagline: "What comes next?",
    how: "Four sequences. Spot the rule and pick the next term. Faster answers score more.",
    build(r) { return { rounds: shuffle(r, PATTERN_MAKERS).slice(0, 4).map(make => make(r)) }; } },

  // ---------------- Mind ----------------
  { id: "colour-clash", title: "Colour Clash", cat: "mind", engine: "sprint", tagline: "Don't read the word",
    how: "Colour words in the wrong ink. Follow the rule shown — ink or word — for 40 seconds.",
    build(r) {
      const names = Object.keys(INK);
      return { seconds: 40, items: Array.from({ length: 80 }, (_, i) => {
        const word = pick(r, names);
        const ink = r() < 0.25 ? word : pick(r, names.filter(n => n !== word));
        const rule = i > 4 && r() < 0.3 ? "word" : "ink";
        const answer = rule === "ink" ? ink : word;
        const others = sample(r, names.filter(n => n !== word && n !== ink), 4 - new Set([word, ink]).size);
        return { ask: rule === "ink" ? "Tap the INK colour" : "Tap what the WORD says", colorWord: word, ink, choices: shuffle(r, [...new Set([word, ink]), ...others]), answer, swatches: true };
      }) };
    } },
  { id: "memory-grid", title: "Memory Grid", cat: "mind", engine: "memory", tagline: "Remember the glowing tiles",
    how: "Tiles glow for a moment. Tap them back from memory. Five levels; two wrong taps end a level.",
    build(r) {
      return { levels: [[4, 3], [4, 4], [5, 5], [5, 6], [5, 7]].map(([size, n]) => ({ size, cells: sample(r, [...Array(size * size).keys()], n) })) };
    } },
  { id: "odd-orbit", title: "Odd Orbit", cat: "mind", engine: "quiz", tagline: "Spot the one that doesn't belong",
    how: "Four sets of four. Find the odd one out. Faster answers score more.",
    build(r, deal) { return { rounds: deal(D.ODD, 4).map(q => ({ ...q, choices: shuffle(r, q.choices) })) }; } },
  { id: "grid-lock", title: "Grid Lock", cat: "mind", engine: "sudoku", since: NEW_GAMES_FROM, tagline: "A quick 6×6 number puzzle",
    how: "Fill the grid so every row, column and 2×3 box holds 1 to 6 once each. Wrong numbers cost points; finishing inside two minutes scores best.",
    build(r) { return { ...sudoku6(r, 12), seconds: 360 }; } },
  { id: "crowns", title: "Crowns", cat: "mind", engine: "crowns", since: NEXT_GAMES_FROM, tagline: "One crown per row, column and colour",
    how: "Place a crown in every row, every column and every colour patch. Crowns can't touch, not even corner to corner. Tap once for ✕, twice for a crown. Solve inside a minute for full points.",
    build(r) { return { ...crownsPuzzle(r, r() < 0.65 ? 7 : 8), seconds: 300 }; } },

  // ---------------- Knowledge ----------------
  { id: "timeline", title: "Timeline", cat: "knowledge", engine: "sort", tagline: "Put history in order",
    how: "Drag five moments from history into order, earliest at the top.",
    build(r, deal) {
      const items = spread(r, deal(D.EVENTS, 8), D.EVENTS, 5, e => e.year, yearsApart(1)).map(e => ({ label: e.text, value: e.year, display: String(e.year) }));
      return { items: scrambledOrder(r, items, x => x.value, true), asc: true, prompt: "Earliest at the top", seconds: 75 };
    } },
  { id: "time-machine", title: "Time Machine", cat: "knowledge", engine: "yearguess", tagline: "Guess the year",
    how: "Five things from film, games, music, books and history. Dial in the year — every year off costs points.",
    build(r, deal) {
      const [film] = deal(D.FILMS.filter(f => f.year >= 1970), 1, { slot: "film" });
      const [game] = deal(D.VIDEO_GAMES.filter(g => g.year >= 1975), 1, { slot: "game" });
      const [album] = deal(ALBUMS, 1, { slot: "album" });
      const [book] = deal(D.BOOKS.filter(b => b.year >= 1900), 1, { slot: "book" });
      const [event] = deal(D.EVENTS.filter(e => e.year >= 1900), 1, { slot: "event" });
      return { rounds: shuffle(r, [
        { kind: "Film", label: film.title, year: film.year, min: 1960, max: 2025 },
        { kind: "Video game", label: game.title, year: game.year, min: 1970, max: 2025 },
        { kind: "Album", label: `${album.title} — ${album.artist}`, year: album.year, min: 1960, max: 2025 },
        { kind: "Book", label: `${book.title} — ${book.author}`, year: book.year, min: 1900, max: 2025 },
        { kind: "History", label: event.text, year: event.year, min: 1900, max: 2025 }
      ]) };
    } },
  { id: "element-sprint", title: "Element Sprint", cat: "knowledge", engine: "sprint", tagline: "Symbols against the clock",
    how: "Match chemical symbols and names for 45 seconds. Combos score extra.",
    build(r, deal) {
      return { seconds: 45, items: deal(D.ELEMENTS, D.ELEMENTS.length, { stride: 18 }).flatMap(e => {
        const wrong = sample(r, D.ELEMENTS.filter(o => o !== e), 3);
        return r() < 0.5
          ? [{ ask: "Which element is", text: e.sym, mono: true, choices: shuffle(r, [e.name, ...wrong.map(o => o.name)]), answer: e.name }]
          : [{ ask: "Symbol for", text: e.name, choices: shuffle(r, [e.sym, ...wrong.map(o => o.sym)]), answer: e.sym, mono: true }];
      }) };
    } },
  { id: "shelf-run", title: "Shelf Run", cat: "knowledge", engine: "sort", tagline: "Books in publication order",
    how: "Drag five books into publication order, oldest at the top.",
    build(r, deal) {
      const items = spread(r, deal(D.BOOKS, 8), D.BOOKS, 5, b => b.year, yearsApart(1)).map(b => ({ label: b.title, sub: b.author, value: b.year, display: String(b.year) }));
      return { items: scrambledOrder(r, items, x => x.value, true), asc: true, prompt: "Oldest at the top", seconds: 60 };
    } },
  { id: "passage-hunt", title: "Passage Hunt", cat: "knowledge", engine: "clues", tagline: "Name the book from its story",
    how: "Four books described in a line. Name each one — the author hint costs a few points.",
    build(r, deal) {
      return { title: "Name the book", ladder: false, rounds: deal(D.PASSAGES, 4).map(p => ({ prompt: p.prompt, answer: p.answer, hint: `By ${p.hint}` })),
        options: [...new Set([...D.BOOKS.map(b => b.title), ...D.PASSAGES.map(p => p.answer)])] };
    } },
  { id: "character-file", title: "Character File", cat: "knowledge", engine: "clues", tagline: "Who's in the case file?",
    how: "Four characters from books. Facts appear one at a time — guess early for the most points.",
    build(r, deal) { return { title: "Who am I?", ladder: true, rounds: deal(D.CHARACTERS, 4), options: D.CHARACTERS.map(c => c.answer) }; } }
];

// ---------- Border Hop and Pin Drop ----------
const COUNTRY_BY_ISO = Object.fromEntries(D.COUNTRIES.map(c => [c.iso, c]));
function hopDistances(from) {
  const dist = { [from]: 0 }, queue = [from];
  while (queue.length) { const a = queue.shift(); for (const b of BORDERS[a] || []) if (dist[b] === undefined) { dist[b] = dist[a] + 1; queue.push(b); } }
  return dist;
}
function shortestRoute(from, to) {
  const back = hopDistances(to), route = [from];
  while (route.at(-1) !== to) {
    const here = route.at(-1), next = (BORDERS[here] || []).filter(n => back[n] === back[here] - 1).sort()[0];
    if (!next) break;
    route.push(next);
  }
  return route;
}
// the world map is equirectangular, 1000 units across, from 84°N down
const MAP_W = 1000, MAP_LAT0 = 84;
const toXY = (lat, lon) => ({ x: (lon + 180) / 360 * MAP_W, y: (MAP_LAT0 - lat) / 360 * MAP_W });
const toLatLon = (x, y) => ({ lon: x / MAP_W * 360 - 180, lat: MAP_LAT0 - y / MAP_W * 360 });
function haversine(lat1, lon1, lat2, lon2) {
  const R = Math.PI / 180, dLat = (lat2 - lat1) * R, dLon = (lon2 - lon1) * R;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * R) * Math.cos(lat2 * R) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const frame = (lon0, lat0, lon1, lat1) => { const a = toXY(lat0, lon0), b = toXY(lat1, lon1); return [a.x, a.y, b.x - a.x, b.y - a.y].map(v => Math.round(v * 10) / 10); };
// each round zooms to the continent of the named country, so phones can tap accurately
// (Oceania runs past 180° so Samoa and Tonga sit beside Fiji; the map is drawn twice there)
const VIEWS = { Europe: frame(-32, 73, 62, 30), Africa: frame(-30, 38, 64, -40), Asia: frame(24, 64, 150, -12), "North America": frame(-170, 74, -50, 5),
  "South America": frame(-86, 14, -28, -56), Oceania: frame(108, 20, 200, -49), World: [0, 0, 1000, 392] };
const pinMark = (x, y, unit, cls) => `<g transform="translate(${x} ${y}) scale(${unit})" class="pin-mark ${cls}"><path d="M0 0C-5-9-15-15-15-27a15 15 0 1 1 30 0C15-15 5-9 0 0z"/><circle cy="-27" r="5.5"/></g>`;
let worldCache = null;
const worldMap = () => worldCache ||= fetch("data/world.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { worldCache = null; throw e; });

// ---------- Grid Lock: 6×6 puzzles with exactly one solution ----------
function countSolutions(start, limit) {
  const g = start.slice();
  const fits = (k, v) => {
    const row = Math.floor(k / 6), col = k % 6, br = Math.floor(row / 2) * 2, bc = Math.floor(col / 3) * 3;
    for (let i = 0; i < 6; i++) if (g[row * 6 + i] === v || g[i * 6 + col] === v) return false;
    for (let i = br; i < br + 2; i++) for (let j = bc; j < bc + 3; j++) if (g[i * 6 + j] === v) return false;
    return true;
  };
  let n = 0;
  const solve = () => {
    const k = g.indexOf(0);
    if (k < 0) return ++n >= limit;
    for (let v = 1; v <= 6; v++) if (fits(k, v)) { g[k] = v; if (solve()) return true; g[k] = 0; }
    return false;
  };
  solve();
  return n;
}
function sudoku6(r, clues = 12) {
  // a valid grid from a pattern, shuffled by rows in bands, bands, columns in stacks, stacks and digits
  const base = (row, col) => (3 * (row % 2) + Math.floor(row / 2) + col) % 6;
  const rows = shuffle(r, [0, 1, 2]).flatMap(b => shuffle(r, [0, 1]).map(k => b * 2 + k));
  const cols = shuffle(r, [0, 1]).flatMap(s => shuffle(r, [0, 1, 2]).map(k => s * 3 + k));
  const digits = shuffle(r, [1, 2, 3, 4, 5, 6]);
  const sol = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) sol.push(digits[base(rows[i], cols[j])]);
  const grid = sol.slice();
  for (const k of shuffle(r, [...Array(36).keys()])) {
    if (grid.filter(Boolean).length <= clues) break;
    const keep = grid[k]; grid[k] = 0;
    if (countSolutions(grid, 2) !== 1) grid[k] = keep;
  }
  return { grid: grid.join(""), solution: sol.join("") };
}

// ---------- Crowns: one crown in every row, column and colour patch, none touching ----------
function crownCount(region, n, limit = 2) {
  let found = 0;
  const colUsed = Array(n).fill(false), regUsed = Array(n).fill(false);
  const go = (row, prev) => {
    if (row === n) return ++found >= limit;
    for (let c = 0; c < n; c++) {
      if (colUsed[c] || (prev >= 0 && Math.abs(c - prev) <= 1)) continue;
      const g = region[row * n + c];
      if (regUsed[g]) continue;
      colUsed[c] = regUsed[g] = true;
      if (go(row + 1, c)) return true;
      colUsed[c] = regUsed[g] = false;
    }
    return false;
  };
  go(0, -1);
  return found;
}
// Crowns go down first (no two touching), then each grows a colour patch around it.
// Patches get a size bias so a few stay small, and only puzzles with one answer are kept.
function crownsPuzzle(r, n) {
  for (let attempt = 0; attempt < 5000; attempt++) {
    let crowns = null;
    for (let t = 0; t < 200 && !crowns; t++) {
      const perm = shuffle(r, [...Array(n).keys()]);
      if (perm.every((c, i) => i === 0 || Math.abs(c - perm[i - 1]) > 1)) crowns = perm;
    }
    const region = Array(n * n).fill(-1);
    crowns.forEach((c, row) => { region[row * n + c] = row; });
    const bias = Array.from({ length: n }, () => 0.2 + r() * r() * 3);
    for (let left = n * n - n; left > 0; left--) {
      const options = [];
      for (let k = 0; k < n * n; k++) {
        if (region[k] < 0) continue;
        const x = k % n, y = Math.floor(k / n);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < n && ny < n && region[ny * n + nx] < 0) options.push([ny * n + nx, region[k]]);
        }
      }
      let roll = r() * options.reduce((sum, o) => sum + bias[o[1]], 0), pick = options[0];
      for (const o of options) { roll -= bias[o[1]]; if (roll <= 0) { pick = o; break; } }
      region[pick[0]] = pick[1];
    }
    if (crownCount(region, n, 2) === 1) {
      // colours are shuffled so the patch holding row 1's crown isn't always the first colour
      const paint = shuffle(r, [...Array(n).keys()]);
      return { n, region: region.map(g => paint[g]), crowns };
    }
  }
  throw new Error("no crowns puzzle");
}

// ---------- Number Trail: one path through every square, meeting the numbers in order ----------
const gridNbrs = (k, n) => { const x = k % n, y = Math.floor(k / n), out = []; if (x > 0) out.push(k - 1); if (x < n - 1) out.push(k + 1); if (y > 0) out.push(k - n); if (y < n - 1) out.push(k + n); return out; };
function trailCount(n, numbers, limit = 2) {
  const N = n * n, last = Math.max(...numbers.values()), want = new Int8Array(N);
  let start = -1, end = -1;
  for (const [k, v] of numbers) { want[k] = v; if (v === 1) start = k; if (v === last) end = k; }
  const seen = new Uint8Array(N), adj = Array.from({ length: N }, (_, k) => gridNbrs(k, n));
  let found = 0, steps = 0;
  const connected = (head, count) => {
    const stack = [head], mark = new Uint8Array(N); mark[head] = 1; let reach = 0;
    while (stack.length) { const k = stack.pop(); for (const j of adj[k]) if (!seen[j] && !mark[j]) { mark[j] = 1; reach++; stack.push(j); } }
    return reach === N - count;
  };
  const go = (head, count, next) => {
    if (++steps > 300000) return true;
    if (count === N) { if (head === end) found++; return found >= limit; }
    if (!connected(head, count)) return false;
    let forced = -1; // a square with only one way in has to be next
    for (let k = 0; k < N; k++) {
      if (seen[k] || k === end) continue;
      let free = 0; for (const j of adj[k]) if (!seen[j] || j === head) free++;
      if (free <= 1) { if (!adj[head].includes(k) || forced >= 0) return false; forced = k; }
    }
    for (const j of forced >= 0 ? [forced] : adj[head]) {
      if (seen[j] || (want[j] && want[j] !== next) || (j === end && count + 1 !== N)) continue;
      seen[j] = 1;
      if (go(j, count + 1, want[j] ? next + 1 : next)) return true;
      seen[j] = 0;
    }
    return false;
  };
  seen[start] = 1; go(start, 1, 2);
  return steps > 300000 ? limit : found;
}
function trailPuzzle(r, n, keep) {
  for (let attempt = 0; attempt < 200; attempt++) {
    // a random path through every square (always step to the square with fewest ways on)
    const seen = new Uint8Array(n * n), path = [Math.floor(r() * n * n)];
    seen[path[0]] = 1;
    while (path.length < n * n) {
      const opts = shuffle(r, gridNbrs(path.at(-1), n).filter(k => !seen[k]));
      if (!opts.length) break;
      const deg = k => gridNbrs(k, n).filter(j => !seen[j]).length;
      opts.sort((a, b) => deg(a) - deg(b));
      seen[opts[0]] = 1; path.push(opts[0]);
    }
    if (path.length < n * n) continue;
    // a number every three steps (every two if that isn't enough), then numbers come off
    // while the answer stays the only one
    const numbersOf = ms => new Map(ms.map((i, k) => [path[i], k + 1]));
    const every = gap => { const ms = []; for (let i = 0; i < path.length; i += gap) ms.push(i); if (ms.at(-1) !== path.length - 1) ms.push(path.length - 1); return ms; };
    let marks = every(3);
    if (trailCount(n, numbersOf(marks)) !== 1) marks = every(2);
    if (trailCount(n, numbersOf(marks)) !== 1) continue;
    for (const i of shuffle(r, marks.slice(1, -1))) {
      if (marks.length <= keep) break;
      const fewer = marks.filter(m => m !== i);
      if (trailCount(n, numbersOf(fewer)) === 1) marks = fewer;
    }
    return { n, path, numbers: [...numbersOf(marks)] };
  }
  throw new Error("no trail puzzle");
}

// ---------- No Vowels ----------
const plain = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const VOWEL_SOURCES = [
  { kind: "Film", pool: () => D.FILMS.map(f => f.title) },
  { kind: "Country", pool: () => D.COUNTRIES.map(c => c.name) },
  { kind: "Capital city", pool: () => D.COUNTRIES.filter(c => c.capital && !c.name.includes(c.capital)).map(c => c.capital) },
  { kind: "Book", pool: () => D.BOOKS.map(b => b.title) },
  { kind: "Album", pool: () => ALBUMS.map(a => a.title) },
  { kind: "Video game", pool: () => D.VIDEO_GAMES.map(g => g.title) },
  { kind: "Song", pool: () => D.SONGS.map(s => s.answer) },
  { kind: "Element", pool: () => D.ELEMENTS.map(e => e.name) }
];
const consonants = s => plain(s).toUpperCase().replace(/[^A-Z]/g, "").replace(/[AEIOU]/g, "");
// Sequels are left out: with the vowels gone, "Frozen II" looks just like "Frozen".
const vowelPool = src => [...new Set(src.pool().map(t => t.replace(/\s*\(.*\)\s*$/, "")))].filter(vowelReady);
function vowelReady(t) {
  if (!/^[A-Za-z '&:,.!?-]+$/.test(plain(t)) || /\b(II|III|IV|V|VI|VII|VIII)\b/.test(t)) return false;
  const c = consonants(t).length, letters = plain(t).replace(/[^A-Za-z]/g, "").length;
  return c >= 5 && c <= 15 && letters - c >= 2 && t.split(/\s+/).length <= 5;
}
function vowelText(r, answer) {
  const letters = consonants(answer), out = [];
  for (let k = 0; k < letters.length;) {
    let n = 2 + Math.floor(r() * 3);
    if (letters.length - k - n === 1) n++;
    out.push(letters.slice(k, k + n)); k += n;
  }
  return out.join(" ");
}

const INK = { Red: "#e8384f", Blue: "#2f6bff", Green: "#14a05a", Yellow: "#f2c200", Purple: "#8b5cf6", Orange: "#ff7a00" };

// ---------- procedural sequences for Pattern Pulse ----------
function numberChoices(r, answer, extras) {
  const set = new Set([answer]);
  for (const v of shuffle(r, extras)) { if (set.size === 4) break; if (v > 0 && Number.isInteger(v)) set.add(v); }
  for (let d = 1; set.size < 4; d++) { set.add(answer + d); if (set.size < 4 && answer - d > 0) set.add(answer - d); }
  return shuffle(r, [...set].map(String));
}
const PATTERN_MAKERS = [
  r => { const a = int(r, 2, 30), d = int(r, 3, 13); const s = [0, 1, 2, 3, 4].map(k => a + d * k); const ans = a + d * 5;
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [ans + d, ans - 1, ans + 1, ans - d + 2]), explanation: `Add ${d} each time.` }; },
  r => { const a = int(r, 1, 6), m = int(r, 2, 3); const s = [0, 1, 2, 3].map(k => a * m ** k); const ans = a * m ** 4;
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [s[3] * 2 + a, ans + m, ans - s[3], s[3] + (s[3] - s[2])]), explanation: `Multiply by ${m} each time.` }; },
  r => { const a = int(r, 1, 9), d = int(r, 1, 4); const s = [a]; for (let k = 1; k < 5; k++) s.push(s[k - 1] + d * k); const ans = s[4] + d * 5;
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [s[4] + d * 4, ans + d, ans + 1, ans - 2]), explanation: `The gap grows by ${d} each step.` }; },
  r => { const c = int(r, 0, 6), start = int(r, 1, 4); const s = [0, 1, 2, 3, 4].map(k => (start + k) ** 2 + c); const ans = (start + 5) ** 2 + c;
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [ans + 2, ans - 2, s[4] + (s[4] - s[3]), ans + 1]), explanation: c ? `Square numbers plus ${c}.` : "Square numbers." }; },
  r => { const a = int(r, 1, 5), b = int(r, 2, 6); const s = [a, b]; for (let k = 2; k < 6; k++) s.push(s[k - 1] + s[k - 2]); const ans = s[4] + s[5];
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [ans + 1, s[5] * 2, ans - s[3], ans - 1]), explanation: "Each term is the sum of the two before it." }; },
  r => { const a = int(r, 2, 9), up = int(r, 5, 12), down = int(r, 1, up - 2); const s = [a]; for (let k = 1; k < 6; k++) s.push(k % 2 ? s[k - 1] + up : s[k - 1] - down); const ans = s[5] - down;
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [s[5] + up, ans + 1, s[5] - up, ans - 1]), explanation: `Add ${up}, then take away ${down}, again and again.` }; },
  r => { const a = int(r, 1, 4); const s = [a]; for (let k = 1; k < 5; k++) s.push(s[k - 1] * 2 + 1); const ans = s[4] * 2 + 1;
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [s[4] * 2, ans + 2, s[4] * 2 - 1, ans + 1]), explanation: "Double it and add one." }; },
  r => { const step = int(r, 2, 4), start = int(r, 0, 25 - step * 5); const L = k => String.fromCharCode(65 + start + step * k);
    const ans = L(5); const opts = new Set([ans, L(4), String.fromCharCode(ans.charCodeAt(0) + 1), String.fromCharCode(ans.charCodeAt(0) - 1)]);
    return { prompt: "Which letter comes next?", sequence: [0, 1, 2, 3, 4].map(L).concat("?"), answer: ans, choices: shuffle(r, [...opts]), explanation: `Skip forward ${step} letters each time.` }; },
  r => { const start = int(r, 0, 9); const L = k => String.fromCharCode(65 + start + k * (k + 1) / 2);
    const ans = L(5); const opts = new Set([ans, String.fromCharCode(ans.charCodeAt(0) + 1), String.fromCharCode(ans.charCodeAt(0) - 1), String.fromCharCode(ans.charCodeAt(0) - 2)]);
    return { prompt: "Which letter comes next?", sequence: [0, 1, 2, 3, 4].map(L).concat("?"), answer: ans, choices: shuffle(r, [...opts]), explanation: "Move forward 1, 2, 3, 4, then 5 letters." }; },
  r => { const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53]; const k = int(r, 0, primes.length - 6); const s = primes.slice(k, k + 5); const ans = primes[k + 5];
    return { prompt: "What comes next?", sequence: [...s.map(String), "?"], answer: String(ans), choices: numberChoices(r, ans, [ans + 1, ans - 1, ans + 2, s[4] + 2]).map(String), explanation: "Prime numbers in order." }; }
];

// =================== engines ===================
const hud = stats => `<div class="hud">${stats.map(([label, value, key]) => `<div><b data-hud="${key}">${value}</b><span>${label}</span></div>`).join("")}</div>`;
const CLOCK = `<div class="clock" aria-hidden="true"><i></i><span></span></div>`;
function ticker(host) {
  const bar = $(".clock i", host), label = $(".clock span", host), box = $(".clock", host);
  let last = -1;
  return (left, total) => {
    if (!bar) return;
    bar.style.transform = `scaleX(${left / total})`;
    const s = Math.ceil(left / 1000);
    if (s !== last) { label.textContent = `${s}s`; last = s; if (s <= 3 && s > 0) sfx("tick"); }
    box.classList.toggle("low", left < 4000);
  };
}
const setHud = (host, key, value) => { const el = host.querySelector(`[data-hud="${key}"]`); if (el) el.textContent = value; };

function answerBox(placeholder, withHint = true) {
  return `<form class="answer" autocomplete="off"><div class="answer-field"><input name="guess" type="text" inputmode="text" enterkeyhint="go" autocapitalize="words" spellcheck="false" placeholder="${esc(placeholder)}" aria-label="Your answer"><div class="suggest" role="listbox"></div></div><button class="btn primary" type="submit">Guess</button></form>${withHint ? "" : ""}`;
}
// Wires the text box: live suggestions, auto-accept on an exact match, Enter to guess.
function wireAnswer(host, { pool = [], accept, onGuess }) {
  const form = $(".answer", host), input = $("input", form), list = $(".suggest", form);
  let active = -1;
  const close = () => { list.innerHTML = ""; list.classList.remove("open"); active = -1; };
  const submit = value => { close(); if (!value.trim()) return; onGuess(value); };
  input.addEventListener("input", () => {
    if (accept(input.value) === "exact") { submit(input.value); return; }
    const found = pool.length ? suggestions(input.value, pool) : [];
    list.innerHTML = found.map((s, i) => `<button type="button" role="option" data-v="${esc(s)}" id="sg${i}">${esc(s)}</button>`).join("");
    list.classList.toggle("open", found.length > 0); active = -1;
  });
  input.addEventListener("keydown", e => {
    const options = $$("button", list);
    if (!options.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      options.forEach((o, i) => o.classList.toggle("active", i === active));
    } else if (e.key === "Enter" && active >= 0) { e.preventDefault(); submit(options[active].dataset.v); }
    else if (e.key === "Escape") close();
  });
  list.addEventListener("pointerdown", e => { const b = e.target.closest("button"); if (b) { e.preventDefault(); submit(b.dataset.v); } });
  form.addEventListener("submit", e => { e.preventDefault(); submit(input.value); });
  return { input, clear() { input.value = ""; close(); }, focus() { if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true }); } };
}

export const ENGINES = {
  duel(host, p, api) {
    let i = 0, total = 0, clock = null, busy = false; const lines = [];
    const per = 100 / p.rounds.length, limit = (p.seconds || 10) * 1000;
    api.answers = () => p.rounds.map(x => { const w = x.items[0].value > x.items[1].value ? x.items[0] : x.items[1]; return `${x.prompt} ${w.label} (${w.display})`; });
    const draw = () => {
      if (i >= p.rounds.length) return api.finish(total, lines);
      const round = p.rounds[i];
      host.innerHTML = `${hud([["Round", `${i + 1}/${p.rounds.length}`, "round"], ["Points", Math.round(total), "pts"]])}${CLOCK}
        <div class="duel"><h3 class="ask">${esc(round.prompt)}</h3><div class="duel-row">${round.items.map((it, k) => `
          <button class="duel-card" type="button" data-k="${k}"><span class="key-hint">${k ? "→" : "←"}</span>${it.img ? `<img src="${esc(it.img)}" alt="" draggable="false">` : ""}
          <strong>${esc(it.label)}</strong>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}<span class="duel-val">?</span></button>${k === 0 ? `<span class="vs">VS</span>` : ""}`).join("")}
        </div></div>`;
      busy = false;
      clock = timer(limit, { onTick: ticker(host), onEnd: () => choose(-1) });
      $$(".duel-card", host).forEach(b => b.addEventListener("click", () => choose(+b.dataset.k)));
    };
    const choose = k => {
      if (busy) return; busy = true; clock.stop();
      const round = p.rounds[i], best = round.items[0].value > round.items[1].value ? 0 : 1, good = k === best;
      const pts = good ? speedPoints(per, clock.elapsed(), limit) : 0; total += pts;
      $$(".duel-card", host).forEach((card, idx) => {
        card.disabled = true; card.querySelector(".duel-val").textContent = round.items[idx].display;
        card.classList.add(idx === best ? "win" : "lose"); if (idx === k) card.classList.add(good ? "good" : "bad");
      });
      setHud(host, "pts", Math.round(total));
      api.feedback(good, good ? `+${Math.round(pts)}` : k < 0 ? "Too slow!" : "Nope");
      const w = round.items[best], l = round.items[1 - best];
      lines.push(`${good ? "✓" : "✗"} ${w.label} ${w.display} · ${l.label} ${l.display}`);
      api.later(() => { i++; draw(); }, 1250);
    };
    api.onKey = e => { if (e.key === "ArrowLeft" || e.key === "1") choose(0); if (e.key === "ArrowRight" || e.key === "2") choose(1); };
    draw();
    return () => clock?.stop();
  },

  sprint(host, p, api) {
    let idx = 0, score = 0, correct = 0, combo = 0, bestCombo = 0, lockUntil = 0, ended = false; const misses = [];
    api.answers = () => [`You had ${p.seconds} seconds — answers appear after each pick.`];
    host.innerHTML = `${hud([["Score", 0, "score"], ["Correct", 0, "correct"], ["Combo", "–", "combo"]])}${CLOCK}
      <div class="sprint"><p class="ask"></p><div class="sprint-prompt"></div><div class="choices grid2"></div></div>`;
    const ask = $(".ask", host), prompt = $(".sprint-prompt", host), box = $(".choices", host);
    const preload = n => { for (let k = 1; k <= n; k++) { const it = p.items[(idx + k) % p.items.length]; if (it.img) { const im = new Image(); im.src = it.img; } } };
    const show = () => {
      const it = p.items[idx % p.items.length];
      ask.textContent = it.ask || "";
      prompt.className = `sprint-prompt${it.big ? " big" : ""}${it.mono ? " mono" : ""}`;
      prompt.innerHTML = it.colorWord ? `<span class="clash" style="color:${INK[it.ink]}">${esc(it.colorWord.toUpperCase())}</span>`
        : `${it.img ? `<img src="${esc(it.img)}" alt="${it.text ? "" : "Flag to identify"}" draggable="false">` : ""}${it.text ? `<strong>${esc(it.text)}</strong>` : ""}`;
      box.innerHTML = it.choices.map((c, k) => `<button class="choice${it.mono ? " mono" : ""}" type="button" data-c="${esc(c)}"><kbd>${k + 1}</kbd>${it.swatches ? `<i class="swatch" style="background:${INK[c]}"></i>` : ""}<span>${esc(c)}</span></button>`).join("");
      $$(".choice", box).forEach(b => b.addEventListener("click", () => choose(b.dataset.c, b)));
      preload(3);
    };
    const end = () => {
      if (ended) return; ended = true; clock.stop();
      api.finish(score, [`${correct} correct · best combo ${bestCombo}`, ...misses.slice(0, 8)]);
    };
    const choose = (value, button) => {
      if (ended || performance.now() < lockUntil) return;
      const it = p.items[idx % p.items.length], good = value === it.answer;
      if (good) {
        correct++; combo++; bestCombo = Math.max(bestCombo, combo);
        const gain = combo >= 3 ? 12 : 8; score = Math.min(100, score + gain);
        sfx(combo >= 3 && combo % 3 === 0 ? "combo" : "good");
        api.feedback(true, combo >= 3 ? `+${gain} 🔥${combo}` : `+${gain}`, true);
      } else {
        combo = 0; sfx("bad"); lockUntil = performance.now() + 650;
        button?.classList.add("bad"); $$(".choice", box).find(b => b.dataset.c === it.answer)?.classList.add("good");
        host.querySelector(".sprint").classList.add("shake"); api.later(() => host.querySelector(".sprint")?.classList.remove("shake"), 400);
        misses.push(`✗ ${it.colorWord ? `${it.ask}: ${it.colorWord} in ${it.ink}` : `${it.ask} ${it.text || "this flag"}`} → ${it.answer}`);
      }
      setHud(host, "score", score); setHud(host, "correct", correct); setHud(host, "combo", combo >= 2 ? `×${combo}` : "–");
      idx++;
      if (score >= 100) return end();
      api.later(show, good ? 90 : 650);
    };
    api.onKey = e => { const n = Number(e.key); if (n >= 1 && n <= 4) { const b = $$(".choice", box)[n - 1]; if (b) choose(b.dataset.c, b); } };
    const clock = timer(p.seconds * 1000, { onTick: ticker(host), onEnd: end });
    show();
    return () => clock.stop();
  },

  sort(host, p, api) {
    let items = [...p.items], done = false;
    const sorted = [...p.items].sort((a, b) => p.asc ? a.value - b.value : b.value - a.value);
    api.answers = () => sorted.map(x => `${x.label} — ${x.display}`);
    host.innerHTML = `${hud([["Items", items.length, "n"], ["Goal", p.asc ? "Oldest on top" : "Biggest on top", "o"]])}${CLOCK}
      <div class="sorter"><h3 class="ask">${esc(p.prompt)}</h3><ol class="sort-list"></ol><button class="btn primary wide" type="button" data-lock>Lock in order</button></div>`;
    const list = $(".sort-list", host);
    const draw = () => {
      list.innerHTML = items.map((it, k) => `<li class="sort-item" data-k="${k}"><span class="grip" aria-hidden="true">⋮⋮</span><span class="sort-text"><strong>${esc(it.label)}</strong>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span>
        <span class="sort-moves"><button type="button" data-up="${k}" aria-label="Move ${esc(it.label)} up" ${k === 0 ? "disabled" : ""}>↑</button><button type="button" data-down="${k}" aria-label="Move ${esc(it.label)} down" ${k === items.length - 1 ? "disabled" : ""}>↓</button></span></li>`).join("");
      $$("[data-up]", list).forEach(b => b.addEventListener("click", () => move(+b.dataset.up, -1)));
      $$("[data-down]", list).forEach(b => b.addEventListener("click", () => move(+b.dataset.down, 1)));
    };
    const move = (k, d) => { const t = k + d; if (done || t < 0 || t >= items.length) return; [items[k], items[t]] = [items[t], items[k]]; sfx("tap"); draw(); list.children[t]?.querySelector(d < 0 ? "[data-up]" : "[data-down]")?.focus({ preventScroll: true }); };
    // Pointer dragging: the row follows the finger and swaps past neighbours' midpoints.
    let drag = null;
    list.addEventListener("pointerdown", e => {
      const li = e.target.closest(".sort-item"); if (!li || done || e.target.closest("button")) return;
      e.preventDefault(); li.setPointerCapture(e.pointerId);
      drag = { li, k: +li.dataset.k, startY: e.clientY, offset: 0 }; li.classList.add("dragging");
    });
    list.addEventListener("pointermove", e => {
      if (!drag) return;
      const dy = e.clientY - drag.startY; drag.li.style.transform = `translateY(${dy}px)`;
      const rows = $$(".sort-item", list), h = drag.li.offsetHeight + 8;
      const target = clamp(drag.k + Math.round(dy / h), 0, items.length - 1);
      rows.forEach((row, k) => {
        if (row === drag.li) return;
        const shift = drag.k < target && k > drag.k && k <= target ? -h : drag.k > target && k < drag.k && k >= target ? h : 0;
        row.style.transform = shift ? `translateY(${shift}px)` : "";
      });
      drag.target = target;
    });
    const drop = () => {
      if (!drag) return;
      const { k, target } = drag; drag = null;
      if (target !== undefined && target !== k) { const [it] = items.splice(k, 1); items.splice(target, 0, it); sfx("drop"); }
      draw();
    };
    list.addEventListener("pointerup", drop); list.addEventListener("pointercancel", drop);
    const lock = () => {
      if (done) return; done = true; clock.stop();
      let good = 0, pairs = 0;
      for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) { pairs++; if (p.asc ? items[a].value < items[b].value : items[a].value > items[b].value) good++; }
      const score = 100 * good / pairs;
      list.innerHTML = items.map((it, k) => `<li class="sort-item ${it === sorted[k] ? "right" : "wrong"}"><span class="grip">${it === sorted[k] ? "✓" : "✗"}</span><span class="sort-text"><strong>${esc(it.label)}</strong>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span><b class="sort-val">${esc(it.display)}</b></li>`).join("");
      $("[data-lock]", host).remove();
      api.feedback(score >= 60, score === 100 ? "Perfect!" : `${good}/${pairs} pairs`);
      api.later(() => api.finish(score, sorted.map((x, k) => `${k + 1}. ${x.label} — ${x.display}`)), 1700);
    };
    $("[data-lock]", host).addEventListener("click", lock);
    const clock = timer((p.seconds || 60) * 1000, { onTick: ticker(host), onEnd: lock });
    draw();
    return () => clock.stop();
  },

  peek(host, p, api) {
    const TILES = 64; const order = shuffle(rng(p.image), [...Array(TILES).keys()]);
    let open = 5, score = 100, misses = 0, hint = false, done = false, auto = null, loaded = false;
    const MAX_MISSES = 5;
    api.answers = () => [p.reveal || p.answer];
    host.innerHTML = `${hud([["Points", score, "pts"], ["Misses left", MAX_MISSES, "miss"], ["Tiles", `${open}/${TILES}`, "tiles"]])}
      <div class="peek ${p.round ? "round" : ""} ${p.square ? "square" : ""}"><img src="${esc(p.image)}" alt="Hidden picture" draggable="false" referrerpolicy="no-referrer">
      <div class="tiles">${Array.from({ length: TILES }, (_, k) => `<i data-t="${k}"></i>`).join("")}</div><div class="peek-wait">Loading picture…</div></div>
      ${answerBox("Type your answer")}<div class="row"><button class="btn" type="button" data-more>Reveal more −6</button><button class="btn" type="button" data-hint>Hint −10</button></div>
      <p class="hint-line" hidden></p><p class="note">Tiles keep opening every few seconds, each costing 2 points. Typos are forgiven.</p>`;
    const tiles = $$(".tiles i", host);
    const paint = () => {
      tiles.forEach(t => t.classList.toggle("open", order.indexOf(+t.dataset.t) < open));
      setHud(host, "pts", Math.round(score)); setHud(host, "tiles", `${open}/${TILES}`); setHud(host, "miss", MAX_MISSES - misses);
    };
    const showHint = (free = false) => { if (hint) return; hint = true; if (!free) score = Math.max(10, score - 10); const h = $(".hint-line", host); h.hidden = false; h.textContent = `Hint: ${p.hint}`; $("[data-hint]", host).disabled = true; paint(); };
    const finish = (pts, good) => {
      if (done) return; done = true; clearInterval(auto); open = TILES; paint();
      api.feedback(good, good ? `+${Math.round(pts)}` : "Out of guesses");
      const lines = [p.reveal || p.answer]; if (p.credit) lines.push(`Photo: Wikipedia / Wikimedia Commons`);
      api.later(() => api.finish(pts, lines, p.credit ? { link: p.credit } : null), 1100);
    };
    const field = wireAnswer(host, { pool: p.options || [], accept: v => judge(v, [p.answer, ...(p.aliases || [])]), onGuess: v => {
      if (done) return;
      const verdict = judge(v, [p.answer, ...(p.aliases || [])]);
      if (verdict !== "none") { sfx("good"); finish(score, true); return; }
      misses++; score = Math.max(10, score - 10); sfx("bad"); api.feedback(false, `Not “${v}”`); field.clear();
      $(".peek", host).classList.add("shake"); api.later(() => $(".peek", host)?.classList.remove("shake"), 400);
      if (misses >= MAX_MISSES) finish(0, false); else paint();
    } });
    $("[data-more]", host).addEventListener("click", () => { if (done) return; open = Math.min(TILES, open + 4); score = Math.max(10, score - 6); sfx("tap"); paint(); });
    $("[data-hint]", host).addEventListener("click", () => { sfx("tap"); showHint(); });
    const start = () => {
      if (loaded) return; loaded = true; $(".peek-wait", host)?.remove();
      auto = setInterval(() => { if (done) return; if (open < TILES) { open++; score = Math.max(20, score - 2); paint(); } }, 3000);
    };
    const img = $(".peek img", host);
    img.addEventListener("load", start, { once: true });
    img.addEventListener("error", () => { $(".peek", host).classList.add("broken"); $(".peek-wait", host).textContent = "The picture didn't load — the hint is free."; showHint(true); loaded = true; }, { once: true });
    if (img.complete && img.naturalWidth) start();
    paint(); field.focus();
    return () => clearInterval(auto);
  },

  clues(host, p, api) {
    let i = 0, shown = 1, misses = 0, hint = false, total = 0, clock = null, done = false; const lines = [];
    const per = 100 / p.rounds.length, LIMIT = 45000;
    api.answers = () => p.rounds.map(x => x.answer);
    const draw = () => {
      if (i >= p.rounds.length) { done = true; return api.finish(total, lines); }
      const it = p.rounds[i]; const clues = it.clues ? (p.ladder ? it.clues.slice(0, shown) : it.clues) : [];
      host.innerHTML = `${hud([["Round", `${i + 1}/${p.rounds.length}`, "round"], ["Points", Math.round(total), "pts"], p.ladder ? ["Clues", `${shown}/3`, "clues"] : ["Misses", misses, "miss"]])}${CLOCK}
        <div class="clue-card"><h3 class="ask">${esc(p.title)}</h3>${it.prompt ? `<blockquote>${esc(it.prompt)}</blockquote>` : ""}
        ${clues.length ? `<ol class="clue-list ${p.showAll ? "links" : ""}">${clues.map((c, k) => `<li class="${k === shown - 1 && p.ladder && k ? "new" : ""}">${esc(c)}</li>`).join("")}</ol>` : ""}
        ${hint && it.hint ? `<p class="hint-line">${esc(it.hint)}</p>` : ""}</div>
        ${answerBox(p.options ? "Start typing…" : "Type your answer")}
        <div class="row">${p.ladder ? `<button class="btn" type="button" data-more ${shown >= 3 ? "disabled" : ""}>Next clue</button>` : it.hint ? `<button class="btn" type="button" data-hint ${hint ? "disabled" : ""}>Hint −8</button>` : ""}<button class="btn ghost" type="button" data-skip>Skip</button></div>`;
      const field = wireAnswer(host, { pool: p.options || [], accept: v => judge(v, [it.answer, ...(it.aliases || [])]), onGuess: guess });
      $("[data-more]", host)?.addEventListener("click", () => { shown = Math.min(3, shown + 1); sfx("tap"); redraw(); });
      $("[data-hint]", host)?.addEventListener("click", () => { hint = true; sfx("tap"); redraw(); });
      $("[data-skip]", host).addEventListener("click", () => next(false));
      field.focus();
    };
    const redraw = () => { const v = $("input", host)?.value || ""; draw(); const inp = $("input", host); if (inp) inp.value = v; };
    const startRound = () => { clock?.stop(); draw(); if (!done) clock = timer(LIMIT, { onTick: (l, t) => ticker(host)(l, t), onEnd: () => next(false, true) }); };
    function guess(v) {
      const it = p.rounds[i];
      if (judge(v, [it.answer, ...(it.aliases || [])]) !== "none") {
        const base = p.ladder ? per * [1, 0.7, 0.45][shown - 1] : per - (hint ? 8 : 0);
        const pts = Math.max(5, base - misses * 3); total += pts; sfx("good"); api.feedback(true, `+${Math.round(pts)}`);
        lines.push(`✓ ${it.answer}`); i++; shown = 1; misses = 0; hint = false; startRound();
      } else {
        misses++; sfx("bad"); api.feedback(false, `Not “${v}”`);
        const inp = $("input", host); inp.value = ""; inp.closest(".answer").classList.add("shake"); api.later(() => inp.closest(".answer")?.classList.remove("shake"), 400);
        setHud(host, "miss", misses);
      }
    }
    function next(good, timedOut = false) {
      const it = p.rounds[i]; lines.push(`✗ ${it.answer}`);
      api.feedback(false, timedOut ? `Time! It was ${it.answer}` : `It was ${it.answer}`, false, 1800);
      i++; shown = 1; misses = 0; hint = false; clock?.stop();
      api.later(startRound, 900);
    }
    startRound();
    return () => clock?.stop();
  },

  yearguess(host, p, api) {
    let i = 0, total = 0, clock = null, busy = false; const lines = [];
    api.answers = () => p.rounds.map(x => `${x.label} — ${x.year}`);
    const draw = () => {
      if (i >= p.rounds.length) return api.finish(total, lines);
      const it = p.rounds[i]; let value = Math.round((it.min + it.max) / 2); busy = false;
      host.innerHTML = `${hud([["Round", `${i + 1}/${p.rounds.length}`, "round"], ["Points", Math.round(total), "pts"]])}${CLOCK}
        <div class="year-card"><span class="kind">${esc(it.kind)}</span><h3>${esc(it.label)}</h3>
        <output class="year-out">${value}</output><input class="year-range" type="range" min="${it.min}" max="${it.max}" value="${value}" aria-label="Year">
        <div class="year-scale"><span>${it.min}</span><span>${it.max}</span></div>
        <div class="row center"><button class="btn" type="button" data-d="-10">−10</button><button class="btn" type="button" data-d="-1">−1</button><button class="btn" type="button" data-d="1">+1</button><button class="btn" type="button" data-d="10">+10</button></div>
        <button class="btn primary wide" type="button" data-lock>Lock in ${value}</button><p class="year-result" aria-live="polite"></p></div>`;
      const out = $(".year-out", host), range = $(".year-range", host), lockBtn = $("[data-lock]", host);
      const set = v => { value = clamp(v, it.min, it.max); range.value = value; out.textContent = value; lockBtn.textContent = `Lock in ${value}`; };
      range.addEventListener("input", () => set(+range.value));
      $$("[data-d]", host).forEach(b => b.addEventListener("click", () => { set(value + +b.dataset.d); sfx("tap"); }));
      const lock = () => {
        if (busy) return; busy = true; clock.stop();
        const off = Math.abs(value - it.year), pts = Math.max(0, 20 - off * 2); total += pts;
        $(".year-result", host).innerHTML = `It was <b>${it.year}</b> — ${off === 0 ? "spot on!" : `${off} year${off > 1 ? "s" : ""} off`}`;
        $$("button", host).forEach(b => { b.disabled = true; }); range.disabled = true;
        out.classList.add(off <= 2 ? "good" : off <= 6 ? "ok" : "bad");
        api.feedback(off <= 5, off === 0 ? "+20 Bullseye!" : `+${pts}`); sfx(off <= 5 ? "good" : "bad");
        lines.push(`${off <= 2 ? "✓" : off <= 6 ? "≈" : "✗"} ${it.label}: ${it.year} (you said ${value})`);
        api.later(() => { i++; draw(); }, 1700);
      };
      lockBtn.addEventListener("click", lock);
      api.onKey = e => { if (e.target === range) return; if (e.key === "ArrowLeft") set(value - 1); if (e.key === "ArrowRight") set(value + 1); if (e.key === "ArrowDown") set(value - 10); if (e.key === "ArrowUp") set(value + 10); if (e.key === "Enter") lock(); };
      clock = timer(25000, { onTick: ticker(host), onEnd: lock });
    };
    draw();
    return () => clock?.stop();
  },

  target(host, p, api) {
    let i = 0, total = 0, clock = null; const lines = [];
    const shares = [33, 33, 34];
    api.answers = () => p.rounds.map(x => `Target ${x.target} from ${x.nums.join(", ")}`);
    const playRound = () => {
      if (i >= p.rounds.length) return api.finish(total, lines);
      const round = p.rounds[i]; let tiles = round.nums.map((v, k) => ({ id: k, v })), nextId = 100, pickA = null, op = null, history = [], best = null, busy = false, steps = [];
      const closest = () => tiles.reduce((b, t) => Math.abs(t.v - round.target) < Math.abs(b.v - round.target) ? t : b, tiles[0]);
      const draw = msg => {
        const near = closest(); best = !best || Math.abs(near.v - round.target) < Math.abs(best - round.target) ? near.v : best;
        host.innerHTML = `${hud([["Round", `${i + 1}/3`, "round"], ["Points", Math.round(total), "pts"], ["Closest", best, "best"]])}${CLOCK}
          <div class="target-card"><span class="kind">Make</span><div class="target-num">${round.target}</div>
          <div class="tiles-row">${tiles.map(t => `<button type="button" class="num ${pickA?.id === t.id ? "sel" : ""}" data-id="${t.id}">${t.v}</button>`).join("")}</div>
          <div class="ops">${["+", "−", "×", "÷"].map(o => `<button type="button" class="op ${op === o ? "sel" : ""}" data-op="${o}" ${pickA ? "" : "disabled"}>${o}</button>`).join("")}</div>
          <p class="steps">${steps.length ? steps.map(esc).join(" · ") : "Tap a number, an operation, then another number."}</p>
          ${msg ? `<p class="hint-line">${esc(msg)}</p>` : ""}
          <div class="row center"><button class="btn" type="button" data-undo ${history.length ? "" : "disabled"}>Undo</button><button class="btn" type="button" data-reset ${history.length ? "" : "disabled"}>Reset</button><button class="btn primary" type="button" data-lock>Lock in ${best}</button></div></div>`;
        $$(".num", host).forEach(b => b.addEventListener("click", () => tapNum(+b.dataset.id)));
        $$(".op", host).forEach(b => b.addEventListener("click", () => { if (!pickA) return; op = b.dataset.op; sfx("tap"); draw(); }));
        $("[data-undo]", host).addEventListener("click", () => { const h = history.pop(); if (h) { tiles = h.tiles; steps = h.steps; pickA = null; op = null; draw(); } });
        $("[data-reset]", host).addEventListener("click", () => { if (history.length) { tiles = history[0].tiles; steps = []; history = []; pickA = null; op = null; draw(); } });
        $("[data-lock]", host).addEventListener("click", lock);
      };
      const tapNum = id => {
        if (busy) return; const t = tiles.find(x => x.id === id);
        if (!pickA || !op) { pickA = pickA?.id === id ? null : t; op = null; sfx("tap"); return draw(); }
        if (t.id === pickA.id) return;
        const a = pickA.v, b = t.v; let v = null, msg = "";
        if (op === "+") v = a + b; else if (op === "×") v = a * b;
        else if (op === "−") { v = a - b; if (v <= 0) msg = "Results must stay above zero."; }
        else if (op === "÷") { if (a % b === 0) v = a / b; else msg = "Only whole-number division."; }
        if (msg || v === null) { sfx("bad"); op = null; return draw(msg); }
        history.push({ tiles: tiles.map(x => ({ ...x })), steps: [...steps] });
        steps.push(`${a} ${op} ${b} = ${v}`);
        tiles = tiles.filter(x => x.id !== pickA.id && x.id !== t.id); tiles.push({ id: nextId++, v });
        pickA = null; op = null; sfx("drop");
        if (v === round.target) { draw(); return lock(); }
        draw();
      };
      const lock = () => {
        if (busy) return; busy = true; clock.stop();
        const off = Math.abs(best - round.target);
        const share = shares[i]; const pts = off === 0 ? share : off <= 2 ? share * 0.65 : off <= 5 ? share * 0.4 : off <= 10 ? share * 0.2 : 0;
        total += pts; sfx(off === 0 ? "combo" : pts ? "good" : "bad");
        api.feedback(pts > 0, off === 0 ? `Bang on! +${Math.round(pts)}` : `${off} away · +${Math.round(pts)}`);
        lines.push(`${off === 0 ? "✓" : off <= 5 ? "≈" : "✗"} Target ${round.target}: you reached ${best}${steps.length ? ` (${steps.join(", ")})` : ""}`);
        api.later(() => { i++; playRound(); }, 1500);
      };
      draw();
      clock = timer((p.seconds || 75) * 1000, { onTick: (l, t) => ticker(host)(l, t), onEnd: lock });
    };
    playRound();
    return () => clock?.stop();
  },

  memory(host, p, api) {
    let level = 0, total = 0, hits = 0, misses = 0, phase = "show", timeout = null; const lines = [];
    api.answers = () => ["Memory Grid has no fixed answers — the pattern changes each level."];
    const play = () => {
      if (level >= p.levels.length) return api.finish(total, lines);
      const { size, cells } = p.levels[level]; hits = 0; misses = 0; phase = "show";
      const found = new Set();
      host.innerHTML = `${hud([["Level", `${level + 1}/5`, "lvl"], ["Points", Math.round(total), "pts"], ["Tiles", cells.length, "n"]])}
        <div class="memory"><p class="ask">Watch closely…</p><div class="mem-grid" style="--n:${size}">${Array.from({ length: size * size }, (_, k) => `<button type="button" data-c="${k}" class="${cells.includes(k) ? "lit" : ""}" aria-label="Tile ${k + 1}" disabled></button>`).join("")}</div></div>`;
      sfx("tap");
      timeout = api.later(() => {
        phase = "play"; $(".ask", host).textContent = `Tap the ${cells.length} tiles`;
        $$(".mem-grid button", host).forEach(b => { b.classList.remove("lit"); b.disabled = false; b.addEventListener("click", () => tap(+b.dataset.c, b)); });
      }, 1200 + cells.length * 120);
      const tap = (c, b) => {
        if (phase !== "play" || found.has(c) || b.classList.contains("miss")) return;
        if (cells.includes(c)) { found.add(c); hits++; b.classList.add("hit"); sfx("good"); }
        else { misses++; b.classList.add("miss"); sfx("bad"); }
        if (hits === cells.length || misses >= 2) {
          phase = "done";
          const pts = Math.max(0, 20 * hits / cells.length - 5 * misses); total += pts;
          $$(".mem-grid button", host).forEach(x => { x.disabled = true; if (cells.includes(+x.dataset.c) && !found.has(+x.dataset.c)) x.classList.add("missed"); });
          api.feedback(pts >= 15, hits === cells.length && !misses ? "Perfect! +20" : `+${Math.round(pts)}`);
          lines.push(`Level ${level + 1}: ${hits}/${cells.length} tiles${misses ? `, ${misses} wrong` : ""}`);
          timeout = api.later(() => { level++; play(); }, 1200);
        }
      };
    };
    play();
    return () => clearTimeout(timeout);
  },

  cipher(host, p, api) {
    const answer = p.answer.toUpperCase(); const locked = Array(6).fill(false), guess = Array(6).fill(""), dead = new Set();
    let checks = 0, reveals = 0, done = false; const MAX = 5; const history = [];
    api.answers = () => [answer];
    const available = () => Math.max(10, 100 - checks * 15 - reveals * 10);
    const draw = msg => {
      host.innerHTML = `${hud([["Checks left", MAX - checks, "checks"], ["Points", available(), "pts"], ["Reveals", reveals, "rev"]])}
        <div class="cipher"><span class="kind">${esc(p.category)}</span><h3 class="ask">${esc(p.clue)}</h3>
        <div class="slots">${guess.map((g, k) => `<span class="slot ${locked[k] ? "locked" : ""} ${!locked[k] && k === guess.findIndex((x, j) => !x && !locked[j]) ? "cursor" : ""}">${esc(locked[k] ? answer[k] : g)}</span>`).join("")}</div>
        ${history.length ? `<div class="cipher-history">${history.map(h => `<span>${h}</span>`).join("")}</div>` : ""}
        <p class="hint-line" ${msg ? "" : "hidden"}>${esc(msg || "")}</p>
        <div class="keyboard">${["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row, r) => `<div>${r === 2 ? `<button type="button" class="key wide" data-k="Enter">Check</button>` : ""}${[...row].map(c => `<button type="button" class="key ${dead.has(c) ? "dead" : ""} ${locked.some((l, k) => l && answer[k] === c) ? "live" : ""}" data-k="${c}" ${dead.has(c) ? "disabled" : ""}>${c}</button>`).join("")}${r === 2 ? `<button type="button" class="key wide" data-k="Backspace" aria-label="Delete">⌫</button>` : ""}</div>`).join("")}</div>
        <div class="row center"><button class="btn" type="button" data-reveal ${locked.every(Boolean) ? "disabled" : ""}>Reveal a letter −10</button></div></div>`;
      $$(".key", host).forEach(b => b.addEventListener("click", () => press(b.dataset.k)));
      $("[data-reveal]", host).addEventListener("click", reveal);
    };
    const press = k => {
      if (done) return;
      if (k === "Enter") return check();
      if (k === "Backspace") { for (let j = 5; j >= 0; j--) if (!locked[j] && guess[j]) { guess[j] = ""; break; } return draw(); }
      if (/^[A-Z]$/.test(k) && !dead.has(k)) { const j = guess.findIndex((x, n) => !x && !locked[n]); if (j >= 0) { guess[j] = k; sfx("tap"); draw(); } }
    };
    const reveal = () => {
      if (done) return; const j = locked.findIndex(l => !l); if (j < 0) return;
      locked[j] = true; guess[j] = ""; reveals++; sfx("tap");
      if (locked.every(Boolean)) return win(); draw();
    };
    const win = () => { done = true; draw(); sfx("combo"); api.feedback(true, `Cracked! +${available()}`); api.later(() => api.finish(available(), [`The word was ${answer}`, `${checks} check${checks === 1 ? "" : "s"}, ${reveals} reveal${reveals === 1 ? "" : "s"}`]), 1100); };
    const check = () => {
      if (guess.some((g, k) => !g && !locked[k])) return draw("Fill every open slot first.");
      checks++; let row = "";
      guess.forEach((g, k) => {
        if (locked[k]) { row += "🟩"; return; }
        if (g === answer[k]) { locked[k] = true; row += "🟩"; } else { if (!answer.includes(g)) dead.add(g); row += "⬛"; }
      });
      history.push(`${guess.map((g, k) => g || answer[k]).join("")} ${row}`);
      for (let k = 0; k < 6; k++) if (!locked[k]) guess[k] = "";
      if (locked.every(Boolean)) return win();
      if (checks >= MAX) { done = true; draw(); sfx("bad"); api.feedback(false, `It was ${answer}`); api.later(() => api.finish(0, [`The word was ${answer}`]), 1400); return; }
      sfx(row.includes("🟩") ? "good" : "bad"); draw();
    };
    api.onKey = e => { if (e.metaKey || e.ctrlKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z]$/.test(k) || k === "Enter" || k === "Backspace") { e.preventDefault(); press(k); } };
    draw();
    return () => {};
  },

  anagram(host, p, api) {
    let i = 0, total = 0, built = [], hintLen = 0, done = false; const lines = [];
    api.answers = () => p.words.map(w => w.word);
    let tiles = [];
    const load = () => { const w = p.words[i]; tiles = w.letters.map((c, k) => ({ c, k, used: false })); built = []; hintLen = 0; };
    const draw = () => {
      const w = p.words[i];
      host.innerHTML = `${hud([["Word", `${i + 1}/${p.words.length}`, "w"], ["Points", Math.round(total), "pts"], ["Letters", w.word.length, "len"]])}${CLOCK}
        <div class="anagram"><div class="slots">${Array.from({ length: w.word.length }, (_, k) => `<button type="button" class="slot ${k < hintLen ? "locked" : ""}" data-s="${k}">${esc(built[k]?.c || "")}</button>`).join("")}</div>
        <div class="letter-tiles">${tiles.map((t, k) => `<button type="button" class="tile" data-t="${k}" ${t.used ? "disabled" : ""}>${t.c}</button>`).join("")}</div>
        <div class="row center"><button class="btn" type="button" data-shuffle>Shuffle</button><button class="btn" type="button" data-hint ${hintLen >= w.word.length - 1 ? "disabled" : ""}>Hint −5</button><button class="btn ghost" type="button" data-skip>Skip</button></div></div>`;
      $$(".tile", host).forEach(b => b.addEventListener("click", () => add(+b.dataset.t)));
      $$(".slot", host).forEach(b => b.addEventListener("click", () => removeAt(+b.dataset.s)));
      $("[data-shuffle]", host).addEventListener("click", () => { tiles = shuffle(Math.random, tiles); built = built.map(b => tiles.find(t => t === b)); sfx("tap"); draw(); });
      $("[data-hint]", host).addEventListener("click", hintMe);
      $("[data-skip]", host).addEventListener("click", () => nextWord(false));
      const tick = ticker(host); tick(clock?.left?.() ?? p.seconds * 1000, p.seconds * 1000);
    };
    const add = k => { const t = tiles[k]; const w = p.words[i]; if (done || t.used || built.length >= w.word.length) return; t.used = true; built.push(t); sfx("tap"); if (built.length === w.word.length) check(); else draw(); };
    const removeAt = s => { if (done || s < hintLen || s >= built.length) return; built.slice(s).forEach(t => { t.used = false; }); built = built.slice(0, s); draw(); };
    const hintMe = () => {
      const w = p.words[i]; if (hintLen >= w.word.length - 1) return;
      hintLen++; built.forEach(t => { t.used = false; }); built = [];
      for (let k = 0; k < hintLen; k++) { const t = tiles.find(x => !x.used && x.c === w.word[k]); t.used = true; built.push(t); }
      sfx("tap"); draw();
    };
    const check = () => {
      const w = p.words[i];
      if (built.map(t => t.c).join("") === w.word) {
        const pts = Math.max(5, 100 / p.words.length - hintLen * 5); total += pts; sfx("good"); api.feedback(true, `+${Math.round(pts)}`);
        lines.push(`✓ ${w.word}`); nextWord(true);
      } else {
        sfx("bad"); draw(); $(".slots", host).classList.add("shake");
        api.later(() => { built.slice(hintLen).forEach(t => { t.used = false; }); built = built.slice(0, hintLen); draw(); }, 420);
      }
    };
    const nextWord = good => {
      if (!good) { lines.push(`✗ ${p.words[i].word}`); api.feedback(false, `It was ${p.words[i].word}`, false, 1500); }
      i++; if (i >= p.words.length) return end(); load(); draw();
    };
    const end = () => { if (done) return; done = true; clock.stop(); for (let k = i; k < p.words.length; k++) lines.push(`✗ ${p.words[k].word}`); api.finish(total, lines); };
    api.onKey = e => {
      if (e.metaKey || e.ctrlKey) return;
      if (e.key === "Backspace") { e.preventDefault(); if (built.length > hintLen) removeAt(built.length - 1); return; }
      const c = e.key.toUpperCase(); if (!/^[A-Z]$/.test(c)) return;
      const k = tiles.findIndex(t => !t.used && t.c === c); if (k >= 0) add(k);
    };
    const clock = timer(p.seconds * 1000, { onTick: (l, t) => { const bar = $(".clock i", host); if (bar) ticker(host)(l, t); }, onEnd: end });
    load(); draw();
    return () => clock.stop();
  },

  quiz(host, p, api) {
    let i = 0, total = 0, clock = null, busy = false; const lines = [];
    const per = 100 / p.rounds.length, LIMIT = 15000;
    api.answers = () => p.rounds.map(x => `${x.prompt} ${x.sequence ? x.sequence.join(" ") : ""} → ${x.answer}`);
    const draw = () => {
      if (i >= p.rounds.length) return api.finish(total, lines);
      const it = p.rounds[i]; busy = false;
      host.innerHTML = `${hud([["Round", `${i + 1}/${p.rounds.length}`, "round"], ["Points", Math.round(total), "pts"]])}${CLOCK}
        <div class="quiz"><h3 class="ask">${esc(it.prompt)}</h3>${it.sequence ? `<div class="sequence">${it.sequence.map(x => `<span class="${x === "?" ? "q" : ""}">${esc(x)}</span>`).join("")}</div>` : ""}
        <div class="choices grid2">${it.choices.map((c, k) => `<button class="choice" type="button" data-c="${esc(c)}"><kbd>${k + 1}</kbd><span>${esc(c)}</span></button>`).join("")}</div><p class="explain" aria-live="polite"></p></div>`;
      $$(".choice", host).forEach(b => b.addEventListener("click", () => choose(b.dataset.c, b)));
      clock = timer(LIMIT, { onTick: ticker(host), onEnd: () => choose(null, null) });
    };
    const choose = (value, button) => {
      if (busy) return; busy = true; clock.stop();
      const it = p.rounds[i], good = value === it.answer, pts = good ? speedPoints(per, clock.elapsed(), LIMIT) : 0; total += pts;
      $$(".choice", host).forEach(b => { b.disabled = true; if (b.dataset.c === it.answer) b.classList.add("good"); });
      if (!good && button) button.classList.add("bad");
      $(".explain", host).textContent = `${good ? "Yes!" : value === null ? "Time's up." : "Not quite."} ${it.explanation}`;
      sfx(good ? "good" : "bad"); api.feedback(good, good ? `+${Math.round(pts)}` : "Nope"); setHud(host, "pts", Math.round(total));
      lines.push(`${good ? "✓" : "✗"} ${it.answer} — ${it.explanation}`);
      api.later(() => { i++; draw(); }, 1900);
    };
    api.onKey = e => { const n = Number(e.key); if (n >= 1 && n <= 4) { const b = $$(".choice", host)[n - 1]; if (b) choose(b.dataset.c, b); } };
    draw();
    return () => clock?.stop();
  },

  // Border Hop: a chain of neighbouring countries from one country to another.
  hop(host, p, api) {
    const name = iso => COUNTRY_BY_ISO[iso]?.name || iso;
    const toGoal = hopDistances(p.to);
    const chain = [p.from];
    let wrong = 0, hints = 0, done = false, clock = null;
    const best = shortestRoute(p.from, p.to);
    api.answers = () => [`Shortest route: ${best.map(name).join(" → ")}`];
    const last = () => chain.at(-1);
    const chip = (iso, cls = "") => `<li class="hop-stop ${cls}"><img src="${flag(iso, 80)}" alt=""><span>${esc(name(iso))}</span></li>`;
    host.innerHTML = `${hud([["In between", 0, "hops"], ["Fewest", p.best, "best"], ["Wrong", 0, "wrong"]])}${CLOCK}
      <div class="hop"><h3 class="ask">Get from <b>${esc(name(p.from))}</b> to <b>${esc(name(p.to))}</b></h3>
      <ol class="hop-chain" aria-live="polite"></ol>
      ${answerBox("Name a country next door")}
      <div class="row"><button class="btn" type="button" data-undo>Undo</button><button class="btn" type="button" data-hint>Hint −15</button></div>
      <p class="note">Each country must share a land border with the one before it. The shortest route has ${p.best} countr${p.best === 1 ? "y" : "ies"} in between.</p></div>`;
    const list = $(".hop-chain", host);
    const paint = () => {
      list.innerHTML = chain.map((iso, k) => chip(iso, k === 0 ? "start" : "")).join("") + (done ? "" : `<li class="hop-gap" aria-hidden="true">?</li>`) + chip(p.to, done ? "goal reached" : "goal");
      setHud(host, "hops", chain.length - 1); setHud(host, "wrong", wrong);
      $("[data-undo]", host).disabled = done || chain.length < 2;
    };
    const resolve = text => {
      let close = null;
      for (const c of D.COUNTRIES) {
        const v = judge(text, [c.name, ...aliasesFor(c.name)]);
        if (v === "exact") return c.iso;
        if (v === "close" && !close) close = c.iso;
      }
      return close;
    };
    const end = (score, reached) => {
      if (done) return; done = true; clock?.stop(); paint();
      const mine = [...chain, ...(reached ? [p.to] : [])];
      const lines = [`Your route: ${mine.map(name).join(" → ")}`, `Shortest: ${best.map(name).join(" → ")}`];
      if (wrong) lines.push(`${wrong} wrong turn${wrong === 1 ? "" : "s"}`);
      api.later(() => api.finish(score, lines), 1300);
    };
    const arrive = () => {
      const extra = chain.length - 1 - p.best;
      const score = Math.max(15, 100 - extra * 12 - wrong * 6 - hints * 15);
      sfx("win"); api.feedback(true, extra ? `Made it! +${score}` : `Shortest route! +${score}`, true, 1400);
      end(score, true);
    };
    const step = iso => {
      chain.push(iso); sfx("drop");
      if ((BORDERS[iso] || []).includes(p.to)) { paint(); return arrive(); }
      paint();
    };
    const field = wireAnswer(host, { pool: D.COUNTRIES.map(c => c.name), accept: () => "none", onGuess: v => {
      if (done) return;
      const iso = resolve(v); field.clear();
      if (!iso) { sfx("bad"); return api.feedback(false, `“${v}” isn't a country we know`); }
      if (iso === p.to) { sfx("bad"); return api.feedback(false, `${name(iso)} doesn't border ${name(last())}`); }
      if (chain.includes(iso)) { sfx("bad"); return api.feedback(false, `${name(iso)} is already on your route`); }
      if (!(BORDERS[last()] || []).includes(iso)) {
        wrong++; sfx("bad"); paint();
        $(".answer", host).classList.add("shake"); api.later(() => $(".answer", host)?.classList.remove("shake"), 400);
        return api.feedback(false, `${name(iso)} doesn't border ${name(last())}`, false, 1400);
      }
      step(iso);
    } });
    $("[data-undo]", host).addEventListener("click", () => { if (!done && chain.length > 1) { chain.pop(); sfx("tap"); paint(); field.focus(); } });
    $("[data-hint]", host).addEventListener("click", () => {
      if (done) return;
      const options = (BORDERS[last()] || []).filter(n => !chain.includes(n) && toGoal[n] === toGoal[last()] - 1);
      if (!options.length) return api.feedback(false, "Undo a step: there's no way on from here");
      hints++; api.feedback(true, `Try ${name(options[0])}`); step(options[0]);
    });
    clock = timer((p.seconds || 150) * 1000, { onTick: ticker(host), onEnd: () => {
      // out of time: a little credit for getting closer
      const start = toGoal[p.from], now = toGoal[last()] ?? start;
      const score = Math.max(0, Math.round(30 * (start - now) / start) - wrong * 3);
      api.feedback(false, "Time's up!", true, 1400); end(score, false);
    } });
    paint(); field.focus();
    return () => clock?.stop();
  },

  // Pin Drop: tap a blank world map where each city is.
  pindrop(host, p, api) {
    let i = 0, total = 0, clock = null, busy = false, alive = true, map = null; const lines = [];
    api.answers = () => p.rounds.map(x => `${x.n}, ${x.country}`);
    const play = () => {
      if (i >= p.rounds.length) return api.finish(total, lines);
      const it = p.rounds[i], base = toXY(it.lat, it.lon);
      // zoom to the country's continent; if the city sits near its edge (Edirne, Vladivostok), use any
      // continent frame that holds it comfortably, and only then the whole world
      const at = v => ({ x: base.x < v[0] ? base.x + MAP_W : base.x, y: base.y });
      const holds = v => { const q = at(v); return q.x > v[0] + v[2] * 0.06 && q.x < v[0] + v[2] * 0.94 && q.y > v[1] + v[3] * 0.06 && q.y < v[1] + v[3] * 0.94; };
      const home = VIEWS[COUNTRY_BY_ISO[it.iso]?.continent];
      const view = home && holds(home) ? home : Object.values(VIEWS).filter(holds).sort((a, b) => a[2] - b[2])[0] || VIEWS.World;
      const spot = at(view), wraps = view[0] + view[2] > MAP_W;
      let pin = null; busy = false;
      host.innerHTML = `${hud([["Round", `${i + 1}/${p.rounds.length}`, "round"], ["Points", Math.round(total), "pts"]])}${CLOCK}
        <div class="pin-card"><h3 class="ask">Where is <b>${esc(it.n)}</b>, ${esc(it.country)}?</h3>
        <div class="pin-map"><svg viewBox="${view.join(" ")}" role="img" aria-label="Blank map: tap where ${esc(it.n)} is"><rect class="pin-sea" x="-20" y="-20" width="2040" height="440"/><path class="pin-land" id="pin-land" d="${map.d}"/>${wraps ? `<use href="#pin-land" x="${MAP_W}"/>` : ""}<g class="pin-marks"></g></svg></div>
        <button class="btn primary wide" type="button" data-lock disabled>Tap the map to drop your pin</button><p class="pin-result" aria-live="polite"></p></div>`;
      const svg = $("svg", host), marks = $(".pin-marks", host), lockBtn = $("[data-lock]", host);
      const unit = view[2] / 1000; // marks keep the same size at every zoom
      svg.addEventListener("click", e => {
        if (busy) return;
        const ctm = svg.getScreenCTM(); if (!ctm) return;
        const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
        pin = { x: pt.x, y: pt.y };
        marks.innerHTML = pinMark(pin.x, pin.y, unit, "mine");
        lockBtn.disabled = false; lockBtn.textContent = "Lock in my pin"; sfx("tap");
      });
      const lock = () => {
        if (busy) return; busy = true; clock.stop();
        const real = spot;
        let km = null, pts = 0;
        if (pin) {
          const g = toLatLon(pin.x, pin.y);
          km = Math.round(haversine(g.lat, g.lon, it.lat, it.lon));
          pts = km <= 75 ? 20 : 20 * Math.exp(-(km - 75) / 700); // about 10 points at 560 km, 5 at 1,050 km
        }
        total += pts;
        marks.innerHTML = `${pin ? `<line x1="${pin.x}" y1="${pin.y}" x2="${real.x}" y2="${real.y}" class="pin-line" stroke-width="${2.2 * unit}" stroke-dasharray="${6 * unit} ${5 * unit}"/>${pinMark(pin.x, pin.y, unit, "mine")}` : ""}
          <g transform="translate(${real.x} ${real.y}) scale(${unit})" class="pin-real"><circle r="7"/><text y="-13" text-anchor="middle">${esc(it.n)}</text></g>`;
        $$("button", host).forEach(b => { b.disabled = true; });
        lockBtn.textContent = i + 1 < p.rounds.length ? "Next city coming up…" : "That's all five";
        $(".pin-result", host).innerHTML = km === null ? `No pin dropped. ${esc(it.n)} is marked.` : `<b>${km.toLocaleString("en-IE")} km</b> away${km <= 75 ? " — spot on!" : ""}`;
        sfx(pts >= 12 ? "good" : "bad"); api.feedback(pts >= 12, km === null ? "No pin" : `+${Math.round(pts)}`);
        lines.push(`${pts >= 14 ? "✓" : pts >= 6 ? "≈" : "✗"} ${it.n}, ${it.country}: ${km === null ? "no pin" : `${km.toLocaleString("en-IE")} km off`}`);
        api.later(() => { i++; play(); }, 2000);
      };
      lockBtn.addEventListener("click", () => pin && lock());
      api.onKey = e => { if (e.key === "Enter" && pin) lock(); };
      clock = timer((p.seconds || 20) * 1000, { onTick: ticker(host), onEnd: lock });
    };
    host.innerHTML = `<p class="loading-line">Unrolling the map…</p>`;
    worldMap().then(m => { if (!alive) return; map = m; play(); })
      .catch(() => { if (alive) host.innerHTML = `<p class="loading-line">The map didn't load. Check your connection, then close and reopen the game.</p>`; });
    return () => { alive = false; clock?.stop(); };
  },

  // Grid Lock: a 6×6 number puzzle.
  sudoku(host, p, api) {
    const given = [...p.grid].map(Number), sol = [...p.solution].map(Number);
    const cells = given.slice(), blanks = given.filter(v => !v).length;
    let sel = given.findIndex(v => !v), mistakes = 0, done = false, clock = null;
    const LIMIT = (p.seconds || 360) * 1000, started = performance.now();
    api.answers = () => [`Solution: ${[0, 1, 2, 3, 4, 5].map(r => sol.slice(r * 6, r * 6 + 6).join("")).join(" / ")}`];
    host.innerHTML = `${hud([["Mistakes", "0/5", "miss"], ["Left", blanks, "left"], ["Time", "0:00", "time"]])}
      <div class="grid6-wrap"><div class="grid6" role="group" aria-label="Number grid">${cells.map((v, k) => `<button type="button" class="g6 ${given[k] ? "given" : ""} c${k % 6} r${Math.floor(k / 6)}" data-k="${k}" aria-label="Row ${Math.floor(k / 6) + 1}, column ${k % 6 + 1}">${v || ""}</button>`).join("")}</div>
      <div class="pad6">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="btn" data-n="${n}">${n}</button>`).join("")}</div>
      <p class="note">Fill the grid so every row, column and 2×3 box has 1 to 6 once each. Wrong numbers cost points.</p></div>`;
    const btns = $$(".g6", host);
    const box = k => Math.floor(Math.floor(k / 6) / 2) * 2 + Math.floor((k % 6) / 3);
    const paint = () => {
      const sv = cells[sel];
      btns.forEach((b, k) => {
        b.textContent = cells[k] || "";
        b.classList.toggle("sel", k === sel);
        b.classList.toggle("peer", k !== sel && (Math.floor(k / 6) === Math.floor(sel / 6) || k % 6 === sel % 6 || box(k) === box(sel)));
        b.classList.toggle("same", Boolean(sv) && cells[k] === sv && k !== sel);
      });
      setHud(host, "left", cells.filter(v => !v).length); setHud(host, "miss", `${mistakes}/5`);
    };
    const end = (score, solved) => {
      if (done) return; done = true; clearInterval(clock);
      const secs = Math.round((performance.now() - started) / 1000);
      api.feedback(solved, solved ? `Solved! +${score}` : "Out of time", true, 1400);
      api.later(() => api.finish(score, [`${solved ? "Solved" : "Unsolved"} in ${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s with ${mistakes} mistake${mistakes === 1 ? "" : "s"}`]), 1200);
    };
    const enter = n => {
      if (done || sel < 0 || given[sel] || cells[sel]) return;
      if (n === sol[sel]) {
        cells[sel] = n; sfx("drop"); btns[sel].classList.add("placed"); paint();
        if (cells.every(Boolean)) {
          sfx("win");
          const secs = (performance.now() - started) / 1000;
          end(Math.max(20, Math.round(100 - mistakes * 8 - Math.max(0, secs - 120) / 4)), true);
        }
      } else {
        mistakes++; sfx("bad"); const b = btns[sel];
        b.textContent = n; b.classList.add("wrong"); api.later(() => { b.classList.remove("wrong"); paint(); }, 600);
        api.feedback(false, `${n} doesn't go there`); setHud(host, "miss", `${mistakes}/5`);
        if (mistakes >= 5) {
          const filled = cells.filter((v, k) => v && !given[k]).length;
          end(Math.round(40 * filled / blanks), false);
        }
      }
    };
    btns.forEach(b => b.addEventListener("click", () => { sel = +b.dataset.k; sfx("tap"); paint(); }));
    $$("[data-n]", host).forEach(b => b.addEventListener("click", () => enter(+b.dataset.n)));
    api.onKey = e => {
      const n = Number(e.key);
      if (n >= 1 && n <= 6) return enter(n);
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 }[e.key];
      if (move) { e.preventDefault(); sel = (sel + move + 36) % 36; paint(); }
    };
    clock = setInterval(() => {
      const ms = performance.now() - started, s = Math.floor(ms / 1000);
      setHud(host, "time", `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
      if (ms >= LIMIT) { const filled = cells.filter((v, k) => v && !given[k]).length; end(Math.round(40 * filled / blanks) , false); }
    }, 250);
    paint();
    return () => clearInterval(clock);
  },

  // No Vowels: names with the vowels taken out and the gaps moved.
  vowels(host, p, api) {
    let i = 0, total = 0, clock = null, hint = false, busy = false; const lines = [];
    const per = 100 / p.rounds.length, LIMIT = 25000;
    api.answers = () => p.rounds.map(x => `${x.kind}: ${x.answer}`);
    const play = () => {
      clock?.stop();
      if (i >= p.rounds.length) return api.finish(total, lines);
      const it = p.rounds[i]; hint = false; busy = false;
      host.innerHTML = `${hud([["Round", `${i + 1}/${p.rounds.length}`, "round"], ["Points", Math.round(total), "pts"]])}${CLOCK}
        <div class="vowel-card"><span class="kind">${esc(it.kind)}</span><p class="vowel-text" aria-label="Letters: ${esc(it.text)}">${it.text.split(" ").map(w => `<span>${esc(w)}</span>`).join(" ")}</p>
        <p class="hint-line" hidden></p></div>
        ${answerBox("Type the full name", false)}
        <div class="row"><button class="btn" type="button" data-hint>Word lengths −4</button><button class="btn ghost" type="button" data-skip>Skip</button></div>`;
      const field = wireAnswer(host, { pool: [], accept: v => judge(v, [it.answer, ...it.alt]), onGuess: v => {
        if (busy) return;
        if (judge(v, [it.answer, ...it.alt]) !== "none") {
          const pts = Math.max(4, speedPoints(per, clock.elapsed(), LIMIT) - (hint ? 4 : 0)); total += pts;
          sfx("good"); api.feedback(true, `+${Math.round(pts)}`); lines.push(`✓ ${it.answer} (${it.kind})`); i++; play();
        } else {
          sfx("bad"); api.feedback(false, `Not “${v}”`); field.clear();
          $(".answer", host).classList.add("shake"); api.later(() => $(".answer", host)?.classList.remove("shake"), 400);
        }
      } });
      $("[data-hint]", host).addEventListener("click", e => {
        hint = true; e.currentTarget.disabled = true; sfx("tap");
        const h = $(".hint-line", host); h.hidden = false; h.textContent = `Word lengths: ${it.answer.split(/\s+/).map(w => w.replace(/[^A-Za-z0-9]/g, "").length).filter(Boolean).join(", ")}`;
        field.focus();
      });
      $("[data-skip]", host).addEventListener("click", () => !busy && miss(false));
      clock = timer(LIMIT, { onTick: ticker(host), onEnd: () => miss(true) });
      field.focus();
    };
    const miss = timedOut => {
      if (busy) return; busy = true;
      const it = p.rounds[i]; clock?.stop(); lines.push(`✗ ${it.answer} (${it.kind})`);
      sfx("bad"); api.feedback(false, `${timedOut ? "Time! " : ""}It was ${it.answer}`, false, 1700);
      i++; api.later(play, 1100);
    };
    play();
    return () => clock?.stop();
  },
  // Crowns: tap a square for ✕, again for a crown, again to clear. Drag to cross out a run of squares.
  crowns(host, p, api) {
    const n = p.n, N = n * n, marks = Array(N).fill(0); // 0 empty, 1 cross, 2 crown
    let done = false, hints = 0, clock = null;
    const LIMIT = (p.seconds || 300) * 1000, started = performance.now();
    const sol = new Set(p.crowns.map((c, row) => row * n + c));
    api.answers = () => [`Crowns: ${p.crowns.map((c, row) => `row ${row + 1} column ${c + 1}`).join(", ")}`];
    const edge = k => {
      // thick lines between patches (the board's own border covers the outside)
      const x = k % n, y = Math.floor(k / n), g = p.region[k];
      return [y > 0 && p.region[k - n] !== g ? "bt" : "", x < n - 1 && p.region[k + 1] !== g ? "br" : "", y < n - 1 && p.region[k + n] !== g ? "bb" : "", x > 0 && p.region[k - 1] !== g ? "bl" : ""].filter(Boolean).join(" ");
    };
    host.innerHTML = `${hud([["Crowns", `0/${n}`, "placed"], ["Hints", "0", "hints"], ["Time", "0:00", "time"]])}
      <div class="crown-wrap"><div class="crown-board" style="--n:${n}" role="group" aria-label="Crowns board">${marks.map((_, k) => `<button type="button" class="cz g${p.region[k]} ${edge(k)}" data-k="${k}" aria-label="Row ${Math.floor(k / n) + 1}, column ${k % n + 1}: empty"></button>`).join("")}</div>
      <div class="row center"><button class="btn small" type="button" data-hint>Hint −15</button><button class="btn small" type="button" data-clear>Clear</button></div>
      <p class="note">One crown in every row, every column and every colour patch. Crowns can't touch, not even corner to corner. Tap once for ✕, twice for a crown. Drag to cross out squares.</p></div>`;
    const cells = $$(".cz", host), board = $(".crown-board", host);
    const clashes = () => {
      const bad = new Set(), crowns = marks.flatMap((m, k) => m === 2 ? [k] : []);
      for (const a of crowns) for (const b of crowns) {
        if (a >= b) continue;
        const ax = a % n, ay = Math.floor(a / n), bx = b % n, by = Math.floor(b / n);
        if (ax === bx || ay === by || p.region[a] === p.region[b] || (Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1)) { bad.add(a); bad.add(b); }
      }
      return { bad, crowns };
    };
    const paint = () => {
      const { bad, crowns } = clashes();
      cells.forEach((c, k) => {
        c.classList.toggle("x", marks[k] === 1); c.classList.toggle("crown", marks[k] === 2); c.classList.toggle("clash", bad.has(k));
        c.textContent = marks[k] === 2 ? "👑" : marks[k] === 1 ? "✕" : "";
        c.setAttribute("aria-label", `Row ${Math.floor(k / n) + 1}, column ${k % n + 1}: ${["empty", "crossed out", "crown"][marks[k]]}`);
      });
      setHud(host, "placed", `${crowns.length}/${n}`);
      return { bad, crowns };
    };
    const secs = () => Math.round((performance.now() - started) / 1000);
    const end = (score, solved) => {
      if (done) return; done = true; clearInterval(clock);
      const t = secs();
      api.feedback(solved, solved ? `Solved! +${score}` : "Out of time", true, 1400);
      api.later(() => api.finish(score, [`${solved ? "Solved" : "Unsolved"} in ${Math.floor(t / 60)}m ${String(t % 60).padStart(2, "0")}s${hints ? ` with ${hints} hint${hints === 1 ? "" : "s"}` : ""}`]), 1200);
    };
    const check = () => {
      const { bad, crowns } = paint();
      if (crowns.length === n && !bad.size) {
        sfx("win"); cells.forEach(c => c.classList.toggle("won", marks[+c.dataset.k] === 2));
        end(Math.max(25, Math.round(100 - Math.max(0, secs() - 60) / 2.4 - hints * 15)), true);
      }
    };
    const set = (k, v) => { if (done || marks[k] === v) return; marks[k] = v; };
    // pointer: a tap cycles the square, a drag crosses out every empty square it passes
    let press = null;
    const cellAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest(".cz"); return el && board.contains(el) ? +el.dataset.k : -1; };
    board.addEventListener("pointerdown", e => {
      const k = cellAt(e); if (k < 0 || done) return;
      e.preventDefault(); press = { k, moved: false, id: e.pointerId };
      board.setPointerCapture?.(e.pointerId);
    });
    board.addEventListener("pointermove", e => {
      if (!press || e.pointerId !== press.id) return;
      const k = cellAt(e);
      if (k < 0 || (k === press.k && !press.moved)) return;
      if (!press.moved) { press.moved = true; if (marks[press.k] === 0) set(press.k, 1); }
      if (marks[k] === 0) { set(k, 1); sfx("tap"); paint(); }
    });
    const release = e => {
      if (!press || e.pointerId !== press.id) return;
      const { k, moved } = press; press = null;
      if (!moved) { set(k, (marks[k] + 1) % 3); sfx(marks[k] === 2 ? "drop" : "tap"); }
      check();
    };
    board.addEventListener("pointerup", release);
    board.addEventListener("pointercancel", () => { press = null; paint(); });
    board.addEventListener("keydown", e => {
      const k = +e.target.dataset?.k; if (Number.isNaN(k)) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); set(k, (marks[k] + 1) % 3); check(); }
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
      if (move) { e.preventDefault(); cells[(k + move + N) % N].focus(); }
    });
    $("[data-hint]", host).addEventListener("click", () => {
      if (done) return;
      const k = [...sol].find(x => marks[x] !== 2);
      if (k === undefined) return;
      // clear anything wrong in its row, then place it
      for (let c = 0; c < n; c++) { const j = Math.floor(k / n) * n + c; if (marks[j] === 2 && !sol.has(j)) marks[j] = 0; }
      marks[k] = 2; hints++; setHud(host, "hints", hints);
      sfx("drop"); cells[k].classList.add("hinted"); check();
    });
    $("[data-clear]", host).addEventListener("click", () => { if (done) return; marks.fill(0); sfx("tap"); paint(); });
    clock = setInterval(() => {
      const ms = performance.now() - started, t = Math.floor(ms / 1000);
      setHud(host, "time", `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`);
      if (ms >= LIMIT) { const right = marks.filter((m, k) => m === 2 && sol.has(k)).length; end(Math.round(40 * right / n), false); }
    }, 250);
    paint();
    return () => clearInterval(clock);
  },
  // Number Trail: drag (or tap square by square) from 1 through every square, meeting the numbers in order.
  trail(host, p, api) {
    const n = p.n, N = n * n, num = new Map(p.numbers), last = Math.max(...num.values());
    const start = [...num].find(([, v]) => v === 1)[0];
    let path = [start], done = false, hints = 0, clock = null;
    const LIMIT = (p.seconds || 240) * 1000, started = performance.now();
    api.answers = () => [`The trail: ${p.path.map(k => num.get(k) ? `[${num.get(k)}]` : "·").join(" ")}`];
    host.innerHTML = `${hud([["Filled", `1/${N}`, "filled"], ["Next", "2", "next"], ["Time", "0:00", "time"]])}
      <div class="trail-wrap"><div class="trail-board" style="--n:${n}" role="group" aria-label="Number Trail board">
        <svg class="trail-line" viewBox="0 0 ${n} ${n}" aria-hidden="true"><polyline points=""/></svg>
        ${Array.from({ length: N }, (_, k) => `<button type="button" class="tz" data-k="${k}" aria-label="Row ${Math.floor(k / n) + 1}, column ${k % n + 1}${num.has(k) ? `, number ${num.get(k)}` : ""}">${num.has(k) ? `<b>${num.get(k)}</b>` : ""}</button>`).join("")}
      </div>
      <div class="row center"><button class="btn small" type="button" data-undo>Undo</button><button class="btn small" type="button" data-hint>Hint −15</button><button class="btn small" type="button" data-clear>Start again</button></div>
      <p class="note">Draw one line from 1 that passes through every square, reaching the numbers in order and finishing on ${last}. Drag, or tap the squares one by one. Go back over your line to undo.</p></div>`;
    const cells = $$(".tz", host), board = $(".trail-board", host), line = $(".trail-line polyline", host);
    const nextNum = () => { let v = 1; for (const k of path) if (num.has(k)) v = num.get(k); return v + 1; };
    const paint = () => {
      const on = new Set(path), head = path.at(-1);
      cells.forEach((c, k) => { c.classList.toggle("on", on.has(k)); c.classList.toggle("head", k === head); });
      line.setAttribute("points", path.map(k => `${k % n + 0.5},${Math.floor(k / n) + 0.5}`).join(" "));
      setHud(host, "filled", `${path.length}/${N}`); setHud(host, "next", nextNum() > last ? "—" : nextNum());
    };
    const secs = () => Math.round((performance.now() - started) / 1000);
    const end = (score, solved) => {
      if (done) return; done = true; clearInterval(clock);
      const t = secs();
      api.feedback(solved, solved ? `Solved! +${score}` : "Out of time", true, 1400);
      api.later(() => api.finish(score, [`${solved ? "Solved" : "Unsolved"} in ${Math.floor(t / 60)}m ${String(t % 60).padStart(2, "0")}s${hints ? ` with ${hints} hint${hints === 1 ? "" : "s"}` : ""}`]), 1200);
    };
    const adjacent = (a, b) => gridNbrs(a, n).includes(b);
    let bumped = -1;
    const bump = (k, why) => { if (bumped === k) return; bumped = k; cells[k].classList.remove("shake"); void cells[k].offsetWidth; cells[k].classList.add("shake"); if (why) api.feedback(false, why); };
    const step = k => {
      if (done || k < 0) return false;
      const at = path.indexOf(k);
      if (at >= 0) { // going back over the line rubs it out
        if (at < path.length - 1) { path = path.slice(0, at + 1); sfx("tap"); paint(); }
        return true;
      }
      if (!adjacent(path.at(-1), k)) return false;
      if (num.has(k) && num.get(k) !== nextNum()) { bump(k, `Get to ${nextNum()} first`); return false; }
      if (num.get(k) === last && path.length + 1 < N) { bump(k, `Fill every square before ${last}`); return false; }
      path.push(k); bumped = -1; sfx(num.has(k) ? "good" : "tap"); paint();
      if (path.length === N) { sfx("win"); board.classList.add("won"); end(Math.max(25, Math.round(100 - Math.max(0, secs() - 45) / 2 - hints * 15)), true); }
      return true;
    };
    // drag: every square the finger passes over is a step (skipped squares are filled in along a straight run)
    let drag = null;
    const cellAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest(".tz"); return el && board.contains(el) ? +el.dataset.k : -1; };
    board.addEventListener("pointerdown", e => {
      const k = cellAt(e); if (k < 0 || done) return;
      e.preventDefault(); board.setPointerCapture?.(e.pointerId);
      drag = { id: e.pointerId, last: k };
      if (path.includes(k)) step(k); else if (!step(k)) bump(k, adjacent(path.at(-1), k) ? "" : "Carry on from the end of your line");
    });
    board.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      const k = cellAt(e);
      if (k < 0 || k === drag.last) return;
      drag.last = k;
      if (path.length > 1 && k === path.at(-2)) { path.pop(); sfx("tap"); paint(); return; }
      step(k);
    });
    const stop = e => { if (drag && e.pointerId === drag.id) drag = null; };
    board.addEventListener("pointerup", stop); board.addEventListener("pointercancel", stop);
    board.addEventListener("keydown", e => {
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
      if (!move) return;
      e.preventDefault();
      const head = path.at(-1), k = head + move;
      if (k < 0 || k >= N || (Math.abs(move) === 1 && Math.floor(k / n) !== Math.floor(head / n))) return;
      if (path.length > 1 && k === path.at(-2)) { path.pop(); paint(); } else step(k);
      cells[path.at(-1)].focus();
    });
    $("[data-undo]", host).addEventListener("click", () => { if (!done && path.length > 1) { path.pop(); sfx("tap"); paint(); } });
    $("[data-clear]", host).addEventListener("click", () => { if (!done) { path = [start]; sfx("tap"); paint(); } });
    $("[data-hint]", host).addEventListener("click", () => {
      if (done) return;
      // keep the part of the line that matches the answer, then draw the next four squares
      let ok = 0; while (ok < path.length && path[ok] === p.path[ok]) ok++;
      path = p.path.slice(0, Math.max(1, ok)); hints++;
      for (let i = 0; i < 4 && path.length < N - 1; i++) path.push(p.path[path.length]);
      sfx("drop"); paint();
    });
    clock = setInterval(() => {
      const ms = performance.now() - started, t = Math.floor(ms / 1000);
      setHud(host, "time", `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`);
      if (ms >= LIMIT) { let ok = 0; while (ok < path.length && path[ok] === p.path[ok]) ok++; end(Math.round(40 * ok / N), false); }
    }, 250);
    paint();
    return () => clearInterval(clock);
  }
};

export const ALL_GAMES = GAMES;
const inPlay = (g, dayNum) => !g.since || dayNum >= dayNumber(g.since);
export const GAME = Object.fromEntries(GAMES.map(g => [g.id, g]));

// The daily lineup: one game from each category, rotating so a category never
// repeats the same game two days running, plus one random "double points" game.
export function lineupFor(key, dayNum) {
  const picks = CATEGORIES.map(cat => {
    // Each category cycles through all its games in a shuffled order. When a new
    // cycle would start with the game that ended the last one, its first two swap
    // (every category has 3+ games, so a cycle's last game never moves).
    const games = GAMES.filter(g => g.cat === cat.id && inPlay(g, dayNum)), len = games.length;
    const raw = cycle => shuffle(rng(`lineup|${cat.id}|${cycle}`), games);
    const cycle = Math.floor(dayNum / len), order = raw(cycle);
    if (order[0] === raw(cycle - 1)[len - 1]) [order[0], order[1]] = [order[1], order[0]];
    return order[dayNum % len].id;
  });
  const r = rng(`order|${key}`);
  const order = shuffle(r, picks);
  return { games: order, star: pick(r, order) };
}

// Daily (and archive) puzzles deal from the deck by appearance number, so the
// same date always gives the same puzzle. Unlimited deals from a random point.
export function puzzleFor(gameId, seed) {
  const g = GAME[gameId], r = rng(`${seed}|${gameId}|v3`);
  const daily = /^\d{4}-\d{2}-\d{2}$/.test(seed);
  const len = GAMES.filter(x => x.cat === g.cat && (!daily || inPlay(x, dayNumber(seed)))).length;
  const n = daily ? Math.floor(dayNumber(seed) / len) : Math.floor(rng(`deal|${seed}`)() * 1e6);
  return g.build(r, dealer(gameId, n));
}
