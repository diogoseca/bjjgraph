"""The store of the share pictures: one key for every picture, the archive they are kept in, and the pages that name them.
Standard library only, because every deploy runs it. The drawing itself is scripts/render_share_pictures.py.

WHERE THEY ARE. One GitHub release, `share-pictures` (a pre-release, so it is never "latest"), holds one tar per upload, the last two.
A tar carries its own list (index.json) and every picture under its key, and each upload has a new name, so a deploy reads a
whole archive or none. .github/workflows/share-pictures.yml draws and uploads; scripts/place_share_pictures.py runs in both deploys.

THE KEY says what is on the picture: the place's name, side and colour, what it lights with names, spots and strengths, and the
version of the drawing. A page gets a picture only under the key its own map asks for, so an outdated one is never shown. NOT in
the key: the faint map behind, which only a redraw of everything renews (the workflow's `all` input), and the map's width,
which moves a lit orb by a few pixels at most.

THE VERSION is the bytes of the files that draw, and what the APP draws of four places of a small fixed map (branding/share-sample.json):
a change of neural/src that moves a line there redraws everything, any other change of it nothing. Never the real map, or every
content change would redraw everything; and never Python's own reading of the files, which differs from one Python to the next.

A PICTURE NO LONGER ASKED FOR stays 21 days from the run that first missed it, because production can be days behind dev.
"""
import datetime
import hashlib
import http.client
import io
import json
import os
import re
import subprocess
import tarfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from _slug import quartz_page_path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://bjjgraph.org"
RELEASE, PREFIX = "share-pictures", "share-pictures-"
SAMPLE = "branding/share-sample.json"
DRAWING = ("scripts/_map_recorder.mjs", "scripts/render_share_pictures.mjs", "scripts/_share_layout.py", "scripts/render_share_pictures.py",
           "scripts/render_brand_marks.py", "branding/fonts/PlusJakartaSans.woff2", "source/quartz/static/icon-96.png", SAMPLE)
KEEP_DAYS = 21
ROOM = 900 * 2 ** 20                                              # a release file may hold 2 GiB; the longest unused go first above this
# KNOWN: a full set is about 160 MB, so the sixth full redraw within KEEP_DAYS pushes out pictures production may still ask for.
MOST = 480                                                        # seconds for a whole download; a deploy waits no longer than this


def record(wire, out, shots=()):
    """The Node half: scene.json, and with shots the display lists of those pictures."""
    args = ["node", "--no-warnings", str(ROOT / "scripts/render_share_pictures.mjs"), str(wire), str(out)]
    if shots:
        (Path(out) / "shots.json").write_text(json.dumps(shots))
        args.append(str(Path(out) / "shots.json"))
    done = subprocess.run(args, capture_output=True, text=True)
    if done.returncode:
        raise RuntimeError(done.stderr[-2000:])


def rounded(text):
    """Every number to 3 decimals, so that two builds of Node, which may differ in the last digits, say the same."""
    return re.sub(r"-?\d+(?:\.\d+)?(?:e-?\d+)?", lambda m: f"{round(float(m[0]), 3) + 0:.3f}", text)


def version(folder, root=ROOT):
    """The drawing's version. `folder`: an empty one to work in."""
    sample = json.loads((root / SAMPLE).read_text(encoding="utf-8"))
    (folder / "sample.json").write_text(json.dumps(sample["wire"]))
    record(folder / "sample.json", folder, sample["shots"])
    frames = sorted(p for p in folder.glob("*.json") if re.search(r"-(dim|lit)\.json$", p.name))
    if len(frames) != 2 * len(sample["shots"]) or not frames:
        raise RuntimeError(f"{len(frames)} frames of {len(sample['shots'])} sample places")
    out = hashlib.sha256()
    for name in DRAWING:
        out.update(name.encode() + b"\0" + hashlib.sha256((root / name).read_bytes()).digest())
    for p in frames:
        out.update(rounded(p.read_text(encoding="utf-8")).encode())
    return out.hexdigest()[:16]


def keys(scene, drawn_by):
    """{place: key} for every place that lights something; a place that lights nothing has no picture.
    KNOWN: a small change of content can move most orbs by a hair and change about 1,000 keys whose pictures look the same (cost: a redraw)."""
    nodes, out = scene["nodes"], {}
    for place, what in scene["places"].items():
        if not what["lit"]:
            continue
        f = nodes[place]
        shape = lambda n: [n["t"], n["ty"], n["role"], *(round(n[k], 3) for k in ("dom", "z", "h", "r"))]
        spot = lambda n: [round(n["x"] - f["x"], 1) + 0, round(n["y"] - f["y"], 1) + 0]
        twin = nodes.get(f["twin"])
        says = [drawn_by, place, shape(f), twin and [*shape(twin), *spot(twin)], [[kind, round(w, 3), *shape(nodes[i]), *spot(nodes[i])] for i, w, kind in what["lit"]]]
        out[place] = hashlib.sha256(json.dumps(says, ensure_ascii=False).encode()).hexdigest()[:20]
    return out


# ── the archive ──────────────────────────────────────────────────────────────────────────
def ask(url, token=None, until=None, tries=3):
    """The bytes at an address, whole. A 404 is an answer (None); anything else, a connection cut in the middle too, is tried again and
    then raised as an OSError. Read in parts, so that `until` (on time.monotonic) also ends a line that is slow but never silent."""
    until = until or time.monotonic() + MOST
    headers = {"User-Agent": "share-pictures", **({"Authorization": f"Bearer {token}"} if token else {})}
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
                parts = []
                while part := r.read1(1 << 20):
                    parts.append(part)
                    if time.monotonic() > until:
                        raise TimeoutError(f"not whole after {MOST} s")
                if getattr(r, "length", None):                    # read1 ends quietly where read() would complain
                    raise OSError(f"cut off, {r.length:,} bytes short")
                return b"".join(parts)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            wrong = e
        except (OSError, http.client.HTTPException) as e:         # IncompleteRead is no OSError
            wrong = e
        if time.monotonic() > until:
            break
        time.sleep(2 * k)
    raise OSError(f"{url}: {wrong}")


def newest(assets):
    """The newest archive whose upload is complete, or None. The names carry the time, so they sort by it."""
    whole = [a for a in assets if a["name"].startswith(PREFIX) and a["name"].endswith(".tar") and a.get("state", "uploaded") == "uploaded"]
    return max(whole, key=lambda a: a["name"], default=None)


def fetch(folder, repo=None, token=None):
    """The newest archive as a file in `folder`, or None when the release or its archive does not exist yet. A network that
    fails RAISES: the drawing run must not take that for an empty store."""
    repo, until = repo or os.environ.get("GITHUB_REPOSITORY") or "diogoseca/bjjgraph", time.monotonic() + MOST
    said = ask(f"https://api.github.com/repos/{repo}/releases/tags/{RELEASE}", token or os.environ.get("GH_TOKEN"), until)
    asset = newest(json.loads(said)["assets"]) if said else None
    if not asset:
        return None
    data = ask(asset["browser_download_url"], until=until)        # a public file: no token goes with it
    if data is None or len(data) != asset["size"]:
        raise OSError(f"{asset['name']}: {len(data or b'')} bytes of {asset['size']}")
    path = Path(folder) / asset["name"]
    path.write_bytes(data)
    return path


class Archive:
    """One tar: index.json {version, made, pictures: {key: {place, unused: null | the day it was first missed}}} and <key>.jpg."""

    def __init__(self, path):
        self.tar = tarfile.open(path)
        index = json.loads(self.tar.extractfile("index.json").read())
        self.version, self.pictures = index["version"], index["pictures"]
        if lost := set(self.pictures) - {m.name[:-4] for m in self.tar.getmembers() if m.name.endswith(".jpg")}:
            raise ValueError(f"the archive lists {len(lost)} pictures it does not hold")

    def read(self, key):
        return self.tar.extractfile(f"{key}.jpg").read()


def kept(pictures, wanted, today):
    """What the next archive takes over: {key: entry}. `wanted`: {place: key}. A key nobody asks for is marked with the day and dropped
    once that day is more than KEEP_DAYS back; one that is asked for again loses its mark."""
    asked, out = set(wanted.values()), {}
    for key, entry in pictures.items():
        day = None if key in asked else entry["unused"] or today.isoformat()
        if day is None or (today - datetime.date.fromisoformat(day)).days <= KEEP_DAYS:
            out[key] = {**entry, "unused": day}
    return out


def pack(path, drawn_by, wanted, drawn, old, today, room=ROOM):
    """Write the next archive. `drawn`: {key: jpeg bytes}, `old`: an Archive or None. Returns its list."""
    place_of = {key: place for place, key in wanted.items()}
    pictures = {**(kept(old.pictures, wanted, today) if old else {}), **{key: dict(place=place_of[key], unused=None) for key in drawn}}
    size = 0
    for key, entry in sorted(pictures.items(), key=lambda p: p[1]["unused"] or "9999", reverse=True):    # the longest unused last
        size += len(drawn[key]) if key in drawn else old.tar.getmember(f"{key}.jpg").size
        if size > room and entry["unused"]:
            del pictures[key]
    with tarfile.open(path, "w") as tar:
        def add(name, data):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
        add("index.json", json.dumps(dict(version=drawn_by, made=today.isoformat(), pictures=pictures)).encode())
        for key in pictures:
            add(f"{key}.jpg", drawn[key] if key in drawn else old.read(key))
    return pictures


# ── the pages ────────────────────────────────────────────────────────────────────────────
def addresses(wire):
    """{place: name under /static/og/, without .jpg}: the place's permanent number, and the seat of a position, whose two seats share
    one. The number is append-only (node_ordinals.json), so an address never passes to another place. A place without one has none."""
    out = {}
    for n in wire["nodes"]:
        if isinstance(n.get("o"), int):
            if n["ty"] == "positions":
                out[n["id"]], out[n["id"] + "/Bottom"] = f"{n['o']}-top", f"{n['o']}-bottom"
            else:
                out[n["id"]] = str(n["o"])
    return out


def pages(place, position):
    """The pages that show a place, relative to the built site. A position's own page opens on its Top, as it does in the app."""
    at = quartz_page_path(place)
    if not position:
        return [f"{at}.html", f"{at}/index.html", f"{at}/Attacker.html", f"{at}/Defender.html"]
    return [f"{at}.html"] if at.endswith("/Bottom") else [f"{at}.html", f"{at}/index.html", f"{at}/Top.html"]


def named(html, picture):
    """A page's text with its category's picture replaced, or None when its head does not name one just as Head.tsx writes it."""
    head, end, body = html.partition("</head>")
    old = re.search(re.escape(SITE) + r"/static/og/(?:positions|transitions|submissions)\.jpg", head)
    if not (end and old and all(head.count(f'{tag}" content="{old[0]}"') == 1 for tag in ("og:image", "twitter:image"))):
        return None
    return head.replace(old[0], f"{SITE}/static/og/{picture}.jpg") + end + body


def outcome(archive_version, drawn_by, matched, total):
    """("ok" | "warning", why). NEVER RED (v1.421.0): a page with its category's picture is a whole page. An archive of this very version
    in which nothing matches is what a new layout of the map leaves until the drawing run is done; a broken join looks the same, so the
    count has to be read before a release."""
    if matched == total:
        return "ok", "every place has its own"
    if archive_version is None:
        return "warning", "no archive in reach"
    if archive_version != drawn_by:
        return "warning", f"the archive was drawn by another version ({archive_version}, this tree is {drawn_by})"
    return "warning", "the drawing run has not caught up with this map" if matched else "the archive is of this very version and nothing in it matches: a new layout of the map, or a broken join"
