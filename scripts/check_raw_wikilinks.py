#!/usr/bin/env python3
"""check_raw_wikilinks.py — no reader is shown link code: the built pages and the served app payload carry no `[[`.

LINK1 (v1.408.1). Until then 56 built pages printed `[[Submissions/Kimura|Kimura]]` as text in their "Often confused
with" line, on production and on the preview. Eleven templates wrote that line as raw HTML with a wikilink inside it,
and Quartz resolves a wikilink only in Markdown (`enableInHtmlEmbed: false` in source/quartz.config.ts), so the
brackets reached the page. The app's reader hid them in its own tile with a bracket-stripping patch, which is why
nothing failed. The templates now write an ordinary anchor (Quartz's link crawler makes it internal), and the dossier
emitter turns a wikilink into its words (scripts/_neural_content.py, `wikilink_words`).

WHAT IT READS
  pages    every *.html under --site. A page is parsed only when its bytes contain `[[`; the parse then reports each
           `[[` in reader-visible text (body text outside <script>/<style>/<template>/<noscript>, and <title>), in a
           meta `content`, an `alt`, `title` or `aria-label` attribute, or a JSON-LD string value. A `[[` inside
           another script is data (a nested JSON array), not text, and is not reported.
  payload  every *.json under --payload (default <site>/static/neural): each one is parsed and every string value is
           read. A JSON parse error fails the gate: an unread file is a check that never ran.
  Not read: the agents' Markdown export (*.md, where a wikilink is Markdown, not shown text) and the app's JS.

ABSENCE MUST NOT READ AS A PASS. It prints how many pages, articles, JSON-LD blocks, payload files and payload strings
it scanned, and fails when any of them is below its floor (--min-*; the defaults are far under the site's real size,
which only a build that lost most of the site would cross).

Exit 0: clean. Exit 1: a `[[` reached a reader, a scan fell below its floor, or a payload file did not parse.
Pinned by tests/raw_wikilinks.test.mjs, which drives this CLI over synthetic sites.
"""
from __future__ import annotations

import argparse
import json
import sys
from html.parser import HTMLParser
from pathlib import Path

MARK = "[["
SILENT = {"script", "style", "template", "noscript"}
TEXT_ATTRS = {"alt", "title", "aria-label"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


def snippet(text: str, at: int) -> str:
    return " ".join(text[max(0, at - 50): at + 70].split())


class PageScan(HTMLParser):
    """Collect every `[[` a reader of this page could see, with where it sits."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack: list[str] = []
        self.ldjson: list[str] | None = None
        self.hits: list[tuple[str, str, int]] = []  # (where, snippet, how many `[[`)

    def _where(self) -> str:
        if "title" in self.stack:
            return "title"
        return "article" if "article" in self.stack else "page"

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and MARK in (a.get("content") or ""):
            name = a.get("name") or a.get("property") or "?"
            self.hits.append((f"meta {name}", snippet(a["content"], a["content"].find(MARK)), a["content"].count(MARK)))
        for key in TEXT_ATTRS:
            value = a.get(key) or ""
            if MARK in value:
                self.hits.append((f"{self._where()} @{key}", snippet(value, value.find(MARK)), value.count(MARK)))
        if tag == "script" and (a.get("type") or "").strip().lower() == "application/ld+json":
            self.ldjson = []
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID and self.stack and self.stack[-1] == tag:
            self.stack.pop()

    def handle_endtag(self, tag):
        if tag == "script" and self.ldjson is not None:
            self._ldjson("".join(self.ldjson))
            self.ldjson = None
        if tag in self.stack:
            while self.stack and self.stack.pop() != tag:
                pass

    def handle_data(self, data):
        if self.ldjson is not None:
            self.ldjson.append(data)
            return
        if MARK in data and not SILENT.intersection(self.stack):
            self.hits.append((self._where(), snippet(data, data.find(MARK)), data.count(MARK)))

    def _ldjson(self, raw: str):
        if MARK not in raw:
            return
        try:
            doc = json.loads(raw)
        except ValueError:
            self.hits.append(("json-ld (unparsed)", snippet(raw, raw.find(MARK)), raw.count(MARK)))
            return
        for path, text in strings(doc, ()):
            if MARK in text:
                self.hits.append(("json-ld " + ".".join(path[-3:]), snippet(text, text.find(MARK)), text.count(MARK)))


def strings(value, path):
    """Every string value in a JSON document, with its key path."""
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, dict):
        for k, v in value.items():
            yield from strings(v, path + (str(k),))
    elif isinstance(value, list):
        for v in value:
            yield from strings(v, path + ("[]",))


def scan_pages(site: Path):
    pages = articles = ldjson = 0
    hits = []
    for page in sorted(site.rglob("*.html")):
        raw = page.read_text(encoding="utf-8", errors="replace")
        pages += 1
        articles += "<article" in raw
        ldjson += raw.count("application/ld+json")
        if MARK not in raw:
            continue
        p = PageScan()
        p.feed(raw)
        p.close()
        hits += [(page.relative_to(site).as_posix(), where, text, n) for where, text, n in p.hits]
    return pages, articles, ldjson, hits


def scan_payload(root: Path):
    files = values = 0
    hits, broken = [], []
    for f in sorted(root.rglob("*.json")):
        try:
            doc = json.loads(f.read_text(encoding="utf-8"))
        except ValueError as e:
            broken.append((f.relative_to(root).as_posix(), str(e)[:80]))
            continue
        files += 1
        for path, text in strings(doc, ()):
            values += 1
            if MARK in text:
                field = ".".join(x for x in path[-3:] if x != "[]") or "(value)"
                hits.append((f.relative_to(root).as_posix(), field, snippet(text, text.find(MARK)), text.count(MARK)))
    return files, values, hits, broken


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--site", default="source/public", help="the built site (default: source/public)")
    ap.add_argument("--payload", help="the served app payload (default: <site>/static/neural)")
    ap.add_argument("--min-pages", type=int, default=1000)
    ap.add_argument("--min-articles", type=int, default=1000)
    ap.add_argument("--min-payload-files", type=int, default=1000)
    ap.add_argument("--min-payload-strings", type=int, default=100000)
    ap.add_argument("--show", type=int, default=40, help="offenders to print (all are counted)")
    args = ap.parse_args(argv)

    site = Path(args.site)
    payload = Path(args.payload) if args.payload else site / "static" / "neural"
    for label, d in (("site", site), ("payload", payload)):
        if not d.is_dir():
            print(f"FAIL: the {label} directory {d} does not exist: nothing was scanned")
            return 1

    pages, articles, ldjson, page_hits = scan_pages(site)
    files, values, payload_hits, broken = scan_payload(payload)
    print(f"raw wikilinks: scanned {pages} pages ({articles} with an article, {ldjson} JSON-LD blocks) under {site}, "
          f"and {files} payload JSON files ({values} string fields) under {payload}")

    failed = False
    for name, got, floor in (("pages", pages, args.min_pages), ("articles", articles, args.min_articles),
                             ("payload files", files, args.min_payload_files),
                             ("payload strings", values, args.min_payload_strings)):
        if got < floor:
            print(f"FAIL: {got} {name} scanned, under the floor of {floor}: a scan that saw this little is not a pass")
            failed = True
    for rel, err in broken:
        print(f"FAIL: payload file {rel} does not parse ({err}): it was not read")
        failed = True
    for kind, hits in (("page", page_hits), ("payload", payload_hits)):
        if not hits:
            continue
        failed = True
        where = sorted({h[1] for h in hits})
        print(f"FAIL: {sum(h[3] for h in hits)} `[[` reach a reader, in {len(hits)} text fields of "
              f"{len({h[0] for h in hits})} {kind} files "
              f"(in: {', '.join(where[:8])}{' ...' if len(where) > 8 else ''})")
        for rel, field, text, _n in hits[:args.show]:
            print(f"  {rel} [{field}] {text}")
        if len(hits) > args.show:
            print(f"  ... and {len(hits) - args.show} more")
    if not failed:
        print("PASS: no `[[` in any page's reader-visible text or in the served payload's strings")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
