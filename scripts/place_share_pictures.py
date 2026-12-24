#!/usr/bin/env python3
"""Give every place of the built site its own share picture: a deploy step, run after the build and before the gates that read it.

    python3 scripts/place_share_pictures.py [--site source/public] [--archive <tar>]

It fetches the newest archive of the `share-pictures` release, works out the key each place asks for from the map this build ships,
and for every key the archive holds it writes the picture to /static/og/<number>.jpg and that address into the place's
pages (og:image, twitter:image and the structured data, which Head.tsx wrote with the category's picture). l-manifest.json gets
the same names, for the preview of a shared link (functions/l). How the store works: scripts/_share_pictures.py.

A PLACE WITHOUT A PICTURE KEEPS ITS CATEGORY'S. The count, "N of 1,564 places have their own picture", goes to the log and to the
deploy's summary, and is read before a release. Exit 1 only when the archive was made by this very version of the drawing and
nothing in it matches (`outcome`); everything else is a warning, because a page with its category's picture is a whole page.
"""
import argparse
import json
import os
import sys
import tarfile
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _pwa import picture_sizes  # noqa: E402
from _share_pictures import ROOT, Archive, addresses, fetch, keys, named, outcome, pages, record, version  # noqa: E402


def place(site, archive, wanted, address):
    """Write what the archive holds into the site. Returns ({place: name}, [why a place it holds a picture for got none])."""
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
        picture.write_bytes(archive.read(key))
        if picture_sizes(picture) != [(1200, 630)]:
            picture.unlink()
            refused.append(f"{one}: its picture is not 1200x630")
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
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        record(wire, folder)
        scene = json.loads((folder / "scene.json").read_text(encoding="utf-8"))
        if not scene["places"]:
            sys.exit("[share-pictures] the map holds no place: nothing was looked at")
        (folder / "version").mkdir()
        drawn_by, archive, why = version(folder / "version"), None, []
        try:
            path = args.archive or fetch(folder)
            archive = Archive(path) if path else None
        except (OSError, ValueError, KeyError, tarfile.TarError) as e:
            why.append(f"the archive could not be read: {e}")
        wanted, address = keys(scene, drawn_by), addresses(json.loads(wire.read_text(encoding="utf-8")))
        placed, refused = place(args.site, archive, wanted, address) if archive else ({}, [])
        share_links(args.site, placed)
    total = len(scene["places"])
    level, reason = outcome(archive.version if archive else None, drawn_by, len(placed), total)
    line = f"{len(placed):,} of {total:,} places have their own share picture"
    why += [reason, *(f"{len(refused)} were in the archive and could not be used" for _ in refused[:1])]
    print(f"[share-pictures] {line}: {'; '.join(why)}")
    for r in refused[:10]:
        print(f"  {r}")
    if level != "ok":
        print(f"::{'error' if level == 'red' else 'warning'} title=Share pictures::{line}: {'; '.join(why)}")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as f:
            f.write(f"**{line}.** {'; '.join(why).capitalize()}. {'' if level == 'ok' else 'The others keep the picture of their category.'}\n\n")
    if level == "red":
        sys.exit(1)


if __name__ == "__main__":
    main()
