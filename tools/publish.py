"""Publish the Daily Stack website to GitHub (repo kaylumcassidyfc/daily-stack-web,
branch main, served by GitHub Pages) through the GitHub API, because the git CLI on
this Mac doesn't work (the Xcode licence isn't accepted). Needs the `gh` CLI, logged in.

    python3 publish.py commit-message.txt

Uploads an explicit list of files as one commit on main: the site (../WebApp, at the
repo root) and these build tools (this folder, under tools/ in the repo, as a backup).
A new file must be added to SITE or TOOLS below or it won't be published. Before
publishing: bump CACHE in WebApp/service-worker.js and run the tests (see HANDOVER.md).
"""
import base64, json, os, subprocess, sys

REPO = "kaylumcassidyfc/daily-stack-web"
HERE = os.path.dirname(os.path.abspath(__file__))
SITE_ROOT = os.path.normpath(os.path.join(HERE, "..", "WebApp")) + "/"

SITE = [
    "HANDOVER.md", "README.md", "index.html", "styles.css", "privacy.html", "manifest.webmanifest",
    "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "og.png",
    "robots.txt", "sitemap.xml", "404.html", "service-worker.js",
    "fonts/fredoka.woff2", "fonts/nunito.woff2", "setup/leagues.sql",
    "js/ads.js", "js/app.js", "js/art.js", "js/config.js", "js/data.js", "js/games.js",
    "js/journey.js", "js/journey-index.js", "js/leagues.js", "js/util.js", "js/world.js",
    "js/footy.js", "js/footy-index.js", "js/wordbank.js", "js/charts-index.js",
    "data/world.json", "data/footy.json", "data/charts.json",
]
# One small map file per Journey country, named in the index the app uses.
index = open(SITE_ROOT + "js/journey-index.js").read()
SITE += [f"data/journey/{iso}.json" for iso in json.loads(index.split("export const JOURNEY_COUNTRIES = ")[1].split(";")[0])]

TOOLS = [
    "publish.py", "package.json",
    "footy/make_lists.py", "footy/fetch.py", "footy/build_footy.py", "footy/national_teams.rq",
    "tests/smoke.mjs", "tests/lineups.mjs", "tests/flow.mjs", "tests/play.mjs", "tests/pages.mjs",
    "tests/new_games.mjs", "tests/footy_test.mjs", "tests/puzzles_test.mjs", "tests/journey_open.mjs",
    "tests/sw_check.mjs", "tests/live_check.mjs", "tests/review_shots.mjs", "tests/more_games.mjs", "tests/trophies.mjs",
    "charts/wiki.py", "charts/tables.py", "charts/build_charts.py", "charts/finalize.py",
    "wordbank/also.py",
]
EXTRA = [f for f in sys.argv[2:]]  # more tool files, relative to this folder, if a new one isn't in TOOLS yet

FILES = [(SITE_ROOT + f, f) for f in SITE] + [(os.path.join(HERE, f), "tools/" + f) for f in TOOLS + EXTRA]
missing = [local for local, _ in FILES if not os.path.exists(local)]
if missing:
    sys.exit(f"missing files: {missing}")
if len(sys.argv) < 2:
    sys.exit("usage: python3 publish.py commit-message.txt [extra tool files]")
MESSAGE = open(sys.argv[1]).read().strip()


def api(path, payload=None, method=None):
    cmd = ["gh", "api", f"repos/{REPO}/{path}"]
    if method:
        cmd += ["-X", method]
    if payload is not None:
        cmd += ["--input", "-"]
    out = subprocess.run(cmd, input=json.dumps(payload) if payload is not None else None, capture_output=True, text=True)
    if out.returncode:
        sys.exit(f"gh api {path} failed: {out.stderr or out.stdout}")
    return json.loads(out.stdout)


head = api("git/ref/heads/main")["object"]["sha"]
base_tree = api(f"git/commits/{head}")["tree"]["sha"]
tree = []
for i, (local, repo_path) in enumerate(FILES):
    blob = api("git/blobs", {"content": base64.b64encode(open(local, "rb").read()).decode(), "encoding": "base64"})
    tree.append({"path": repo_path, "mode": "100644", "type": "blob", "sha": blob["sha"]})
    if i % 40 == 0:
        print(f"  uploaded {i + 1}/{len(FILES)}", flush=True)
new_tree = api("git/trees", {"base_tree": base_tree, "tree": tree})["sha"]
commit = api("git/commits", {"message": MESSAGE, "tree": new_tree, "parents": [head]})["sha"]
api("git/refs/heads/main", {"sha": commit, "force": False}, method="PATCH")
print(f"published {len(FILES)} files as {commit[:7]} on main")
