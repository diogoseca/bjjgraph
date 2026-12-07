#!/usr/bin/env python3
"""check_systems_payload.py — prove source/quartz/static/neural/systems.json can carry the
Systems library and the graph highlight without lying to the app or to a paying customer.

Why this exists: systems.json is the ONLY place the Neural app (100% of default traffic) learns
that Systems guides exist, which graph nodes they reference, and which BJJFanatics
course to link. Two of those three are silent-failure shaped:
  * a `nodes` id that graph-data.json does not contain highlights NOTHING — the feature looks
    broken only to the user, never to the build;
  * a resolution regression (an index or alias change) degrades membership quietly, so the
    counts here are RATCHETS measured against the real numbers, not round guesses.
The third is worse than silent: a placeholder affiliate URL that ships once the AFFILIATE_REF
plumbing is live earns nothing and sends a customer to a broken promise.

Asserts:
  1. systems.json (and graph-data.json) exist and parse;
  2. one entry per content/Systems/*.json, ids unique + sorted + matching the built page path;
  3. every field the contract fixes is present and typed, summary <= 240 chars;
  4. every `nodes` id exists in graph-data.json;
  5. every system resolves >= 1 node (except KNOWN_EMPTY, empty today — see below);
  6. total unresolved <= UNRESOLVED_CEILING and total member nodes >= MIN_MEMBER_NODES;
  7. _meta counts agree with the arrays (catches a stale or hand-edited payload);
  8. products carry canonical HTTPS course URLs and explicit affiliate state; displayed
     placeholders always fail, regardless of configuration;
  9. THE PANEL CONTRACT — every member node is claimed by exactly one glue entry, and a
     family-expanded ref carries `fam` == its node count. See PANEL CONTRACT below;
 10. THE READABLE BODY — every System (and every concept sharing that chunk space) has a dossier
     chunk at the address the app computes from its `key`, and that chunk carries authored prose.
     See BODIES below.

ORDERING: check 8 assumes the ref has already been stamped, so in a pipeline that sets
AFFILIATE_REF this gate must run AFTER scripts/apply_affiliate_ref.py, not before it.

Usage:  python3 scripts/check_systems_payload.py
Exit:   0 = payload safe to ship, 1 = it would ship a dead highlight or a dead link.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT / "scripts"))
from regenerate_graph import quartz_slug  # same page-path transform the emitter uses
from _neural_content import fnv1a32          # the chunk address's OWN constructor, never a copy
from _system_guides import preview_errors

SYSTEMS_DIR = PROJECT_ROOT / "content" / "Systems"
from _systems_demand import SYSTEMS_SOURCE
# The full library, build-internal since v1.207.0 (never served; see _systems_demand.py).
PAYLOAD = SYSTEMS_SOURCE
GRAPH_DATA = PROJECT_ROOT / "source" / "quartz" / "static" / "neural" / "graph-data.json"
CONCEPTS = PROJECT_ROOT / "source" / "quartz" / "static" / "neural" / "concepts.json"
CHUNKS = PROJECT_ROOT / "source" / "quartz" / "static" / "neural" / "content"

SUMMARY_CAP = 240  # contract cap; keep in sync with regenerate_neural_data.SUMMARY_CAP

# ── PANEL CONTRACT ────────────────────────────────────────────────────────────────────────────
# "In this system" lists ONE ROW PER AUTHORED REFERENCE, not one per graph node.
#
# A related_content ref naming a submission FAMILY ("Calf Slicer") has no node of its own — a
# family hub is a flashcard aggregator, and 0 of 297 submission families appear in
# globalGraphLayout.json — so the emitter expands the name to the family's real "from X" finishes.
# Across the 47 Systems that is 909 of 1711 member nodes from 109 refs, and unrendered it made one
# authored word into eleven near-identical rows. The owner: one calf slicer "being applied from
# every fucking place".
#
# MEMBERSHIP IS NOT THE LEVER. A System is not exhaustive on anything — owner, verbatim: "systems
# aren't perfect perspectives. usually they cover some transitions, some positions, some
# submissions, they're not exhaustive by rule on anything... it doesn't need to cover the entire
# family of variants of a position." v1.151.0 ignored that and filtered members down to the ones
# whose from-position the System also authored; it deleted 759 of 1711 member nodes and removed 31
# authored refs outright, including `Inside Heel Hook` from the Craig Jones Leg Lock System. It was
# reverted in v1.152.0. Nothing here may filter membership again.
#
# The fix is presentational and lives in app.src.jsx renderSystemDetail: a glue entry carrying
# `fam` renders as ONE row with its variant count, expanding on click. This gate protects the two
# things that silently break it:
#   * a member node no glue entry claims would render as a loose ungrouped row (the panel's
#     defensive tail), so the collapse would leak rows nobody can explain;
#   * `fam` disagreeing with the node count would print a wrong number on the row.
FAM_REF_FLOOR = 90          # family-expanded refs the gate must actually SEE (measured 133).
                            # Zero here means the matcher matched nothing, which is not a pass.
                            # Recompute: python3 -c "import json;S=json.load(open('source/quartz/\
                            # static/neural/systems.json'))['systems'];print(sum(1 for s in S \
                            # for g in s['glue'] if g.get('fam')))"

# Measured 2026-08-09 (47 systems, 818 graph-typed related_content refs): every system resolves
# at least one node, so this allow-list is EMPTY on purpose. An entry here means a System whose
# related_content points at nothing the graph renders — justify it in a comment or fix the content.
KNOWN_EMPTY: frozenset[str] = frozenset()

# Measured: 3 unresolved refs, all "Achilles Lock" — content/Submissions/Achilles Lock.json is an
# edgeless stub (no role, no outcomes), so it has a page but no node in globalGraphLayout.json.
# Ratchet: fixing that content lowers this to 0; a resolution regression raises it and fails here.
UNRESOLVED_CEILING = 3

# Measured: 1711 member nodes across the 47 systems. Floor with headroom for ordinary content
# edits — a big drop means resolution broke, not that authors deleted a third of the corpus.
# It is ALSO the tripwire on the reverted v1.151.0 filter: any rule that narrows membership again
# lands here first (that filter took this to 952).
MIN_MEMBER_NODES = 1600

REQUIRED = {
    "id": str, "key": str, "name": str, "url": str, "summary": str, "type": str,
    "display_title": str, "aliases": list, "difficulty": str, "nodes": list, "unresolved": list, "products": list, "glue": list,
}

# ── BODIES ────────────────────────────────────────────────────────────────────────────────────
# A System's authored file is ~20KB of prose — 145,746 words across the 47 — and until v1.155.3
# the app read two fields of it. The rest now ships as a dossier chunk in the per-node content/
# chunk space, keyed "<Name>|System", fetched on demand by the panel through the same `_ngc()`
# cache a node dossier uses. The 82 concepts (v1.152.0) ride the same space, keyed
# "<Name>|Principle" / "<Name>|Learning".
#
# WHAT GOES WRONG WITHOUT THIS CHECK, and it is the repo's most repeated failure shape: the panel
# renders its index card either way. A body that never got emitted, a chunk written to a different
# address than the app computes, an authored field renamed upstream so a block comes back empty —
# every one of them looks like "this System just has a short page". So: resolve each `key` through
# the SAME fnv1a32 the writer used (imported, never re-implemented — CLAUDE.md 6.6), open the file
# the app would open, and count what is actually in it.
#
# Legacy concept blocks retain their existing coverage floors. Systems instead require a
# readable guide or legacy overview; filler section counts are not a quality signal.
# ── THE CROSS-TYPE RUNG, AND WHY IT NEEDS A FLOOR ─────────────────────────────────────────────
# `_resolve_member` tries the graph section the author's `content_type` names, and — only when that
# finds nothing — the other two. Measured 2026-08-31: it fires ONCE across both libraries.
# `Principles/Submission-Chains` names "Triangle from Guard" as a **Submission**; the node is
# `Transitions/Triangle-from-Guard`. Right about the move, wrong about the drawer, and the miss was
# invisible because an unresolved ref is a legitimate outcome (concepts: 2 unresolved -> 1, 729 lit
# nodes -> 730).
#
# A rung that stops firing is a rung that has silently rotted, and zero reads exactly like a pass —
# so the count it publishes (`_meta.crossTypeRefs`) has a floor. THE ONE WAY THIS GOES RED WITHOUT
# A BUG: an author fixes that ref's `content_type` in content/Principles/Submission Chains.json, at
# which point the rung correctly has nothing to do. Lower the floor to 0 in that same commit.
# systems.json legitimately reports 0 today (its authors typed the right sections), so only the
# concepts payload carries this floor.
CROSS_TYPE_FLOOR = 1
# Measured 2026-08-31: 730 lit nodes across 82 concepts (656 principle + 74 learning), 1 unresolved
# ref ("Achilles Lock" — a content page with no graph node: content/Submissions/Achilles Lock.json
# is an edgeless stub, the same gap systems.json reports three times). Floors and ceilings, not
# equalities: ordinary content edits move these by a few, a resolution regression moves them by a
# lot. Two concepts resolve 0 nodes ON PURPOSE (Principles/Flow-Rolling, Learning/Economy-of-Motion
# reference only other concepts), which is why there is no per-concept floor.
CONCEPT_NODES_FLOOR = 690
CONCEPT_UNRESOLVED_CEILING = 1

BODY_BLOCKS = {
    "System": ("guide", "overview"),
    "Principle": ("overview", "points", "contexts", "errors", "drills"),
    "Learning": ("overview", "points", "contexts", "errors", "drills"),
}


def check_bodies(entries: list[tuple[str, str, str]]) -> tuple[list[str], dict]:
    """Check 10. `entries` is (id, key, cat) for every System and concept.

    Returns (errors, per-category coverage). Fails on a missing chunk, a chunk that does not carry
    its own key, a body with no prose at all, and — the silent one — a BLOCK that fewer than half
    the entries of its library carry. A zero count is never a pass: `covered` is printed.
    """
    errors: list[str] = []
    cov: dict = {}
    cache: dict = {}
    for eid, key, cat in entries:
        c = cov.setdefault(cat, {"n": 0, "blocks": {b: 0 for b in BODY_BLOCKS[cat]}})
        c["n"] += 1
        if not key or not key.endswith("|" + cat):
            errors.append(f"{eid}: `key` {key!r} does not address the {cat} chunk space")
            continue
        h = fnv1a32(key)
        if h not in cache:
            f = CHUNKS / f"{h}.json"
            try:
                cache[h] = json.loads(f.read_text(encoding="utf-8")) if f.exists() else None
            except json.JSONDecodeError as exc:
                cache[h] = None
                errors.append(f"{eid}: chunk content/{h}.json does not parse — {exc}")
        chunk = cache[h]
        if chunk is None:
            errors.append(
                f"{eid}: no readable body at content/{h}.json (the address the app computes from "
                f"key {key!r}) — the panel would open a title and a link")
            continue
        body = chunk.get(key)
        if not isinstance(body, dict):
            errors.append(
                f"{eid}: chunk content/{h}.json exists but carries no {key!r} entry — a hash "
                f"collision was written wrong, or the key changed on one side only")
            continue
        if cat == 'System' and body.get('guide'):
            from _system_guides import validate_guide
            guide_errors, _ = validate_guide(body, emitted=True)
            errors.extend(f'{eid}: {e}' for e in guide_errors)
            for field in ('kind', 'display_title', 'audience', 'coverage', 'sources'):
                if field not in body['guide']:
                    errors.append(f'{eid}: guide missing {field}')
            if not isinstance(body.get('references'), list):
                errors.append(f'{eid}: references missing from guide dossier')
        present = [b for b in BODY_BLOCKS[cat] if body.get(b)]
        if not present:
            errors.append(f"{eid}: body is empty — every authored block came back blank")
        for b in present:
            c["blocks"][b] += 1
    for cat, c in sorted(cov.items()):
        if cat == "System":
            continue  # Guide fields replace legacy scaffolding; each body was checked above.
        for b, n in sorted(c["blocks"].items()):
            if n * 2 < c["n"]:
                errors.append(
                    f"{cat}: only {n} of {c['n']} bodies carry `{b}` — below the half-corpus rot "
                    f"floor. An authored field was renamed or stopped parsing; the panel renders "
                    f"the rest and says nothing")
    return errors, cov


def check_panel(systems: list, nodes_by_id: dict) -> tuple[list[str], int]:
    """Check 9 — the panel contract. Returns (errors, family refs seen); the caller FAILS on a
    zero coverage count, because a rule that matched nothing reads exactly like a rule that held.
    """
    errors: list[str] = []
    fam_refs = 0
    for s in systems:
        sid = s.get("id", "<no id>")
        glue = s.get("glue")
        if not isinstance(glue, list):
            errors.append(f"{sid}: `glue` missing or not a list — the panel cannot group rows")
            continue
        claimed = set()
        for g in glue:
            if not isinstance(g, dict):
                errors.append(f"{sid}: glue entry is not an object")
                continue
            g_nodes = g.get("nodes") or []
            claimed.update(g_nodes)
            if not g.get("fam"):
                continue
            fam_refs += 1
            if g["fam"] != len(g_nodes):
                errors.append(
                    f"{sid}: family ref {g.get('ref')!r} says fam={g['fam']} but carries "
                    f"{len(g_nodes)} node(s) — the collapsed row would print the wrong count")
        loose = [n for n in (s.get("nodes") or []) if n not in claimed]
        if loose:
            errors.append(
                f"{sid}: {len(loose)} member node(s) claimed by no glue entry — they would render "
                f"as loose ungrouped rows: {loose[:4]}")
    return errors, fam_refs


def check(payload: dict, node_ids: set[str], expected_ids: set[str]) -> list[str]:
    errors: list[str] = []
    systems = payload.get("systems")
    meta = payload.get("_meta") or {}
    if not isinstance(systems, list) or not systems:
        return ["systems.json: `systems` is missing or empty"]

    ids = [s.get("id") for s in systems]
    if len(set(ids)) != len(ids):
        dupes = sorted({i for i in ids if ids.count(i) > 1})
        errors.append(f"duplicate system ids: {dupes}")
    if ids != sorted(ids):
        errors.append("systems are not sorted by id — the payload must diff cleanly across re-runs")
    missing = expected_ids - set(ids)
    extra = set(ids) - expected_ids
    if missing:
        errors.append(f"{len(missing)} content/Systems file(s) absent from the payload: {sorted(missing)[:5]}")
    if extra:
        errors.append(f"{len(extra)} payload id(s) with no content/Systems file: {sorted(extra)[:5]}")
    if meta.get("count") != len(systems):
        errors.append(f"_meta.count {meta.get('count')} != {len(systems)} systems in the array")

    total_nodes = total_unresolved = 0
    for s in systems:
        sid = s.get("id", "<no id>")
        for key, typ in REQUIRED.items():
            if not isinstance(s.get(key), typ):
                errors.append(f"{sid}: `{key}` missing or not {typ.__name__}")
        if not isinstance(s.get("nodes"), list) or not isinstance(s.get("products"), list):
            continue  # typed errors already reported; the per-item checks below would crash
        if s.get("url") != f"/{sid}":
            errors.append(f"{sid}: url {s.get('url')!r} does not match the page path /{sid}")
        if len(s.get("summary") or "") > SUMMARY_CAP:
            errors.append(f"{sid}: summary is {len(s['summary'])} chars (cap {SUMMARY_CAP})")
        if "preview" in s:
            preview = s["preview"]
            if not isinstance(preview, dict) or set(preview) != {"provider", "embed_url", "title", "kind"}:
                errors.append(f"{sid}: preview must carry only compact opening media metadata")
            elif (preview_errors(preview) or preview.get("kind") not in ("trailer", "sample")
                  or not isinstance(preview.get("title"), str) or not preview["title"].strip()):
                errors.append(f"{sid}: preview requires an allowlisted player, title and kind")

        unknown = [n for n in s["nodes"] if n not in node_ids]
        if unknown:
            errors.append(
                f"{sid}: {len(unknown)} node id(s) absent from graph-data.json — the highlight "
                f"would light nothing: {unknown[:4]}")
        if not s["nodes"] and sid not in KNOWN_EMPTY:
            errors.append(f"{sid}: resolved 0 graph nodes and is not in KNOWN_EMPTY")
        total_nodes += len(s["nodes"])
        total_unresolved += len(s.get("unresolved") or [])

        for p in s["products"]:
            if not isinstance(p, dict):
                errors.append(f"{sid}: product entry is not an object")
                continue
            for key in ("name", "instructor", "url", "course_url"):
                if not isinstance(p.get(key), str):
                    errors.append(f"{sid}: product `{key}` missing or not a string")
            from _system_guides import canonical_course_url
            if not canonical_course_url(p.get('course_url')) or not isinstance(p.get('affiliate'), bool):
                errors.append(f'{sid}: product must carry canonical course_url and affiliate boolean')
            url = p.get("url") or ""
            if 'REPLACE_ME' in url:
                errors.append(f'{sid}: displayed product placeholder is always invalid')
            if not url.startswith("https://"):
                errors.append(f"{sid}: product {p.get('name')!r} url is not https: {url!r}")

    if total_unresolved > UNRESOLVED_CEILING:
        errors.append(
            f"{total_unresolved} unresolved related_content refs exceeds the measured ceiling "
            f"{UNRESOLVED_CEILING} — membership resolution regressed (or new content references a "
            f"name the graph has no node for)")
    if total_nodes < MIN_MEMBER_NODES:
        errors.append(
            f"only {total_nodes} member nodes resolved, below the floor {MIN_MEMBER_NODES} — "
            f"resolution regressed")
    if meta.get("unresolved") != total_unresolved:
        errors.append(f"_meta.unresolved {meta.get('unresolved')} != {total_unresolved} in the arrays")
    if meta.get("nodes") not in (None, total_nodes):
        errors.append(f"_meta.nodes {meta.get('nodes')} != {total_nodes} in the arrays")
    return errors


def check_concept_membership(payload: dict, nodes_by_id: dict) -> tuple[list[str], int]:
    """Count live highlights using the same ordinal-based membership as _onConcepts.

    Count decoded members, not metadata or raw mask bits: retired/unknown ordinals
    cannot light a graph node and must not inflate the coverage floor.
    """
    errors, total = [], 0
    live_ordinals = {n["o"] for n in nodes_by_id.values()
                     if type(n.get("o")) is int and n["o"] >= 0}
    live_mask = sum(1 << ordinal for ordinal in live_ordinals)
    for concept in payload.get("concepts") or []:
        cid = concept.get("id", "<no id>")
        if concept.get("allNodes"):
            total += len(live_ordinals)
        elif "nodeMask" in concept:
            encoded = concept["nodeMask"]
            if not isinstance(encoded, str) or not re.fullmatch(r"[0-9a-fA-F]+", encoded):
                errors.append(f"{cid}: nodeMask must be a nonempty hexadecimal string")
                continue
            mask = int(encoded, 16)
            if mask & ~live_mask:
                errors.append(f"{cid}: nodeMask references ordinals absent from graph-data.json")
            total += (mask & live_mask).bit_count()
        else:
            members = concept.get("nodes")
            if not isinstance(members, list) or any(not isinstance(n, str) for n in members):
                errors.append(f"{cid}: nodes must be an array of graph ids")
                continue
            unknown = set(members) - nodes_by_id.keys()
            if unknown:
                errors.append(f"{cid}: nodes absent from graph-data.json: {sorted(unknown)}")
            total += len(set(members) & nodes_by_id.keys())
    if (payload.get("_meta") or {}).get("nodes") != total:
        errors.append(f"concepts: _meta.nodes disagrees with decoded membership ({total})")
    return errors, total


def check_media(systems, sources):
    """An omitted preview is a regression even when every remaining URL is valid."""
    errors, previews, covers = [], 0, 0
    emitted = {entry['id']: entry for entry in systems}
    for sid, source in sources.items():
        entry = emitted.get(sid, {})
        products = [p for p in source.get('products') or [] if p.get('link_status') == 'live']
        preview = (source.get('guide') or {}).get('preview') if products else None
        expected = {key: preview.get(key) for key in ('provider', 'embed_url', 'title', 'kind')} if preview else None
        if entry.get('preview') != expected:
            errors.append(f'{sid}: opening preview differs from the authored course intro')
        previews += bool(expected)
        indexed = {p.get('id'): p for p in entry.get('products') or []}
        for product in products:
            image = product.get('image')
            if image:
                covers += 1
                if indexed.get(product.get('id'), {}).get('image') != image:
                    errors.append(f'{sid}: course cover missing or different in Systems index')
    return errors, previews, covers


def main() -> None:
    for path in (PAYLOAD, GRAPH_DATA):
        if not path.exists():
            print(f"[check_systems_payload] ERROR: {path.relative_to(PROJECT_ROOT)} missing — run "
                  f"`npm run regenerate:neural` (or python3 scripts/regenerate_neural_data.py)",
                  file=sys.stderr)
            sys.exit(1)
    try:
        payload = json.loads(PAYLOAD.read_text())
        nodes_by_id = {n["id"]: n for n in json.loads(GRAPH_DATA.read_text())["nodes"]}
        node_ids = set(nodes_by_id)
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        print(f"[check_systems_payload] ERROR: unreadable payload — {exc}", file=sys.stderr)
        sys.exit(1)

    sources = {f"Systems/{quartz_slug(p.stem)}": json.loads(p.read_text()) for p in SYSTEMS_DIR.glob("*.json")}
    expected_ids = set(sources)
    errors = check(payload, node_ids, expected_ids)
    media_errors, previews, covers = check_media(payload.get("systems") or [], sources)
    errors.extend(media_errors)
    if not previews or not covers:
        errors.append("Systems media coverage is empty; audit must include intros and course covers")

    panel_errors, fam_refs = check_panel(payload.get("systems") or [], nodes_by_id)
    errors.extend(panel_errors)
    if fam_refs < FAM_REF_FLOOR:
        errors.append(
            f"the panel contract saw only {fam_refs} family-expanded ref(s), below the floor "
            f"{FAM_REF_FLOOR} — check 9 matched (almost) nothing, which reads exactly like a pass "
            f"and is not one. `glue[].fam` is what collapses eleven calf slicers into one row; "
            f"without it the panel silently goes back to one row per node")

    # ── check 10: the readable bodies, for BOTH libraries that share the chunk space ──
    # concepts.json is emitted by the same script in the same run, so its absence is a broken
    # emit, not an old tree — say which, rather than skipping quietly (CLAUDE.md 6.6).
    entries = [(s.get("id", "<no id>"), s.get("key") or "", "System")
               for s in payload.get("systems") or []]
    if CONCEPTS.exists():
        try:
            # A concept row ships no `key` since ROOM1 (v1.373.0): it is name + "|" + cat, the rule the app's
            # ngWireConcepts rebuilds it by (neural/src/wire-keys.src.js). An older row that carries one keeps it.
            for c in json.loads(CONCEPTS.read_text()).get("concepts") or []:
                ckey = c.get("key") or (f"{c['name']}|{c['cat']}" if c.get("name") and c.get("cat") else "")
                entries.append((c.get("id", "<no id>"), ckey,
                                c.get("cat") if c.get("cat") in BODY_BLOCKS else "Principle"))
        except json.JSONDecodeError as exc:
            errors.append(f"concepts.json does not parse — {exc}")
    else:
        errors.append("concepts.json is missing beside systems.json — both are emitted by "
                      "regenerate_neural_data.py in one run, so one without the other means the "
                      "emit is broken, not that the tree is old")
    body_errors, body_cov = check_bodies(entries)
    errors.extend(body_errors)

    # ── the concepts payload's own ratchets, on the same read ──
    cmeta, clit, cunres = {}, 0, 0
    if CONCEPTS.exists():
        try:
            cdoc = json.loads(CONCEPTS.read_text())
            cmeta = cdoc.get("_meta") or {}
            membership_errors, clit = check_concept_membership(cdoc, nodes_by_id)
            errors.extend(membership_errors)
            cunres = sum(len(c.get("unresolved") or []) for c in cdoc.get("concepts") or [])
        except json.JSONDecodeError:
            pass  # already reported above
        if cmeta:
            if cmeta.get("crossTypeRefs", 0) < CROSS_TYPE_FLOOR:
                errors.append(
                    f"concepts: the cross-type resolution rung fired "
                    f"{cmeta.get('crossTypeRefs', 0)} time(s), below the floor {CROSS_TYPE_FLOOR} "
                    f"— a rung that matches nothing reads exactly like a rung that held. Either it "
                    f"was removed, or an author fixed the ref it exists for (then lower the floor "
                    f"to 0 in that same commit)")
            if clit < CONCEPT_NODES_FLOOR:
                errors.append(
                    f"concepts: only {clit} lit nodes across the concepts, below the floor "
                    f"{CONCEPT_NODES_FLOOR} — membership resolution regressed")
            if cunres > CONCEPT_UNRESOLVED_CEILING:
                errors.append(
                    f"concepts: {cunres} unresolved related_content refs exceeds the measured "
                    f"ceiling {CONCEPT_UNRESOLVED_CEILING} — a resolution regression, or new "
                    f"content naming something the graph has no node for")

    placeholders = [
        (s["id"], p.get("url", ""))
        for s in payload.get("systems", []) if isinstance(s.get("products"), list)
        for p in s["products"] if isinstance(p, dict) and "REPLACE_ME" in (p.get("url") or "")
    ]
    if placeholders:
        errors.append(f'{len(placeholders)} unresolved product placeholders (no configuration exception)')

    if errors:
        print("[check_systems_payload] FAIL", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        sys.exit(1)

    systems = payload["systems"]
    meta = payload.get("_meta") or {}
    nodes = sum(len(s["nodes"]) for s in systems)
    unres = sum(len(s.get("unresolved") or []) for s in systems)
    prods = sum(len(s["products"]) for s in systems)
    print(f"[check_systems_payload] OK — {len(systems)} systems, {nodes} member nodes "
          f"(all present in graph-data.json), {unres}/{UNRESOLVED_CEILING} unresolved refs, "
          f"{prods} product(s) across {sum(1 for s in systems if s['products'])} system(s), "
          f"{meta.get('nonGraphRefs', '?')} non-graph cross-refs skipped")
    print(f"[check_systems_payload] media OK — {previews} course intros, {covers} exact course covers matched to source")
    print(f"[check_systems_payload] panel OK — {fam_refs} family-expanded ref(s) checked "
          f"(floor {FAM_REF_FLOOR}), each collapsing to one row with a matching variant count; "
          f"every member node is claimed by a glue entry")
    if cmeta:
        print(f"[check_systems_payload] concepts OK — {clit} lit nodes (floor "
              f"{CONCEPT_NODES_FLOOR}), {cunres}/{CONCEPT_UNRESOLVED_CEILING} unresolved, "
              f"cross-type rung fired {cmeta.get('crossTypeRefs', 0)}x (floor {CROSS_TYPE_FLOOR})")
    for cat, c in sorted(body_cov.items()):
        print(f"[check_systems_payload] bodies OK — {c['n']} {cat} dossier(s) found at the "
              f"address the app computes, blocks: "
              + ", ".join(f"{b} {n}" for b, n in sorted(c["blocks"].items())))



if __name__ == "__main__":
    main()
