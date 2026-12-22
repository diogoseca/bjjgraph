#!/usr/bin/env python3
"""Every video item the site emits carries its true upload date, or is not emitted.

Google requires `name`, `thumbnailUrl` and `uploadDate` on a VideoObject; an item without one of
them is invalid. The film-study markup (the twelve templates under templates/ that emit an
`ItemList` of `VideoObject`) emits an item only for a clip whose `upload_date` is stored, and the
visible film-study section keeps every clip. This gate holds both halves.

SOURCE (default; ci-validate.yml and `npm run ci:validate`, no build):
  - every clip entry of content/ (root, role and escape-row arrays: _clips.iter_clips_arrays) is
    counted, and the count is positive;
  - every stored `upload_date` has the stored form, date, time and offset
    (enrich_clip_dates.UPLOAD_DATE_PATTERN), is not in the future and not before the host existed;
  - one id carries one date everywhere it appears;
  - the entries left WITHOUT a date equal the baseline exactly, by count and by id: a new dateless
    clip fails, and so does a fall (a date added, or a dateless clip pruned) until it is accepted;
  - the seven clip schemas carry exactly that pattern for `upload_date`, nothing looser.
BUILT (`--built`; e2e-full.yml on the PR's own build, and both deploys):
  - every VideoObject in every built page has a non-empty `name` and `thumbnailUrl` and an
    `uploadDate` of the stored form; a JSON-LD block that mentions VideoObject and does not parse is
    a finding, never skipped; a film-study ItemList with no item is a finding;
  - the items, counted once per page (a page served as `X.html` and `X/index.html` is one page: the
    key is its canonical address), are at least the floor and never zero.

THE BASELINE (tests/artifacts/video_items_baseline.json) moves only by hand, each half by its own
flag and a reason, never by an update:
  --accept --reason "..."          the source half: the dateless entries as they are now, by id
  --set-floor N --reason "..."     the built half: the floor of items
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import _clips  # noqa: E402
from enrich_clip_dates import UPLOAD_DATE_PATTERN, check_value  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / "tests/artifacts/video_items_baseline.json"
SCHEMA_COUNT = 7           # the clip schemas: Positions DUAL/FAMILY/SINGLE, Principles, the 3 technique DUAL/FAMILY
_DATE_RX = re.compile(UPLOAD_DATE_PATTERN)
_LD_RX = re.compile(r"<script\b[^>]*\btype\s*=\s*([\"'])application/ld\+json\1[^>]*>(.*?)</script\s*>", re.S | re.I)
_CANON_RX = re.compile(r"<link\b[^>]*\brel\s*=\s*([\"'])canonical\1[^>]*>", re.I)
_HREF_RX = re.compile(r"\bhref\s*=\s*(\"([^\"]*)\"|'([^']*)')", re.I)


# --------------------------------------------------------------------------- #
# The source half
# --------------------------------------------------------------------------- #
def _schema_patterns(templates):
    """{schema file: upload_date pattern} for every JSON schema under templates/ that defines one."""
    found = {}

    def walk(node, path):
        if isinstance(node, dict):
            prop = node.get("upload_date")
            if isinstance(prop, dict) and "pattern" in prop:
                found.setdefault(path, []).append(prop["pattern"])
            for value in node.values():
                walk(value, path)
        elif isinstance(node, list):
            for value in node:
                walk(value, path)

    for f in sorted(Path(templates).rglob("*.json")):
        try:
            walk(json.loads(f.read_text(encoding="utf-8")), str(f.relative_to(templates.parent)))
        except ValueError:
            continue
    return found


def measure_source(content, templates):
    """(counts, findings, undated) for content/ and the schemas."""
    _clips.CONTENT = Path(content)
    findings, undated, dates = [], {}, {}
    counts = {"files": 0, "entries": 0, "dated": 0}
    files = set()
    for f, _data, role, holder in _clips.iter_clips_arrays():
        where = f"{Path(f).relative_to(content)}#{role or 'root'}"
        for clip in holder["clips"]:
            if not isinstance(clip, dict):
                continue
            counts["entries"] += 1
            files.add(f)
            vid, value = clip.get("id"), clip.get("upload_date")
            if value is None:
                undated[vid] = undated.get(vid, 0) + 1
                continue
            refusal = check_value(value)
            if refusal:
                findings.append(f"{where}: {vid} upload_date {value!r} refused ({refusal}): the stored form is "
                                f"date, time and offset as the host publishes it, not in the future, not before 2005-04-23")
                continue
            counts["dated"] += 1
            dates.setdefault(vid, set()).add(value)
    counts["files"] = len(files)
    counts["ids"] = len({*dates, *undated})
    for vid, values in sorted(dates.items()):
        if len(values) > 1:
            findings.append(f"{vid}: one video carries {len(values)} different dates {sorted(values)}: one id, one date")
    if counts["entries"] == 0:
        findings.append("no clip entry was found under content/: a check that read nothing is not a pass")
    if counts["dated"] == 0:
        findings.append("no clip entry carries a date: the markup would emit no video item at all")
    patterns = _schema_patterns(Path(templates))
    counts["schemas"] = len(patterns)
    if len(patterns) != SCHEMA_COUNT:
        findings.append(f"{len(patterns)} schemas define upload_date, expected {SCHEMA_COUNT}: {sorted(patterns)}")
    for path, pats in sorted(patterns.items()):
        if any(p != UPLOAD_DATE_PATTERN for p in pats):
            findings.append(f"{path}: upload_date pattern {pats} is not exactly {UPLOAD_DATE_PATTERN!r}")
    return counts, findings, undated


def _named(ids, cap=20):
    return (", ".join(ids[:cap]) + (f" and {len(ids) - cap} more" if len(ids) > cap else "")) if ids else ""


def check_source(content, templates, baseline):
    counts, findings, undated = measure_source(content, templates)
    base = baseline["source"]
    have = sum(undated.values())
    want_ids = set(base["undated_ids"])
    if have != base["undated_entries"] or set(undated) != want_ids:
        new = _named(sorted(set(undated) - want_ids))
        cleared = _named(sorted(want_ids - set(undated)))
        findings.append(
            f"{have} clip entries carry no upload_date ({len(undated)} ids); the baseline holds "
            f"{base['undated_entries']} ({len(want_ids)} ids). New without a date: {new or 'none'}; "
            f"no longer dateless: {cleared or 'none'}. A dateless clip emits no video item: date it "
            f"(scripts/enrich_clip_dates.py) or, if the host gives none, accept it by name: "
            f"python3 scripts/check_video_items.py --accept --reason \"...\"")
    print(f"check_video_items (source): {counts['files']} content files, {counts['entries']} clip entries, "
          f"{counts['ids']} distinct videos; {counts['dated']} entries dated, {have} without a date "
          f"(baseline {base['undated_entries']}); {counts['schemas']} schemas hold the stored form")
    return findings


# --------------------------------------------------------------------------- #
# The built half
# --------------------------------------------------------------------------- #
def _is_video(node):
    t = node.get("@type")
    return t == "VideoObject" or (isinstance(t, list) and "VideoObject" in t)


def _walk(node, videos, lists):
    if isinstance(node, dict):
        if _is_video(node):
            videos.append(node)
        if node.get("@type") == "ItemList" and str(node.get("name", "")).endswith("Film Study"):
            lists.append(node)
        for value in node.values():
            _walk(value, videos, lists)
    elif isinstance(node, list):
        for value in node:
            _walk(value, videos, lists)


def _page_key(text, rel):
    tag = _CANON_RX.search(text)
    href = _HREF_RX.search(tag.group(0)) if tag else None
    if href:
        return href.group(2) if href.group(2) is not None else href.group(3), True
    key = rel[:-len(".html")] if rel.endswith(".html") else rel
    return (key[:-len("/index")] if key.endswith("/index") else key), False


def item_findings(item, rel):
    missing = [k for k in ("name", "thumbnailUrl") if not (isinstance(item.get(k), str) and item[k].strip())]
    value = item.get("uploadDate")
    if not (isinstance(value, str) and _DATE_RX.match(value)):
        missing.append("uploadDate" if value is None else f"uploadDate {value!r}")
    if not missing:
        return []
    return [f"{rel}: video item {item.get('position', '?')} ({item.get('url') or item.get('embedUrl') or '?'}) "
            f"lacks {', '.join(missing)}"]


def check_built(public, floor):
    public = Path(public)
    findings = []
    files = html = blocks = copies = 0
    pages, no_canonical = {}, 0
    for f in sorted(public.rglob("*.html")):
        html += 1
        text = f.read_text(encoding="utf-8", errors="replace")
        if "VideoObject" not in text and "Film Study" not in text:
            continue
        rel = f.relative_to(public).as_posix()
        videos, lists = [], []
        for match in _LD_RX.finditer(text):
            body = match.group(2)
            if "VideoObject" not in body and "Film Study" not in body:
                continue
            try:
                parsed = json.loads(body)
            except ValueError:
                if "VideoObject" in body:      # a block we cannot read is a block we did not check
                    findings.append(f"{rel}: a JSON-LD block that mentions VideoObject does not parse")
                continue
            before = len(videos)
            _walk(parsed, videos, lists)
            blocks += len(videos) > before
        for item_list in lists:
            elements = item_list.get("itemListElement")
            if not (isinstance(elements, list) and elements):
                findings.append(f"{rel}: the film-study ItemList {item_list.get('name')!r} holds no item")
        if not videos:
            continue
        files += 1
        copies += len(videos)
        for item in videos:
            findings.extend(item_findings(item, rel))
        key, canonical = _page_key(text, rel)
        no_canonical += not canonical
        pages[key] = max(pages.get(key, 0), len(videos))
    items = sum(pages.values())
    if html == 0:
        findings.append(f"{public}: no built page was read: a check that read nothing is not a pass")
    if items == 0 or items < floor:
        findings.append(f"{items} video items on {len(pages)} pages, under the floor of {floor}: items went missing "
                        f"(a page lost its film-study markup, or its clips lost their dates). The floor moves only "
                        f"by hand: --set-floor N --reason \"...\"")
    print(f"check_video_items (built): {html} html files read; {blocks} video blocks on {files} files "
          f"({copies} item copies); {items} items on {len(pages)} pages (floor {floor}); "
          f"{no_canonical} pages keyed by path for want of a canonical address")
    return findings


# --------------------------------------------------------------------------- #
def load_baseline(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    source, built = data["source"], data["built"]
    if not isinstance(source.get("undated_entries"), int) or not isinstance(source.get("undated_ids"), list):
        raise ValueError(f"{path}: source.undated_entries (int) and source.undated_ids (list) are required")
    if not isinstance(built.get("floor"), int) or built["floor"] <= 0:
        raise ValueError(f"{path}: built.floor must be a positive integer")
    return data


def write_baseline(path, data):
    Path(path).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--built", action="store_true", help="check the built tree instead of the source")
    ap.add_argument("--public", type=Path, default=ROOT / "source/public", help="the built tree (--built)")
    ap.add_argument("--content", type=Path, default=ROOT / "content")
    ap.add_argument("--templates", type=Path, default=ROOT / "templates")
    ap.add_argument("--baseline", type=Path, default=BASELINE)
    ap.add_argument("--accept", action="store_true", help="re-seed the source half from the tree as it is")
    ap.add_argument("--set-floor", type=int, help="move the built half's floor of items")
    ap.add_argument("--reason", help="required with --accept and --set-floor")
    args = ap.parse_args(argv)
    baseline = load_baseline(args.baseline)
    if args.accept or args.set_floor is not None:
        if not (args.reason and args.reason.strip()):
            ap.error("a baseline moves only with --reason")
        if args.accept and args.set_floor is not None:
            ap.error("move one half at a time")
        if args.accept:
            _counts, _findings, undated = measure_source(args.content, args.templates)
            baseline["source"] = {"undated_entries": sum(undated.values()), "undated_ids": sorted(undated),
                                  "accepted": date.today().isoformat(), "reason": args.reason.strip()}
        else:
            if args.set_floor <= 0:
                ap.error("the floor must be positive")
            baseline["built"] = {"floor": args.set_floor, "set": date.today().isoformat(),
                                 "reason": args.reason.strip()}
        write_baseline(args.baseline, baseline)
        print(f"check_video_items: {args.baseline.name} moved ({'source' if args.accept else 'built floor'})")
        return 0
    if args.built:
        findings = check_built(args.public, baseline["built"]["floor"])
    else:
        findings = check_source(args.content, args.templates, baseline)
    for finding in findings:
        print(f"FAIL: {finding}", file=sys.stderr)
    if findings:
        print(f"check_video_items: {len(findings)} finding(s)", file=sys.stderr)
        return 1
    print("check_video_items: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
