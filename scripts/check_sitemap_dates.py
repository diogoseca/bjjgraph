#!/usr/bin/env python3
"""Gate the built sitemap's <lastmod> dates (each its own source's in Git, none after the built commit or the clock), the tag listings' dates against them, and the sitemap index's files against the one list.

THE FAULT THIS GUARDS (SITEMAP1, v1.393.1). Until v1.393.1 the sitemap printed each page's
`created` date, and `created` was only ever the file's birth time on disk. A deploy builds from a
fresh checkout, so every page was born in the same second: on 7 Dec 2026 all 4,547 production
<lastmod> values fell inside the 0.77 s the deploy's checkout spent writing files
(04:03:42.830 to 04:03:43.601 UTC, one day, 771 distinct values). A crawler that sees every page
"change" at every deploy learns to ignore the field. Now <lastmod> is the page's `modified` date,
the value JSON-LD dateModified already prints: the page's own last commit
(source/quartz/plugins/emitters/contentIndex.ts). A date after the build prints none.

WHY THESE CHECKS, AND NOT "MANY DISTINCT VALUES". Cardinality passes the broken sitemap
(771 values). Each check below fails it, and each says what it counted, so "found nothing" and
"looked at nothing" never print the same line:

  URLS           at least MIN_URLS <url> entries. A sitemap that emitted nothing is not clean.
  DATED_SHARE    at least MIN_DATED_SHARE of them carry a <lastmod>.
  NOT_ITS_SOURCE ZERO dates that are not the page's own source's (v1.425.1): each <lastmod> is, as text,
                 the date Git gives for the page's Markdown file at the built commit. All addresses,
                 no sample, by the same source_dates() that holds dateModified on every page
                 (scripts/check_publication_dates.py; its header has the rule and the walk).
  COMPARED       at least MIN_COMPARED addresses were compared with Git. Nothing compared is red.
  NO_SOURCE      ZERO dated addresses with no Markdown file to have the date from. An undated one is
                 counted by kind and printed; the tag listings are no addresses here and have their
                 own checks, below.
  AMBIGUOUS      ZERO addresses that two Markdown files build to.
  HISTORY        Git answers for every source: not a shallow checkout, not a walk cut short.
  AFTER_HEAD     ZERO dates later than the built commit's own committer time. Every honest date is a
                 commit in HEAD's history, so it is no later than HEAD, while a checkout or build
                 clock is always later: it says which fault NOT_ITS_SOURCE has met.
  FUTURE         ZERO dates later than this check's clock.
  INVALID        ZERO <lastmod> values that do not parse as a zoned ISO time.

NO FLOOR ON THE DAYS (since v1.425.1). Until then DISTINCT_DAYS asked for at least 5 UTC days, a
collapse detector: a build clock gives 1, or 2 across midnight. An honest release collapses the days as
well. v1.425.0 gave almost every page a new description, 4,450 of 4,537 addresses changed on 24 December
2026, and the sitemap stood on exactly 5 days: one more honest commit, to the few pages of two of the other
days, and both deploys would have been red. Which day a page changed is Git's to say, not a number's. The days are still
printed.

NO BUILD-DAY SHARE. Round 1 of SITEMAP1 also capped the share of dates on the build's own day.
It is gone. A commit that touches every page on deploy day is honest, and nothing in the sitemap
alone tells it from a collapse; asking git does. Its supporting evidence had also
measured the wrong set: today's pages, not the tree a deploy on that day would have built.

THE TAG LISTINGS (TAGDATE, v1.410.2). The tag pages (tags/*.html, read from beside the sitemap) list
pages with a date, and printed `created` until v1.410.2: the source file's birth time in the build's
checkout, so all 266 listed dates were the build's day, in the checkout's write order. Since
v1.410.2 source/quartz.config.ts sets `defaultDateType: "modified"`, and PageList and TagContent are
Quartz's own bytes: each listing prints the page's `modified` date, the value this sitemap's <lastmod>
prints, newest first, and equal dates keep the build's input order, which is the SOURCE PATH order
(build.ts sorts the Markdown paths; the comparator returns 0 on a tie under a stable sort). The listing
prints a DAY in the build's time zone (the same formatter as the page's "Last updated" line), so these
checks compare days in this process's local zone, which is the build's when they run in the same job:

  TAG_PAGES / TAG_ITEMS  at least MIN_TAG_PAGES tag pages and MIN_TAG_ITEMS listed items. A build
                 with no tag listing is not clean.
  TAG_UNDATED / TAG_INVALID  every listed item prints a date, and it parses.
  TAG_SITEMAP_MATCH  each listed date is the day of that page's <lastmod>. The sharp check: a listing
                 that reads `created` again prints the build's day against the page's commit day.
  TAG_COMPARED   at least MIN_TAG_COMPARED of the listed items have a dated <url> in the sitemap to
                 compare with; the rest are counted and named, never skipped silently.
  TAG_DISTINCT_DAYS  the listing spans as many days as the <lastmod>s of the same pages. NOT a fixed
                 floor: at v1.410.2 all 26 tag-listed pages last changed in one commit (21 Sep 2026),
                 so the honest listing is ONE day, and one commit re-dating every Learning page makes
                 it one day again. A collapse is a listing narrower than its pages' own dates.
  TAG_AFTER_HEAD / TAG_FUTURE  no listed day after the built commit's day or this clock's day.
  TAG_UNMAPPED   every listed page maps to exactly ONE Markdown file under --content (default
                 content/), by Quartz's own slugifyFilePath (quartz_slug). Counted and printed;
                 an unmapped or ambiguous page fails, because its tie position cannot be checked.
  TAG_ORDER      each list is newest <lastmod> first, and equal times in source path order, compared
                 by UTF-16 code unit as JavaScript's .sort() compares the paths in build.ts.

THE INDEX AND ITS FILES (v1.412.0). scripts/split_sitemap.py publishes the same addresses a second time, as
sitemap-index.xml and one file per family (sitemap-*.xml), read from beside the sitemap. Every other reader keeps
reading sitemap.xml, so what it proves holds for the files only while they add up to it, entry for entry:

  SPLIT_FILES    at least one file is written. A site with no split is not clean.
  SPLIT_INDEX    sitemap-index.xml names exactly the files written, each once, on the site's own origin.
  SPLIT_EMPTY    no file is empty.
  SPLIT_SIZE     no file holds more than MAX_FILE_URLS addresses, what the protocol allows one file.
  SPLIT_MISSING / SPLIT_EXTRA / SPLIT_TWICE  the files' union is sitemap.xml's list: no address in no file, none it does
                 not list, none twice (in two files or in one).
  SPLIT_DATE     each address prints the same <lastmod> text as in sitemap.xml, or none where it prints none. As text:
                 the dates are copied, so another way of writing the same time is a date somebody computed. This is
                 also what holds the files to Git: every address is in one of them, with sitemap.xml's own text.

It prints how many addresses it compared, and they are all of them or it is red. It does NOT know which file an address
belongs in: that rule is the splitter's, pinned by tests/split_sitemap.test.mjs.

The report is the same bytes on every machine. Nothing it prints follows the filesystem's order:
the Markdown walk and each slug's files are sorted, and each failure prints its first three
examples in sorted order (v1.410.4).

The checks read git for HEAD's time and for the sources' dates (both deploys and e2e-full's build job
check out with fetch-depth 0). If git cannot answer, the gate FAILS with HEAD_TIME or HISTORY; it does
not skip. --commit names the commit a past build was made from; --head-time and --now replay its clocks, e.g. the production sitemap fetched on 7 Dec 2026 (the red proof in
docs/Changelog-Archive.md, v1.393.1).
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import date, datetime, timezone
import html
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote

from check_publication_dates import HistoryError, kind_without_source, quartz_slug, source_dates

ROOT = Path(__file__).resolve().parent.parent
MIN_URLS = 4000  # 4,547 at v1.393.1
MIN_DATED_SHARE = 0.99
MIN_COMPARED = MIN_URLS  # 4,537 of 4,537 at v1.425.1

URL = re.compile(r"<url>(.*?)</url>", re.S)
LOC = re.compile(r"<loc>(.*?)</loc>", re.S)
LASTMOD = re.compile(r"<lastmod>(.*?)</lastmod>", re.S)

# The index and its files (v1.412.0). The protocol allows 50,000 addresses a file; the largest held 2,022 then.
INDEX = "sitemap-index.xml"
MAX_FILE_URLS = 50_000

# The tag listings (TAGDATE, v1.410.2). Measured on the capture of v1.410.2: 73 tag pages
# (72 tags and tags/index.html), 144 lists, 266 listed items.
MIN_TAG_PAGES = 60
MIN_TAG_ITEMS = 200
MIN_TAG_COMPARED = 0.99
TAG_LIST = re.compile(r'<ul class="section-ul">(.*?)</ul>', re.S)
TAG_ITEM = re.compile(r'<li class="section-li">(.*?)</li>', re.S)
TAG_META = re.compile(r'<p class="meta">([^<]*)</p>')
TAG_LINK = re.compile(r'<h3><a href="([^"]*)" class="internal">([^<]*)</a></h3>')
LISTED_DAY = re.compile(r"([A-Z][a-z]{2}) (\d{2}), (\d{4})")
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def parse_time(value: str) -> datetime:
    dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError(f"timezone missing: {value!r}")
    return dt.astimezone(timezone.utc)


def head_time(repo: Path = ROOT, commit: str = "HEAD") -> tuple[datetime | None, str]:
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cI", commit, "--"], cwd=repo,
                             capture_output=True, text=True, check=True).stdout
        return parse_time(out), ""
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        detail = getattr(exc, "stderr", "") or str(exc)
        return None, " ".join(str(detail).split())[:200]


def assess(xml: str, head: datetime, now: datetime) -> tuple[dict, list[str]]:
    issues: list[str] = []
    entries = URL.findall(xml)
    dates: list[tuple[str, datetime]] = []
    for entry in entries:
        loc = LOC.search(entry)
        mod = LASTMOD.search(entry)
        if not mod:
            continue
        name = loc.group(1).strip() if loc else "?"
        try:
            dates.append((name, parse_time(mod.group(1))))
        except ValueError:
            issues.append(f"INVALID lastmod {mod.group(1)!r} at {name}")
    days = Counter(dt.date().isoformat() for _, dt in dates)
    after_head = [(n, dt) for n, dt in dates if dt > head]
    future = [(n, dt) for n, dt in dates if dt > now]
    stats = {
        "urls": len(entries),
        "dated": len(dates),
        "undated": len(entries) - len(dates),
        "distinct_values": len({dt for _, dt in dates}),
        "distinct_days": len(days),
        "first": min(dt for _, dt in dates).isoformat() if dates else None,
        "last": max(dt for _, dt in dates).isoformat() if dates else None,
        "head_time": head.isoformat(),
        "after_head": len(after_head),
        "future": len(future),
        "largest_days": sorted(days.items(), key=lambda kv: (-kv[1], kv[0]))[:3],  # ties by day, not by first seen
    }
    if len(entries) < MIN_URLS:
        issues.append(f"URLS {len(entries)} < {MIN_URLS}")
    dated_share = len(dates) / len(entries) if entries else 0.0
    if dated_share < MIN_DATED_SHARE:
        issues.append(f"DATED_SHARE {len(dates)}/{len(entries)} = {dated_share:.2%} "
                      f"< {MIN_DATED_SHARE:.0%}")
    if after_head:
        n, dt = max(after_head, key=lambda r: (r[1], r[0]))
        issues.append(f"AFTER_HEAD {len(after_head)} dates later than HEAD's commit "
                      f"({head.isoformat()}), latest {dt.isoformat()} at {n}")
    if future:
        n, dt = max(future, key=lambda r: (r[1], r[0]))
        issues.append(f"FUTURE {len(future)} dates later than {now.isoformat()}, "
                      f"latest {dt.isoformat()} at {n}")
    return stats, issues


def address_slug(loc: str) -> str:
    """An address -> the slug its page was built at. The sitemap prints an index page as its folder
    (simplifySlug: "index" as "", "X/index" as "X/") and escapes the path (encodeURI)."""
    slug = unquote(re.sub(r"^https?://[^/]+/?", "", loc))
    return slug + "index" if not slug or slug.endswith("/") else slug


def assess_sources(xml: str, history: dict) -> tuple[dict, list[str]]:
    """Every <lastmod> against the date Git gives for its page's own source. Exact, on all addresses."""
    slugs = history["slugs"]
    compared, wrong, listed = 0, [], set()
    twins, dated_bare, bare = [], [], Counter()
    for entry in URL.findall(xml):
        loc, mod = LOC.search(entry), LASTMOD.search(entry)
        where = loc.group(1).strip() if loc else "?"
        slug = address_slug(where)
        if slug not in slugs:
            if mod:
                dated_bare.append(where)
            else:
                bare[kind_without_source(slug + ".html")] += 1
            continue
        want = slugs[slug][0]
        listed.add(slug)
        if len(slugs[slug]) > 1:
            twins.append(f"{where} ({' and '.join(r['source'] for r in slugs[slug])})")
        if not mod:
            continue  # DATED_SHARE counts these
        compared += 1
        if mod.group(1) != want["date"]:
            wrong.append(f"{where} prints {mod.group(1)}, but {want['source']} is of {want['date']} ({want['by']})")
    issues = []
    if wrong:
        issues.append(f"NOT_ITS_SOURCE {len(wrong)} of {compared} at {history['commit'][:9]} (--commit names the commit "
                      f"the site was built from): " + "; ".join(sorted(wrong)[:3]))
    if dated_bare:
        issues.append(f"NO_SOURCE {len(dated_bare)} dated addresses have no source in content/ at "
                      f"{history['commit'][:9]}: " + "; ".join(sorted(dated_bare)[:3]))
    if twins:
        issues.append(f"AMBIGUOUS {len(twins)}: " + "; ".join(sorted(twins)[:3]))
    if compared < MIN_COMPARED:
        issues.append(f"COMPARED {compared} addresses with Git < {MIN_COMPARED}")
    return {
        "source_commit": history["commit"],
        "source_compared": compared,
        "source_mismatches": len(wrong),
        "sources": history["sources"],
        "sources_not_listed": sorted(set(slugs) - listed),
        "without_source": dict(sorted(bare.items())),
    }, issues


def local_day(dt: datetime) -> date:
    """The day this instant falls on in this process's zone: the build's, when run in its job."""
    return dt.astimezone().date()


def listed_day(text: str) -> date | None:
    """The listing's date ("Sep 21, 2026": en-US, short month, two-digit day), or None."""
    m = LISTED_DAY.fullmatch(text.strip())
    if not m or m.group(1) not in MONTHS:
        return None
    try:
        return date(int(m.group(3)), MONTHS.index(m.group(1)) + 1, int(m.group(2)))
    except ValueError:
        return None


def sitemap_times(xml: str) -> dict[str, datetime | None]:
    """slug -> <lastmod> (None when the <url> has none or it does not parse)."""
    out: dict[str, datetime | None] = {}
    for entry in URL.findall(xml):
        loc = LOC.search(entry)
        if not loc:
            continue
        slug = re.sub(r"^https?://[^/]+/?", "", loc.group(1).strip())
        mod = LASTMOD.search(entry)
        try:
            out[slug] = parse_time(mod.group(1)) if mod else None
        except ValueError:
            out[slug] = None
    return out


def path_order(rel: str) -> bytes:
    """JavaScript's default .sort() key: UTF-16 code units (build.ts sorts the paths this way)."""
    return rel.encode("utf-16-be")


def source_paths(content: Path) -> dict[str, list[str]]:
    """slug -> the Markdown paths (relative to the content root) that build to it, in path order.

    SORTED, never the walk's order: rglob returns a directory in the filesystem's own order (ext4
    hashes names with a per-filesystem seed, tmpfs lists newest first), so an unsorted walk made
    TAG_UNMAPPED print a slug's two files in one order on the seat's disk and the other on the
    runner (v1.410.4, PR #565's first CI run). The verdicts never depended on it: a slug maps only
    when it has exactly ONE file, and TAG_ORDER compares that file's path. Pinned by
    tests/sitemap_dates.test.mjs's reversed-walk case."""
    out: dict[str, list[str]] = {}
    if content.is_dir():
        rels = sorted((f.relative_to(content).as_posix() for f in content.rglob("*.md")), key=path_order)
        for rel in rels:
            out.setdefault(quartz_slug(rel), []).append(rel)
    return out


def assess_tags(public: Path, xml: str, head: datetime, now: datetime,
                content: Path) -> tuple[dict, list[str]]:
    """The tag listings against the sitemap. Every count is printed; nothing found is a failure."""
    issues: list[str] = []
    lastmod = sitemap_times(xml)
    sources = source_paths(content)
    pages = sorted((public / "tags").rglob("*.html")) if (public / "tags").is_dir() else []
    head_day, now_day = local_day(head), local_day(now)
    n_pages = n_lists = n_items = compared = pairs = mapped = 0
    undated, invalid, mismatch, absent, after_head, future, disorder, unmapped = [], [], [], [], [], [], [], []
    listed_days: set[date] = set()
    true_days: set[date] = set()
    for page in pages:
        rel = page.relative_to(public).as_posix()
        lists = TAG_LIST.findall(page.read_text(encoding="utf-8"))
        if not lists:
            continue
        n_pages += 1
        for ul in lists:
            n_lists += 1
            rows = []
            for li in TAG_ITEM.findall(ul):
                n_items += 1
                link = TAG_LINK.search(li)
                slug = re.sub(r"^(?:\.\./|\./)+", "", link.group(1)) if link else "?"
                where = f"{rel} -> {slug}"
                found = sources.get(html.unescape(slug), [])
                if len(found) == 1:
                    mapped += 1
                    src = found[0]
                else:
                    unmapped.append(f"{where} ({len(found)} source files: {found[:3]})")
                    src = None
                meta = TAG_META.search(li)
                day = listed_day(meta.group(1)) if meta else None
                if not meta:
                    undated.append(where)
                elif day is None:
                    invalid.append(f"{meta.group(1)!r} at {where}")
                if day is not None:
                    listed_days.add(day)
                    if day > head_day:
                        after_head.append(f"{day} at {where}")
                    if day > now_day:
                        future.append(f"{day} at {where}")
                if slug not in lastmod:
                    absent.append(where)
                    rows.append((None, src, slug))
                    continue
                t = lastmod[slug]
                if t is None:
                    mismatch.append(f"{where}: listed {day}, the sitemap prints no date")
                    rows.append((None, src, slug))
                    continue
                compared += 1
                true_days.add(local_day(t))
                if day is not None and day != local_day(t):
                    mismatch.append(f"{where}: listed {day}, <lastmod> {local_day(t)}")
                rows.append((t, src, slug))
            for (t1, p1, s1), (t2, p2, s2) in zip(rows, rows[1:]):
                if t1 is None or t2 is None or p1 is None or p2 is None:
                    continue
                pairs += 1
                if t1 < t2 or (t1 == t2 and path_order(p1) > path_order(p2)):
                    disorder.append(f"{rel}: {p1} ({t1.isoformat()}) before {p2} ({t2.isoformat()})")
    stats = {
        "tag_pages": n_pages,
        "tag_lists": n_lists,
        "tag_items": n_items,
        "tag_compared": compared,
        "tag_not_in_sitemap": len(absent),
        "tag_mapped": mapped,
        "tag_listed_days": len(listed_days),
        "tag_lastmod_days": len(true_days),
        "tag_order_pairs": pairs,
        "tag_zone": datetime.now().astimezone().tzname(),
    }
    if n_pages < MIN_TAG_PAGES:
        issues.append(f"TAG_PAGES {n_pages} tag pages with a listing < {MIN_TAG_PAGES}")
    if n_items < MIN_TAG_ITEMS:
        issues.append(f"TAG_ITEMS {n_items} listed items < {MIN_TAG_ITEMS}")
    for token, rows in (("TAG_UNDATED", undated), ("TAG_INVALID", invalid),
                        ("TAG_SITEMAP_MATCH", mismatch), ("TAG_AFTER_HEAD", after_head),
                        ("TAG_FUTURE", future), ("TAG_UNMAPPED", unmapped), ("TAG_ORDER", disorder)):
        if rows:  # sorted: the report names the same three examples whatever order they were met in
            issues.append(f"{token} {len(rows)}: " + "; ".join(sorted(rows)[:3]))
    share = compared / n_items if n_items else 0.0
    if share < MIN_TAG_COMPARED:
        issues.append(f"TAG_COMPARED {compared}/{n_items} = {share:.2%} < {MIN_TAG_COMPARED:.0%}; "
                      f"not in the sitemap: " + "; ".join(sorted(absent)[:3]))
    if len(listed_days) < len(true_days):
        issues.append(f"TAG_DISTINCT_DAYS the listings span {len(listed_days)} day(s), their pages' "
                      f"<lastmod>s {len(true_days)}")
    return stats, issues


def assess_split(public: Path, xml: str) -> tuple[dict, list[str]]:
    """sitemap-index.xml and the files it names, against sitemap.xml. Every count is printed; nothing found is a failure."""
    issues: list[str] = []

    def rows(text: str) -> list[tuple[str, str | None]]:
        """(address, <lastmod> as printed or None) of every <url>, in order."""
        out = []
        for entry in URL.findall(text):
            loc, mod = LOC.search(entry), LASTMOD.search(entry)
            out.append((loc.group(1).strip() if loc else "?", mod.group(1) if mod else None))
        return out

    def report(token: str, found: list[str]) -> None:
        if found:
            issues.append(f"{token} {len(found)}: " + "; ".join(sorted(found)[:3]))

    whole = dict(rows(xml))
    files = {p.name: rows(p.read_text(encoding="utf-8")) for p in sorted(public.glob("sitemap-*.xml")) if p.name != INDEX}
    if not files:
        issues.append("SPLIT_FILES no sitemap-*.xml beside sitemap.xml (npm run regenerate:sitemaps writes them)")
    index = public / INDEX
    named = Counter(LOC.findall(index.read_text(encoding="utf-8"))) if index.is_file() else Counter()
    if not index.is_file():
        issues.append(f"SPLIT_INDEX no {INDEX} beside sitemap.xml")
    else:
        origins = {m.group(0) for loc in whole for m in [re.match(r"https?://[^/]+", loc)] if m}
        address = {f"{origin}/{name}": name for origin in origins for name in files}
        off = [f"written and not named: {name}" for name in files if not any(address.get(loc) == name for loc in named)]
        off += [f"named and not written: {loc}" for loc in named if loc not in address]
        off += [f"named twice: {loc}" for loc, n in named.items() if n > 1]
        report("SPLIT_INDEX", off)
    where: dict[str, list[str]] = {}
    moved = []
    for name, found in files.items():
        if not found:
            issues.append(f"SPLIT_EMPTY {name} holds no address")
        if len(found) > MAX_FILE_URLS:
            issues.append(f"SPLIT_SIZE {name} holds {len(found)} addresses; the protocol allows {MAX_FILE_URLS}")
        for loc, mod in found:
            where.setdefault(loc, []).append(name)
            if loc in whole and mod != whole[loc]:
                moved.append(f"{loc}: {mod or 'none'}, sitemap.xml {whole[loc] or 'none'} ({name})")
    report("SPLIT_MISSING", [loc for loc in whole if loc not in where])
    report("SPLIT_EXTRA", [f"{loc} ({', '.join(names)})" for loc, names in where.items() if loc not in whole])
    report("SPLIT_TWICE", [f"{loc} ({', '.join(names)})" for loc, names in where.items() if len(names) > 1])
    report("SPLIT_DATE", moved)
    stats = {
        "split_named": sum(named.values()),
        "split_files": len(files),
        "split_urls": sum(len(found) for found in files.values()),
        "split_compared": sum(loc in where for loc in whole),
        "split_largest": max((len(found) for found in files.values()), default=0),
    }
    return stats, issues


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sitemap", type=Path, default=ROOT / "source/public/sitemap.xml")
    parser.add_argument("--commit", default="HEAD", help="the commit the site was built from")
    parser.add_argument("--repo", type=Path, default=ROOT, help="the repository that holds it")
    parser.add_argument("--head-time", help="ISO time of the built commit (default: --commit's own)")
    parser.add_argument("--now", help="ISO time of the build (default: this clock)")
    parser.add_argument("--content", type=Path, default=ROOT / "content",
                        help="the Markdown root the build read (default: content/): the tie order's paths")
    parser.add_argument("--write-stats", type=Path)
    args = parser.parse_args()
    if args.head_time:
        head = parse_time(args.head_time)
    else:
        head, why = head_time(args.repo, args.commit)
        if head is None:
            print(f"FAIL HEAD_TIME git could not date HEAD, so AFTER_HEAD cannot run: {why}")
            return 1
    now = parse_time(args.now) if args.now else datetime.now(timezone.utc)
    xml = args.sitemap.read_text(encoding="utf-8")
    stats, issues = assess(xml, head, now)
    try:
        source_stats, source_issues = assess_sources(xml, source_dates(args.repo, args.commit))
    except HistoryError as exc:  # red, and the checks that need no history still run
        source_stats, source_issues = {}, [f"HISTORY {exc}", f"COMPARED 0 addresses with Git < {MIN_COMPARED}"]
    stats.update(source_stats)
    issues += source_issues
    tag_stats, tag_issues = assess_tags(args.sitemap.parent, xml, head, now, args.content)
    stats.update(tag_stats)
    split_stats, split_issues = assess_split(args.sitemap.parent, xml)
    stats.update(split_stats)
    if args.write_stats:
        args.write_stats.write_text(json.dumps(stats, indent=2) + "\n")
    print(f"Sitemap dates: {stats['urls']} URLs, {stats['dated']} dated ({stats['undated']} "
          f"undated), {stats['distinct_values']} values on {stats['distinct_days']} UTC days, "
          f"{stats['first']} .. {stats['last']}")
    print(f"  after HEAD ({stats['head_time']}): {stats['after_head']}; future: {stats['future']}; "
          f"largest days {stats['largest_days']}")
    if source_stats:
        off, bare = stats["sources_not_listed"], stats["without_source"]
        print(f"  against Git at {stats['source_commit'][:9]}: {stats['source_compared']} addresses compared with their own "
              f"source's date, {stats['source_mismatches']} mismatches; {len(off)} of {stats['sources']} sources not in the "
              f"sitemap ({', '.join(off[:3]) or 'none'}); addresses with no source and no date: "
              f"{', '.join(f'{n} x {kind}' for kind, n in bare.items()) or 'none'}")
    print(f"Tag listings: {stats['tag_pages']} tag pages, {stats['tag_lists']} lists, "
          f"{stats['tag_items']} items; {stats['tag_compared']} compared with <lastmod> "
          f"({stats['tag_not_in_sitemap']} not in the sitemap); {stats['tag_mapped']} mapped to a "
          f"source file; {stats['tag_listed_days']} listed "
          f"day(s) against {stats['tag_lastmod_days']}; {stats['tag_order_pairs']} order pairs; "
          f"days in zone {stats['tag_zone']}")
    print(f"Sitemap index: {stats['split_named']} files named, {stats['split_files']} written; {stats['split_urls']} "
          f"addresses in them, {stats['split_compared']} compared with sitemap.xml; largest file {stats['split_largest']}")
    for issue in issues + tag_issues + split_issues:
        print("FAIL " + issue)
    if not issues:
        print("PASS sitemap dates: coverage, each its own source's in Git, none after HEAD or in the future, all valid")
    if not tag_issues:
        print("PASS tag listings: each date is its page's <lastmod> day, in order, none after HEAD")
    if not split_issues:
        print("PASS sitemap index: it names every file, and the files add up to sitemap.xml, each address once with its date")
    return int(bool(issues or tag_issues or split_issues))


if __name__ == "__main__":
    sys.exit(main())
