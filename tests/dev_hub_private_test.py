"""scripts/check_dev_hub_private.py: each of its claims turned red by its own mutant, on a fixture tree (SCREENS1).

    python3 -B tests/dev_hub_private_test.py -v      # also run by tests/dev_hub_private_py.test.mjs in test:units

A clean fixture (pages, the public surfaces, an app bundle, a hub with noindex, robots disallowing /dev/, a payload
walk that leaves dev/ out) must pass with zero problems; then ONE mutation at a time must produce a problem that NAMES
its offender. The source half gets its own fixture (app inputs, hub pages, the gallery) and its own mutants. Each kill prints `[dev-hub] RED <mutant>`, and the wrapper counts the kills.
"""
from __future__ import annotations

import importlib.util
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("check_dev_hub_private", ROOT / "scripts/check_dev_hub_private.py")
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)

PAGES = 12
NOINDEX = '<meta name="robots" content="noindex,nofollow" />'


def walk_without_dev(public: Path):
    return [p for p in public.rglob("*.html") if public / "dev" not in p.parents]


def build(tmp: Path) -> Path:
    pub = tmp / "public"
    for i in range(PAGES):
        f = pub / "Positions" / f"P{i}.html"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(f'<html><body><a href="/Positions/P{(i + 1) % PAGES}">next</a> <a href="https://dev.bjjgraph.pages.dev">preview</a></body></html>')
    (pub / "sitemap.xml").write_text("<urlset><url><loc>https://bjjgraph.org/Positions/P0</loc></url></urlset>")
    (pub / "sitemap-index.xml").write_text("<sitemapindex><sitemap><loc>https://bjjgraph.org/sitemap-positions.xml</loc></sitemap></sitemapindex>")
    (pub / "sitemap-positions.xml").write_text("<urlset><url><loc>https://bjjgraph.org/Positions/P0</loc></url></urlset>")
    (pub / "llms.txt").write_text("# BJJ Graph\n- [Positions](https://bjjgraph.org/Positions)\n")
    (pub / "l.html").write_text("<html><body>shared list</body></html>")
    (pub / "robots.txt").write_text("User-agent: *\nDisallow: /dev/\nDisallow: /l/\nAllow: /\n")
    (pub / "_redirects").write_text("/old /Positions/P0 301\n/dev/old /dev/ 301\n")
    md = pub / "markdown"
    for i in range(PAGES):
        (md / f"P{i}.md").parent.mkdir(parents=True, exist_ok=True)
        (md / f"P{i}.md").write_text(f"# P{i}\n\nSource: https://bjjgraph.org/Positions/P{i}\nVerified on https://dev.bjjgraph.pages.dev too.\n")
    app = pub / "static/neural/app"
    app.mkdir(parents=True)
    (app / "neural.js").write_text('var a="/static/neural/x";fetch("/graph-data.json");var b="dev";')
    dev = pub / "dev"
    for sub in ("", "sounds/", "every-screen/"):
        (dev / sub).mkdir(parents=True, exist_ok=True)
        (dev / sub / "index.html").write_text(f"<html><head>{NOINDEX}<title>Hub page {sub or 'home'}</title></head><body>From one control</body></html>")
    fwd = tmp / "forward"
    fwd.mkdir()
    (fwd / "index.html").write_text(f"<html><head>{NOINDEX}<title>Forward Libraries | BJJGraph</title></head></html>")
    return pub


class Fixture(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="devhub-"))
        self.pub = build(self.tmp)
        gate.problems.clear()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_gate(self, walk=walk_without_dev):
        gate.problems.clear()
        gate.check_built(self.pub, min_pages=PAGES, payload_walk=walk, forward=self.tmp / "forward")
        return list(gate.problems)

    def red(self, name: str, needle: str, walk=walk_without_dev):
        got = self.run_gate(walk)
        self.assertTrue(got, f"{name}: the gate passed")
        self.assertTrue(any(needle in p for p in got), f"{name}: no problem names {needle!r}: {got}")
        print(f"[dev-hub] RED {name}: {got[0][:120]}")

    def test_clean_fixture_passes(self):
        self.assertEqual(self.run_gate(), [])

    def test_page_links_hub(self):
        (self.pub / "Positions/P3.html").write_text('<a href="/dev/">the hub</a>')
        self.red("a page links /dev/", "Positions/P3.html:1")

    def test_absolute_link(self):
        (self.pub / "Positions/P4.html").write_text("<a href='https://bjjgraph.org/dev'>hub</a>")
        self.red("a page links https://bjjgraph.org/dev", "Positions/P4.html:1")

    def test_sitemap_lists_hub(self):
        (self.pub / "sitemap.xml").write_text("<urlset><url><loc>https://bjjgraph.org/dev/</loc></url></urlset>")
        self.red("the sitemap lists /dev/", "sitemap.xml:1")

    def test_sitemap_family_file_lists_hub(self):
        (self.pub / "sitemap-positions.xml").write_text("<urlset><url><loc>https://bjjgraph.org/dev/</loc></url></urlset>")
        self.red("one of the index's files lists /dev/", "sitemap-positions.xml:1")

    def test_sitemap_index_names_hub(self):
        (self.pub / "sitemap-index.xml").write_text("<sitemapindex><sitemap><loc>https://bjjgraph.org/dev/sitemap.xml</loc></sitemap></sitemapindex>")
        self.red("the sitemap index names a file under /dev/", "sitemap-index.xml:1")

    def test_sitemap_index_missing(self):
        (self.pub / "sitemap-index.xml").unlink()
        self.red("no sitemap index", "NOT SCANNED sitemap-index.xml")

    def test_llms_lists_hub(self):
        (self.pub / "llms.txt").write_text("# BJJ Graph\n- [Dev](/dev/every-screen/)\n")
        self.red("llms.txt links /dev", "llms.txt:2")

    def test_share_page_links_hub(self):
        (self.pub / "l.html").write_text('<html><body><a href="/dev/screens/">x</a></body></html>')
        self.red("the share page links /dev", "l.html:1")

    def test_mirror_links_hub(self):
        (self.pub / "markdown/P2.md").write_text("# P2\n\nSee [the hub](/dev/).\n")
        self.red("the agent-discovery mirror links /dev", "markdown/P2.md:3")

    def test_redirect_to_hub(self):
        (self.pub / "_redirects").write_text("/old /Positions/P0 301\n/secret /dev/every-screen/ 302\n")
        self.red("a redirect sends a visitor to /dev", "_redirects:2")

    def test_app_links_hub(self):
        (self.pub / "static/neural/app/neural.js").write_text('location.href="/dev/every-screen/"')
        self.red("the app links /dev", "static/neural/app/neural.js:1")

    def test_hub_text_in_app(self):
        (self.pub / "static/neural/app/chunk.js").write_text('var t="From one control"')
        self.red("the hub's text is in the app", "hub text in the app")

    def test_payload_walk_counts_hub(self):
        self.red("the payload budget walks dev/", "the payload budget counts the hub",
                 walk=lambda pub: list(pub.rglob("*.html")))

    def test_robots_without_disallow(self):
        (self.pub / "robots.txt").write_text("User-agent: *\nDisallow: /l/\nAllow: /\n")
        self.red("robots.txt stops disallowing /dev/", "robots.txt")

    def test_robots_disallow_in_another_group(self):
        (self.pub / "robots.txt").write_text("User-agent: GPTBot\nDisallow: /dev/\n\nUser-agent: *\nAllow: /\n")
        self.red("robots disallows /dev/ for one agent only", "robots.txt")

    def test_hub_page_without_noindex(self):
        (self.pub / "dev/sounds/index.html").write_text("<html><head><title>Sounds</title></head></html>")
        self.red("a hub page loses noindex", "dev/sounds/index.html")

    def test_zero_pages_is_not_clean(self):
        shutil.rmtree(self.pub / "Positions")
        self.red("a tree with no pages", "NOT SCANNED built pages")

    def test_no_app_is_not_clean(self):
        shutil.rmtree(self.pub / "static")
        self.red("a tree with no app bundle", "NOT SCANNED static/neural/")


def build_source(tmp: Path):
    """A source tree: 12 app inputs, two hub pages with noindex, a gallery of two named pictures."""
    root = tmp / "repo"
    app = root / "neural/src"
    app.mkdir(parents=True)
    inputs = []
    for i in range(12):
        f = app / f"m{i}.src.js"
        f.write_text(f'// the /dev sound lab reads this comment, and so may forward/sounds: comments never ship\nconst u{i} = "/static/neural/x{i}";\n')
        inputs.append(f)
    fwd = root / "forward"
    (fwd / "every-screen/shots").mkdir(parents=True)
    (fwd / "index.html").write_text(f"<html><head>{NOINDEX}</head></html>")
    (fwd / "every-screen/index.html").write_text(f"<html><head>{NOINDEX}</head></html>")
    for n in ("a.phone.webp", "a.desktop.webp"):
        (fwd / "every-screen/shots" / n).write_bytes(b"x" * 1000)
    (fwd / "every-screen/manifest.json").write_text('{"rows": [{"id": "a", "shots": {"phone": {"file": "shots/a.phone.webp"}, "desktop": {"file": "shots/a.desktop.webp"}}}]}')
    return root, fwd, inputs


class Source(unittest.TestCase):
    """The source half (no build): the app's inputs, the hub's noindex, the gallery's budget and its named pictures."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="devhub-src-"))
        self.root, self.fwd, self.inputs = build_source(self.tmp)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_gate(self, budget=10_000):
        gate.problems.clear()
        gate.check_source(root=self.root, forward=self.fwd, inputs=self.inputs, budget=budget)
        return list(gate.problems)

    def red(self, name: str, needle: str, **kw):
        got = self.run_gate(**kw)
        self.assertTrue(got, f"{name}: the gate passed")
        self.assertTrue(any(needle in p for p in got), f"{name}: no problem names {needle!r}: {got}")
        print(f"[dev-hub] RED {name}: {got[0][:120]}")

    def test_clean_source_passes(self):
        self.assertEqual(self.run_gate(), [])

    def test_app_input_links_hub(self):
        self.inputs[3].write_text('const go = () => location.assign("/dev/every-screen/");\n')
        self.red("an app input links /dev", "neural/src/m3.src.js:1")

    def test_app_input_names_forward(self):
        self.inputs[4].write_text('import x from "../../forward/shared/routes.js";\n')
        self.red("an app input imports from forward/", "neural/src/m4.src.js:1")

    def test_hub_page_without_noindex(self):
        (self.fwd / "every-screen/index.html").write_text("<html><head><title>x</title></head></html>")
        self.red("a forward page loses noindex", "forward/every-screen/index.html")

    def test_gallery_over_budget(self):
        self.red("the gallery goes over its budget", "gallery over budget", budget=1_500)

    def test_unnamed_picture(self):
        (self.fwd / "every-screen/shots/stale.phone.webp").write_bytes(b"x")
        self.red("a picture no row names", "stale.phone.webp")

    def test_too_few_inputs_is_not_clean(self):
        self.inputs = self.inputs[:3]
        self.red("the app inputs were not found", "NOT SCANNED")


class Links(unittest.TestCase):
    def test_matches(self):
        for text in ('href="/dev/"', "href='/dev'", '"https://bjjgraph.org/dev/x"', "url(/dev/a.webp)",
                     "https://dev.bjjgraph.pages.dev/dev/", "Disallow: /dev/", "[hub](/dev/)", "x = `/dev/${y}`"):
            self.assertTrue(gate.dev_links(text), f"should match: {text}")

    def test_does_not_match(self):
        for text in ("https://dev.bjjgraph.pages.dev", "/static/dev/x", '"/developer"', "https://example.com/dev/",
                     '"/devices/"', "a/dev/b", "deploy-dev.yaml"):
            self.assertFalse(gate.dev_links(text), f"should not match: {text}")

    def test_strip_comments_keeps_code(self):
        src = 'var u = "https://x.org/a"; // the /dev lab\n/* forward/sounds */ var v = 1;\n'
        out = gate.strip_comments(src)
        self.assertIn('"https://x.org/a"', out)
        self.assertNotIn("/dev lab", out)
        self.assertNotIn("forward/sounds", out)
        self.assertEqual(out.count("\n"), src.count("\n"))


if __name__ == "__main__":
    unittest.main(verbosity=2 if "-v" in sys.argv else 1, argv=[sys.argv[0]])
