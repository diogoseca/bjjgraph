#!/usr/bin/env python3
"""regenerate_redirects.py — emit source/public/_redirects for Cloudflare Pages.

Static site has no router and Linux is case-sensitive, so lowercase variants
of canonical mixed-case URLs (e.g. /transitions/foo) 404 hard. This script
walks the canonical content tree and writes a Cloudflare _redirects file
that 301s lowercase paths to their canonical mixed-case form.

Hub pages only — role pages (Top/Bottom/Attacker/Defender) were never produced
as lowercase URLs, so skipping them keeps us under Cloudflare's 2,000
static-rule limit.

TWO OUTPUTS (v1.237.2, RDR546). Cloudflare loaded only the first 100 of 1,954 rules
for months: see split_rules() and scripts/check_redirect_limits.py. `_redirects` now
lists every static rule first, and every category rule also goes to
static/redirect-fallback.json, which functions/_middleware.js bundles and answers from
before any page lookup.

A PAGE THAT WENT (v1.430.4). This script walks TODAY'S content tree, so a page that is renamed, merged or
deleted takes its case rule with it and nothing here can know it ever was: for months a rename left no redirect
unless a person wrote one. An `aliases[]` entry does not help either: its rule has a lowercase source
only, and the address the page was published at has capitals. So the old addresses are recorded in
page_addresses.json, `moved` names the page each one leads to now, and collect_moved_rules() emits one exact 301
per row. scripts/check_page_sources.py fails in ci-validate when a published address has neither a page, nor a
rule, nor a written reason.

Runs automatically after `npm run build` via the `postbuild` hook.

TARGETS ARE QUARTZ'S PAGE PATHS (v1.212.7, OCREDIR1). Both the canonical target and its lowercase
source come from `_slug.quartz_page_path`, the same rule Quartz builds pages with. Before, only
spaces became hyphens, so 100% Sweep's rule pointed at /Transitions/100%-Sweep, which is not
built, and the real page's lowercase variant /transitions/100-percent-sweep 404'd.
scripts/check_redirect_targets.py verifies, after the build, that every emitted target resolves.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = PROJECT_ROOT / "content"
PUBLIC_DIR = PROJECT_ROOT / "source" / "public"
OUTPUT = PUBLIC_DIR / "_redirects"
# Hand-authored rules. Quartz's Static emitter copies this to public/static/_redirects,
# which Cloudflare NEVER reads (it only reads the deploy root) — so this script must
# fold it into OUTPUT or the rules ship dead. See collect_authored_rules().
AUTHORED_REDIRECTS = PROJECT_ROOT / "source" / "quartz" / "static" / "_redirects"
# Every address a page of ours was ever published at, and where the ones without a page lead (v1.430.4).
PAGE_ADDRESSES = PROJECT_ROOT / "page_addresses.json"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _slug import quartz_page_path, slugify  # page paths (targets) · alias 301 source slugs
import check_redirect_limits  # the exact port of Cloudflare's _redirects parser

CATEGORIES = ("Positions", "Transitions", "Submissions")
ROLE_PAGES = {"Top", "Bottom", "Attacker", "Defender"}
# The category table the Pages middleware bundles and answers from first (see split_rules). Its
# prefixes are a subset of regenerate_agent_discovery.py's routed CATEGORIES and equal
# site/redirect-fallback.mjs's CATEGORY_PREFIXES; check_redirect_limits.py fails if a rule ever
# falls outside the built _routes.json.
FALLBACK_REL = Path("static") / "redirect-fallback.json"
FALLBACK_PREFIXES = tuple(f"/{category}/" for category in CATEGORIES)
FALLBACK_STATUSES = {301, 302, 303, 307, 308}


def walk(cat_dir: Path, pattern: str) -> list[Path]:
    """Every file under `cat_dir` matching `pattern`, in ONE order on every machine (v1.393.3, REDIR1).

    `rglob` yields a directory's entries in the order the filesystem stores them. On ext4 that is a
    hash order, stable on one filesystem and different on another, so a local build and CI's emitted
    the same 1,807 lines with 1,643 generated rules in a different order (INDEXNOW1 REDIRECTS, 9 Dec
    2026): Cloudflare loaded the same rules either way, but the bytes told two builds apart, and a
    source two files ever claim would have been won by whichever came first on that disk. Sorted by
    the path's parts below `cat_dir` (code-point order, no locale), both walks are the same list
    everywhere. tests/redirect_limits_test.py (WalkOrder) feeds two directory orders and asserts
    identical bytes.
    """
    return sorted(cat_dir.rglob(pattern), key=lambda path: path.relative_to(cat_dir).parts)


def canonical_url_for(json_file: Path) -> str:
    """Canonical site URL for a content JSON file: the path Quartz builds its page at (case kept)."""
    rel = json_file.relative_to(CONTENT_DIR).with_suffix("")
    return "/" + quartz_page_path(rel.as_posix())


def collect_alias_rules(seen: set[str]) -> list[str]:
    """Emit one lowercase `/<canonical-parent>/<alias-slug> /<Canonical> 301` per alias.

    Reads `aliases[]` from every content JSON. The alias source is derived from
    the canonical URL's PARENT path (H4): for a hub like
    content/Submissions/Rear Naked Choke.json the source is
    /submissions/<alias> ; for a nested variant under
    content/Submissions/Inside Heel Hook/ the source keeps the subdir
    (/submissions/inside-heel-hook/<alias>) instead of collapsing to the
    category root where it could 301-hijack an unrelated top-level slug.

    One LOWERCASE source per alias (H5). Path matching is case-sensitive, so the
    cased form /Transitions/Knee-Cut-Pass is NOT covered by it: where that was a
    published page, its row in page_addresses.json is. True HTTP 301s are the strongest
    dedup signal per Google's canonical guidance, and `_redirects` is the single
    owner of alias redirects (frontmatter `aliases:` emission was dropped).

    NOTE: no-op until aliases[] arrays are populated (epic phase 12).
    """
    rules: list[str] = []
    for cat in CATEGORIES:
        cat_dir = CONTENT_DIR / cat
        if not cat_dir.exists():
            continue
        for json_file in walk(cat_dir, "*.json"):
            try:
                with open(json_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except (json.JSONDecodeError, OSError):
                continue
            if not isinstance(data, dict):
                continue
            aliases = data.get("aliases") or []
            if not isinstance(aliases, list) or not aliases:
                continue

            canonical = canonical_url_for(json_file)           # case-preserved TO
            parent = canonical.rsplit("/", 1)[0]               # keep subdir (H4)
            for alias in aliases:
                if not isinstance(alias, str) or not alias.strip():
                    continue
                alias_slug = slugify(alias)
                if not alias_slug:
                    continue
                src = f"{parent}/{alias_slug}".lower()          # single lowercase source (H5)
                if src == canonical.lower() or src in seen:
                    continue
                seen.add(src)
                rules.append(f"{src} {canonical} 301")
    return rules


def collect_authored_rules(seen: set[str]) -> list[str]:
    """Carry over the hand-authored rules from source/quartz/static/_redirects.

    These were being SILENTLY DISCARDED (v1.77.0 fix): this script does a full
    `write_text` of the rules it generates, and Quartz's Static emitter only copies
    the authored file to `public/static/_redirects`, which Cloudflare never reads —
    it reads the deploy root. Net effect since v1.20.0: `/Training/*` and the
    Crackhead-Control moves 404'd instead of redirecting, on exactly the old inbound
    links and bookmarks they exist to rescue (a plausible slice of the ~11k origin
    4xx/day in Observatory). Authored rules go FIRST so they win over any generated
    rule with the same source path.
    """
    if not AUTHORED_REDIRECTS.exists():
        return []
    rules: list[str] = []
    for raw in AUTHORED_REDIRECTS.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        src = line.split()[0]
        if src in seen:
            continue
        seen.add(src)
        rules.append(line)
    return rules


def moved_addresses() -> dict[str, str]:
    """{old address: the page it leads to now}, from page_addresses.json (v1.430.4)."""
    return json.loads(PAGE_ADDRESSES.read_text(encoding="utf-8"))["moved"]


def collect_moved_rules(seen: set[str]) -> list[str]:
    """One exact 301 per recorded move, in the record's order. A person's own rule for the address wins."""
    rules = []
    for old, new in moved_addresses().items():
        if old not in seen:
            seen.add(old)
            rules.append(f"{old} {new} 301")
    return rules


def collect_rules() -> tuple[list[str], list[str], list[str]]:
    """(authored + moved, alias, case) rules in first-match order: the file as one unlimited list."""
    seen: set[str] = set()

    # Hand-authored rules FIRST — they are the ones a human decided mattered, and
    # first-match wins in Cloudflare's static rule evaluation.
    authored_rules = collect_authored_rules(seen)
    # The recorded moves next (v1.430.4): somebody named their pages too.
    authored_rules += collect_moved_rules(seen)

    # Alias 301s next (H5). `seen` is shared so the classes never collide.
    alias_rules = collect_alias_rules(seen)

    case_rules: list[str] = []
    for cat in CATEGORIES:
        cat_dir = CONTENT_DIR / cat
        if not cat_dir.exists():
            continue
        for md in walk(cat_dir, "*.md"):
            rel = md.relative_to(CONTENT_DIR).with_suffix("")
            if rel.name in ROLE_PAGES:
                continue
            canonical = "/" + quartz_page_path(rel.as_posix())
            lower = canonical.lower()
            if lower == canonical or lower in seen:
                continue
            seen.add(lower)
            case_rules.append(f"{lower} {canonical} 301")
    return authored_rules, alias_rules, case_rules


def split_rules(rules: list[str]) -> tuple[list[str], list[list]]:
    """(_redirects lines, category table) for one first-match-ordered list (v1.237.2, RDR546).

    Cloudflare files a rule as STATIC only while no dynamic rule (a `*` or a `:placeholder`
    in the source) has been seen, and stops reading at the 101st dynamic one. Rule #1 used to
    be `/Training/*`, so only the first 100 of 1,954 rules ever worked. So:
      - `_redirects` lists every exact rule first, in its original order (Cloudflare consults
        the exact map before any wildcard), then the wildcards that must stay at the edge:
        `/l/*`, the 200 rewrite the share links need with NO Function deployed, and
        `/Training/*`, `/Tree/*`, outside the Function's routes;
      - every redirect under /Positions, /Transitions and /Submissions, exact rules first and
        then the wildcards, each in its original order, goes to the category table. The Pages
        middleware bundles it and answers from it BEFORE any page lookup, the order Cloudflare's
        own redirects had (site/redirect-fallback.mjs). Its exact rules stay in `_redirects`
        too, for a deploy whose Function is absent, EXCEPT the recorded moves (v1.430.4): hundreds of
        old addresses would fill Cloudflare's 2,000 static rules, which the pages of today need, so
        a move under a category stands in the table alone.
    Statics-first keeps first-match only while no wildcard shadows an exact rule that follows
    it; check_redirect_limits.py diffs every source's destination to prove it, and fails if any
    rule in the table matches a built page.
    """
    static, edge_dynamic, table_exact, table_wild = [], [], [], []
    moved = moved_addresses()
    for rule in rules:
        source, to, *rest = rule.split()
        status = int(rest[0]) if rest else 302
        dynamic = bool(check_redirect_limits.SPLAT_REGEX.search(source)
                       or check_redirect_limits.PLACEHOLDER_REGEX.search(source))
        category = source.startswith(FALLBACK_PREFIXES) and status in FALLBACK_STATUSES
        if not dynamic:
            if not (category and moved.get(source) == to):
                static.append(rule)
            if category:
                table_exact.append([source, to, status])
        elif category:
            table_wild.append([source, to, status])
        else:
            edge_dynamic.append(rule)
    return static + edge_dynamic, table_exact + table_wild


def fallback_json(fallback: list[list]) -> str:
    rows = ",\n".join(json.dumps(row, ensure_ascii=False) for row in fallback)
    return ('{"version": 1, "note": "Generated by scripts/regenerate_redirects.py; consulted by '
            'functions/_middleware.js (bundled) BEFORE any page lookup, in this order, with Cloudflare\'s '
            'own semantics: exact rules first, then wildcards. Never edit.",\n"rules": [\n' + rows + "\n]}\n")


def main() -> None:
    authored_rules, alias_rules, case_rules = collect_rules()
    if authored_rules:
        moves = moved_addresses().items() & {tuple(rule.split()[:2]) for rule in authored_rules}
        if len(authored_rules) > len(moves):
            print(f"[regenerate_redirects] {len(authored_rules) - len(moves)} authored rule(s) carried over")
        if moves:
            print(f"[regenerate_redirects] {len(moves)} recorded move(s) of {PAGE_ADDRESSES.name}")
    if alias_rules:
        print(f"[regenerate_redirects] {len(alias_rules)} alias 301 rule(s)")
    rules = authored_rules + alias_rules + case_rules
    edge, fallback = split_rules(rules)
    text = "\n".join(edge) + "\n"

    # Hard failure (H5): a silently-truncated _redirects must not ship. The check is the exact
    # port of Cloudflare's parser, so it also refuses a static rule demoted behind a wildcard.
    failures, parsed, redirects = check_redirect_limits.audit(text, str(OUTPUT))
    if failures:
        for failure in failures:
            print(f"[regenerate_redirects] ERROR: {failure}", file=sys.stderr)
        print(f"[regenerate_redirects] ERROR: Cloudflare would not load this _redirects as written "
              f"({check_redirect_limits.summary(parsed, redirects)}); nothing was written.", file=sys.stderr)
        sys.exit(1)

    fallback_output = PUBLIC_DIR / FALLBACK_REL
    fallback_output.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(text)
    fallback_output.write_text(fallback_json(fallback))
    wild = sum(1 for source, _, _ in fallback if "*" in source or ":" in source)
    print(f"[regenerate_redirects] Wrote {len(edge)} rules to {OUTPUT} "
          f"({check_redirect_limits.summary(parsed, redirects)}) and {len(fallback)} category "
          f"rule(s) ({len(fallback) - wild} exact, {wild} wildcard) to {fallback_output}")


if __name__ == "__main__":
    main()
