#!/usr/bin/env python3
"""Guard publication AND modification provenance on the complete emitted corpus.

Timestamp cardinality cannot detect checkout clocks: the real broken build had 901
distinct publication values, all within 0.904 seconds. The two dates are held by two rules.

PUBLISHED: measured UTC calendar days, span and largest day share, against the fixed
figures of tests/artifacts/publication_date_policy.json.

MODIFIED (v1.425.0): every page against its own source, all pages, no sample. The date a
page prints must be the date Git gives for its Markdown file at the built commit, to the
second: the committer time of the file's last commit, or the date its frontmatter carries
(lastmod, updated, last-modified, in that order, as lastmod.ts reads them).

WHY NOT FLOORS ANY MORE. Until v1.425.0 modified had fixed floors too (16 days, 85 days of
span, at most 95 % on one day). They stood for "the emitter fell back to a build or checkout
clock", and that fault has another sign that needs no threshold: a clock is not the file's
commit. The floors were red for honest releases instead. One commit that touches every page
gives every page one day, and v1.425.0 gave 98.5 % of them a new description on one day. Each
lowering (D-308, v1.411.0) left less room between such a release and a clock, and no floor
ever saw ONE page with a wrong date. The three figures are still compared, now with what
Git gives for the same pages, so a collapse is still named as one.

WHAT IS RED, each under its own name:
  HISTORY        Git cannot answer: a shallow checkout, a walk that failed or was cut short
                 (a source with no commit in it). Never skipped: a depth-limited checkout
                 gives every file its boundary commit's date, which is no answer.
  COMPARED       fewer pages compared than modified.min_pages. Nothing compared is red.
  NOT_ITS_SOURCE a page whose date is not its source's.
  UNDATED        a page that has a source and prints no article:modified_time.
  NO_SOURCE      a page that prints a date and has no source it could be from.
  AMBIGUOUS      two Markdown files build to one address.
  DISTINCT_DAYS / SPAN_DAYS / MAX_DAY_SHARE  the pages spread less than Git's own dates do.
Pages without a source and without a date (tag listings, folder listings nobody wrote,
pages under dev/, redirects) are counted by kind and named, never passed over.

THE WALK IS THE EMITTER'S OWN READING OF HISTORY (source/quartz/util/publication.ts), asked
once for the whole corpus: committer date, no rename following (a rename is a change), the
first record in reverse topological order, and a merge counts only where its result differs
from every parent. Its pathspec is the emitter's too ('*.md', the whole repository): Git
drops side branches by comparing what the pathspec selects, so a narrower one can prefer
another commit. This file does not know whether that reading is the best one; it knows that
every page follows it.

NOT COVERED: the wording of the date on the page ("Last updated"), and a history rewritten
without a shallow marker. The sitemap's <lastmod> is held to the same source_dates() by
scripts/check_sitemap_dates.py, which imports from this file; nothing here imports from there.

Use the existing emit parser, never a second HTML interpretation. --captured-dates
accepts its saved per-page date maps for reproducible controls against an actual prior
build; --commit names the commit that build was made from. The @curated deployment caller
always scans the real built tree against HEAD, the commit its job built.
"""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import time

from _slug import quartz_page_path
from emit_fingerprint import classify, fingerprint_html, walk as walk_tree

ROOT = Path(__file__).resolve().parent.parent
POLICY = ROOT / "tests/artifacts/publication_date_policy.json"
FIELDS = {
    "article:published_time": ("published", "property=article:published_time"),
    "datePublished": ("published", ".datePublished"),
    "article:modified_time": ("modified", "property=article:modified_time"),
    "dateModified": ("modified", ".dateModified"),
}
OG_MODIFIED = "property=article:modified_time"
# lastmod.ts's frontmatter tier for `modified`, in its order.
AUTHORED = ("lastmod", "updated", "last-modified")
AUTHORED_DATE = re.compile(r"\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d{3})?(Z|[+-]\d{2}:\d{2}))?")

SPREAD_OK, OWN_OK = "published coverage and spread", "every modified date its source's own"
PASS = {None: f"PASS {SPREAD_OK}, {OWN_OK}, OG/JSON-LD agreement",
        "published": f"PASS {SPREAD_OK}, OG/JSON-LD agreement; modified NOT assessed",
        "modified": f"PASS {OWN_OK}, OG/JSON-LD agreement; published NOT assessed"}


class HistoryError(Exception):
    """Git cannot say when the sources changed. Always a failure, never a skip."""


def page_dates(args: tuple) -> tuple[str, dict]:
    """One page's dates, by the emit parser. fingerprint_html takes the meta tags and the JSON-LD
    from <head> alone, so it is given the page up to the end of its head: the same rows as from
    whole pages on two captures of 6132, in a fifth of the time. A page that does not say
    "</head>" exactly once is parsed whole."""
    root, name = args
    raw = Path(root, name).read_bytes()
    head, end, rest = raw.partition(b"</head>")
    fp = fingerprint_html(head + end if end and b"</head>" not in rest else raw, name)
    row = {k: v for k, v in (fp.get("meta_map") or {}).items()
           if k in ("property=article:published_time", OG_MODIFIED)}
    # meta_map keeps the last of two tags. A second modification tag is a fault whatever it
    # says, so both values stay in the row, where they cannot equal one date.
    tags = [v for k, v in fp.get("meta") or [] if k == OG_MODIFIED]
    if len(tags) > 1:
        row[OG_MODIFIED] = " and ".join(tags)

    def walk(obj, location):
        if isinstance(obj, dict):
            for key, value in obj.items():
                if key in ("datePublished", "dateModified"):
                    row[location + "." + key] = value
                else:
                    walk(value, location + "." + key)
        elif isinstance(obj, list):
            for i, value in enumerate(obj):
                walk(value, f"{location}[{i}]")

    for i, schema in enumerate(fp.get("jsonld") or []):
        walk(json.loads(schema), f"jsonld[{i}]")  # an unparseable block is no string: it raises here
    return name, row


def capture_dates(tree: Path, jobs: int = 2) -> dict:
    pages = [name for name in walk_tree(str(tree)) if classify(name) == "html"]
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        return dict(pool.map(page_dates, ((str(tree), name) for name in pages), chunksize=64))


def git(repo: Path, *args: str, ok: tuple = (0,)) -> str:
    try:
        run = subprocess.run(["git", "-c", "log.showSignature=false", *args], cwd=repo, capture_output=True)
    except OSError as exc:
        raise HistoryError(f"git does not run: {exc}") from exc
    if run.returncode not in ok:
        detail = " ".join(run.stderr.decode(errors="replace").split())[:200]
        raise HistoryError(f"git {args[0]} failed ({run.returncode}): {detail}")
    return run.stdout.decode("utf-8", errors="surrogateescape")


def printed(value: str) -> str:
    """A time as the emitter prints it (Date.toISOString): UTC, three decimals, Z."""
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    dt = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return dt.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def authored_date(text: str, path: str) -> tuple[str, str] | None:
    """(key, date) from the frontmatter, or None where it carries none. A value this cannot read
    raises: the emitter would give such a page the build clock (`coerceDate(...) ?? new Date()`)."""
    lines = text.split("\n")
    if lines[0].rstrip() != "---":
        return None
    front = []
    for line in lines[1:]:
        if line.rstrip() == "---":
            break
        front.append(line)
    for key in AUTHORED:
        for line in front:
            m = re.match(rf"""(["']?){re.escape(key)}\1\s*:(.*)$""", line)
            if not m:
                continue
            value = re.sub(r"\s+#.*$", "", m.group(2)).strip().strip("\"'")
            if value in ("", "null", "~"):
                continue
            if not AUTHORED_DATE.fullmatch(value):
                raise HistoryError(f"{path} carries {key}: {value!r}; write YYYY-MM-DD or a full time with its zone")
            return key, printed(value)
    return None


def quartz_slug(rel: str) -> str:
    """slugifyFilePath for a Markdown path relative to the content root ("Learning/A b.md" ->
    "Learning/A-b"): the shared page-path rule, and a final "_index" segment read as "index"."""
    slug = quartz_page_path(rel.removesuffix(".md"))
    return slug[: -len("_index")] + "index" if slug == "_index" or slug.endswith("/_index") else slug


def source_dates(repo: Path, commit: str) -> dict:
    """What Git says about every Markdown file under content/ at `commit`, from ONE walk."""
    started = time.monotonic()
    if git(repo, "rev-parse", "--is-shallow-repository").strip() != "false":
        raise HistoryError("this checkout is shallow: every file would carry its boundary commit's date "
                           "(fetch-depth: 0 in the job, or git fetch --unshallow)")
    repo = Path(git(repo, "rev-parse", "--show-toplevel").strip())
    head = git(repo, "rev-parse", "--verify", f"{commit}^{{commit}}").strip()
    paths = [p for p in git(repo, "ls-tree", "-rz", "--name-only", head, "--", "content/").split("\0")
             if p.endswith(".md")]
    tokens = git(repo, "log", "--topo-order", "--format=%x00COMMIT %H %cI", "--no-renames",
                 "--diff-merges=combined", "--name-status", "-z", head, "--", "*.md").split("\0")
    last: dict[str, tuple[str, str]] = {}
    commits, sha, when, i = 0, "", "", 0
    while i < len(tokens):
        token = tokens[i].lstrip("\n")
        i += 1
        if not token:
            continue
        if token.startswith("COMMIT "):
            _, sha, when = token.split(" ")
            commits += 1
        elif re.fullmatch(r"[AMDT]+", token) and i < len(tokens):
            last.setdefault(tokens[i], (sha, when))
            i += 1
        else:
            raise HistoryError(f"the walk ends or breaks at {token[:80]!r} after {commits} commits")
    lost = [p for p in paths if p not in last]
    if lost or not paths:
        raise HistoryError(f"{len(lost)} of {len(paths)} sources have no commit in a walk of {commits}; "
                           f"it was cut short: {', '.join(lost[:3])}")
    # Only files with one of the three keys at a line's start are opened: none at v1.425.0.
    keys = "|".join(AUTHORED)
    hits = git(repo, "grep", "-z", "-l", "-E", f"^[\"']?({keys})[\"']?[[:space:]]*:", head, "--",
               "content/*.md", ok=(0, 1)).split("\0")
    authored = {}
    for hit in filter(None, hits):
        found = authored_date(git(repo, "show", hit), hit.split(":", 1)[1])
        if found:
            authored[hit.split(":", 1)[1]] = found
    slugs: dict[str, list[dict]] = {}
    for path in paths:
        sha, when = last[path]
        row = {"source": path, "date": printed(when), "by": f"commit {sha[:9]}"}
        if path in authored:
            row.update(date=authored[path][1], by=f"its own {authored[path][0]}")
        slugs.setdefault(quartz_slug(path[len("content/"):]), []).append(row)
    return {"commit": head, "commit_time": printed(git(repo, "log", "-1", "--format=%cI", head).strip()),
            "commits_walked": commits, "sources": len(paths), "authored": len(authored),
            "seconds": round(time.monotonic() - started, 2), "slugs": slugs}


def kind_without_source(page: str) -> str:
    if page.startswith("tags/"):
        return "tag listing"
    if page.startswith("dev/"):
        return "page under dev/"
    return "folder listing nobody wrote" if page.endswith("/index.html") else "redirect or shell page"


def assess_modified(rows: dict, stats: dict, history: dict) -> tuple[dict, list[str]]:
    """Every page's modification date against its own source's. Exact, on all pages."""
    issues = []
    slugs = history["slugs"]
    for slug, found in sorted(slugs.items()):
        if len(found) > 1:
            issues.append(f"AMBIGUOUS {slug} is built from {' and '.join(r['source'] for r in found)}")
    expected, folders, no_source = {}, 0, {}
    for page in sorted(rows):
        slug = page.removesuffix(".html")
        if slug not in slugs and slug.endswith("/index"):
            slug = slug.removesuffix("/index")  # FolderPage prints X.md again at X/index.html
            folders += slug in slugs
        if slug in slugs:
            expected[page] = slugs[slug][0]
        else:
            no_source.setdefault(kind_without_source(page), []).append(page)
    undated = [p for p in expected if OG_MODIFIED not in rows[p]]
    if undated:
        issues.append(f"UNDATED {len(undated)} pages have a source and no article:modified_time: "
                      f"{', '.join(undated[:3])}")
    compared = {}
    for field, (kind, selector) in FIELDS.items():
        if kind != "modified":
            continue
        have, wrong, clock, unsourced = {}, [], 0, []
        for page, row in rows.items():
            values = [v for k, v in row.items() if k == selector or (selector[0] == "." and k.endswith(selector))]
            if not values:
                continue
            if page not in expected:
                unsourced.append(page)
                continue
            have[page] = expected[page]["date"]
            off = [v for v in values if v != have[page]]
            if off:
                wrong.append((page, off[0]))
                clock += str(off[0]) > history["commit_time"]
        for page, value in sorted(wrong)[:3]:
            want = expected[page]
            issues.append(f"{field} NOT_ITS_SOURCE {page} prints {value}, but {want['source']} is of "
                          f"{want['date']} ({want['by']})")
        if wrong:
            hint = (f"{clock} of them later than the commit itself ({history['commit_time']}), which only a clock can be"
                    if clock else "none later than the commit itself, so no build clock")
            issues.append(f"{field} NOT_ITS_SOURCE {len(wrong)} of {len(have)} pages at {history['commit'][:9]}; {hint}. "
                          f"If the site was built from another commit, name it with --commit")
        if unsourced:
            issues.append(f"{field} NO_SOURCE {len(unsourced)} pages print a date and have no source in content/ at "
                          f"{history['commit'][:9]}: {', '.join(sorted(unsourced)[:3])}")
        compared[field] = {"compared": len(have), "mismatches": len(wrong), **spread(have.values())}
        # The day and share limits are Git's own figures for the same pages, never a number kept here.
        seen, own = stats[field], compared[field]
        for name, bad in (("distinct_days", seen["distinct_days"] < own["distinct_days"]),
                          ("span_days", seen["span_days"] < own["span_days"]),
                          ("max_day_share", seen["max_day_share"] > own["max_day_share"])):
            if bad:
                issues.append(f"{field} {name.upper()} {seen[name]:.9g}, where Git's own dates for these pages give "
                              f"{own[name]:.9g}")
    summary = {k: history[k] for k in ("commit", "commit_time", "commits_walked", "sources", "authored", "seconds")}
    built = {row["source"] for row in expected.values()}
    return {**summary, "folder_addresses": folders, "fields": compared,
            "sources_without_page": sorted(r["source"] for found in slugs.values() for r in found
                                           if r["source"] not in built),
            "without_jsonld_date": sorted(p for p in expected if not any(k.endswith(".dateModified") for k in rows[p])),
            "without_source": {k: v for k, v in sorted(no_source.items())}}, issues


def spread(values) -> dict:
    dates = [datetime.fromisoformat(v.replace("Z", "+00:00")).astimezone(timezone.utc) for v in values]
    days = Counter(dt.date().isoformat() for dt in dates)
    return {"distinct_days": len(days),
            "span_days": (max(dates) - min(dates)).total_seconds() / 86400 if dates else 0,
            "max_day_share": max(days.values(), default=0) / len(dates) if dates else 1}


def assess(rows: dict, policy: dict, history: dict | None = None, only: str | None = None) -> tuple[dict, list[str]]:
    """The spread of each field, then `modified` page by page. `history` is source_dates()'s answer."""
    stats = {}
    issues = []
    if len(rows) < 6000:
        issues.append(f"HTML_COVERAGE {len(rows)} < 6000")
    for field, (kind, selector) in FIELDS.items():
        if only and kind != only:
            continue
        dates = []
        for name, row in rows.items():
            values = [v for k, v in row.items()
                      if k == selector or (selector.startswith(".") and k.endswith(selector))]
            if not values:
                continue
            if any(value != values[0] for value in values):
                issues.append(f"{field} disagrees between entities in {name}")
                continue
            try:
                dt = datetime.fromisoformat(values[0].replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    raise ValueError("timezone missing")
                dates.append(dt.astimezone(timezone.utc))
            except (AttributeError, TypeError, ValueError):
                issues.append(f"{field} invalid date in {name}: {values[0]!r}")
        days = Counter(dt.date().isoformat() for dt in dates)
        span = (max(dates) - min(dates)).total_seconds() / 86400 if dates else 0
        peak = max(days.values(), default=0) / len(dates) if dates else 1
        stats[field] = {
            "pages": len(dates), "distinct_values": len(set(dates)),
            "distinct_days": len(days), "span_days": span, "max_day_share": peak,
            "first": min(dates).isoformat() if dates else None,
            "last": max(dates).isoformat() if dates else None,
            "day_counts": dict(sorted(days.items())),
        }
        # Page-level OG covers a few pages with no enriched JSON-LD entity. The oldest
        # homepage date and one guide day exist only in OG: calibrate that coverage too.
        limits = {**policy[kind], **policy[kind].get("surfaces", {}).get(field, {})}
        if len(dates) < limits["min_pages"]:
            issues.append(f"{field} PAGE_COVERAGE {len(dates)} < {limits['min_pages']}")
        if kind == "modified":
            continue  # its day, span and share limits are Git's own: assess_modified
        if len(days) < limits["min_distinct_days"]:
            issues.append(f"{field} DISTINCT_DAYS {len(days)} < {limits['min_distinct_days']}")
        if span < limits["min_span_days"]:
            issues.append(f"{field} SPAN_DAYS {span:.9f} < {limits['min_span_days']}")
        if peak > limits["max_day_share"]:
            issues.append(f"{field} MAX_DAY_SHARE {peak:.6%} > {limits['max_day_share']:.0%}")
    for name, row in rows.items():
        for kind, (group, selector) in FIELDS.items():
            if not kind.startswith("date") or (only and group != only):
                continue
            og = row.get("property=article:published_time" if kind == "datePublished"
                         else "property=article:modified_time")
            values = [v for k, v in row.items() if k.endswith(selector)]
            if values and any(value != og for value in values):
                issues.append(f"{name}: OG and JSON-LD {kind} disagree")
    if only != "published":
        against, found = assess_modified(rows, stats, history)
        for field, row in against["fields"].items():
            if row["compared"] < policy["modified"]["min_pages"]:
                found.append(f"{field} COMPARED {row['compared']} pages with Git < {policy['modified']['min_pages']}")
        stats["modified_against_git"] = against
        issues += found
    return stats, issues


def report_modified(against: dict) -> None:
    own = against["fields"]["article:modified_time"]
    print(f"  modified against Git at {against['commit'][:9]}, {against['commits_walked']} commits walked in "
          f"{against['seconds']} s: "
          + "; ".join(f"{f} {r['compared']} pages compared, {r['mismatches']} mismatches"
                      for f, r in against["fields"].items()))
    unbuilt = against["sources_without_page"]
    print(f"    {against['sources']} sources ({against['authored']} with a date of their own, {len(unbuilt)} with no page"
          f"{': ' + ', '.join(unbuilt[:5]) if unbuilt else ''}), "
          f"{against['folder_addresses']} of the pages are a source's second address X/index.html; "
          f"Git's own spread for the pages: {own['distinct_days']} days, span {own['span_days']:.9f} days, "
          f"largest day {own['max_day_share']:.6%}")
    bare = against["without_jsonld_date"]
    print(f"    {len(bare)} pages carry the date without a JSON-LD entity: {', '.join(bare[:5]) or 'none'}")
    for kind, pages in against["without_source"].items():
        print(f"    no source, not compared: {len(pages)} x {kind} ({', '.join(pages[:12])}"
              f"{', ...' if len(pages) > 12 else ''})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tree", type=Path, default=ROOT / "source/public")
    parser.add_argument("--captured-dates", type=Path)
    parser.add_argument("--policy", type=Path, default=POLICY)
    parser.add_argument("--write-dates", type=Path)
    parser.add_argument("--write-stats", type=Path)
    parser.add_argument("--jobs", type=int, default=2)
    parser.add_argument("--commit", default="HEAD", help="the commit the site was built from")
    parser.add_argument("--repo", type=Path, default=ROOT, help="the repository that holds it")
    parser.add_argument("--only", choices=("published", "modified"), help="assess one of the two dates")
    args = parser.parse_args()
    policy = json.loads(args.policy.read_text())
    try:  # first: a checkout that cannot answer is red before the tree is read
        history = None if args.only == "published" else source_dates(args.repo, args.commit)
    except HistoryError as exc:
        print(f"FAIL HISTORY {exc}")
        return 1
    rows = (json.loads(args.captured_dates.read_text()) if args.captured_dates
            else capture_dates(args.tree, args.jobs))
    stats, issues = assess(rows, policy, history, args.only)
    if args.write_dates:
        args.write_dates.write_text(json.dumps(rows, indent=2, sort_keys=True) + "\n")
    if args.write_stats:
        args.write_stats.write_text(json.dumps(stats, indent=2, sort_keys=True) + "\n")
    print(f"Publication/modified date health: {len(rows)} HTML pages")
    against = stats.pop("modified_against_git", None)
    for field, row in stats.items():
        print(f"  {field}: {row['pages']} pages, {row['distinct_values']} timestamps, "
              f"{row['distinct_days']} days, span {row['span_days']:.9f} days, "
              f"largest day {row['max_day_share']:.6%}")
    if against:
        report_modified(against)
    for issue in issues:
        print("FAIL " + issue)
    if not issues:
        print(PASS[args.only])
    return int(bool(issues))


if __name__ == "__main__":
    sys.exit(main())
