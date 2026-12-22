#!/usr/bin/env python3
"""check_dev_hub_private.py: the dev hub (/dev/, built from forward/) is NOT in the app and NOT known to normal users.

    python3 scripts/check_dev_hub_private.py                 # the BUILT site (source/public), after the forward build
    python3 scripts/check_dev_hub_private.py --public DIR    # another emitted tree
    python3 scripts/check_dev_hub_private.py --source        # the source half: no build needed (ci-validate)

The owner's rule (SCREENS1, 10 Dec 2026): "the dev hub has this, but the dev hub isn't in the bundle and never known by
normal users". The hub is public by URL; what keeps it private is that nothing a player or a crawler meets points at it,
and that it ships none of its bytes in the app. This gate fails NAMING THE OFFENDER (file:line and the text) for each
half of that rule.

BUILT:
  1. No link to /dev from any built page outside dev/ (every *.html), the sitemap, its index and the index's files, llms.txt, the feeds, the share page
     (l.html, l-manifest.json), the agent-discovery export (markdown/, site-index.json, openapi.json, api.md, auth.md,
     .well-known/, _routes.json), the web manifest, or a _redirects rule's TARGET.
  2. Not in the app: no file under static/neural/ (the bundle and every payload it fetches) links to /dev or carries
     the hub's own text (each forward/ page's <title> and the hub's fixed headings).
  3. Not in the payload budget: scripts/check_payload_budget.py's page walk (`html_pages`) yields no dev/ file, while
     dev/ holds pages (so the exclusion is tested, not vacuous).
  4. robots.txt disallows /dev/ for every agent.
  5. Every dev/**/*.html carries <meta name="robots" content="noindex...">.
SOURCE (also run by the built half):
  6. No app build input (neural/build/*, tracked neural/src/*) names forward/ or a /dev path.
  7. Every forward/**/*.html carries the noindex meta.
  8. The committed gallery pictures (forward/every-screen/shots/) stay within scripts/screens_gallery.mjs's
     BUDGET_BYTES, and every picture is named by its manifest.

NEVER SILENT: every scan prints what it covered, and a scan that covered nothing FAILS (a check that never ran reports
clean; CLAUDE.md 6.6). A link is a ROOT path `/dev`, `/dev/...` (or `bjjgraph.org/dev`, a `*.pages.dev/dev` preview
host) in an attribute, a string or a line. The host `dev.bjjgraph.pages.dev` (a preview domain, which the Systems
guides cite) is not the hub and does not match.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FORWARD = ROOT / "forward"
GALLERY = FORWARD / "every-screen"
MIN_PAGES = 1000          # a built site has thousands; fewer means the scan looked at the wrong tree
OUR_HOSTS = re.compile(r"^(www\.)?bjjgraph\.org$|\.pages\.dev$|^localhost$|^127\.0\.0\.1$")
# `/dev` as a path segment, with an optional scheme-and-host in front of it.
LINK = re.compile(r"(?:(?:https?:)?//([A-Za-z0-9.-]+)(?::\d+)?)?/dev(?=[/\"'?#\s)>\],;`]|$)")
# a root-relative path starts after one of these (an attribute's quote, `=`, `(`, whitespace, a bracket, a backtick)
ROOT_LEAD = set("\"'=( \t\r\n>[,`")
HUB_TEXT = ("From one control", "Neural Sound Lab", "Every screen (from the real build)", "Forward Libraries")

problems: list[str] = []


def offend(what: str, where: str, text: str) -> None:
    problems.append(f"OFFENDER [{what}] {where}: {text.strip()[:160]}")


def dev_links(text: str) -> list[tuple[int, str]]:
    """Every link to the hub in `text`, as (line number, the line). Pure; unit-tested."""
    out = []
    for m in LINK.finditer(text):
        host = m.group(1)
        if host:
            if not OUR_HOSTS.search(host):
                continue
        else:
            lead = text[m.start() - 1] if m.start() else "\n"
            if lead not in ROOT_LEAD:
                continue          # part of a longer path (static/dev/..., foo/dev): not the hub's root
        line = text.count("\n", 0, m.start()) + 1
        out.append((line, text.splitlines()[line - 1] if text else ""))
    return out


def scan_links(what: str, files: list[Path], base: Path) -> int:
    for f in files:
        try:
            text = f.read_text(encoding="utf-8", errors="replace")
        except OSError as e:
            offend(what, str(f.relative_to(base)), f"unreadable: {e}")
            continue
        for line, snippet in dev_links(text):
            offend(what, f"{f.relative_to(base)}:{line}", snippet)
    return len(files)


def strip_comments(text: str) -> str:
    """JS/CSS/HTML comments blanked to spaces, line count kept (so a line number still points at the file). A `//` counts
    only at a line's start or after whitespace, so `https://` inside a string survives. Crude on purpose: it may keep
    a comment, never drop code."""
    blank = lambda m: re.sub(r"[^\n]", " ", m.group(0))
    text = re.sub(r"/\*[\s\S]*?\*/|<!--[\s\S]*?-->", blank, text)
    return re.sub(r"(^|[ \t])//[^\n]*", lambda m: m.group(1) + " " * (len(m.group(0)) - len(m.group(1))), text, flags=re.M)


def need(cond: bool, msg: str) -> None:
    if not cond:
        problems.append("NOT SCANNED " + msg)


def noindex(text: str) -> bool:
    return bool(re.search(r"<meta\s+name=[\"']robots[\"']\s+content=[\"'][^\"']*noindex", text, re.I))


def check_source(root: Path = ROOT, forward: Path = FORWARD, inputs: list[Path] | None = None, budget: int | None = None) -> None:
    """The half that needs no build. `inputs` and `budget` exist for tests/dev_hub_private_test.py's fixtures; by default
    the app's inputs are the TRACKED files under neural/build and neural/src (untracked design dumps live there too, and
    a file git does not track never reaches the bundle), and the budget is scripts/screens_gallery.mjs's BUDGET_BYTES."""
    gallery = forward / "every-screen"
    # 6. the app's build inputs name nothing of the hub
    if inputs is None:
        tracked = subprocess.run(["git", "ls-files", "neural/build", "neural/src"], cwd=root, capture_output=True, text=True, check=True).stdout.split()
        inputs = [root / t for t in tracked if (root / t).is_file()]
    need(len(inputs) >= 10, f"the app's build inputs: {len(inputs)} tracked files under neural/build and neural/src")
    for f in inputs:
        # CODE only: comments are stripped by the build (CLAUDE.md 6.9), and two of the app's sound files say in their
        # comments that their words serve "the /dev sound lab only". A comment cannot put a byte in the bundle; the
        # built half reads the bundle itself.
        text = strip_comments(f.read_text(encoding="utf-8", errors="replace"))
        for i, line in enumerate(text.splitlines(), 1):
            if re.search(r"(?<![\w.])forward/", line):
                offend("app input names forward/", f"{f.relative_to(root)}:{i}", line)
        for line, snippet in dev_links(text):
            offend("app input links /dev", f"{f.relative_to(root)}:{line}", snippet)
    print(f"dev-hub: source: {len(inputs)} app build inputs read")
    # 7. every page of the hub carries noindex
    pages = sorted(forward.rglob("*.html"))
    need(bool(pages), "forward/: no html page found")
    for p in pages:
        if not noindex(p.read_text(encoding="utf-8", errors="replace")):
            offend("hub page without noindex", str(p.relative_to(root)), "no <meta name=\"robots\" content=\"noindex...\">")
    print(f"dev-hub: source: {len(pages)} hub pages read for noindex")
    # 8. the gallery's pictures within their budget, each named by the manifest
    if budget is None:
        budget = int(re.search(r"BUDGET_BYTES\s*=\s*([\d_]+)", (ROOT / "scripts/screens_gallery.mjs").read_text()).group(1).replace("_", ""))
    shots = sorted((gallery / "shots").glob("*")) if (gallery / "shots").is_dir() else []
    total = sum(f.stat().st_size for f in shots)
    if total > budget:
        offend("gallery over budget", "forward/every-screen/shots/", f"{total:,} B in {len(shots)} files, budget {budget:,} B")
    named = set()
    if (gallery / "manifest.json").is_file():
        m = json.loads((gallery / "manifest.json").read_text())
        for r in m.get("rows", []):
            for s in r.get("shots", {}).values():
                if s.get("file"):
                    named.add(Path(s["file"]).name)
    for f in shots:
        if f.name not in named:
            offend("gallery picture no row names", str(f.relative_to(root)), "delete it or re-run `npm run screens`")
    print(f"dev-hub: source: gallery {len(shots)} pictures, {total:,} B of {budget:,} B")


def check_built(public: Path, min_pages: int = MIN_PAGES, payload_walk=None, forward: Path = FORWARD) -> None:
    need(public.is_dir(), f"{public} is not a directory")
    if not public.is_dir():
        return
    dev = public / "dev"
    # 1. pages and the public surfaces
    pages = [p for p in public.rglob("*.html") if dev not in p.parents]
    need(len(pages) >= min_pages, f"built pages: {len(pages)} outside dev/ (a built site has thousands; is this the right tree?)")
    scan_links("page links the hub", pages, public)
    named = ["sitemap.xml", "index.xml", "llms.txt", "l.html", "l-manifest.json", "site-index.json", "openapi.json",
             "api.md", "auth.md", "_routes.json", "manifest.webmanifest"]
    surfaces = [public / n for n in named if (public / n).is_file()]
    surfaces += sorted(public.glob("sitemap-*.xml"))  # sitemap-index.xml and one file per family (scripts/split_sitemap.py)
    for must in ("sitemap.xml", "sitemap-index.xml", "llms.txt", "l.html"):
        need((public / must).is_file(), f"{must}: missing from the built tree")
    surfaces += sorted(p for p in (public / ".well-known").rglob("*") if p.is_file()) if (public / ".well-known").is_dir() else []
    mirror = sorted(p for p in (public / "markdown").rglob("*") if p.is_file()) if (public / "markdown").is_dir() else []
    need(len(mirror) >= min(100, min_pages), f"the agent-discovery markdown mirror: {len(mirror)} files")
    scan_links("public surface links the hub", surfaces + mirror, public)
    redirects = public / "_redirects"
    need(redirects.is_file(), "_redirects: missing from the built tree")
    rules = 0
    if redirects.is_file():
        for i, line in enumerate(redirects.read_text().splitlines(), 1):
            parts = line.split()
            if len(parts) >= 2 and not line.lstrip().startswith("#"):
                rules += 1
                # a rule INSIDE the hub (/dev/old -> /dev/) leaks nothing; one from a public path to the hub does
                if dev_links(" " + parts[1]) and not dev_links(" " + parts[0]):
                    offend("a redirect sends a visitor to the hub", f"_redirects:{i}", line)
    print(f"dev-hub: built: {len(pages)} pages, {len(surfaces)} public surfaces, {len(mirror)} mirror files, {rules} redirect rules scanned for /dev links")
    # 2. the app and its payloads
    app = sorted(p for p in (public / "static/neural").rglob("*") if p.is_file()) if (public / "static/neural").is_dir() else []
    need(any(p.name == "neural.js" for p in app), "static/neural/: no neural.js (the app bundle) in the built tree")
    scan_links("the app links the hub", app, public)
    titles = [m.group(1).strip() for p in forward.rglob("*.html") for m in [re.search(r"<title>([^<]{8,})</title>", p.read_text(errors="replace"))] if m]
    marks = sorted(set(titles) | set(HUB_TEXT))
    need(len(marks) >= 4, f"the hub's own text: {len(marks)} markers")
    for p in app:
        text = p.read_text(encoding="utf-8", errors="replace")
        for mark in marks:
            if mark in text:
                offend("hub text in the app", str(p.relative_to(public)), mark)
    print(f"dev-hub: built: {len(app)} app files read for /dev links and {len(marks)} pieces of the hub's own text")
    dev_pages = sorted(dev.rglob("*.html")) if dev.is_dir() else []
    need(len(dev_pages) >= 1, "dev/: no hub page in the built tree (run `npm run build:forward` first)")
    # 4. robots
    robots = public / "robots.txt"
    need(robots.is_file(), "robots.txt: missing from the built tree")
    if robots.is_file():
        group, ok = False, False
        for line in robots.read_text().splitlines():
            k, _, v = line.partition(":")
            k, v = k.strip().lower(), v.strip()
            if k == "user-agent":
                group = v == "*"
            elif group and k == "disallow" and v in ("/dev/", "/dev"):
                ok = True
        if not ok:
            offend("robots.txt", "robots.txt", "no `Disallow: /dev/` in the `User-agent: *` group")
    # 5. noindex on every built hub page
    for p in dev_pages:
        if not noindex(p.read_text(encoding="utf-8", errors="replace")):
            offend("built hub page without noindex", str(p.relative_to(public)), "no <meta name=\"robots\" content=\"noindex...\">")
    print(f"dev-hub: built: robots read; {len(dev_pages)} built hub pages read for noindex")
    # 3. the payload budget's page walk leaves dev/ out (last, because it may stop early)
    if payload_walk is None:
        spec = importlib.util.spec_from_file_location("check_payload_budget", ROOT / "scripts/check_payload_budget.py")
        budget = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(budget)
        if not hasattr(budget, "html_pages"):
            offend("the payload budget counts the hub", "scripts/check_payload_budget.py",
                   f"no html_pages() walk that leaves dev/ out: it walks every *.html, the hub's {len(dev_pages)} pages included")
            return
        payload_walk = budget.html_pages
    walked = list(payload_walk(public))
    for p in walked:
        if dev in p.parents:
            offend("the payload budget counts the hub", str(p.relative_to(public)), "check_payload_budget.html_pages yields it")
    print(f"dev-hub: built: the payload budget walks {len(walked)} pages; the hub has {len(dev_pages)}, none of them walked" if not any(dev in p.parents for p in walked) else "dev-hub: built: the payload budget walks hub pages")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--public", type=Path, default=ROOT / "source/public")
    ap.add_argument("--source", action="store_true", help="the source half only (no built site needed)")
    args = ap.parse_args()
    check_source()
    if not args.source:
        check_built(args.public.resolve())
    for p in problems:
        print(p, file=sys.stderr)
    if problems:
        print(f"dev-hub: FAIL: {len(problems)} problem(s). The dev hub must not be in the app or known to normal users.", file=sys.stderr)
        return 1
    print("dev-hub: OK: nothing links to /dev, the app carries none of it, the payload budget leaves it out, robots disallows it, every hub page is noindex" if not args.source else "dev-hub: OK (source half)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
