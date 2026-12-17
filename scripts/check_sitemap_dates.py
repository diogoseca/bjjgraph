#!/usr/bin/env python3
"""Gate the built sitemap's <lastmod> dates (none after the built commit or the clock, spread over enough days), and the tag listings' dates against them.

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
  DISTINCT_DAYS  at least MIN_DISTINCT_DAYS UTC days. A build clock gives 1 (2 across midnight).
                 This is a collapse detector, not a spread policy: the same dates are dateModified,
                 whose spread tests/artifacts/publication_date_policy.json already holds in both
                 deploys (scripts/check_publication_dates.py, run by published-time.spec.ts).
  AFTER_HEAD     ZERO dates later than the built commit's own committer time. This is the sharp
                 check: every honest date is a commit in HEAD's history, so it is no later than
                 HEAD, while a checkout or build clock is always later. It also fails a partial
                 leak that no share or spread check would see.
  FUTURE         ZERO dates later than this check's clock.
  INVALID        ZERO <lastmod> values that do not parse as a zoned ISO time.

NO BUILD-DAY SHARE. Round 1 of SITEMAP1 also capped the share of dates on the build's own day.
It is gone. A commit that touches every page on deploy day is honest, and nothing in the sitemap
alone tells it from a collapse; AFTER_HEAD does, by asking git. Its supporting evidence had also
measured the wrong set: today's pages, not the tree a deploy on that day would have built.

THE TAG LISTINGS (TAGDATE, v1.410.2). The tag pages (tags/*.html, read from beside the sitemap) list
pages with a date, and printed `created` until v1.410.2: the source file's birth time in the build's
checkout, so all 266 listed dates were the build's day, in the checkout's write order. They now print
the page's `modified` date, the value this sitemap's <lastmod> prints, newest first, ties by title
then slug (source/quartz/components/PageList.tsx). The listing prints a DAY in the build's time zone
(the same formatter as the page's "Last updated" line), so these checks compare days in this
process's local zone, which is the build's when they run in the same job:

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
  TAG_ORDER      each list is newest <lastmod> first, equal times by lower-case title then slug,
                 compared by code point (the comparator's own order; no locale can reorder it).

The checks read git for HEAD's time (the deploys check out with fetch-depth 0). If git cannot
answer, the gate FAILS with HEAD_TIME; it does not skip. --head-time and --now replay a past
build, e.g. the production sitemap fetched on 7 Dec 2026 (the red proof in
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

ROOT = Path(__file__).resolve().parent.parent
MIN_URLS = 4000  # 4,547 at v1.393.1
MIN_DATED_SHARE = 0.99
MIN_DISTINCT_DAYS = 5

URL = re.compile(r"<url>(.*?)</url>", re.S)
LOC = re.compile(r"<loc>(.*?)</loc>", re.S)
LASTMOD = re.compile(r"<lastmod>(.*?)</lastmod>", re.S)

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


def head_time() -> tuple[datetime | None, str]:
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cI", "HEAD"], cwd=ROOT,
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
        "largest_days": days.most_common(3),
    }
    if len(entries) < MIN_URLS:
        issues.append(f"URLS {len(entries)} < {MIN_URLS}")
    dated_share = len(dates) / len(entries) if entries else 0.0
    if dated_share < MIN_DATED_SHARE:
        issues.append(f"DATED_SHARE {len(dates)}/{len(entries)} = {dated_share:.2%} "
                      f"< {MIN_DATED_SHARE:.0%}")
    if len(days) < MIN_DISTINCT_DAYS:
        issues.append(f"DISTINCT_DAYS {len(days)} < {MIN_DISTINCT_DAYS}")
    if after_head:
        n, dt = max(after_head, key=lambda r: r[1])
        issues.append(f"AFTER_HEAD {len(after_head)} dates later than HEAD's commit "
                      f"({head.isoformat()}), latest {dt.isoformat()} at {n}")
    if future:
        n, dt = max(future, key=lambda r: r[1])
        issues.append(f"FUTURE {len(future)} dates later than {now.isoformat()}, "
                      f"latest {dt.isoformat()} at {n}")
    return stats, issues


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


def assess_tags(public: Path, xml: str, head: datetime, now: datetime) -> tuple[dict, list[str]]:
    """The tag listings against the sitemap. Every count is printed; nothing found is a failure."""
    issues: list[str] = []
    lastmod = sitemap_times(xml)
    pages = sorted((public / "tags").rglob("*.html")) if (public / "tags").is_dir() else []
    head_day, now_day = local_day(head), local_day(now)
    n_pages = n_lists = n_items = compared = pairs = 0
    undated, invalid, mismatch, absent, after_head, future, disorder = [], [], [], [], [], [], []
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
                title = html.unescape(link.group(2)) if link else ""
                where = f"{rel} -> {slug}"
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
                    rows.append((None, title, slug))
                    continue
                t = lastmod[slug]
                if t is None:
                    mismatch.append(f"{where}: listed {day}, the sitemap prints no date")
                    rows.append((None, title, slug))
                    continue
                compared += 1
                true_days.add(local_day(t))
                if day is not None and day != local_day(t):
                    mismatch.append(f"{where}: listed {day}, <lastmod> {local_day(t)}")
                rows.append((t, title, slug))
            for (t1, a1, s1), (t2, a2, s2) in zip(rows, rows[1:]):
                if t1 is None or t2 is None:
                    continue
                pairs += 1
                if t1 < t2 or (t1 == t2 and (a1.lower(), s1) > (a2.lower(), s2)):
                    disorder.append(f"{rel}: {s1} ({t1.isoformat()}) before {s2} ({t2.isoformat()})")
    stats = {
        "tag_pages": n_pages,
        "tag_lists": n_lists,
        "tag_items": n_items,
        "tag_compared": compared,
        "tag_not_in_sitemap": len(absent),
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
                        ("TAG_FUTURE", future), ("TAG_ORDER", disorder)):
        if rows:
            issues.append(f"{token} {len(rows)}: " + "; ".join(rows[:3]))
    share = compared / n_items if n_items else 0.0
    if share < MIN_TAG_COMPARED:
        issues.append(f"TAG_COMPARED {compared}/{n_items} = {share:.2%} < {MIN_TAG_COMPARED:.0%}; "
                      f"not in the sitemap: " + "; ".join(absent[:3]))
    if len(listed_days) < len(true_days):
        issues.append(f"TAG_DISTINCT_DAYS the listings span {len(listed_days)} day(s), their pages' "
                      f"<lastmod>s {len(true_days)}")
    return stats, issues


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sitemap", type=Path, default=ROOT / "source/public/sitemap.xml")
    parser.add_argument("--head-time", help="ISO time of the built commit (default: git HEAD)")
    parser.add_argument("--now", help="ISO time of the build (default: this clock)")
    parser.add_argument("--write-stats", type=Path)
    args = parser.parse_args()
    if args.head_time:
        head = parse_time(args.head_time)
    else:
        head, why = head_time()
        if head is None:
            print(f"FAIL HEAD_TIME git could not date HEAD, so AFTER_HEAD cannot run: {why}")
            return 1
    now = parse_time(args.now) if args.now else datetime.now(timezone.utc)
    xml = args.sitemap.read_text(encoding="utf-8")
    stats, issues = assess(xml, head, now)
    tag_stats, tag_issues = assess_tags(args.sitemap.parent, xml, head, now)
    stats.update(tag_stats)
    if args.write_stats:
        args.write_stats.write_text(json.dumps(stats, indent=2) + "\n")
    print(f"Sitemap dates: {stats['urls']} URLs, {stats['dated']} dated ({stats['undated']} "
          f"undated), {stats['distinct_values']} values on {stats['distinct_days']} UTC days, "
          f"{stats['first']} .. {stats['last']}")
    print(f"  after HEAD ({stats['head_time']}): {stats['after_head']}; future: {stats['future']}; "
          f"largest days {stats['largest_days']}")
    print(f"Tag listings: {stats['tag_pages']} tag pages, {stats['tag_lists']} lists, "
          f"{stats['tag_items']} items; {stats['tag_compared']} compared with <lastmod> "
          f"({stats['tag_not_in_sitemap']} not in the sitemap); {stats['tag_listed_days']} listed "
          f"day(s) against {stats['tag_lastmod_days']}; {stats['tag_order_pairs']} order pairs; "
          f"days in zone {stats['tag_zone']}")
    for issue in issues + tag_issues:
        print("FAIL " + issue)
    if not issues:
        print("PASS sitemap dates: coverage, days, none after HEAD or in the future, all valid")
    if not tag_issues:
        print("PASS tag listings: each date is its page's <lastmod> day, in order, none after HEAD")
    return int(bool(issues or tag_issues))


if __name__ == "__main__":
    sys.exit(main())
