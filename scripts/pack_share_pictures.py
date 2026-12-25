#!/usr/bin/env python3
"""Draw the share pictures the store does not hold yet, and write the next archive of it. Run by .github/workflows/share-pictures.yml.

    python3 scripts/pack_share_pictures.py --out <dir>               what the map asks for and the newest archive has not
    python3 scripts/pack_share_pictures.py --out <dir> --all         every place again (the faint map behind is in no key)
    python3 scripts/pack_share_pictures.py --out <dir> <place> ...   a trial of these places, and an archive of them alone

It uploads nothing. Nothing missing: it says so and writes no archive. Otherwise every place of the map is laid out and measured
first (render_share_pictures.py --check), and one fault anywhere stops the run before a picture is drawn. In a workflow it leaves
`archive=<file name>` in the step's outputs only when there is one to upload. How the store works: scripts/_share_pictures.py.

Needs what render_share_pictures.py needs, and the emitted map.
"""
import argparse
import datetime
import json
import os
import sys
import tempfile
import time
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render_share_pictures as draw  # noqa: E402
from _share_pictures import PREFIX, Archive, fetch, keys, pack, record, version  # noqa: E402

AT_ONCE = 12                                                     # places one run of Node records: its start is 0.4 s, a place 0.14


def some(job):
    wire, places = job
    with tempfile.TemporaryDirectory() as tmp:
        return [(place, data) for place, _, data in draw.drawn(wire, Path(tmp), places)]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--wire", type=Path, default=draw.WIRE, help="the emitted map")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--jobs", type=int, default=os.cpu_count())
    parser.add_argument("places", nargs="*")
    args = parser.parse_args()
    now, started = datetime.datetime.now(datetime.timezone.utc), time.monotonic()
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "version").mkdir()
        drawn_by = version(folder / "version")
        record(args.wire, folder)
        wanted = keys(json.loads((folder / "scene.json").read_text(encoding="utf-8")), drawn_by)
        if not wanted:
            sys.exit("[share-pictures] FAIL: the map holds no place that lights anything, so nothing was looked at")
        if unknown := [p for p in args.places if p not in wanted]:
            parser.error(f"not a place that lights anything: {', '.join(unknown)}")
        path = None if args.places else fetch(folder)
        old = Archive(path) if path else None
        wanted = {p: wanted[p] for p in args.places} or wanted
        todo = [p for p, key in wanted.items() if args.all or not old or key not in old.pictures]
        print(f"[share-pictures] drawing {drawn_by}: {len(todo):,} of {len(wanted):,} places to draw, "
              + (f"the newest archive is {path.name} of drawing {old.version}" if old else "from an empty store"))
        if not todo:
            return
        if not args.places:
            (folder / "check").mkdir()
            problems, summary = draw.check(args.wire, folder / "check")
            print(f"[share-pictures] {summary}")
            if problems:
                sys.exit("[share-pictures] FAIL, nothing drawn: " + "; ".join(problems[:20]))
        chunks = [(args.wire, todo[k:k + AT_ONCE]) for k in range(0, len(todo), AT_ONCE)]
        with Pool(args.jobs, draw.begin, (folder / "scene.json",)) as pool:
            drawn = {wanted[place]: data for chunk in pool.imap_unordered(some, chunks) for place, data in chunk}
        if len(drawn) != len(todo):
            sys.exit(f"[share-pictures] FAIL: {len(drawn)} pictures of {len(todo)}")
        args.out.mkdir(parents=True, exist_ok=True)
        archive = args.out / f"{PREFIX}{now:%Y%m%dT%H%M%SZ}.tar"
        pictures = pack(archive, drawn_by, wanted, drawn, old, now.date())
    sizes = sorted(len(d) for d in drawn.values())
    spare = sum(1 for e in pictures.values() if e["unused"])
    print(f"[share-pictures] drew {len(drawn):,} in {time.monotonic() - started:.0f} s ({sizes[0] // 1024} to {sizes[-1] // 1024} KB, {sum(sizes) / len(sizes) / 1024:.0f} on average); "
          f"{archive.name}: {len(pictures):,} pictures, {spare:,} of them no longer asked for, {archive.stat().st_size / 2 ** 20:.0f} MB")
    if outputs := os.environ.get("GITHUB_OUTPUT"):
        with open(outputs, "a", encoding="utf-8") as f:
            f.write(f"archive={archive.name}\n")


if __name__ == "__main__":
    main()
