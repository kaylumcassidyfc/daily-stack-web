"""Build data/charts.json for the two year-chart games (Box Office Top 5 and Critics' Top 5).

    python3 build_charts.py        # writes out/charts.json and prints a report

Sources (all cached in cache/, fetched politely by wiki.py):
- "YEAR in film" › Highest-grossing films (worldwide; US for some older years)
- "YEAR in video games" › Critically acclaimed games/titles (Metacritic averages)
- each film or game's own article (infobox, lead sentence, plot) for the hints
- Wikidata sitelink counts through QLever, as a measure of how well known each title is
Wikipedia text is CC BY-SA; credit Wikipedia in the app and README.
"""
import hashlib, json, os, re, subprocess, sys, html as H
from collections import defaultdict
from wiki import page_html, api, HERE
from tables import section_tables

FILM_YEARS = range(1977, 2026)
GAME_YEARS = range(1996, 2026)
OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


# ---------------- year tables ----------------
def col(header, *names):
    for i, h in enumerate(header):
        if any(n in h.lower() for n in names): return i
    return None

def money(text):
    m = re.search(r"\$\s?([\d,.]+)\s*(billion|million)?", text)
    if not m: return None
    v = float(m.group(1).replace(",", ""))
    if m.group(2) == "billion": v *= 1e9
    elif m.group(2) == "million": v *= 1e6
    return round(v)

def film_year(y):
    h = page_html(f"{y} in film")
    for heading, kind in (("Highest-grossing films", "Worldwide"), ("Highest-grossing films (U.S.)", "US")):
        tabs = section_tables(h, heading)
        if not tabs: continue
        t = tabs[0]; head = [c[0].lower() for c in t[0]]
        if "(u.s.)" in "".join(head) or heading.endswith("(U.S.)"): kind = "US"
        ti, di, gi = col(head, "title"), col(head, "distributor", "studio"), col(head, "gross", "box")
        if ti is None or gi is None: continue
        if "domestic" in head[gi] or "north america" in head[gi]: kind = "US"
        # older years only have a North American table, sometimes under the plain heading
        at = h.find("Highest-grossing_films")
        intro = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h[at:at + 9000])).lower()[:2500]
        if h[at:at + 40].lower().startswith("highest-grossing_films_(u.s.)") or ("north america" in intro and "worldwide" not in intro): kind = "US"
        rows = []
        for r in t[1:]:
            if len(r) <= max(ti, gi): continue
            g = money(r[gi][0])
            if not g or not r[ti][1]: continue
            rows.append({"title": r[ti][0], "link": r[ti][1], "dist": r[di][0] if di is not None else "", "gross": g})
        rows.sort(key=lambda x: -x["gross"])
        return kind, rows[:10]
    return None, []

def game_year(y):
    h = page_html(f"{y} in video games")
    tabs = section_tables(h, "Critically acclaimed")
    best = {}
    for t in tabs:
        head = [c[0].lower() for c in t[0]]
        ti = col(head, "game", "title"); si = col(head, "mc score", "metacritic", "average score", "score")
        pi, pubi, devi, dti = col(head, "platform"), col(head, "publisher"), col(head, "developer"), col(head, "release")
        if ti is None or si is None: continue
        for r in t[1:]:
            if len(r) <= max(ti, si) or not r[ti][1]: continue
            m = re.match(r"\s*(\d{2,3})", r[si][0])
            if not m: continue
            score = int(m.group(1))
            key = r[ti][1]
            plat = r[pi][0] if pi is not None and pi < len(r) else ""
            cur = best.get(key)
            if cur is None or score > cur["score"]:
                best[key] = {"title": r[ti][0], "link": key, "score": score, "plats": (cur or {}).get("plats", []),
                             "pub": r[pubi][0] if pubi is not None and pubi < len(r) else "",
                             "dev": r[devi][0] if devi is not None and devi < len(r) else ""}
            if plat and plat not in best[key]["plats"]: best[key]["plats"].append(plat)
    return list(best.values())


# ---------------- articles ----------------
def fetch_articles(links):
    links = sorted(set(links)); data = {}
    for i in range(0, len(links), 20):
        batch = links[i:i + 20]
        res = api({"action": "query", "titles": "|".join(batch), "prop": "revisions|pageprops|pageimages",
                   "rvprop": "content", "rvslots": "main", "ppprop": "wikibase_item", "piprop": "thumbnail",
                   "pithumbsize": "320", "pilicense": "any", "redirects": "1"}, "art_" + hashlib.md5("|".join(batch).encode()).hexdigest()[:16])
        q = res["query"]; alias = {}
        for kind in ("normalized", "redirects"):
            for x in q.get(kind, []): alias[x["from"]] = x["to"]
        pages = {p["title"]: p for p in q["pages"]}
        for l in batch:
            t = l
            for _ in range(3): t = alias.get(t, t)
            p = pages.get(t)
            if not p or "revisions" not in p: continue
            data[l] = {"text": p["revisions"][0]["slots"]["main"]["content"], "qid": p.get("pageprops", {}).get("wikibase_item"),
                       "img": (p.get("thumbnail") or {}).get("source", "")}
        print(f"  articles {min(i + 20, len(links))}/{len(links)}", flush=True)
    return data

def fame(qids):
    qids = sorted({q for q in qids if q}); out = {}
    for i in range(0, len(qids), 300):
        vals = " ".join("wd:" + q for q in qids[i:i + 300])
        query = f"PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wikibase: <http://wikiba.se/ontology#> SELECT ?i ?n WHERE {{ VALUES ?i {{ {vals} }} ?i wikibase:sitelinks ?n }}"
        r = subprocess.run(["curl", "-s", "-A", "DailyStackContentBuilder/1.0", "-H", "Accept: application/sparql-results+json",
                            "--data-urlencode", f"query={query}", "https://qlever.dev/api/wikidata"], capture_output=True, text=True)
        for b in json.loads(r.stdout)["results"]["bindings"]:
            out[b["i"]["value"].rsplit("/", 1)[1]] = int(b["n"]["value"])
    return out


# ---------------- wikitext ----------------
def template(text, name):
    m = re.search(r"\{\{\s*" + name, text, re.I)
    if not m: return ""
    depth, i = 0, m.start()
    while i < len(text):
        if text.startswith("{{", i): depth += 1; i += 2; continue
        if text.startswith("}}", i):
            depth -= 1; i += 2
            if not depth: return text[m.start():i]
            continue
        i += 1
    return ""

def params(tpl):
    out, depth, cur, i = {}, 0, "", 2
    body = tpl[2:-2]
    parts = []
    for ch_i, ch in enumerate(body):
        two = body[ch_i:ch_i + 2]
        if two in ("{{", "[["): depth += 1
        elif two in ("}}", "]]"): depth -= 1
        if ch == "|" and depth == 0: parts.append(cur); cur = ""
        else: cur += ch
    parts.append(cur)
    for p in parts[1:]:
        if "=" in p:
            k, v = p.split("=", 1); out[k.strip().lower()] = v.strip()
    return out

def clean(v, keep_lists=False):
    v = re.sub(r"<!--.*?-->", "", v, flags=re.S)
    v = re.sub(r"<ref[^>/]*/>", "", v); v = re.sub(r"<ref[^>]*>.*?</ref>", "", v, flags=re.S)
    v = re.sub(r"\{\{\s*(efn|sfn|refn|r|citation needed|cn|nbsp|dagger|by|according to whom)[^{}]*\}\}", "", v, flags=re.I)
    v = re.sub(r"<br\s*/?>", "\n", v)
    for _ in range(4):  # lists and wrappers, innermost first
        v = re.sub(r"\{\{\s*(?:plain ?list|flat ?list|unbulleted list|ubl|hlist|ubil|collapsible list|bulleted list|nowrap|nobr|small|lang\|[a-z-]+|nihongo|vgrelease|video game release|film date|start date)\s*\|?([^{}]*)\}\}",
                   lambda m: "\n".join(x for x in m.group(1).split("|") if x.strip() and "=" not in x), v, flags=re.I)
    v = re.sub(r"\{\{[^{}]*\}\}", "", v)
    v = re.sub(r"\{\{[^|{}]*\|", "", v).replace("}}", "").replace("{{", "")  # openers of list templates left unclosed
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", v)
    v = re.sub(r"\[https?://\S+ ([^\]]*)\]", r"\1", v)
    v = re.sub(r"'{2,}", "", v); v = re.sub(r"<[^>]+>", "", v); v = H.unescape(v)
    items = [re.sub(r"\s+", " ", x).strip(" *,;") for x in re.split(r"\n", v)]
    items = [x for x in items if x]
    return items if keep_lists else ", ".join(items)

def first_year(v):
    v = clean(v)  # only the visible release dates, not reference links
    ys = [int(y) for y in re.findall(r"\b(19[7-9]\d|20[0-3]\d)\b", v)]
    return min(ys) if ys else None

def first_month(v):
    for item in clean(v, keep_lists=True):
        y = re.search(r"\b(19|20)\d\d\b", item)
        for k, m in enumerate(MONTHS):
            if m in item or m[:3] + " " in item: return MONTHS[k]
        m = re.search(r"\b(?:19|20)\d\d\|(\d{1,2})\b", v)
        if m and 1 <= int(m.group(1)) <= 12: return MONTHS[int(m.group(1)) - 1]
    m = re.search(r"\b(?:19|20)\d\d\|(\d{1,2})\b", v)
    return MONTHS[int(m.group(1)) - 1] if m and 1 <= int(m.group(1)) <= 12 else ""

def body_after_infobox(text):
    box = template(text, "Infobox")
    rest = text.split(box, 1)[1] if box else text
    rest = re.sub(r"^\s*(\{\{[^{}]*\}\}\s*)+", "", rest)
    return rest

def lead_sentence(text):
    rest = body_after_infobox(text)
    para = next((p for p in rest.split("\n") if p.strip() and not p.strip().startswith(("{{", "[[File", "[[Image", "|", "}}", "<!--", "=="))), "")
    return clean(para)

def section_sentence(text, names):
    for n in names:
        m = re.search(r"\n==\s*" + n + r"\s*==\s*\n(.*?)(?=\n==[^=])", text, re.S | re.I)
        if not m: continue
        paras = [p for p in m.group(1).split("\n") if p.strip() and not p.strip().startswith(("{{", "[[File", "[[Image", "==", "|", "*", ":", "<!--"))]
        if not paras: continue
        plain = clean(paras[0])
        sents = re.split(r"(?<=[a-z0-9\)\"”])\. (?=[A-Z])", plain)
        s = sents[0].rstrip(".") + "."
        if len(s) < 70 and len(sents) > 1: s = s[:-1] + ". " + sents[1].rstrip(".") + "."
        if 30 <= len(s) <= 320: return s
        if len(s) > 320: return s[:300].rsplit(" ", 1)[0] + "…"
    return ""

NATIONS = r"(?:American|British|English|Scottish|Irish|Welsh|Canadian|Australian|New Zealand|French|German|Italian|Spanish|Japanese|Chinese|Hong Kong|Korean|South Korean|Indian|Mexican|Czech|Danish|Swedish|Norwegian|Dutch|Belgian|Russian|Soviet|Brazilian|Hungarian|Polish|Austrian|Swiss|South African|Taiwanese|Finnish|Icelandic|Israeli|Argentine)"
def film_genre(lead):
    m = re.search(r"\bis an? (?:\d{4} )?(.*?)\b(film|movie|picture)\b", lead)
    if not m: return ""
    g = m.group(1)
    g = re.sub(r"\b" + NATIONS + r"(?:[-–]" + NATIONS + r")*\b", "", g)
    g = re.sub(r"\b(independent|co-production|feature|live-action)\b", "", g)
    g = re.sub(r"[-–]\s*$", "", re.sub(r"\s+", " ", g)).strip(" ,-–")
    return g if 3 <= len(g) <= 60 else ""

def game_genre(box, lead):
    g = clean(box.get("genre", ""), keep_lists=True)
    if g: return ", ".join(g[:2])
    m = re.search(r"\bis an? (?:\d{4} )?(.*?)\bgame\b", lead)
    return m.group(1).strip() if m else ""

STOP = {"the", "a", "an", "of", "and", "in", "on", "to", "for", "at", "by", "with", "from", "part", "episode", "chapter", "vol", "volume", "edition", "movie", "film", "game", "ii", "iii", "iv", "2", "3", "4", "man", "men", "one", "two", "day", "night", "world", "life", "time", "new", "last", "first", "black", "white", "story", "love", "king", "war", "wars", "city", "house", "big", "little", "great", "lost"}
def mask(sentence, title):
    words = {w for w in re.findall(r"[A-Za-z][A-Za-z'’]+", title) if len(w) >= 3 and w.lower() not in STOP}
    out = sentence
    for w in sorted(words, key=len, reverse=True):
        out = re.sub(r"\b" + re.escape(w) + r"(?:'s|s)?\b", "▢▢▢", out, flags=re.I)
    return out


# ---------------- aliases ----------------
PREFIXES = r"^(?:Tom Clancy's|Sid Meier's|Marvel's|Disney's|Disney•Pixar's|Disney/Pixar's|Dr\. Seuss'|Peter Jackson's|Bram Stoker's|Mary Shelley's|Tim Burton's|Pokémon) "
def aliases(title, shared_prefix):
    out = set()
    base = re.sub(PREFIXES, "", title)
    if base != title: out.add(base)
    for t in {title, base}:
        if ":" in t or " – " in t or " - " in t:
            a, b = re.split(r":| – | - ", t, 1)
            a, b = a.strip(), b.strip()
            if len(b.split()) >= 2 or len(b) >= 8: out.add(b)
            if (len(a.split()) >= 2 or len(a) >= 9) and a.lower() not in shared_prefix: out.add(a)
        if "&" in t: out.add(t.replace("&", "and"))
    for t in list(out | {title}):
        roman = {" II": " 2", " III": " 3", " IV": " 4", " V": " 5", " VI": " 6", " VII": " 7", " VIII": " 8"}
        for r_, n in roman.items():
            if re.search(re.escape(r_) + r"\b", t): out.add(re.sub(re.escape(r_) + r"\b", n, t))
    out.discard(title)
    return sorted(out)


def main():
    films, games = {}, {}
    for y in FILM_YEARS:
        kind, rows = film_year(y)
        if len(rows) >= 5: films[y] = (kind, rows)
        else: print("no film chart", y, kind, len(rows))
    for y in GAME_YEARS:
        rows = game_year(y)
        if len(rows) >= 5: games[y] = rows
        else: print("no game chart", y, len(rows))
    links = [r["link"] for _, rows in films.values() for r in rows] + [r["link"] for rows in games.values() for r in rows]
    arts = fetch_articles(links)
    links_f = fame([a["qid"] for a in arts.values()])

    # a title's lead words shared by several titles ("Star Wars", "Harry Potter") are never an alias
    all_titles = [r["title"] for _, rows in films.values() for r in rows] + [r["title"] for rows in games.values() for r in rows]
    heads = defaultdict(int)
    for t in all_titles:
        if ":" in t or " – " in t or " - " in t: heads[re.split(r":| – | - ", t, 1)[0].strip().lower()] += 1
    shared = {h for h, n in heads.items() if n > 1}

    report = defaultdict(int)
    film_out = []
    for y, (kind, rows) in sorted(films.items()):
        items = []
        for r in rows:
            a = arts.get(r["link"])
            if not a: report["film no article"] += 1; continue
            box = params(template(a["text"], "Infobox film"))
            lead = lead_sentence(a["text"])
            story = section_sentence(a["text"], ["Plot", "Plot summary", "Synopsis", "Premise", "Story"])
            item = {"t": r["title"], "a": aliases(r["title"], shared), "g": r["gross"], "d": r["dist"].split(" / ")[0],
                    "f": links_f.get(a["qid"], 0), "img": a["img"],
                    "h": {"genre": film_genre(lead), "month": first_month(box.get("released", "")),
                          "dir": clean(box.get("director", ""), True)[:2], "cast": clean(box.get("starring", ""), True)[:3],
                          "story": mask(story, r["title"]) if story else ""}}
            for k in ("genre", "month", "story"): report[f"film {k}"] += bool(item["h"][k])
            report["film dir"] += bool(item["h"]["dir"]); report["film cast"] += bool(item["h"]["cast"]); report["film img"] += bool(item["img"])
            items.append(item)
        film_out.append({"y": y, "k": kind, "rows": items})

    game_out, dropped = [], []
    for y, rows in sorted(games.items()):
        items = []
        for r in rows:
            a = arts.get(r["link"])
            if not a: report["game no article"] += 1; continue
            box = params(template(a["text"], "Infobox video game"))
            fy = first_year(box.get("released", "") + " " + box.get("release", ""))
            # a Japanese or arcade release the year before is the same game; older than that is a port or remaster
            if fy and fy < y - 1: dropped.append(f"{y} {r['title']} (first out {fy})"); continue
            lead = lead_sentence(a["text"])
            story = section_sentence(a["text"], ["Plot", "Synopsis", "Story", "Premise", "Plot summary", "Gameplay"])
            series = clean(box.get("series", ""), True)
            item = {"t": r["title"], "a": aliases(r["title"], shared), "s": r["score"], "p": " / ".join(r["plats"][:3]),
                    "pub": r["pub"] or (clean(box.get("publisher", ""), True) or [""])[0],
                    "f": links_f.get(a["qid"], 0), "img": a["img"],
                    "h": {"genre": game_genre(box, lead), "month": first_month(box.get("released", "") or box.get("release", "")),
                          "dev": (clean(box.get("developer", ""), True) or [r["dev"]])[:2], "series": series[0] if series else "",
                          "story": mask(story, r["title"]) if story else ""}}
            items.append(item)
        game_out.append({"y": y, "rows": items})
    json.dump({"film": film_out, "game": game_out}, open(os.path.join(OUT, "raw.json"), "w"), ensure_ascii=False, indent=0)
    print(dict(report)); print("dropped re-releases:", len(dropped)); print("\n".join(dropped[:15]))

if __name__ == "__main__":
    main()
