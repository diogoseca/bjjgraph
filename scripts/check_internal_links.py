#!/usr/bin/env python3
"""check_internal_links.py — every internal link of every built page, and every address of the site in its structured
data, leads to a page the build emitted.

LINKS1 (v1.411.0). Until then 615 links on 172 built pages answered 404. A position's Top and Bottom pages wrote
`[[<name>/Attacker|<name>]]` for every move named in the position's data, whether or not a page answers there: a
free-text name ("Follow hips and re-center") became an address at the site root, and a submission family or a position
was given an /Attacker page it does not have. Quartz prints a wikilink it cannot resolve as an ordinary link, so the
build stayed green. `resolve.move` and `resolve.page` in scripts/regenerate_md_from_json.py now decide; this gate reads the result.

WHAT IT READS: every `<a href>` of every *.html under --site, outside <script>, <style>, <template> and comments.
  internal   a relative address, a root address, or an absolute one on the site's own host (--host): with or without
             `www.`, in any letter case, with or without the scheme's own port or a closing dot (`bjjgraph.org.`). It is
             resolved the way a browser does, from the address the page is served at: `a/b.html` is served at /a/b, and
             `a/index.html` at /a/. It is alive when `<path>`, `<path>.html` or `<path>/index.html` is a file of the
             build, letter case included, as the host reads it.
  anchors    `#section` on the page itself: counted, not checked. The fragment of a longer link is not checked either.
  external   another host, or another scheme (mailto:): counted, never fetched.
A redirect does NOT make a link alive: a page links the address its target answers at, not one that sends the reader on.

STRUCTURED DATA (v1.425.0): every absolute address on the site's own host in every `application/ld+json` block, whatever
its key, by the same rule. A reader never opens one, so nothing showed that 3,417 of them named no page: the category
lists wrote theirs in lower case, and a nested page's breadcrumb was built from its display name. They are counted apart
from the links, with a floor of their own, and a block that is not JSON is red. A relative address there is not seen
(it cannot be told from a word); no emitter writes one.

ABSENCE MUST NOT READ AS A PASS. It prints how many pages it read and how many internal links it checked, and fails
under any floor (--min-pages, --min-links, --min-data): an empty folder, or a build that lost a tenth of its links, is
red. The first two are about nine tenths of what the build of v1.411.0's pull request held on 21 December 2026: 138,349
links on 6,143 pages, so 124,500 and 5,500. The third
is nine tenths of the 41,700 addresses that the committed pages alone give (23,752 in their own blocks, 2 to 4 more from
the head of each); the build adds the folder copies, so its own count stands higher.

Exit 0: nothing dead. Exit 1: a dead link or address (each target is named with the pages that carry it), a block that
is not JSON, or a floor not reached.
Pinned by tests/internal_links.test.mjs, which drives this CLI over synthetic sites.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

SILENT = re.compile(r"<!--.*?-->|<(script|style|template)\b.*?</\1\s*>", re.S | re.I)
ANCHOR = re.compile(r"""<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>""", re.I)
LDJSON = re.compile(r"""<script\b[^>]*\btype\s*=\s*["']?application/ld\+json\b[^>]*>(.*?)</script\s*>""", re.S | re.I)
ADDRESS = re.compile(r"https?://\S+", re.I)
ATTR = re.compile(r"""([^\s"'=<>/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?""")


def hrefs(raw: str):
    """The href of every anchor a reader can follow, as the browser reads it (entities decoded, spaces trimmed)."""
    for tag in ANCHOR.finditer(SILENT.sub(" ", raw)):
        for name, value in ATTR.findall(tag[1]):
            if name.lower() == "href":
                yield html.unescape(value.strip("\"'")).strip()
                break  # a second href is ignored by a browser too


def addresses(raw: str):
    """Every absolute address in the page's structured data, at any depth. Raises ValueError on a block that is not JSON."""
    for block in LDJSON.finditer(raw):
        todo = [json.loads(block[1])]
        while todo:
            node = todo.pop()
            if isinstance(node, (dict, list)):
                todo.extend(node.values() if isinstance(node, dict) else node)
            elif isinstance(node, str) and ADDRESS.fullmatch(node.strip()):
                yield node.strip()


def on_site(url, host: str) -> bool:
    """The site's own host: letter case, `www.`, a closing dot and the scheme's own port do not matter."""
    port = {"http": 80, "https": 443}.get(url.scheme)
    return port is not None and (url.hostname or "").removesuffix(".").removeprefix("www.") == host and url.port in (None, port)


def served_at(rel: str) -> str:
    """The address a built file answers at: `a/b.html` -> /a/b, `a/index.html` -> /a/."""
    stem = rel.removesuffix(".html")
    return "/" + ("" if stem == "index" else stem.removesuffix("index") if stem.endswith("/index") else stem)


def scan(site: Path, host: str):
    files = {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
    base = f"https://{host}"
    counts = {"pages": 0, "internal": 0, "anchors": 0, "external": 0, "data": 0}
    dead: dict[str, list[str]] = defaultdict(list)  # target path -> the page of each link to it
    dead_data: dict[str, list[str]] = defaultdict(list)  # the same for the addresses in structured data
    unread: list[str] = []  # pages with a block that is not JSON
    alive: dict[str, bool] = {}

    def is_page(url) -> tuple[str, bool]:
        path = unquote(url.path).strip("/")
        if path not in alive:
            alive[path] = not {path, f"{path}.html", f"{path}/index.html" if path else "index.html"}.isdisjoint(files)
        return "/" + path, alive[path]

    for rel in sorted(f for f in files if f.endswith(".html")):
        counts["pages"] += 1
        here = base + served_at(rel)
        raw = (site / rel).read_text(encoding="utf-8", errors="replace")
        try:
            for address in addresses(raw):
                url = urlsplit(address)
                if on_site(url, host):
                    counts["data"] += 1
                    target, live = is_page(url)
                    if not live:
                        dead_data[target].append(rel)
        except ValueError:
            unread.append(rel)
        for href in hrefs(raw):
            if href.startswith("#"):
                counts["anchors"] += 1
                continue
            try:
                url = urlsplit(urljoin(here, href))
                internal = on_site(url, host)
            except ValueError:  # an address no browser can read is a dead one, and it is named
                counts["internal"] += 1
                dead[href].append(rel)
                continue
            if not internal:
                counts["external"] += 1
                continue
            counts["internal"] += 1
            target, live = is_page(url)
            if not live:
                dead[target].append(rel)
    return counts, dead, dead_data, unread


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--site", default="source/public", help="the built site (default: source/public)")
    ap.add_argument("--host", default="bjjgraph.org", help="the host whose absolute links are internal")
    ap.add_argument("--min-pages", type=int, default=5500)
    ap.add_argument("--min-links", type=int, default=124500)
    ap.add_argument("--min-data", type=int, default=37500, help="addresses in structured data to have checked")
    ap.add_argument("--show", type=int, default=40, help="dead targets to print (all are counted)")
    args = ap.parse_args(argv)

    site = Path(args.site)
    if not site.is_dir():
        print(f"FAIL: the site directory {site} does not exist: nothing was checked")
        return 1
    counts, dead, dead_data, unread = scan(site, args.host)
    print(f"internal links: checked {counts['internal']} on {counts['pages']} pages under {site} "
          f"(not checked: {counts['anchors']} same-page anchors, {counts['external']} external links)")
    print(f"structured data: checked {counts['data']} addresses of the site on the same pages")

    failed = False
    for name, got, floor in (("pages read", counts["pages"], args.min_pages),
                             ("internal links checked", counts["internal"], args.min_links),
                             ("addresses in structured data checked", counts["data"], args.min_data)):
        if got < floor:
            print(f"FAIL: {got} {name}, under the floor of {floor}: a check that saw this little is not a pass")
            failed = True
    if unread:
        failed = True
        print(f"FAIL: {len(unread)} pages carry a structured data block that is not JSON: {', '.join(unread[:args.show])}")
    for what, found in (("links", dead), ("addresses in structured data", dead_data)):
        if not found:
            continue
        failed = True
        pages = {rel for rels in found.values() for rel in rels}
        print(f"FAIL: {sum(map(len, found.values()))} {what} on {len(pages)} pages lead to {len(found)} addresses where "
              f"the build emitted no page")
        order = sorted(found, key=lambda t: (-len(found[t]), t))
        for target in order[:args.show]:
            rels = sorted(set(found[target]))
            print(f"  {target} x{len(found[target])}, on {', '.join(rels[:3])}"
                  + (f" and {len(rels) - 3} more" if len(rels) > 3 else ""))
        if len(order) > args.show:
            print(f"  ... and {len(order) - args.show} more addresses")
    if not failed:
        print("PASS: every internal link leads to a page of this build, and so does every address in structured data")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
