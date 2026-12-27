#!/usr/bin/env python3
"""Every page under content/ has a source: a page whose source is gone fails here, by name.

WHY (v1.420.0). `regenerate:md` writes pages and never deletes one, so a renamed or removed JSON leaves its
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

AND EVERY PUBLISHED ADDRESS STILL ANSWERS (v1.430.4). A page that is renamed, merged or deleted leaves an address
that search engines, bookmarks and other sites keep. regenerate_redirects.py reads today's pages only, so it cannot
know the address was there; for most of the first year's renames nobody wrote the rule, and nothing failed.
page_addresses.json records every address a page was published at, each in ONE of three places:
  - `published`: a page answers there, or a rule that somebody or some generator already writes (an authored rule,
    a retirement's wildcard, a lowercase rule) leads from it to a page;
  - `moved`: {old address: the page it leads to now}. The emitter writes one exact 301 per row;
  - `gone`: no page of today teaches the same thing. Grouped under a written reason; the address answers 404.
A finding: a page whose address is not recorded (run --update, it only ever adds); a published address with no page and
no rule, which is the page somebody just removed; a move that starts at a living page (it would hide it) or ends at
none; a gone address that has a page or a rule again, or has no reason; an address in two places. The rules are the
emitter's own, asked through the port of Cloudflare's matcher, not a second reading of them.
Checked against the record and not against Git: CI's checkout is shallow and has no history to ask.

IT DELETES NOTHING. To clear a finding: `git rm` the page and send its address to the page that replaced it
(a row in page_addresses.json's `moved`, taken out of `published`; then `npm run validate:redirect-limits:source`); or
restore its source; or, for a page a person writes, add its row with a reason.

Runs in ci-validate.yml, no build:
    python3 scripts/check_page_sources.py                # the gate (npm run validate:page-sources)
    python3 scripts/check_page_sources.py --update       # record the addresses of new pages, then run the gate
    python3 scripts/check_page_sources.py --content DIR  # another tree, pages only (tests/page_sources_test.py)
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import check_redirect_limits as limits  # noqa: E402
import regenerate_category_hub_pages as hubs  # noqa: E402
import regenerate_md_from_json as gen  # noqa: E402
import regenerate_redirects as redirects  # noqa: E402
from _slug import quartz_page_path  # noqa: E402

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


def live_addresses(content):
    """The address of every page under content/: Quartz's own path rule, the home page as /."""
    content = Path(content)
    return {"/" if rel.as_posix() == "index.md" else "/" + quartz_page_path(rel.with_suffix("").as_posix())
            for rel in (page.relative_to(content) for page in content.rglob("*.md"))
            if not any(part.startswith(".") for part in rel.parts)}


def rule_target(rules):
    """address -> where today's emitted rules send it, or None: Cloudflare's own matching, one unlimited list."""
    matcher = limits.construct(limits.parse_redirects("\n".join(rules), max_static=10**9, max_dynamic=10**9))

    def target(address):
        hit = matcher.resolve(address)
        return hit[1] if hit else None
    return target


def measure_addresses(live, record, target, folder=lambda address: False):
    """(findings, counts) for page_addresses.json: every published address has a page, a rule or a reason.
    `folder(address)`: a folder page answers there. Quartz builds one for a family without a page of its own
    (/Submissions/Neck-Crank/), so a rule on that address would hide it, as check_redirect_limits.py says too."""
    published, moved, gone = record["published"], record["moved"], record["gone"]
    findings, place = [], {}
    for where, addresses in (("published", published), ("moved", moved), *(("gone", group["addresses"]) for group in gone)):
        for address in addresses:
            if address in place:
                findings.append(f"{address} is recorded twice ({place[address]} and {where})")
            place[address] = where
    findings += [f"{address}: a page whose address is not recorded. Run this script with --update"
                 for address in sorted(live - place.keys())]
    counts = {"page": 0, "rule": 0, "moved": len(moved), "gone": 0}
    for address in published:
        if address in live or folder(address):
            counts["page"] += 1
            continue
        to = target(address)
        if to is None:
            findings.append(f"{address}: the page is gone and nothing answers there. Name the page that replaced it in "
                            "`moved`, or its reason in `gone`")
        elif to not in live:
            findings.append(f"{address}: a rule sends it to {to}, where no page is")
        else:
            counts["rule"] += 1
    for address, to in moved.items():
        if address in live or folder(address):
            findings.append(f"{address}: `moved`, but a page lives there and the rule would hide it")
        if to not in live:
            findings.append(f"{address}: `moved` to {to}, where no page is (name the last page, not a step on the way)")
        elif target(address) != to:
            findings.append(f"{address}: `moved` to {to}, but the emitted rules send it to {target(address)}")
    for group in gone:
        if not str(group.get("reason") or "").strip():
            findings.append(f"`gone` holds {len(group['addresses'])} address(es) without a reason")
        for address in group["addresses"]:
            counts["gone"] += 1
            if address in live or target(address) is not None:
                findings.append(f"{address}: `gone`, but it answers again. Move it to `published`")
    if not counts["page"]:
        findings.append("page_addresses.json: 0 addresses compared with a page, so nothing was checked")
    return findings, counts


def write_record(record, path):
    path.write_text(json.dumps(record, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--content", type=Path, help="another tree: its pages only, not the addresses")
    parser.add_argument("--update", action="store_true", help="add the addresses of new pages to page_addresses.json")
    args = parser.parse_args(argv)
    findings, compared = measure(args.content or ROOT / "content", HAND_WRITTEN)
    if args.content is None:
        live = live_addresses(ROOT / "content")
        record = json.loads(redirects.PAGE_ADDRESSES.read_text(encoding="utf-8"))
        if args.update:
            known = {*record["published"], *record["moved"], *(a for g in record["gone"] for a in g["addresses"])}
            record["published"] = sorted({*record["published"], *live - known})
            write_record(record, redirects.PAGE_ADDRESSES)
            print(f"{TAG} --update: {len(live - known)} new address(es) recorded")
        address_findings, counts = measure_addresses(live, record, rule_target(limits.unified_rules()),
                                                     limits.Assets.from_content(ROOT).answers)
        findings += address_findings
        print(f"{TAG} compared {sum(counts.values())} published addresses: {counts['page']} have their page, "
              f"{counts['rule']} an older rule to one, {counts['moved']} a recorded move, {counts['gone']} a reason to be gone")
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
        print("  A page with no source: git rm it and send its address to the page that replaced it (`moved` in "
              "page_addresses.json), or restore its source,\n  or, if a person writes it, add it to HAND_WRITTEN with a reason. regenerate:md never deletes "
              "a page.", file=sys.stderr)
        return 1
    print(f"{TAG} OK: every page has a source, or is named as written by hand"
          + ("" if args.content else "; every published address has a page, a rule or a reason"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
