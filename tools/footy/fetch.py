"""Fetch footballers for the Footy Grid from Wikidata (via QLever).

Writes raw_links.tsv (player, team) and raw_players.tsv (player details).
Only players who played for at least one British club in CLUBS are kept, so
every grid cell (which always has a British club on one side) can be checked
against the whole list.
"""
import json, subprocess, sys, pathlib

HERE = pathlib.Path(__file__).parent
UA = "DailyStackContentBuilder/1.0"
CLUBS = json.loads((HERE / "clubs.json").read_text())
NT = json.loads((HERE / "national.json").read_text())

def run(name, query):
    (HERE / f"{name}.rq").write_text(query)
    out = HERE / f"{name}.tsv"
    subprocess.run(["curl", "-s", "-A", UA, "--data-urlencode", f"query@{HERE / (name + '.rq')}",
                    "-H", "Accept: text/tab-separated-values", "https://qlever.dev/api/wikidata", "-o", str(out)], check=True)
    lines = out.read_text().splitlines()
    print(name, len(lines) - 1, "rows", file=sys.stderr)
    if len(lines) < 2:
        print(out.read_text()[:2000], file=sys.stderr)
    return lines

PFX = """PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
"""
gb = " ".join(f"wd:{c['q']}" for c in CLUBS if c["home"])
every = " ".join([f"wd:{c['q']}" for c in CLUBS] + [f"wd:{q}" for q in NT])

run("raw_links", PFX + f"""SELECT DISTINCT ?p ?team WHERE {{
  VALUES ?gb {{ {gb} }}
  VALUES ?team {{ {every} }}
  ?p p:P54 ?s1 . ?s1 ps:P54 ?gb ; wikibase:rank ?r1 . FILTER(?r1 != wikibase:DeprecatedRank)
  ?p p:P54 ?s2 . ?s2 ps:P54 ?team ; wikibase:rank ?r2 . FILTER(?r2 != wikibase:DeprecatedRank)
}}""")

run("raw_players", PFX + f"""SELECT ?p (SAMPLE(?name) AS ?label) (SAMPLE(?links) AS ?sl) (MIN(YEAR(?dob)) AS ?born)
  (GROUP_CONCAT(DISTINCT ?iso; SEPARATOR=",") AS ?sport) (GROUP_CONCAT(DISTINCT ?ciso; SEPARATOR=",") AS ?citizen)
  (MAX(?gk) AS ?keeper) (GROUP_CONCAT(DISTINCT ?home; SEPARATOR=",") AS ?homes) WHERE {{
  {{ SELECT DISTINCT ?p WHERE {{ VALUES ?gb {{ {gb} }} ?p p:P54/ps:P54 ?gb . }} }}
  ?p rdfs:label ?name . FILTER(LANG(?name) = "en")
  ?p wikibase:sitelinks ?links .
  OPTIONAL {{ ?p wdt:P569 ?dob }}
  OPTIONAL {{ ?p p:P1532/ps:P1532 ?c . ?c wdt:P297 ?iso }}
  OPTIONAL {{ ?p wdt:P27 ?cc . ?cc wdt:P297 ?ciso }}
  OPTIONAL {{ ?p p:P413/ps:P413 wd:Q201330 . BIND(1 AS ?gk) }}
  OPTIONAL {{ VALUES ?home {{ wd:Q21 wd:Q22 wd:Q25 wd:Q26 }} ?p p:P1532/ps:P1532 ?home }}
}} GROUP BY ?p""")

run("raw_alias", PFX + f"""SELECT ?p ?alias WHERE {{
  {{ SELECT DISTINCT ?p WHERE {{ VALUES ?gb {{ {gb} }} ?p p:P54/ps:P54 ?gb . }} }}
  ?p skos:altLabel ?alias . FILTER(LANG(?alias) = "en")
  ?p wikibase:sitelinks ?links . FILTER(?links >= 8)
}}""")
