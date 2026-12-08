#!/usr/bin/env python3
"""Gate the built sitemap's <lastmod> dates: each must say when the page's content changed.

THE FAULT THIS GUARDS (SITEMAP1, v1.398.0). Until v1.398.0 the sitemap printed each page's
`created` date, and `created` was only ever the file's birth time on disk. A deploy builds from a
fresh checkout, so every page was born in the same second: on 7 Dec 2026 all 4,547 production
<lastmod> values fell inside the 0.77 s the deploy's checkout spent writing files
(04:03:42.830 to 04:03:43.601 UTC, one day, 771 distinct values). A crawler that sees every page
"change" at every deploy learns to ignore the field. Now <lastmod> is the last commit of the
page's source JSON (`pageSource` in source/quartz/util/publication.ts), and a page with no known
date prints none.

WHY THESE CHECKS, AND NOT "MANY DISTINCT VALUES". Cardinality passes the broken sitemap
(771 values). Each check below fails it, and each says what it counted, so "found nothing" and
"looked at nothing" never print the same line:

  URLS             at least MIN_URLS <url> entries. A sitemap that emitted nothing is not clean.
  DATED_SHARE      at least MIN_DATED_SHARE of them carry a <lastmod>. A history the build could
                   not read (a shallow clone) leaves pages undated instead of falsely dated, and
                   this is where that shows.
  DISTINCT_DAYS    at least MIN_DISTINCT_DAYS UTC days. A build clock gives 1 (2 across midnight).
                   An honest corpus-wide rewrite still leaves the pages that are their own source
                   (terms, privacy, the hubs: 22 pages on 10 days at v1.398.0), so 5 is safe.
  BUILD_DAY_SHARE  at most MAX_BUILD_DAY_SHARE on the build's UTC day. NOT a small share, and
                   measured, not guessed: on 7 days since May 2026 that day's honest commits
                   changed the source of more than 91% of today's pages (26 May 92.9%, 18 Jun
                   92.7%, then 10 Sep, 18 Jul, 15 Jul, 15 Oct, 30 Jun), so a deploy on such a day
                   is honestly ~93% "today", and a small cap would have failed all 7. 95% follows
                   publication_date_policy.json's modified ceiling (D-308) and still fails the
                   collapse, which is 100%.
  AFTER_HEAD       ZERO dates later than the built commit's own committer time. This is the sharp
                   one: every honest date is a commit in HEAD's history, so it is no later than
                   HEAD; a checkout or build clock is always later. It fails a partial leak that
                   the share check would pass.
  FUTURE           ZERO dates later than this check's clock.

The checks read git for HEAD's time (the deploys check out with fetch-depth 0). If git cannot
answer, the gate FAILS; it does not skip. --head-time and --now replay a past build, e.g. the
production sitemap fetched on 7 Dec 2026 (the red proof in docs/Changelog-Archive.md, v1.398.0).
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
MIN_URLS = 4000  # 4,547 at v1.398.0
MIN_DATED_SHARE = 0.99
MIN_DISTINCT_DAYS = 5
MAX_BUILD_DAY_SHARE = 0.95

URL = re.compile(r"<url>(.*?)</url>", re.S)
LOC = re.compile(r"<loc>(.*?)</loc>", re.S)
LASTMOD = re.compile(r"<lastmod>(.*?)</lastmod>", re.S)


def parse_time(value: str) -> datetime:
    dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError(f"timezone missing: {value!r}")
    return dt.astimezone(timezone.utc)


def head_time() -> datetime:
    out = subprocess.run(["git", "log", "-1", "--format=%cI", "HEAD"], cwd=ROOT,
                         capture_output=True, text=True, check=True).stdout
    return parse_time(out)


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
    build_day = now.date().isoformat()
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
        "build_day": build_day,
        "build_day_share": days.get(build_day, 0) / len(dates) if dates else 1.0,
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
    if stats["build_day_share"] > MAX_BUILD_DAY_SHARE:
        issues.append(f"BUILD_DAY_SHARE {days.get(build_day, 0)}/{len(dates)} on {build_day} = "
                      f"{stats['build_day_share']:.2%} > {MAX_BUILD_DAY_SHARE:.0%}")
    if after_head:
        n, dt = max(after_head, key=lambda r: r[1])
        issues.append(f"AFTER_HEAD {len(after_head)} dates later than HEAD's commit "
                      f"({head.isoformat()}), latest {dt.isoformat()} at {n}")
    if future:
        n, dt = max(future, key=lambda r: r[1])
        issues.append(f"FUTURE {len(future)} dates later than {now.isoformat()}, "
                      f"latest {dt.isoformat()} at {n}")
    return stats, issues


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sitemap", type=Path, default=ROOT / "source/public/sitemap.xml")
    parser.add_argument("--head-time", help="ISO time of the built commit (default: git HEAD)")
    parser.add_argument("--now", help="ISO time of the build (default: this clock)")
    parser.add_argument("--write-stats", type=Path)
    args = parser.parse_args()
    head = parse_time(args.head_time) if args.head_time else head_time()
    now = parse_time(args.now) if args.now else datetime.now(timezone.utc)
    stats, issues = assess(args.sitemap.read_text(encoding="utf-8"), head, now)
    if args.write_stats:
        args.write_stats.write_text(json.dumps(stats, indent=2) + "\n")
    print(f"Sitemap dates: {stats['urls']} URLs, {stats['dated']} dated ({stats['undated']} "
          f"undated), {stats['distinct_values']} values on {stats['distinct_days']} UTC days, "
          f"{stats['first']} .. {stats['last']}")
    print(f"  build day {stats['build_day']}: {stats['build_day_share']:.2%}; "
          f"after HEAD ({stats['head_time']}): {stats['after_head']}; future: {stats['future']}; "
          f"largest days {stats['largest_days']}")
    for issue in issues:
        print("FAIL " + issue)
    if not issues:
        print("PASS sitemap dates: coverage, spread, build-day share, none after HEAD or future")
    return int(bool(issues))


if __name__ == "__main__":
    sys.exit(main())
