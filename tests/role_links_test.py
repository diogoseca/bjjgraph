#!/usr/bin/env python3
"""Role pages link their hub and their other role, and a position page links a move only where a page answers
(LINKS1, v1.411.0).

Until v1.411.0 the position templates wrote `[[<name>/Attacker|<name>]]` for every move named in a position's data, so a
free-text name and a submission family both became addresses nobody builds, and a technique's Attacker and Defender pages
linked neither their hub nor each other. scripts/check_internal_links.py proves the built site holds no dead link; it
cannot see a link that is MISSING, which is what this file reads. The pages come from the REAL generator over the REAL
corpus, written to memory; what each page should link is derived from the JSON files on disk, not from the resolver.

  - test_every_committed_role_page_links_its_hub_and_its_other_role: all of content/;
  - test_each_role_template_writes_the_line: one page per role template, rendered now, so a template that loses the line
    is red before anybody regenerates;
  - test_a_move_links_the_page_that_answers: a technique, a family, a position, and a name no page answers to;
  - test_no_position_page_names_a_page_that_is_not_written: every wikilink of every rendered position page;
  - test_a_family_table_links_the_variants_own_file: a variation named in full, whose file has the short name;
  - test_a_full_run_that_linked_no_move_fails: a page of plain words has no dead link, so the run itself must refuse it.

MUTANTS (each turns this file red; measured 2026-12-21):
  - the **Other side** line removed from any one of the six role templates: test_each_role_template_writes_the_line;
  - `if path in role_paths` -> `if True` (the old behaviour): test_a_move_..., test_no_position_page_...;
  - role_paths left empty: test_a_move_links_the_page_that_answers;
  - `if path in page_paths else name` -> `if True else name`: test_a_move_..., test_no_position_page_...;
  - the `_LINK_STATS["role"] == 0` floor removed: test_a_full_run_that_linked_no_move_fails;
  - `v.page_name` -> `v.variant_name` in TEMPLATE-FAMILY: test_a_family_table_links_the_variants_own_file.
Run by tests/role_links_py.test.mjs, which `test:units` collects.
"""
import contextlib
import functools
import io
import json
import os
import pathlib
import re
import sys
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
os.chdir(ROOT)  # the generator resolves content/ relative to the repo root

import regenerate_md_from_json as gen  # noqa: E402

CONTENT = pathlib.Path("content")
PAIRS = {"Positions": ("Top", "Bottom"), "Transitions": ("Attacker", "Defender"), "Submissions": ("Attacker", "Defender")}
WIKILINK = re.compile(r"\[\[([^\]|#]+)")


def hubs():
    """(hub path without suffix, its two roles) for every JSON that authors both roles."""
    for category, roles in PAIRS.items():
        for path in sorted((CONTENT / category).rglob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if all(role.lower() in data for role in roles) and not data.get("is_family"):
                yield path.with_suffix(""), roles


def missing_links(text, hub, other):
    """What the page's overview should link and does not."""
    overview = text.partition('<section id="overview"')[2].partition("</section>")[0]
    links = WIKILINK.findall(overview)
    page = hub.relative_to(CONTENT).as_posix()
    return [target for target in (page, f"{page}/{other}") if target not in links]


class RoleLinks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.resolve = staticmethod(gen.build_wikilink_resolver())
        # the generator compiles a template once per file; one compile each is enough here (16 s of CPU to 4)
        cached = mock.patch.object(gen, "load_template", functools.cache(gen.load_template))
        cached.start()
        cls.addClassCleanup(cached.stop)

    def render(self, json_path):
        """{path: text} of the pages the generator writes for one JSON, without writing them."""
        pages = {}
        with mock.patch.object(gen, "write_markdown_file", lambda path, text, dry_run=False: pages.__setitem__(path.as_posix(), text)), \
                contextlib.redirect_stdout(io.StringIO()):
            gen.process_json_file(pathlib.Path(json_path), resolve_fn=self.resolve)
        return pages

    def test_every_committed_role_page_links_its_hub_and_its_other_role(self):
        checked, wrong = 0, []
        for hub, roles in hubs():
            for role, other in (roles, roles[::-1]):
                page = hub / f"{role}.md"
                checked += 1
                gone = missing_links(page.read_text(encoding="utf-8"), hub, other)
                if gone:
                    wrong.append(f"{page} does not link {gone}")
        self.assertGreater(checked, 2800, "coverage floor: too few role pages were read")
        self.assertEqual(wrong, [], f"{len(wrong)} of {checked} role pages:\n" + "\n".join(wrong[:10]))
        print(f"  {checked} role pages link their hub and their other role")

    def test_each_role_template_writes_the_line(self):
        for name in ("Positions/Mount", "Positions/Mount/S Mount", "Transitions/100% Sweep", "Submissions/Kimura/from Mount"):
            hub = CONTENT / name
            pages = self.render(f"{hub}.json")
            roles = PAIRS[name.split("/")[0]]
            for role, other in (roles, roles[::-1]):
                with self.subTest(page=f"{name}/{role}"):
                    self.assertEqual(missing_links(pages[f"{hub}/{role}.md"], hub, other), [])

    def test_a_move_links_the_page_that_answers(self):
        r = self.resolve.for_page(CONTENT / "Positions/Mount.json")
        for name, want in {
            "Mount to Armbar": "[[Transitions/Mount to Armbar/Attacker|Mount to Armbar]]",  # a technique: its role page
            "Kimura": "[[Submissions/Kimura|Kimura]]",                                      # a family has no role page
            "Knee on Belly": "[[Positions/Knee on Belly|Knee on Belly]]",                   # nor a position an Attacker
            "Follow hips and re-center": "Follow hips and re-center",                       # words, not a page
        }.items():
            self.assertEqual(r.move(name), want)
        self.assertEqual(r.page("Mount"), "[[Positions/Mount]]")
        self.assertEqual(r.page("Half Guard/Top"), "[[Positions/Half Guard/Top]]")      # a role page, by name
        self.assertEqual(r.page("Half Guard/Attacker"), "Half Guard/Attacker")
        self.assertEqual(r.page("game-over"), "[[game-over]]")
        self.assertEqual(r.page("Breathing space"), "Breathing space")

    def test_no_position_page_names_a_page_that_is_not_written(self):
        written = {"game-over"} | {p.with_suffix("").relative_to(CONTENT).as_posix() for p in CONTENT.rglob("*.json")}
        written |= {f"{hub.relative_to(CONTENT).as_posix()}/{role}" for hub, roles in hubs() for role in roles}
        links, wrong = 0, []
        for path in sorted((CONTENT / "Positions").rglob("*.json")):
            for page, text in self.render(path).items():
                hub = pathlib.PurePosixPath(page).with_suffix("").relative_to("content")
                for target in WIKILINK.findall(text):
                    links += 1
                    # a hub also names its roles (`Mount/Top`) and its variations (`High Mount`) from where it stands
                    if not {target, f"{hub.parent}/{target}", f"{hub}/{target}"} & written:
                        wrong.append(f"{page} links [[{target}]]")
        self.assertGreater(links, 6000, "coverage floor: too few links were read")
        self.assertEqual(wrong, [], f"{len(wrong)} of {links} links:\n" + "\n".join(wrong[:10]))
        print(f"  {links} wikilinks on the position pages lead to a page the generator writes")

    def test_a_family_table_links_the_variants_own_file(self):
        text = self.render("content/Submissions/Armbar.json")["content/Submissions/Armbar.md"]
        for tail in ("", "/Attacker", "/Defender"):
            self.assertIn(f"[[Submissions/Armbar/from Triangle Control{tail}|", text)
        self.assertNotIn("[[Submissions/Armbar/Armbar from Triangle Control", text)

    def test_a_full_run_that_linked_no_move_fails(self):
        for linked, want in ((0, True), (1, False)):
            with mock.patch.dict(gen._LINK_STATS, role=linked), mock.patch.object(gen, "process_category", lambda *_: []), \
                    contextlib.redirect_stdout(io.StringIO()):
                failed = [name for name, _ in gen.process_all_categories(dry_run=True)]
            self.assertEqual("<move link floor>" in failed, want, failed)


if __name__ == "__main__":
    unittest.main()
