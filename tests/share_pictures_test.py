"""The share pictures: where everything stands on one, which key it is kept under, what a deploy does with it, and who may write
the store (scripts/_share_layout.py, _share_pictures.py, place_share_pictures.py, .github/workflows/share-pictures.yml).

Standard library and PyYAML only, as CI has: no picture is painted here (that needs cairo), and text is measured by a stand-in.
The map is the small fixed one of branding/share-sample.json, through the app's own ingest(), and CROWDED, made here: places with
up to 24 moves in heaps, because the sample has too few orbs for one name to take another's.

NOT COVERED: that a picture LOOKS right; that Head.tsx writes the addresses `named` looks for (no build here: a deploy whose
pages name none places nothing, and its summary says 0); the share shell's two marked image tags (build_share_shell.mjs
counts them itself, in every build); every one of the map's own places, which the drawing run lays out and measures each time.

MUTANTS: the list at the foot of this file.
"""
import contextlib
import copy
import datetime
import http.client
import importlib
import io
import json
import math
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import types
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import _share_layout as lay  # noqa: E402
import _share_pictures as store  # noqa: E402
import place_share_pictures as deploy  # noqa: E402

measure = lambda text, px, weight: len(text) * px * (0.56 if weight >= 800 else 0.52)
SAMPLE = json.loads((ROOT / store.SAMPLE).read_text(encoding="utf-8"))
WIRE = SAMPLE["wire"]
TODAY = datetime.date(2026, 12, 24)


def scene_of(wire):
    with tempfile.TemporaryDirectory() as tmp:
        Path(tmp, "wire.json").write_text(json.dumps(wire))
        store.record(Path(tmp, "wire.json"), tmp)
        return json.loads(Path(tmp, "scene.json").read_text(encoding="utf-8"))


def refused_map():
    """A map the drawing refuses: the gi-only guard's one move has lost its success rate."""
    wire = copy.deepcopy(WIRE)
    next(n for n in wire["nodes"] if n["id"] == "Transitions/Lapel-Clear-from-Demi-Guard")["cal"]["successRateByRuleset"]["gi"] = 0
    return wire


SCENE = scene_of(WIRE)


def crowded(count=44):
    """Places with their moves in heaps, some of them far out. Always the same ones."""
    rng, nodes, places = random.Random(24), {}, {}
    words = "Arm Hook Knee Pass Sweep Roll Lock Drag Guard Mount Shoulder Entry Escape Choke Counter".split()

    def node(name, ty, role, x, y, twin=None):
        r = rng.uniform(2.6, 6)
        nodes[name] = dict(t=name, ty=ty, role=role, x=x, y=y, z=1 if role in ("top", "attacker") else -1, h=r + 1, r=r, dom=rng.uniform(-1, 1), twin=twin)
    for k in range(count):
        seat, other = f"Place {k} Top", f"Place {k} Bottom"
        node(seat, "positions", "top", 0, 0, other); node(other, "positions", "bottom", 0, 8, seat)
        heaps = [(rng.uniform(-1, 1) * 160, rng.uniform(-1, 1) * 90) for _ in range(rng.randint(1, 4))]
        lit = []
        for m in range(rng.randint(3, 24)):
            x, y = rng.choice(heaps)
            name = f"{' '.join(rng.sample(words, rng.randint(1, 3)))} {k}.{m}"
            node(name, "transitions", "attacker", x + rng.gauss(0, 9), y + rng.gauss(0, 9))
            lit.append([name, rng.random() ** 2, "move"])
        lit.sort(key=lambda i: -i[1])
        places[seat] = dict(lit=[[i, w / lit[0][1], kind] for i, w, kind in lit])
    return lay.Layouts(dict(graphW=2900, nodes=nodes, places=places), measure)


class Layout(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.crowd = crowded()
        cls.found = {p: cls.crowd.choose(p) for p in cls.crowd.places}

    def test_no_place_has_a_fault_and_the_likeliest_moves_are_named(self):
        faults = {p: f for p, c in self.found.items() if (f := self.crowd.faults(p, c))}
        self.assertEqual(faults, {})
        names = sum(len(c["names"]) for c in self.found.values())
        lines = sum(1 for c in self.found.values() for n in c["names"] if n["line"] and not n["near"])
        short = sum(1 for p, c in self.found.items() if self.crowd.missing(p, c))
        self.assertGreater(names, 3 * len(self.found), "the heaps leave room for more than three names a place")
        self.assertGreater(lines, 40, "names that only their line ties to their orb: without them the line's own rules are not asked")
        self.assertLessEqual(short, 1, "places that leave one of their two likeliest without a name")
        print(f"Checked {len(self.found)} crowded places: {names} names, {lines} by their line alone, {short} short of a likeliest")

    def test_the_sample_places_have_no_fault(self):
        layouts = lay.Layouts(SCENE, measure)
        places = [p for p, v in SCENE["places"].items() if v["lit"]]
        self.assertGreater(len(places), 30)
        for p in places:
            self.assertEqual(layouts.faults(p, layouts.choose(p)), [], p)

    def test_an_orb_in_the_pictures_margin_is_a_rival_too(self):
        # three moves at the picture's upper edge, the third in the margin no name may stand in: it can still be the nearest to one
        node = lambda name, ty, x, y: dict(t=name, ty=ty, role="top", x=x - 600, y=y - 315, z=0, h=0, r=4, dom=0.3, twin="P Bottom")
        nodes = {"P": node("P Top", "positions", 600, 315), "P Bottom": node("P Bottom", "positions", 600, 323),
                 **{f"Move {k}": node(f"Move {k}", "transitions", *at) for k, at in enumerate(((146, 35), (192, 22), (133, 16)))}}
        layouts = lay.Layouts(dict(graphW=2400, nodes=nodes, places={"P": dict(lit=[[f"Move {k}", 1 - k / 10, "move"] for k in range(3)])}), measure)
        c = layouts.layout("P", 1200, "right", "bottom", layouts.words("P")[1:])
        self.assertFalse(lay.inside(c["at"]["Move 2"], lay.FRAME), "in the margin")
        self.assertEqual((len(c["names"]) >= 2, layouts.faults("P", c)), (True, []))

    def test_the_measurement_sees_every_kind_of_fault(self):
        # a sound layout broken by hand, one way at a time: the check must not be the rule agreeing with itself
        place = next(p for p, c in self.found.items() if len(c["names"]) >= 4 and any(n["line"] and not n["near"] and n["seen"] for n in c["names"]))
        k = next(k for k, n in enumerate(self.found[place]["names"]) if n["line"] and not n["near"] and n["seen"])
        strength = {i: w for i, w, _ in self.crowd.places[place]["lit"]}

        def broken(change):
            c = copy.deepcopy(self.found[place]); change(c, c["names"][k]); return " | ".join(self.crowd.faults(place, c))
        rival = min((p for i, p in self.found[place]["at"].items() if math.dist(p, self.found[place]["names"][k]["at"]) > 30 and strength[i]),
                    key=lambda p: math.dist(p, self.found[place]["names"][k]["at"]))
        self.assertEqual(broken(lambda c, n: None), "")
        self.assertIn("no name", broken(lambda c, n: c.update(names=[])))
        self.assertEqual(self.crowd.faults(place, None), ["no layout"])
        self.assertIn("stands under the words", broken(lambda c, n: c.update(title=lay.grow((*n["at"], *n["at"]), 5))))
        self.assertIn("leaves the picture", broken(lambda c, n: n.update(box=(-4, 300, 90, 328))))
        self.assertIn("lies on other words", broken(lambda c, n: n.update(box=c["signature"])))
        self.assertIn("than its own orb", broken(lambda c, n: n.update(line=None)))
        self.assertIn("its line ends elsewhere", broken(lambda c, n: n.update(line=(n["line"][0], rival))))
        far = lambda n: (2 * n["at"][0] - n["line"][1][0], 2 * n["at"][1] - n["line"][1][1])
        self.assertIn("passes over another orb", broken(lambda c, n: n.update(line=((600, 315), far(n)))))
        words = lambda c, n: next(m["box"] for m in c["names"] if m is not n)
        self.assertIn("passes over other words", broken(lambda c, n: c.update(names=[n, dict(c["names"][k - 1], box=lay.grow(((n["line"][0][0] + n["line"][1][0]) / 2, (n["line"][0][1] + n["line"][1][1]) / 2) * 2, 2), line=None)])))

    def test_missing_counts_the_two_likeliest_and_lets_an_equal_stand_in(self):
        places = {"P": dict(lit=[["s", 1, "start"], ["a", 1, "land"], ["b", 0.5, "land"], ["c", 0.5, "land"], ["d", 0.2, "land"]])}
        layouts = lay.Layouts(dict(graphW=1, nodes={}, places=places), measure)
        of = lambda *ids: layouts.missing("P", dict(names=[dict(id=i) for i in ids]))
        self.assertEqual([of("a", "b"), of("a", "c"), of("a", "d"), of("b", "c"), of("d"), of("s"), layouts.missing("P", None)], [0, 0, 1, 1, 2, 2, 2])

    def test_the_verdict_is_red_when_something_was_not_looked_at(self):
        wire = dict(nodes=[dict(id="Positions/A", ty="positions"), *(dict(id=f"T{k}", ty="transitions") for k in range(98))])
        good = {p: (3, [], 0) for p in ["Positions/A", "Positions/A/Bottom", *(f"T{k}" for k in range(98))]}
        problems = lambda results, w=wire: lay.verdict(w, results)[0]
        self.assertEqual(problems(good), [])
        self.assertIn("nothing was checked", problems({}, dict(nodes=[]))[0])
        self.assertIn("1 of 100 places were not checked, Positions/A/Bottom", problems({p: r for p, r in good.items() if p != "Positions/A/Bottom"})[0])
        self.assertEqual(problems({**good, "T5": (1, ["no name"], 0)}), ["T5: no name"])
        self.assertEqual(problems({**good, "T5": (1, [], 1)}), [], "one in a hundred is let through, and counted")
        self.assertIn("2 of 100 places leave one of their two likeliest", problems({**good, "T5": (1, [], 1), "T6": (1, [], 1)})[0])


class Scene(unittest.TestCase):
    def test_a_technique_starts_from_the_seat_that_does_it(self):
        seats = dict(top=0, bottom=0)
        for n in WIRE["nodes"]:
            if n["ty"] == "positions":
                continue
            start = [i for i, _, kind in SCENE["places"][n["id"]]["lit"] if kind == "start"]
            origin = next((p["id"] for p in WIRE["nodes"] if p.get("posId") == n["fromPositionId"]), None)
            self.assertEqual(start, [origin + ("/Bottom" if n["fromRole"] == "bottom" else "")] if origin else [], n["id"])
            seats[n["fromRole"]] += bool(origin)
        self.assertGreater(min(seats.values()), 8, seats)

    def test_a_seat_without_a_no_gi_move_lights_its_gi_ones(self):
        both = {p: v for p, v in SCENE["places"].items() if p.startswith("Positions/")}
        self.assertEqual({p for p, v in both.items() if v.get("gi")}, {"Positions/Demi-Guard", "Positions/Demi-Guard/Bottom"})
        self.assertTrue(all(v["lit"] for v in both.values()))


class Keys(unittest.TestCase):
    ONE, FAR = "Positions/Mount", "Transitions/Demi-Guard-to-Lapel-Guard"        # FAR is lit by Demi Guard and never by Mount

    def changed(self, change):
        scene = copy.deepcopy(SCENE); change(scene)
        before, after = store.keys(SCENE, "v"), store.keys(scene, "v")
        return {p for p in before if after.get(p) != before[p]}

    def test_a_key_moves_with_what_is_on_the_picture_and_with_nothing_else(self):
        move = SCENE["places"][self.ONE]["lit"][0][0]
        lights = {p for p, v in SCENE["places"].items() if any(i == move for i, _, _ in v["lit"])} | {move}
        self.assertEqual(self.changed(lambda s: None), set())
        for field, to in (("t", "Another Name"), ("dom", -0.9), ("x", SCENE["nodes"][move]["x"] + 3), ("y", SCENE["nodes"][move]["y"] - 3)):
            self.assertEqual(self.changed(lambda s: s["nodes"][move].update({field: to})), lights, field)
        self.assertEqual(self.changed(lambda s: s["places"][self.ONE]["lit"][0].__setitem__(1, 0.5)), {self.ONE}, "a strength")
        self.assertEqual(self.changed(lambda s: s["places"][self.ONE]["lit"].pop()), {self.ONE}, "a move that is gone")
        self.assertNotIn(self.ONE, self.changed(lambda s: s["nodes"][self.FAR].update(t="X", x=0)), "a place it does not light")
        self.assertIn(self.ONE, self.changed(lambda s: s["nodes"][self.ONE + "/Bottom"].update(dom=0.9)), "its other seat is on it")

    def test_a_last_digit_and_the_whole_map_moved_change_no_key(self):
        def shift(s):
            for n in s["nodes"].values():
                n["x"] += 40; n["y"] -= 7; n["dom"] += 1e-9
        self.assertEqual(self.changed(shift), set())

    def test_the_version_is_in_every_key_and_a_place_that_lights_nothing_has_none(self):
        one, two = store.keys(SCENE, "v1"), store.keys(SCENE, "v2")
        self.assertEqual(set(one), {p for p, v in SCENE["places"].items() if v["lit"]})
        self.assertLess(len(one), len(SCENE["places"]), "the sample holds a place that lights nothing")
        self.assertEqual(len(set(one.values()) | set(two.values())), 2 * len(one))


class Version(unittest.TestCase):
    def of(self, root=ROOT, frame=None):
        def frames(wire, out, shots=()):
            for s in shots:
                for layer in ("dim", "lit"):
                    Path(out, f"{s['name']}-{layer}.json").write_text(frame)
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(store, "record", frames) if frame else contextlib.nullcontext():
            return store.version(Path(tmp), root)

    def test_it_is_the_same_twice_and_follows_the_apps_own_drawing(self):
        self.assertEqual(self.of(), self.of())
        at = lambda x: self.of(frame=json.dumps(dict(ops=[["lineTo", x, 2]], c="rgba(1.5,2,3,0.25)")))
        self.assertEqual(at(10.123), at(10.1230000004), "the last digits of another Node")
        self.assertEqual(at(10), at(9.9999999999))
        self.assertNotEqual(at(10.123), at(10.125), "a line that moved")

    def test_every_drawing_file_is_in_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name in store.DRAWING:
                Path(tmp, name).parent.mkdir(parents=True, exist_ok=True); shutil.copy(ROOT / name, Path(tmp, name))
            whole = self.of(Path(tmp), "[1]")
            for name in store.DRAWING:
                was = Path(tmp, name).read_bytes()
                Path(tmp, name).write_bytes(was + b"\n")
                self.assertNotEqual(self.of(Path(tmp), "[1]"), whole, name)
                Path(tmp, name).write_bytes(was)
            self.assertEqual(self.of(Path(tmp), "[1]"), whole)

    def test_a_sample_that_draws_nothing_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(store, "record", lambda *a: None):
            self.assertRaises(RuntimeError, store.version, Path(tmp))


def jpeg(w=1200, h=630, more=b""):
    return b"\xff\xd8\xff\xc0" + struct.pack(">HBHH", 11, 8, h, w) + b"\x01\x01\x11\x00" + more


class Archives(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup); self.dir = Path(self.tmp.name)

    def pack(self, name, wanted, drawn, old=None, day=TODAY, **more):
        store.pack(self.dir / name, "v", wanted, drawn, old, day, **more)
        return store.Archive(self.dir / name)

    def test_what_is_drawn_and_what_is_kept_come_back_whole(self):
        one = self.pack("1.tar", {"A": "a", "B": "b"}, {"a": b"AA", "b": b"BB"})
        two = self.pack("2.tar", {"A": "a", "B": "b2"}, {"b2": b"B2"}, one)
        self.assertEqual({k: two.read(k) for k in two.pictures}, {"a": b"AA", "b": b"BB", "b2": b"B2"})
        self.assertEqual({k: e["unused"] for k, e in two.pictures.items()}, {"a": None, "b": "2026-12-24", "b2": None})
        self.assertEqual({k: e["place"] for k, e in two.pictures.items()}, {"a": "A", "b": "B", "b2": "B"})
        self.assertEqual(two.version, "v")

    def test_a_picture_drawn_again_replaces_the_old_one(self):
        one = self.pack("1.tar", {"A": "a"}, {"a": b"old"})
        self.assertEqual(self.pack("2.tar", {"A": "a"}, {"a": b"new"}, one).read("a"), b"new")

    def test_an_unused_picture_stays_21_days_from_when_it_was_first_missed(self):
        pictures = {"a": dict(place="A", unused=None), "b": dict(place="B", unused="2026-12-03"), "c": dict(place="C", unused="2026-12-02"), "d": dict(place="D", unused="2026-12-02")}
        out = store.kept(pictures, {"A": "a2", "D": "d"}, TODAY)
        self.assertEqual({k: e["unused"] for k, e in out.items()}, {"a": "2026-12-24", "b": "2026-12-03", "d": None})

    def test_above_its_room_the_longest_unused_go_and_never_one_that_is_asked_for(self):
        old = self.pack("1.tar", dict(A="a", B="b", C="c"), {k: bytes(100) for k in "abc"})
        old.pictures["b"]["unused"], old.pictures["c"]["unused"] = "2026-12-20", "2026-12-10"
        wanted, drawn = dict(A="a", D="d"), dict(d=bytes(100))
        self.assertEqual(set(self.pack("2.tar", wanted, drawn, old, room=300).pictures), {"a", "b", "d"})
        self.assertEqual(set(self.pack("3.tar", wanted, drawn, old, room=50).pictures), {"a", "d"})

    def test_a_list_that_names_a_picture_the_tar_lacks_is_refused(self):
        def lose(tar, name, data=None, add=store.tarfile.TarFile.addfile):
            if name.name != "a.jpg":
                add(tar, name, data)
        with mock.patch.object(store.tarfile.TarFile, "addfile", lose):
            store.pack(self.dir / "1.tar", "v", {"A": "a"}, {"a": b"x"}, None, TODAY)
        self.assertRaises(ValueError, store.Archive, self.dir / "1.tar")


class Fetch(unittest.TestCase):
    ASSETS = [dict(name="share-pictures-20261224T010000Z.tar", state="uploaded", size=3, browser_download_url="https://files/1"),
              dict(name="share-pictures-20261224T030000Z.tar", state="starter", size=3, browser_download_url="https://files/3"),
              dict(name="share-pictures-20261224T020000Z.tar", state="uploaded", size=3, browser_download_url="https://files/2"),
              dict(name="z-other.tar", state="uploaded", size=3, browser_download_url="https://files/z")]

    def run_with(self, answers):
        asked = []

        def opened(request, timeout):
            asked.append(request)
            answer = answers(request.full_url)
            if isinstance(answer, Exception):
                raise answer
            return io.BytesIO(answer) if isinstance(answer, bytes) else answer
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(store.urllib.request, "urlopen", opened), mock.patch.object(store.time, "sleep"):
            path = store.fetch(tmp, "o/r", "secret")
            return path and (path.name, path.read_bytes()), asked

    def release(self, url, file=b"tar"):
        return json.dumps(dict(assets=self.ASSETS)).encode() if "api.github.com" in url else file

    def test_the_newest_whole_archive_is_taken_and_the_token_stays_with_the_api(self):
        got, asked = self.run_with(self.release)
        self.assertEqual(got, ("share-pictures-20261224T020000Z.tar", b"tar"))
        self.assertEqual([r.full_url for r in asked], ["https://api.github.com/repos/o/r/releases/tags/share-pictures", "https://files/2"])
        self.assertEqual([r.get_header("Authorization") for r in asked], ["Bearer secret", None])

    def test_no_release_is_an_empty_store_and_a_failing_network_is_not(self):
        wrong = lambda code: (lambda url: urllib.error.HTTPError(url, code, "", {}, None))
        self.assertEqual(self.run_with(wrong(404))[0], None)
        for answers in (wrong(500), wrong(403), lambda url: TimeoutError("late"), lambda url: self.release(url, b"ta")):
            self.assertRaises(OSError, self.run_with, answers)

    class Line(io.BytesIO):
        """A connection: `cut` ends it in the middle, by an exception or by silence with bytes still owed, as http.client does."""

        def __init__(self, data, cut=None):
            super().__init__(data)
            self.cut, self.length = cut, 0 if cut is None else 7

        def read1(self, n):
            part = super().read1(n)
            if not part and isinstance(self.cut, Exception):
                raise self.cut
            return part

    def test_a_connection_cut_in_the_middle_is_tried_again(self):
        for cut in (http.client.IncompleteRead(b"t", 2), "silence"):
            lines = [self.Line(b"t", cut), self.Line(b"tar")]
            got, asked = self.run_with(lambda url: self.release(url) if "api.github.com" in url else lines.pop(0))
            self.assertEqual((got, len(asked)), (("share-pictures-20261224T020000Z.tar", b"tar"), 3), cut)
            # cut every time: an OSError with the reason, after three tries
            with self.assertRaisesRegex(OSError, "IncompleteRead|7 bytes short"):
                self.run_with(lambda url: self.release(url) if "api.github.com" in url else self.Line(b"tar", cut))

    def test_a_line_that_is_slow_but_never_silent_ends_after_eight_minutes(self):
        now, opened = [0], []

        class Slow:
            __enter__ = lambda self: self
            __exit__ = lambda self, *a: None

            def read1(self, n):
                now[0] += 50
                return b"x"

        def answers(url):
            opened.append(url); now[0] += 20
            return self.release(url) if "api.github.com" in url else Slow()
        with mock.patch.object(store.time, "monotonic", lambda: now[0]), self.assertRaisesRegex(OSError, "not whole after 480 s"):
            self.run_with(answers)
        self.assertEqual(len(opened), 2, "and no second try")
        self.assertTrue(480 < now[0] <= 480 + 50, f"given up at {now[0]} s, the question to the API counted in")


HEAD = ('<html><head><meta property="og:image" content="{0}"/><meta name="twitter:image" content="{0}"/>'
        '<script type="application/ld+json">{{"@type":"WebPage","image":"{0}"}}</script></head><body>{1}</body></html>')


class Deploy(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.site = Path(self.tmp.name, "public")
        self.address = store.addresses(WIRE)
        for one, name in self.address.items():
            for page in store.pages(one, "-" in name):
                self.write(page, HEAD.format(self.category(one), one))
        self.write("static/neural/graph-data.json", json.dumps(WIRE))
        self.write("l-manifest.json", json.dumps(dict(v=1, names={"1": "é"})))
        self.wanted = store.keys(SCENE, "v")

    def write(self, name, text):
        (self.site / name).parent.mkdir(parents=True, exist_ok=True); (self.site / name).write_text(text, encoding="utf-8")

    def category(self, one):
        return f"https://bjjgraph.org/static/og/{one.split('/')[0].lower()}.jpg"

    def archive(self, wanted, version="v", picture=jpeg(), drop=()):
        path = Path(self.tmp.name, f"{store.PREFIX}{len(os.listdir(self.tmp.name))}.tar")
        store.pack(path, version, wanted, {key: picture for one, key in wanted.items() if one not in drop}, None, TODAY)
        return path

    def named_on(self, one):
        """Every picture address on the pages of a place."""
        return {a for page in store.pages(one, "-" in self.address[one]) for a in re.findall(r"https://bjjgraph\.org/static/og[^\"]*", (self.site / page).read_text())}

    def test_each_page_of_a_place_gets_its_picture_and_the_others_keep_their_category(self):
        placed, refused = deploy.place(self.site, store.Archive(self.archive(self.wanted, drop=("Positions/Mount",))), self.wanted, self.address)
        self.assertEqual(refused, [])
        self.assertEqual(set(placed), set(self.wanted) - {"Positions/Mount"})
        self.assertEqual(self.named_on("Positions/Mount"), {self.category("Positions/Mount")})
        for one, name in placed.items():
            self.assertEqual(self.named_on(one), {f"https://bjjgraph.org/static/og/{name}.jpg"}, one)
            self.assertTrue((self.site / f"static/og/{name}.jpg").is_file())
        self.assertEqual(len(set(placed.values())), len(placed), "no two places share an address")
        o = {n["id"]: n["o"] for n in WIRE["nodes"]}
        self.assertEqual([placed["Positions/Side-Control"], placed["Positions/Side-Control/Bottom"], placed["Transitions/Shrimp-Escape"]],
                         [f"{o['Positions/Side-Control']}-top", f"{o['Positions/Side-Control']}-bottom", str(o["Transitions/Shrimp-Escape"])])

    def test_the_pages_of_a_place(self):
        self.assertEqual(store.pages("Transitions/100%-Sweep", False), [f"Transitions/100-percent-Sweep{s}" for s in (".html", "/index.html", "/Attacker.html", "/Defender.html")])
        self.assertEqual(store.pages("Positions/Mount", True), ["Positions/Mount.html", "Positions/Mount/index.html", "Positions/Mount/Top.html"])
        self.assertEqual(store.pages("Positions/Mount/Bottom", True), ["Positions/Mount/Bottom.html"])

    def test_a_place_that_cannot_take_its_picture_whole_stays_as_it_was(self):
        (self.site / "Transitions/Upa-Escape/Defender.html").unlink()
        self.write("Positions/Mount/Top.html", HEAD.format("https://bjjgraph.org/static/og-image.png", ""))
        self.write("Positions/Half-Guard/Bottom.html", "<html><head></head><body>" + HEAD.format(self.category("Positions/x"), "") + "</body></html>")
        del self.address["Transitions/Shrimp-Escape"]
        placed, refused = deploy.place(self.site, store.Archive(self.archive(self.wanted)), self.wanted, self.address)
        out = {"Transitions/Upa-Escape", "Positions/Mount", "Positions/Half-Guard/Bottom", "Transitions/Shrimp-Escape"}
        self.assertEqual({r.split(":")[0] for r in refused}, out)
        self.assertEqual(set(self.wanted) - set(placed), out)
        self.assertIn(self.category("Transitions/x"), (self.site / "Transitions/Upa-Escape.html").read_text())
        self.assertIn(self.category("Positions/x"), (self.site / "Positions/Mount.html").read_text())
        self.assertIn("/static/og/transitions.jpg", (self.site / "Transitions/Shrimp-Escape.html").read_text())

    def test_a_bad_picture_is_refused_for_its_own_place_only(self):
        one, whole = "Transitions/Shrimp-Escape", {key: jpeg() for key in self.wanted.values()}
        for k, (bad, why) in enumerate(((jpeg(600, 315), "not 1200x630"), (b"", "no picture"), (b"<html>no</html>", "no picture"), (jpeg()[:6], "no picture"))):
            self.doCleanups(); self.setUp()
            path = Path(self.tmp.name, "bad.tar")
            store.pack(path, "v", self.wanted, {**whole, self.wanted[one]: bad}, None, TODAY)
            placed, refused = deploy.place(self.site, store.Archive(path), self.wanted, self.address)
            self.assertEqual(set(self.wanted) - set(placed), {one}, k)
            self.assertEqual(len(refused), 1); self.assertRegex(refused[0], f"^{one}: .*{why}")
            self.assertEqual(self.named_on(one), {self.category(one)})
            self.assertFalse((self.site / f"static/og/{self.address[one]}.jpg").exists())

    def test_shared_links_learn_the_top_of_a_position_and_a_technique_by_number(self):
        deploy.share_links(self.site, {"Positions/A": "12-top", "Positions/A/Bottom": "12-bottom", "Transitions/B": "7", "Positions/C/Bottom": "9-bottom"})
        self.assertEqual(json.loads((self.site / "l-manifest.json").read_text(encoding="utf-8")), dict(v=1, names={"1": "é"}, pictures={"12": "12-top", "7": "7"}))

    def test_every_short_count_is_a_warning_that_says_why(self):
        for found, why in ((("v", "v", 0, 1564), "nothing in it matches: a new layout"), (("old", "v", 0, 1564), "another version (old, this tree is v)"),
                           ((None, "v", 0, 1564), "no archive in reach"), (("v", "v", 1, 1564), "not caught up"), (("old", "v", 1563, 1564), "another version")):
            level, reason = store.outcome(*found)
            self.assertEqual(level, "warning", found); self.assertIn(why, reason)
        self.assertEqual([store.outcome(*a)[0] for a in (("v", "v", 1564, 1564), ("old", "v", 1564, 1564))], ["ok", "ok"])

    def step(self, archive):
        """The step as the deploys run it, on the small site: (exit code, its output, the deploy's summary)."""
        summary = Path(self.tmp.name, "summary.md"); summary.write_text("")
        r = subprocess.run([sys.executable, "-B", str(ROOT / "scripts/place_share_pictures.py"), "--site", str(self.site), "--archive", str(archive)],
                           capture_output=True, text=True, env={**os.environ, "GITHUB_STEP_SUMMARY": str(summary)})
        return r.returncode, r.stdout + r.stderr, summary.read_text()

    def test_the_step_itself_warns_and_never_stops_a_deploy(self):
        with tempfile.TemporaryDirectory() as tmp:
            now = store.version(Path(tmp))
        wanted, total = store.keys(SCENE, now), len(SCENE["places"])
        broken = Path(self.tmp.name, "broken.tar"); broken.write_bytes(b"not a tar")

        def odd(name, index):
            path = Path(self.tmp.name, name + ".tar")
            with tarfile.open(path, "w") as tar:
                data = json.dumps(index).encode(); info = tarfile.TarInfo("index.json"); info.size = len(data); tar.addfile(info, io.BytesIO(data))
            return path
        good = self.archive(wanted, now)
        for archive, wire, why in (
                (self.archive({p: k[::-1] for p, k in wanted.items()}, now), WIRE, "a new layout of the map"),
                (self.archive(store.keys(SCENE, "older"), "older"), WIRE, "another version (older"),
                (broken, WIRE, "the archive could not be read: "), (odd("list", [1]), WIRE, "the archive could not be read: TypeError"),
                (odd("null", dict(version=now, pictures=None)), WIRE, "the archive could not be read: TypeError"), (odd("bare", {}), WIRE, "the archive could not be read: KeyError"),
                (good, refused_map(), "could not be laid out for the pictures: Error: Positions/Demi-Guard: its gi move Transitions/Lapel-Clear-from-Demi-Guard has no success rate")):
            self.write("static/neural/graph-data.json", json.dumps(wire))
            code, said, summary = self.step(archive)
            self.assertEqual(code, 0, said)
            self.assertIn("::warning", said); self.assertNotIn("::error", said); self.assertIn(why, said)
            self.assertTrue(summary.startswith(f"**0 of {total} places have their own share picture**: "), summary); self.assertIn(why, summary)
            self.assertEqual(self.named_on("Positions/Mount"), {self.category("Positions/Mount")})
            self.assertEqual(json.loads((self.site / "l-manifest.json").read_text())["pictures"], {})
        # a site without its map is a broken build, not a missing picture
        self.write("static/neural/graph-data.json", json.dumps(dict(nodes=[], links=[])))
        self.assertEqual(self.step(good)[0], 1)
        # and what a deploy normally does
        self.write("static/neural/graph-data.json", json.dumps(WIRE))
        code, said, summary = self.step(good)
        self.assertEqual(code, 0, said)
        self.assertTrue(summary.startswith(f"**{len(wanted)} of {total} places have their own share picture**: "), summary)
        self.assertEqual(self.named_on("Positions/Mount"), {f"https://bjjgraph.org/static/og/{self.address['Positions/Mount']}.jpg"})


class Drawing(unittest.TestCase):
    """What the drawing run decides (pack_share_pictures.py), with a stand-in for the painter, which needs cairo."""

    def run_it(self, *args, old=None, problems=(), lose=0, fetch=None, empty=False):
        """(what it said or raised, the archives it wrote, the step's outputs, how many places it painted)"""
        painted = []

        def drawn(wire, folder, places):
            for p in places[lose:]:
                painted.append(p); yield p, None, f"new {p}".encode()
        painter = types.SimpleNamespace(WIRE=self.dir / "wire.json", begin=lambda scene: None, drawn=drawn, check=lambda wire, folder: (list(problems), "all looked at"))

        class Pool:
            __init__ = lambda self, *a: None
            __enter__ = lambda self: self
            __exit__ = lambda self, *a: None
            imap_unordered = staticmethod(map)
        sys.modules.pop("pack_share_pictures", None)
        with mock.patch.dict(sys.modules, render_share_pictures=painter):
            run = importlib.import_module("pack_share_pictures")
        out, outputs, said = self.dir / "out", self.dir / "outputs", io.StringIO()
        shutil.rmtree(out, ignore_errors=True); outputs.write_text("")
        with mock.patch.multiple(run, Pool=Pool, version=lambda folder: "v", fetch=fetch or (lambda folder: old), keys=(lambda *a: {}) if empty else store.keys), contextlib.redirect_stdout(said), \
                mock.patch.object(sys, "argv", ["pack", "--out", str(out), *args]), mock.patch.dict(os.environ, GITHUB_OUTPUT=str(outputs)):
            try:
                run.main()
            except (SystemExit, OSError, RuntimeError) as e:
                print(f"raised {e}")
        return said.getvalue(), sorted(out.iterdir()) if out.is_dir() else [], outputs.read_text(), len(painted)

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup); self.dir = Path(self.tmp.name)
        (self.dir / "wire.json").write_text(json.dumps(WIRE))
        self.wanted = store.keys(SCENE, "v")

    def stored(self, but=()):
        path = self.dir / f"{store.PREFIX}20260101T000000Z.tar"
        store.pack(path, "v", self.wanted, {key: f"old {p}".encode() for p, key in self.wanted.items() if p not in but}, None, TODAY)
        return path

    def test_an_empty_store_draws_everything_and_hands_over_one_archive(self):
        said, archives, outputs, painted = self.run_it()
        self.assertEqual((len(archives), painted), (1, len(self.wanted)), said)
        self.assertEqual(outputs, f"archive={archives[0].name}\n")
        self.assertRegex(archives[0].name, r"^share-pictures-\d{8}T\d{6}Z\.tar$")
        self.assertEqual(set(store.Archive(archives[0]).pictures), set(self.wanted.values()))

    def test_only_what_is_missing_is_drawn_and_nothing_missing_hands_over_nothing(self):
        said, archives, _, painted = self.run_it(old=self.stored(but=("Positions/Mount",)))
        got = store.Archive(archives[0])
        self.assertEqual((painted, got.read(self.wanted["Positions/Mount"])), (1, b"new Positions/Mount"))
        self.assertEqual(got.read(self.wanted["Positions/Mount/Bottom"]), b"old Positions/Mount/Bottom")
        self.assertEqual(self.run_it(old=self.stored())[1:], ([], "", 0))
        self.assertEqual(self.run_it("--all", old=self.stored())[3], len(self.wanted))

    def test_a_fault_a_lost_picture_or_a_store_out_of_reach_hands_over_nothing(self):
        def down(folder):
            raise OSError("no network")
        said, archives, outputs, painted = self.run_it(problems=["Positions/Mount: no name"])
        self.assertEqual((archives, outputs, painted), ([], "", 0)); self.assertIn("nothing drawn: Positions/Mount: no name", said)
        said, archives, outputs, _ = self.run_it(lose=1)
        self.assertEqual((archives, outputs), ([], "")); self.assertIn(f"pictures of {len(self.wanted)}", said)
        said, archives, outputs, painted = self.run_it(fetch=down)
        self.assertEqual((archives, outputs, painted), ([], "", 0)); self.assertIn("no network", said)

    def test_a_map_it_cannot_read_or_that_holds_no_place_turns_this_run_red(self):
        for wire, why in ((refused_map(), "Transitions/Lapel-Clear-from-Demi-Guard has no success rate"), (None, "the map holds no place")):
            (self.dir / "wire.json").write_text(json.dumps(wire or WIRE))
            said, archives, outputs, painted = self.run_it(empty=wire is None)
            self.assertEqual((archives, outputs, painted), ([], "", 0)); self.assertIn("raised", said); self.assertIn(why, said)


class Workflows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.all = {p.name: yaml.safe_load(p.read_text()) for p in (ROOT / ".github/workflows").glob("*.y*ml")}
        cls.draws = cls.all["share-pictures.yml"]

    def test_only_the_upload_writes_and_it_runs_nothing_of_ours(self):
        self.assertEqual(self.draws["permissions"], {"contents": "read"})
        jobs = self.draws["jobs"]
        self.assertEqual({name for name, job in jobs.items() if "write" in str(job.get("permissions"))}, {"upload"})
        self.assertEqual(jobs["upload"]["permissions"], {"contents": "write"})
        self.assertEqual([s["uses"].split("@")[0] for s in jobs["upload"]["steps"] if "uses" in s], ["actions/download-artifact"])
        runs = "\n".join(s.get("run", "") for s in jobs["upload"]["steps"])
        self.assertNotRegex(runs, r"python|node|npm|scripts/|git clone|checkout|\bbash\b|\bsh\b|\$\{\{")
        self.assertRegex(runs, r"release create share-pictures --prerelease")
        self.assertIn(".[2:][]", runs, "the last two archives stay")
        checkout = next(s for s in jobs["draw"]["steps"] if s.get("uses", "").startswith("actions/checkout@"))
        self.assertIs(checkout["with"]["persist-credentials"], False)

    def test_one_run_at_a_time_and_none_is_cut_off(self):
        self.assertEqual(self.draws["concurrency"], {"group": "share-pictures", "cancel-in-progress": False})

    def test_a_push_that_touches_the_map_or_the_drawing_starts_it(self):
        on = self.draws[True]                                     # YAML reads the bare word `on` as true
        self.assertEqual(on["push"]["branches"], ["dev"])
        globs = [re.compile(re.escape(p).replace(r"\*\*", ".*") + "$") for p in on["push"]["paths"]]
        makes_the_map = ["graph.json", "node_ordinals.json", "source/quartz/static/globalGraphLayout.json", "content/Positions/Mount.json", "scripts/regenerate_neural_data.py", "neural/src/app.src.jsx"]
        for name in [*makes_the_map, *store.DRAWING, "scripts/_share_pictures.py", "tests/_knowledge_profile_harness.mjs", ".github/workflows/share-pictures.yml"]:
            self.assertTrue((ROOT / name).is_file(), name)
            self.assertTrue(any(g.match(name) for g in globs), f"{name} changes the pictures and starts no run")

    def test_both_deploys_run_the_step_alike_and_a_pull_request_does_not(self):
        steps = {name: [s for job in w["jobs"].values() for s in job.get("steps", []) if "place_share_pictures" in str(s.get("run"))] for name, w in self.all.items()}
        self.assertEqual({name for name, found in steps.items() if found}, {"deploy.yaml", "deploy-dev.yaml"})
        for name in ("deploy.yaml", "deploy-dev.yaml"):
            self.assertEqual(steps[name], [{"name": "Give each place its own share picture", "env": {"GH_TOKEN": "${{ github.token }}"}, "run": "python3 scripts/place_share_pictures.py"}], name)


# MUTANTS (24 December 2026), each on a copy of its own and red in the class named; all of them die.
#   Layout, _share_layout.py: the name rule off; orbs of the margin forgotten; an orb under the words; names on other words; names off
#     the picture; a line that ends on the neighbour's orb; a line over another orb; a line over a name; a far name without a line;
#     the likeliest get no first turn; a stronger orb it covers is no rival. In `faults`: each of its eight findings switched off.
#     `missing`: an equal may not stand in, the start counts. `verdict`: an empty map, a place not reached, a fault, half the places
#     short of a likeliest, each let through.
#   Scene, render_share_pictures.mjs: every technique starts from Top; an origin that is not on the map is guessed; no gi hand.
#   Keys: no name, colour, strength, spot, other seat or version in the key; spots of the whole map; last digits; a key for a place that
#     lights nothing. Version: frames or files left out; last digits; no frames accepted.
#   Archives: the day renewed at every run; 20 days; asked for again keeps its mark; an asked-for one goes for room; the newest unused
#     go first; the old picture wins over the one just drawn; a list that names what the tar lacks.
#   Fetch: half an upload; the oldest; the token sent with the file; a short file; any answer, or a dead network, read as an empty store;
#     a cut connection that ends it, or passes for whole; no second try; no limit on the whole; a slow line tried again; the API's own
#     time not counted in.
#   Deploy: only the first address; an address in the body; "%" kept; the folder page forgotten; the seats swapped; red again when
#     nothing matches; an older or no archive without its own reason; any size; a picture of 0 bytes, an odd index or a refused map that
#     stops the deploy; a bad picture left in the site; a missing page skipped; a place without a number; a Bottom for a shared link;
#     the shared links not told; no summary, one without the count first or without the reason; no map let through.
#   Drawing, pack_share_pictures.py: everything drawn each time; nothing missing and still an archive; `--all` ignored; drawn in spite of a
#     fault; a lost picture let through; the step's output written before the archive is whole; a map without places let through; a
#     refused map skipped.
#   Workflows: the drawing may write; the upload checks us out; one archive kept; runs cancel each other; neural/src starts no run; a
#     real release; the preview without the step.

if __name__ == "__main__":
    unittest.main(warnings="ignore")
