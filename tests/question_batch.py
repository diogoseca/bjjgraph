#!/usr/bin/env python3
"""WORD1 Stage 2 (v1.316.0): scripts/rewrite_questions.py's batch steps on fixture trees. No model is called: the
`claude -p` subprocess is replaced by a fake that checks the request's own JSON-schema contract.

  python3 -B tests/question_batch.py      (run by tests/question_batch.test.mjs in test:units)

What is pinned, by claim:
  · one question TEXT is one unit, every copy reworded alike; a text whose copies carry different answer lines is
    REFUSED and listed (U239 a), never selected;
  · the batch is most-met first by the practice queue's weight, read from an emitted wire by the app's Python reader;
  · every copy keeps its key (the id of the replaced text, or its own id), and nothing is written unless every unit
    passes; a rewrite that another card already holds, or that hashes to another card's key, is refused;
  · the verifier fails a WRONG id (which check_card_keys.py cannot see), a reword outside the batch, and zero compared;
  · (EKEY1, v1.334.0) a file the batch rewrites keeps its defensive options byte-identical: an escape card's key is its
    option's label, and this tool rewords questions only (no escape mode, by the orchestrator's ruling);
  · (SHARE1 list, v1.337.0) a text with differing answers is one unit only when tests/artifacts/shared_questions.json
    holds a reviewed row for exactly its copies, each still giving the stored answer line and holding the row's key; its
    job then carries every answer line (never one of them as a wrong option), and the writer, judge and sheet see them;
  · (--texts, WORD1 B2) a listed text joins the batch after the window whatever its length, with its reviewer's note in
    its job, which the writer, the judge and the sheet see; a listed text in the window gets the note there; a listed text
    that is not a unit (absent or refused), listed twice, or without a note is an error, never skipped.
"""
import copy
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import jsonschema  # noqa: E402
import rewrite_questions as R  # noqa: E402
from _neural_content import fnv1a32  # noqa: E402

LONG_A = "What leg configuration defines every Half Guard variation, unlike the symmetric guards that exist?"
LONG_B = "Why does side control's perpendicular alignment give so much control for so little effort overall?"
LONG_C = "What is the primary escape your opponent will attempt from here and how do you shut it down fast?"
SHORT = "Where does your elbow go?"


def card(q, line, wrong=("Wrong one", "Wrong two"), **kw):
    return {"question": q, "answer": line + ". More detail follows here.", "answer_line": line,
            "distractors": {"plausible": list(wrong[:2]), "trap": list(wrong[2:])}, **kw}


def write(root, rel, data):
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


OPTION = {"action": "Frame on the hip by turning in", "when_to_use": "Early.", "targets_outcome": "Half Guard/Bottom"}


def corpus(root):
    """Half Guard holds LONG_A in its family tier and LONG_B in its top deck; a transition holds LONG_A again (the same
    answer line: one unit, two copies) and LONG_C, which a submission also holds with ANOTHER answer line (refused)."""
    write(root, "content/Positions/Half Guard.json", {
        "name": "Half Guard", "flashcards_family": [card(LONG_A, "One leg trapped")],
        "top": {"flashcards": [card(LONG_B, "Weight spread", ("Grips pin", "Speed pins")), card(SHORT, "Ribs")]},
        "bottom": {"flashcards": [card(LONG_C, "Frame and turn")]}})
    write(root, "content/Transitions/Half Guard Pass.json", {
        "name": "Half Guard Pass", "from_position": "Half Guard/Top",
        "attacker": {"flashcards": [card(LONG_A, "One leg trapped", ("Both legs", "No legs", "Three legs"))]},
        "defender": {"flashcards": [card("Where do your knees point when you defend this pass, early on?", "At them",
                                         id="0badc0de")],
                     # EKEY1 (v1.334.0): an escape card's key is its option's label, so no question writer touches these
                     "defensive_options": [dict(OPTION)]}})
    write(root, "content/Submissions/Kimura.json", {
        "name": "Kimura", "attacker": {"flashcards": [card(LONG_C, "Elbow to ribs")]}, "defender": {"flashcards": []}})


def traffic():
    return {LONG_A: {"gi": 0.03, "nogi": 0.02, "decks": 3}, LONG_B: {"gi": 0.05, "nogi": 0.01, "decks": 1},
            LONG_C: {"gi": 0.09, "nogi": 0.09, "decks": 2},
            "Where do your knees point when you defend this pass, early on?": {"gi": 0.01, "nogi": 0.0, "decks": 1}}


class Units(unittest.TestCase):
    def test_one_text_one_unit_and_differing_answers_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp); corpus(root)
            units, refused = R.text_units(root)
            self.assertEqual(len(units[LONG_A]), 2)
            self.assertIn(LONG_C, refused)
            self.assertNotIn(LONG_C, units)
            job = R._unit_job(LONG_A, units[LONG_A])
            self.assertEqual(job["wrong_options"], ["Wrong one", "Wrong two", "Both legs", "No legs", "Three legs"])
            self.assertEqual(job["context"], ["Half Guard", "Half Guard Pass"])

    def test_select_most_met_first_and_counted(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp); corpus(root)
            b = R.select_batch(root, traffic(), 70, 1, 10, 100)
            texts = [u["text"] for u in b["units"]]
            # LONG_C is the most-met but refused; LONG_B (0.05) before LONG_A (0.03); the short one is never eligible
            self.assertEqual(texts, [LONG_B, LONG_A])
            self.assertEqual([u["rank"] for u in b["units"]], [1, 2])
            self.assertEqual(b["counts"]["refused_texts"], 1)
            self.assertEqual(b["counts"]["refused_copies"], 2)
            self.assertEqual(b["counts"]["copies"], 3)
            self.assertEqual(b["refused"][0]["text"], LONG_C)
            self.assertEqual(R.select_batch(root, traffic(), 70, 2, 2, 100)["units"][0]["text"], LONG_A)
            # a text no deck carries ranks after every one that a deck carries
            t = traffic(); del t[LONG_B]
            self.assertEqual([u["text"] for u in R.select_batch(root, t, 70, 1, 5, 100)["units"]], [LONG_A, LONG_B])
            with self.assertRaises(ValueError):
                R.select_batch(root, traffic(), 200, 1, 5, 100)


def reviewed_row(lines=("Frame and turn", "Elbow to ribs"), key=None, copies=2):
    """A SHARE1 reviewed row for LONG_C, in the list's own format (file, array, index, path, answer_line per copy)."""
    places = [("content/Positions/Half Guard.json", "bottom/flashcards", ["bottom", "flashcards", 0]),
              ("content/Submissions/Kimura.json", "attacker/flashcards", ["attacker", "flashcards", 0])][:copies]
    return {"key": key or fnv1a32(LONG_C), "question": LONG_C, "verdict": "one fact", "reason": "fixture",
            "copies": [{"file": f, "array": a, "index": path[-1], "path": path, "answer_line": line}
                       for (f, a, path), line in zip(places, lines)]}


class Reviewed(unittest.TestCase):
    def test_a_reviewed_shared_text_is_one_unit_with_every_answer_and_anything_less_refuses(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp); corpus(root)
            listed = root / R.SHARED_LIST
            listed.parent.mkdir(parents=True)

            def units_with(*rows):
                listed.write_text(json.dumps({"_meta": {}, "rows": list(rows)}))
                return R.text_units(root)
            units, refused = units_with(reviewed_row())
            self.assertIn(LONG_C, units)
            self.assertNotIn(LONG_C, refused)
            job = R._unit_job(LONG_C, units[LONG_C])
            self.assertEqual(job["answer_lines"], ["Frame and turn", "Elbow to ribs"])
            b = R.select_batch(root, traffic(), 70, 1, 10, 100)
            self.assertEqual([u["text"] for u in b["units"]], [LONG_C, LONG_B, LONG_A])   # most-met first, now eligible
            self.assertEqual((b["counts"]["reviewed_shared"], b["counts"]["refused_texts"]), (1, 0))
            # anything less than the gate's own match refuses the text, as before the list
            for name, row in [("a stale answer line", reviewed_row(("Frame and turn", "Elbow to hip"))),
                              ("another key", reviewed_row(key="0badc0de")),
                              ("one copy of two", reviewed_row(copies=1))]:
                units, refused = units_with(row)
                self.assertIn(LONG_C, refused, name)
                self.assertNotIn(LONG_C, units, name)
            listed.unlink()
            self.assertIn(LONG_C, R.text_units(root)[1], "no list refuses, never accepts")
            # one answer line is never another copy's wrong option, and the writer, the judge and the sheet see both lines
            k = json.loads((root / "content/Submissions/Kimura.json").read_text())
            k["attacker"]["flashcards"][0]["distractors"]["plausible"][0] = "Frame and turn"
            write(root, "content/Submissions/Kimura.json", k)
            units, _ = units_with(reviewed_row())
            self.assertNotIn("Frame and turn", R._unit_job(LONG_C, units[LONG_C])["wrong_options"])
            d = root / "batch"
            d.mkdir()
            (d / "batch.json").write_text(json.dumps(R.select_batch(root, traffic(), 70, 1, 1, 100)))
            seen = []

            def answer(prompt, cmd):
                seen.append((cmd[cmd.index("--system-prompt") + 1], prompt))
                items = json.loads(prompt[prompt.index("\n") + 1:].split("\nThe previous")[0])
                if "rewrites" in json.loads(cmd[cmd.index("--json-schema") + 1])["properties"]:
                    return {"rewrites": {i["id"]: "Half Guard bottom: how do you stop their main escape?" for i in items}}
                return {"verdicts": {i["id"]: {"verdict": "same", "reason": "r"} for i in items}}
            with patch("rewrite_questions.subprocess.run", side_effect=fake_claude(answer)):
                R.propose(d, "m", "low", 60, 1)
                R.judge(d, "m2", "low", 60, 1)
            self.assertEqual(len(seen), 2)
            for system, prompt in seen:
                self.assertIn("answer_lines", system)
                self.assertIn('"answer_lines":["Frame and turn","Elbow to ribs"]', prompt)
            R.write_sheet(d)
            sheet = (d / "sheet.md").read_text()
            self.assertIn("REVIEWED SHARED, 2 ANSWERS", sheet)
            self.assertIn("- answer: Frame and turn · Elbow to ribs |", sheet)


class Listed(unittest.TestCase):
    def test_listed_texts_join_with_their_note_and_anything_unclear_is_an_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp); corpus(root)
            note = "The question repeats its own answer: ask for the action without its words."
            b = R.select_batch(root, traffic(), 70, 1, 1, 100, [{"text": SHORT, "note": note},
                                                                {"text": LONG_B, "note": "In the window."}])
            self.assertEqual([u["text"] for u in b["units"]], [LONG_B, SHORT])   # the window (LONG_B), then SHORT (25 chars)
            self.assertEqual([u["rank"] for u in b["units"]], [1, 2])
            self.assertEqual((b["units"][1]["job"]["note"], b["units"][1]["listed"]), (note, True))
            self.assertEqual(b["units"][0]["job"]["note"], "In the window.")
            self.assertEqual((b["counts"]["listed"], b["counts"]["listed_outside_window"]), (2, 1))
            self.assertNotIn("note", R.select_batch(root, traffic(), 70, 1, 1, 100)["units"][0]["job"])
            for name, listed in [("refused", [{"text": LONG_C, "note": "n"}]), ("absent", [{"text": "Not a card at all?", "note": "n"}]),
                                 ("twice", [{"text": SHORT, "note": "n"}, {"text": SHORT, "note": "m"}]),
                                 ("no note", [{"text": SHORT, "note": " "}])]:
                with self.assertRaises(ValueError, msg=name):
                    R.select_batch(root, traffic(), 70, 1, 1, 100, listed)
            d = root / "batch"; d.mkdir()
            (d / "batch.json").write_text(json.dumps(b))
            seen = []

            def answer(prompt, cmd):
                seen.append((cmd[cmd.index("--system-prompt") + 1], prompt))
                items = json.loads(prompt[prompt.index("\n") + 1:].split("\nThe previous")[0])
                if "rewrites" in json.loads(cmd[cmd.index("--json-schema") + 1])["properties"]:
                    return {"rewrites": {i["id"]: "Half Guard top: where does your elbow go?" for i in items}}
                return {"verdicts": {i["id"]: {"verdict": "same", "reason": "r"} for i in items}}
            with patch("rewrite_questions.subprocess.run", side_effect=fake_claude(answer)):
                R.propose(d, "m", "low", 60, 1)
                R.judge(d, "m2", "low", 60, 1)
            self.assertEqual(len(seen), 2)
            self.assertIn("An item with a note carries the reviewer's finding", seen[0][0])   # the writer's rule
            self.assertIn("An item with a note carries a reviewer's finding", seen[1][0])     # the judge's ask
            for system, prompt in seen:
                self.assertIn(json.dumps(note), prompt)
            R.write_sheet(d)
            sheet = (d / "sheet.md").read_text()
            self.assertIn("LISTED", sheet)
            self.assertIn("- note: " + note, sheet)


class Traffic(unittest.TestCase):
    def test_question_traffic_reads_the_wire_as_the_rating_weighs_it(self):
        import _neural_decks as ND
        with tempfile.TemporaryDirectory() as tmp:
            nd = pathlib.Path(tmp)
            (nd / "flashcards").mkdir()
            nodes = [{"o": 0, "ty": "positions", "t": "Mount Top"}, {"o": 1, "ty": "transitions", "t": "Armbar"}]
            (nd / "graph-data.json").write_text(json.dumps({"nodes": nodes}))
            decks = {"Mount|Top": ["A?", "B?"], "Mount|Bottom": ["A?"], "Armbar|Attacker": ["C?"]}
            # deckOrd: ordinals 0 and 1 (delta-coded), two counts per ordinal [rep, partner]
            (nd / "flashcards" / "_index.json").write_text(json.dumps(
                {"_meta": {"format": 4}, "deckOrd": {"o": [0, 0], "n": [2, 1, 1, 0]}, "shared": {}}))
            for k, qs in decks.items():
                (nd / "flashcards" / ND.chunk_name(k)).write_text(json.dumps({k: {"cat": "x", "role": k.split("|")[1],
                                                                                  "cards": [{"q": q, "a": "a"} for q in qs]}}))
            (nd / "curriculum.json").write_text(json.dumps({"scoreWeightsByOrd": {
                "div": 100, "p": {"o": [0, 0], "r": [0, 1], "gi": [40, 20], "nogi": [50, 0]},
                "t": {"o": [1], "gi": [40], "nogi": [50]}}}))
            t = R.question_traffic(nd)
            self.assertAlmostEqual(t["A?"]["gi"], 0.4 / 2 + 0.2 / 1)   # in Mount Top (of 2) and Mount Bottom (of 1)
            self.assertAlmostEqual(t["B?"]["gi"], 0.4 / 2)
            self.assertAlmostEqual(t["C?"]["gi"], 0.4)
            self.assertAlmostEqual(t["A?"]["nogi"], 0.25)              # Mount Bottom is absent in no-gi
            self.assertEqual(t["A?"]["decks"], 2)
            (nd / "curriculum.json").write_text(json.dumps({"scoreWeightsByOrd": {}}))
            with self.assertRaises(ValueError):
                R.question_traffic(nd)


class Checks(unittest.TestCase):
    def test_one_plain_question(self):
        ok = "Half Guard, every version: what leg setup defines it?"
        self.assertEqual(R.check_style_question(ok, LONG_A, 100), ok)
        for bad in ["What? And why?", "Half Guard (top): what defines it?", "Mount: frames/hips, which first?",
                    "Mount: what comes next…?", "x" * 100 + "?", LONG_A, "Too short?", "No question mark here at all"]:
            with self.assertRaises(ValueError, msg=bad):
                R.check_style_question(bad, LONG_A, 100)

    def test_dropped_qualifiers(self):
        self.assertEqual(R.dropped_qualifiers("What is the best defense before they lift, not after?",
                                              "Kimura: how do you defend?"), ["after", "before", "best", "not"])
        self.assertEqual(R.dropped_qualifiers("Why never lift past 90?", "Why don't you lift past 90?"), ["never"])


def fake_claude(answer):
    """A stand-in for `claude -p`: validates `answer(prompt)` against the request's own --json-schema, as the CLI would."""
    def run(cmd, **kw):
        schema = json.loads(cmd[cmd.index("--json-schema") + 1])
        assert cmd[cmd.index("--tools") + 1] == ""
        out = answer(kw["input"], cmd)
        jsonschema.validate(out, schema)
        return SimpleNamespace(returncode=0, stderr="", stdout=json.dumps(
            {"structured_output": out, "usage": {"input_tokens": 100, "output_tokens": 10, "cache_read_input_tokens": 5},
             "total_cost_usd": 0.01}))
    return run


NEW = {LONG_B: "Side Control: why does lying across them pin so easily?",
       LONG_A: "Half Guard, every version: what leg setup defines it?"}


def ids_in(prompt):
    return [i["id"] for i in json.loads(prompt[prompt.index("\n") + 1:].split("\nThe previous")[0])]


class Steps(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name) / "repo"
        self.dir = pathlib.Path(self.tmp.name) / "batch"
        corpus(self.root)
        self.dir.mkdir()
        (self.dir / "batch.json").write_text(json.dumps(R.select_batch(self.root, traffic(), 70, 1, 10, 100)))

    def tearDown(self):
        self.tmp.cleanup()

    def propose(self, mapping=NEW):
        batch = json.loads((self.dir / "batch.json").read_text())

        def answer(prompt, cmd):
            items = json.loads(prompt[prompt.index("\n") + 1:].split("\nThe previous")[0])
            assert "WHERE YOU ARE, FIRST" in cmd[cmd.index("--system-prompt") + 1]
            return {"rewrites": {i["id"]: mapping[i["question"]] for i in items}}
        with patch("rewrite_questions.subprocess.run", side_effect=fake_claude(answer)):
            return R.propose(self.dir, "m", "low", 60, 1), batch

    def test_propose_judge_sheet_and_usage(self):
        done, batch = self.propose()
        self.assertEqual({batch_u["uid"]: NEW[batch_u["text"]] for batch_u in batch["units"]}, done)
        usage = json.loads((self.dir / "usage.json").read_text())
        self.assertEqual((usage["propose"]["calls"], usage["propose"]["input_tokens"]), (1, 100))

        def verdict(prompt, cmd):
            items = json.loads(prompt[prompt.index("\n") + 1:])
            return {"verdicts": {i["id"]: {"verdict": "changed" if i["new"].startswith("Side") else "same", "reason": "r"}
                                 for i in items}}
        with patch("rewrite_questions.subprocess.run", side_effect=fake_claude(verdict)):
            v = R.judge(self.dir, "m2", "low", 60, 1)
        self.assertEqual(sorted(x["verdict"] for x in v.values()), ["changed", "same"])
        flags = R.write_sheet(self.dir)
        self.assertEqual(flags["JUDGE CHANGED"], 1)
        self.assertEqual(flags["2 COPIES"], 1)
        # an override is judged again, the rest are not
        uid_b = R.unit_id(LONG_B)
        (self.dir / "overrides.json").write_text(json.dumps({uid_b: "Side Control: why is it so easy to hold?"}))
        seen = []

        def verdict2(prompt, cmd):
            items = json.loads(prompt[prompt.index("\n") + 1:]); seen.extend(i["new"] for i in items)
            return {"verdicts": {i["id"]: {"verdict": "same", "reason": "r"} for i in items}}
        with patch("rewrite_questions.subprocess.run", side_effect=fake_claude(verdict2)):
            R.judge(self.dir, "m2", "low", 60, 1)
        self.assertEqual(seen, ["Side Control: why is it so easy to hold?"])
        self.assertEqual(json.loads((self.dir / "usage.json").read_text())["judge"]["calls"], 2)

    def test_a_bad_proposal_is_retried_then_refused(self):
        calls = []

        def answer(prompt, cmd):
            calls.append(prompt)
            items = json.loads(prompt[prompt.index("\n") + 1:].split("\nThe previous")[0])
            return {"rewrites": {i["id"]: "Two? Questions here" for i in items}}
        with patch("rewrite_questions.subprocess.run", side_effect=fake_claude(answer)):
            with self.assertRaises(ValueError):
                R.propose(self.dir, "m", "low", 60, 1)
        self.assertEqual(len(calls), 3)
        self.assertIn("failed validation", calls[-1])
        self.assertFalse((self.dir / "proposals.json").exists())

    def test_apply_keeps_every_key_and_writes_nothing_on_a_fault(self):
        self.propose()
        snap = {p: p.read_bytes() for p in self.root.rglob("*.json")}
        # one unit undecided -> nothing written
        (self.dir / "proposals.json").write_text(json.dumps({R.unit_id(LONG_A): NEW[LONG_A]}))
        with self.assertRaises(ValueError):
            R.apply_batch(self.root, self.dir, 100)
        self.assertEqual(snap, {p: p.read_bytes() for p in self.root.rglob("*.json")})
        # a rewrite another card already holds -> refused, nothing written
        (self.dir / "overrides.json").write_text(json.dumps({R.unit_id(LONG_B): SHORT.replace("?", " now?") ,
                                                             R.unit_id(LONG_A): "Where do your knees point when you defend this pass, early on?"}))
        with self.assertRaises(ValueError):
            R.apply_batch(self.root, self.dir, 100)
        self.assertEqual(snap, {p: p.read_bytes() for p in self.root.rglob("*.json")})
        # skip one, apply the other: both copies of LONG_A take its old hash as their id
        (self.dir / "overrides.json").write_text(json.dumps({R.unit_id(LONG_B): "skip"}))
        counts = R.apply_batch(self.root, self.dir, 100)
        self.assertEqual((counts["units"], counts["copies"], counts["skipped"], counts["ids_written"]), (1, 2, 1, 2))
        fam = json.loads((self.root / "content/Positions/Half Guard.json").read_text())["flashcards_family"][0]
        att = json.loads((self.root / "content/Transitions/Half Guard Pass.json").read_text())["attacker"]["flashcards"][0]
        for c in (fam, att):
            self.assertEqual((c["question"], c["id"]), (NEW[LONG_A], fnv1a32(LONG_A)))
        self.assertEqual(json.loads((self.root / "content/Positions/Half Guard.json").read_text())["top"]["flashcards"][0]["question"], LONG_B)
        # EKEY1: the file it rewrote keeps its defensive options byte-identical (an escape card's key is its label)
        self.assertEqual(json.loads((self.root / "content/Transitions/Half Guard Pass.json").read_text())["defender"]["defensive_options"], [OPTION])
        # a rerun finds it done; a source changed since --select is refused
        self.assertEqual(R.apply_batch(self.root, self.dir, 100)["already"], 2)
        (self.dir / "overrides.json").write_text(json.dumps({}))
        p = self.root / "content/Positions/Half Guard.json"
        d = json.loads(p.read_text()); d["top"]["flashcards"][0]["question"] = "Changed by hand since the batch was chosen?"
        p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
        with self.assertRaises(ValueError):
            R.apply_batch(self.root, self.dir, 100)

    def test_an_existing_id_is_kept_and_a_hand_formatted_file_refused(self):
        p = self.root / "content/Positions/Half Guard.json"
        d = json.loads(p.read_text()); d["top"]["flashcards"][0]["id"] = "deadbeef"
        p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
        self.propose()
        R.apply_batch(self.root, self.dir, 100)
        c = json.loads(p.read_text())["top"]["flashcards"][0]
        self.assertEqual((c["id"], c["question"]), ("deadbeef", NEW[LONG_B]))
        q = self.root / "content/Transitions/Half Guard Pass.json"
        q.write_text(json.dumps(json.loads(q.read_text())))       # one line: not the house format
        tmp2 = self.dir.parent / "b2"; tmp2.mkdir()
        (tmp2 / "batch.json").write_text((self.dir / "batch.json").read_text())
        (tmp2 / "proposals.json").write_text(json.dumps({R.unit_id(LONG_A): NEW[LONG_A], R.unit_id(LONG_B): "skip"}))
        with self.assertRaises(ValueError):
            R.apply_batch(self.root, tmp2, 100)

    def test_verify_catches_a_wrong_id_and_a_stray_reword(self):
        git = lambda *a: subprocess.run(["git", *a], cwd=self.root, check=True, capture_output=True)
        git("init", "-q"); git("add", "."); git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base")
        self.propose()
        R.apply_batch(self.root, self.dir, 100)
        r = R.verify_batch(self.root, self.dir, "HEAD")
        self.assertEqual((r["faults"], r["changed"], r["expected"]), ([], 3, 3))
        self.assertGreater(r["compared"], 0)
        p = self.root / "content/Positions/Half Guard.json"
        d = json.loads(p.read_text()); good = copy.deepcopy(d)
        d["top"]["flashcards"][0]["id"] = "12345678"                 # a wrong id: the card-key gate passes this
        d["top"]["flashcards"][1]["question"] = "Where does your elbow go, now?"   # reworded outside the batch
        p.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
        faults = R.verify_batch(self.root, self.dir, "HEAD")["faults"]
        self.assertTrue(any("is not its key" in f for f in faults), faults)
        self.assertTrue(any("outside the batch" in f for f in faults), faults)
        p.write_text(json.dumps(good, indent=2, ensure_ascii=False) + "\n")
        self.assertEqual(R.verify_batch(self.root, self.dir, "HEAD")["faults"], [])


if __name__ == "__main__":
    unittest.main(verbosity=1)
