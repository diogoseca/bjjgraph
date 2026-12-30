"""The historical listing review, migrated only by exact approved replacements."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from _restructure_supersession import RestructureSupersession
from _slug import slugify

# Owner-approved stale-spec migration: the listing-table claim is unchanged.
# Orchestrator reports/graph-restructure-plan.md:241,242,342 explicitly remove
# these listings INCLUDING their own tables; the generic techniques survive.
REMOVED = (
    ("Dead Orchard Control/Top", "Anaconda Choke"),
    ("Dead Orchard Control/Top", "Darce from Turtle"),
    ("Dead Orchard Control/Bottom", "Arm Extraction"),
    ("Leg Weave/Top", "Leg Weave Pass"),
    # N4 approved as proposed (D-429): graph-restructure-plan.md:427,464
    # removes these listings including their own tables (enumerated :1023-1025).
    ("Chill Dog/Bottom", "Granby to Closed Guard"),
    ("Chill Dog/Bottom", "Turtle to Guard"),
    ("Crackhead Control/Top", "Rolling Back Take"),
)
# reports/restructure-inverted-panel.md:52,54,100-102,186-188 (I4 G02/G06):
# retain the inverted listings and their approved tables on the named survivors.
ADDED = (
    ("Inverted Guard/Bottom", "Technical Stand-up"),
    ("Inverted Guard/Top", "Toreando Pass"),
)


def table(key, move, listing, e):
    """One listing's authored cell, in the panel table's shape."""
    return {
        "key": key, "move": move, "listing": listing, "share_here": e["attempt_probability"],
        "result": {"success_rate": e["success_rate"], "outcomes": [
            {"to": "/".join(slugify(s) for s in o["to"].split("/")),
             "gi": o["probability"]["gi"], "nogi": o["probability"]["nogi"], "result": o["result"]}
            for o in e["outcomes"]]},
    }


def expectations(root=ROOT):
    prov = json.loads((root / "calibration/listing_tables.json").read_text())
    dropped = {r["key"] for r in prov.get("dropped", [])}
    historical = {t["key"]: t for t in prov["tables"] if t["key"] not in dropped}
    assert len(historical) == 95, "the historical review receipt is unchanged"
    current = dict(historical)
    approval = RestructureSupersession(root)
    retired = []
    for hand, move in REMOVED + ADDED:
        row = approval.ledger["hands"][hand]
        role = hand.rsplit("/", 1)[1].lower()
        assert approval.hand(row["path"], role), f"no approved replacement: {hand}"
        listing = "/".join(slugify(s) for s in hand.split("/"))
        key = f"{move}@{listing}"
        if (hand, move) in REMOVED:
            assert any(e["transition"] == move and e.get("outcomes") for e in row["before"]), key
            assert all(e["transition"] != move for e in row["after"]), key
            removed = current.pop(key)  # missing historical rows fail, never silently skip
            if move == "Granby to Closed Guard":
                # G01's declared twin is Granby Roll to Guard; the canonical
                # duplicate is also retired (restructure-inverted-panel.md G01,
                # ORCH-415). Keep an explicit absence claim for that identity.
                path = "content/Transitions/Granby to Closed Guard.json"
                assert any(r["old_path"] == path for r in approval.ledger["retirements"]), path
                assert not (root / path).exists(), path
                removed = {**removed, "canonical_retired": True}
            retired.append(removed)
        else:
            assert key not in historical, f"the approved addition already existed: {key}"
            matches = [e for e in row["after"] if e["transition"] == move]
            assert len(matches) == 1 and matches[0].get("deal_here"), key
            current[key] = table(key, move, listing, matches[0])
    surviving = len(historical) - len(retired)
    assert surviving == 88 and surviving > 0, "every surviving historical table is exercised"
    assert len(retired) == 7 and len(current) == 90, "only the nine approved listing changes"
    # K2 batch 2 (v1.250.2): the owner's H1 to H52, read from their own approval, never a panel.
    later = json.loads((root / "calibration/graph_fixes_b2.json").read_text())
    # Every approved hand is compared exactly, here, because this is what CI runs: `hand()` raises on
    # any drift and refuses a hand the overlay does not hold. No workflow runs a historical apply path,
    # so until v1.250.2 this reached only the two Inverted Guard hands in ADDED. Controls, re-run at
    # v1.250.2 on this file: clean head rc=0; one Standing Position/Top share moved, sums kept, rc=1
    # "approved hand drift"; the overlay narrowed to the 5 phase-2 hands, rc=1 "no approved replacement".
    assert len(later["hands"]) == 20, "the batch's 20 hands"
    for hand, row in later["hands"].items():
        assert approval.hand(row["path"], hand.rsplit("/", 1)[1].lower()), f"no approved replacement: {hand}"
    for row in later["rows"]:
        hand, move = row["seat"], row["technique"]
        listing = "/".join(slugify(s) for s in hand.split("/"))
        key = f"{move}@{listing}"
        matches = [e for e in later["hands"][hand]["after"] if e["transition"] == move]
        assert key not in current and len(matches) == 1 and matches[0].get("deal_here"), key
        current[key] = table(key, move, listing, matches[0])
    assert len(later["rows"]) == 52 and len(current) == 142, "only batch 2's approved rows"
    # The corrected sides (v1.436.0): the same tables, with the other seat in the outcome each row names, and nothing else.
    sides = json.loads((root / "calibration/graph_side_corrections.json").read_text())
    for hand, row in sides["hands"].items():
        assert approval.hand(row["path"], hand.rsplit("/", 1)[1].lower()), f"no approved replacement: {hand}"
    seat = lambda to: "/".join(slugify(s) for s in to.split("/"))
    for row in sides["listings"]:
        key = f"{row['transition']}@{seat(row['seat'])}"
        was = current[key]
        hit = [o for o in was["result"]["outcomes"] if (o["to"], o["result"]) == (seat(row["from"]), row["result"])]
        assert len(hit) == 1 and row["from"].rsplit("/", 1)[0] == row["to"].rsplit("/", 1)[0], key
        current[key] = {**was, "result": {**was["result"], "outcomes": [
            {**o, "to": seat(row["to"])} if o is hit[0] else o for o in was["result"]["outcomes"]]}}
    assert len(sides["listings"]) == 17 and len(current) == 142, "only the corrected seats"
    return {"tables": list(current.values()), "retired": retired,
            "surviving": surviving, "added": len(ADDED) + len(later["rows"])}


if __name__ == "__main__":
    print(json.dumps(expectations()))
