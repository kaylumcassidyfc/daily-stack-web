"""Build the Footy Grid data.

out/footy.json      players for the browser: [name, born, fame, [team indices], keeper]
out/footy-index.js  the clubs/countries and a long list of checked grids (rows, columns)
"""
import json, re, pathlib, random, collections, math, unicodedata

HERE = pathlib.Path(__file__).parent
OUT = HERE / "out"; OUT.mkdir(exist_ok=True)
Q = lambda s: re.sub(r"[<>]|http://www.wikidata.org/entity/", "", s)
unq = lambda s: re.sub(r'"(@en)?$', "", s).lstrip('"')

CLUBS = json.loads((HERE / "clubs.json").read_text())
NT = json.loads((HERE / "national.json").read_text())
# The countries a grid can ask about (enough Premier League-era players to fill cells).
NATIONS = ["IE", "GB-ENG", "GB-SCT", "GB-WLS", "GB-NIR", "FR", "ES", "PT", "NL", "DE", "IT", "BE", "DK", "NO", "SE",
           "BR", "AR", "US", "NG", "CI", "SN", "GH", "AU", "HR", "UY", "CM", "JM", "CO", "CH", "PL", "CZ", "IS", "FI",
           "GR", "TR", "MA", "EG", "AT", "RS", "JP", "KR", "MX", "CL", "DZ", "ML", "CA", "NZ", "TT", "ZA", "IL"]
NAT_NAME = {v["iso"]: v["name"] for v in NT.values()}
NAT_NAME.update({"IE": "Ireland", "US": "USA", "CI": "Ivory Coast", "KR": "South Korea", "CZ": "Czech Republic", "TT": "Trinidad and Tobago"})
NT_ISO = {q: v["iso"] for q, v in NT.items()}
HOME_Q = {"Q21": "GB-ENG", "Q22": "GB-SCT", "Q25": "GB-WLS", "Q26": "GB-NIR"}
CLUB_IX = {c["q"]: i for i, c in enumerate(CLUBS)}
NAT_IX = {iso: len(CLUBS) + i for i, iso in enumerate(NATIONS)}
KEEPER = len(CLUBS) + len(NATIONS)  # the "Goalkeeper" category

# ---------- read ----------
links = collections.defaultdict(set)
for line in (HERE / "raw_links.tsv").read_text().splitlines()[1:]:
    p, t = line.split("\t"); links[Q(p)].add(Q(t))
players = {}
for line in (HERE / "raw_players.tsv").read_text().splitlines()[1:]:
    p, label, sl, born, sport, citizen, keeper, homes = (line.split("\t") + [""] * 8)[:8]
    p = Q(p); name = unq(label)
    if not name or re.match(r"^Q\d+$", name): continue
    players[p] = dict(q=p, name=name, fame=int(sl or 0), born=int(born) if born else 0,
                      sport={s for s in unq(sport).split(",") if s}, citizen={s for s in unq(citizen).split(",") if s},
                      homes={HOME_Q[Q(h)] for h in unq(homes).split(",") if h}, keeper=bool(keeper))
aliases = collections.defaultdict(list)
for line in (HERE / "raw_alias.tsv").read_text().splitlines()[1:]:
    p, a = line.split("\t"); aliases[Q(p)].append(unq(a))

def keep(p):
    if p["born"] and p["born"] > 2009: return False
    return (p["born"] >= 1950) or p["fame"] >= 15

def plain(s):
    s = unicodedata.normalize("NFKD", s.replace("ø", "o").replace("Ø", "O").replace("ß", "ss").replace("đ", "d").replace("ł", "l").replace("Ł", "L"))
    return re.sub(r"[^a-z0-9 ]", "", "".join(ch for ch in s if not unicodedata.combining(ch)).lower().replace("-", " ")).strip()

rows = []
for q, p in players.items():
    if not keep(p): continue
    t = links.get(q, set())
    clubs = sorted(CLUB_IX[x] for x in t if x in CLUB_IX)
    if not any(CLUBS[i]["home"] for i in clubs): continue
    caps = {NT_ISO[x] for x in t if x in NT_ISO}
    # nationality: caps first, then the country they play for, then citizenship
    nats = caps | p["sport"] | p["homes"]
    if not nats: nats = p["citizen"] - {"GB"}
    strict = caps | p["homes"] | (p["sport"] if not caps else set())
    p.update(clubs=clubs, nats=sorted(n for n in nats if n in NAT_IX), strict=strict)
    al = []
    for a in aliases.get(q, []):
        if p["fame"] < 12: break
        pa, pn = plain(a), plain(p["name"])
        if not pa or pa == pn or len(a.split()) > 2 or len(pa) < 3: continue
        if pn.endswith(" " + pa) or pa in al: continue  # surnames already match on their own
        al.append(a)
    p["alias"] = al[:3]
    rows.append(p)
rows.sort(key=lambda p: (-p["fame"], p["name"]))
print("players", len(rows))

# ---------- grids ----------
CLUB_SETS = collections.defaultdict(set); STRICT = collections.defaultdict(set); FAME = {}
for i, p in enumerate(rows):
    FAME[i] = p["fame"]
    for c in p["clubs"]: CLUB_SETS[c].add(i); STRICT[c].add(i)
    for n in p["nats"]: CLUB_SETS[NAT_IX[n]].add(i)
    for n in p["strict"]:
        if n in NAT_IX: STRICT[NAT_IX[n]].add(i)
    if p["keeper"]: CLUB_SETS[KEEPER].add(i); STRICT[KEEPER].add(i)

def cell(a, b):
    s = STRICT[a] & STRICT[b]
    known = sorted((FAME[i] for i in s), reverse=True)
    return s, known

home = [i for i, c in enumerate(CLUBS) if c["home"]]
LOI = {i for i, c in enumerate(CLUBS) if c["short"] in ("SHA", "BOH", "SHE", "STP", "DUN", "DRY", "COR")}
abroad = [i for i, c in enumerate(CLUBS) if not c["home"]]
# How often each shows up: bigger clubs and Ireland more often.
def club_weight(i):
    return math.sqrt(sum(1 for j in STRICT[i] if FAME[j] >= 25) + 1)
HW = {i: club_weight(i) for i in home}
AW = {i: club_weight(i) * (1.6 if CLUBS[i]["short"] in ("SHA", "BOH", "SHE", "STP", "DUN", "DRY", "COR") else 0.8) for i in abroad}
NW = {NAT_IX[n]: math.sqrt(sum(1 for j in STRICT[NAT_IX[n]] if FAME[j] >= 25) + 1) * (2.2 if n == "IE" else 1.4 if n.startswith("GB") else 1) for n in NATIONS}

SMALL_NATIONS = {k for k, w in NW.items() if w < 4}
BIG = sorted(home, key=lambda i: -HW[i])[:14]
print("big clubs", [CLUBS[i]["name"] for i in BIG])
def wpick(r, weights, avoid):
    items = [(k, w) for k, w in weights.items() if k not in avoid]
    tot = sum(w for _, w in items); x = r.random() * tot
    for k, w in items:
        x -= w
        if x <= 0: return k
    return items[-1][0]

def ok_cell(a, b):
    s, known = cell(a, b)
    if len(s) < 4: return None
    # at least two well-known answers (a little less known for League of Ireland and smaller countries)
    small = b in LOI or b in SMALL_NATIONS
    if small and (len(known) < 2 or known[1] < 18): return None
    if not small and (len(known) < 3 or known[0] < 40 or known[2] < 28): return None
    return len(s), known

r = random.Random(20261207)
grids, seen = [], set()
use = collections.Counter()
TEMPLATES = [("h", "h", "n"), ("h", "n", "a"), ("n", "n", "h"), ("h", "a", "n"), ("h", "n", "k"), ("h", "h", "a"), ("n", "a", "n"), ("n", "n", "n")]
TW = [5, 4, 3, 3, 1, 2, 1, 1]
def damp(weights):  # the more something has been used, the less likely it comes up again
    avg = (sum(use.values()) / max(1, len(use))) or 1
    return {k: w / (1 + use[k] / (avg * 1.5)) for k, w in weights.items()}
tries = 0
while len(grids) < 3000 and tries < 300000:
    tries += 1
    tpl = r.choices(TEMPLATES, TW)[0]
    cols = []
    for kind in tpl:
        if kind == "h": cols.append(wpick(r, damp(HW), set(cols)))
        elif kind == "a": cols.append(wpick(r, damp(AW), set(cols)))
        elif kind == "n": cols.append(wpick(r, damp(NW), set(cols)))
        else: cols.append(KEEPER)
    fits = [h for h in home if h not in cols and all(ok_cell(h, c) for c in cols)]
    if len(fits) < 3: continue
    w = damp({h: HW[h] for h in fits})
    rws = []
    for _ in range(3): rws.append(wpick(r, w, set(rws)))
    if sum(1 for x in rws + cols if x in BIG) < 2: continue  # mostly clubs people know
    key = (tuple(sorted(rws)), tuple(sorted(cols)))
    if key in seen: continue
    cells = [ok_cell(a, b) for a in rws for b in cols]
    # not every cell can be a giveaway: at least two cells with under 15 answers
    if sum(1 for c in cells if c[0] < 15) < 2: continue
    seen.add(key)
    use.update(rws + cols)
    r.shuffle(cols); r.shuffle(rws)
    grids.append(rws + cols)
r.shuffle(grids)
print("grids", len(grids), "tries", tries)
names = [c["name"] for c in CLUBS] + [NAT_NAME.get(n, n) for n in NATIONS] + ["Goalkeeper"]
print("most used", [(names[k], v) for k, v in use.most_common(15)])
print("least used", [(names[k], v) for k, v in use.most_common()[-15:]])
print("never", [names[k] for k in range(len(names)) if k not in use])

# ---------- write ----------
# Only teams that appear in some grid are kept, renumbered.
used = sorted({x for g in grids for x in g})
NEW = {old: k for k, old in enumerate(used)}
NICK = {"Manchester United": "Man Utd", "Manchester City": "Man City", "Tottenham Hotspur": "Spurs", "West Ham United": "West Ham",
        "Newcastle United": "Newcastle", "Nottingham Forest": "Nottm Forest", "Sheffield United": "Sheffield Utd", "Sheffield Wednesday": "Sheffield Wed",
        "Blackburn Rovers": "Blackburn", "Bolton Wanderers": "Bolton", "Charlton Athletic": "Charlton", "Birmingham City": "Birmingham",
        "Wigan Athletic": "Wigan", "Leicester City": "Leicester", "Paris Saint-Germain": "PSG", "Borussia Dortmund": "Dortmund",
        "St Patrick's Athletic": "St Pat's", "Inter Milan": "Inter", "Trinidad and Tobago": "Trinidad", "Czech Republic": "Czechia",
        "Northern Ireland": "N. Ireland", "Coventry City": "Coventry", "Norwich City": "Norwich", "Swansea City": "Swansea", "Cardiff City": "Cardiff",
        "Leeds United": "Leeds", "Stoke City": "Stoke", "Ipswich Town": "Ipswich", "Derby County": "Derby", "Hull City": "Hull"}
nick = lambda n: {"nick": NICK[n]} if n in NICK else {}
all_teams = [{"k": "club", "name": c["name"], **nick(c["name"]), "short": c["short"], "color": c["color"], "home": c["home"]} for c in CLUBS] \
      + [{"k": "nation", "name": NAT_NAME.get(n, n), **nick(NAT_NAME.get(n, n)), "iso": n} for n in NATIONS] + [{"k": "pos", "name": "Goalkeeper"}]
teams = [all_teams[i] for i in used]
grids = [[NEW[x] for x in g] for g in grids]
def tlist(p):
    t = p["clubs"] + [NAT_IX[n] for n in p["nats"]] + ([KEEPER] if p["keeper"] else [])
    return sorted(NEW[x] for x in t if x in NEW)
data = {"v": 1, "p": [[p["name"], p["born"], p["fame"], tlist(p), *([p["alias"]] if p["alias"] else [])] for p in rows]}
(OUT / "footy.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
js = ("// Footy Grid: the clubs and countries, and every grid in play (3 clubs down the side, 3 across the top).\n"
      "// Built by the content scripts from Wikidata (CC0). Players load from data/footy.json when you open the grid.\n"
      f"export const TEAMS = {json.dumps(teams, ensure_ascii=False, separators=(',', ':'))};\n"
      f"export const GRIDS = {json.dumps(grids, separators=(',', ':'))};\n")
(OUT / "footy-index.js").write_text(js)
print("teams", len(teams), "footy.json", len((OUT / "footy.json").read_bytes()), "index", len(js))
