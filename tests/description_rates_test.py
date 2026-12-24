"""v1.425.0: no description carries a rate. A percent sign in one blocks, at the root and in every role, unless it is
part of a page's own name (100% Sweep). Run by tests/description_rates_py.test.mjs, which also proves a mutant red."""
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import validate_json as validator

ROLES = ("top", "bottom", "attacker", "defender")


class DescriptionsCarryNoRate(unittest.TestCase):
    def rates(self, data):
        return validator.validate_description_has_no_rate(data)

    def test_the_file_check_blocks_a_rate(self):
        # Through validate_json_file, the call every bot, `validate:json` and both deploys make.
        source = ROOT / "content/Submissions/Armbar/from Mount.json"
        data = json.loads(source.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory(prefix="description-rates-") as directory:
            path = Path(directory) / source.name
            for text, expected in ((data["description"], 0), (data["description"][:-14] + " at 55% success.", 1)):
                path.write_text(json.dumps({**data, "description": text}), encoding="utf-8")
                _, _, found = validator.validate_json_file(path, validator.load_schema("Submissions", source), "Submissions")
                self.assertEqual(sum("carries a rate" in error for error in found["blocking"]), expected, found["blocking"])

    def test_any_wording_and_every_role(self):
        for text in ("Beginner 30%, Advanced 70%.", "A sweep with 55% success rate.", "Success: 30/45/60%."):
            self.assertEqual(len(self.rates({"description": text})), 1, text)
            for role in ROLES:
                self.assertEqual(len(self.rates({"description": "Hold on.", role: {"description": text}})), 1, role)
        self.assertEqual(self.rates({"description": "No rate here.", "top": None}), [])

    def test_a_name_with_a_percent_sign_is_not_a_rate(self):
        self.assertEqual(validator._names_with_percent(), ("100% Sweep",))
        self.assertEqual(self.rates({"description": "The 100% Sweep starts low."}), [])
        self.assertEqual(len(self.rates({"description": "The 100% Sweep, at 55%."})), 1)

    def test_no_live_description_carries_a_rate(self):
        read, errors = 0, []
        for path in sorted((ROOT / "content").rglob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                sides = [data, *(data.get(role) for role in ROLES)]
                read += sum(isinstance(side, dict) and isinstance(side.get("description"), str) for side in sides)
                errors += [f"{path.name}: {error}" for error in self.rates(data)]
        self.assertGreater(read, 4000)
        self.assertEqual(errors, [])
        print(f"description rates: {read} live descriptions read, 0 with a rate")


if __name__ == "__main__":
    if "--mutate-no-check" in sys.argv:
        sys.argv.remove("--mutate-no-check")
        validator.validate_description_has_no_rate = lambda data: []
    unittest.main()
