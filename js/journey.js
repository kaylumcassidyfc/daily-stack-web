// Daily Journey: one country a day, five questions about it, and a road trip
// across its map. Every right answer drives you on; quick answers go further.
import { $, $$, esc, rng, shuffle, dayNumber, addDays, stackNumber, niceDate, sfx, confetti, countUp, timer, norm, distance, randomId } from "./util.js";
import { COUNTRIES } from "./data.js";
import { JOURNEY_COUNTRIES } from "./journey-index.js";
import { deckOrder } from "./games.js";

const W = 1000, H = 720, STEPS = 5;
const OLD_MARK = { g: "🟩", y: "🟨", x: "⬛" };
const NS = "http://www.w3.org/2000/svg";

export const COUNTRY = Object.fromEntries(COUNTRIES.map(c => [c.iso, c]));
const regions = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
const nameOf = iso => COUNTRY[iso]?.name || regions?.of(iso) || iso;
export const flagEmoji = iso => String.fromCodePoint(...[...iso.toUpperCase()].map(ch => 0x1F1A5 + ch.charCodeAt(0)));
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
function people(n) {
  if (n >= 1e6) { const v = sig(n / 1e6, 2); return `${v >= 10 ? Math.round(v) : +v.toFixed(1)} million`; }
  return commas(sig(n, 2));
}
// "the United Kingdom", "the Netherlands"…
const THE = /^(United |Czech Republic|Central African|Dominican Republic|Netherlands|Philippines|Bahamas|Gambia|Maldives|Marshall Islands|Solomon Islands|Comoros|Seychelles|DR Congo|Republic of the Congo|Vatican City|Ivory Coast)/;
export const placeName = name => THE.test(name) ? `the ${name}` : name;
const cap1 = s => s[0].toUpperCase() + s.slice(1);
const poss = n => n.endsWith("s") ? `${n}’` : `${n}’s`;

// ---------------- rarity ----------------
// Answers are graded by how many people would think of them, estimated from how
// well known each one is. Rarer answers drive further along the road.
export const TIERS = [
  { name: "Common", mark: "⚪", p: 8, line: "Lots of people will say that one." },
  { name: "Uncommon", mark: "🟢", p: 12, line: "Nice: not everyone thinks of that." },
  { name: "Rare", mark: "🔵", p: 15, line: "Good one! Few people will say that." },
  { name: "Epic", mark: "🟣", p: 18, line: "Brilliant! Hardly anyone will say that." },
  { name: "Legendary", mark: "🟠", p: 20, line: "Legendary! Almost nobody will think of that." }
];
const MISS = "⬛";
const ASK_LIMIT = 25000, PIN_LIMIT = 20000;
// a pin this close (in map units, 1000 across) earns each tier, best first
const PIN_RINGS = [32, 60, 95, 145, 230];
const PIN_LINES = ["Right part of the country!", "Not bad at all!", "Good aim!", "Great aim!", "Bullseye!"];
const pinTier = d => { const i = PIN_RINGS.findIndex(r => d <= r); return i < 0 ? -1 : 4 - i; };

// ---------------- the questions ----------------
const KINDS = {
  town: { icon: "🏘️", kind: "Towns", w: 0, q: n => `Name a town or city in ${n}.`, rule: () => "Anywhere with over 1,000 people. The signposted towns count, but everyone can see those." },
  region: { icon: "🗺️", kind: "Regions", w: 3, q: (n, a) => `Name one of ${poss(n)} ${a.n} ${a.pl}.`, rule: () => "English or local names both count." },
  neighbour: { icon: "🧭", kind: "Neighbours", w: 2, q: n => `Name a country that borders ${n}.`, rule: (n, a) => `${cap1(n)} shares a land border with ${a.n} countries.` },
  people: { icon: "⭐", kind: "Famous people", w: 4, q: n => `Name a famous person born in ${n}.`, rule: () => "Anyone born there, past or present, with Wikipedia pages in lots of languages. A surname is enough if only one of them has it." },
  river: { icon: "🌊", kind: "Rivers", w: 2, nature: true, q: n => `Name a river that flows through ${n}.`, rule: () => "Any river with part of its course there. You can leave out the word “river”." },
  lake: { icon: "💧", kind: "Lakes", w: 1.2, nature: true, q: n => `Name a lake in ${n}.`, rule: () => "Natural lakes and big reservoirs. You can leave out the word “lake”." },
  mountain: { icon: "⛰️", kind: "Mountains", w: 1.5, nature: true, q: n => `Name a mountain or volcano in ${n}.`, rule: () => "Peaks and volcanoes, big or small. “Mount” is optional." },
  island: { icon: "🏝️", kind: "Islands", w: 1.6, nature: true, q: n => `Name an island that’s part of ${n}.`, rule: () => "Big or small, lived on or not." },
  club: { icon: "⚽", kind: "Football", w: 2, q: n => `Name a football club from ${n}.`, rule: () => "Men’s clubs. You can leave out FC, AC and the like." },
  company: { icon: "🏷️", kind: "Brands", w: 2.5, q: n => `Name a company or brand from ${n}.`, rule: () => "Businesses based there. You can leave out Ltd, Inc. and the like." },
  language: { icon: "💬", kind: "Languages", w: 1, q: n => `Name a language spoken in ${n}.`, rule: (n, a) => `We count ${a.n} languages.` },
  pin: { icon: "📍", kind: "Map" }
};

export function questionsFor(m, seed) {
  const r = rng(`journey2|${seed}|${m.iso}`);
  const name = placeName(COUNTRY[m.iso].name), ask = m.ask || {};
  const make = type => ({ type, ...KINDS[type], q: KINDS[type].q(name, ask[type]), rule: KINDS[type].rule(name, ask[type]), spec: ask[type] });
  const chosen = ask.town ? [make("town")] : [];
  // somewhere off the signposts to find on the map
  const onRoute = new Set(m.stops.map(s => norm(s.n)));
  const spots = m.cities.filter(t => !onRoute.has(norm(t.n)) && t.x > 40 && t.x < W - 40 && t.y > 40 && t.y < H - 40).slice(0, 8);
  const pin = spots.length ? spots[Math.floor(r() * spots.length)] : null;
  const want = STEPS - chosen.length - (pin ? 1 : 0);
  let pool = Object.keys(ask).filter(k => k !== "town" && KINDS[k]);
  // questions where even the best-known answer is obscure come up less often
  const weight = k => KINDS[k].w * [1, 1, 0.4, 0.15, 0.1][Math.max(0, ask[k].t.findIndex(l => l.length))];
  const picked = [];
  for (let pass = 0; pass < 2 && picked.length < want; pass++) {
    // first pass keeps to one nature question; the second fills any gap
    let left = pool.filter(k => !picked.includes(k) && (pass || !KINDS[k].nature || !picked.some(p => KINDS[p].nature)));
    while (picked.length < want && left.length) {
      let t = r() * left.reduce((s, k) => s + weight(k), 0), i = 0;
      for (; i < left.length - 1; i++) { t -= weight(left[i]); if (t < 0) break; }
      const [k] = left.splice(i, 1);
      if (!pass && KINDS[k].nature && picked.some(p => KINDS[p].nature)) continue;
      picked.push(k);
    }
  }
  chosen.push(...shuffle(r, picked).map(make));
  if (pin) chosen.splice(Math.min(2, chosen.length), 0, { type: "pin", ...KINDS.pin, target: pin,
    q: `Drop a pin on ${pin.n}.`, rule: `${pin.cap ? "It’s the capital. " : ""}About ${people(pin.pop)} people live there. Tap the map, then lock it in.` });
  return chosen.slice(0, STEPS);
}

// ---------------- matching typed answers ----------------
const STRIP = {
  river: [/^(river|rio|riviere|fleuve|oued|wadi|ribeira|rivière) (of |de |do |da )?/, / (river|rivier|fluss|nehri|creek)$/],
  lake: [/^(lake|lac|lago|loch|lough|laguna|lagoa|reservoir) (of |de |du |di )?/, / (lake|lagoon|reservoir|see|meer|jezero|jarvi|gol|nuur)$/],
  mountain: [/^(mount|mt|mont|monte|pico|pic|cerro|gunung|jabal|jebel|djebel|volcan|volcano|nevado|sliabh) (de |del |du |di )?/, / (mountain|mountains|mount|peak|volcano|hill|massif|san|yama|dake)$/],
  island: [/^(isla|ilha|ile|isle of|island of|nosy|pulau|ko) (de |da |do )?/, / (island|islands|isle|insel|eiland|adasi|shima|jima)$/],
  region: [/^(county|province|state|region|department|governorate|prefecture|district|canton|municipality|emirate|city) of /, / (county|province|region|state|department|governorate|prefecture|district|division|oblast|voivodeship|canton|municipality|krai|emirate|parish|autonomous region)$/, /^(county|co|contae) /],
  language: [/ language$/],
  town: [/ city$/]
};
const CLUB_WORDS = /\b(fc|afc|cf|sc|ac|fk|sk|nk|bk|if|ff|cd|ud|sd|rcd|sv|vfl|vfb|tsv|ssc|club|football|futbol|futebol|calcio|a f c|f c|s c|c f)\b|\b\d{2,4}\b/g;
const CO_TAIL = /( (inc|ltd|limited|plc|ag|se|sa|s a|spa|s p a|nv|n v|bv|ab|asa|oyj|gmbh|co|corp|corporation|company|group|holdings|holding|motor|motors|international|industries|kk))+$/;
function keysOf(text, type) {
  const n = norm(text), out = new Set();
  if (!n) return out;
  out.add(n);
  let s = n;
  for (const re of STRIP[type] || []) s = s.replace(re, "");
  if (type === "club") s = s.replace(CLUB_WORDS, " ");
  if (type === "company") s = s.replace(CO_TAIL, "");
  s = s.replace(/\s+/g, " ").trim();
  if (s.length >= 3) out.add(s);
  if (type === "people") {
    const w = n.split(" ");
    if (w.length >= 3) out.add(`${w[0]} ${w.at(-1)}`);
    // "van Gogh", "da Vinci", "de Gaulle"
    if (w.length >= 3 && /^(van|von|de|da|di|du|del|della|le|la|al|el|bin|ibn|mac|ter|ten|dos|das)$/.test(w.at(-2))) out.add(`${w.at(-2)} ${w.at(-1)}`);
  }
  for (const k of [...out]) out.add(k.replace(/ /g, ""));
  return out;
}
export function answerIndex(spec, type) {
  const map = new Map(), surnames = new Map(), entries = [];
  spec.t.forEach((list, tier) => list.forEach(row => {
    const names = row.split("|"), e = { name: names[0], tier, i: entries.length };
    entries.push(e);
    for (const nm of names) for (const k of keysOf(nm, type)) { const had = map.get(k); if (!had || had.tier > tier) map.set(k, e); }
    if (type === "people") {
      const w = norm(names[0]).split(" ");
      if (w.length > 1 && w.at(-1).length >= 4) { const k = w.at(-1); if (!surnames.has(k)) surnames.set(k, []); surnames.get(k).push(e); }
    }
  }));
  return { map, surnames, entries };
}
export function check(idx, input, type) {
  const g = norm(input);
  if (!g) return { kind: "empty" };
  for (const k of keysOf(input, type)) { const e = idx.map.get(k); if (e) return { kind: "hit", e }; }
  if (type === "people" && !g.includes(" ")) {
    const list = idx.surnames.get(g);
    if (list?.length === 1) return { kind: "hit", e: list[0] };
    if (list?.length > 1) return { kind: "many" };
  }
  // a slip of the keys: offer the nearest answers
  const allowed = g.length <= 4 ? 0 : g.length <= 7 ? 1 : g.length <= 12 ? 2 : 3;
  const near = new Map();
  if (allowed) for (const [k, e] of idx.map) {
    if (Math.abs(k.length - g.length) > allowed) continue;
    const d = distance(g, k);
    if (d <= allowed && (!near.has(e) || near.get(e) > d)) near.set(e, d);
  }
  const close = [...near].sort((a, b) => a[1] - b[1] || a[0].tier - b[0].tier).slice(0, 3).map(x => x[0]);
  return close.length ? { kind: "near", close } : { kind: "miss" };
}
// the best-known answer, and a famous-ish rare one, for the reveal
const commonest = spec => spec.t.find(l => l.length)?.[0].split("|")[0];
const rarer = (spec, tier) => spec.t.slice(tier + 1).reverse().find(l => l.length)?.[0].split("|")[0];
const sampleAnswers = spec => [...new Set([0, 2, 4].map(t => spec.t[t]?.[0]?.split("|")[0]).filter(Boolean))];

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

function drawMap(box, m, avatar) {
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

  let k = 1, f = 0, raf = 0, here = { x: m.stops[0].x, y: m.stops[0].y }, dropOff = null;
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
    // tap anywhere to drop a pin (tap again to move it)
    pinMode(onDrop) {
      dropOff?.();
      svg.classList.add("dropping");
      const handler = e => {
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
        const x = Math.min(W - 4, Math.max(4, p.x)), y = Math.min(H - 4, Math.max(4, p.y));
        pinsG.replaceChildren();
        const g = svgEl("g", { class: "jr-pin mine", "data-x": x, "data-y": y }, pinsG);
        svgEl("path", { d: "M0 0C-5-9-15-15-15-27a15 15 0 1 1 30 0C15-15 5-9 0 0z", class: "jr-pin-body" }, g);
        svgEl("circle", { cx: 0, cy: -27, r: 5.5, class: "jr-pin-dot" }, g);
        place(g, x, y);
        sfx("tap"); onDrop({ x, y });
      };
      svg.addEventListener("click", handler);
      dropOff = () => { svg.removeEventListener("click", handler); svg.classList.remove("dropping"); dropOff = null; };
    },
    // show where the place really is, joined to the guess
    revealPin(guess, target) {
      dropOff?.();
      extras.replaceChildren(); svg.classList.add("revealing");
      if (guess) svgEl("path", { class: "jr-crow", d: `M${guess.x} ${guess.y}L${target.x} ${target.y}`, "stroke-width": 3 * k, "stroke-dasharray": `${8 * k} ${7 * k}` }, extras);
      const g = svgEl("g", { class: "jr-dot target", "data-x": target.x, "data-y": target.y }, extras);
      svgEl("circle", { r: 8 }, g);
      const lab = svgEl("text", { x: 0, y: -15, "text-anchor": "middle" }, g); lab.textContent = target.n;
      place(g, target.x, target.y);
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
    clear() { dropOff?.(); pinsG.replaceChildren(); extras.replaceChildren(); svg.classList.remove("revealing"); },
    set(to) { f = to; paint(); },
    stop() { cancelAnimationFrame(raf); ro.disconnect(); dropOff?.(); }
  };
}

// ---------------- records ----------------
// rec.a holds one entry per question: { t: tier (-1 missed), p: % of the road, g: the answer, d: km off for pins }.
// Trips from before open answers ({ c, p }) keep their old green and yellow squares.
const markOf = x => x.t !== undefined ? (x.t >= 0 ? TIERS[x.t].mark : MISS) : OLD_MARK[x.p >= 17 ? "g" : x.p > 0 ? "y" : "x"];
export const journeyMarks = rec => rec.a.map(markOf).join("");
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
  return `🚗 Daily Journey #${stackNumber(day)} · ${flagEmoji(rec.iso)} ${nameOf(rec.iso)}\n${journeyMarks(rec)} ${commas(rec.km)} km (${rec.s}%)`;
}

// The card on the home page, with the country's outline and today's road.
export function journeyCard(state, day) {
  const rec = state.journeys?.[day], iso = rec?.iso || journeyIso(day), c = COUNTRY[iso];
  return `<article class="card jr-card" data-jr-card="${iso}">
    <a class="jr-card-map" href="#journey" tabindex="-1" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}"></svg></a>
    <div class="jr-card-copy"><p class="kicker">Daily Journey <span>#${stackNumber(day)}</span></p><h2>${flagEmoji(iso)} ${esc(c.name)}</h2>
    ${rec?.done ? `<p>You travelled <b>${commas(rec.km)} km</b> · ${rec.s}% of the way</p><p class="jr-card-marks">${journeyMarks(rec)}</p><a class="btn" href="#journey">See your trip</a>`
      : `<p>Today's road trip crosses ${esc(c.name)}. Five open questions about it: the rarer your answer, the further you drive.</p><a class="btn primary" href="#journey">${rec?.a?.length ? "Carry on driving" : "Start the trip"} →</a>`}</div></article>`;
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
  <p class="jr-credit">Maps from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>. Places from <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0). Answers from GeoNames and <a href="https://www.wikidata.org/" target="_blank" rel="noopener">Wikidata</a> (CC0); rarity is our estimate of how well known each answer is. Straight-line distances.</p>`;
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
  let rec = practice ? null : state.journeys[day] || null;
  // a trip half-driven under the old multiple-choice rules starts again
  if (rec && !rec.done && !rec.v) rec = null;
  let current = null; // the question on screen: { q, t, done }
  const map = drawMap(mapBox, m, state.me?.avatar);
  page.cleanup.push(() => { map.stop(); current?.t?.stop(); typing(false); });
  const totalKm = m.stops.at(-1).km;
  // map units to km, from the straight legs between stops
  const legUnits = m.stops.slice(1).reduce((s, st, i) => s + Math.hypot(st.x - m.stops[i].x, st.y - m.stops[i].y), 0);
  const kmPerUnit = legUnits ? totalKm / legUnits : 1;
  $("[data-jr-sub]", main).textContent = `${m.stops.length} stops · ${commas(totalKm)} km · ${m.stops[0].n} to ${m.stops.at(-1).n}`;
  mapBox.addEventListener("jr-progress", e => { bar.style.width = `${e.detail.f * 100}%`; kmEl.textContent = `${commas(e.detail.km)} km`; });
  const progress = () => rec ? rec.a.reduce((s, x) => s + x.p, 0) / 100 : 0;
  map.set(progress());
  requestAnimationFrame(() => map.layout());

  const onKey = e => {
    if (e.target.matches?.("input, textarea, button") || document.querySelector("dialog[open]")) return;
    if (e.key !== "Enter") return;
    const b = $("[data-jr-next]:not([hidden]):not(:disabled), [data-jr-go], [data-jr-lock]:not(:disabled)", panel);
    if (b) { e.preventDefault(); b.click(); }
  };
  document.addEventListener("keydown", onKey);
  page.cleanup.push(() => document.removeEventListener("keydown", onKey));

  const save = () => { if (!practice) { state.journeys[day] = rec; ctx.save(); } };
  const legend = `<p class="jr-legend" aria-label="Rarity, from common to legendary">${TIERS.map(t => `<span>${t.mark} ${t.name}</span>`).join("")}</p>`;

  function intro() {
    const resuming = rec?.a?.length;
    panel.innerHTML = `<div class="jr-intro">
      <span class="chip">${practice ? "Random trip" : "Daily Journey"}</span>
      <h2>${resuming ? "Back on the road" : `Road trip: ${esc(c.name)}`}</h2>
      ${resuming ? `<p>You're ${rec.a.length} question${rec.a.length === 1 ? "" : "s"} in, at ${commas(map.kmAt(map.f))} km. ${STEPS - rec.a.length} to go.</p>`
        : `<ol class="jr-how"><li><b>5 open questions</b> about ${esc(c.name)}. No choices: type any right answer</li><li><b>Rarer answers drive further.</b> A common answer moves you ${TIERS[0].p}% of the way, a legendary one ${TIERS[4].p}%</li><li><b>${ASK_LIMIT / 1000} seconds each.</b> Wrong guesses cost nothing, so keep trying</li></ol>${legend}`}
      <button class="btn primary big" type="button" data-jr-go>${resuming ? "Keep driving" : "Start driving"} <span aria-hidden="true">→</span></button>
      ${practice ? "" : `<p class="muted small">Everyone gets the same country and questions today. Leaving mid-question counts it as missed.</p>`}</div>`;
    $("[data-jr-go]", panel).addEventListener("click", () => {
      if (!rec) { rec = { iso: m.iso, a: [], v: 2 }; save(); }
      sfx("tap"); driving(true); ask(rec.a.length);
      if (matchMedia("(max-width: 860px)").matches) window.scrollTo({ top: 0, behavior: "instant" });
      requestAnimationFrame(() => map.layout());
    });
  }

  function ask(i) {
    if (page.stopped) return;
    const q = qs[i], limit = q.type === "pin" ? PIN_LIMIT : ASK_LIMIT;
    map.clear();
    if (!practice) { rec.at = i; save(); }
    panel.innerHTML = `<div class="jr-q jr-q-${q.type}">
      <div class="jr-q-top"><span class="kind"><span aria-hidden="true">${q.icon}</span> ${esc(q.kind)}</span><span class="jr-count">${[...Array(STEPS)].map((_, k) => `<i class="${k < i ? "done" : k === i ? "now" : ""}"></i>`).join("")}<b>${i + 1}/${STEPS}</b></span></div>
      <div class="clock"><i></i><span>${limit / 1000}</span></div>
      <h2 class="ask">${esc(q.q)}</h2>
      <p class="jr-rule">${esc(q.rule)}</p>
      ${q.type === "pin" ? `<button class="btn primary wide jr-lock" type="button" data-jr-lock disabled>Tap the map to drop your pin</button>`
        : `<form class="jr-answer" autocomplete="off"><input name="guess" type="text" enterkeyhint="go" autocapitalize="words" autocorrect="off" spellcheck="false" maxlength="80" placeholder="Type any answer…" aria-label="Your answer"><button class="btn primary" type="submit">Go</button></form>
          <p class="jr-said" aria-live="polite"></p><ul class="jr-tried" aria-label="Tried so far"></ul>`}
      <div class="jr-reveal" hidden></div>
      <button class="btn primary wide" type="button" data-jr-next hidden></button></div>`;
    const fill = $(".clock i", panel), secs = $(".clock span", panel), clock = $(".clock", panel);
    let lastSec = limit / 1000, timeUp = () => {};
    const t = timer(limit, {
      onTick(left) {
        fill.style.transform = `scaleX(${left / limit})`;
        const s = Math.ceil(left / 1000); secs.textContent = s;
        clock.classList.toggle("low", left < 5000);
        if (s !== lastSec && s <= 5 && s > 0) sfx("tick");
        lastSec = s;
      },
      onEnd: () => timeUp()
    });
    current = { q, t, done: false };
    page.asking = true;

    if (q.type === "pin") {
      let spot = null;
      const lock = $("[data-jr-lock]", panel);
      const settle = p => {
        const d = Math.hypot(p.x - q.target.x, p.y - q.target.y), tier = pinTier(d);
        map.revealPin(p, q.target);
        done({ t: tier, p: tier >= 0 ? TIERS[tier].p : 0, d: Math.round(d * kmPerUnit) });
      };
      map.pinMode(p => { spot = p; lock.disabled = false; lock.textContent = "Lock in my pin"; });
      lock.addEventListener("click", () => spot && !current.done && settle(spot));
      timeUp = () => spot ? settle(spot) : (map.revealPin(null, q.target), done({ t: -1, p: 0 }));
    } else {
      const idx = answerIndex(q.spec, q.type);
      const form = $(".jr-answer", panel), input = $("input", form), said = $(".jr-said", panel), tried = $(".jr-tried", panel), seen = new Set();
      const guess = (text, entry) => {
        if (current.done || page.stopped) return;
        const res = entry ? { kind: "hit", e: entry } : check(idx, text, q.type);
        if (res.kind === "empty") return;
        if (res.kind === "hit") return done({ t: res.e.tier, p: TIERS[res.e.tier].p, g: res.e.name });
        form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
        if (res.kind === "many") { said.innerHTML = `<b>Which one?</b> More than one of them is called ${esc(cap1(norm(text)))}. Add a first name.`; return; }
        if (res.kind === "near") {
          said.innerHTML = `<b>Did you mean</b> ${res.close.map(e => `<button class="jr-dym" type="button" data-i="${e.i}">${esc(e.name)}</button>`).join(" ")}<b>?</b>`;
          $$(".jr-dym", said).forEach(b => b.addEventListener("click", () => guess("", idx.entries[+b.dataset.i])));
          return;
        }
        const k = norm(text);
        if (!seen.has(k)) { seen.add(k); tried.insertAdjacentHTML("afterbegin", `<li>${esc(text.trim().slice(0, 40))}</li>`); }
        said.innerHTML = `<b>Not on our list.</b> Keep trying!`;
        sfx("tap"); input.select();
      };
      form.addEventListener("submit", e => { e.preventDefault(); guess(input.value); });
      // tapping Go or a suggestion keeps the keyboard up, so nothing jumps under the finger
      panel.addEventListener("pointerdown", e => { if (e.target.closest(".jr-answer button, .jr-dym") && document.activeElement === input) e.preventDefault(); });
      input.addEventListener("focus", () => typing(true));
      input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) typing(false); }, 200));
      timeUp = () => done({ t: -1, p: 0 });
      input.focus({ preventScroll: true });
    }

    function done(ans) {
      if (current.done || page.stopped) return;
      current.done = true; page.asking = false; t.stop(); typing(false);
      rec.a.push(ans); delete rec.at;
      const finished = rec.a.length >= STEPS;
      if (finished) finish(); else save();
      $(".jr-q", panel).classList.add("answered");
      $$(".jr-answer input, .jr-answer button, .jr-dym", panel).forEach(el => { el.disabled = true; });
      $(".jr-answer input", panel)?.blur();
      $("[data-jr-lock]", panel)?.setAttribute("hidden", "");
      const gained = map.kmAt(Math.min(1, progress())) - map.kmAt(map.f);
      const tier = ans.t >= 0 ? TIERS[ans.t] : null;
      const rv = $(".jr-reveal", panel);
      rv.hidden = false; rv.className = `jr-reveal ${tier ? `t${ans.t}` : "miss"}`;
      const head = tier ? `<div class="jr-tier"><span class="mark" aria-hidden="true">${tier.mark}</span><b>${tier.name}</b><span class="km">+${commas(gained)} km</span></div>`
        : `<div class="jr-tier"><span class="mark" aria-hidden="true">${MISS}</span><b>${q.type === "pin" && ans.d != null ? "Too far away" : "Out of time"}</b><span class="km">+0 km</span></div>`;
      if (q.type === "pin") {
        rv.innerHTML = `${head}<p>${ans.d != null ? `Your pin landed <b>${commas(ans.d)} km</b> from ${esc(q.target.n)}.` : `No pin dropped. ${esc(q.target.n)} is marked on the map.`}${tier ? ` ${PIN_LINES[ans.t]}` : " The car stalls."}</p>`;
      } else if (tier) {
        rv.innerHTML = `${head}<p><b>${esc(ans.g)}.</b> ${esc(tier.line)}</p>
          <p class="jr-also">${commonest(q.spec) !== ans.g ? `Most people say ${esc(commonest(q.spec))}. ` : ""}${rarer(q.spec, ans.t) ? `Rarer still: ${esc(rarer(q.spec, ans.t))}. ` : ""}${commas(q.spec.n)} answers count.</p>`;
        if (q.type === "town") { const spot = m.cities.find(x => norm(x.n) === norm(ans.g)); if (spot) map.show([spot]); }
      } else {
        rv.innerHTML = `${head}<p>The car stalls. You could have said ${esc(listOr(sampleAnswers(q.spec)))}.</p>`;
      }
      sfx(tier ? (ans.t >= 3 ? "win" : "good") : "bad");
      if (tier) bubble(`+${commas(gained)} km`);
      const next = $("[data-jr-next]", panel);
      next.textContent = finished ? "See how far you got →" : "Next question →";
      next.disabled = true; next.hidden = false;
      map.go(Math.min(1, progress()), tier ? 1300 : 300).then(() => {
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
    const recap = rec.v ? `<ul class="recap">${qs.map((q, i) => {
      const a = rec.a[i];
      if (!a) return "";
      const tier = a.t >= 0 ? TIERS[a.t] : null;
      const said = q.type === "pin" ? (a.d != null ? `Pin ${commas(a.d)} km from ${q.target.n}` : `No pin for ${q.target.n}`) : a.g || "No answer";
      return `<li class="${tier ? "ok" : "no"}"><span aria-hidden="true">${tier ? tier.mark : MISS}</span><span><small>${esc(q.kind)}</small>${esc(said)}</span>${tier ? `<b>${tier.name} +${a.p}%</b>` : "<b>+0%</b>"}</li>`;
    }).join("")}</ul>${legend}` : "";
    panel.innerHTML = `<div class="jr-result">
      <span class="chip">${practice ? "Random trip" : `Daily Journey #${stackNumber(day)}`}</span>
      <div class="result-score"><b data-count>0</b><span>km</span></div>
      <p class="jr-of">of ${commas(totalKm)} km · ${rec.s}% of the way</p>
      <p class="verdict">${esc(verdict)}</p>
      <p class="emoji-row" aria-label="Your five answers">${journeyMarks(rec)}</p>
      <div class="row center">
        ${practice ? `<button class="btn primary" type="button" data-jr-again>Another random trip</button>` : `<button class="btn primary" type="button" data-jr-share>Share your trip</button><a class="btn" href="#trip">Take a random trip</a>`}
      </div>
      ${recap}
      ${practice ? "" : `<p class="muted small">A new country in <b data-countdown></b></p>`}</div>`;
    countUp($("[data-count]", panel), rec.km, 900);
    $("[data-countdown]", panel)?.replaceChildren(document.createTextNode(ctx.countdown()));
    $("[data-jr-share]", panel)?.addEventListener("click", () => ctx.share(journeyShare(rec, day), `${ctx.siteUrl}#journey`, "Share your trip"));
    $("[data-jr-again]", panel)?.addEventListener("click", () => renderJourney(main, ctx, { practice: true }));
    map.set(rec.s / 100);
    if (fresh) { sfx(rec.s >= 60 ? "win" : rec.s >= 30 ? "good" : "bad"); if (rec.s >= 75) confetti(["#00693b", "#e6a817", "#ffffff", "#6be3a8", "#ff5a36"]); }
  }

  // where were we?
  if (practice) rec = null;
  if (rec?.done) return result(false);
  if (rec && Number.isInteger(rec.at) && rec.at === rec.a.length) {
    rec.a.push({ t: -1, p: 0 }); delete rec.at;
    if (rec.a.length >= STEPS) { finish(); map.set(progress()); return result(false); }
    save(); map.set(progress()); ctx.toast("You left mid-question, so that one counts as missed");
  }
  intro();
}

const typing = on => document.documentElement.classList.toggle("jr-typing", on);
const listOr = items => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
