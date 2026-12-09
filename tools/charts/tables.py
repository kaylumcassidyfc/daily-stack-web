"""Read the tables in a Wikipedia section into rows of cells, expanding rowspan and
colspan so every row has every column. Each cell is (text, first linked article)."""
import html as H
import re
import urllib.parse
from html.parser import HTMLParser


class _Tables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.stack = [], []  # stack of tables being read (nested tables are skipped)
        self.cell = None
        self.skip = []  # open <sup>, <style> or hidden <span> tags: ignore the text inside

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self.stack.append({"rows": [], "row": None})
            return
        if not self.stack or len(self.stack) > 1:
            return
        t = self.stack[-1]
        if self.skip:
            if tag == self.skip[-1][0]: self.skip[-1][1] += 1
            return
        if tag in ("sup", "style") or (tag == "span" and "display:none" in (a.get("style") or "").replace(" ", "")):
            self.skip.append([tag, 1])
        elif tag == "tr":
            t["row"] = []
        elif tag in ("td", "th") and t["row"] is not None:
            self.cell = {"text": "", "link": None, "head": tag == "th",
                         "rs": int(re.sub(r"\D", "", a.get("rowspan") or "1") or 1),
                         "cs": int(re.sub(r"\D", "", a.get("colspan") or "1") or 1)}
        elif tag == "a" and self.cell is not None and self.cell["link"] is None and not self.skip:
            href = a.get("href") or ""
            if href.startswith("./"):
                self.cell["link"] = urllib.parse.unquote(H.unescape(href[2:].split("#")[0])).replace("_", " ")
        elif tag == "br" and self.cell is not None:
            self.cell["text"] += " / "

    def handle_endtag(self, tag):
        if tag == "table" and self.stack:
            t = self.stack.pop()
            if not self.stack:
                self.tables.append(t["rows"])
            return
        if not self.stack or len(self.stack) > 1:
            return
        t = self.stack[-1]
        if self.skip:
            if tag == self.skip[-1][0]:
                self.skip[-1][1] -= 1
                if not self.skip[-1][1]: self.skip.pop()
            return
        if tag in ("td", "th") and self.cell is not None:
            t["row"].append(self.cell); self.cell = None
        elif tag == "tr" and t["row"] is not None:
            t["rows"].append(t["row"]); t["row"] = None

    def handle_data(self, data):
        if self.cell is not None and not self.skip:
            self.cell["text"] += data


def _grid(raw):
    """Expand rowspan/colspan into a full grid of (text, link, is_header)."""
    grid, pending = [], {}  # pending[(row, col)] = cell carried down by rowspan
    for r, row in enumerate(raw):
        out, c, cells = [], 0, list(row)
        while cells or (r, c) in pending:
            if (r, c) in pending:
                out.append(pending.pop((r, c))); c += 1; continue
            cell = cells.pop(0)
            val = (re.sub(r"\s+", " ", cell["text"]).strip(" /"), cell["link"], cell["head"])
            for dc in range(cell["cs"]):
                out.append(val)
                for dr in range(1, cell["rs"]):
                    pending[(r + dr, c + dc)] = val
                c += 1
        grid.append(out)
    return grid


def section_tables(page_html, heading):
    """Tables under the first h2/h3 whose text starts with `heading`, up to the next heading of that level."""
    m = None
    for mm in re.finditer(r"<h([23])[^>]*>(.*?)</h\1>", page_html, re.S):
        if re.sub("<[^>]+>", "", mm.group(2)).strip().startswith(heading):
            m = mm; break
    if not m:
        return []
    level = m.group(1)
    rest = page_html[m.end():]
    nxt = re.search(r"<h[2-" + level + r"][^>]*>", rest)
    part = rest[: nxt.start()] if nxt else rest
    p = _Tables(); p.feed(part)
    return [_grid(t) for t in p.tables if t]
