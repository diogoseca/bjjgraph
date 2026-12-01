#!/usr/bin/env python3
"""THE QUESTION-LENGTH RATCHET (WORD1, after the rewording batches B1 to B3; the owner's card style U238 a): the number of
playable flashcard questions over 70 characters can only fall.

The owner's style holds a card's question to 70 characters: one fact, the position or move named first, and a question
that fits a tall phone's two-line question fold whole (CARD1 Part A). The schemas' hard limit stays 100, because 17,745
playable cards were still over 70 on 1 Dec 2026 (after B1 to B3 of scripts/rewrite_questions.py had reworded the 2,110
most-met texts), so the schema cannot say 70. This gate says it, as a ratchet: a long card may go, never come.

  python3 scripts/check_question_length.py --baseline-ref HEAD^1        # ci-validate (npm run validate:question-length)
  python3 scripts/check_question_length.py --accept --reason "<what moved it>"   # move the baseline to today's count

THE COUNT. Every flashcards array (scripts/_card_key.py's walk, the card-key gate's own) of every JSON file under
content/Positions, content/Submissions and content/Transitions: the three playable categories, scripts/rewrite_questions.py's
CATEGORIES (tests/question_length_gate.test.mjs pins the two equal). Principles and Systems cards are not dealt in the
game and are not counted. A card counts once per copy, so a long text on three decks counts three. A question's length is
Python's len(), in code points, as rewrite_questions.py measures it: "—" is one character, not three bytes.

THE RULE. The count must EQUAL `over_target` in tests/artifacts/question_length_baseline.json:
  - higher: FAILS. With --baseline-ref it names every card over 70 that the base did not hold over 70 in the same file.
  - lower: FAILS too, until the same change locks the gain in with --accept: a fall left unrecorded is room the next long
    card spends without a word, and "can only fall" would quietly mean "may climb back to the old figure".
  - --accept writes today's count, the date and the reason into the baseline (appended to `moves`). It refuses a reason
    under 10 characters and a count that has not moved. A rise is accepted the same way, never silently, and its reason
    must say why the card cannot be shorter. Never edit the baseline by hand.

ABSENCE MUST NOT READ AS A PASS (CLAUDE.md §6): it prints a positive count of files, arrays and cards read, and fails
below the baseline's `min_cards` (a walk that read a fraction of the corpus would otherwise pass with a low count), on an
unreadable content file, on a missing or malformed baseline, and on a --baseline-ref that is not a commit (never skipped).

Mutants (tests/question_length_gate.test.mjs; each red there): `>` made `>=` -> "exactly 70 characters is not over";
the fall branch removed -> "a fall fails until it is accepted"; the floor removed -> "fewer cards than the floor";
the categories widened to all of content/ -> "Principles and Systems cards are not counted"; length taken in UTF-8
bytes -> "exactly 70 characters is not over" (its em dash case); the naming removed -> "a rise fails and names the new
card"; a long card copied in its own file compared by set instead of by count -> the same test (its copied card);
a reason not required -> "--accept refuses a short reason"; an unknown base skipped -> "a base that is not a commit".
"""
from __future__ import annotations

import argparse
from collections import Counter
import datetime
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _atomic_io import atomic_write_json  # noqa: E402
from _card_key import flashcard_arrays, is_card  # noqa: E402

BASELINE = "tests/artifacts/question_length_baseline.json"
CATEGORIES = ("Positions", "Submissions", "Transitions")
TARGET = 70


def scan(root: Path):
    """(files, arrays, cards, Counter of (file, question) over TARGET, unreadable files)."""
    files = arrays = cards = 0
    over: Counter = Counter()
    bad = []
    for category in CATEGORIES:
        for f in sorted((root / "content" / category).rglob("*.json")):
            rel = f.relative_to(root).as_posix()
            try:
                data = json.loads(f.read_text())
            except (OSError, json.JSONDecodeError) as e:
                bad.append(f"{rel}: unreadable ({e})")
                continue
            files += 1
            for _path, arr in flashcard_arrays(data):
                arrays += 1
                for c in arr:
                    if is_card(c):
                        cards += 1
                        if len(c["question"]) > TARGET:
                            over[(rel, c["question"])] += 1
    return files, arrays, cards, over, bad


def _git(root: Path, *args: str):
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)


def new_since(root: Path, base: str, over: Counter):
    """The cards over TARGET now that the base did not hold over TARGET in the same file, as [(file, question)]. A file
    unchanged since the base holds none; a file the base lacks holds only new ones; a changed file is compared copy by
    copy (a long card duplicated in its own file is one new card)."""
    listed = _git(root, "ls-tree", "-r", "--name-only", base, "--", "content")
    diff = _git(root, "diff", "--name-only", "--no-renames", base, "--", "content")
    if listed.returncode or diff.returncode:
        raise RuntimeError((listed.stderr or diff.stderr).strip()[:200])
    at_base, changed = set(listed.stdout.splitlines()), set(diff.stdout.splitlines())
    out = []
    for rel in sorted({f for f, _q in over}):
        mine = Counter({q: n for (f, q), n in over.items() if f == rel})
        if rel in at_base and rel not in changed:
            continue
        then: Counter = Counter()
        if rel in at_base:
            shown = _git(root, "show", f"{base}:{rel}")
            if shown.returncode:
                raise RuntimeError(f"{rel} at {base} could not be read: {shown.stderr.strip()[:200]}")
            for _path, arr in flashcard_arrays(json.loads(shown.stdout)):
                then.update(c["question"] for c in arr if is_card(c) and len(c["question"]) > TARGET)
        for q, n in (mine - then).items():
            out.extend([(rel, q)] * n)
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--baseline-ref", default=None, help="name the new long cards against this commit (CI: HEAD^1)")
    ap.add_argument("--accept", action="store_true", help="move the baseline to today's count (needs --reason)")
    ap.add_argument("--reason", default="", help="with --accept: what moved the count")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent), help=argparse.SUPPRESS)
    a = ap.parse_args()
    root = Path(a.root)

    bpath = root / BASELINE
    try:
        baseline = json.loads(bpath.read_text())
        allowed, floor = baseline["over_target"], baseline["min_cards"]
        if not (isinstance(allowed, int) and isinstance(floor, int) and isinstance(baseline.get("moves"), list)):
            raise ValueError("over_target and min_cards must be integers and moves a list")
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"question length: FAILED — the baseline {BASELINE} is missing or malformed ({e})")
        return 1
    if a.baseline_ref is not None and _git(root, "rev-parse", "--verify", "--quiet", a.baseline_ref + "^{commit}").returncode:
        print(f"question length: FAILED — the base {a.baseline_ref!r} is not a commit here (fetch it): never skipped")
        return 1

    files, arrays, cards, over, bad = scan(root)
    n = sum(over.values())
    print(f"question length: {cards:,} playable cards in {arrays:,} flashcards arrays of {files:,} files "
          f"({', '.join(CATEGORIES)}); {n:,} over {TARGET} characters ({len({q for _f, q in over}):,} texts); "
          f"baseline {allowed:,}")
    if bad:
        for line in bad:
            print(f"  {line}")
        print("question length: FAILED — a content file could not be read, so the count is not the corpus's")
        return 1
    if cards < floor:
        print(f"question length: FAILED — {cards:,} cards read, under the floor of {floor:,}: a walk that read a fraction "
              "of the corpus (or none of it) must not pass with a low count")
        return 1

    if a.accept:
        reason = a.reason.strip()
        if len(reason) < 10:
            print("question length: REFUSED — --accept needs --reason \"<what moved the count>\" (10 characters or more)")
            return 1
        if n == allowed:
            print(f"question length: REFUSED — nothing to accept: the count is the baseline's, {n:,}")
            return 1
        baseline["moves"].append({"date": datetime.date.today().isoformat(), "from": allowed, "to": n, "reason": reason})
        baseline["over_target"] = n
        atomic_write_json(bpath, baseline)
        print(f"question length: ACCEPTED — the baseline moves {allowed:,} -> {n:,} "
              f"({'a RISE: ' if n > allowed else ''}{reason})")
        return 0

    if n > allowed:
        print(f"question length: FAILED — {n - allowed:,} more playable question(s) over {TARGET} characters than the "
              f"baseline allows. Write each in {TARGET} or fewer (the position or move first, one fact); a card that "
              "truly cannot be shorter is accepted only with --accept --reason.")
        if a.baseline_ref is None:
            print("  run with --baseline-ref <the base commit> to name them")
        else:
            try:
                new = new_since(root, a.baseline_ref, over)
            except RuntimeError as e:
                print(f"  the new cards could not be named against {a.baseline_ref}: {e}")
                return 1
            print(f"  {len(new):,} card(s) over {TARGET} that {a.baseline_ref} did not hold over {TARGET} in the same file:")
            for rel, q in new:
                print(f"  {rel}: ({len(q)}) {q}")
        return 1
    if n < allowed:
        print(f"question length: FAILED — {allowed - n:,} fewer than the baseline: lock the gain in this same change with "
              f"python3 scripts/check_question_length.py --accept --reason \"<what shortened them>\"")
        return 1
    print(f"question length: OK — {n:,} over {TARGET}, as the baseline holds")
    return 0


if __name__ == "__main__":
    sys.exit(main())
