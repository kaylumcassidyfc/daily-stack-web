"""Step 1 of 3: the clubs (clubs.json) and the men's national teams (national.json).
Then run fetch.py and build_footy.py."""
import json, pathlib, re, subprocess
HERE = pathlib.Path(__file__).parent
# men's national teams from Wikidata, via the public QLever endpoint
subprocess.run(["curl", "-s", "-A", "DailyStackContentBuilder/1.0", "--data-urlencode", f"query@{HERE / 'national_teams.rq'}",
                "-H", "Accept: text/tab-separated-values", "https://qlever.dev/api/wikidata", "-o", str(HERE / "national_teams.tsv")], check=True)

# home = British club: every grid has three of these down the side.
# colour = the club's main kit colour, for the badge dot.
CLUBS = [
  ("Q9617", "Arsenal", "ARS", "#ef0107", True), ("Q18711", "Aston Villa", "AVL", "#670e36", True),
  ("Q9616", "Chelsea", "CHE", "#034694", True), ("Q5794", "Everton", "EVE", "#003399", True),
  ("Q1130849", "Liverpool", "LIV", "#c8102e", True), ("Q50602", "Manchester City", "MCI", "#6cabdd", True),
  ("Q18656", "Manchester United", "MUN", "#da291c", True), ("Q18716", "Newcastle United", "NEW", "#241f20", True),
  ("Q18741", "Tottenham Hotspur", "TOT", "#132257", True), ("Q18747", "West Ham United", "WHU", "#7a263a", True),
  ("Q19481", "Leicester City", "LEI", "#003090", True), ("Q1128631", "Leeds United", "LEE", "#ffcd00", True),
  ("Q18732", "Southampton", "SOU", "#d71920", True), ("Q19446", "Blackburn Rovers", "BLB", "#009ee0", True),
  ("Q18708", "Fulham", "FUL", "#000000", True), ("Q19467", "Crystal Palace", "CRY", "#1b458f", True),
  ("Q19500", "Wolves", "WOL", "#fdb913", True), ("Q18739", "Sunderland", "SUN", "#eb172b", True),
  ("Q18661", "Middlesbrough", "MID", "#e11b22", True), ("Q19451", "Bolton Wanderers", "BOL", "#263c7e", True),
  ("Q18736", "Stoke City", "STK", "#e03a3e", True), ("Q18744", "West Brom", "WBA", "#122f67", True),
  ("Q19453", "Brighton", "BHA", "#0057b8", True), ("Q19490", "Nottingham Forest", "NFO", "#dd0000", True),
  ("Q19593", "Celtic", "CEL", "#018749", True), ("Q19597", "Rangers", "RAN", "#1b458f", True),
  ("Q19604", "Portsmouth", "POR", "#001489", True), ("Q18721", "Norwich City", "NOR", "#00a650", True),
  ("Q2714", "Watford", "WAT", "#fbee23", True), ("Q19458", "Burnley", "BUR", "#6c1d45", True),
  ("Q19477", "Hull City", "HUL", "#f5a12d", True), ("Q19607", "Sheffield United", "SHU", "#ee2737", True),
  ("Q9653", "Ipswich Town", "IPS", "#3a64a3", True), ("Q19462", "Charlton Athletic", "CHA", "#d4021d", True),
  ("Q19444", "Birmingham City", "BIR", "#0000ff", True), ("Q19470", "Derby County", "DER", "#000000", True),
  ("Q19580", "Coventry City", "COV", "#59cbe8", True), ("Q18750", "Wigan Athletic", "WIG", "#1d59af", True),
  ("Q19568", "Bournemouth", "BOU", "#da291c", True), ("Q19571", "Brentford", "BRE", "#e30613", True),
  ("Q18723", "QPR", "QPR", "#1d5ba4", True), ("Q18659", "Swansea City", "SWA", "#121212", True),
  ("Q18662", "Cardiff City", "CAR", "#0070b5", True), ("Q18729", "Reading", "REA", "#004494", True),
  ("Q19498", "Sheffield Wednesday", "SHW", "#0e00f7", True),
  # abroad: only ever across the top, next to a British club
  ("Q8682", "Real Madrid", "RMA", "#febe10", False), ("Q7156", "Barcelona", "BAR", "#a50044", False),
  ("Q1422", "Juventus", "JUV", "#000000", False), ("Q1543", "AC Milan", "MIL", "#fb090b", False),
  ("Q631", "Inter Milan", "INT", "#0068a8", False), ("Q15789", "Bayern Munich", "BAY", "#dc052d", False),
  ("Q41420", "Borussia Dortmund", "BVB", "#fde100", False), ("Q483020", "Paris Saint-Germain", "PSG", "#004170", False),
  ("Q81888", "Ajax", "AJA", "#d2122e", False), ("Q8701", "Atlético Madrid", "ATM", "#cb3524", False),
  ("Q131499", "Benfica", "BEN", "#e83030", False), ("Q128446", "Porto", "FCP", "#00428c", False),
  ("Q2641", "Napoli", "NAP", "#12a0d7", False), ("Q2739", "Roma", "ROM", "#8e1f2f", False),
  ("Q2609", "Lazio", "LAZ", "#87d8f7", False), ("Q10329", "Sevilla", "SEV", "#d8031c", False),
  ("Q10333", "Valencia", "VAL", "#ee3524", False), ("Q132885", "Marseille", "OM", "#2faee0", False),
  ("Q704", "Lyon", "OL", "#da0812", False), ("Q180305", "Monaco", "MON", "#e51b22", False),
  ("Q495299", "Galatasaray", "GAL", "#a90432", False), ("Q73965", "Al Hilal", "HIL", "#0047ab", False),
  ("Q204357", "LA Galaxy", "LAG", "#00245d", False), ("Q16844931", "Inter Miami", "MIA", "#f7b5cd", False),
  # League of Ireland
  ("Q203976", "Shamrock Rovers", "SHA", "#00843d", False), ("Q212708", "Bohemians", "BOH", "#d71920", False),
  ("Q394474", "Shelbourne", "SHE", "#e30613", False), ("Q394452", "St Patrick's Athletic", "STP", "#da291c", False),
  ("Q338557", "Dundalk", "DUN", "#000000", False), ("Q459622", "Derry City", "DRY", "#d71920", False),
  ("Q932284", "Cork City", "COR", "#00843d", False),
]
(HERE / "clubs.json").write_text(json.dumps([dict(q=q, name=n, short=s, color=c, home=h) for q, n, s, c, h in CLUBS], indent=0))

FIX = {"Q47762": ("GB-ENG", "England"), "Q34044": ("GB-SCT", "Scotland"), "Q180857": ("GB-WLS", "Wales"),
       "Q190978": ("GB-NIR", "Northern Ireland"), "Q47050": ("NL", "Netherlands"), "Q163547": ("IE", "Ireland"),
       "Q164134": ("US", "USA"), "Q208635": ("CA", "Canada"), "Q268208": ("AU", "Australia"),
       "Q483868": ("CZ", "Czech Republic"), "Q270080": ("CD", "DR Congo")}
SKIP = {"Q189275", "Q188363", "Q182072"}  # USSR, Yugoslavia, Czechoslovakia
nt = {}
for line in (HERE / "national_teams.tsv").read_text().splitlines()[1:]:
    q, label, links, iso = (line.split("\t") + [""])[:4]
    q = re.sub(r"[<>]|http://www.wikidata.org/entity/", "", q)
    if q in SKIP: continue
    iso = iso.strip('"')
    name = re.sub(r'"@en$', "", label).strip('"')
    name = re.sub(r" (men's )?national (association )?(football|soccer) team$", "", name)
    if q in FIX: iso, name = FIX[q]
    if not iso: print("no iso", q, name); continue
    nt[q] = {"iso": iso, "name": name}
(HERE / "national.json").write_text(json.dumps(nt, indent=0, ensure_ascii=False))
print(len(CLUBS), "clubs", len(nt), "national teams")
