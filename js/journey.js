// Daily Journey: one country a day, five questions about it, and a road trip
// across its map. Every right answer drives you on; quick answers go further.
import { $, $$, esc, rng, shuffle, dayNumber, addDays, stackNumber, niceDate, sfx, confetti, countUp, timer, speedPoints, norm, randomId } from "./util.js";
import { COUNTRIES } from "./data.js";
import { LANDMARKS } from "./art.js";
import { JOURNEY_COUNTRIES, JOURNEY_FACTS } from "./journey-index.js";
import { deckOrder } from "./games.js";

const W = 1000, H = 720, LIMIT = 20000, STEPS = 5, PER = 100 / STEPS;
const MARK = { g: "🟩", y: "🟨", x: "⬛" };
const NS = "http://www.w3.org/2000/svg";

export const COUNTRY = Object.fromEntries(COUNTRIES.map(c => [c.iso, c]));
const BY_NAME = Object.fromEntries(Object.values(COUNTRY).map(c => [c.name, c]));
const regions = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
const nameOf = iso => COUNTRY[iso]?.name || regions?.of(iso) || iso;
export const flagEmoji = iso => String.fromCodePoint(...[...iso.toUpperCase()].map(ch => 0x1F1A5 + ch.charCodeAt(0)));
const flagUrl = (iso, w = 160) => `https://flagcdn.com/w${w}/${iso.toLowerCase()}.png`;
const commas = n => Math.round(n).toLocaleString("en-IE");

// ---------------- which country, and its map ----------------
export function journeyIso(day) {
  const n = dayNumber(day), size = JOURNEY_COUNTRIES.length;
  return JOURNEY_COUNTRIES[deckOrder("journey", size, Math.floor(n / size))[n % size]];
}
const maps = new Map();
export function loadMap(iso) {
  if (!maps.has(iso)) maps.set(iso, fetch(`data/journey/${iso}.json`).then(r => { if (!r.ok) throw new Error(`map ${r.status}`); return r.json(); }).catch(e => { maps.delete(iso); throw e; }));
  return maps.get(iso);
}

// ---------------- numbers in words ----------------
const sig = (v, d = 2) => { if (!v) return 0; const p = Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - d + 1); return Math.round(v / p) * p; };
const nice = v => v < 3 ? +v.toFixed(1) : v < 20 ? Math.round(v) : sig(v, 2);
function people(millions) {
  if (millions >= 1000) return `${+(millions / 1000).toFixed(1)} billion`;
  if (millions >= 1) { const v = sig(millions, 2); return `${v >= 10 ? Math.round(v) : +v.toFixed(1)} million`; }
  return commas(sig(millions * 1e6, 2));
}
function vsIreland(r) {
  if (r >= 1.4) return `${nice(r).toLocaleString("en-IE")}× the size of Ireland`;
  if (r >= 0.75) return "About the same size as Ireland";
  if (r >= 0.4) return "About half the size of Ireland";
  if (r >= 0.28) return "About a third the size of Ireland";
  if (r >= 0.2) return "About a quarter the size of Ireland";
  return `1/${nice(1 / r).toLocaleString("en-IE")} the size of Ireland`;
}
const roundKm = d => d < 100 ? Math.max(5, Math.round(d / 5) * 5) : d < 1000 ? Math.round(d / 10) * 10 : Math.round(d / 50) * 50;
const listOf = items => items.length <= 1 ? items.join("") : items.length > 6 ? `${items.slice(0, 5).join(", ")} and ${items.length - 5} more` : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

// Four answers a few times apart, smallest first, with the right one on a random
// rung (kept inside sensible limits, so nobody is offered 40 billion people).
function ladder(r, value, step, fmt, { min = 0, max = Infinity } = {}) {
  const ks = [0, 1, 2, 3].filter(k => value * Math.pow(step, -k) >= min && value * Math.pow(step, 3 - k) <= max);
  const k = ks.length ? ks[Math.floor(r() * ks.length)] : 3;
  const labels = [0, 1, 2, 3].map(i => fmt(i === k ? value : value * Math.pow(step, i - k) * (0.85 + r() * 0.3)));
  return new Set(labels).size === 4 ? { options: labels.map(label => ({ label })), answer: k } : null;
}

// ---------------- questions ----------------
// Other places that also count as a capital, so they never appear as wrong answers.
const ALT_CAPITALS = { ZA: ["Cape Town", "Bloemfontein"], CI: ["Abidjan"], MY: ["Putrajaya"], BJ: ["Cotonou"], TZ: ["Dar es Salaam"], NL: ["The Hague", "Den Haag"], SZ: ["Lobamba"], BI: ["Bujumbura"], ME: ["Cetinje"], BO: ["La Paz", "Sucre"] };
const LOOKALIKE = [["TD", "RO"], ["MC", "ID"]];
const WORLD_LANGS = ["English", "French", "Spanish", "Portuguese", "Arabic", "Russian", "Chinese", "German"];
const sameName = (a, b) => { const x = norm(a), y = norm(b); return Boolean(x && y) && (x === y || x.includes(y) || y.includes(x)); };
const words = s => new Set(norm(s).split(" "));
const unit = cur => !cur ? null : /CFA/.test(cur) ? "CFA franc" : /^euro$/i.test(cur) ? "Euro" : /Gold$/.test(cur) ? cur : cur.split(" ").pop();
// Cities whose "biggest" depends on where you draw the line, so we don't ask.
const BIGGEST_SKIP = ["KW", "GH", "PH", "SY"];
// "the United Kingdom", "the Netherlands"…
const THE = /^(United |Czech Republic|Central African|Dominican Republic|Netherlands|Philippines|Bahamas|Gambia|Maldives|Marshall Islands|Solomon Islands|Comoros|Seychelles|DR Congo|Republic of the Congo|Vatican City|Ivory Coast)/;
export const placeName = name => THE.test(name) ? `the ${name}` : name;
const cap1 = s => s[0].toUpperCase() + s.slice(1);

function fill(r, correct, pools, same = (a, b) => a === b, n = 3) {
  const out = [];
  for (const pool of pools) for (const v of shuffle(r, pool)) {
    if (out.length >= n) return out;
    if (v == null || same(v, correct) || out.some(o => same(o, v))) continue;
    out.push(v);
  }
  return out.length === n ? out : null;
}
function mc(r, correct, wrong) {
  const toOpt = v => typeof v === "object" ? v : { label: v };
  const right = toOpt(correct), all = shuffle(r, [right, ...wrong.map(toOpt)]);
  return { options: all, answer: all.indexOf(right) };
}

export function questionsFor(m, seed) {
  const r = rng(`journey|${seed}|${m.iso}`);
  const c = COUNTRY[m.iso], name = placeName(c.name), Name = name[0].toUpperCase() + name.slice(1);
  const facts = iso => JOURNEY_FACTS[iso] || [];
  const others = Object.keys(COUNTRY).filter(i => i !== m.iso);
  const near = others.filter(i => COUNTRY[i].continent === c.continent);
  const neigh = m.neighbours.filter(i => COUNTRY[i]);
  const big = m.cities.slice(0, 10);
  const make = {};

  make.locate = () => {
    const pool = m.cities.filter(t => t.x > 40 && t.x < W - 40 && t.y > 60 && t.y < H - 24);
    for (const gap of [120, 90, 65]) {
      for (const target of shuffle(r, pool.slice(0, 7))) {
        const pins = [target];
        for (const t of shuffle(r, pool)) if (pins.length < 4 && pins.every(p => Math.hypot(p.x - t.x, p.y - t.y) >= gap)) pins.push(t);
        if (pins.length < 4) continue;
        pins.sort((a, b) => a.x - b.x);
        const k = pins.indexOf(target);
        return { type: "locate", kind: "Map", q: `Where is ${target.n}?`, sub: "Tap the right pin on the map.", options: pins.map((t, i) => ({ label: "ABCD"[i], pin: t })), answer: k, answerText: target.n, explain: `${target.n} is pin ${"ABCD"[k]}.` };
      }
    }
    return null;
  };
  make.capital = () => {
    if (!c.capital) return null;
    const alt = ALT_CAPITALS[m.iso] || [];
    const local = m.cities.filter(t => !t.cap && !alt.some(a => sameName(a, t.n))).map(t => t.n);
    const wrong = fill(r, c.capital, [local.slice(0, 3), local.slice(3, 7), neigh.map(i => COUNTRY[i].capital), near.map(i => COUNTRY[i].capital)], sameName);
    const where = m.cities.find(t => t.cap && sameName(t.n, c.capital));
    return wrong && { type: "capital", kind: "Capital", q: `What's the capital of ${name}?`, ...mc(r, c.capital, wrong), explain: `${c.capital} is the capital of ${name}.`, show: where ? [where] : [] };
  };
  make.flag = () => {
    const ok = i => !LOOKALIKE.some(p => p.includes(i) && p.includes(m.iso));
    const wrong = fill(r, m.iso, [neigh.filter(ok), near.filter(ok), others.filter(ok)]);
    const opt = iso => ({ label: nameOf(iso), img: flagUrl(iso) });
    return wrong && { type: "flag", kind: "Flag", q: `Which is the flag of ${name}?`, ...mc(r, opt(m.iso), wrong.map(opt)), flags: true, explain: `That's the flag of ${name}.` };
  };
  make.border = () => {
    if (!neigh.length) return null;
    const right = neigh[Math.floor(r() * neigh.length)];
    const not = i => !m.neighbours.includes(i);
    const wrong = fill(r, right, [near.filter(not).filter(i => Math.abs(COUNTRY[i].lat - c.lat) < 18), near.filter(not)]);
    return wrong && { type: "border", kind: "Neighbours", q: `Which country shares a border with ${name}?`, ...mc(r, nameOf(right), wrong.map(nameOf)), explain: `${Name} borders ${listOf(neigh.map(nameOf))}.` };
  };
  make.currency = () => {
    const right = unit(m.currency);
    if (!right || m.currency === m.code) return null;
    const units = list => list.map(i => unit(facts(i)[0])).filter(u => u && !/^[A-Z]{3}$/.test(u));
    const same = (a, b) => a.toLowerCase() === b.toLowerCase();
    const wrong = fill(r, right, [units(near), units(others), ["Dollar", "Euro", "Pound", "Peso", "Franc", "Rupee", "Krone", "Shilling", "Dinar"]], same);
    return wrong && { type: "currency", kind: "Money", q: `What's the money called in ${name}?`, ...mc(r, cap1(right), wrong.map(cap1)), explain: `${Name} pays in the ${m.currency} (${m.code}).` };
  };
  make.language = () => {
    if (!m.langs.length) return null;
    // English first and something local second (Irish, Hindi, Māori…): ask about the local one.
    const right = m.langs[0] === "English" && m.langs[1] && !WORLD_LANGS.includes(m.langs[1]) ? m.langs[1] : m.langs[0];
    const mine = new Set(m.langs.flatMap(l => [...words(l)]));
    const clear = l => l && ![...words(l)].some(w => mine.has(w));
    const firsts = list => list.map(i => facts(i)[2]).filter(clear);
    const far = others.filter(i => COUNTRY[i].continent !== c.continent);
    // In Africa and Asia the big world languages are everywhere as second languages, so keep them out.
    // World languages are spoken a bit everywhere, so they're never offered as wrong answers.
    const ok = l => !WORLD_LANGS.includes(l) && l !== "Latin";
    const pools = ["Africa", "Asia"].includes(c.continent)
      ? [firsts(far).filter(ok)]
      : [firsts(near.filter(i => !neigh.includes(i))).filter(ok), firsts(far).filter(ok)];
    const wrong = fill(r, right, pools);
    return wrong && { type: "language", kind: "Language", q: `Which language is spoken in ${name}?`, ...mc(r, right, wrong), explain: `${right} is spoken in ${name}.` };
  };
  make.population = () => {
    const o = ladder(r, c.pop, 3, people, { min: 0.003, max: 8000 });
    return o && { type: "population", kind: "People", q: `Roughly how many people live in ${name}?`, ...o, explain: `About ${people(c.pop)} people live in ${name}.` };
  };
  make.size = () => {
    if (m.iso === "IE") return null;
    const o = ladder(r, c.area / COUNTRY.IE.area, 3, vsIreland, { min: 0.0005, max: 260 });
    return o && { type: "size", kind: "Size", q: `How big is ${name} compared with Ireland?`, ...o, explain: `${Name} covers about ${commas(sig(c.area * 1000, 2))} km². Ireland is about 70,000 km².` };
  };
  make.biggest = () => {
    const [a, b] = m.cities;
    if (!a || !b || a.pop < b.pop * 1.25 || m.cities.length < 4 || BIGGEST_SKIP.includes(m.iso)) return null;
    return { type: "biggest", kind: "Cities", q: `What's the biggest city in ${name}?`, ...mc(r, a.n, m.cities.slice(1, 4).map(t => t.n)), explain: `${a.n} is the biggest, with about ${people(a.pop / 1e6)} people.`, show: [a], isCapital: Boolean(a.cap) || sameName(a.n, c.capital || "") };
  };
  make.landmark = () => {
    const here = LANDMARKS.filter(l => l.country === name);
    if (!here.length) return null;
    const right = here[Math.floor(r() * here.length)];
    const away = LANDMARKS.filter(l => l.country !== name);
    const wrong = fill(r, right.name, [away.filter(l => BY_NAME[l.country]?.continent === c.continent).map(l => l.name), away.map(l => l.name)]);
    return wrong && { type: "landmark", kind: "Landmark", q: `You've arrived in ${name}. What's this?`, img: right.image, credit: right.credit, ...mc(r, right.name, wrong), explain: `That's ${right.name}.` };
  };
  make.domain = () => {
    if (!m.tld) return null;
    const tlds = list => list.map(i => facts(i)[1]).filter(Boolean);
    const wrong = fill(r, m.tld, [tlds(others).filter(t => t[1] === m.tld[1]), tlds(near), tlds(others)]);
    return wrong && { type: "domain", kind: "Online", q: `Which web address ending belongs to ${name}?`, ...mc(r, m.tld, wrong), explain: `Websites from ${name} end in ${m.tld}.` };
  };
  make.compass = () => {
    const dir = r() < 0.5 ? "north" : "south";
    for (let tries = 0; tries < 40; tries++) {
      const four = shuffle(r, big).slice(0, 4);
      if (four.length < 4) return null;
      const ys = four.map(t => t.y).sort((a, b) => a - b);
      if (ys[1] - ys[0] < 40 || ys[3] - ys[2] < 40) continue;
      const right = four.reduce((a, b) => (dir === "north" ? a.y < b.y : a.y > b.y) ? a : b);
      return { type: "compass", kind: "Compass", q: `Which of these is furthest ${dir}?`, ...mc(r, right.n, four.filter(t => t !== right).map(t => t.n)), explain: `${right.n} is the furthest ${dir}.`, show: four };
    }
    return null;
  };
  make.distance = () => {
    // Map units to km from the route legs, only where the legs agree (little stretch in the map).
    const legs = m.stops.slice(1).map((s, i) => ({ px: Math.hypot(s.x - m.stops[i].x, s.y - m.stops[i].y), km: s.km - m.stops[i].km })).filter(l => l.px > 40);
    if (legs.length < 2) return null;
    const ratios = legs.map(l => l.km / l.px), per = ratios.reduce((a, b) => a + b) / ratios.length;
    if (ratios.some(x => Math.abs(x / per - 1) > 0.06)) return null;
    const leg = (a, b) => m.stops.some((s, i) => i && ((s.n === a.n && m.stops[i - 1].n === b.n) || (s.n === b.n && m.stops[i - 1].n === a.n)));
    const pairs = [];
    for (const a of big) for (const b of big) if (a.pop > b.pop && Math.hypot(a.x - b.x, a.y - b.y) > 160 && !leg(a, b)) pairs.push([a, b]);
    if (!pairs.length) return null;
    const [a, b] = pairs[Math.floor(r() * pairs.length)];
    const d = Math.hypot(a.x - b.x, a.y - b.y) * per;
    const o = ladder(r, d, 1.8, v => `${commas(roundKm(v))} km`, { min: 10 });
    return o && { type: "distance", kind: "Distance", q: `As the crow flies, how far is it from ${a.n} to ${b.n}?`, ...o, explain: `${a.n} to ${b.n} is about ${commas(roundKm(d))} km in a straight line.`, show: [a, b], line: true };
  };

  const weights = { capital: 3, flag: 3, border: 2, currency: 2, language: 2, population: 2, size: 2, biggest: 2, landmark: 3, domain: 1.5, compass: 2, distance: 2 };
  const first = make.locate();
  const pool = Object.entries(weights).map(([k, w]) => ({ k, w, q: make[k]() })).filter(x => x.q);
  const chosen = first ? [first] : [];
  while (chosen.length < STEPS && pool.length) {
    let t = r() * pool.reduce((s, x) => s + x.w, 0), i = 0;
    for (; i < pool.length - 1; i++) { t -= pool[i].w; if (t < 0) break; }
    const [{ k, q }] = pool.splice(i, 1);
    // "capital" and "biggest city" with the same answer would be one question twice
    if ((k === "biggest" && q.isCapital && chosen.some(x => x.type === "capital")) || (k === "capital" && chosen.some(x => x.type === "biggest" && x.isCapital))) continue;
    chosen.push(q);
  }
  return shuffle(r, chosen).map(q => ({ ...q, answerText: q.answerText || q.options[q.answer].label }));
}

// ---------------- the map ----------------
const svgEl = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent?.append(n); return n; };

// A smooth road through the stops (Catmull-Rom curves), one piece per leg.
export function routeD(stops) {
  const p = stops.map(s => [s.x, s.y]), legs = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 7, p1[1] + (p2[1] - p0[1]) / 7], c2 = [p2[0] - (p3[0] - p1[0]) / 7, p2[1] - (p3[1] - p1[1]) / 7];
    legs.push(`C${c1.map(Math.round).join(" ")} ${c2.map(Math.round).join(" ")} ${p2.join(" ")}`);
  }
  return { d: `M${p[0].join(" ")}${legs.join("")}`, legs: legs.map((seg, i) => `M${p[i].join(" ")}${seg}`) };
}

function drawMap(box, m, avatar, onPin) {
  box.replaceChildren();
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "jr-svg", role: "img", "aria-label": `Map of ${nameOf(m.iso)} and today's route` });
  box.append(svg);
  const defs = svgEl("defs", {}, svg);
  const pat = svgEl("pattern", { id: "jr-waves", width: 64, height: 40, patternUnits: "userSpaceOnUse" }, defs);
  svgEl("path", { d: "M8 20q8-7 16 0t16 0", class: "jr-wave" }, pat);
  svgEl("path", { d: "M40 40q8-7 16 0", class: "jr-wave" }, pat);
  svgEl("rect", { class: "jr-sea", width: W, height: H }, svg);
  svgEl("rect", { width: W, height: H, fill: "url(#jr-waves)" }, svg);
  if (m.land) svgEl("path", { class: "jr-land", d: m.land }, svg);
  svgEl("path", { class: "jr-shadow", d: m.path, transform: "translate(0 8)" }, svg);
  svgEl("path", { class: "jr-country", d: m.path }, svg);

  const { d, legs } = routeD(m.stops);
  const bed = svgEl("path", { class: "jr-road-bed", d }, svg);
  const road = svgEl("path", { class: "jr-road", d }, svg);
  const trailEdge = svgEl("path", { class: "jr-trail-edge", d }, svg);
  const trail = svgEl("path", { class: "jr-trail", d }, svg);
  const stopsG = svgEl("g", { class: "jr-stops" }, svg);
  const signsG = svgEl("g", { class: "jr-signs" }, svg);
  const extras = svgEl("g", { class: "jr-extras" }, svg);
  const pinsG = svgEl("g", { class: "jr-pins" }, svg);
  const me = svgEl("g", { class: "jr-me" }, svg);
  svgEl("ellipse", { cx: 0, cy: 3, rx: 15, ry: 5, class: "jr-me-shadow" }, me);
  const bob = svgEl("g", { class: "jr-me-bob" }, me);
  svgEl("circle", { r: 17, class: "jr-me-disc" }, bob);
  const face = svgEl("text", { class: "jr-me-face", "text-anchor": "middle", y: 7 }, bob);
  face.textContent = avatar || "🚗";

  // leg lengths, so progress can be shared out along the road
  const measure = svgEl("g", { visibility: "hidden" }, svg);
  const legLen = legs.map(l => svgEl("path", { d: l }, measure).getTotalLength());
  const total = legLen.reduce((a, b) => a + b, 0) || 1;
  const cum = legLen.reduce((acc, l) => [...acc, acc.at(-1) + l], [0]);
  measure.remove();
  const stopAt = cum.map(v => v / total);

  const stops = m.stops.map((s, i) => {
    const g = svgEl("g", { class: `jr-stop${i === 0 ? " start" : ""}${i === m.stops.length - 1 ? " end" : ""}` }, stopsG);
    svgEl("circle", { r: 8.5 }, g);
    const sign = svgEl("g", { class: "jr-sign" }, signsG);
    const rect = svgEl("rect", { rx: 7, height: 26 }, sign);
    const text = svgEl("text", { x: 9, y: 18 }, sign);
    const nm = svgEl("tspan", { class: "n" }, text); nm.textContent = s.n;
    const km = svgEl("tspan", { class: "d", dx: 7 }, text); km.textContent = i === 0 ? "start" : `${commas(s.km)} km`;
    return { s, g, sign, rect, text, at: stopAt[i] };
  });

  let k = 1, f = 0, raf = 0, here = { x: m.stops[0].x, y: m.stops[0].y };
  const kmAt = frac => {
    const want = frac * total;
    let i = 0; while (i < legLen.length - 1 && want > cum[i + 1]) i++;
    const t = legLen[i] ? Math.min(1, Math.max(0, (want - cum[i]) / legLen[i])) : 0;
    return m.stops[i].km + t * ((m.stops[i + 1]?.km ?? m.stops[i].km) - m.stops[i].km);
  };
  const place = (g, x, y, s = k) => g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})`);
  function paint() {
    const len = f * total;
    for (const p of [trail, trailEdge]) p.setAttribute("stroke-dasharray", `${len.toFixed(1)} ${total + 10}`);
    const pt = f > 0 ? trail.getPointAtLength(Math.min(len, total - 0.01)) : { x: m.stops[0].x, y: m.stops[0].y };
    place(me, pt.x, pt.y); here = { x: pt.x, y: pt.y };
    stops.forEach(st => { const on = f >= st.at - 1e-6; st.g.classList.toggle("on", on); st.sign.classList.toggle("on", on); });
    box.dispatchEvent(new CustomEvent("jr-progress", { detail: { f, km: kmAt(f), x: pt.x, y: pt.y } }));
  }
  // signposts: try right, left, above and below each stop, avoiding each other and the edges
  function layout() {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    k = Math.max(W / rect.width, H / rect.height); // the map is letterboxed when the box is short
    const sk = k * Math.min(1, Math.max(0.78, W / k / 640)); // signposts shrink a little on phones
    bed.setAttribute("stroke-width", 13 * k); road.setAttribute("stroke-width", 3.5 * k); road.setAttribute("stroke-dasharray", `${0.1 * k} ${10 * k}`);
    trailEdge.setAttribute("stroke-width", 11 * k); trail.setAttribute("stroke-width", 6.5 * k);
    const boxes = stops.map(st => [st.s.x - 11 * k, st.s.y - 11 * k, 22 * k, 22 * k]);
    const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
    const order = [...stops.keys()].sort((a, b) => (b === 0 || b === stops.length - 1) - (a === 0 || a === stops.length - 1));
    for (const i of order) {
      const st = stops[i];
      place(st.g, st.s.x, st.s.y);
      const w = st.text.getComputedTextLength() + 18;
      st.rect.setAttribute("width", w);
      const spots = [[14, -13], [-14 - w, -13], [-w / 2, -40], [-w / 2, 14], [12, -34], [-12 - w, -34], [12, 8], [-12 - w, 8], [-w / 2, -58], [-w / 2, 32]];
      let best = null, bestScore = Infinity;
      for (const [dx, dy] of spots) {
        const b = [st.s.x + dx * sk, st.s.y + dy * sk, w * sk, 26 * sk];
        const out = Math.max(0, 6 - b[0]) + Math.max(0, b[0] + b[2] - W + 6) + Math.max(0, 6 - b[1]) + Math.max(0, b[1] + b[3] - H + 6);
        const score = (out ? 500 + out : 0) + boxes.filter((o, j) => j !== i && hit(o, b)).length * 1000;
        if (score < bestScore) { best = b; bestScore = score; }
        if (!score) break;
      }
      // never let a sign hang off the edge of the map
      best[0] = Math.min(Math.max(best[0], 6), W - 6 - best[2]); best[1] = Math.min(Math.max(best[1], 6), H - 6 - best[3]);
      place(st.sign, best[0], best[1], sk);
      boxes.push(best);
    }
    $$(".jr-pin, .jr-dot", svg).forEach(g => place(g, +g.dataset.x, +g.dataset.y));
    paint();
  }
  const ro = new ResizeObserver(() => layout());
  ro.observe(svg);

  return {
    total, stopAt, kmAt, get f() { return f; },
    // where the car is, in pixels inside the map box (the map can be letterboxed)
    carInBox() {
      const ctm = svg.getScreenCTM(), r = box.getBoundingClientRect();
      if (!ctm) return { left: 0, top: 0 };
      return { left: ctm.a * here.x + ctm.e - r.left - box.clientLeft, top: ctm.d * here.y + ctm.f - r.top - box.clientTop };
    },
    layout,
    // drive from here to `to` (a fraction of the route)
    go(to, ms = 1200) {
      cancelAnimationFrame(raf);
      const from = f, start = performance.now(), passed = stops.filter(st => st.at > from + 1e-6 && st.at <= to + 1e-6);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches || to <= from) { f = to; paint(); return Promise.resolve(passed); }
      me.classList.add("moving");
      return new Promise(done => {
        const step = now => {
          const t = Math.min(1, (now - start) / ms), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const before = stops.filter(st => f >= st.at - 1e-6).length;
          f = from + (to - from) * e; paint();
          if (stops.filter(st => f >= st.at - 1e-6).length > before) sfx("drop");
          if (t < 1) raf = requestAnimationFrame(step); else { me.classList.remove("moving"); done(passed); }
        };
        raf = requestAnimationFrame(step);
      });
    },
    pins(list) {
      pinsG.replaceChildren(); svg.classList.add("asking");
      list.forEach((o, i) => {
        const g = svgEl("g", { class: "jr-pin", tabindex: -1, "data-x": o.pin.x, "data-y": o.pin.y, "data-i": i }, pinsG);
        svgEl("circle", { cx: 0, cy: -26, r: 26, class: "jr-pin-hit" }, g);
        svgEl("path", { d: "M0 0C-5-9-15-15-15-27a15 15 0 1 1 30 0C15-15 5-9 0 0z", class: "jr-pin-body" }, g);
        const t = svgEl("text", { x: 0, y: -21, "text-anchor": "middle", class: "jr-pin-letter" }, g); t.textContent = "ABCD"[i];
        const lab = svgEl("text", { x: 0, y: 20, "text-anchor": "middle", class: "jr-pin-name" }, g); lab.textContent = o.pin.n;
        g.addEventListener("click", () => onPin?.(i));
        place(g, o.pin.x, o.pin.y);
      });
    },
    markPins(answer, chosen) {
      svg.classList.remove("asking"); svg.classList.add("pinned");
      $$(".jr-pin", pinsG).forEach((g, i) => g.classList.add(i === answer ? "good" : i === chosen ? "bad" : "dim"));
    },
    // drop labelled dots on the map for places named in an answer
    show(list, line = false) {
      extras.replaceChildren();
      if (line && list.length === 2) svgEl("path", { class: "jr-crow", d: `M${list[0].x} ${list[0].y}L${list[1].x} ${list[1].y}`, "stroke-width": 3 * k, "stroke-dasharray": `${8 * k} ${7 * k}` }, extras);
      svg.classList.toggle("revealing", list.length > 0); // signposts step back while answers are shown
      for (const t of list) {
        const g = svgEl("g", { class: "jr-dot", "data-x": t.x, "data-y": t.y }, extras);
        svgEl("circle", { r: 7 }, g);
        const lab = svgEl("text", { x: 0, y: -14, "text-anchor": "middle" }, g); lab.textContent = t.n;
        place(g, t.x, t.y);
      }
    },
    clear() { pinsG.replaceChildren(); extras.replaceChildren(); svg.classList.remove("asking", "pinned", "revealing"); },
    set(to) { f = to; paint(); },
    stop() { cancelAnimationFrame(raf); ro.disconnect(); }
  };
}

// ---------------- records ----------------
const marksOf = rec => rec.a.map(x => x.p >= 17 ? "g" : x.p > 0 ? "y" : "x").join("");
export const journeyMarks = rec => [...marksOf(rec)].map(x => MARK[x]).join("");
const scoreOf = rec => Math.round(rec.a.reduce((s, x) => s + x.p, 0));
export function journeyStreak(state, today) {
  const done = d => state.journeys?.[d]?.done;
  let n = 0, d = today;
  if (!done(d)) d = addDays(d, -1);
  while (done(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function visited(state) {
  return [...new Set([...Object.values(state.journeys || {}).filter(j => j.done).map(j => j.iso), ...(state.trips?.seen || [])])];
}
export function journeyShare(rec, day) {
  return `🚗 Daily Journey #${stackNumber(day)} · ${flagEmoji(rec.iso)} ${nameOf(rec.iso)}\n${[...marksOf(rec)].map(x => MARK[x]).join("")} ${commas(rec.km)} km (${rec.s}%)`;
}

// The card on the home page, with the country's outline and today's road.
export function journeyCard(state, day) {
  const rec = state.journeys?.[day], iso = rec?.iso || journeyIso(day), c = COUNTRY[iso];
  return `<article class="card jr-card" data-jr-card="${iso}">
    <a class="jr-card-map" href="#journey" tabindex="-1" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}"></svg></a>
    <div class="jr-card-copy"><p class="kicker">Daily Journey <span>#${stackNumber(day)}</span></p><h2>${flagEmoji(iso)} ${esc(c.name)}</h2>
    ${rec?.done ? `<p>You travelled <b>${commas(rec.km)} km</b> · ${rec.s}% of the way</p><p class="jr-card-marks">${[...marksOf(rec)].map(x => MARK[x]).join("")}</p><a class="btn" href="#journey">See your trip</a>`
      : `<p>Today's road trip crosses ${esc(c.name)}. Five questions about it: every right answer drives you further.</p><a class="btn primary" href="#journey">${rec?.a?.length ? "Carry on driving" : "Start the trip"} →</a>`}</div></article>`;
}
export function paintJourneyCard(root) {
  const card = $("[data-jr-card]", root);
  if (!card) return;
  loadMap(card.dataset.jrCard).then(m => {
    const svg = $("svg", card);
    if (!svg) return;
    if (m.land) svgEl("path", { class: "jr-card-other", d: m.land }, svg);
    svgEl("path", { class: "jr-card-land", d: m.path }, svg);
    svgEl("path", { class: "jr-card-route", d: routeD(m.stops).d }, svg);
    for (const s of m.stops) svgEl("circle", { cx: s.x, cy: s.y, r: 13, class: "jr-card-stop" }, svg);
  }).catch(() => {});
}

// ---------------- the page ----------------
let live = null;
export const journeyBusy = () => Boolean(live?.asking);
export function stopJourney() { live?.stop(); live = null; }

const driving = on => document.documentElement.classList.toggle("jr-playing", on);
// ctx: { state(), save(), today(), share(text, url), toast(msg), siteUrl, adSlot(name), fillAds(el) }
export function renderJourney(main, ctx, { practice = false } = {}) {
  stopJourney();
  const state = ctx.state(), day = ctx.today();
  state.journeys ||= {}; state.trips ||= { plays: 0, best: 0, seen: [] };
  const today = state.journeys[day];
  let iso, seed;
  if (practice) {
    const skip = today?.done ? null : journeyIso(day); // don't spoil today's country
    const pool = JOURNEY_COUNTRIES.filter(i => i !== skip && i !== state.trips.last);
    iso = pool[Math.floor(Math.random() * pool.length)]; seed = `trip|${randomId(8)}`;
    state.trips.last = iso;
  } else { iso = today?.iso || journeyIso(day); seed = day; }
  const c = COUNTRY[iso], streak = journeyStreak(state, day), seen = visited(state);
  main.innerHTML = `
  <section class="jr-hero">
    <div class="jr-hero-copy">
      <p class="kicker">${practice ? "Random road trip" : `Daily Journey <span>#${stackNumber(day)}</span>`}</p>
      <h1><span class="jr-flag" aria-hidden="true">${flagEmoji(iso)}</span>${esc(c.name)}</h1>
      <p class="jr-sub" data-jr-sub>${practice ? "A bonus trip: it doesn't change your daily journey." : esc(niceDate(day, { weekday: "long", day: "numeric", month: "long" }))}</p>
    </div>
    <ul class="jr-badges">
      <li><b>${streak}</b><span>day streak</span></li>
      <li><b>${seen.length}</b><span>countr${seen.length === 1 ? "y" : "ies"} visited</span></li>
    </ul>
  </section>
  <section class="jr-stage">
    <div class="jr-map-col">
      <div class="jr-map" data-jr-map><p class="jr-loading">Unfolding the map…</p></div>
      <div class="jr-meter" aria-live="off"><span class="jr-meter-ico" aria-hidden="true">🚗</span><div class="jr-meter-bar"><i data-jr-bar></i></div><b data-jr-km>0 km</b></div>
    </div>
    <div class="jr-panel card" data-jr-panel></div>
  </section>
  ${seen.length ? `<section class="jr-passport card"><h2>Your passport</h2><p>${seen.length} countr${seen.length === 1 ? "y" : "ies"} visited so far.</p><ul>${seen.map(i => `<li title="${esc(nameOf(i))}">${flagEmoji(i)}</li>`).join("")}</ul></section>` : ""}
  <section class="jr-foot">${ctx.adSlot("feed")}</section>
  <p class="jr-credit">Maps from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>. Places from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0). Straight-line distances.</p>`;
  ctx.fillAds(main);
  const page = { asking: false, stopped: false, cleanup: [] };
  page.stop = () => { page.stopped = true; page.asking = false; driving(false); page.cleanup.forEach(fn => fn()); };
  live = page;
  const mapBox = $("[data-jr-map]", main), panel = $("[data-jr-panel]", main);
  panel.innerHTML = `<p class="jr-loading">Packing the car…</p>`;
  loadMap(iso).then(m => { if (!page.stopped) trip(main, m, ctx, page, { day, practice, seed }); })
    .catch(() => {
      if (page.stopped) return;
      mapBox.innerHTML = `<p class="jr-loading">Couldn't load the map.</p>`;
      panel.innerHTML = `<h2>No signal</h2><p>The map didn't load. Check your connection and try again.</p><button class="btn primary" type="button" data-jr-retry>Try again</button>`;
      $("[data-jr-retry]", panel).addEventListener("click", () => renderJourney(main, ctx, { practice }));
    });
}

function trip(main, m, ctx, page, { day, practice, seed }) {
  const c = COUNTRY[m.iso], qs = questionsFor(m, seed);
  const mapBox = $("[data-jr-map]", main), panel = $("[data-jr-panel]", main);
  const bar = $("[data-jr-bar]", main), kmEl = $("[data-jr-km]", main);
  const state = ctx.state();
  let rec = practice ? { iso: m.iso, a: [] } : state.journeys[day] || null;
  let current = null; // the question on screen: { q, t, done, pick }
  const map = drawMap(mapBox, m, state.me?.avatar, i => current?.pick(i));
  page.cleanup.push(() => { map.stop(); current?.t?.stop(); });
  const totalKm = m.stops.at(-1).km;
  $("[data-jr-sub]", main).textContent = `${m.stops.length} stops · ${commas(totalKm)} km · ${m.stops[0].n} to ${m.stops.at(-1).n}`;
  mapBox.addEventListener("jr-progress", e => { bar.style.width = `${e.detail.f * 100}%`; kmEl.textContent = `${commas(e.detail.km)} km`; });
  const progress = () => rec ? rec.a.reduce((s, x) => s + x.p, 0) / 100 : 0;
  map.set(progress());
  requestAnimationFrame(() => map.layout());

  const onKey = e => {
    if (e.target.matches?.("input, textarea") || document.querySelector("dialog[open]")) return;
    if (current && !current.done) {
      const n = "1234".indexOf(e.key) >= 0 ? "1234".indexOf(e.key) : "abcd".indexOf(e.key.toLowerCase());
      if (n >= 0 && n < current.q.options.length && e.key.length === 1) { e.preventDefault(); current.pick(n); }
    } else if (e.key === "Enter") { const b = $("[data-jr-next], [data-jr-go]", panel); if (b) { e.preventDefault(); b.click(); } }
  };
  document.addEventListener("keydown", onKey);
  page.cleanup.push(() => document.removeEventListener("keydown", onKey));

  const save = () => { if (!practice) { state.journeys[day] = rec; ctx.save(); } };

  function intro() {
    const resuming = rec?.a?.length;
    panel.innerHTML = `<div class="jr-intro">
      <span class="chip">${practice ? "Random trip" : "Daily Journey"}</span>
      <h2>${resuming ? "Back on the road" : `Road trip: ${esc(c.name)}`}</h2>
      ${resuming ? `<p>You're ${rec.a.length} question${rec.a.length === 1 ? "" : "s"} in, at ${commas(map.kmAt(map.f))} km. ${STEPS - rec.a.length} to go.</p>`
        : `<ol class="jr-how"><li><b>5 questions</b> about ${esc(c.name)}</li><li>Every right answer drives you on towards <b>${esc(m.stops.at(-1).n)}</b></li><li><b>Quick answers go further.</b> You get 20 seconds each</li></ol>`}
      <button class="btn primary big" type="button" data-jr-go>${resuming ? "Keep driving" : "Start driving"} <span aria-hidden="true">→</span></button>
      ${practice ? "" : `<p class="muted small">Everyone gets the same country and questions today. Leaving mid-question counts it as missed.</p>`}</div>`;
    $("[data-jr-go]", panel).addEventListener("click", () => {
      if (!rec) { rec = { iso: m.iso, a: [] }; save(); }
      sfx("tap"); driving(true); ask(rec.a.length);
      if (matchMedia("(max-width: 860px)").matches) window.scrollTo({ top: 0, behavior: "instant" });
      requestAnimationFrame(() => map.layout());
    });
  }

  function ask(i) {
    if (page.stopped) return;
    const q = qs[i];
    map.clear();
    if (!practice) { rec.at = i; save(); }
    const grid = q.flags || q.type === "locate" || q.options.every(o => o.label.length <= 16);
    panel.innerHTML = `<div class="jr-q ${q.flags ? "flags" : ""} ${q.type === "locate" ? "locate" : ""}">
      <div class="jr-q-top"><span class="kind">${esc(q.kind)}</span><span class="jr-count">${[...Array(STEPS)].map((_, k) => `<i class="${k < i ? "done" : k === i ? "now" : ""}"></i>`).join("")}<b>${i + 1}/${STEPS}</b></span></div>
      <div class="clock"><i></i><span>20</span></div>
      ${q.img ? `<figure class="jr-photo"><img src="${esc(q.img)}" alt="A famous place in ${esc(c.name)}"></figure>` : ""}
      <h2 class="ask">${esc(q.q)}</h2>
      ${q.sub ? `<p class="jr-subq">${esc(q.sub)}</p>` : ""}
      <div class="choices ${grid ? "grid2" : ""}">${q.options.map((o, k) => `<button class="choice ${q.flags ? "jr-flag-opt" : ""}" type="button" data-k="${k}"><kbd>${k + 1}</kbd>${o.img ? `<img src="${esc(o.img)}" alt="Flag ${"ABCD"[k]}"><span class="jr-flag-name">${esc(o.label)}</span>` : q.type === "locate" ? `<span class="jr-letter">${esc(o.label)}</span>` : esc(o.label)}</button>`).join("")}</div>
      <p class="jr-explain" hidden></p>
      ${q.credit ? `<p class="credit" hidden><a href="${esc(q.credit)}" target="_blank" rel="noopener">Photo credit and licence ↗</a></p>` : ""}
      <button class="btn primary wide" type="button" data-jr-next hidden></button></div>`;
    if (q.type === "locate") map.pins(q.options);
    const fill = $(".clock i", panel), secs = $(".clock span", panel), clock = $(".clock", panel);
    let lastSec = 20;
    const t = timer(LIMIT, {
      onTick(left) {
        fill.style.transform = `scaleX(${left / LIMIT})`;
        const s = Math.ceil(left / 1000); secs.textContent = s;
        clock.classList.toggle("low", left < 5000);
        if (s !== lastSec && s <= 5 && s > 0) sfx("tick");
        lastSec = s;
      },
      onEnd: () => pick(-1)
    });
    current = { q, t, done: false, pick };
    page.asking = true;
    $$(".choice", panel).forEach(b => b.addEventListener("click", () => pick(+b.dataset.k)));
    function pick(k) {
      if (current.done || page.stopped) return;
      current.done = true; page.asking = false; t.stop();
      const ok = k === q.answer, p = ok ? Math.round(speedPoints(PER, t.elapsed(), LIMIT) * 10) / 10 : 0;
      rec.a.push({ c: k, p }); delete rec.at;
      const finished = rec.a.length >= STEPS;
      if (finished) finish(); else save();
      $$(".choice", panel).forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add("good"); else if (j === k) b.classList.add("bad"); });
      $(".jr-q", panel).classList.add("answered");
      if (q.type === "locate") map.markPins(q.answer, k);
      if (q.show?.length) map.show(q.show, q.line);
      const gained = map.kmAt(Math.min(1, progress())) - map.kmAt(map.f);
      const ex = $(".jr-explain", panel);
      ex.hidden = false; ex.className = `jr-explain ${ok ? "good" : "bad"}`;
      ex.innerHTML = `<b>${ok ? `Right! +${commas(gained)} km` : k < 0 ? "Out of time — the car stalls." : "Wrong turn — the car stalls."}</b> ${esc(q.explain)}`;
      const cr = $(".credit", panel); if (cr) cr.hidden = false;
      sfx(ok ? "good" : "bad");
      if (ok) bubble(`+${commas(gained)} km`);
      const next = $("[data-jr-next]", panel);
      next.textContent = finished ? "See how far you got →" : "Next question →";
      next.disabled = true; next.hidden = false;
      map.go(Math.min(1, progress()), ok ? 1300 : 300).then(() => {
        if (page.stopped) return;
        next.disabled = false; next.focus({ preventScroll: true });
      });
      next.addEventListener("click", () => { sfx("tap"); finished ? result(true) : ask(i + 1); });
    }
  }

  function bubble(text) {
    const b = document.createElement("span");
    b.className = "jr-bubble"; b.textContent = text;
    const { left, top } = map.carInBox();
    b.style.left = `${left}px`; b.style.top = `${top}px`;
    mapBox.append(b); setTimeout(() => b.remove(), 1600);
  }

  function finish() {
    rec.s = Math.min(100, scoreOf(rec)); rec.km = Math.round(map.kmAt(Math.min(1, rec.s / 100)));
    rec.done = true;
    if (practice) {
      const t = state.trips; t.plays = (t.plays || 0) + 1; t.best = Math.max(t.best || 0, rec.s);
      t.seen = [...new Set([...(t.seen || []), m.iso])]; ctx.save();
    } else save();
  }

  function result(fresh) {
    current = null; map.clear(); driving(false);
    requestAnimationFrame(() => map.layout());
    if (fresh && matchMedia("(max-width: 860px)").matches) requestAnimationFrame(() => panel.scrollIntoView({ behavior: "smooth", block: "start" }));
    const reached = m.stops.filter((s, i) => map.stopAt[i] <= rec.s / 100 + 1e-6);
    const last = reached.at(-1)?.n || m.stops[0].n;
    const verdict = rec.s >= 99.5 ? `You made it all the way to ${m.stops.at(-1).n}!` : reached.length > 1 ? `You got as far as ${last}.` : `You barely left ${m.stops[0].n}.`;
    panel.innerHTML = `<div class="jr-result">
      <span class="chip">${practice ? "Random trip" : `Daily Journey #${stackNumber(day)}`}</span>
      <div class="result-score"><b data-count>0</b><span>km</span></div>
      <p class="jr-of">of ${commas(totalKm)} km · ${rec.s}% of the way</p>
      <p class="verdict">${esc(verdict)}</p>
      <p class="emoji-row" aria-label="Your five answers">${[...marksOf(rec)].map(x => MARK[x]).join("")}</p>
      <div class="row center">
        ${practice ? `<button class="btn primary" type="button" data-jr-again>Another random trip</button>` : `<button class="btn primary" type="button" data-jr-share>Share your trip</button><a class="btn" href="#trip">Take a random trip</a>`}
      </div>
      <ul class="recap">${qs.map((q, i) => { const a = rec.a[i]; const ok = a && a.c === q.answer; return `<li class="${ok ? "ok" : "no"}"><span>${ok ? "✓" : "✗"}</span> <span>${esc(q.kind)}: ${esc(q.answerText)}</span>${ok ? `<b>+${Math.round(a.p)}%</b>` : ""}</li>`; }).join("")}</ul>
      ${practice ? "" : `<p class="muted small">A new country in <b data-countdown></b></p>`}</div>`;
    countUp($("[data-count]", panel), rec.km, 900);
    $("[data-countdown]", panel)?.replaceChildren(document.createTextNode(ctx.countdown()));
    $("[data-jr-share]", panel)?.addEventListener("click", () => ctx.share(journeyShare(rec, day), `${ctx.siteUrl}#journey`, "Share your trip"));
    $("[data-jr-again]", panel)?.addEventListener("click", () => renderJourney(main, ctx, { practice: true }));
    map.set(rec.s / 100);
    if (fresh) { sfx(rec.s >= 60 ? "win" : rec.s >= 30 ? "good" : "bad"); if (rec.s >= 90) confetti(["#00693b", "#e6a817", "#ffffff", "#6be3a8", "#ff5a36"]); }
  }

  // where were we?
  if (rec?.done) return result(false);
  if (rec && Number.isInteger(rec.at) && rec.at === rec.a.length) {
    rec.a.push({ c: -1, p: 0 }); delete rec.at;
    if (rec.a.length >= STEPS) { finish(); map.set(progress()); return result(false); }
    save(); map.set(progress()); ctx.toast("You left mid-question, so that one counts as missed");
  }
  intro();
}
