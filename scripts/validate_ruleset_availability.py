#!/usr/bin/env python3
"""validate_ruleset_availability.py — the per-ruleset exclusion layer, gated and ledgered.

THE RULE THIS ENFORCES. A state or technique the active ruleset cannot produce is ABSENT from that
ruleset's graph — not de-ranked, not dimmed. In no-gi there are no lapels, so a lapel guard is not a
rare position, it is not a position; the app must not draw it, deal it, search it or drill it.

WHERE THE VERDICT COMES FROM. `regenerate_neural_data.frame_reachable` — a BFS from
`standing-position/{top,bottom}` over that frame's own `attemptProbabilityByRuleset`. It is imported,
never re-implemented: a second copy here would be written from the same reading of the emitter and
would agree with it by construction while both were wrong (CLAUDE.md 6.3). This script's job is to
check the emitted WIRE against that walk, to prove the switch costs no probability mass, and to write
the ledger.

NOTHING HERE READS A NAME (ruling P3a). The calibration panel refuted the name regex in advance, in
its own notes on `collar-sleeve-guard__bottom`, and a name sweep flags `Rear Naked Choke from
Invisible Collar` — the canonical no-gi choke — because the POSITION is named "Collar".

WHAT IT CHECKS, and why each one is fatal rather than reported:

  1. WIRE PARITY. Every `cal.avail` on the emitted wire equals the walk's verdict. A hand-edited or
     stale `avail` is the one failure that makes every app-side test pass while shipping the wrong
     graph: the app tests assert "no dealt move is unavailable PER THE MASK", so a mask that lies is
     invisible to all of them. This is where a planted impossible row is caught.
  2. ZERO MASS. No surviving position may lose attempt-probability mass to an excluded technique.
     This holds today because unreachability IS the consequence of a 0% attempt share — every
     excluded move already carried 0 in the frame it is excluded from, so no frame needs
     renormalizing. The day that stops being true, renormalization becomes a live decision about
     what the player is dealt, and that is the owner's call, not a script's. Fatal so it cannot be
     made silently.
  3. NO DEAD ENDS. No surviving position may lose every exit. A roll that lands somewhere with an
     empty hand is stuck, and it is the one consequence that would make exclusion unshippable.
  4. EVERY LANDING IS THERE. Whatever a move that a frame reaches lands in, with a share in that frame, must be
     in that frame too: a position, a finish, or `game-over`. A move that is dealt and ends in an absent finish
     gives whoever lands it no cards, and the roll begins again. Counted, landings in a finish apart (they are
     few, and the ones the walk once skipped). A destination nothing knows fails as well.
  5. COVERAGE FLOORS. An empty walk, an all-true table and a table nobody joined all print what a
     clean run prints (CLAUDE.md 6.6, 17 recorded instances).

NON-KILLS, recorded so nobody reads this as covering more than it does:
  · Dropping ONE of the two `ROLL_SEEDS` does not turn it red — the seats reach each other, so the
    seed set is redundant. Seeds that resolve to NOTHING do fail, loudly, in `frame_reachable`.
  · It cannot see whether the APP honours `avail`; that is `tests/ruleset_availability.test.mjs`.

WHAT IT DELIBERATELY DOES NOT DECIDE. Whether the corpus's verdict is CORRECT. The walk reports that
`lasso-guard` is unreachable in no-gi; whether that is an equipment fact or an unintended cascade
from four zeroed entries is a content question, and the ledger this writes is the artifact for
answering it. Likewise the gi column, which is a LEGALITY set (heel hooks under IBJJF), not an
equipment one — the mechanism is about edges and does not care why an edge is zero.

Usage:  python3 scripts/validate_ruleset_availability.py [--ledger PATH] [--no-ledger]
Exit:   0 = clean · 1 = a check above failed.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from regenerate_neural_data import EXCLUDING_FRAMES, frame_reachable, slugify  # noqa: E402  ONE implementation

ROOT = Path(__file__).resolve().parent.parent
GRAPH = ROOT / "graph.json"
WIRE = ROOT / "source/quartz/static/neural/graph-data.json"
LEDGER = ROOT / "tests/artifacts/ruleset_availability.json"
FRAMES = ("gi", "nogi")

# Floors, re-derivable with this script's own output. A count is a claim: re-run before changing one.
MIN_POSITIONS = 250          # position role-nodes in graph.json
MIN_TECHNIQUES = 1200        # technique hubs
MIN_EXCLUDED_NOGI = 60       # the corpus authored ruleset zeros; finding none means the walk broke
MIN_LANDINGS = 3000          # landings read per frame, of moves that frame reaches
MIN_FINISH_LANDINGS = 10     # of these, the ones in a finish


def role_nodes(graph):
    return {k: v for k, v in graph["positions"].items() if v.get("role") in ("top", "bottom")}


def tech_hubs(graph):
    out = {}
    for section in ("transitions", "submissions"):
        for node in graph.get(section, {}).values():
            hub = node.get("hub")
            if hub and node.get("role") != "hub":
                out.setdefault(hub, node.get("name") or hub)
    return out


def _origin_walk_fixture(home):
    """A four-state graph where standing LISTS a sweep whose canonical origin is `home`. Its miss lands
    in a lapel guard no other edge reaches."""
    def pos(hub, role, listed):
        return {"hub": hub, "role": role, "transitions": [
            {"technique": t, "target": t, "isSubmission": False,
             "attemptProbabilityByRuleset": {"gi": 100 // len(listed), "nogi": 100 // len(listed)}}
            for t in listed]}
    def tech(slug, origin, role, cells):
        return {"hub": slug, "role": "attacker", "fromPositionId": origin, "fromRole": role,
                "successRate": 50, "successRateByRuleset": {"gi": 50, "nogi": 50},
                "outcomes": [{"to": to, "result": res, "probability": pr} for to, res, pr in cells]}
    return {"positions": {"standing-position/top": pos("standing-position", "top", ["step-in", "sweep"]),
                          "standing-position/bottom": pos("standing-position", "bottom", ["sit-down"]),
                          "lapel-guard/top": pos("lapel-guard", "top", []),
                          "lapel-guard/bottom": pos("lapel-guard", "bottom", [])},
            "transitions": {"step-in/attacker": tech("step-in", "standing-position", "top",
                                                     [("standing-position/top", "success", 50),
                                                      ("standing-position/top", "failure", 50)]),
                            "sit-down/attacker": tech("sit-down", "standing-position", "bottom",
                                                      [("standing-position/bottom", "success", 50),
                                                       ("standing-position/bottom", "failure", 50)]),
                            "sweep/attacker": tech("sweep", home, "top",
                                                   [("standing-position/top", "success", 50),
                                                    ("lapel-guard/top", "failure", 50)])},
            "submissions": {}}


def selftest_origin_walk():
    """THE WALK DEALS BY ORIGIN, pinned on a synthetic graph because the real one cannot show it.

    On today's content the origin-aware walk and the old origin-blind listing walk reach exactly the
    same states (measured at v1.210.0: no-gi 244 role-nodes and 1,191 techniques either way). The
    origin-coherence content change nulled the Tripod Sweep no-gi cells that used to admit Spider
    Guard and Double Sleeve Guard. So no real-corpus assertion can tell the two walks apart, and a
    revert of `frame_reachable` would pass every other check here. This fixture can tell them apart:
    standing lists a sweep authored FROM the lapel guard. The game never deals it at standing, so the
    walk must not reach the lapel guard. The positive control re-homes the sweep to standing; the walk
    must then reach it, so the negative is not a walk that reaches nothing.
    MUTANT: an origin-blind walk (every frame-positive listing) reaches lapel-guard in the first case.
    Returns a list of failures."""
    fail = []
    away = frame_reachable(_origin_walk_fixture("lapel-guard"), "nogi")
    home = frame_reachable(_origin_walk_fixture("standing-position"), "nogi")
    if {"lapel-guard/top", "lapel-guard/bottom"} & away["positions"] or "sweep" in away["techniques"]:
        fail.append("origin walk fixture: a sweep listed at standing but authored from the lapel guard "
                    "admitted the lapel guard; the walk is dealing listings, not what the game deals")
    if "lapel-guard/top" not in home["positions"] or "sweep" not in home["techniques"]:
        fail.append("origin walk fixture: the positive control did not reach the lapel guard; the "
                    "fixture proves nothing")
    print(f"  origin walk fixture             : {2 - len(fail)}/2 controls hold")
    return fail


def _listing_walk_fixture():
    """Standing deals a sweep with its CANONICAL table (it stays at standing). A mat guard, reached by
    a step-in, lists the same sweep with its OWN table (v1.214.0), whose miss lands in a lapel guard
    nothing else reaches, and that listing is gi-only: its no-gi attempt is null."""
    def edge(t, gi, nogi, **extra):
        return {"technique": t, "target": t, "isSubmission": False,
                "attemptProbabilityByRuleset": {"gi": gi, "nogi": nogi}, **extra}
    def tech(slug, origin, cells):
        return {"hub": slug, "role": "attacker", "fromPositionId": origin, "fromRole": "top",
                "successRate": 50, "successRateByRuleset": {"gi": 50, "nogi": 50},
                "outcomes": [{"to": to, "result": res, "probability": pr} for to, res, pr in cells]}
    own = {"dealHere": True, "ownTable": True, "successRate": 40, "successRateByRuleset": {"gi": 40, "nogi": 40},
           "outcomes": [{"to": "mat-guard/top", "result": "success", "probability": 40},
                        {"to": "lapel-guard/top", "result": "failure", "probability": 60}]}
    return {"positions": {
                "standing-position/top": {"hub": "standing-position", "role": "top",
                                          "transitions": [edge("step-in", 50, 50), edge("sweep", 50, 50)]},
                "standing-position/bottom": {"hub": "standing-position", "role": "bottom", "transitions": []},
                "mat-guard/top": {"hub": "mat-guard", "role": "top", "transitions": [edge("sweep", 100, None, **own)]},
                "mat-guard/bottom": {"hub": "mat-guard", "role": "bottom", "transitions": []},
                "lapel-guard/top": {"hub": "lapel-guard", "role": "top", "transitions": []},
                "lapel-guard/bottom": {"hub": "lapel-guard", "role": "bottom", "transitions": []}},
            "transitions": {
                "step-in/attacker": tech("step-in", "standing-position", [("mat-guard/top", "success", 50),
                                                                         ("standing-position/top", "failure", 50)]),
                "sweep/attacker": tech("sweep", "standing-position", [("standing-position/top", "success", 50),
                                                                     ("standing-position/top", "failure", 50)])},
            "submissions": {}}


def selftest_listing_walk():
    """A LISTING'S OWN TABLE IS WALKED PER LISTING AND PER FRAME (v1.214.0; full-game review OCPRB1-FG
    item 5). The sweep is dealt in no-gi at standing with its canonical table, and its gi-only mat-guard
    listing is not dealt in no-gi at all. So the no-gi walk must NOT reach the lapel guard that only the
    listing's table lands in, while the gi walk must (the positive control, so the negative is not a
    walk that reaches nothing).
    MUTANT: merging every listing table's destinations into "T:<target>" reaches the lapel guard in no-gi.
    Returns a list of failures."""
    fail = []
    g = _listing_walk_fixture()
    nogi, gi = frame_reachable(g, "nogi"), frame_reachable(g, "gi")
    if "lapel-guard/top" in nogi["positions"]:
        fail.append("listing walk fixture: a gi-only listing's table admitted its destination in no-gi; "
                    "its destinations were merged into the technique's canonical node")
    if "lapel-guard/top" not in gi["positions"] or "sweep" not in gi["techniques"]:
        fail.append("listing walk fixture: the gi control did not reach the listing table's destination; "
                    "the fixture proves nothing")
    print(f"  listing walk fixture            : {2 - len(fail)}/2 controls hold")
    return fail


def _landing_walk_fixture(share):
    """Standing deals a setup that lands in a finish NO position lists; the finish's miss lands in a mat guard no
    other edge reaches. The mat guard deals the setup with a table of its OWN, which lands in a second finish.
    `share` is the per-frame cell of both landings."""
    g = _origin_walk_fixture("standing-position")
    g["positions"]["standing-position/top"]["transitions"].append(
        {"technique": "setup", "target": "setup", "isSubmission": False,
         "attemptProbabilityByRuleset": {"gi": 10, "nogi": 10}})
    g["positions"]["mat-guard/top"] = {"hub": "mat-guard", "role": "top", "transitions": [
        {"technique": "setup", "target": "setup", "isSubmission": False, "dealHere": True, "ownTable": True,
         "attemptProbabilityByRuleset": {"gi": 100, "nogi": 100}, "successRate": 50,
         "successRateByRuleset": {"gi": 50, "nogi": 50}, "outcomes": [
             {"to": "own-finish", "result": "success", "probability": 50, "probabilityByRuleset": share},
             {"to": "mat-guard/top", "result": "failure", "probability": 50}]}]}
    def tech(slug, origin, cells):
        return {"hub": slug, "role": "attacker", "fromPositionId": origin, "fromRole": "top", "successRate": 50,
                "successRateByRuleset": {"gi": 50, "nogi": 50}, "outcomes": cells}
    g["transitions"]["setup/attacker"] = tech("setup", "standing-position", [
        {"to": "the-finish", "result": "success", "probability": 50, "probabilityByRuleset": share},
        {"to": "standing-position/top", "result": "failure", "probability": 50}])
    g["submissions"]["the-finish/attacker"] = tech("the-finish", "mat-guard", [
        {"to": "game-over", "result": "success", "probability": 50},
        {"to": "mat-guard/top", "result": "failure", "probability": 50}])
    g["submissions"]["own-finish/attacker"] = tech("own-finish", "mat-guard", [
        {"to": "game-over", "result": "success", "probability": 100}])
    return g


def selftest_landing_walk():
    """THE WALK FOLLOWS A MOVE INTO THE FINISH IT LANDS IN, and on from there, in the frame that gives the cell a
    share. MUTANTS: a walk that follows landings in positions alone reaches neither the finish nor the guard its miss
    leads to; one that skips them in a listing's own table never reaches the second finish; one that does not read
    the frame's share reaches both in no-gi. Returns a list of failures."""
    fail = []
    g = _landing_walk_fixture({"gi": 50, "nogi": None})
    gi, nogi = frame_reachable(g, "gi"), frame_reachable(g, "nogi")
    if "the-finish" not in gi["techniques"] or "mat-guard/top" not in gi["positions"]:
        fail.append("landing walk fixture: a dealt move lands in a finish, and the walk reaches neither that finish "
                    "nor where its miss leads")
    if "own-finish" not in gi["techniques"]:
        fail.append("landing walk fixture: a listing's own table lands in a finish the walk does not reach")
    if "setup" not in nogi["techniques"]:
        fail.append("landing walk fixture: the setup itself is not reached; the fixture proves nothing")
    if "the-finish" in nogi["techniques"] or "mat-guard/top" in nogi["positions"]:
        fail.append("landing walk fixture: a landing without a share in no-gi was followed there")
    print(f"  landing walk fixture            : {4 - len(fail)}/4 controls hold")
    return fail


def absent_landings(graph, walk, fr):
    """(landings read, of them in a finish, the ones that lead to a place this frame does not reach, the unknown):
    the table of every move this frame reaches, and every listing's own table where it is attempted."""
    positions, finishes = graph["positions"], {n["hub"] for n in graph["submissions"].values() if n.get("role") == "attacker"}
    read, ends, absent, unknown = 0, 0, [], []
    tables = [(n["name"], n) for s in ("transitions", "submissions") for n in graph[s].values()
              if n.get("role") == "attacker" and n["hub"] in walk["techniques"]]
    tables += [(f"{t['technique']} at {key}", t) for key in walk["positions"] for t in positions[key].get("transitions") or []
               if t.get("ownTable") and (t.get("attemptProbabilityByRuleset") or {}).get(fr)]
    for name, table in tables:
        for o in table.get("outcomes") or []:
            to, share = o.get("to") or "", (o.get("probabilityByRuleset") or {}).get(fr, o.get("probability"))
            if to == "game-over" or not share:
                continue
            read += 1
            if to in finishes:
                ends += 1
                if to not in walk["techniques"]:
                    absent.append(f"{name} -> {to}")
            elif positions.get(to, {}).get("role") in ("top", "bottom"):
                if to not in walk["positions"]:
                    absent.append(f"{name} -> {to}")
            else:
                unknown.append(f"{name} -> {to!r}")
    return read, ends, absent, unknown


def main():
    ap = argparse.ArgumentParser(description="Gate the per-ruleset exclusion layer and write its ledger.")
    ap.add_argument("--graph", default=str(GRAPH))
    ap.add_argument("--wire", default=str(WIRE))
    ap.add_argument("--ledger", default=str(LEDGER))
    ap.add_argument("--no-ledger", action="store_true")
    a = ap.parse_args()

    graph = json.loads(Path(a.graph).read_text(encoding="utf-8"))
    positions, hubs = role_nodes(graph), tech_hubs(graph)
    walk = {fr: frame_reachable(graph, fr) for fr in FRAMES}
    # The walk answers both columns; the exclusion layer ACTS on `EXCLUDING_FRAMES` only, because
    # the gi column is IBJJF legality rather than equipment (the reasoning is at that constant).
    # A non-excluding frame is admitted whole here too, or wire parity would report the emitter
    # "wrong" for correctly shipping the policy.
    reach = {fr: (walk[fr] if fr in EXCLUDING_FRAMES else
                  {"positions": set(positions),
                   "techniques": set(hubs)}) for fr in FRAMES}
    print("[validate_ruleset_availability] per-ruleset exclusion")
    fail = selftest_origin_walk() + selftest_listing_walk() + selftest_landing_walk()
    print(f"  position role-nodes walked      : {len(positions)}")
    print(f"  technique hubs walked           : {len(hubs)}")
    if len(positions) < MIN_POSITIONS or len(hubs) < MIN_TECHNIQUES:
        fail.append(f"coverage floor: {len(positions)} positions / {len(hubs)} techniques — the walk "
                    f"found almost nothing, which is what a clean run also looks like")

    excl, unreachable = {}, {}
    for fr in FRAMES:
        ep = sorted(k for k in positions if k not in reach[fr]["positions"])
        et = sorted(h for h in hubs if h not in reach[fr]["techniques"])
        excl[fr] = {"positions": ep, "techniques": et}
        # what the WALK found, whether or not the layer acts on it — the gi column is the report
        # that keeps the heel-hook decision visible and one-token reversible.
        unreachable[fr] = {"positions": sorted(k for k in positions if k not in walk[fr]["positions"]),
                           "techniques": sorted(h for h in hubs if h not in walk[fr]["techniques"])}
        act = "EXCLUDED" if fr in EXCLUDING_FRAMES else "reported only, not excluded"
        print(f"  {fr:<5} unreachable by the walk : {len(unreachable[fr]['positions']):>3} position "
              f"role-node(s), {len(unreachable[fr]['techniques']):>4} technique(s)  [{act}]")
    if not EXCLUDING_FRAMES:
        fail.append("EXCLUDING_FRAMES is empty — the layer is switched off, and an off layer prints "
                    "exactly what a corpus with no gi-only content prints")
    if len(excl["nogi"]["techniques"]) < MIN_EXCLUDED_NOGI:
        fail.append(f"only {len(excl['nogi']['techniques'])} techniques are absent in no-gi. The "
                    f"corpus authored per-frame zeros; a walk that finds none matched nothing.")

    # ── 2 + 3: what exclusion costs a SURVIVING position ────────────────────────────────────
    for fr in FRAMES:
        gone_t, gone_p = set(excl[fr]["techniques"]), set(excl[fr]["positions"])
        mass, dead, checked = [], [], 0
        for key, node in positions.items():
            if key in gone_p:
                continue
            live, lost = 0, 0
            for t in (node.get("transitions") or []):
                checked += 1
                v = (t.get("attemptProbabilityByRuleset") or {}).get(fr)
                v = v if isinstance(v, (int, float)) else 0
                if t.get("target") in gone_t:
                    lost += v
                elif v > 0:
                    live += 1
            if lost:
                mass.append((key, lost))
            if not live:
                dead.append(key)
        print(f"  {fr:<5} surviving positions      : {len(positions) - len(gone_p)}  "
              f"({checked} edges checked)")
        if mass:
            tot = sum(m for _, m in mass)
            fail.append(f"{fr}: {len(mass)} surviving position(s) lose {tot} attempt-percentage "
                        f"point(s) to an excluded technique — renormalization is now a real "
                        f"question and is the owner's call. First: {mass[:4]}")
        if dead:
            fail.append(f"{fr}: {len(dead)} surviving position(s) have NO exit left — a roll landing "
                        f"there is stuck. {dead[:6]}")

    # ── 4: every landing of a move this frame reaches ───────────────────────────────────────
    for fr in FRAMES:
        read, ends, absent, unknown = absent_landings(graph, walk[fr], fr)
        print(f"  {fr:<5} landings read             : {read}, {ends} of them in a finish; "
              f"{len(absent)} absent, {len(unknown)} unknown")
        if read < MIN_LANDINGS or ends < MIN_FINISH_LANDINGS:
            fail.append(f"{fr}: only {read} landings read, {ends} in a finish — the check matched next to nothing")
        if absent:
            fail.append(f"{fr}: {len(absent)} landing(s) of a move this ruleset deals lead to a place it does not "
                        f"have. Whoever lands there holds no cards. {absent[:6]}")
        if unknown:
            fail.append(f"{fr}: {len(unknown)} landing(s) name nothing in the graph. {unknown[:6]}")

    # ── 1: wire parity ──────────────────────────────────────────────────────────────────────
    wire_path = Path(a.wire)
    if not wire_path.exists():
        print(f"  wire parity                     : SKIPPED — {a.wire} not emitted "
              f"(run `npm run regenerate:neural`)")
        print("    NOT a pass. The wire is what ships; this run checked graph.json only.")
    else:
        wire = json.loads(wire_path.read_text(encoding="utf-8"))
        checked, mismatch = 0, []
        for n in wire.get("nodes", []):
            av = (n.get("cal") or {}).get("avail")
            if not isinstance(av, dict):
                continue
            nid, ty = n.get("id") or "", n.get("ty")
            if ty == "positions":
                slug = nid.split("/", 1)[-1].lower() if "/" in nid else nid.lower()
                cand = [slug, slug.rsplit("/", 1)[-1]]
                want = {fr: any(f"{c}/{r}" in reach[fr]["positions"] for c in cand for r in ("top", "bottom"))
                        for fr in FRAMES}
                if not any(f"{c}/{r}" in positions for c in cand for r in ("top", "bottom")):
                    continue
            else:
                slug = nid.split("/", 1)[-1].lower() if "/" in nid else nid.lower()
                keys = [slug, slug.replace("/", "-"), slugify(n.get("t") or "")]
                keys = [k for k in keys if k in hubs]
                if not keys:
                    continue
                want = {fr: any(k in reach[fr]["techniques"] for k in keys) for fr in FRAMES}
            checked += 1
            for fr in FRAMES:
                if bool(av.get(fr)) != want[fr]:
                    mismatch.append((nid, fr, bool(av.get(fr)), want[fr]))
        print(f"  wire parity                     : {checked} node(s) joined to the walk, "
              f"{len(mismatch)} disagree")
        if checked < MIN_TECHNIQUES:
            fail.append(f"wire parity joined only {checked} nodes — the join rotted, and a join that "
                        f"matches nothing reports clean")
        for nid, fr, got, want in mismatch[:12]:
            print(f"    {nid:<52} {fr}: wire={got} walk={want}")
        if mismatch:
            fail.append(f"{len(mismatch)} wire `avail` cell(s) disagree with the reachability walk. "
                        f"The wire is what the app filters on, so a cell that lies here is invisible "
                        f"to every app-side test. Re-run `npm run regenerate:neural`.")

    if not a.no_ledger:
        led = Path(a.ledger)
        led.parent.mkdir(parents=True, exist_ok=True)
        led.write_text(json.dumps({
            "note": ("Per-ruleset exclusion, DERIVED — regenerate with "
                     "`npm run validate:availability`. A node listed here is absent from that "
                     "ruleset's graph entirely. The verdict is reachability from "
                     "standing-position over that frame's own attempt probabilities; no name is "
                     "ever read (ruling P3a). Whether each row SHOULD be excluded is a content "
                     "question — see the gi column, which is IBJJF heel-hook legality, not "
                     "equipment."),
            "source": "scripts/regenerate_neural_data.py:frame_reachable over graph.json",
            "excluding_frames": list(EXCLUDING_FRAMES),
            "counts": {fr: {"excluded_positions": len(excl[fr]["positions"]),
                            "excluded_techniques": len(excl[fr]["techniques"]),
                            "unreachable_positions": len(unreachable[fr]["positions"]),
                            "unreachable_techniques": len(unreachable[fr]["techniques"]),
                            "acts": fr in EXCLUDING_FRAMES} for fr in FRAMES},
            "excluded": {fr: {"positions": excl[fr]["positions"],
                              "techniques": [{"id": h, "name": hubs[h]} for h in excl[fr]["techniques"]]}
                         for fr in FRAMES},
            "unreachable_but_not_excluded": {
                fr: {"positions": unreachable[fr]["positions"],
                     "techniques": [{"id": h, "name": hubs[h]} for h in unreachable[fr]["techniques"]]}
                for fr in FRAMES if fr not in EXCLUDING_FRAMES},
        }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"  ledger                          : {led.relative_to(ROOT)}")

    if fail:
        print("\n[validate_ruleset_availability] FAILED:", file=sys.stderr)
        for f in fail:
            print(f"  - {f}", file=sys.stderr)
        return 1
    print("\n[validate_ruleset_availability] OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
