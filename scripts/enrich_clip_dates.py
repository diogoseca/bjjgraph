#!/usr/bin/env python3
"""Read each curated clip's true upload date from its public watch page, and store it.

Why: Google requires `name`, `thumbnailUrl` and `uploadDate` on a video item. The film-study
markup carries the first two from the clip itself; the third is the clip's `upload_date`, which
only the host knows. The templates emit an item only for a dated clip, and
`scripts/check_video_items.py` gates both halves.

What it reads, and nothing else: `<meta itemprop="datePublished" content="...">` on
`https://www.youtube.com/watch?v=<id>`, checked against `itemprop="uploadDate"` when the page
carries it. No key, no API, no cookie, no account, no mirror, no proxy. The value is kept exactly
as the host publishes it (`2019-11-27T15:03:06-08:00`); nothing else of the page is kept.

Manners: one request at a time, a start at most every `--gap` seconds plus jitter, a plain
client name. The run STOPS (cleanly, resumable, exit 0) at the first 429, the first page that asks
to confirm it is not a robot or to accept a consent wall, or after 5 failures in a row. A stop is
not a failure: rerun the same command later and it resumes from the ledger. Never force it.

The ledger (`--ledger`, a TSV of `id  status  date`, outside content/) is appended and fsynced
after every id, so a kill loses at most the id in flight. A torn last line is dropped on resume.
Status: `dated` (date set) or one of the refusals `no-date`, `disagree`, `bad-form`, `future`,
`too-early` (the page answered and gave no usable date: final, never guessed), or `error`
(network; retried on the next run).

Content is written only with `--apply`, from the ledger: one key, `upload_date`, inserted
directly after the entry's `id`, through the same writer and formatting as every clip script
(`_atomic_io.atomic_write_json`). A file whose text is not already in that formatting is refused,
and every written file is checked to differ from its old text by added `upload_date` lines only.

Usage:
  python3 scripts/enrich_clip_dates.py --ledger PATH            # fetch what is left; dry run
  python3 scripts/enrich_clip_dates.py --ledger PATH --no-fetch --apply   # write dates
Exit: 0 when the run ended or stopped cleanly with at least one id dated; 1 when none is dated;
2 on a usage error or a refused write.
"""
from __future__ import annotations

import argparse
import difflib
import gzip
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.request
import zlib
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _atomic_io import atomic_write_json  # noqa: E402
from _clips import CONTENT, ROOT, iter_clips_arrays  # noqa: E402

# The stored form: what the host publishes, date, time and offset. The seven clip schemas carry
# the same pattern, and check_video_items.py imports these three names rather than copying them.
UPLOAD_DATE_PATTERN = r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$"
EARLIEST_DAY = "2005-04-23"          # the host's first public upload; an earlier day is a misread
REFUSALS = ("no-date", "disagree", "bad-form", "future", "too-early")
STOPS = ("429", "robot", "consent", "failures")
FAILURES_IN_A_ROW = 5
WATCH_URL = "https://www.youtube.com/watch?v={}"
CLIENT = "clip-dates/1.0"          # plain and honest: no browser costume, nothing about us
MAX_BYTES = 6 * 1024 * 1024

_DATE_RX = re.compile(UPLOAD_DATE_PATTERN)
_META_RX = re.compile(r"<meta\b[^>]*>", re.I)
_ATTR_RX = re.compile(r'([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*"([^"]*)"')
_ROBOT_RX = re.compile(r"confirm\s+you(?:'|’|&#39;|&#x27;|\\u0027|\\u2019)re\s+not\s+a\s+bot"
                       r"|unusual traffic from your computer network", re.I)
_LINE_RX = re.compile(r'^\s*"upload_date": "[^"]*",$')


# --------------------------------------------------------------------------- #
# Reading one page
# --------------------------------------------------------------------------- #
def check_value(value, now=None):
    """'' when `value` is a storable upload date, else the refusal's status."""
    if not isinstance(value, str) or not _DATE_RX.match(value):
        return "bad-form"
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        return "bad-form"
    if moment > (now or datetime.now(timezone.utc)):
        return "future"
    if value[:10] < EARLIEST_DAY:
        return "too-early"
    return ""


def _itemprops(html, name):
    out = []
    for tag in _META_RX.findall(html):
        attrs = {k.lower(): v for k, v in _ATTR_RX.findall(tag)}
        if attrs.get("itemprop") == name and "content" in attrs:
            out.append(attrs["content"])
    return out


def parse_watch_page(html, now=None):
    """(status, date) for one fetched page. status is 'dated', a refusal, or 'robot'."""
    if _ROBOT_RX.search(html):
        return "robot", None
    published = _itemprops(html, "datePublished")
    uploaded = _itemprops(html, "uploadDate")
    if not published:
        return "no-date", None
    if len(set(published)) != 1 or any(u != published[0] for u in uploaded):
        return "disagree", None
    refusal = check_value(published[0], now)
    return (refusal, None) if refusal else ("dated", published[0])


def _found_both(text):
    return 'itemprop="datePublished"' in text and 'itemprop="uploadDate"' in text


def fetch(video_id, timeout):
    """(kind, payload): ('page', html) · ('429', None) · ('consent', None) · ('error', reason)."""
    req = urllib.request.Request(WATCH_URL.format(video_id), headers={
        "User-Agent": CLIENT, "Accept-Language": "en", "Accept-Encoding": "gzip"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            host = urllib.request.urlparse(resp.geturl()).hostname or ""
            if host.startswith("consent.") or "/sorry/" in resp.geturl():
                return "consent", None
            gz = (resp.headers.get("Content-Encoding") or "").lower() == "gzip"
            inflate = zlib.decompressobj(16 + zlib.MAX_WBITS) if gz else None
            parts, seen = [], 0
            while seen < MAX_BYTES:
                chunk = resp.read(65536)
                if not chunk:
                    break
                seen += len(chunk)
                parts.append(inflate.decompress(chunk) if inflate else chunk)
                # Stop reading once both values have arrived: the rest of the page is not ours to take.
                if _found_both(b"".join(parts).decode("utf-8", "replace")):
                    break
            html = b"".join(parts).decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return ("429", None) if exc.code == 429 else ("error", f"HTTP {exc.code}")
    except (urllib.error.URLError, OSError, zlib.error, gzip.BadGzipFile) as exc:
        return "error", type(exc).__name__
    return "page", html


def read_upload_date(video_id, timeout=25.0, fetcher=None, now=None):
    """(status, date) for one id: THE function both this pass and source_clips.py accept a date by.

    status: 'dated' (date set) · a refusal (REFUSALS) · 'error' (network; worth a retry) ·
    a stop ('429', 'robot', 'consent'): the caller must stop fetching altogether."""
    kind, payload = (fetcher or fetch)(video_id, timeout)
    if kind != "page":
        return kind, None
    return parse_watch_page(payload, now)


# --------------------------------------------------------------------------- #
# The ledger
# --------------------------------------------------------------------------- #
HEADER = "id\tstatus\tdate\n"


def read_ledger(path):
    """{id: (status, date)}; the last row of an id wins. Repairs a torn last line in place."""
    path = Path(path)
    if not path.exists():
        return {}
    raw = path.read_bytes()
    if raw and not raw.endswith(b"\n"):
        keep = raw[: raw.rfind(b"\n") + 1]
        with open(path, "r+b") as fh:
            fh.truncate(len(keep))
        raw = keep
    rows = {}
    for line in raw.decode("utf-8").splitlines():
        cols = line.split("\t")
        if len(cols) != 3 or cols[0] == "id":
            continue
        vid, status, value = cols
        if status == "dated" and check_value(value):
            continue                      # a row that would not pass now is not trusted
        if status in ("dated", "error") or status in REFUSALS:
            rows[vid] = (status, value or None)
    return rows


def append_ledger(path, vid, status, value):
    path = Path(path)
    fresh = not path.exists() or path.stat().st_size == 0
    with open(path, "a", encoding="utf-8") as fh:
        if fresh:
            fh.write(HEADER)
        fh.write(f"{vid}\t{status}\t{value or ''}\n")
        fh.flush()
        os.fsync(fh.fileno())


# --------------------------------------------------------------------------- #
# The corpus
# --------------------------------------------------------------------------- #
def corpus(category=None, file_filter=None):
    """{id: [dates already stored on its entries]} over every clip array, escape rows included."""
    seen = {}
    for _f, _d, _role, holder in iter_clips_arrays(category, file_filter):
        for clip in holder["clips"]:
            if isinstance(clip, dict) and isinstance(clip.get("id"), str):
                seen.setdefault(clip["id"], []).append(clip.get("upload_date"))
    return seen


def run_fetch(ids, ledger, *, gap, jitter, timeout, limit=None, fetcher=None, sleep=time.sleep,
              clock=time.monotonic, rng=random.random, log=print, now=None):
    """Fetch `ids` in order, one at a time. Returns (stop_reason or None, fetched)."""
    fails = fetched = 0
    next_start = 0.0
    for vid in ids:
        if limit is not None and fetched >= limit:
            break
        wait = next_start - clock()
        if wait > 0:
            sleep(wait)
        next_start = clock() + gap + jitter * rng()
        status, value = read_upload_date(vid, timeout, fetcher, now)
        if status == "error":                       # one retry, on the same pace
            wait = next_start - clock()
            if wait > 0:
                sleep(wait)
            next_start = clock() + gap + jitter * rng()
            status, value = read_upload_date(vid, timeout, fetcher, now)
        fetched += 1
        if status in STOPS:
            log(f"  {vid}: {status}: the host refuses this client for now: stopping")
            return status, fetched - 1
        append_ledger(ledger, vid, status, value)
        if status == "dated":
            fails = 0
        else:
            fails += 1
            log(f"  {vid}: {'error' if status == 'error' else 'refused'} ({status})")
        if fetched % 50 == 0:
            log(f"  {fetched} fetched")
        if fails >= FAILURES_IN_A_ROW:
            log(f"  {FAILURES_IN_A_ROW} failures in a row: stopping")
            return "failures", fetched
    return None, fetched


# --------------------------------------------------------------------------- #
# Writing content
# --------------------------------------------------------------------------- #
def with_date(clip, value):
    """The entry with `upload_date` directly after `id`: a pure added line in the file's diff."""
    out = {}
    for key, val in clip.items():
        if key == "upload_date":
            continue
        out[key] = val
        if key == "id":
            out["upload_date"] = value
    return out


def added_lines_only(old_text, new_text):
    """True when new_text is old_text plus `"upload_date": "...",` lines and nothing else."""
    old, new = old_text.splitlines(), new_text.splitlines()
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=old, b=new, autojunk=False).get_opcodes():
        if tag == "equal":
            continue
        if tag != "insert" or not all(_LINE_RX.match(line) for line in new[j1:j2]):
            return False
    return True


def serialize(data):
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def apply_dates(dates, *, refresh=False, category=None, file_filter=None, write=True, log=print):
    """Write `dates` ({id: value}) into every entry of each id. Returns a counts dict."""
    counts = {"files": 0, "entries": 0, "refused_files": 0, "conflicts": 0}
    files = {}
    for f, data, _role, holder in iter_clips_arrays(category, file_filter):
        for i, clip in enumerate(holder["clips"]):
            if not isinstance(clip, dict):
                continue
            value = dates.get(clip.get("id"))
            if not value:
                continue
            have = clip.get("upload_date")
            if have == value:
                continue
            if have and not refresh:
                counts["conflicts"] += 1
                log(f"  {clip['id']}: stored {have!r} differs from {value!r}; left (use --refresh)")
                continue
            holder["clips"][i] = with_date(clip, value)
            counts["entries"] += 1
            files[f] = data
    for f, data in sorted(files.items()):
        old = Path(f).read_text(encoding="utf-8")
        if serialize(json.loads(old)) != old:
            counts["refused_files"] += 1
            log(f"  refused {os.path.relpath(f, ROOT)}: its text is not in the shared JSON formatting")
            continue
        new = serialize(data)
        if not refresh and not added_lines_only(old, new):
            counts["refused_files"] += 1
            log(f"  refused {os.path.relpath(f, ROOT)}: the change is not added upload_date lines only")
            continue
        if write:
            atomic_write_json(f, data)
        counts["files"] += 1
    return counts


# --------------------------------------------------------------------------- #
def arguments(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--ledger", type=Path, required=True, help="resumable TSV, outside content/")
    ap.add_argument("--apply", action="store_true", help="write dated ids into content (default: dry run)")
    ap.add_argument("--no-fetch", action="store_true", help="no network: report or apply from the ledger")
    ap.add_argument("--refresh", action="store_true", help="fetch and rewrite ids that already carry a date")
    ap.add_argument("--retry-refused", action="store_true", help="fetch again ids the ledger records as refused")
    ap.add_argument("--category", choices=["Positions", "Transitions", "Submissions", "Principles"])
    ap.add_argument("--file", help="substring filter on content file path")
    ap.add_argument("--limit", type=int, help="fetch at most this many ids this run")
    ap.add_argument("--gap", type=float, default=3.0, help="minimum seconds between request starts (>= 3)")
    ap.add_argument("--jitter", type=float, default=1.5, help="extra random seconds added to each gap")
    ap.add_argument("--timeout", type=float, default=25.0)
    args = ap.parse_args(argv)
    if args.gap < 3.0:
        ap.error("--gap below 3 seconds is not polite")
    ledger = args.ledger.resolve()
    if ledger == CONTENT.resolve() or CONTENT.resolve() in ledger.parents:
        ap.error("--ledger must be outside content/")
    return args


def main(argv=None):
    args = arguments(argv)
    stored = corpus(args.category, args.file)
    ledger = read_ledger(args.ledger)
    ids = sorted(stored)
    already = {vid for vid, vals in stored.items() if all(vals) and len(set(vals)) == 1}

    def todo():
        for vid in ids:
            if vid in already and not args.refresh:
                continue
            status = ledger.get(vid, (None,))[0]
            if status == "dated" and not args.refresh:
                continue
            if status in REFUSALS and not (args.retry_refused or args.refresh):
                continue
            yield vid

    pending = list(todo())
    print(f"enrich_clip_dates: {len(ids)} ids in the corpus, {len(already)} already dated in content, "
          f"{len(pending)} to fetch{' (no-fetch)' if args.no_fetch else ''}", flush=True)
    stop, fetched = None, 0
    if not args.no_fetch and pending:
        stop, fetched = run_fetch(pending, args.ledger, gap=args.gap, jitter=args.jitter,
                                  timeout=args.timeout, limit=args.limit,
                                  log=lambda m: print(m, flush=True))
        ledger = read_ledger(args.ledger)

    dates = {vid: row[1] for vid, row in ledger.items() if row[0] == "dated"}
    dated = {vid for vid in ids if vid in dates or vid in already}
    refused = sorted(vid for vid in ids if vid not in dated and ledger.get(vid, (None,))[0] in REFUSALS)
    left = sorted(vid for vid in ids if vid not in dated and vid not in refused)
    counts = apply_dates({v: dates[v] for v in ids if v in dates}, refresh=args.refresh,
                         category=args.category, file_filter=args.file, write=args.apply)
    verb = "wrote" if args.apply else "would write"
    print(f"enrich_clip_dates: {verb} {counts['entries']} entries in {counts['files']} files; "
          f"{counts['refused_files']} files refused, {counts['conflicts']} conflicting dates left", flush=True)
    for vid in refused:
        print(f"  refused {vid}: {ledger[vid][0]}")
    state = f"stopped ({stop})" if stop else ("complete" if not left else "partial")
    print(f"enrich_clip_dates: state={state} ids={len(ids)} dated={len(dated)} refused={len(refused)} "
          f"left={len(left)} fetched_this_run={fetched}", flush=True)
    if stop:
        print(f"enrich_clip_dates: a stop is not an error. Resume later with the same command; "
              f"{len(left)} ids remain.", flush=True)
    if counts["refused_files"]:
        return 2
    return 0 if dated else 1


if __name__ == "__main__":
    sys.exit(main())
