#!/usr/bin/env python3
"""THE CARD-KEY GATE (CARD1-S2, v1.303.0): no edit to content/ may take a flashcard's progress away from its players.

A card's progress (its grade, its schedule, its place among the decks that share it) is filed under its KEY: its `id`
when it carries one, else the hash of its question (scripts/_card_key.py). Before v1.303.0 the key was always the hash,
so every reworded question reset that card for every player (the v1.182.2 sweep orphaned 10,679 of them, DUE1). Now a
reworded card keeps its key by carrying `id: <the key of the text it replaced>`, and this gate fails an edit that does
not.

  python3 scripts/check_card_keys.py                       # 1 only: the keys of every flashcards array as they stand
  python3 scripts/check_card_keys.py --baseline-ref HEAD^1 # 1, and 2: every card against the base commit (ci-validate)

1. EVERY ARRAY AS IT STANDS (every content/**/*.json, every array under a key starting "flashcards"): an `id` is 8 lowercase
   hex digits; no key is held by two DIFFERENT questions (a duplicate id, or an id equal to another live card's text hash:
   the app would merge the two cards' progress). The neural emitter refuses the same on the wire decks it blends.
2. EVERY CARD AGAINST THE BASE (`--baseline-ref`): each card of each file at the base is paired with the working tree's
   (`pair_changes`): kept by its key, or else its id dropped or changed, or its question reworded without its id: those
   FAIL, naming the file, the array, the old question and the id to write. A card deleted or added is allowed, and
   counted. A file unchanged since the base counts its cards as compared (they are byte-identical; git says so).

ABSENCE MUST NOT READ AS A PASS (CLAUDE.md §6): both halves print a positive count and fail on zero arrays checked, zero
cards checked, or (with a base) zero cards compared; a base that cannot be read fails, it is never skipped. In CI the base
is HEAD^1, which on a pull request is the base branch's tip (ci-validate checks out two commits) and on a push the
previous commit; scripts/ci-local.sh replays it against the merge-base with origin/dev.

Mutants (tests/card_keys_gate.test.mjs runs this file on fixture trees; each red there): the id check dropped from
`array_faults`; step 1 (the same answer) dropped from `pair_changes`; the zero-compared floor removed.

3. THE ESCAPE CARDS (EKEY1, v1.334.0; `check_escapes`): every submission's escape cards, compiled at the base and here, each
   side by its OWN scripts/submission_choices.py, and paired by `pair_escapes`: kept by key; the same label with another
   key fails (an id dropped or changed); an authored id must be a key the submission's escapes held at the base, and
   nothing else, so a wrong first id, an id changed on a later rewording (the PR #483 read, F2) and an id equal to the
   card's own new label hash (its re-check, N1) fail, and a new escape needs no id; and a card gone with a card at its
   destination that carries no id fails closed, naming both ways out (F1: until then an option inserted or deleted
   before a rewording sharing a destination passed, and 821 of the 1,049 escapes share one): its old key on it, or a
   replacement RECORDED with its reason in tests/artifacts/escape_replacements.json (`--accept-escape-replacement`),
   which the reviewer reads in the diff. A clipped card's `escape_clips` row must follow its rename. STILL PASSES,
   knowingly: a rewording that also moves the card to another destination (read as one card deleted and another
   added); a renamed submission (a new state: the ordinals' rule, not this key's); and a rewording an author records as
   a replacement (the record is the author's word, and the reviewer's to question).
   Mutants (tests/escape_keys_gate.test.mjs; each red there, named in the archive's v1.334.0 entry).

BEFORE THE FIRST ID (CARD1 slice 4, the first content `id`; none of this is built yet: the PR #469 read measured each case,
its report's F2, F4, F5 and F6). Content carries no id today, so these gaps cost no player anything yet.
  · THE ID RULE IS MISSING. A card's id must be its own key at the base, or a key no other card in the corpus holds. Today
    this gate PASSES:
      - a reworded card with a WRONG id (any 8 hex): the old card counts as deleted, the new one as added, and its players'
        progress is orphaned;
      - an id equal to ANOTHER file's card text hash: `array_faults` and the emitter's `_card_key_census` see one array or
        deck only, so the shared index joins that unrelated card's group. A shared question reworded in one deck, its old
        text still in another, looks the same from one file and is right; only the base tells them apart;
      - a card reworded, its answer edited and moved, in one commit (no pairing step finds it).
    It FALSE-FAILS one honest edit: replacing the last card in place (deleted, and a new one added at its index) reads as
    a rewording. The way out is in its message: an id of its own.
  · WHERE IT RUNS. The base `HEAD^1` sees only the LAST commit of a multi-commit push to dev, and the bots' PRs run no
    ci-validate at all: they open with the workflow token, which starts no workflow. Before the first id, run this gate
    where the bots' PRs are checked, against the merge-base. (The bot cannot write an id today:
    `restore_questions` strips every id the original does not carry, in any array, and the schema it is shown leaves
    `id` out.)
  · THE EMITTER DEDUPES BY TEXT, THEN REFUSES BY KEY. `_blend_deck` and `dedupe_flashcards` (and the hub curation) dedupe
    a deck's cards by their question text; `_card_key_census` then refuses two texts under one key in one deck. So a
    question held by two tiers of one wire deck, with only one copy reworded, stops the emit, loudly. There are 0 such
    texts on the wire today (all 93 sit on hub nodes, which the wire does not carry). Before the first id: dedupe by
    `_card_key`, or have the rewrite reword every copy of a text.
  · `was:` IS NOT BUILT. A card merged from two cannot inherit the second one's progress, so no edit may merge two cards
    until that field exists. A split works today: one card keeps the id and the other takes an id of its own.
  · THE DEPLOY RULE. No id ships until production has run a build at or after v1.301.5 through at least one deploy. A
    v1.298.0 tab left open across the deploy that carries the first id loads the new deck lazily and DELETES the key's
    grade; on a device only that tab uses, the grade is gone for good. So: promote a build at or after v1.301.5, then
    ship ids no earlier than the promotion after it.
"""
from __future__ import annotations

import argparse
import io
import json
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _card_key import CARD_ID, array_faults, card_key, flashcard_arrays, is_card, pair_changes  # noqa: E402


def _git(root: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True)


def _at(o, path):
    for k in path:
        if isinstance(o, dict) and k in o:
            o = o[k]
        elif isinstance(o, list) and isinstance(k, int) and 0 <= k < len(o):
            o = o[k]
        else:
            return None
    return o


# ── ESCAPE CARDS (EKEY1, v1.334.0) ────────────────────────────────────────────────────────────────────────────────────────
# A player's answers on an escape card (the defender's way out of a submission) are filed under "e" + the escape's KEY in
# the `moves` record: the choice's `k` when the wire carries one, else fnv1a32 of its printed label (neural/src/app.src.jsx
# `_moveKey`). The label is not authored: `short_response` (scripts/submission_choices.py) clips it from the defensive
# option's `action`, so an edit to that action's opening words, or to `short_response` itself, re-keys the card for every
# player. So each side is compiled by ITS OWN code: the working tree's scripts/, and the base's scripts/ as committed there.
# The driver runs in a subprocess, so the two sides' modules never meet in one interpreter.
ESCAPE_CODE = "scripts/submission_choices.py"
_ESCAPE_DRIVER = r'''
import json, sys
from pathlib import Path
root = Path(sys.argv[1]); sys.path.insert(0, str(root / "scripts"))
from submission_choices import compile_defenses
cat = json.loads((root / "neural/submission-states.json").read_text())
out = {}
for p in sorted((root / "content/Submissions").rglob("*.json")):
    rel = str(p.relative_to(root))
    try:
        d = json.loads(p.read_text())
    except Exception as e:
        out["!" + rel] = {"file": rel, "error": "unreadable: %s" % e, "clips": []}
        continue
    if not isinstance(d, dict) or d.get("is_family") or not d.get("outcomes"):
        continue
    dfn = d.get("defender") if isinstance(d.get("defender"), dict) else {}
    rows = dfn.get("escape_clips") if isinstance(dfn.get("escape_clips"), list) else []
    clips = [r.get("escape") for r in rows if isinstance(r, dict)]
    try:
        ch = compile_defenses(d, None, cat)
        over = cat["defense_overrides"].get(d["name"])
        opts = dfn.get("defensive_options") if isinstance(dfn.get("defensive_options"), list) else []
        for i, c in enumerate(ch):
            row = over[i] if over is not None and i < len(over) else (opts[c["detail"]] if isinstance(c.get("detail"), int) and c["detail"] < len(opts) else None)
            if isinstance(row, dict) and "id" in row:
                c = ch[i] = dict(c, _aid=row["id"])   # the authored id, for the gate's id rule (never on the wire)
        out[d["name"]] = {"file": rel, "choices": ch, "clips": clips}
    except Exception as e:
        out[d["name"]] = {"file": rel, "error": str(e), "clips": clips}
print(json.dumps(out))
'''


def _escape_key(c: dict) -> str:
    """An escape's key, as the app files it (`_moveKey`: `cardKey({k, q: label})`): its `k` when it is one, else the label's
    hash. The hash is the emitter's own."""
    from _neural_content import fnv1a32
    k = c.get("k")
    return k if isinstance(k, str) and CARD_ID.match(k) else fnv1a32(c["label"])


def _compile_escapes(tree: Path) -> dict | str:
    """{submission name: {file, choices | error, clips}} for one tree, by that tree's own code; a string when it could not
    run at all."""
    r = subprocess.run([sys.executable, "-I", "-B", "-c", _ESCAPE_DRIVER, str(tree)], capture_output=True, text=True)
    if r.returncode != 0:
        return (r.stderr.strip().splitlines() or ["no output"])[-1][:300]
    try:
        return json.loads(r.stdout)
    except json.JSONDecodeError:
        return "its output was not JSON"


def _similar(a: str, b: str) -> float:
    import difflib
    return difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio()


def pair_escapes(old: list, new: list, name: str = "", replaced=frozenset()) -> dict:
    """Pair one submission's escape cards before and after an edit, and say which change takes a card's rows away.
    A card is the same card when its KEY is unchanged (a reworded label that carries its id keeps it). Of the cards left:
      0. THE SAME LABEL, another key: its id was dropped or changed;
      1. THE ID RULE (EKEY1-R1, the PR #483 read, F2; R2, its re-check, N1): an authored id (`_aid`) is a key this
         submission's escapes held at the base (a rewording keeps the key the card has always had: its first id is its
         key at the base, and an id never changes after), and nothing else. A new escape needs NO id. Any other id
         orphans the card it rewords: a wrong first id, an id replaced by the hash of the label it just replaced, and
         (N1) an id equal to the card's own NEW label hash, which R1 accepted as "a new escape declaring itself" and so
         could not tell from a rewording that took the wrong one of its two printed ids;
      2. FAIL CLOSED BY DESTINATION (EKEY1-R1, F1): a card gone at the base and a card at the same destination that
         carries no id (or, when the gone card carried one, any card there) is a rewording the gate cannot tell from a
         replacement, so it FAILS and names both ways out. Until R1 this paired by the option's absolute index and by a
         destination held once on each side; 821 of the 1,049 escapes share a destination with a sibling, so an option
         inserted, deleted or moved before a reworded one passed. Within a destination, the cards pair by the closest
         label, so a reordered list names each card's own id.
         A REPLACEMENT IS EXPLICIT (R2): a card the author means to replace with a new escape at the same destination is
         recorded, with its reason, in tests/artifacts/escape_replacements.json (`--accept-escape-replacement`), where
         the reviewer reads it in the diff; a recorded key that is gone counts as deleted and meets no new card.
    What is left is a card deleted, or a card added: both allowed, and counted. Returns {compared, kept, reworded,
    deleted, added, faults: [sentence], renamed: [(old, new)] (kept by its key, its label changed)}."""
    used = [False] * len(new)
    nkeys: dict[str, list[int]] = {}
    for j, c in enumerate(new):
        nkeys.setdefault(_escape_key(c), []).append(j)
    left, renamed = [], []
    for i, oc in enumerate(old):
        j = next((j for j in nkeys.get(_escape_key(oc), []) if not used[j]), None)
        if j is None:
            left.append(i)
            continue
        used[j] = True
        if new[j]["label"] != oc["label"]:
            renamed.append((oc, new[j]))
    kept = len(old) - len(left)
    faults = []
    # 0. the same label, another key
    for i in list(left):
        j = next((j for j in range(len(new)) if not used[j] and new[j]["label"] == old[i]["label"]), None)
        if j is not None:
            used[j] = True; left.remove(i)
            faults.append(f"its id was dropped or changed: {old[i]['label']!r} keeps its key: write \"id\": \"{_escape_key(old[i])}\"")
    # 1. the id rule
    base_keys = {_escape_key(c) for c in old}
    for j, c in enumerate(new):
        aid = c.get("_aid")
        if used[j] or aid is None or aid in base_keys:
            continue
        near = [i for i in left if old[i].get("to") == c.get("to")] or left
        i = max(near, key=lambda i: _similar(old[i]["label"], c["label"]), default=None)
        used[j] = True
        if i is None:
            faults.append(f"{c['label']!r} carries the id {aid}, which no escape of this submission held at the base: a new escape "
                          "needs no id, so remove it")
        else:
            left.remove(i)
            faults.append(f"{c['label']!r} carries the id {aid}, which no escape of this submission held at the base: an id is the "
                          f"key the card has always had and never changes; if it rewords {old[i]['label']!r}, write \"id\": "
                          f"\"{_escape_key(old[i])}\"; a new escape needs no id")
    # a replacement recorded in tests/artifacts/escape_replacements.json: that card is deleted, and meets no new card
    rep = [i for i in left if _escape_key(old[i]) in replaced]
    left = [i for i in left if i not in rep]
    # 2. fail closed by destination: every leftover old card meets the leftover new cards at its destination, closest first
    pairs = []
    for i in left:
        keyed = "k" in old[i]
        for j in range(len(new)):
            if not used[j] and new[j].get("to") == old[i].get("to") and (keyed or new[j].get("_aid") is None):
                pairs.append((_similar(old[i]["label"], new[j]["label"]), -i, -j, i, j))
    taken_i = set()
    for _r, _a, _b, i, j in sorted(pairs, reverse=True):
        if i in taken_i or used[j]:
            continue
        taken_i.add(i); used[j] = True
        oc, nc = old[i], new[j]
        # the two ways out, and NEVER a hash for the new escape (R2, N1): it needs no id, and its replacement is recorded
        replace = (f"If it is a new escape replacing that one (a new escape needs no id), record the replacement: python3 "
                   f"scripts/check_card_keys.py --accept-escape-replacement {json.dumps(name)} {_escape_key(oc)} --reason \"<why>\"")
        if "k" in oc:
            faults.append(f"{oc['label']!r} carried the id {oc['k']} and is gone, and {nc['label']!r} appeared at its destination "
                          f"({oc.get('to')}): an id never changes; if it is that escape reworded, write \"id\": \"{oc['k']}\" on it. {replace}")
        else:
            faults.append(f"its label was reworded without its id, or it was replaced: {oc['label']!r} is gone and {nc['label']!r} "
                          f"appeared at the same destination ({oc.get('to')}) with no id. If it is that escape reworded, write "
                          f"\"id\": \"{_escape_key(oc)}\" on it. {replace}")
    left = [i for i in left if i not in taken_i]
    return {"compared": len(old), "kept": kept, "reworded": len(renamed), "deleted": len(left) + len(rep), "replaced": len(rep),
            "added": sum(1 for u in used if not u), "faults": faults, "renamed": renamed}


REPLACEMENTS = "tests/artifacts/escape_replacements.json"


def read_replacements(root: Path) -> dict | str:
    """{submission name: frozenset(old keys)} from the record, or why it is not valid. No file is an empty record."""
    p = root / REPLACEMENTS
    if not p.exists():
        return {}
    try:
        rows = json.loads(p.read_text()).get("replacements")
    except (OSError, json.JSONDecodeError, AttributeError) as e:
        return f"unreadable ({e})"
    if not isinstance(rows, list):
        return "no `replacements` list"
    out: dict[str, set] = {}
    for r in rows:
        if not (isinstance(r, dict) and isinstance(r.get("submission"), str) and isinstance(r.get("old_key"), str)
                and CARD_ID.match(r["old_key"]) and isinstance(r.get("reason"), str) and r["reason"].strip()):
            return f"an entry needs a submission, an 8-hex old_key and a reason: {r!r}"
        out.setdefault(r["submission"], set()).add(r["old_key"])
    return {k: frozenset(v) for k, v in out.items()}


def accept_replacement(root: Path, submission: str, old_key: str, reason: str) -> int:
    """Record that `old_key`'s escape in `submission` is REPLACED by a new escape at its destination (EKEY1-R2): its
    players' answers stay under a key nothing reads, by the author's word, which the reviewer reads in the diff."""
    if not reason.strip():
        print("escape keys: --accept-escape-replacement needs --reason \"why this escape is a new card, not a rewording\"")
        return 2
    if not CARD_ID.match(old_key):
        print(f"escape keys: {old_key!r} is not an 8-hex escape key (the gate's message names it)")
        return 2
    p = root / REPLACEMENTS
    doc = json.loads(p.read_text()) if p.exists() else {}
    doc.setdefault("_note", "")
    rows = doc.setdefault("replacements", [])
    if any(r.get("submission") == submission and r.get("old_key") == old_key for r in rows):
        print(f"escape keys: {submission} {old_key} is already recorded")
        return 0
    rows.append({"submission": submission, "old_key": old_key, "reason": reason.strip()})
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    print(f"escape keys: recorded {submission} {old_key} as replaced in {REPLACEMENTS}")
    return 0


def check_escapes(root: Path, base: str | None, faults: list) -> bool:
    """The escapes half. Appends its faults to `faults`; returns False only when it could not look (a skip PRINTS, and
    in the repository, which always holds the code, it never skips)."""
    if not (root / ESCAPE_CODE).exists():
        if (root / "content/Submissions").is_dir() and any((root / "content/Submissions").rglob("*.json")):
            print(f"escape keys: FAILED — content/Submissions holds records but {ESCAPE_CODE} is missing: the escape "
                  "cards cannot be compiled, and a check that looked at nothing must not read as a pass")
            return False
        print(f"escape keys: skipped — this tree has no {ESCAPE_CODE} and no submission records (no escape card exists here)")
        return True
    head = _compile_escapes(root)
    if isinstance(head, str):
        print(f"escape keys: FAILED — the working tree's escapes could not be compiled: {head}")
        return False
    n = keyed = errs = 0
    for name, s in sorted(head.items()):
        if "error" in s:
            faults.append(f"{s['file']} escapes: {s['error']}")
            errs += 1
            continue
        n += len(s["choices"]); keyed += sum(1 for c in s["choices"] if "k" in c)
    print(f"escape keys: {n:,} escape cards in {len(head):,} submissions ({keyed:,} carry a key of their own)")
    if not n and not errs:
        print("escape keys: FAILED — no escape card was compiled: a check that looked at nothing must not read as a pass")
        return False
    if base is None:
        return True
    listed = _git(root, "ls-tree", "--name-only", base, "--", ESCAPE_CODE)
    if listed.returncode != 0 or not listed.stdout.strip():
        print(f"escape keys: FAILED — the base {base} holds no {ESCAPE_CODE}, so its escape cards cannot be compiled")
        return False
    with tempfile.TemporaryDirectory(prefix="escape-keys-") as tmp:
        arc = subprocess.run(["git", "archive", "--format=tar", base, "content/Submissions", "neural/submission-states.json",
                              "scripts"], cwd=root, capture_output=True)
        if arc.returncode != 0:
            print(f"escape keys: FAILED — the base's tree could not be read: {arc.stderr.decode(errors='replace').strip()[:200]}")
            return False
        with tarfile.open(fileobj=io.BytesIO(arc.stdout)) as t:
            t.extractall(tmp, filter="data") if sys.version_info >= (3, 12) else t.extractall(tmp)
        then = _compile_escapes(Path(tmp))
    if isinstance(then, str):
        print(f"escape keys: FAILED — the base's escapes could not be compiled by the base's own code: {then}")
        return False
    compared = kept = reworded = removed = added = subs = replaced_n = 0
    gone = 0
    replacements = read_replacements(root)
    if isinstance(replacements, str):
        print(f"escape keys: FAILED — {REPLACEMENTS} is not a valid record: {replacements}")
        return False
    print(f"escape keys: {sum(len(v) for v in replacements.values())} escape replacement(s) recorded in {REPLACEMENTS}")
    for name, was in sorted(then.items()):
        now = head.get(name)
        if "error" in was:
            print(f"escape keys: note — {was['file']} did not compile at the base ({was['error'][:120]}); its cards are counted as added")
            continue
        if now is None or "error" in now:
            gone += 1
            removed += len(was["choices"])
            continue
        subs += 1
        r = pair_escapes(was["choices"], now["choices"], name, replacements.get(name, frozenset()))
        replaced_n += r["replaced"]
        compared += r["compared"]; kept += r["kept"]; reworded += r["reworded"]; removed += r["deleted"]; added += r["added"]
        for why in r["faults"]:
            faults.append(f"{now['file']} escapes: {why}")
        for oc, nc in r["renamed"]:
            if oc["label"] in was["clips"] and nc["label"] not in now["clips"]:
                faults.append(f"{now['file']} escapes: {oc['label']!r} was reworded to {nc['label']!r} with its id, but "
                              f"its escape_clips row did not follow: rename that row's \"escape\" to {nc['label']!r}")
    for name, now in head.items():
        if name not in then and "error" not in now:
            added += len(now["choices"])
    print(f"escape keys vs {base}: {compared:,} escape cards compared in {subs:,} submissions ({kept:,} kept by their key, "
          f"{reworded:,} of them reworded with their id; {removed:,} deleted ({replaced_n} by a recorded replacement), {added:,} added; "
          f"{gone} submissions gone)")
    if not compared:
        print("escape keys: FAILED — no escape card was compared against the base: a gate that compared nothing must not "
              "read as a pass")
        return False
    return True


def check(root: Path, base: str | None) -> int:
    files = sorted((root / "content").rglob("*.json"))
    arrays = cards = with_id = 0
    faults: list[str] = []
    for f in files:
        try:
            data = json.loads(f.read_text())
        except (OSError, json.JSONDecodeError) as e:
            faults.append(f"{f.relative_to(root)}: unreadable ({e})")
            continue
        for path, arr in flashcard_arrays(data):
            arrays += 1
            got = [c for c in arr if is_card(c)]
            cards += len(got)
            with_id += sum(1 for c in got if c.get("id") is not None)
            for why in array_faults(arr):
                faults.append(f"{f.relative_to(root)} {'/'.join(map(str, path))}: {why}")
    print(f"card keys: {cards:,} cards in {arrays:,} flashcards arrays of {len(files):,} files "
          f"({with_id:,} carry an id)")
    if not files or not arrays or not cards:
        print("card keys: FAILED — nothing was checked (no content files, arrays or cards found): "
              "a check that looked at nothing must not read as a pass")
        return 1

    if base is not None:
        if _git(root, "rev-parse", "--verify", "--quiet", base + "^{commit}").returncode != 0:
            print(f"card keys: FAILED — the base {base!r} is not a commit here (fetch it): never skipped")
            return 1
        diff = _git(root, "diff", "--name-status", "-M", base, "--", "content")
        if diff.returncode != 0:
            print(f"card keys: FAILED — git diff against {base} did not run: {diff.stderr.strip()[:200]}")
            return 1
        changed: dict[str, str] = {}      # working-tree path -> base path (a rename keeps its old name)
        added = deleted_files = 0
        for line in diff.stdout.splitlines():
            parts = line.split("\t")
            st = parts[0]
            if not parts[-1].endswith(".json"):
                continue
            if st.startswith("A"):
                added += 1
            elif st.startswith("D"):
                deleted_files += 1
                changed[parts[1]] = parts[1]
            elif st.startswith("R") or st.startswith("C"):
                changed[parts[2]] = parts[1]
            else:
                changed[parts[1]] = parts[1]
        listed = _git(root, "ls-tree", "-r", "--name-only", base, "--", "content")
        if listed.returncode != 0:
            print(f"card keys: FAILED — the base's tree could not be listed: {listed.stderr.strip()[:200]}")
            return 1
        at_base = set(listed.stdout.splitlines())
        compared = kept = reworded = removed = new_cards = 0
        # the files unchanged since the base: byte-identical there, so every card in them is compared and kept. A file the
        # base does not hold (untracked, or added and not yet committed: `git diff` lists neither) is NEW, never compared.
        touched = set(changed) | {p for p in changed.values()}
        unchanged = 0
        for f in files:
            rel = str(f.relative_to(root))
            if rel in touched:
                continue
            n = sum(len([c for c in arr if is_card(c)]) for _p, arr in flashcard_arrays(json.loads(f.read_text())))
            if rel not in at_base:
                added += 1
                new_cards += n
                continue
            unchanged += 1
            compared += n
            kept += n
        for now, then in sorted(changed.items()):
            shown = _git(root, "show", f"{base}:{then}")
            if shown.returncode != 0:
                print(f"card keys: FAILED — {then} at {base} could not be read: {shown.stderr.strip()[:200]}")
                return 1
            try:
                old = json.loads(shown.stdout)
            except json.JSONDecodeError:
                continue                                   # it was not JSON then: nothing to pair
            p_now = root / now
            new = json.loads(p_now.read_text()) if p_now.exists() else {}
            for path, arr in flashcard_arrays(old):
                cur = _at(new, path)
                r = pair_changes(arr, cur if isinstance(cur, list) else [])
                compared += r["compared"]; kept += r["kept"]; reworded += r["reworded"]
                removed += r["deleted"]; new_cards += r["added"]
                for oc, nc, why in r["faults"]:
                    faults.append(f"{now} {'/'.join(map(str, path))}: {why}: {oc['question'][:80]!r} -> "
                                  f"{nc['question'][:80]!r}; write \"id\": \"{card_key(oc)}\" on that card "
                                  f"(or, if it is a new card that replaced a deleted one, an id of its own)")
            old_paths = {p for p, _ in flashcard_arrays(old)}
            for path, arr in flashcard_arrays(new):
                if path not in old_paths:
                    new_cards += len([c for c in arr if is_card(c)])
        print(f"card keys vs {base}: {compared:,} cards compared ({kept:,} kept by their key, {reworded:,} of them "
              f"reworded with their id; {removed:,} deleted, {new_cards:,} added) in {len(changed):,} changed and "
              f"{unchanged:,} unchanged files "
              f"({added} added, {deleted_files} deleted)")
        if not compared:
            print("card keys: FAILED — no card was compared against the base: a gate that compared nothing must not "
                  "read as a pass")
            return 1

    if not check_escapes(root, base, faults):
        # the faults found before it stopped still print (EKEY1-R1, the PR #483 read, M5): the exit code alone named none
        for line in faults[:60]:
            print("  · " + line)
        return 1

    if faults:
        print(f"card keys: FAILED — {len(faults)} fault(s); a card keeps its players' progress only by its key:")
        for line in faults[:60]:
            print("  · " + line)
        if len(faults) > 60:
            print(f"  … and {len(faults) - 60} more")
        return 1
    print("card keys: OK")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--baseline-ref", default=None, help="compare every card against this commit (CI: HEAD^1)")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parent.parent), help=argparse.SUPPRESS)
    ap.add_argument("--accept-escape-replacement", nargs=2, metavar=("SUBMISSION", "OLD_KEY"),
                    help=f"record in {REPLACEMENTS} that this escape is replaced by a new one at its destination (needs --reason)")
    ap.add_argument("--reason", default="", help="why, recorded beside the entry; required with --accept-escape-replacement")
    a = ap.parse_args()
    if a.accept_escape_replacement:
        return accept_replacement(Path(a.root), a.accept_escape_replacement[0], a.accept_escape_replacement[1], a.reason)
    return check(Path(a.root), a.baseline_ref)


if __name__ == "__main__":
    sys.exit(main())
