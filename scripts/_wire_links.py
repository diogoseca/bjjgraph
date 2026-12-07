"""graph-data.json's base web as `linkRuns` (ROOM1, v1.373.0): the Python twin of ngWireLinks.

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
