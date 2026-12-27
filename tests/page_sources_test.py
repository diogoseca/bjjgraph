#!/usr/bin/env python3
"""scripts/check_page_sources.py (v1.420.0): a page whose source is gone fails, by name.

The fixtures are small trees written here; one test reads the real content/. What each pins:
  - test_the_real_tree_has_no_orphan: the committed tree, and a floor on how many pages were compared;
  - test_a_page_without_a_source_is_named: the renamed technique, its hub and both role pages;
  - test_a_role_page_a_family_no_longer_writes_is_an_orphan: a JSON of the same name is not enough;
  - test_an_index_page_needs_a_source_in_its_category;
  - test_nothing_compared_is_a_failure: an empty tree, and one family emptied;
  - test_a_stale_row_fails: a row whose page is gone, one whose page has a source, one with no reason;
  - test_an_unreadable_source_is_a_finding;
  - test_the_rule_is_the_generators: for one source of every template kind, the pages process_json_file writes
    are exactly pages_written_for's, in order, and the committed ones exist;
  - test_the_command: exit codes and the printed count; nothing under the tree is changed or deleted;
  - test_it_runs_in_ci: the npm script and the workflow step.
And class Addresses (v1.430.4), every published address has a page, a rule or a reason:
  - test_a_clean_record_passes_and_counts_each_kind;
  - test_a_page_that_goes_needs_a_redirect_or_a_reason: the page of the fixture removed, then moved, then gone;
  - test_a_new_page_must_be_recorded; test_a_move_ends_at_a_living_page; test_a_move_never_hides_a_page (a page, and
    the folder page of a family without one); test_a_rule_must_lead_to_a_page; test_a_reason_is_words;
    test_a_gone_address_that_answers_again; test_one_place_each; test_nothing_compared_with_a_page_is_a_failure;
  - test_the_matcher_is_cloudflares: exact before wildcard, case-sensitive;
  - test_the_real_record: the committed one, and a floor on what it holds;
  - test_the_emitter_writes_every_move: one 301 per row, a category's row in the table alone, the others in _redirects.

MUTANTS (each turns the named test red; measured 2026-12-22):
  - the gate: orphans never reported: test_a_page_without_a_source_..., and five more;
  - the zero floor removed: test_nothing_compared_..., test_an_index_page_...;
  - a row whose page is gone accepted; one whose page has a source; one with no reason: test_a_stale_row_fails, each;
  - an index page that needs no source: test_an_index_page_...;
  - an unreadable source swallowed: test_an_unreadable_source_...;
  - findings that leave the exit code at 0: test_the_command;
  - the workflow step removed: test_it_runs_in_ci;
  - the generator's rule giving a family role pages: test_a_role_page_a_family_..., test_the_rule_...;
  - the generator writing a page its rule does not name: test_the_rule_is_the_generators.
Of the addresses (measured 2026-12-27; each red on the case named):
  - a published address without page and rule accepted: test_a_page_that_goes_...;
  - a new page not asked for: test_a_new_page_...; a move's end not checked: test_a_move_ends_...;
  - a move over a page accepted, or over a folder page: test_a_move_never_hides_a_page, both;
  - a rule's end not checked: test_a_rule_must_...; no reason accepted: test_a_reason_...;
  - the emitter without the moves, or with a category's move in _redirects too: test_the_emitter_...
On the real tree, the three pages this check was written for, put back, are named and nothing else is.
Run by tests/page_sources.test.mjs, which `test:units` collects.
"""
import contextlib
import io
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
os.chdir(ROOT)  # the generator resolves content/ and templates/ relative to the repo root

import check_page_sources as gate  # noqa: E402
import regenerate_md_from_json as gen  # noqa: E402

BY_HAND = {"index.md": "written by a person"}
ROLES = {"attacker": {}, "defender": {}}
SOURCES = {
    "Positions/Mount.json": {"name": "Mount", "top": {}, "bottom": {}},
    "Positions/Standing.json": {"name": "Standing"},
    "Transitions/Sweep.json": {"name": "Sweep", **ROLES},
    "Submissions/Choke.json": {"name": "Choke", "is_family": True, "variations": [], **ROLES},
    "Submissions/Choke/from Mount.json": {"name": "Choke from Mount", **ROLES},
    "Principles/Base.json": {"name": "Base"},
    "Systems/Guide.json": {"name": "Guide"},
    "Learning/Plan.json": {"name": "Plan"},
}
PAGES = [
    "Positions/Mount.md", "Positions/Mount/Top.md", "Positions/Mount/Bottom.md", "Positions/Standing.md",
    "Transitions/Sweep.md", "Transitions/Sweep/Attacker.md", "Transitions/Sweep/Defender.md",
    "Submissions/Choke.md", "Submissions/Choke/from Mount.md",
    "Submissions/Choke/from Mount/Attacker.md", "Submissions/Choke/from Mount/Defender.md",
    "Principles/Base.md", "Systems/Guide.md", "Learning/Plan.md",
    "Positions.md", "Transitions.md", "Submissions.md", "Principles.md", "Systems.md", "Learning.md",
]


class PageSources(unittest.TestCase):
    def tree(self):
        holder = tempfile.TemporaryDirectory()
        self.addCleanup(holder.cleanup)
        content = pathlib.Path(holder.name) / "content"
        for rel, data in SOURCES.items():
            self.write(content, rel, json.dumps(data))
        for rel in [*PAGES, "index.md"]:
            self.write(content, rel, "page\n")
        return content

    @staticmethod
    def write(content, rel, text):
        path = content / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def test_a_clean_tree_passes_and_counts_every_page(self):
        findings, compared = gate.measure(self.tree(), BY_HAND)
        self.assertEqual(findings, [])
        self.assertEqual(compared, {"Positions": 5, "Transitions": 4, "Submissions": 5, "Principles": 2,
                                    "Systems": 2, "Learning": 2})

    def test_the_real_tree_has_no_orphan(self):
        findings, compared = gate.measure(ROOT / "content", gate.HAND_WRITTEN)
        self.assertEqual(findings, [])
        self.assertGreater(sum(compared.values()), 4000, "coverage floor: too few pages were compared")
        print(f"  {sum(compared.values())} committed pages compared with their sources")

    def test_a_page_without_a_source_is_named(self):
        content = self.tree()
        left = ["Submissions/Choke/Finish.md", "Submissions/Choke/Finish/Attacker.md", "Submissions/Choke/Finish/Defender.md"]
        for rel in left:
            self.write(content, rel, "page\n")
        findings, _ = gate.measure(content, BY_HAND)
        self.assertEqual(findings, [f"{rel}: no source writes this page" for rel in sorted(left)])

    def test_a_removed_source_leaves_orphans(self):
        content = self.tree()
        (content / "Positions/Mount.json").unlink()
        findings, _ = gate.measure(content, BY_HAND)
        self.assertEqual([f.partition(":")[0] for f in findings],
                         ["Positions/Mount.md", "Positions/Mount/Bottom.md", "Positions/Mount/Top.md"])

    def test_a_role_page_a_family_no_longer_writes_is_an_orphan(self):
        content = self.tree()
        self.write(content, "Submissions/Choke/Attacker.md", "page\n")   # the family's own JSON sits beside it
        self.write(content, "Positions/Standing/Top.md", "page\n")       # a position with no roles
        findings, _ = gate.measure(content, BY_HAND)
        self.assertEqual([f.partition(":")[0] for f in findings], ["Positions/Standing/Top.md", "Submissions/Choke/Attacker.md"])

    def test_a_top_level_page_nobody_named_is_an_orphan(self):
        content = self.tree()
        self.write(content, "about.md", "page\n")
        self.assertEqual(gate.measure(content, BY_HAND)[0], ["about.md: no source writes this page"])
        self.assertEqual(gate.measure(content, {**BY_HAND, "about.md": "a person writes it"})[0], [])

    def test_an_index_page_needs_a_source_in_its_category(self):
        content = self.tree()
        (content / "Learning/Plan.json").unlink()
        (content / "Learning/Plan.md").unlink()
        self.assertEqual(gate.measure(content, BY_HAND)[0],
                         ["Learning.md: no source writes this page", "Learning: 0 pages compared, so nothing was checked"])

    def test_nothing_compared_is_a_failure(self):
        with tempfile.TemporaryDirectory() as empty:
            findings, compared = gate.measure(empty, {})
        self.assertEqual(sum(compared.values()), 0)
        self.assertEqual(findings, [f"{family}: 0 pages compared, so nothing was checked" for family in gen.CATEGORIES])

    def test_a_stale_row_fails(self):
        content = self.tree()
        for rows, want in [
            ({"gone.md": "a page"}, "HAND_WRITTEN names gone.md, which does not exist: remove the row"),
            ({"Systems/Guide.md": "a page"}, "HAND_WRITTEN names Systems/Guide.md, which a source writes: remove the row"),
        ]:
            self.assertEqual(gate.measure(content, {**BY_HAND, **rows})[0], [want])
        self.assertEqual(gate.measure(content, {"index.md": " "})[0], ["HAND_WRITTEN names index.md without a reason"])

    def test_an_unreadable_source_is_a_finding(self):
        content = self.tree()
        self.write(content, "Systems/Broken.json", "{")
        findings, _ = gate.measure(content, BY_HAND)
        self.assertEqual(len(findings), 1)
        self.assertIn("Systems/Broken.json: the source cannot be read", findings[0])

    def test_the_rule_is_the_generators(self):
        resolve = gen.build_wikilink_resolver()
        for rel, count in {
            "Positions/Mount": 3, "Positions/Mount/S Mount": 3, "Transitions/100% Sweep": 3,
            "Submissions/Kimura": 1, "Submissions/Kimura/from Mount": 3,
            "Principles/Base": 1, "Systems/Back Attack System": 1, "Learning/Phases of Guard": 1,
        }.items():
            source = pathlib.Path("content") / f"{rel}.json"
            with self.subTest(source=str(source)):
                written = []
                with mock.patch.object(gen, "write_markdown_file", lambda path, text, dry_run=False: written.append(path)), \
                        contextlib.redirect_stdout(io.StringIO()):
                    gen.process_json_file(source, resolve_fn=resolve)
                named = gen.pages_written_for(source.parts[1], source, json.loads(source.read_text(encoding="utf-8")))
                self.assertEqual(written, named)
                self.assertTrue(all(page.is_file() for page in named), named)
                self.assertEqual(len(named), count)

    def test_the_command(self):
        content = self.tree()
        with mock.patch.object(gate, "HAND_WRITTEN", BY_HAND):
            out, err = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                self.assertEqual(gate.main(["--content", str(content)]), 0)
            self.assertIn("compared 20 generated pages with their sources", out.getvalue())
            self.write(content, "Transitions/Old Name.md", "page\n")
            before = {p: p.read_bytes() for p in content.rglob("*") if p.is_file()}
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                self.assertEqual(gate.main(["--content", str(content)]), 1)
            self.assertIn("Transitions/Old Name.md: no source writes this page", err.getvalue())
            self.assertEqual({p: p.read_bytes() for p in content.rglob("*") if p.is_file()}, before, "the check changes nothing")
        real = subprocess.run([sys.executable, "-B", "scripts/check_page_sources.py"], capture_output=True, text=True)
        self.assertEqual(real.returncode, 0, real.stdout + real.stderr)

    def test_it_runs_in_ci(self):
        scripts = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["scripts"]
        self.assertEqual(scripts["validate:page-sources"], "python3 scripts/check_page_sources.py")
        steps = [line.strip() for line in (ROOT / ".github/workflows/ci-validate.yml").read_text(encoding="utf-8").splitlines()]
        self.assertEqual(steps.count("run: npm run validate:page-sources"), 1)


class Addresses(unittest.TestCase):
    LIVE = {"/Transitions/Sweep", "/Transitions/Sweep/Attacker", "/Principles/Base"}
    RULES = ["/transitions/sweep /Transitions/Sweep 301", "/Transitions/Old/* /Transitions/Sweep 301",
             "/Transitions/Lift /Transitions/Sweep 301"]

    def record(self, **change):
        return {"published": sorted(self.LIVE | {"/transitions/sweep", "/Transitions/Old/Attacker"}),
                "moved": {"/Transitions/Lift": "/Transitions/Sweep"},
                "gone": [{"reason": "A collection nobody replaced.", "addresses": ["/Learning/Chart"]}], **change}

    def findings(self, record=None, live=None, rules=None, folder=lambda address: False):
        return gate.measure_addresses(live or self.LIVE, record or self.record(),
                                      gate.rule_target(rules or self.RULES), folder)[0]

    def assertNames(self, findings, address, words):
        self.assertEqual(len(findings), 1, findings)
        self.assertTrue(findings[0].startswith(address) and words in findings[0], findings)

    def test_a_clean_record_passes_and_counts_each_kind(self):
        findings, counts = gate.measure_addresses(self.LIVE, self.record(), gate.rule_target(self.RULES))
        self.assertEqual((findings, counts), ([], {"page": 3, "rule": 2, "moved": 1, "gone": 1}))

    def test_a_page_that_goes_needs_a_redirect_or_a_reason(self):
        left = self.LIVE - {"/Principles/Base"}
        self.assertNames(self.findings(live=left), "/Principles/Base", "nothing answers there")
        published = [a for a in self.record()["published"] if a != "/Principles/Base"]
        moved = {**self.record()["moved"], "/Principles/Base": "/Transitions/Sweep"}
        self.assertEqual(self.findings(self.record(published=published, moved=moved), left,
                                       [*self.RULES, "/Principles/Base /Transitions/Sweep 301"]), [])
        gone = [{"reason": "Nothing teaches it any more.", "addresses": ["/Principles/Base"]}]
        self.assertEqual(self.findings(self.record(published=published, gone=gone), left), [])

    def test_a_new_page_must_be_recorded(self):
        self.assertNames(self.findings(live=self.LIVE | {"/Principles/Posts"}), "/Principles/Posts", "--update")

    def test_a_move_ends_at_a_living_page(self):
        found = self.findings(self.record(moved={"/Transitions/Lift": "/Transitions/Gone"}))
        self.assertNames(found, "/Transitions/Lift", "where no page is")

    def test_a_move_never_hides_a_page(self):
        published = [a for a in self.record()["published"] if a != "/Principles/Base"]
        over = self.record(published=published, moved={"/Principles/Base": "/Transitions/Sweep"})
        rules = [*self.RULES, "/Principles/Base /Transitions/Sweep 301"]
        self.assertNames(self.findings(over, rules=rules), "/Principles/Base", "would hide it")
        self.assertNames(self.findings(folder=lambda address: address == "/Transitions/Lift"), "/Transitions/Lift", "would hide it")

    def test_a_rule_must_lead_to_a_page(self):
        found = self.findings(rules=[*self.RULES[1:], "/transitions/sweep /Transitions/Gone 301"])
        self.assertNames(found, "/transitions/sweep", "where no page is")

    def test_a_reason_is_words(self):
        for reason in ("", "  ", None):
            found = self.findings(self.record(gone=[{"reason": reason, "addresses": ["/Learning/Chart"]}]))
            self.assertNames(found, "`gone` holds 1", "without a reason")

    def test_a_gone_address_that_answers_again(self):
        found = self.findings(rules=[*self.RULES, "/Learning/Chart /Principles/Base 301"])
        self.assertNames(found, "/Learning/Chart", "answers again")

    def test_one_place_each(self):
        twice = self.record(gone=[{"reason": "Twice.", "addresses": ["/transitions/sweep"]}])
        self.assertIn("/transitions/sweep is recorded twice (published and gone)", self.findings(twice))

    def test_nothing_compared_with_a_page_is_a_failure(self):
        found, _ = gate.measure_addresses(set(), {"published": [], "moved": {}, "gone": []}, gate.rule_target(self.RULES))
        self.assertEqual(found, ["page_addresses.json: 0 addresses compared with a page, so nothing was checked"])

    def test_the_matcher_is_cloudflares(self):
        target = gate.rule_target(["/A/x /exact 301", "/A/* /wild/:splat 301"])
        self.assertEqual([target(a) for a in ("/A/x", "/A/y", "/a/x")], ["/exact", "/wild/y", None])

    def test_the_real_record(self):
        record = json.loads(gate.redirects.PAGE_ADDRESSES.read_text(encoding="utf-8"))
        findings, counts = gate.measure_addresses(
            gate.live_addresses(ROOT / "content"), record, gate.rule_target(gate.limits.unified_rules()),
            gate.limits.Assets.from_content(ROOT).answers)
        self.assertEqual(findings, [])
        self.assertGreater(counts["page"], 4000)
        self.assertGreater(counts["moved"], 700)

    def test_the_emitter_writes_every_move(self):
        moved = gate.redirects.moved_addresses()
        edge, table = gate.redirects.split_rules(gate.limits.unified_rules())
        in_table = {source: to for source, to, status in table if status == 301}
        in_file = {line.split()[0]: line.split()[1] for line in edge}
        category = {old for old in moved if old.startswith(gate.redirects.FALLBACK_PREFIXES)}
        self.assertTrue(category and category != set(moved))
        for old, new in moved.items():
            where, other = (in_table, in_file) if old in category else (in_file, in_table)
            self.assertEqual((where.get(old), other.get(old)), (new, None), old)


if __name__ == "__main__":
    unittest.main()
