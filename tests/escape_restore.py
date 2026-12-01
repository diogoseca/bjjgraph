"""EKEY1 (v1.323.0): the content bot never changes an EXISTING escape card's label.

A player's answers on an escape card are filed under its key: its option's `id`, else the hash of its printed label, which
`short_response` clips from the opening words of `defender.defensive_options[].action`. `restore_escape_labels`
(scripts/regenerate_content_json.py), run after the model answers, puts back the action of every existing option whose label
the model changed, carries each option's `id` (an existing one's, never the model's) and strips any id a new option carries.
The bot is not run here: the function is pure, and each case is a recorded input (a real content file, as the bot reads it)
against a model answer built from it. Run by tests/escape_restore.test.mjs (in the units).
MUTANTS, each red here: the label put back removed → "reworded"; the new options' ids kept → "a new option"; the original's
id not carried → "dropped".
"""
import copy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from regenerate_content_json import restore_escape_labels  # noqa: E402
from submission_choices import short_response  # noqa: E402

RECORD = ROOT / "content" / "Submissions" / "Americana" / "from Mount.json"


def opts(d):
    return d["defender"]["defensive_options"]


class RestoreEscapeLabels(unittest.TestCase):
    def setUp(self):
        self.orig = json.loads(RECORD.read_text())
        self.fixed = copy.deepcopy(self.orig)
        self.assertGreaterEqual(len(opts(self.orig)), 4, "premise: the recorded record has four defensive options")
        self.assertEqual(short_response(opts(self.orig)[1]["action"]), "Bridge", "premise: option 2's card reads 'Bridge'")

    def test_nothing_changed_restores_nothing_and_leaves_the_record_identical(self):
        self.assertEqual(restore_escape_labels(self.orig, self.fixed), 0)
        self.assertEqual(self.fixed, self.orig)

    def test_a_reworded_label_gets_its_action_back(self):
        opts(self.fixed)[1]["action"] = "Bridge hard and roll toward the trapped arm, then come up"
        self.assertNotEqual(short_response(opts(self.fixed)[1]["action"]), "Bridge", "premise: the model's action changes the label")
        self.assertEqual(restore_escape_labels(self.orig, self.fixed), 1)
        self.assertEqual(opts(self.fixed)[1]["action"], opts(self.orig)[1]["action"])

    def test_an_action_improved_after_its_label_is_kept(self):
        better = "Grip fight and wrist extraction - strip the grip with your free hand, elbow tight"
        self.assertEqual(short_response(better), "Grip fight", "premise: the same label")
        opts(self.fixed)[0]["action"] = better
        self.assertEqual(restore_escape_labels(self.orig, self.fixed), 0)
        self.assertEqual(opts(self.fixed)[0]["action"], better, "the model's improvement stands: the card keeps its key")

    def test_reordered_and_reworded_found_by_its_destination(self):
        o = opts(self.fixed).pop(1)
        o["action"] = "Roll to the trapped arm side - bridge first"
        opts(self.fixed).append(o)
        self.assertEqual(restore_escape_labels(self.orig, self.fixed), 1, "the only option to Closed Guard/Bottom on each side")
        self.assertEqual(opts(self.fixed)[-1]["action"], opts(self.orig)[1]["action"])

    def test_an_id_the_model_dropped_or_changed_comes_back(self):
        opts(self.orig)[2]["id"] = "1234abcd"
        self.fixed = copy.deepcopy(self.orig)
        del opts(self.fixed)[2]["id"]
        restore_escape_labels(self.orig, self.fixed)
        self.assertEqual(opts(self.fixed)[2].get("id"), "1234abcd", "dropped")
        opts(self.fixed)[2]["id"] = "0badc0de"
        restore_escape_labels(self.orig, self.fixed)
        self.assertEqual(opts(self.fixed)[2].get("id"), "1234abcd", "changed")

    def test_an_id_the_model_invented_is_removed(self):
        opts(self.fixed)[0]["id"] = "feedface"
        opts(self.fixed).append({"action": "Turn to the knees", "when_to_use": "Late.", "targets_outcome": "Mount/Top", "id": "cafebabe"})
        restore_escape_labels(self.orig, self.fixed)
        self.assertNotIn("id", opts(self.fixed)[0], "on an existing option")
        self.assertNotIn("id", opts(self.fixed)[-1], "a new option carries none")
        self.assertEqual(opts(self.fixed)[-1]["action"], "Turn to the knees", "a new option passes through")

    def test_a_record_with_no_defender_is_left_alone(self):
        self.assertEqual(restore_escape_labels({"name": "X"}, {"name": "X"}), 0)
        self.assertEqual(restore_escape_labels(self.orig, {"name": "X"}), 0)


if __name__ == "__main__":
    unittest.main(verbosity=1)
