"""Check the later owner-approved tables before bypassing historical calibration.

Historical ballots remain immutable. A superseded table is accepted only when the
live source still equals the complete replacement recorded in the approval ledger.
"""

import json
from pathlib import Path


class RestructureSupersession:
    def __init__(self, root: Path):
        self.root = root
        path = root / "calibration/graph_restructure_phase2.json"
        self.ledger = json.loads(path.read_text()) if path.exists() else {}
        self.hands = {
            (row["path"], hand.rsplit("/", 1)[1].lower()): row
            for hand, row in self.ledger.get("hands", {}).items()
        }
        # A LATER OWNER APPROVAL (K2 batch 2, v1.250.2) supersedes the same way and wins over an
        # older row for the same hand, whose `after` is history. `self.ledger` stays the restructure
        # receipt alone. 5 of its 20 hands were also restructure hands, which is why the overlay
        # exists; the other 15 are here so a historical apply path skips them rather than rewrites them.
        # tests/_listing_table_expectations.py compares all 20 in CI, which runs no apply path.
        later = root / "calibration/graph_fixes_b2.json"
        if later.exists():
            self.hands.update({
                (row["path"], hand.rsplit("/", 1)[1].lower()): row
                for hand, row in json.loads(later.read_text()).get("hands", {}).items()
            })
        self.techniques = {
            row["name"]: (path, row)
            for path, row in self.ledger.get("techniques", {}).items()
        }
        # THE CORRECTED SIDES (v1.431.0) come last and win over both: the same hands and moves, with the seat the outcome's own
        # sentence gives, or a move under the seat it starts from. Nothing but the seats differs from the older approval.
        sides = root / "calibration/graph_side_corrections.json"
        self.sides = json.loads(sides.read_text()) if sides.exists() else {}
        self.hands.update({
            (row["path"], hand.rsplit("/", 1)[1].lower()): row
            for hand, row in self.sides.get("hands", {}).items()
        })
        for path, row in self.sides.get("techniques", {}).items():
            older = self.techniques.get(row["name"], (path, {}))[1]
            self.techniques[row["name"]] = (path, {**older, "after": row["after"]})
        archive = root / "calibration/node_identity_retirements.json"
        self.retirements = {
            row["old_path"]: row["replacement_path"]
            for row in (json.loads(archive.read_text()).get("records", []) if archive.exists() else [])
        }
        self.checked = set()

    def hand(self, path: str, role: str, data=None) -> bool:
        if path in self.retirements:
            replacement = self.root / self.retirements[path]
            if (self.root / path).exists() or not replacement.is_file():
                raise SystemExit(f"[restructure] retirement drift: {path}")
            self.checked.add((path, "retired"))
            return True
        row = self.hands.get((path, role))
        if row is None:
            return False
        if data is None:
            data = json.loads((self.root / path).read_text())
        if data.get(role, {}).get("transitions") != row["after"]:
            raise SystemExit(f"[restructure] approved hand drift: {path} [{role}]")
        self.checked.add((path, role))
        return True

    def technique(self, name: str, votes=None) -> bool:
        match = self.techniques.get(name)
        if match is None:
            return False
        path, row = match
        data = json.loads((self.root / path).read_text())
        if any(data.get(key) != value for key, value in row["after"].items()):
            raise SystemExit(f"[restructure] approved technique drift: {path}")
        if votes is not None and "prior_after" in row:
            if votes.get(name, {}).get("prior") != row["prior_after"]:
                raise SystemExit(f"[restructure] approved prior drift: {name}")
        self.checked.add((path, "technique"))
        return True

    def report(self):
        print(f"[restructure] {len(self.checked)} superseding approval tables verified")
