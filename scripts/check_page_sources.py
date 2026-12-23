#!/usr/bin/env python3
"""Every page under content/ has a source: a page whose source is gone fails here, by name.

WHY (v1.419.0). `regenerate:md` writes pages and never deletes one, so a renamed or removed JSON leaves its
old pages behind: still built, still in the sitemap, linked by nothing but each other. Three of them lived for
eight months. The step that regenerates content/ in ci-validate.yml cannot see one: no source writes the page,
so no run changes it.

WHAT IT COMPARES. Every `*.md` under content/ is one of:
  - a page the generator writes for a JSON that exists. The rule is the generator's own
    (regenerate_md_from_json.pages_written_for), never a copy: a role page left behind by a technique that
    became a family is an orphan too, though a JSON of its name still sits beside it;
  - a category's index page (`content/<Category>.md`, regenerate_category_hub_pages.py), while the category
    has a source;
  - a page written by hand, named in HAND_WRITTEN with its reason.
Anything else is a finding. So is a stale HAND_WRITTEN row: one whose page is gone, one whose page has a
source, one with no reason. It prints how many pages it compared, per family, and fails when a family
compared none: a check that read nothing must never read like a pass.

IT DELETES NOTHING. To clear a finding: `git rm` the page and send its address to the page that replaced it
(source/quartz/static/_redirects, then `npm run validate:redirect-limits:source`); or restore its source; or,
for a page a person writes, add its row with a reason.

Runs in ci-validate.yml, no build:
    python3 scripts/check_page_sources.py                # the gate (npm run validate:page-sources)
    python3 scripts/check_page_sources.py --content DIR  # another tree (tests/page_sources_test.py)
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import regenerate_category_hub_pages as hubs  # noqa: E402
import regenerate_md_from_json as gen  # noqa: E402

TAG = "[check_page_sources]"

# Pages a person writes: no JSON, no generator. A row here is a promise that somebody keeps the page by hand.
HAND_WRITTEN = {
    "index.md": "the home page, an authored root page with no JSON generator (docs/SEO.md)",
    "privacy.md": "the privacy policy, a legal text",
    "terms.md": "the terms of use, a legal text",
    "contact.md": "the contact page: where to write, a few lines and no data behind them",
    "Game Over.md": "the terminal state: frontmatter only, and its alias makes [[game-over]] resolve",
    "Tree.md": "frontmatter only, the retired tree page's address (/Tree redirects home)",
}


def measure(content, hand_written):
    """(findings, compared) for a content/ tree; `compared` counts the pages with a source, by family."""
    content = Path(content)
    findings = []
    pages = {p.relative_to(content).as_posix() for p in content.rglob("*.md")
             if not any(part.startswith(".") for part in p.relative_to(content).parts)}
    sourced = {}  # page -> the family that writes it
    index_pages = set(hubs.CategoryHubPageGenerator(source_dir=str(content)).categories)
    for family in gen.CATEGORIES:
        sources = sorted((content / family).rglob("*.json"))
        for source in sources:
            try:
                data = json.loads(source.read_text(encoding="utf-8"))
                written = gen.pages_written_for(family, source, data)
            except (OSError, ValueError, TypeError, AttributeError) as error:
                findings.append(f"{source.relative_to(content).as_posix()}: the source cannot be read ({error}), so its pages have none")
                continue
            for page in written:
                sourced[page.relative_to(content).as_posix()] = family
        if sources and family in index_pages:
            sourced[f"{family}.md"] = family

    compared = {family: 0 for family in gen.CATEGORIES}
    orphans = []
    for page in sorted(pages):
        if page in sourced:
            compared[sourced[page]] += 1
        elif page not in hand_written:
            orphans.append(page)
    findings += [f"{page}: no source writes this page" for page in orphans]

    for page, reason in sorted(hand_written.items()):
        if page not in pages:
            findings.append(f"HAND_WRITTEN names {page}, which does not exist: remove the row")
        elif page in sourced:
            findings.append(f"HAND_WRITTEN names {page}, which a source writes: remove the row")
        if not str(reason or "").strip():
            findings.append(f"HAND_WRITTEN names {page} without a reason")

    findings += [f"{family}: 0 pages compared, so nothing was checked" for family, n in compared.items() if n == 0]
    return findings, compared


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--content", type=Path, default=ROOT / "content")
    args = parser.parse_args(argv)
    findings, compared = measure(args.content, HAND_WRITTEN)
    total = sum(compared.values())
    print(f"{TAG} compared {total} generated pages with their sources ("
          + " · ".join(f"{family} {n}" for family, n in compared.items())
          + f"), and {len(HAND_WRITTEN)} pages written by hand with their rows")
    if findings:
        print(f"{TAG} FAILED: {len(findings)} finding(s)", file=sys.stderr)
        for finding in findings[:40]:
            print(f"  - {finding}", file=sys.stderr)
        if len(findings) > 40:
            print(f"  … and {len(findings) - 40} more", file=sys.stderr)
        print("  A page with no source: git rm it and redirect its address (source/quartz/static/_redirects), or restore "
              "its source,\n  or, if a person writes it, add it to HAND_WRITTEN with a reason. regenerate:md never deletes "
              "a page.", file=sys.stderr)
        return 1
    print(f"{TAG} OK: every page has a source, or is named as written by hand")
    return 0


if __name__ == "__main__":
    sys.exit(main())
