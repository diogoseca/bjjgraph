#!/usr/bin/env python3
"""Give every place of the built site its own share picture: a deploy step, run after the build and before the gates that read it.

    python3 scripts/place_share_pictures.py [--site source/public] [--archive <tar>]

It fetches the newest archive of the `share-pictures` release, works out the key each place asks for from the map this build ships,
and for every key the archive holds it writes the picture to /static/og/<number>.jpg and that address into the place's
pages (og:image, twitter:image and the structured data, which Head.tsx wrote with the category's picture). l-manifest.json gets
the same names, for the preview of a shared link (functions/l). How the store works: scripts/_share_pictures.py.

A PLACE WITHOUT A PICTURE KEEPS ITS CATEGORY'S, and that is a whole page. So NOTHING ABOUT THE PICTURES TURNS A DEPLOY RED
(v1.421.0): no archive, a broken or a slow one, a bad picture in it, a new layout of the map, a map the drawing refuses, each is
a warning. The drawing run (scripts/pack_share_pictures.py) is the one that goes red. That makes the count the only thing that
tells, so the deploy's summary starts with it in bold, "N of 1,564 places have their own share picture": read it before a release.
Exit 1 is left for a build that is broken itself: a site without its map or its l-manifest.json.
"""
import argparse
import json
import os
import re
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _pwa import picture_sizes  # noqa: E402
from _share_pictures import ROOT, Archive, addresses, fetch, keys, named, outcome, pages, record, version  # noqa: E402


def said(e):
    """What went wrong, in one line: Node's own error line when there is one."""
    line = re.search(r"^\w*Error: .*", str(e), re.M)
    return line[0] if line else f"{type(e).__name__}: {' '.join(str(e).split())[:300]}"


def place(site, archive, wanted, address):
    """Write what the archive holds into the site. Returns ({place: name}, [why a place it holds a picture for got none]).
    KNOWN: once per build. A second run finds no category picture left to replace and counts 0, though every picture is in place."""
    placed, refused = {}, []
    (site / "static/og").mkdir(parents=True, exist_ok=True)
    for one, key in wanted.items():
        if key not in archive.pictures:
            continue
        name = address.get(one)
        if name is None:
            refused.append(f"{one}: no permanent number")
            continue
        files = [site / p for p in pages(one, "-" in name)]
        texts = [named(f.read_text(encoding="utf-8"), name) if f.is_file() else None for f in files]
        if bad := [str(f.relative_to(site)) for f, text in zip(files, texts) if text is None]:
            refused.append(f"{one}: {bad[0]} is missing or names no category picture")
            continue
        picture = site / f"static/og/{name}.jpg"
        try:
            picture.write_bytes(archive.read(key))
            wrong = "" if picture_sizes(picture) == [(1200, 630)] else "not 1200x630"
        except Exception as e:                                    # any fault of ONE picture is that place's alone, and is named below
            wrong = f"no picture ({said(e)})"
        if wrong:
            picture.unlink(missing_ok=True)
            refused.append(f"{one}: what the archive holds for it is {wrong}")
            continue
        for f, text in zip(files, texts):
            f.write_text(text, encoding="utf-8")
        placed[one] = name
    return placed, refused


def share_links(site, placed):
    """l-manifest.json learns the picture of every number a shared link can carry: a position's is its Top, as its page's is."""
    path = site / "l-manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    manifest["pictures"] = {name.split("-")[0]: name for one, name in placed.items() if not name.endswith("-bottom")}
    path.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--site", type=Path, default=ROOT / "source/public")
    parser.add_argument("--archive", type=Path, help="a local archive instead of the release's")
    args = parser.parse_args()
    wire = args.site / "static/neural/graph-data.json"
    address = addresses(json.loads(wire.read_text(encoding="utf-8")))
    if not address:
        sys.exit("[share-pictures] the site's map holds no place: nothing was looked at")
    total, placed, refused = len(address), {}, []
    with tempfile.TemporaryDirectory() as tmp:
        folder, archive, failed = Path(tmp), None, "the map could not be laid out for the pictures"
        try:
            record(wire, folder)
            scene = json.loads((folder / "scene.json").read_text(encoding="utf-8"))
            total = len(scene["places"])
            (folder / "version").mkdir()
            drawn_by = version(folder / "version")
            wanted = keys(scene, drawn_by)
            failed = "the archive could not be read"
            path = args.archive or fetch(folder)
            archive = Archive(path) if path else None
        except Exception as e:                                    # whatever it is, it is said below and the pages stay whole
            level, why = "warning", [f"{failed}: {said(e)}"]
        else:
            if archive:
                placed, refused = place(args.site, archive, wanted, address)
            level, reason = outcome(archive.version if archive else None, drawn_by, len(placed), total)
            why = [reason]
        share_links(args.site, placed)
    line = f"{len(placed):,} of {total:,} places have their own share picture"
    if refused:
        why.append(f"{len(refused)} were in the archive and could not be used")
    print(f"[share-pictures] {line}: {'; '.join(why)}")
    for r in refused[:10]:
        print(f"  {r}")
    if level != "ok":
        print(f"::warning title=Share pictures::{line}: {'; '.join(why)}")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"**{line}**: {'; '.join(why)}. {'' if level == 'ok' else 'The others keep the picture of their category.'}\n\n")


if __name__ == "__main__":
    main()
