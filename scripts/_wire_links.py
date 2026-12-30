"""graph-data.json's base web as `linkRuns` (ROOM1, v1.373.0): the Python twin of ngWireLinks.
Below it, the LEAN copy of the file (v1.438.1), for the app alone: a strength and its opposite said once (`sa`), whole numbers whole.

The wire used to carry `links`, a list of [source, target] node-index pairs. It now carries `linkRuns`: the
consecutive pairs that share a source, written once as `[a, b1, b2, ...]`. 5,124 pairs come in 194 runs, which
took 4,225 B gzip off the largest boot file. Decoding gives back exactly the same pairs in the same order. Order is
behaviour: the app's pair split and the MDP mechanics (`_mdp_mechanics.py`) both keep the FIRST of a duplicate.

`linkRuns` is a NEW key, never a reshaped `links`, so a reader that was not moved fails on a missing key instead of
misreading something. Every reader of the emitted file goes through `link_pairs`. A wire that still carries `links`
(a spec's or a unit test's fixture, an older emitted file) is returned as it is. The JS decoder is ngWireLinks in
neural/src/wire-keys.src.js; regenerate_neural_data.py writes the file only after `encode_link_runs` round-trips.
"""
from __future__ import annotations

_MISSING = object()


def encode_link_runs(pairs: list) -> list:
    """[[a, b], [a, c], [d, e]] -> [[a, b, c], [d, e]]: one run per maximal stretch of pairs sharing a source."""
    runs: list = []
    for a, b in pairs:
        if runs and runs[-1][0] == a:
            runs[-1].append(b)
        else:
            runs.append([a, b])
    return runs


def decode_link_runs(runs: list) -> list:
    out = []
    for run in runs:
        if not isinstance(run, list) or len(run) < 2:
            raise ValueError(f"invalid-wire-link-run: {run!r}")
        out.extend([run[0], b] for b in run[1:])
    return out


def link_pairs(wire: dict, missing=_MISSING) -> list:
    """The wire's links as [a, b] pairs, in order, from `linkRuns` or (an older wire, a fixture) `links`.

    With neither key it raises KeyError, unless `missing` is given (the MDP mechanics' old `.get("links", [])`)."""
    if "linkRuns" in wire:
        return decode_link_runs(wire["linkRuns"])
    if "links" in wire or missing is _MISSING:
        return wire["links"]
    return missing


def with_link_runs(wire: dict) -> dict:
    """A shallow copy of an in-memory wire with `links` written as `linkRuns`, in the same key position, refusing to
    return one that does not decode to the very same pairs."""
    pairs = wire["links"]
    runs = encode_link_runs(pairs)
    if decode_link_runs(runs) != [list(p) for p in pairs]:
        raise SystemExit("[neural] graph-data.json linkRuns do not decode to the links; refusing to emit")
    if pairs and not runs:
        raise SystemExit("[neural] graph-data.json: links were written as zero runs")
    return {("linkRuns" if k == "links" else k): (runs if k == "links" else v) for k, v in wire.items()}


def _is_number(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def with_strength_once(wire: dict) -> dict:
    """A shallow copy of an in-memory wire whose nodes say a strength once where its other side is the exact opposite.

    `s` is [attacker or top, defender or bottom]. [v, -v] becomes `sa: v`, in the same key position; every other `s` (a
    position's two sides, a null) is written as it stands, and a node without one gets none. `sa` is a NEW key, so a
    reader that was not moved finds nothing instead of half a pair. The twin of the reader is ngWireStrength in
    neural/src/wire-keys.src.js. Refuses a wire that does not read back to the very same nodes."""
    nodes, once = [], 0
    for n in wire["nodes"]:
        s = n.get("s")
        if isinstance(s, list) and len(s) == 2 and all(map(_is_number, s)) and s[1] == -s[0]:
            n = {("sa" if k == "s" else k): (s[0] if k == "s" else v) for k, v in n.items()}
            once += 1
        nodes.append(n)
    out = {**wire, "nodes": nodes}
    if with_strength_pairs(out)["nodes"] != wire["nodes"]:
        raise SystemExit("[neural] graph-data.json: a strength said once does not read back to its pair; refusing to emit")
    if once == 0 and any(n.get("s") for n in wire["nodes"]):
        raise SystemExit("[neural] graph-data.json: not one strength is said once; refusing to emit")
    return out


def with_strength_pairs(wire: dict) -> dict:
    """The wire with every `sa` made the pair it stands for, [v, -v] (`0 - v`: no minus nothing). A node that carries `s`,
    or neither, stands as it is, so the full file passes through. A shallow copy: the wire is not touched. The emitter's own check."""
    return {**wire, "nodes": [
        {("s" if k == "sa" else k): ([v, 0 - v] if k == "sa" else v) for k, v in n.items()}
        if _is_number(n.get("sa")) and not n.get("s") else n
        for n in wire.get("nodes") or []
    ]}


def lean_graph(wire: dict) -> dict:
    """The parsed graph-data.json with nothing said twice: what the app fetches as app/graph-data.json. The full file keeps its
    shape at its address for every other reader, so none of them knows of `sa`. scripts/check_lean_graph.mjs builds it back."""
    return whole_numbers(with_strength_once(wire))


def whole_numbers(value):
    """The same value with every whole float written as an integer: 40, not 40.0, and 0, not -0.0. One number to every
    reader (JavaScript has one kind; Python's 40 == 40.0). FOR THE LEAN FILE ALONE: in the full one, in a source and in a
    committed baseline the numbers keep their form. Beyond 2**53 a float stays one."""
    if isinstance(value, float) and value.is_integer() and abs(value) <= 2 ** 53:
        return int(value)
    if isinstance(value, list):
        return [whole_numbers(v) for v in value]
    if isinstance(value, dict):
        return {k: whole_numbers(v) for k, v in value.items()}
    return value
