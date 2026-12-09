"""Polite Wikipedia fetching for the chart builder: a generic user agent, one request
at a time, a pause between requests, and Retry-After honoured. Everything is cached."""
import json, os, re, time, urllib.parse, urllib.request, urllib.error
UA = {"User-Agent": "DailyStackContentBuilder/1.0"}
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
os.makedirs(CACHE, exist_ok=True)
_last = [0.0]
def _fetch(url):
    for attempt in range(8):
        wait = 1.6 - (time.time() - _last[0])
        if wait > 0: time.sleep(wait)
        _last[0] = time.time()
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                pause = int(e.headers.get("retry-after") or 30) + 2
                print(f"  waiting {pause}s ({e.code})", flush=True); time.sleep(pause); continue
            raise
    raise RuntimeError("gave up on " + url)
def page_html(title):
    path = os.path.join(CACHE, re.sub(r"[^A-Za-z0-9_.-]", "_", title) + ".html")
    if os.path.exists(path): return open(path, encoding="utf-8").read()
    html = _fetch("https://en.wikipedia.org/api/rest_v1/page/html/" + urllib.parse.quote(title.replace(" ", "_"), safe=""))
    open(path, "w", encoding="utf-8").write(html); return html
def api(params, key):
    path = os.path.join(CACHE, "api_" + key + ".json")
    if os.path.exists(path): return json.load(open(path))
    q = urllib.parse.urlencode({"format": "json", "formatversion": "2", **params})
    data = json.loads(_fetch("https://en.wikipedia.org/w/api.php?" + q))
    json.dump(data, open(path, "w")); return data
