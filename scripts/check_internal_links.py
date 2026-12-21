#!/usr/bin/env python3
"""check_internal_links.py — every internal link of every built page leads to a page the build emitted.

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

ABSENCE MUST NOT READ AS A PASS. It prints how many pages it read and how many internal links it checked, and fails
under either floor (--min-pages, --min-links): an empty folder, or a build that lost a tenth of its links, is red. The
floors are about nine tenths of what the build of v1.411.0's pull request held on 21 December 2026: 138,349 links on
6,143 pages, so 124,500 and 5,500.

Exit 0: no dead link. Exit 1: a dead link (each target is named with the pages that carry it), or a floor not reached.
Pinned by tests/internal_links.test.mjs, which drives this CLI over synthetic sites.
"""
from __future__ import annotations

import argparse
import html
import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

SILENT = re.compile(r"<!--.*?-->|<(script|style|template)\b.*?</\1\s*>", re.S | re.I)
ANCHOR = re.compile(r"""<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>""", re.I)
ATTR = re.compile(r"""([^\s"'=<>/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?""")


def hrefs(raw: str):
    """The href of every anchor a reader can follow, as the browser reads it (entities decoded, spaces trimmed)."""
    for tag in ANCHOR.finditer(SILENT.sub(" ", raw)):
        for name, value in ATTR.findall(tag[1]):
            if name.lower() == "href":
                yield html.unescape(value.strip("\"'")).strip()
                break  # a second href is ignored by a browser too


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
    counts = {"pages": 0, "internal": 0, "anchors": 0, "external": 0}
    dead: dict[str, list[str]] = defaultdict(list)  # target path -> the page of each link to it
    alive: dict[str, bool] = {}
    for rel in sorted(f for f in files if f.endswith(".html")):
        counts["pages"] += 1
        here = base + served_at(rel)
        for href in hrefs((site / rel).read_text(encoding="utf-8", errors="replace")):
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
            path = unquote(url.path).strip("/")
            if path not in alive:
                alive[path] = not {path, f"{path}.html", f"{path}/index.html" if path else "index.html"}.isdisjoint(files)
            if not alive[path]:
                dead["/" + path].append(rel)
    return counts, dead


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--site", default="source/public", help="the built site (default: source/public)")
    ap.add_argument("--host", default="bjjgraph.org", help="the host whose absolute links are internal")
    ap.add_argument("--min-pages", type=int, default=5500)
    ap.add_argument("--min-links", type=int, default=124500)
    ap.add_argument("--show", type=int, default=40, help="dead targets to print (all are counted)")
    args = ap.parse_args(argv)

    site = Path(args.site)
    if not site.is_dir():
        print(f"FAIL: the site directory {site} does not exist: nothing was checked")
        return 1
    counts, dead = scan(site, args.host)
    print(f"internal links: checked {counts['internal']} on {counts['pages']} pages under {site} "
          f"(not checked: {counts['anchors']} same-page anchors, {counts['external']} external links)")

    failed = False
    for name, got, floor in (("pages read", counts["pages"], args.min_pages),
                             ("internal links checked", counts["internal"], args.min_links)):
        if got < floor:
            print(f"FAIL: {got} {name}, under the floor of {floor}: a check that saw this little is not a pass")
            failed = True
    if dead:
        failed = True
        pages = {rel for rels in dead.values() for rel in rels}
        print(f"FAIL: {sum(map(len, dead.values()))} links on {len(pages)} pages lead to {len(dead)} addresses where "
              f"the build emitted no page")
        order = sorted(dead, key=lambda t: (-len(dead[t]), t))
        for target in order[:args.show]:
            rels = sorted(set(dead[target]))
            print(f"  {target} x{len(dead[target])}, on {', '.join(rels[:3])}"
                  + (f" and {len(rels) - 3} more" if len(rels) > 3 else ""))
        if len(order) > args.show:
            print(f"  ... and {len(order) - args.show} more addresses")
    if not failed:
        print("PASS: every internal link leads to a page of this build")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
