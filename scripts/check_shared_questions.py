#!/usr/bin/env python3
"""THE SHARED-QUESTION GATE (SHARE1, v1.329.0; the owner's U239 a): one question, one answer.

A card's progress is filed under its KEY (scripts/_card_key.py: its `id`, else the hash of its question), and the app
credits every deck whose card holds that key at once (the manifest's `shared` index: one grade, one schedule row per
deck). So when two cards share a question TEXT or a KEY but give DIFFERENT answers, a player who learned one is credited
for the other, and two decks ask the same words for two different facts. On 1 Dec 2026, 75 texts did (165 cards): 20 were
two facts and were split (each copy now names its move, the most-met card in gi keeps the key), 55 are one fact said two
ways and stay one card, reviewed. This gate keeps it so.

  python3 scripts/check_shared_questions.py      # ci-validate; also the reviewed list's only reader in this repository

EVERY CARD, BY TEXT AND BY KEY. Every content/**/*.json flashcards array (the card-key gate's own walk) is read. Cards are
grouped twice: by their question text and by their key. A group of two or more cards whose answers differ (the
`answer_line`, else the full `answer`, stripped) FAILS unless a reviewed row in tests/artifacts/shared_questions.json
names exactly its copies, by file, array and the card's index there. The index (not the text) is the identity, so a
reviewed text reworded on every copy (scripts/rewrite_questions.py rewrites in place) and a card appended to an array (the
content bot appends) leave the row matching; a card deleted before a copy shifts it, and the row then fails until it is
reviewed again. Grouping by KEY is what catches a split copy given back the old key: the
card-key gate passes that (its "wrong id" hole: at the base every copy held that key) and so does the emitter, while
here the key's group then holds two answers. Grouping by TEXT catches a question copied onto a card with an id of its own.
A group whose copies all give one answer is an honest share (one fact, one credit) and is only counted.

A ROW THAT MATCHES NOTHING FAILS (a stale row would let a future group with the same copies through unread), and so does
a row without a key, a verdict "one fact", a reason, and an answer line for every copy. When a reviewed text is reworded,
its copies stay the same, so its row still matches: rewording keeps every copy's key (scripts/rewrite_questions.py).

A ROW REVIEWED WHAT IT STORES, NOT WHAT SITS AT ITS PLACES NOW (the PR #484 reader's fault, v1.329.0). Matching by place
alone let a reviewed copy's answer be rewritten into another fact and pass under the old review: two answers, one key, one
credit, unread. So every matched row's copies must still give the answer line it stores and still hold the key it reviewed;
a copy whose answer or key moved since FAILS, naming the row, until it is reviewed again (two facts: split it; one fact:
store the new answer line). The question text is not compared: rewording in place keeps the key, and the row with it.

ABSENCE MUST NOT READ AS A PASS (CLAUDE.md §6): it prints a positive count of files, arrays, cards and groups, and fails on
zero cards, on a missing or unreadable list, and on a list with no rows array.

Mutants (tests/shared_questions_gate.test.mjs; each red there): grouping by key removed → "a split copy given back the old
key"; grouping by text removed → "a question copied onto a card with an id of its own"; a row matched by any overlap
instead of its exact copies → "a reviewed text copied onto one more card"; the stale-row check removed → "a row that
matches nothing"; the zero-card floor removed → "no content at all"; the stored answer line not compared → "a reviewed
copy's answer rewritten"; the reviewed key not compared → the same test's copy given an id of its own; a list without a
rows array read as empty → "no content at all" (its no-rows case).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _card_key import card_key, flashcard_arrays, is_card  # noqa: E402

LIST = "tests/artifacts/shared_questions.json"


def answer_of(card: dict) -> str:
    return (card.get("answer_line") or card.get("answer") or "").strip()


def where(copies) -> tuple:
    """A group's identity: the (file, array, index) of each of its copies."""
    return tuple(sorted((c["file"], c["array"], int(c["index"])) for c in copies))


def check(root: Path, list_path: Path) -> int:
    files = sorted((root / "content").rglob("*.json"))
    arrays = 0
    copies = []
    faults: list[str] = []
    for f in files:
        try:
            data = json.loads(f.read_text())
        except (OSError, json.JSONDecodeError) as e:
            faults.append(f"{f.relative_to(root)}: unreadable ({e})")
            continue
        for path, arr in flashcard_arrays(data):
            arrays += 1
            for i, c in enumerate(arr):
                if is_card(c):
                    copies.append({"file": str(f.relative_to(root)), "array": "/".join(map(str, path)), "index": i,
                                   "question": c["question"], "key": card_key(c), "answer": answer_of(c)})
    print(f"shared questions: {len(copies):,} cards in {arrays:,} flashcards arrays of {len(files):,} files")
    if not copies:
        print("shared questions: FAILED — no card was read: a check that looked at nothing must not read as a pass")
        return 1
    try:
        listed = json.loads((root / list_path).read_text())
        rows = listed["rows"]
        assert isinstance(rows, list)
    except (OSError, json.JSONDecodeError, KeyError, TypeError, AssertionError) as e:
        print(f"shared questions: FAILED — the reviewed list {list_path} cannot be read ({e!r}): never skipped")
        return 1

    groups: dict[tuple, dict] = {}            # identity -> {"by": {...}, "copies": [...]}
    for by in ("question", "key"):
        held: dict[str, list] = {}
        for c in copies:
            held.setdefault(c[by], []).append(c)
        for v, cs in held.items():
            if len(cs) > 1:
                g = groups.setdefault(where(cs), {"by": set(), "copies": cs})
                g["by"].add(by)
    one = [g for g in groups.values() if len({c["answer"] for c in g["copies"]}) == 1]
    two = [g for g in groups.values() if len({c["answer"] for c in g["copies"]}) > 1]

    reviewed = {}
    for n, r in enumerate(rows):
        cs = r.get("copies") if isinstance(r, dict) else None
        if (not cs or not isinstance(cs, list) or r.get("verdict") != "one fact" or not r.get("reason")
                or not isinstance(r.get("key"), str) or not all(isinstance(c, dict) and isinstance(c.get("answer_line"), str) for c in cs)):
            faults.append(f"{list_path} row {n}: needs a key, copies each with its answer line, verdict \"one fact\" and a reason")
            continue
        reviewed.setdefault(where(cs), []).append(n)
    at = {(c["file"], c["array"], c["index"]): c for c in copies}
    matched = set()
    for g in two:
        ident = where(g["copies"])
        if ident in reviewed:
            matched.add(ident)
            for n in reviewed[ident]:     # the row reviewed the answers and the key it stores, not whatever sits there now
                for st in rows[n]["copies"]:
                    cur = at[(st["file"], st["array"], int(st["index"]))]
                    if st["answer_line"].strip() != cur["answer"] or cur["key"] != rows[n]["key"]:
                        faults.append(
                            f"{list_path} row {n}: {cur['file']} {cur['array']}[{cur['index']}] moved since it was reviewed "
                            f"(answer {st['answer_line'][:40]!r} → {cur['answer'][:40]!r}, key {rows[n]['key']} → {cur['key']}): "
                            "re-review it (two facts: split; one fact: store the new answer line)")
            continue
        c0 = g["copies"][0]
        faults.append(
            f"{len(g['copies'])} cards share a {' and a '.join(sorted(g['by']))} but give different answers, and no reviewed "
            f"row names exactly them: {c0['question'][:80]!r} in "
            + "; ".join(f"{c['file']} {c['array']}[{c['index']}] → {c['answer'][:40]!r}" for c in g["copies"])
            + ". Two facts: give each copy its own question (naming its move) and every copy but the most-met an id of "
              "its own. One fact: review it into " + str(list_path))
    for ident, ns in reviewed.items():
        if ident not in matched:
            faults.append(f"{list_path} row(s) {ns}: match no group of cards that give different answers (stale: remove "
                          f"the row, or the copies moved)")
        elif len(ns) > 1:
            faults.append(f"{list_path} rows {ns}: name the same copies twice")
    print(f"shared questions: {len(groups)} groups of 2+ cards (by question or key): {len(one)} give one answer, "
          f"{len(two)} give different answers, {len(matched)} of them reviewed ({len(rows)} rows in {list_path})")
    if faults:
        print(f"shared questions: FAILED — {len(faults)} fault(s):")
        for line in faults[:40]:
            print("  · " + line)
        if len(faults) > 40:
            print(f"  … and {len(faults) - 40} more")
        return 1
    print("shared questions: OK")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent), help=argparse.SUPPRESS)
    ap.add_argument("--list", default=LIST, help="the reviewed list, relative to the root")
    a = ap.parse_args()
    return check(Path(a.root), Path(a.list))


if __name__ == "__main__":
    sys.exit(main())
