"""The video item: the twelve real templates, the gate's source half, and its built half on a small built tree.

The templates are rendered from their own text (the film-study markup and the visible film-study section,
cut at their own markers) through the generator's own Jinja environment, so a template that emits a dateless
item, or that drops a clip from the visible section, is red here. The built tree is assembled from those
renders: one page per template, as `X.html` and as `X/index.html` with one canonical address, which is the
shape the real build serves (a page counted once, not twice).

Mutants, each red at a named test from a green control (the archive entry for v1.416.0 lists the runs):
  (1) delete one clip's date                         -> test_source_a_new_dateless_entry_fails
  (2) the old template on one of the twelve, all     -> test_templates_emit_dated_items_only,
      three lines back (the list's `if`, the loop over  test_built_tree_from_the_templates_passes
      every clip, the date's own `if`), one date deleted
  Not a gap: the date's own `if` put back ALONE survives, and must: the loop holds dated clips only, so
  the rendered bytes are the same (an equivalent mutant).
  (3) one id, two different dates                    -> test_source_one_id_two_dates_fails
  (4) the built item list emptied                    -> test_built_floor_fails_when_items_go_missing
  (5) the pass dates a robot-check page              -> tests/enrich_clip_dates_test.py
"""
import contextlib
import io
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "scripts"))
import check_video_items as gate  # noqa: E402
import regenerate_md_from_json as generator  # noqa: E402

DATE = "2019-11-27T15:03:06-08:00"
LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)
TEMPLATES = sorted(p for p in (REPO / "templates").rglob("*.md.jinja2") if "VideoObject" in p.read_text(encoding="utf-8"))


def film_slices(text):
    """The markup block and the visible section of one template, cut at the template's own markers."""
    start = text.index("{# --- Film study clips")
    markup_end = text.index("</script>\n{% endif %}", start) + len("</script>\n{% endif %}")
    section = text.index('{% if film_clips %}\n<section id="film-study"')
    section_end = text.index("</section>\n{% endif %}", section) + len("</section>\n{% endif %}")
    return text[start:markup_end] + "\n" + text[section:section_end]


def render(path, clips):
    holder = {"clips": clips, "name": "Example"}
    context = {"position_name": "Example", "name": "Example", "clips": clips, "data": holder,
               "top": holder, "bottom": holder, "attacker": holder, "defender": holder}
    return generator._JINJA_ENV.from_string(film_slices(path.read_text(encoding="utf-8"))).render(**context)


def three(dated=(True, False, True)):
    out = []
    for i, has in enumerate(dated):
        clip = {"id": f"clip{i}aaaaaa"[:11], "title": f"Clip {i}", "duration": 90, "vertical": False}
        if has:
            clip["upload_date"] = DATE
        out.append(clip)
    return out


def quiet(fn, *args, **kw):
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        return fn(*args, **kw)


class Templates(unittest.TestCase):
    def test_there_are_twelve(self):
        self.assertEqual(len(TEMPLATES), 12, [p.name for p in TEMPLATES])

    def test_templates_emit_dated_items_only(self):
        for path in TEMPLATES:
            with self.subTest(template=str(path.relative_to(REPO))):
                out = render(path, three())
                blocks = LD.findall(out)
                self.assertEqual(len(blocks), 1)
                items = json.loads(blocks[0])["itemListElement"]
                self.assertEqual([i["position"] for i in items], [1, 2], "position counts emitted items")
                self.assertEqual([i["name"] for i in items], ["Clip 0", "Clip 2"])
                for item in items:
                    self.assertEqual(item["uploadDate"], DATE)
                    self.assertTrue(item["thumbnailUrl"].startswith("https://i.ytimg.com/vi/"))
                self.assertEqual(out.count('<div class="film-clip'), 3, "the visible section keeps every clip")

    def test_no_dated_clip_emits_no_block_and_keeps_the_section(self):
        for path in TEMPLATES:
            with self.subTest(template=str(path.relative_to(REPO))):
                out = render(path, three((False, False, False)))
                self.assertNotIn("application/ld+json", out)
                self.assertNotIn("VideoObject", out)
                self.assertEqual(out.count('<div class="film-clip'), 3)

    def test_all_dated_emit_every_item(self):
        for path in TEMPLATES:
            with self.subTest(template=str(path.relative_to(REPO))):
                items = json.loads(LD.findall(render(path, three((True, True, True))))[0])["itemListElement"]
                self.assertEqual([i["position"] for i in items], [1, 2, 3])


class BuiltTree(unittest.TestCase):
    """A small built tree, assembled from the real templates' renders."""

    def assemble(self, root, clips_by_page):
        for n, (path, clips) in enumerate(clips_by_page):
            body = render(path, clips)
            slug = f"Family{n}/Page{n}"
            html = (f'<html><head><link rel="canonical" href="https://example.org/{slug}"/></head>'
                    f"<body><article>{body}</article></body></html>")
            for rel in (f"{slug}.html", f"{slug}/index.html"):
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(html, encoding="utf-8")
        (root / "index.html").write_text("<html><body>home</body></html>", encoding="utf-8")

    def check(self, root, floor):
        return quiet(gate.check_built, root, floor)

    def test_built_tree_from_the_templates_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(p, three()) for p in TEMPLATES])
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                findings = gate.check_built(root, 24)
            self.assertEqual(findings, [])
            # 12 pages of 2 items, each page served as two files: counted once per page
            self.assertIn("48 item copies); 24 items on 12 pages (floor 24)", out.getvalue())

    def test_built_item_without_its_date_is_named(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(TEMPLATES[0], three((True, True, True)))])
            page = root / "Family0/Page0.html"
            page.write_text(page.read_text(encoding="utf-8").replace(f',\n      "uploadDate": "{DATE}"', "", 1),
                            encoding="utf-8")
            findings = self.check(root, 1)
            self.assertEqual(len(findings), 1, findings)
            self.assertRegex(findings[0], r"^Family0/Page0\.html: video item 1 \(https://www\.youtube\.com/watch\?v=clip0aaaaaa\) lacks uploadDate$")

    def test_built_item_without_name_or_thumbnail_is_named(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(TEMPLATES[0], three((True, True, True)))])
            page = root / "Family0/Page0.html"
            text = re.sub(r'"thumbnailUrl": "[^"]*",', "", page.read_text(encoding="utf-8"), count=1)
            page.write_text(text.replace('"name": "Clip 1",', '"name": "",', 1), encoding="utf-8")
            findings = self.check(root, 1)
            self.assertEqual(len(findings), 2, findings)
            self.assertIn("lacks thumbnailUrl", findings[0])
            self.assertIn("lacks name", findings[1])

    def test_built_date_of_another_form_is_named(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(TEMPLATES[0], three((True, True, True)))])
            page = root / "Family0/Page0/index.html"
            page.write_text(page.read_text(encoding="utf-8").replace(DATE, "2019-11-27", 1), encoding="utf-8")
            findings = self.check(root, 1)
            self.assertEqual(len(findings), 1, findings)
            self.assertIn("lacks uploadDate '2019-11-27'", findings[0])

    def test_a_block_that_does_not_parse_is_a_finding(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(TEMPLATES[0], three((True, True, True)))])
            page = root / "Family0/Page0.html"
            page.write_text(page.read_text(encoding="utf-8").replace('"@type": "ItemList",', '"@type": "ItemList"', 1),
                            encoding="utf-8")
            findings = self.check(root, 1)
            self.assertEqual(findings, ["Family0/Page0.html: a JSON-LD block that mentions VideoObject does not parse"])

    def test_an_empty_film_study_list_is_a_finding(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(TEMPLATES[0], three((True, True, True)))])
            empty = ('<script type="application/ld+json">{"@context": "https://schema.org", "@type": "ItemList", '
                     '"name": "Example — Film Study", "itemListElement": []}</script>')
            (root / "Empty.html").write_text(f"<html><body>{empty}</body></html>", encoding="utf-8")
            findings = self.check(root, 1)
            self.assertEqual(findings, ["Empty.html: the film-study ItemList 'Example — Film Study' holds no item"])

    def test_built_floor_fails_when_items_go_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(p, three()) for p in TEMPLATES[:3]])
            self.assertEqual(self.check(root, 6), [])
            findings = self.check(root, 7)
            self.assertEqual(len(findings), 1)
            self.assertTrue(findings[0].startswith("6 video items on 3 pages, under the floor of 7"), findings)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assemble(root, [(p, three((False, False, False))) for p in TEMPLATES])
            findings = self.check(root, 1)
            self.assertTrue(findings and findings[0].startswith("0 video items on 0 pages"), findings)

    def test_an_empty_tree_is_not_a_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            findings = self.check(Path(tmp), 1)
            self.assertTrue(any("no built page was read" in f for f in findings), findings)


class Source(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.content = root / "content"
        self.templates = root / "templates"
        shutil.copytree(REPO / "templates", self.templates, ignore=shutil.ignore_patterns("*.jinja2", "*.md"))
        (self.content / "Positions").mkdir(parents=True)
        (self.content / "Transitions").mkdir(parents=True)
        self.files = {
            "Positions/A.json": {"name": "A", "top": {"clips": [{"id": "aaaaaaaaaaa", "upload_date": DATE, "title": "A"}]},
                                 "clips": [{"id": "bbbbbbbbbbb", "upload_date": "2012-01-02T03:04:05+00:00", "title": "B"}]},
            "Transitions/T.json": {"name": "T", "attacker": {"clips": [{"id": "aaaaaaaaaaa", "upload_date": DATE, "title": "A"}]},
                                   "defender": {"escape_clips": [{"escape": "Frame", "clips": [
                                       {"id": "ccccccccccc", "upload_date": DATE, "title": "C"}]}]}},
        }
        self.write()
        self.baseline = root / "baseline.json"
        self.baseline.write_text(json.dumps({"note": "test", "source": {"undated_entries": 0, "undated_ids": []},
                                             "built": {"floor": 10}}), encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def write(self):
        for rel, data in self.files.items():
            (self.content / rel).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

    def check(self):
        return quiet(gate.check_source, self.content, self.templates, gate.load_baseline(self.baseline))

    def main(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = gate.main(["--content", str(self.content), "--templates", str(self.templates),
                              "--baseline", str(self.baseline), *args])
        return code, out.getvalue() + err.getvalue()

    def test_source_green_control(self):
        self.assertEqual(self.check(), [])
        code, out = self.main()
        self.assertEqual(code, 0, out)
        self.assertIn("2 content files, 4 clip entries, 3 distinct videos; 4 entries dated, 0 without a date "
                      "(baseline 0); 7 schemas hold the stored form", out)

    def test_source_a_new_dateless_entry_fails(self):
        del self.files["Transitions/T.json"]["defender"]["escape_clips"][0]["clips"][0]["upload_date"]
        self.write()
        findings = self.check()
        self.assertEqual(len(findings), 1, findings)
        self.assertIn("1 clip entries carry no upload_date (1 ids); the baseline holds 0", findings[0])
        self.assertIn("New without a date: ccccccccccc", findings[0])

    def test_source_a_fall_fails_until_accepted(self):
        del self.files["Positions/A.json"]["clips"][0]["upload_date"]
        self.write()
        self.assertEqual(self.main("--accept", "--reason", "the host gives none")[0], 0)
        self.assertEqual(self.check(), [])
        stored = json.loads(self.baseline.read_text(encoding="utf-8"))
        self.assertEqual((stored["source"]["undated_entries"], stored["source"]["undated_ids"]), (1, ["bbbbbbbbbbb"]))
        self.assertEqual(stored["built"], {"floor": 10}, "--accept never moves the floor")
        self.files["Positions/A.json"]["clips"][0]["upload_date"] = DATE
        self.write()
        findings = self.check()
        self.assertEqual(len(findings), 1)
        self.assertIn("no longer dateless: bbbbbbbbbbb", findings[0])

    def test_source_one_id_two_dates_fails(self):
        self.files["Transitions/T.json"]["attacker"]["clips"][0]["upload_date"] = "2019-11-28T15:03:06-08:00"
        self.write()
        findings = self.check()
        self.assertEqual(len(findings), 1, findings)
        self.assertTrue(findings[0].startswith("aaaaaaaaaaa: one video carries 2 different dates"), findings)

    def test_source_bad_form_and_bounds_fail(self):
        for value, why in (("2019-11-27", "bad-form"), ("2099-01-01T00:00:00+00:00", "future"),
                           ("2004-01-01T00:00:00+00:00", "too-early")):
            with self.subTest(value=value):
                self.files["Positions/A.json"]["clips"][0]["upload_date"] = value
                self.write()
                findings = self.check()
                self.assertEqual(len(findings), 1, findings)
                self.assertIn(f"bbbbbbbbbbb upload_date {value!r} refused ({why})", findings[0])

    def test_source_a_looser_schema_fails(self):
        schema = self.templates / "Principles.json"
        text = schema.read_text(encoding="utf-8")
        loose = text.replace(gate.UPLOAD_DATE_PATTERN.replace("\\", "\\\\"), "^\\\\d{4}-\\\\d{2}-\\\\d{2}", 1)
        self.assertNotEqual(loose, text)
        schema.write_text(loose, encoding="utf-8")
        findings = self.check()
        self.assertEqual(len(findings), 1, findings)
        self.assertTrue(findings[0].startswith("templates/Principles.json: upload_date pattern"), findings)

    def test_source_nothing_read_is_not_a_pass(self):
        for rel in self.files:
            (self.content / rel).unlink()
        findings = self.check()
        self.assertTrue(any("no clip entry was found" in f for f in findings), findings)

    def test_a_baseline_moves_only_with_a_reason(self):
        before = self.baseline.read_text(encoding="utf-8")
        with self.assertRaises(SystemExit):
            quiet(gate.main, ["--baseline", str(self.baseline), "--set-floor", "5"])
        with self.assertRaises(SystemExit):
            quiet(gate.main, ["--baseline", str(self.baseline), "--accept", "--reason", "  "])
        self.assertEqual(self.baseline.read_text(encoding="utf-8"), before)
        self.assertEqual(self.main("--set-floor", "5", "--reason", "fewer clips")[0], 0)
        stored = json.loads(self.baseline.read_text(encoding="utf-8"))
        self.assertEqual((stored["built"]["floor"], stored["built"]["reason"]), (5, "fewer clips"))
        self.assertEqual(stored["source"], {"undated_entries": 0, "undated_ids": []}, "--set-floor never moves the source")


class Wiring(unittest.TestCase):
    """The gate is where the runner reads it: the npm scripts, ci-validate (which `npm run ci:validate` replays step by
    step, scripts/ci-local.sh), e2e-full and both deploys (scripts/check_build_chains.py holds their order)."""

    def test_npm_scripts(self):
        scripts = json.loads((REPO / "package.json").read_text(encoding="utf-8"))["scripts"]
        self.assertEqual(scripts["validate:video-items"], "python3 scripts/check_video_items.py")
        self.assertEqual(scripts["validate:video-items:built"], "python3 scripts/check_video_items.py --built")

    def test_every_runner_names_it(self):
        expect = {".github/workflows/ci-validate.yml": "npm run validate:video-items",
                  ".github/workflows/e2e-full.yml": "npm run validate:video-items:built",
                  ".github/workflows/deploy.yaml": "python3 scripts/check_video_items.py --built",
                  ".github/workflows/deploy-dev.yaml": "python3 scripts/check_video_items.py --built"}
        for rel, needle in expect.items():
            text = (REPO / rel).read_text(encoding="utf-8")
            lines = [line for line in text.splitlines() if needle in line and not line.lstrip().startswith("#")]
            self.assertEqual(len(lines), 1, f"{rel}: {needle!r} must run exactly once, found {len(lines)}")

    def test_the_committed_baseline_loads_with_its_floor(self):
        stored = gate.load_baseline(gate.BASELINE)
        self.assertEqual(stored["built"]["floor"], 4400)


if __name__ == "__main__":
    unittest.main(verbosity=1)
