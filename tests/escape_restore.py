"""EKEY1 (v1.323.0): the content bot never changes an EXISTING escape card's label.

A player's answers on an escape card are filed under its key: its option's `id`, else the hash of its printed label, which
`short_response` clips from the opening words of `defender.defensive_options[].action`. `restore_escape_labels`
(scripts/regenerate_content_json.py), run after the model answers, puts back the action of every existing option whose label
the model changed, carries each option's `id` (an existing one's, never the model's) and strips any id a new option carries.
The bot is not run here: the function is pure, and each case is a recorded input (a real content file, as the bot reads it)
against a model answer built from it. Run by tests/escape_restore.test.mjs (in the units).
MUTANTS, each red here: the label put back removed → "reworded"; the new options' ids kept → "a new option"; the original's
id not carried → "dropped". EKEY1-R1 (the PR #483 read): the whole put-back on the shape it cannot tell (an original left
over, a model option left over at its destination) removed → "inserted first", "deleted"; the place step removed → "in
place" (the reader's R2, a survivor until it); the scope (submissions that make cards) removed → "only records".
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
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 0)
        self.assertEqual(self.fixed, self.orig)

    def test_a_reworded_label_gets_its_action_back(self):
        opts(self.fixed)[1]["action"] = "Bridge hard and roll toward the trapped arm, then come up"
        self.assertNotEqual(short_response(opts(self.fixed)[1]["action"]), "Bridge", "premise: the model's action changes the label")
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 1)
        self.assertEqual(opts(self.fixed)[1]["action"], opts(self.orig)[1]["action"])

    def test_an_action_improved_after_its_label_is_kept(self):
        better = "Grip fight and wrist extraction - strip the grip with your free hand, elbow tight"
        self.assertEqual(short_response(better), "Grip fight", "premise: the same label")
        opts(self.fixed)[0]["action"] = better
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 0)
        self.assertEqual(opts(self.fixed)[0]["action"], better, "the model's improvement stands: the card keeps its key")

    def test_reordered_and_reworded_found_by_its_destination(self):
        o = opts(self.fixed).pop(1)
        o["action"] = "Roll to the trapped arm side - bridge first"
        opts(self.fixed).append(o)
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 1, "the only option to Closed Guard/Bottom on each side")
        self.assertEqual(opts(self.fixed)[-1]["action"], opts(self.orig)[1]["action"])

    def test_an_id_the_model_dropped_or_changed_comes_back(self):
        opts(self.orig)[2]["id"] = "1234abcd"
        self.fixed = copy.deepcopy(self.orig)
        del opts(self.fixed)[2]["id"]
        restore_escape_labels(self.orig, self.fixed, "Submissions")
        self.assertEqual(opts(self.fixed)[2].get("id"), "1234abcd", "dropped")
        opts(self.fixed)[2]["id"] = "0badc0de"
        restore_escape_labels(self.orig, self.fixed, "Submissions")
        self.assertEqual(opts(self.fixed)[2].get("id"), "1234abcd", "changed")

    def test_an_id_the_model_invented_is_removed(self):
        opts(self.fixed)[0]["id"] = "feedface"
        opts(self.fixed).append({"action": "Turn to the knees", "when_to_use": "Late.", "targets_outcome": "Mount/Top", "id": "cafebabe"})
        restore_escape_labels(self.orig, self.fixed, "Submissions")
        self.assertNotIn("id", opts(self.fixed)[0], "on an existing option")
        self.assertNotIn("id", opts(self.fixed)[-1], "a new option carries none")
        self.assertEqual(opts(self.fixed)[-1]["action"], "Turn to the knees", "a new option passes through")

    def test_a_record_with_no_defender_is_left_alone(self):
        self.assertEqual(restore_escape_labels({"name": "X"}, {"name": "X"}, "Submissions"), 0)
        self.assertEqual(restore_escape_labels(self.orig, {"name": "X"}, "Submissions"), 0)

    # EKEY1-R1 (the PR #483 read, F1): an insertion, a deletion or a move before a rewording among a shared destination
    def test_an_option_inserted_first_and_a_shared_destination_reworded_puts_the_options_back_whole(self):
        self.assertEqual(sum(1 for o in opts(self.orig) if o["targets_outcome"] == opts(self.orig)[3]["targets_outcome"]), 3,
                         "premise: option 4 shares its destination with two others")
        opts(self.fixed)[3]["action"] = "Clasp your hands together to connect the arms"
        opts(self.fixed).insert(0, {"action": "Turn to your knees", "when_to_use": "Late.", "targets_outcome": "Mount/Top"})
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 4)
        self.assertEqual(opts(self.fixed), opts(self.orig), "the original options, whole: no player's answer moves")

    def test_an_option_deleted_and_a_shared_destination_reworded_puts_the_options_back_whole(self):
        opts(self.fixed)[3]["action"] = "Clasp your hands together to connect the arms"
        del opts(self.fixed)[0]
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 4)
        self.assertEqual(opts(self.fixed), opts(self.orig))

    def test_a_shared_destination_reworded_in_place_is_put_back_by_its_place_and_a_new_option_stays(self):
        # only the place step pairs it (its destination is shared and its words changed): the label comes back, and the
        # model's new option (another destination) is kept, where a whole put-back would have dropped it
        opts(self.fixed)[3]["action"] = "Clasp your hands together to connect the arms"
        opts(self.fixed).append({"action": "Turn to your knees", "when_to_use": "Late.", "targets_outcome": "Side Control/Bottom"})
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Submissions"), 1)
        self.assertEqual(opts(self.fixed)[3]["action"], opts(self.orig)[3]["action"])
        self.assertEqual(len(opts(self.fixed)), 5)
        self.assertEqual(opts(self.fixed)[-1]["action"], "Turn to your knees", "the new option stays")

    def test_only_records_that_make_escape_cards(self):
        opts(self.fixed)[1]["action"] = "Bridge hard and roll toward the trapped arm, then come up"
        before = copy.deepcopy(self.fixed)
        self.assertEqual(restore_escape_labels(self.orig, self.fixed, "Transitions"), 0, "a transition's options make no card")
        self.assertEqual(self.fixed, before)
        fam = dict(self.orig, is_family=True)
        self.assertEqual(restore_escape_labels(fam, self.fixed, "Submissions"), 0, "a family hub makes no card")
        self.assertEqual(self.fixed, before)


if __name__ == "__main__":
    unittest.main(verbosity=1)
