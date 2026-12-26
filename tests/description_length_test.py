"""No description is longer than 160 characters, at the root and in every role; the schemas carry the same
number, and the empty form of a new move asks for its lines instead of shipping a formula. Run by
tests/description_length_py.test.mjs, which also proves two mutants red."""
import contextlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import explode_graph_connections as exploder
import regenerate_content_json as generator
import validate_json as validator

ROLES = ("top", "bottom", "attacker", "defender")
# One live file per category and per side that carries a description: the check has to reach every one of them.
KINDS = [
    ("Positions", "Positions/Mount.json", ("", "top", "bottom")),
    ("Transitions", "Transitions/Mount to Armbar.json", ("", "attacker", "defender")),
    ("Submissions", "Submissions/Armbar/from Mount.json", ("", "attacker", "defender")),
    ("Submissions", "Submissions/Armbar.json", ("",)),
    ("Principles", "Principles/Frames.json", ("",)),
    ("Learning", "Learning/Funneling.json", ("",)),
    ("Systems", "Systems/Twister System.json", ("",)),
]


def sides(data):
    return [("", data), *((role, data.get(role)) for role in ROLES if isinstance(data.get(role), dict))]


class DescriptionsFitASearchResult(unittest.TestCase):
    def blocked(self, category, source, data):
        # Through validate_json_file, the call every bot, `validate:json` and both deploys make.
        with tempfile.TemporaryDirectory(prefix="description-length-") as directory:
            path = Path(directory) / source.name
            path.write_text(json.dumps(data), encoding="utf-8")
            _, _, found = validator.validate_json_file(path, validator.load_schema(category, source), category)
        return [error for error in found["blocking"] if "at most 160" in error]

    def test_one_character_too_many_blocks_on_every_side_of_every_category(self):
        for category, name, where in KINDS:
            source = ROOT / "content" / name
            for side in where:
                for length, expected in ((160, 0), (161, 1)):
                    data = json.loads(source.read_text(encoding="utf-8"))
                    (data[side] if side else data)["description"] = "x" * (length - 1) + "."
                    with self.subTest(file=name, side=side or "page", length=length):
                        self.assertEqual(len(self.blocked(category, source, data)), expected)

    def test_every_schema_carries_the_same_number(self):
        read = 0
        for path in sorted((ROOT / "templates").rglob("*.json")):
            schema = json.loads(path.read_text(encoding="utf-8"))
            for side, part in sides(schema.get("properties", {}) if isinstance(schema, dict) else {}):
                field = (part.get("properties", {}) if side else part).get("description")
                if isinstance(field, dict) and field.get("type") == "string":
                    read += 1
                    self.assertEqual(field.get("maxLength"), validator.DESCRIPTION_MAX, f"{path.name} {side or 'page'}")
        self.assertEqual(read, 19)

    def test_the_empty_form_of_a_new_move_asks_for_its_lines(self):
        longest = max((path.stem for path in (ROOT / "content/Transitions").rglob("*.json")), key=len)
        forms = [generator.create_transition_stub(longest, "Mount/Top", "Side Control/Top")]
        with tempfile.TemporaryDirectory(prefix="empty-form-") as directory, contextlib.redirect_stdout(io.StringIO()):
            before, exploder.TRANSITIONS_PATH = exploder.TRANSITIONS_PATH, Path(directory)
            try:
                exploder.apply_actions([{"action": "create_stub", "name": longest, "from_position": "Mount/Top", "to_position": "Side Control/Top"}], {}, {})
            finally:
                exploder.TRANSITIONS_PATH = before
            forms.append(json.loads((Path(directory) / f"{longest}.json").read_text(encoding="utf-8")))
        for form in forms:
            for side in ("", "attacker", "defender"):
                text = (form[side] if side else form)["description"]
                self.assertRegex(text, r"^TODO: Add ")
                self.assertLessEqual(len(text), validator.DESCRIPTION_MAX, text)

    def test_every_live_description_fits(self):
        read, errors = 0, []
        for path in sorted((ROOT / "content").rglob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                read += sum(isinstance(side.get("description"), str) for _, side in sides(data))
                errors += [f"{path.name}: {error}" for error in validator.validate_description_fits(data)]
        self.assertGreater(read, 4000)
        self.assertEqual(errors, [])
        print(f"description length: {read} live descriptions read, 0 over {validator.DESCRIPTION_MAX}")


if __name__ == "__main__":
    if "--mutate-no-check" in sys.argv:
        sys.argv.remove("--mutate-no-check")
        validator.validate_description_fits = lambda data: []
    if "--mutate-page-only" in sys.argv:
        sys.argv.remove("--mutate-page-only")
        whole = validator.validate_description_fits
        validator.validate_description_fits = lambda data: whole({"description": data.get("description")})
    unittest.main()
