#!/usr/bin/env python3
"""Publish the built sitemap a second time: an index, and one file per family that it names.

sitemap.xml stays as the build left it, to the byte, and stays the one full list that the
build's own scripts, gates and tests read. Beside it this writes sitemap-index.xml and ten
files: the pages of their own (home, privacy, terms, contact), then one per folder, with the role
pages (Top and Bottom, Attacker and Defender) of positions, transitions and submissions in
files of their own. A search engine reports its indexing per sitemap file, so the families
can be read apart. Nothing is trimmed: every address is in exactly one file.

Each <url> is COPIED as text, its <lastmod> with it; no date is computed here. The index
prints none: its <lastmod> would mean "this file changed", and the newest page date does not
say that (a page that goes changes the file and leaves the newest date as it was).

WHERE IT RUNS. After the last step that rewrites sitemap.xml (regenerate_agent_discovery.py
drops the noindex pages) and after the second affiliate pass, whose interval with the export
admits no other step (check_build_chains.py). In `npm run build` and, by hand, in both
deploys. build_share_shell.mjs asks sitemap.xml about /l before that, so it cannot read these
files; scripts/check_sitemap_dates.py's SPLIT_* checks prove they add up to the list it read.

It stops the build, naming the address, on a folder no family claims, another site's address
or anything it cannot copy, and on a family left with no address: an empty file would only
say later that a rule here no longer fits the site. Pinned by tests/split_sitemap.test.mjs.
"""
import argparse
from pathlib import Path
import re
import sys
from typing import NamedTuple

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://bjjgraph.org/"
INDEX = "sitemap-index.xml"


class Family(NamedTuple):
    name: str
    folder: str | None = None   # the address's first segment; None: a page of its own at the root
    roles: tuple[str, ...] = ()  # this file holds the folder's pages that end in one of these words


# In the index's order. A folder's own file comes before its role pages' (family_of relies on it).
FAMILIES = (
    Family("pages"),
    Family("learning", "Learning"),
    Family("principles", "Principles"),
    Family("systems", "Systems"),
    Family("positions", "Positions"),
    Family("positions-roles", "Positions", ("Top", "Bottom")),
    Family("transitions", "Transitions"),
    Family("transitions-roles", "Transitions", ("Attacker", "Defender")),
    Family("submissions", "Submissions"),
    Family("submissions-roles", "Submissions", ("Attacker", "Defender")),
)
DOCUMENT = re.compile(r"(.*?<urlset\b[^>]*>)(.*)(</urlset>\s*)", re.S)
ENTRY = re.compile(r"<url>.*?</url>", re.S)
LOC = re.compile(r"<loc>\s*(.*?)\s*</loc>", re.S)


def file_name(family: str) -> str:
    return f"sitemap-{family}.xml"


def family_of(path: str) -> str | None:
    """The family of an address, given without the site: "Positions/Mount/Top" -> "positions-roles"."""
    first, *rest = path.split("/")
    ours = [f for f in FAMILIES if f.folder == first]
    if not ours:
        return None if rest else "pages"
    # "Positions/Mount/Top" is a role page; "Positions/Top" would be a position of that name.
    return next((f.name for f in ours if len(rest) > 1 and rest[-1] in f.roles), ours[0].name)


def split(xml: str) -> dict[str, str]:
    """{file name: its text}, the index last. Raises ValueError on anything it cannot place."""
    document = DOCUMENT.fullmatch(xml)
    if not document:
        raise ValueError("sitemap.xml is not one <urlset>")
    head, body, tail = document.groups()
    other = ENTRY.sub("", body).strip()
    if other:
        raise ValueError(f"sitemap.xml holds something other than <url> entries: {other[:120]!r}")
    entries: dict[str, list[str]] = {f.name: [] for f in FAMILIES}
    for entry in ENTRY.findall(body):
        locs = LOC.findall(entry)
        if len(locs) != 1:
            raise ValueError(f"a <url> with {len(locs)} <loc> entries: {entry[:120]!r}")
        if not locs[0].startswith(SITE):
            raise ValueError(f"an address of another site: {locs[0]}")
        family = family_of(locs[0][len(SITE):])
        if family is None:
            raise ValueError(f"no family claims this address, name its folder in FAMILIES: {locs[0]}")
        entries[family].append(entry)
    empty = [name for name, found in entries.items() if not found]
    if len(empty) == len(entries):
        raise ValueError("sitemap.xml lists no address")
    if empty:
        raise ValueError(f"no address left for: {', '.join(empty)}")
    files = {file_name(name): head + "".join(found) + tail for name, found in entries.items()}
    files[INDEX] = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                    + "".join(f"  <sitemap><loc>{SITE}{name}</loc></sitemap>\n" for name in files)
                    + "</sitemapindex>\n")
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--public", type=Path, default=ROOT / "source/public")
    public = parser.parse_args().public
    try:
        files = split((public / "sitemap.xml").read_bytes().decode("utf-8"))
    except (OSError, ValueError) as error:
        print(f"[split_sitemap] ERROR: {error}", file=sys.stderr)
        return 1
    # Unlinked, never written through: a file a renamed family left must go, and a worktree's build may be hard links.
    for old in public.glob("sitemap-*.xml"):
        old.unlink()
    for name, text in files.items():
        (public / name).write_bytes(text.encode("utf-8"))
    counts = {f.name: len(ENTRY.findall(files[file_name(f.name)])) for f in FAMILIES}
    print(f"[split_sitemap] {sum(counts.values())} addresses in {len(counts)} files ("
          + ", ".join(f"{name} {n}" for name, n in counts.items()) + f"), named by {INDEX}; sitemap.xml as it was")
    return 0


if __name__ == "__main__":
    sys.exit(main())
