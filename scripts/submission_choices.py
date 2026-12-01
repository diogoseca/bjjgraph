"""Compile playable submission choices from authored records, independently of visual adjacency.

The projection catalog records deliberate state aliases and continuations. Authored defensive
responses carry attacker-relative outcome targets; flip them exactly once for the defender.
Names remain durable identities. Short labels are presentation metadata, never graph IDs. A label IS, though, the default
key a player's answers on that escape card are filed under (`escape_k`, EKEY1): reword one only with its `id`.
"""
import json
import re
from pathlib import Path

from _slug import slugify


def short_response(action):
    """Keep the authored imperative, removing its explanatory subordinate clauses."""
    text = re.split(r":|[—–;]|\s+(?:by|when|before|while|to prevent|to create|to break|to reduce|to relieve|to block)\s+", action, maxsplit=1, flags=re.I)[0].strip()
    if len(text) > 48:
        text = re.split(r",|\s+-\s+|\s+(?:using|with|and|to|during|as|toward|away from|exploiting)\s+", text, maxsplit=1, flags=re.I)[0].strip()
    if len(text) > 64:
        text = text[:60].rsplit(" ", 1)[0] + "…"
    return text[:1].upper() + text[1:]


ESCAPE_ID = re.compile(r"^[0-9a-f]{8}\Z")   # `\Z`, never `$`: "<id>\n" must not pass, as the app's regex refuses it (EKEY1-R1, M1)


def escape_k(row, label, name):
    """AN ESCAPE CARD'S KEY (EKEY1, v1.323.0; the owner's U220 a, "cards that last for years"). A player's answers on an
    escape card are filed under `"e" + its key` in the `moves` record (neural/src/app.src.jsx `_moveKey`): the grade, the
    schedule and the late mark are ONE row there. The key is the row's authored `id` (8 lowercase hex) when it carries one,
    else fnv1a32 of the printed label, which is every escape's key until something rewords one. Whatever rewords an action
    so its LABEL changes writes `id: <the key of the label it replaces>` once (scripts/check_card_keys.py fails a reworded
    label without it), and the id never changes after: the card keeps its rows.
    Returns the wire's `k`: the id, only when it differs from the label's hash (so with no ids every choice, every
    submission-details file and every MDP part is byte-identical to before), else None. NEVER `id` on a CHOICE: the MDP
    producer reads a choice's `id` as its defense id (scripts/_mdp_mechanics.py `response_identity`) while the app's host
    hashes the choice (neural/src/mdp-identity.src.js `ngMdpDefenseId`), so the two would stop agreeing. (The authored
    option row itself rides in that file's `details`, its `id` with it; both MDP sides hash a detail whole and nothing
    reads `detail.id`: the PR #483 read, M6.)
    The hash is the emitter's own (`_neural_content.fnv1a32`), imported only when an id is present: with none this module
    imports what it always did."""
    eid = row.get("id") if isinstance(row, dict) else None
    if eid is None:
        return None
    if not (isinstance(eid, str) and ESCAPE_ID.match(eid)):
        raise ValueError(f"Escape id {eid!r} is not 8 lowercase hex digits: {name}: {label}")
    from _neural_content import fnv1a32
    return None if eid == fnv1a32(label) else eid


def _escape_keys_unique(defenses, name):
    """Two cards of one submission under one key would share one row of every player's record: refused. Only a choice with
    a `k` can collide (distinct labels never share a hash in this corpus: 0 of 1,049, measured), so with no ids nothing is
    hashed here."""
    if not any("k" in d for d in defenses):
        return
    from _neural_content import fnv1a32
    seen = {}
    for d in defenses:
        key = d.get("k") or fnv1a32(d["label"])
        if key in seen:
            raise ValueError(f"Two escapes of {name} under one key {key}: {seen[key]!r} and {d['label']!r}")
        seen[key] = d["label"]


def compile_defenses(source, positions, catalog):
    defenses = catalog["defense_overrides"].get(source["name"])
    if defenses is not None and any(isinstance(d, dict) and "id" in d for d in defenses):
        # an override row IS a wire choice: its `id` goes to the wire as `k` (only when it differs), never as `id`
        out = []
        for d in defenses:
            k = escape_k(d, d["label"], source["name"])
            d = {kk: v for kk, v in d.items() if kk != "id"}
            if k:
                d["k"] = k
            out.append(d)
        defenses = out
    if defenses is None:
        defenses = []
        seen = set()
        for index, response in enumerate(source.get("defender", {}).get("defensive_options", [])):
            target = response.get("targets_outcome", "")
            if "/" not in target:
                continue
            position, role = target.rsplit("/", 1)
            if (positions is not None and slugify(position) not in positions) or role.lower() not in ("top", "bottom"):
                raise ValueError(f"Invalid defense destination {target}: {source['name']}")
            label = short_response(response["action"])
            k = escape_k(response, label, source["name"])
            if label in seen:
                # two actions printing one label are one card (0 in this corpus). A row that carries an id has a card's
                # rows to keep, so it may not vanish into another's label: refused
                if "id" in response:
                    raise ValueError(f"An escape with an id prints the same label as another, so its card would vanish: "
                                     f"{source['name']}: {label}")
                continue
            seen.add(label)
            choice = {"label": label, "to": slugify(position) + "/" + ("bottom" if role.lower() == "top" else "top"), "detail": index}
            if k:
                choice["k"] = k
            defenses.append(choice)
    if not defenses:
        raise ValueError(f"No authored defenses for {source['name']}")
    _escape_keys_unique(defenses, source["name"])
    return defenses


def compile_choices(root, nodes):
    root = Path(root)
    catalog = json.loads((root / "neural/submission-states.json").read_text())
    records = {}
    for path in [*(root / "content/Submissions").rglob("*.json"), *(root / "content/Transitions").rglob("*.json")]:
        data = json.loads(path.read_text())
        if isinstance(data, dict) and data.get("outcomes") and not data.get("is_family"):
            records[data["name"]] = data
    by_name = {n["t"]: n for n in nodes if n["ty"] != "positions"}
    positions = {n["posId"] for n in nodes if n["ty"] == "positions"}
    aliases = {slugify(p): name for p, name in catalog["aliases"].items()}
    covered = 0
    for node in nodes:
        if node["ty"] == "positions":
            target = aliases.get(node["posId"])
            if target:
                if target not in by_name:
                    raise ValueError(f"Submission alias target missing: {target}")
                node.setdefault("cal", {})["stateAlias"] = slugify(target)
            continue
        source = records.get(node["t"])
        if not source:
            raise ValueError(f"Choice source missing: {node['t']}")
        label = catalog["labels"].get(node["t"])
        if label:
            node.setdefault("cal", {})["choiceLabel"] = label
        if node["ty"] != "submissions":
            continue
        terminals = [o for o in source["outcomes"] if o.get("to") == "game-over"]
        if len(terminals) != 1 or terminals[0].get("result") != "success":
            raise ValueError(f"Submission needs exactly one successful finish: {node['t']}")
        covered += 1
        moves = catalog["continuations"].get(node["t"], [])
        for name in moves:
            if name not in by_name:
                raise ValueError(f"Unknown continuation {name} from {node['t']}")
            if records[name]["from_position"].rsplit("/", 1)[1] != source["from_position"].rsplit("/", 1)[1]:
                raise ValueError(f"Continuation belongs to the opponent: {name} from {node['t']}")
            if name == node["t"]:
                raise ValueError(f"Finish must not also be a continuation: {name}")
        node["cal"]["stateMoves"] = [slugify(n) for n in moves]
        compile_defenses(source, positions, catalog) # validate eagerly; choices load per state
    if not covered:
        raise ValueError("No submission states compiled")
    print(f"  submission states: {covered} with finish/defense choices, {len(aliases)} control aliases")


def write_details(root, out):
    """Read-on-demand explanations, excluded from the graph's boot payload."""
    out = Path(out) / "submission-details"
    out.mkdir(parents=True, exist_ok=True)
    catalog = json.loads((Path(root) / "neural/submission-states.json").read_text())
    from _neural_content import fnv1a32
    buckets = {}
    for path in (Path(root) / "content/Submissions").rglob("*.json"):
        data = json.loads(path.read_text())
        if data.get("is_family") or not data.get("outcomes"):
            continue
        rows = {"choices": compile_defenses(data, None, catalog), "details": catalog["defense_overrides"].get(data["name"], data.get("defender", {}).get("defensive_options", []))}
        buckets.setdefault(fnv1a32(data["name"]), {})[data["name"]] = rows
    for old in out.glob("*.json"):
        old.unlink()
    for key, rows in buckets.items():
        (out / (key + ".json")).write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
