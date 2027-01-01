#!/usr/bin/env python3
"""Payload-budget gate — per-page HTML bytes + shared bundle ceilings.

Why this exists (v1.80.0, legacy-variant excision): the site shipped TWO front-ends to
every visitor. The default is the Neural app; the old Quartz page UI was opt-in via
`?variant=legacy` and nobody opted in — yet every page carried it. That dead weight was
the single largest lever on a real-user LCP P75 of ~13.7s.

Deleting weight once is easy; keeping it deleted is the hard part. This gate is a
RATCHET on emitted bytes: it measures the built site against ceilings committed in
tests/artifacts/budget_site.json and fails when the payload grows past them. It is
deliberately stdlib-only; see Usage and --help for explicit baseline controls.

WHERE IT RUNS (wired in v1.80.2 — it shipped in v1.80.0 with no caller at all, and an
unwired ratchet is not a ratchet):
  - `npm run validate:payload`             — the direct entry point.
  - `npm run build`                        — chained on the end, so every local build gates.
  - .github/workflows/deploy.yaml          — step "Payload budget (gate)".
  - .github/workflows/deploy-dev.yaml      — step "Payload budget (gate)".
The workflows do NOT invoke root `npm run build` (they re-list the build steps inline), so
the step is placed there explicitly — AFTER "Copy raw HTML folder" and "Build Forward
development libraries", both of which write into source/public. Measuring before them would
compare a smaller tree than we actually ship.

What it measures:
  - postscript.js / prescript.js / index.css — the shared bundles every page loads.
  - A representative sample of page archetypes: total HTML bytes per page.
  - Aggregate emitted HTML bytes across every .html in the build (catches a regression
    that hides in the long tail rather than in the sample).
  - THE NEURAL EAGER SET (v1.80.4): every byte under static/neural/ that is NOT inside an
    on-demand chunk directory. This is the payload a first-time visitor pulls before they
    can make a move, and it was 39.3MB raw / 10.1MB gzip — the whole defect. It is measured
    as "the directory minus the chunk dirs (and the few declared DEFERRED)" rather than as
    a hand-listed set of boot files on purpose: a list of boot files could be made green by
    shortening the list, whereas this can only be made green by actually moving weight
    behind an on-demand fetch. The deferred set is small, named, separately capped, and
    cross-checked by the browser gate — see DEFERRED.

Usage:
  python3 scripts/check_payload_budget.py --update   # (re)seed ceilings from a build
  python3 scripts/check_payload_budget.py            # gate: exit 1 if over budget
  python3 scripts/check_payload_budget.py --public COPY --jobs 1  # inspect a copied emit
  python3 scripts/check_payload_budget.py --set-floors --floor tag_routes --reason "..."

A ceiling is a MAX, so shrinking always passes. Re-seeding with --update RAISES the
ceilings to whatever the current build emits, so it must be a deliberate, separately
justified commit — never a way to make a regression green. The neural ceilings are the one
exception to "seed from a build": they are TARGETS, set by hand from the field data
(Cloudflare Observatory LCP P75 13,764ms) and deliberately left RED until the code meets
them, so --update never lowers them silently — see NEURAL_TARGET below.

ONE OF THOSE CEILINGS IS NO LONGER A CEILING (v1.189.0, owner's call). `eager_gzip_bytes`
left this file for the three-band policy in tests/artifacts/payload_policy.json: a target it
may sit above, an action threshold it may not cross, and a cap on how much ONE change may
add. scripts/_payload_policy.py carries the full rationale and the owner's own words. Why it
had to move, in one measurement: on the tree this change was written against the eager set
gzips to 329,808 against a 330,000 ceiling — 192 BYTES — so the next neural feature of any
size was going to go red on arrival, and the only move available was to raise the ceiling
again. budget_neural.json's `raising_a_ceiling` note is three such raises long, and one of
them skipped a deploy.

HOW THE POLICY NUMBERS ARE SET, because the old answer ("--update in its own commit") is
wrong for them and answering it wrongly is how a gate gets worked around:
  · target / action / delta_cap — BY HAND, in tests/artifacts/payload_policy.json, with the
    reasoning in that file's own _comment. There is no flag; they are a judgement, not a
    measurement, and --update refuses to touch them (it says so out loud).
  · baseline — `--accept-baseline <metric> --reason "..."`, which measures, checks the new
    figure is not itself over the action threshold, and records the previous value, the ref,
    the date and the reason. Never automatic: a baseline that advanced itself on every green
    run would make the delta cap vacuous (delta always 0) while still reading as a check that
    ran. See _payload_policy.py.
"""
import argparse
import gzip
import hashlib
import re
import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _payload_policy as policy  # noqa: E402  (stdlib-only sibling, same directory)

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "source/public"
BUDGET = ROOT / "tests/artifacts/budget_site.json"

# The census comes from the SAME walk check_build_fingerprint.py uses. This gate must not
# grow a second way to count pages: the moment two counters exist, the one that drifts
# quietly is the one a gate is trusting (CLAUDE.md 6.5).
from emit_fingerprint import coverage as _emit_coverage, scan_tree as _emit_scan  # noqa: E402
# THE DEV HUB IS NOT THE SITE (SCREENS1, v1.399.4, the orchestrator's word): /dev/ is the owner's (no page links it,
# robots disallows it, every page of it is noindex) and carries the "Every screen" gallery's committed pictures. Both
# page walks below leave it out, through the SAME predicate the build census uses (scripts/_dev_hub.py), and the count
# left out is printed and must be non-zero while forward/ exists (Tier 0, check_floors). Before this, the hub's pages
# were in html_total_bytes and html_file_count (11 pages on dev 2a6695db1), so a page added for the owner moved a budget
# no visitor pays. scripts/check_dev_hub_private.py walks html_pages() and fails if it ever yields a hub page.
from _dev_hub import HUB_DIR, exclude_hub, hub_problems  # noqa: E402

# ---------------------------------------------------------------------------
# TIER 0 -- NON-TRIVIALITY FLOORS.
#
# Every other number in this file is a CEILING: shrinking passes. That is right for bytes
# and catastrophic for counts, and until now the counts were not checked at all --
# `html_file_count` was measured at measure() and only ever INTERPOLATED into two f-strings.
# Nothing compared it. Combined with check_seo_parity.py sampling 10 routes and scoping to
# the <article>, a build that emitted a TENTH of the site passed this gate, that gate and
# the byte ratchet simultaneously, because a tenth of the site is comfortably under every
# ceiling.
#
# Measured proof that the number was unwatched: the committed `observed.html_file_count`
# in budget_site.json read 6182 while a fresh build of HEAD emits 6149. A 33-page
# disagreement sat in a committed baseline and no run cared, because nothing read it.
#
# These floors are HAND-SET and deliberately ~10-15% below the real figures: they catch a
# collapse, not drift. --update must never touch them -- a floor that re-seeds itself from
# the current build is a check that can never fail (CLAUDE.md 8: "a self-advancing baseline
# is a delta check that never runs"). Move one with --set-floors --reason "...".
# ---------------------------------------------------------------------------
FLOOR_KEYS = ("html_file_count", "jsonld_blocks", "article_links", "static_files", "tag_routes")
DEFAULT_FLOORS = {
    "html_file_count": 5800,    # 6,149 emitted at v1.192.3
    "jsonld_blocks": 31000,     # 33,438
    "article_links": 200000,    # 212,983
    "static_files": 4600,       # 4,957
}
# tag_routes intentionally has NO default: a current emitted tree must supply its floor
# through --set-floors --reason. Historical prose is not a measurement. The always-emitted
# tags/index.html is excluded, because its presence does not prove any named tag survived.
# If a build exceeds ROT_FACTOR x the floor, the floor has stopped meaning anything.
# Say so: a floor nobody revisits is how "we have a check" becomes untrue quietly.
ROT_FACTOR = 2.0
GATE = "scripts/check_payload_budget.py"  # how this gate names itself in the policy file

# The Neural app's data root, and the subdirectories inside it that hold ON-DEMAND chunks
# (fetched per deck / per node, never at boot). Everything else under NEURAL_DIR is eager.
NEURAL_DIR = "static/neural"
# `carry` (CARD1-S3, v1.304.0): the one-time carry's files (scripts/regenerate_neural_data.py `write_card_carry`), fetched
# only by a record that may hold a key v1.182.2's rewrite orphaned, once, never at boot by a fresh visitor
# (e2e/journeys/payload-first-hand.spec.ts bans it from the boot path by name).
CHUNK_DIRS = ("flashcards", "content", "submission-details", "mdp", "carry")

# Top-level payloads the app deliberately does NOT fetch at boot. Kept as an explicit, tiny list
# because the alternative — silently scoring them as eager — makes this gate measure something
# that is not true, and a wrong gate gets worked around rather than obeyed.
#
# The obvious objection is that a list of exclusions is a loophole (add a file, weight vanishes).
# What closes it: e2e/journeys/payload-first-hand.spec.ts measures the SAME weight from a real
# browser, counting whatever the page actually requests. A file wrongly declared deferred here
# still shows up there. The two gates cross-check each other, and the deferred set has its own
# ceiling below so it cannot grow unbounded either.
#   · systems-index.json — the Systems library list (v1.207.0): fetched on reference intent. Each
#     system's full record is a per-system chunk under content/system-records/. The old full
#     library, systems.json, is RETIRED from the served tree (see RETIRED below).
#   · concepts.json — the Principles + Learning index (v1.152.0): read only when the Explore tab
#     renders one of those two sections. Its readable BODIES are not here at all — they live in
#     the per-node content/ chunk space, so they are already scored as on-demand chunks.
#   · aliases.json — exact-site naming metadata, fetched when Explore/search is used.
#   · app/reading.css — the More fold's stylesheet (v1.194.0): fetched by `_ensureReadCSS()` on
#     the first deliberate press of More, which is always after the first hand. Never imported
#     at boot, never prefetched — a prefetch would put it back on the first-hand bill. The
#     browser gate bans it from boot by name (payload-first-hand.spec.ts BANNED_ON_BOOT), and
#     neural/build/build.mjs asserts its rules are present there AND absent from neural.css.
#   · app/reference.css — Systems, Principles and Learning styles, fetched only when a
#     reference index is requested. The browser gate likewise bans this stylesheet at boot.
# ONE ENTRY PER LINE, and the trailing comma is load-bearing: every branch that defers a new
# artifact then ADDS a line instead of rewriting the one line everybody else also rewrote.
# Two branches invented a deferred stylesheet a week apart and collided here on nothing.
DEFERRED = (
    # The library list is fetched on reference intent; records are genuine per-system content
    # chunks. The legacy full response is retired (RETIRED below), not deferred.
    "systems-index.json",
    "concepts.json",
    "aliases.json",
    "app/reading.css",
    "app/reader.js",
    "app/reference.css",
    # Model code is real deferred JS, still charged to the aggregate raw cap.
    # Mechanics data lives in bounded mdp/ shards; the entire path is boot-banned.
    "app/gameplan.js",
    "app/game-study.js",
    "app/game-study.worker.js",
    "app/settings-ui.js",
    "app/mastery-gold.js",
    # v1.401.0 (U264 a): the belt drawn and the slab's pace, imported after the first playable hand or on intent.
    "app/belt-art.js",
    # v1.430.0: the introduction, for a newcomer's device alone, beside the graph: the draw and the steps, and the file that tells it.
    "app/intro.js",
    "app/intro-film.js",
    # v1.437.0: the front page's map at rest, its button and its clock, asked for on "/" alone, beside the graph (or by intro.js, for whom it has no story).
    "app/opening.js",
    "app/place-view.js",
    # v1.441.0: the figure in the ball you stand on, imported by place-view.js where its store has an address (figures-store.src.js: none yet).
    "app/figures.js",
    # v1.428.0 (EDGE1): the marks for the linked dots out of sight, imported with belt-art.js.
    "app/edge-line.js",
    # The belt lessons and the collection, drawn (v1.429.0): imported when Master the game first opens (`_ensureCorridor`).
    "app/corridor.js",
    # v1.431.0: what is told of a failure on a visitor's device, imported once something has failed.
    "app/errors.js",
)

# Ordinary worker JavaScript, shared between two independently created workers.
# Count EVERY retained content-hashed generation, not only the current build's file.
# This is a deferred asset category, never a data chunk or a byte-budget exemption.
DEFERRED_WORKER_CORE = re.compile(r"app/game-worker-core-([0-9a-f]{64})\.js")


# RETIRED FROM THE SERVED TREE. A file here must never be emitted under static/neural again: served,
# it would be scored as EAGER boot weight (it is not deferred), so a regression would read as an
# unexplained eager jump. It is refused BY NAME instead. systems.json (v1.207.0, owner ruling
# 2026-09-29): the full Systems library is build-internal, scripts/_systems_demand.py SYSTEMS_SOURCE.
RETIRED = ("systems.json",)


# KEPT FOR OTHERS, WEIGHED APART (v1.438.1). The app asks for the lean copy of the graph, app/graph-data.json, and that one is
# first download like any file here that is not named above. The full graph-data.json stays served at its address: for an app of
# before a deploy, for whatever else reads it, and for this app where the lean copy does not come. So an ordinary visit never
# downloads it, and it is no later file either. ONE NAME, with the file the app asks for in its place: without that one the app
# would fetch the full one, and the gate is red. That an ordinary start asks for the lean one and never for this one is
# e2e/journeys/lean-graph.spec.ts, without which this class could hide a second download.
KEPT = {"graph-data.json": "app/graph-data.json"}


def is_deferred_neural_asset(relative: str) -> bool:
    return relative in DEFERRED or DEFERRED_WORKER_CORE.fullmatch(relative) is not None



# Hand-set TARGETS, not seeded observations (see the module docstring). "Eager" is the raw
# and gzip weight of the boot set; a chunk ceiling keeps the on-demand path honest (a 5MB
# "chunk" is a monolith with a new name).
# Ratcheted DOWN in v1.107.1 after the graph-data wire compaction (v1.107.0) landed the eager
# set at 1,302,636 raw / 271,124 gzip: the new ceilings hold ~20% headroom for content growth
# while making a return of the fat wire (or any new eager payload of that class) a hard red.
#
# `eager_gzip_bytes` IS DELIBERATELY ABSENT (v1.189.0) — it is governed by the three-band policy
# in tests/artifacts/payload_policy.json, not by a ceiling here. Putting it back would SHADOW the
# policy silently (a stale hard ceiling and a soft one enforce different things and only the
# stricter is ever seen), so POLICY_OWNED below turns that mistake into a hard, named failure
# rather than a quiet reversion.
NEURAL_TARGET = {
    "eager_raw_bytes": 1_600_000,
    # The full graph file, KEPT above: 547,155 B when it was set apart (v1.438.1), with a tenth of room for content.
    "kept_raw_bytes": 600_000,
    "chunk_max_bytes": 40_000,
    # D-370 (inside D-365's re-based allowance of 506_835): exact measurement, no headroom. The
    # video cards' merge took the deferred set down to 504_337 (D-368); D-355's article view (layout C,
    # D-369's phone catch order, U9 b's left index, U11, U12 a) and D-370's tiered execution search
    # bring it to 506_825. The history is budget_site.json's deferred_raw_note.
    # U16 b / U14 b (owner, 2026-10-24): band-only catch plus centred dividers measure 506_817.
    # The exact ceiling steps down by 8 bytes; the 506_835 authorized maximum is unchanged.
    # U100 a (owner, 2026-11-06): he approved up to 507_117. v1.253.0 stands at exactly 504_252: the shelf's retirement (U114 a) paid
    # back 4,466 B, and #354's two review rounds took 1,274 B of it. v1.254.0: 504_371, +119 B (the reader's free-space list names the
    # search icon; a reader button's pointer click counts only if its own pointerdown was on it). v1.254.1: 504_376, +5 B (Retry keeps the
    # address's #section). The ledger is budget_site.json's note.
    # v1.255.0: 504_652, +276 B (hidden moves' settings row, settings-ui.js), on v1.254.1's 504_376.
    # v1.259.0 (HIDESEC2, owner U131 b2): 510_977, exactly the build merged with #373 (v1.258.0, f998a1473; 505_644 on its own), +5_333 B
    # of this PR's (a closed part's message and its press rule, Settings at its switch, free roam taking it away, #372's review fixes).
    # The owner, 11 Nov 2026, briefing answer U134 b, approved up to 512_000 B for that day's fixes; 1_023 B of it are left.
    # v1.262.10 (PAYBASE3): 510_981, +4 B: one more character of the version in 4 deferred files (game-study.js,
    # game-study.worker.js, game-values.js, settings-ui.js, +1 B each), no code. Under U134 b's 512_000, 1_019 B remain;
    # at v1.263.0 the set is 4 B smaller again.
    # v1.266.0 (knownshown, the owner's must of 13 Nov): 511_007, +44 B on dev v1.265.2's 510_963: Settings' hidden-moves
    # line says a move you know stays face up until it is due (settings-ui.js only, 22_113 -> 22_157 B); under the
    # standing 512_000 B ruling (U134 b), 993 B remain.
    # v1.268.0 (KS2, the owner's U166 b): 511_043, +36 B on dev v1.266.0's 511_007: Settings' line names a move whose
    # flashcards you have learned beside a move you know (settings-ui.js only, 22_157 -> 22_193 B); 957 B of 512_000 remain.
    # v1.278.0 (STAGE3, the owner's U170 a: "its own file, loaded when you open the drawer", up to about 550_000, each PR
    # moving it to exactly its measured use): 519_911, +9_642 B on dev v1.272.0's 510_269 (as v1.270.2's), all of it gameplan.js (the order
    # Practice asks in, practice-queue.src.js, and the plan built from it; 9_716 -> 19_358 B); 30_089 B of 550_000 remain.
    # v1.278.0 STAGE3-R1 (the independent read's fixes): 520_149, +238 B more in gameplan.js (19_358 -> 19_596: the rows
    # "More new cards" adds named apart in the lines, no re-plan claim, the day's floor); 29_851 B of 550_000 remain.
    # v1.278.0 STAGE3-R2 (the delta read's small items): 520_258, +109 B more in gameplan.js (19_596 -> 19_705: a Path lesson
    # named "From the Path" and counted apart in the lines); 29_742 B of 550_000 remain.
    # v1.278.0 on dev v1.273.0 (DEV405, PR #405 merged in): 520_300, +42 B in gameplan.js (19_705 -> 19_747: it bundles
    # rating.src.js, which #405 grew); 29_700 B of 550_000 remain.
    # v1.278.0 ANKI1 (the owner's Anki rule): 520_499, +199 B in gameplan.js (19_747 -> 19_946: the law's due-first visits,
    # the guard and the new-only-when-nothing-is-due step); 29_501 B of 550_000 remain.
    # v1.278.0 on dev v1.276.1 (GO409, ANKI1-R1 merged in): 521_639, +1_140 B in gameplan.js (19_946 -> 21_086: ANKI1-R1's
    # code, and rating.src.js, which gameplan.js bundles and PR #412 grew); dev's own use is 510_269; 28_361 B of 550_000 remain.
    # v1.278.2 (R409, on dev v1.278.1): 521_758, +119 B in gameplan.js (21_086 -> 21_205: the law counting the due-longest
    # cards its guard could not take, and the plan saying whether its guard is whole); dev's own use is 521_639; 28_242 B
    # of 550_000 remain.
    # v1.279.0 (SRS-GO, the owner's ladder, on dev v1.278.2): 522_012, +254 B, +127 B each in game-study.js (78_719 ->
    # 78_846) and the game worker's shared core (70_245 -> 70_372): both bundle knowledge-profile.src.js, and its new
    # ladder (NG_KNOWLEDGE_LADDER, built at load) rides along; dev's own use is 521_758; 27_988 B of 550_000 remain.
    # v1.279.0 SRS-R1 (the independent read's fixes): 522_091, +79 B more in gameplan.js (21_205 -> 21_284: it bundles
    # rating.src.js, whose read of a row is now its true interval and whose shared-question row choice, ngRatingNewerRow,
    # the Practice order now shares); dev's own use is 521_758; 27_909 B of 550_000 remain.
    # v1.286.0 (STAGE4 S0, the Practice order builds moves, on dev v1.280.2): 522_888, +1_571 B in gameplan.js (21_284 ->
    # 22_855: practice-queue.src.js builds the moves the rating prices, and the plan passes them through; the app asks
    # for none yet); dev's own use is 521_317; 27_112 B of 550_000 remain.
    # v1.286.0 (STAGE4 S0's final head, on dev v1.282.2): 522_323, -565 B on the branch's last ceiling: gameplan.js 21_885 ->
    # 23_457 (+1_572, S0's own: the Practice order builds moves; the rest of dev's deferred set is smaller since PR #423);
    # dev's own use is 520_751; 27_677 B of 550_000 remain.
    # v1.290.0 (L1, Master the game's list, on dev v1.287.0): 529_853, +7_530 B on the last ceiling: gameplan.js 23_460 -> 30_990,
    # L1's own (master-list.src.js, kept out of the eager core); 20_147 B of 550_000 remain.
    # v1.290.0 L1-R0 (on dev v1.288.0): 530_216, +363 B: the open place's count and its rules (master-list.src.js); 19_784 B remain.
    # v1.290.0 L1-R1 (the reader's findings on PR #434): 531_246, +1_030 B: what a place owes, read for every row, and "Keep practising" when the plan runs out (master-list.src.js); 18_754 B remain.
    # v1.290.0 L1-R2 (the second reader's findings on PR #434): 531_733, +487 B: a row for every place that owes, and the open place's own figure (master-list.src.js); 18_267 B remain.
    # v1.292.0 L2 (the cloze, master-cloze.src.js in gameplan.js: the builder, the rows, where a move leads, the foot, the steps, Undo, its style sheet): 549_777, +18_044 B; 223 B remain of the owner's 550,000.
    # v1.295.0 L2b S1 (the light, map-light.src.js in gameplan.js: the plan, the two fills, the holes, the marks): 550_073, +296 B over
    # L2's 549_777 (the light's +1,763 less L3's -987, dev's -141 and dev v1.294.0's -339 in reader.js since); measured on the tree with
    # dev v1.294.0 in (S1-R1, 23 Nov 2026: S1's 550_412 of 19 Nov was measured before that merge, so it let 339 B through unasked).
    # The owner's limit is 600,000 now (U207 a, 19 Nov 2026).
    # v1.296.0 L2b S2 (a cloze's place on the map: the glide, ngLightFrame, master-cloze.src.js's two calls, and S2-R1's
    # ngClozeFrame): 555_963, +842 B on dev v1.295.3's 555,121 (Settings' SET1, which moved the ceiling in budget_site.json).
    # v1.297.0 L2b S3 (a phone's look from the cloze: the Map press, the look, the pill, master-cloze.src.js; the pale marks, the
    # look's calm area and the glide's no-room floor, map-light.src.js): 557_990, +2_027 B on S2's 555_963 (dev v1.295.3 in);
    # S3-R1: 558_018, +28 B (reader.js records the size it laid out for, `nodeBandAt`).
    # v1.298.0 L2b S4 (a row lights its way: ngClozeWay and the tablet's tap, master-cloze.src.js; the line, map-light.src.js):
    # 560_127, +2_109 B on S3's 558_018 (dev 2a340a5ce); S4-R0: 560_344, +217 B (a place opened under the pointer waits for
    # its first move, master-cloze.src.js); S4-R1: 560_379, +35 B (a mouse move gives the hover back after a touch).
    # v1.298.1 LEAK1 (every page-wide listener of an app or a reader goes with it): 560_576, +197 B (reader.js +219: its own
    # AbortController, `on` and the cleared `downOn`; gameplan.js -22: the cloze's two adds through `_on`).
    # v1.298.2 SETH1-SETH4 (Settings: the group headings, one row for what a place shows, Recall, the choice cards; the owner, 23-24
    # Nov 2026): 564_386, +3_810 B, all settings-ui.js (25_034 -> 28_844: SETH4's cards and their radio-group helper, SETH1's
    # heading rule, the row of three and the kept caveats' lines; the orchestrator's SETH-GO, under the owner's 600_000, U207 a).
    # v1.301.0 MODS1 slice 3 (a saved modifier's row gets touch targets of 40 px, 44 on a phone; the owner's U212 a): 564_712,
    # +326 B, all settings-ui.js (28_859 -> 29_185, dev v1.300.1 merged; the orchestrator's go on this figure).
    "deferred_raw_bytes": 564_712,
}

# Metric names under budget["neural"] that MOVED to the policy file. A ceiling left behind for one
# of these is not harmless leftover state: it re-imposes the hard rule the owner replaced.
POLICY_OWNED = ("eager_gzip_bytes",)

# Shared bundles fetched by every page. postscript.js is the one that carried the whole
# legacy client stack (pixi.js + d3 + tween via the two graph scripts).
BUNDLES = [
    "postscript.js",
    "prescript.js",
    "index.css",
]

# One route per page archetype — the same sample shape check_seo_parity.py uses, so a
# byte regression and an SEO regression are reported against comparable surfaces.
PAGES = [
    "index.html",
    "Positions/Mount.html",
    "Positions/Mount/Top.html",
    "Positions.html",
    "Transitions/Armbar-from-Back-Transition.html",
    "Transitions/Armbar-from-Back-Transition/Attacker.html",
    "Submissions/Rear-Naked-Choke.html",
    "Systems.html",
    "game-over.html",
]

# Headroom applied when seeding, so day-to-day content edits (the bot rewrites pages
# daily and legitimately adds prose) do not trip the gate. The ceiling is about
# structural weight, not about a paragraph.
SEED_HEADROOM = 1.10
FORMAT = 2


def measure_neural() -> dict:
    """Split static/neural into its EAGER set (boot) and its on-demand CHUNKS."""
    root = PUBLIC / NEURAL_DIR
    out = {
        "eager_raw_bytes": 0,
        "eager_gzip_bytes": 0,
        "kept_raw_bytes": 0,
        "eager_files": [],
        "deferred_raw_bytes": 0,
        "deferred_files": [],
        "chunk_count": 0,
        "chunk_raw_bytes": 0,
        "chunk_max_bytes": 0,
        "chunk_max_file": None,
    }
    if not root.exists():
        return out
    for f in sorted(root.rglob("*")):
        if not f.is_file():
            continue
        rel = f.relative_to(root)
        if rel.as_posix() in RETIRED:
            raise ValueError("retired neural file is served again: " + rel.as_posix()
                             + " (build-internal since v1.207.0; see RETIRED in " + GATE + ")")
        size = f.stat().st_size
        if rel.as_posix() in KEPT:
            if not (root / KEPT[rel.as_posix()]).is_file():
                raise ValueError(f"{KEPT[rel.as_posix()]} is missing: the app asks for it first, and would download "
                                 f"{rel.as_posix()} in its place; see KEPT in " + GATE)
            out["kept_raw_bytes"] += size
            continue
        if rel.parts and rel.parts[0] in CHUNK_DIRS and not rel.name.startswith("_"):
            # an on-demand chunk. `_index.json` (the manifest) is EAGER even though it lives
            # in the chunk dir — the app cannot boot without it.
            out["chunk_count"] += 1
            out["chunk_raw_bytes"] += size
            if size > out["chunk_max_bytes"]:
                out["chunk_max_bytes"] = size
                out["chunk_max_file"] = str(rel)
            continue
        if is_deferred_neural_asset(rel.as_posix()):
            core = DEFERRED_WORKER_CORE.fullmatch(rel.as_posix())
            if core and hashlib.sha256(f.read_bytes()).hexdigest() != core.group(1):
                raise ValueError("worker core filename/content hash mismatch: " + rel.as_posix())
            out["deferred_raw_bytes"] += size
            out["deferred_files"].append({"path": str(rel), "raw": size})
            continue
        out["eager_raw_bytes"] += size
        # gzip each file separately: that is how a CDN ships them (one response each), and
        # concatenating first would overstate the compression a real visitor gets.
        out["eager_gzip_bytes"] += len(gzip.compress(f.read_bytes(), 9))
        out["eager_files"].append({"path": str(rel), "raw": size})
    out["eager_files"].sort(key=lambda e: -e["raw"])
    return out


def measure(jobs: int = min(6, (os.cpu_count() or 4))) -> dict:
    out: dict = {"bundles": {}, "pages": {}}
    missing: list[str] = []

    for name in BUNDLES:
        f = PUBLIC / name
        if f.exists():
            out["bundles"][name] = f.stat().st_size
        else:
            missing.append(name)

    for route in PAGES:
        f = PUBLIC / route
        if f.exists():
            out["pages"][route] = f.stat().st_size
        else:
            missing.append(route)

    total = 0
    count = 0
    for f in html_pages(PUBLIC):
        total += f.stat().st_size
        count += 1
    out["html_total_bytes"] = total
    out["html_file_count"] = count

    files, out["hub_left_out"] = exclude_hub(_emit_scan(PUBLIC, jobs=jobs))
    cov = _emit_coverage(files)
    out["census"] = {
        "html_file_count": cov["html_pages"],
        "jsonld_blocks": cov["jsonld_blocks"],
        "article_links": cov["article_links"],
        "static_files": cov["static_files"],
        # Count routes from the SAME emitted-file walk as the existing floors. A tag
        # index alone survives complete loss of authored tags, so it cannot count.
        "tag_routes": sum(1 for rel, rec in files.items()
                          if rec.get("cls") == "html" and rel.startswith("tags/")
                          and rel != "tags/index.html"),
        "pages_with_canonical": cov["pages_with_canonical"],
        "html_parse_errors": cov["html_parse_errors"],
    }
    # Cross-check the two independent page counts. This gate's rglob and the shared
    # parser's walk must agree; if they ever do not, one of them is wrong and no floor
    # derived from either is trustworthy.
    if cov["html_pages"] != count:
        print(f"ERROR: page count disagreement — rglob says {count:,}, the shared walk "
              f"says {cov['html_pages']:,}. One of the two is wrong; refusing to gate.",
              file=sys.stderr)
        sys.exit(1)
    out["neural"] = measure_neural()

    if missing:
        print(f"WARNING: {len(missing)} sample path(s) not built: {missing}", file=sys.stderr)
    return out


def html_pages(public: Path) -> list[Path]:
    """Every emitted page this budget counts: every *.html under `public` except the dev hub's (scripts/_dev_hub.py)."""
    pages, _ = exclude_hub({f.relative_to(public).as_posix(): f for f in public.rglob("*.html") if f.is_file()})
    return [pages[rel] for rel in sorted(pages)]


def fmt(n: int) -> str:
    return f"{n:,} B"


def _neural_ceilings() -> dict:
    """The neural ceilings to write on --update: whatever is already committed (so a
    hand-tightened ceiling is never loosened by a re-seed), else the hand-set target.

    min(committed, target) is why --update can only ever TIGHTEN these three, and why the brief
    for v1.189.0 could truthfully say "--update cannot raise a neural ceiling". That is correct
    for a ratchet and was wrong for eager_gzip_bytes, whose only escape was a hand edit of the
    committed JSON: the three-band policy is where that number lives now, and this function does
    not emit it (POLICY_OWNED). Raising one of the three that remain is still a hand edit of
    NEURAL_TARGET, deliberately."""
    prev = {}
    if BUDGET.exists():
        try:
            prev = (json.loads(BUDGET.read_text()) or {}).get("neural") or {}
        except json.JSONDecodeError:
            prev = {}
    return {k: min(int(prev.get(k, v)), v) for k, v in NEURAL_TARGET.items()}


def _measured(metric: str, cur: dict):
    """The live (value, delta_value) for a policy metric THIS gate measures.

    Returns (None, None) for a name it does not know, and the caller turns that into a hard
    failure rather than a skip: a metric the policy assigns to this gate that this gate cannot
    measure is a rule nothing enforces, which is the failure class this repo keeps re-finding
    (CLAUDE.md §6.6 — absence produces a plausible answer)."""
    if metric == "neural.eager_gzip_bytes":
        v = cur["neural"]["eager_gzip_bytes"]
        return v, v
    return None, None


def _tree_ref() -> str:
    """A human-readable stamp for a baseline: the version in package.json plus the short sha, so
    the growth log in the policy file says WHICH tree each accepted figure was measured on."""
    ver = "?"
    try:
        ver = json.loads((ROOT / "package.json").read_text()).get("version", "?")
    except (OSError, json.JSONDecodeError):
        pass
    sha = ""
    try:
        sha = subprocess.run(
            ["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"],
            capture_output=True, text=True, timeout=10,
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        pass
    return f"v{ver}" + (f" ({sha})" if sha else "")


def _accept_baseline(metric: str, reason: str, cur: dict) -> None:
    """Advance one metric's delta baseline, deliberately and on the record.

    This is the ONLY way a baseline moves. It is not run by the gate, by a build or by CI — see
    scripts/_payload_policy.py for why a self-advancing baseline is a delta check that never runs.
    It refuses a figure that is itself over the action threshold: that band is a hard stop, and
    accepting a baseline must never be a way round it."""
    doc = policy.load()
    spec = doc["metrics"].get(metric)
    if spec is None:
        raise SystemExit(
            f"ERROR: {metric!r} is not in {policy.POLICY_PATH.relative_to(ROOT)} — "
            f"known metrics: {', '.join(sorted(doc['metrics']))}"
        )
    if not reason:
        raise SystemExit("ERROR: --accept-baseline requires --reason; an unexplained baseline move is the thing this file exists to prevent")

    src_note = ""
    if spec.get("gate") == GATE:
        value, delta_value = _measured(metric, cur)
        if value is None:
            raise SystemExit(f"ERROR: {metric!r} is assigned to {GATE} but this gate cannot measure it")
        src_note = "measured from the built tree by this script"
    else:
        # a metric another gate measures (today: the browser gate). Its observed figures are
        # written to a committed report on every run; we read that, and record WHEN it was
        # measured so a stale accept is visible in the diff rather than invisible in the number.
        src = ROOT / spec.get("accept_from", "")
        if not spec.get("accept_from") or not src.exists():
            raise SystemExit(
                f"ERROR: {metric!r} is measured by {spec.get('gate')} and its `accept_from` report "
                f"({spec.get('accept_from') or 'unset'}) is not on disk — run that gate first"
            )
        rep = json.loads(src.read_text())
        field = spec.get("delta_measured_on")
        band_field = spec.get("value_field", metric)
        if field not in rep or band_field not in rep:
            raise SystemExit(
                f"ERROR: {src.relative_to(ROOT)} carries no {field!r}/{band_field!r} — it predates "
                f"the policy; re-run {spec.get('gate')} to refresh it"
            )
        value, delta_value = rep[band_field], rep[field]
        src_note = f"read from {spec['accept_from']} measured at {rep.get('_meta', {}).get('measured_at', 'unknown')}"

    if value > spec["action"]:
        raise SystemExit(
            f"ERROR: refusing to accept {policy.fmt(value)} for {metric} — it is over the "
            f"{policy.fmt(spec['action'])} action threshold, which is a hard stop. Shed bytes, or "
            f"change the threshold by hand in {policy.POLICY_PATH.relative_to(ROOT)} with a reason."
        )

    prev = spec.get("baseline")
    spec["previous_baseline"] = prev
    spec["baseline"] = int(delta_value)
    spec["baseline_ref"] = _tree_ref()
    spec["baseline_at"] = date.today().isoformat()
    spec["baseline_reason"] = reason
    spec["baseline_source"] = src_note
    policy.POLICY_PATH.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    moved = "seeded" if not isinstance(prev, int) else f"{prev:,} -> {int(delta_value):,} ({int(delta_value) - prev:+,})"
    print(f"baseline accepted: {metric} {moved}")
    print(f"  band figure {policy.fmt(value)} · delta figure {policy.fmt(delta_value)} · {src_note}")
    print(f"  ref {spec['baseline_ref']} · reason: {reason}")


def _floors() -> dict:
    """Read each committed floor independently; missing tag calibration is a failure.

    The four historical defaults remain available for old baselines. Adding a new key
    must not discard their committed values, nor fabricate a tag floor from prose.
    """
    committed = {}
    if BUDGET.exists():
        try:
            raw = (json.loads(BUDGET.read_text()) or {}).get("floors")
            if isinstance(raw, dict):
                committed = raw
        except json.JSONDecodeError:
            pass
    floors = {}
    for key, default in DEFAULT_FLOORS.items():
        if key not in committed:
            print(f"  · no committed {key} floor — using historical default {default}; "
                  "seed with --set-floors --reason \"...\"", file=sys.stderr)
        floors[key] = int(committed.get(key, default))
    tag_floor = committed.get("tag_routes")
    floors["tag_routes"] = tag_floor if type(tag_floor) is int and tag_floor > 0 else None
    return floors


def check_floors(cur: dict) -> int:
    """Tier 0. Runs BEFORE the ceilings and hard-fails. Returns the number of breaches."""
    floors = _floors()
    census = cur.get("census") or {}
    breaches, rotted = [], []
    for k in FLOOR_KEYS:
        got, floor = census.get(k, 0), floors[k]
        if floor is None:
            breaches.append(f"{k}: UNSET — measure a current emit with "
                            "--set-floors --floor tag_routes --reason \"...\"")
        elif got < floor:
            breaches.append(f"{k}: {got:,} is BELOW the floor {floor:,} ({got - floor:+,})")
        elif floor and got > floor * ROT_FACTOR:
            rotted.append(f"{k}: {got:,} is more than {ROT_FACTOR:g}x the floor {floor:,}")

    if census.get("html_parse_errors"):
        breaches.append(f"html_parse_errors: {census['html_parse_errors']:,} page(s) did "
                        f"not parse; their contents were not counted, so every count "
                        f"above is an undercount of unknown size")
    breaches += hub_problems(cur.get("hub_left_out", 0))
    print(f"  · left out of the budget: {cur.get('hub_left_out', 0):,} files under {HUB_DIR} (the owner-only hub; "
          f"validate:dev-hub gates it; 0 fails while forward/ exists)")

    print(f"  · tier-0 coverage: {len(FLOOR_KEYS)} floor checks over "
          f"{census.get('html_file_count', 0)} HTML files; "
          f"named tag routes={census.get('tag_routes', 0)}")
    print("  · tier-0 floors (counts, not ceilings — smaller FAILS):")
    for k in FLOOR_KEYS:
        got, floor = census.get(k, 0), floors[k]
        if floor is None:
            print(f"      {k:22s} {got:>10,}  floor {'UNSET':>10s}  FAIL")
        else:
            mark = "FAIL" if got < floor else "ok"
            print(f"      {k:22s} {got:>10,}  floor {floor:>10,}  {mark}")

    for r in rotted:
        print(f"    ⚠ floor has rotted — {r}. It no longer represents this site; "
              f"re-set it with --set-floors --reason \"...\".", file=sys.stderr)

    if breaches:
        print("\n✗ TIER-0 FLOOR BREACH — this build did not emit a whole site:",
              file=sys.stderr)
        for b in breaches:
            print(f"    - {b}", file=sys.stderr)
        print("\n  Every other number in this gate is a MAX, so a shrinking site passes "
              "all of them.\n  A sampled SEO route check cannot measure an archetype count. "
              "These floors\n  detect a whole-site or named-tag shortfall.",
              file=sys.stderr)
    return len(breaches)


def _set_floors(cur: dict, reason: str, selected: list[str] | None = None) -> None:
    if not reason:
        print("ERROR: --set-floors requires --reason; a floor is a judgement and the "
              "judgement has to be recorded next to the number.", file=sys.stderr)
        sys.exit(1)
    budget = json.loads(BUDGET.read_text()) if BUDGET.exists() else {}
    census = cur["census"]
    keys = list(dict.fromkeys(selected or FLOOR_KEYS))
    if "tag_routes" in keys and census.get("tag_routes", 0) <= 0:
        print("ERROR: refusing to seed tag_routes from 0 named tag routes; "
              "tags/index.html does not establish tag emission.", file=sys.stderr)
        sys.exit(1)
    # Deliberately below the observation, with a positive minimum for named tags:
    # int(1 * .92) == 0 would otherwise let complete extinction pass.
    prev = budget.get("floors")
    new = dict(prev) if isinstance(prev, dict) else {}
    for key in keys:
        new[key] = int(census[key] * 0.92)
        if key == "tag_routes":
            new[key] = max(1, new[key])
    budget["floors"] = new
    meta = budget.setdefault("_meta", {})
    if any(key != "tag_routes" for key in keys) or "floors_note" not in meta:
        meta["floors_note"] = (
            "TIER-0 non-triviality floors. Counts, not ceilings: a build BELOW one of these "
            "fails. Seeded ~8% under the observed figures so ordinary content churn does not "
            "trip them; they exist to catch a build that emitted a fraction of the site, "
            "which every ceiling in this file passes by definition. `--update` must never "
            "touch them. Last set: " + reason)
    if "tag_routes" in keys:
        meta["tag_routes_floor_note"] = (
            "X-09 omitted tags: frontmatter and named tag pages disappeared; the SEO sample "
            "reported one missing route without measuring that archetype's extinction. "
            "This COUNT FLOOR counts emitted HTML under tags/, excluding the always-emitted "
            "tags/index.html. Observed " + str(census["tag_routes"]) + " named tag routes "
            "in " + str(PUBLIC) + "; floor max(1, int(observed * 0.92)). "
            "--update preserves it. Last set: " + reason)
    BUDGET.write_text(json.dumps(budget, indent=1, sort_keys=True) + "\n")
    print(f"floors set in {BUDGET.relative_to(ROOT)}  (reason: {reason})")
    for key in keys:
        was = f"{prev[key]:,}" if isinstance(prev, dict) and type(prev.get(key)) is int else "unset"
        print(f"  {key:22s} observed {census[key]:>10,}  floor {was} -> {new[key]:,}")


def _positive_jobs(value: str) -> int:
    try:
        jobs = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("--jobs must be a positive integer") from exc
    if jobs < 1:
        raise argparse.ArgumentTypeError("--jobs must be a positive integer")
    return jobs


def main() -> None:
    global PUBLIC
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--update", action="store_true", help="(re)seed the RATCHET ceilings from this build (never the policy)")
    ap.add_argument("--accept-baseline", metavar="METRIC", help="advance one policy metric's delta baseline to the current figure")
    ap.add_argument("--reason", default="", help="why the baseline moved; required with --accept-baseline or --set-floors, recorded next to the number")
    ap.add_argument("--set-floors", action="store_true", help="(re)set the TIER-0 non-triviality floors; requires --reason")
    ap.add_argument("--floor", choices=FLOOR_KEYS, action="append", help="with --set-floors, change only this named floor (repeatable)")
    ap.add_argument("--public", type=Path, default=PUBLIC, help="emitted tree to measure (may be a safe copy)")
    ap.add_argument("--jobs", type=_positive_jobs, default=min(6, (os.cpu_count() or 4)), help="positive number of census workers")
    args = ap.parse_args()
    if args.floor and not args.set_floors:
        ap.error("--floor requires --set-floors")
    PUBLIC = args.public.resolve()

    if not PUBLIC.is_dir():
        print(f"ERROR: {PUBLIC} not found — run `npm run build` first", file=sys.stderr)
        sys.exit(1)

    cur = measure(args.jobs)

    if args.set_floors:
        _set_floors(cur, args.reason, args.floor)
        return

    # TIER 0 FIRST. A gate whose non-triviality check runs after its ceilings can report
    # "budget OK" on a build with no pages in it before it ever gets to the floor.
    if check_floors(cur) and not args.update:
        sys.exit(1)

    if args.accept_baseline:
        _accept_baseline(args.accept_baseline, args.reason, cur)
        return

    if args.update:
        # SAY WHAT THIS FLAG DOES NOT DO. The old one-line rule ("raising a ceiling needs --update
        # in its own justified commit") was already false for the neural ceilings — _neural_ceilings()
        # takes min(committed, target) so --update can only tighten them — and is now false for the
        # policy metrics in a second way. A flag that silently declines to do the thing its name
        # implies is how a number ends up hand-edited without a record.
        try:
            skipped = sorted(policy.load()["metrics"])
            print(
                "  · --update does NOT touch the three-band policy "
                f"({policy.POLICY_PATH.relative_to(ROOT)}): {', '.join(skipped)}. "
                "target/action/delta_cap are hand-set; move a baseline with "
                "`--accept-baseline <metric> --reason \"...\"`.",
                file=sys.stderr,
            )
        except policy.PolicyError as e:
            print(f"ERROR: {e}", file=sys.stderr)
            sys.exit(1)
        # PRESERVE the _meta keys this seeder does not own. It used to rebuild _meta from
        # scratch, which silently deleted `neural_note` — the paragraph explaining WHY
        # eager_gzip_bytes is absent from this file. The POLICY_OWNED guard would still have
        # fired, but the reader would have met a bare failure with no explanation anywhere,
        # which is how a correct gate gets "fixed" by putting the ceiling back.
        previous = {}
        if BUDGET.exists():
            try:
                previous = json.loads(BUDGET.read_text()) or {}
            except json.JSONDecodeError:
                previous = {}
        prev_meta = dict(previous.get("_meta") or {})
        prev_meta.update(
            {
                "format": FORMAT,
                "seed_headroom": SEED_HEADROOM,
            }
        )
        prev_meta.setdefault("note",
                             "Ceilings are MAX emitted bytes. Shrinking passes. Raising a ceiling "
                             "means the payload grew — justify it in the commit body.")
        budget = {
            "_meta": prev_meta,
            "bundles": {k: int(v * SEED_HEADROOM) for k, v in cur["bundles"].items()},
            "pages": {k: int(v * SEED_HEADROOM) for k, v in cur["pages"].items()},
            "html_total_bytes": int(cur["html_total_bytes"] * SEED_HEADROOM),
            # neural ceilings are TARGETS, never observations: --update must not be able to
            # legitimise a 39MB boot by re-seeding from a build that still ships one. An
            # existing (possibly hand-lowered) ceiling is preserved; otherwise the target.
            "neural": _neural_ceilings(),
            "observed": cur,
        }
        # A ceiling refresh must not erase or reseed a deliberate count floor. Preserve
        # the whole block verbatim, including keys this version does not interpret.
        if "floors" in previous:
            budget["floors"] = previous["floors"]
        BUDGET.parent.mkdir(parents=True, exist_ok=True)
        BUDGET.write_text(json.dumps(budget, indent=1, sort_keys=True) + "\n")
        print(f"budget seeded -> {BUDGET}")
        for k, v in cur["bundles"].items():
            print(f"  {k}: observed {fmt(v)} -> ceiling {fmt(int(v * SEED_HEADROOM))}")
        print(
            f"  html total: observed {fmt(cur['html_total_bytes'])} across "
            f"{cur['html_file_count']} files -> ceiling "
            f"{fmt(int(cur['html_total_bytes'] * SEED_HEADROOM))}"
        )
        return

    if not BUDGET.exists():
        print(f"ERROR: no budget at {BUDGET}; run with --update first", file=sys.stderr)
        sys.exit(1)
    budget = json.loads(BUDGET.read_text())
    if budget.get("_meta", {}).get("format") != FORMAT:
        print(
            f"ERROR: budget is format {budget.get('_meta', {}).get('format')}, this gate "
            f"needs {FORMAT}",
            file=sys.stderr,
        )
        sys.exit(1)

    failures: list[str] = []
    notes: list[str] = []

    for name, ceiling in budget.get("bundles", {}).items():
        got = cur["bundles"].get(name)
        if got is None:
            notes.append(f"{name}: not emitted (was budgeted at {fmt(ceiling)})")
            continue
        if got > ceiling:
            failures.append(f"{name}: {fmt(got)} exceeds ceiling {fmt(ceiling)}")
        else:
            notes.append(f"{name}: {fmt(got)} / {fmt(ceiling)}")

    for route, ceiling in budget.get("pages", {}).items():
        got = cur["pages"].get(route)
        if got is None:
            failures.append(f"{route}: MISSING from build (was budgeted at {fmt(ceiling)})")
            continue
        if got > ceiling:
            failures.append(f"{route}: {fmt(got)} exceeds ceiling {fmt(ceiling)}")

    # ── the neural eager set: the bytes-to-first-move payload ──
    nb = budget.get("neural") or NEURAL_TARGET
    nc = cur["neural"]
    for field, label in (
        ("eager_raw_bytes", "neural eager (raw)"),
        ("eager_gzip_bytes", "neural eager (gzip)"),
        ("chunk_max_bytes", "largest on-demand chunk"),
        ("deferred_raw_bytes", "deferred payloads (raw)"),
        ("kept_raw_bytes", "kept for others (raw)"),
    ):
        ceiling, got = nb.get(field), nc.get(field, 0)
        if ceiling is None:
            if field == "kept_raw_bytes" and got:
                failures.append(f"neural.{field} has no ceiling in {BUDGET.relative_to(ROOT)}: {fmt(got)} weighed apart by no line")
            continue
        if got > ceiling:
            extra = ""
            if field == "eager_raw_bytes":
                extra = " · heaviest: " + ", ".join(
                    f"{e['path']} {fmt(e['raw'])}" for e in nc["eager_files"][:4]
                )
            elif field == "chunk_max_bytes":
                extra = f" · {nc.get('chunk_max_file')}"
            failures.append(f"{label}: {fmt(got)} exceeds ceiling {fmt(ceiling)}{extra}")
        else:
            notes.append(f"{label}: {fmt(got)} / {fmt(ceiling)}")
    notes.append(
        f"on-demand chunks: {nc.get('chunk_count', 0):,} files, "
        f"{fmt(nc.get('chunk_raw_bytes', 0))} (not fetched at boot)"
    )
    for field in POLICY_OWNED:
        if field in nb:
            failures.append(
                f"neural.{field} still carries a hard ceiling in {BUDGET.relative_to(ROOT)} "
                f"({fmt(nb[field])}). It moved to the three-band policy in "
                f"{policy.POLICY_PATH.relative_to(ROOT)}; a ceiling left here shadows the policy "
                f"silently, because only the stricter of the two is ever seen. Delete the key."
            )

    # ── THE THREE-BAND POLICY: target · action · delta cap ──────────────────────────────────
    # Everything above this line is a ratchet — a MAX, red the moment it is crossed. This block
    # is the soft ceiling the owner asked for: growth is allowed, a cliff is not. The bands print
    # a warning and pass; the action threshold and the delta cap are hard.
    #
    # COVERAGE, not silence: `checked` counts the metrics that actually reached a verdict against
    # a committed baseline, and a shortfall is a FAILURE. This gate must never be able to report
    # "payload budget OK" because it found nothing to look at.
    warnings: list[str] = []
    checked = 0
    try:
        pol = policy.load()
        mine = policy.metrics_for(pol, GATE)
        if not mine:
            failures.append(
                f"{policy.POLICY_PATH.relative_to(ROOT)} assigns NO metric to {GATE} — this gate "
                f"would enforce the policy over nothing and still exit 0"
            )
        for name, spec in mine.items():
            value, delta_value = _measured(name, cur)
            if value is None:
                failures.append(
                    f"{name}: the policy assigns it to {GATE}, but this gate has no measurement "
                    f"for that name (see _measured) — the rule is unenforced, not satisfied"
                )
                continue
            r = policy.evaluate(name, spec, value, delta_value)
            checked += 1
            (notes if r["verdict"] == policy.PASS else warnings).extend(r["lines"])
            failures.extend(r["failures"])
        if checked < len(mine):
            failures.append(
                f"policy coverage: {checked} of {len(mine)} metric(s) owned by this gate reached "
                f"a verdict — the rest were not checked at all"
            )
    except policy.PolicyError as e:
        failures.append(f"payload policy unreadable: {e}")

    total_ceiling = budget.get("html_total_bytes")
    if total_ceiling is not None and cur["html_total_bytes"] > total_ceiling:
        failures.append(
            f"total emitted HTML: {fmt(cur['html_total_bytes'])} exceeds ceiling "
            f"{fmt(total_ceiling)}"
        )

    for n in notes:
        print("  ·", n)
    for w in warnings:
        print("  ", w)
    if failures:
        print(f"✗ PAYLOAD BUDGET EXCEEDED — {len(failures)} over budget:")
        for f in failures:
            print("  -", f)
        sys.exit(1)
    # The policy count is printed on the GREEN path too, and deliberately: a reader must be able
    # to tell "the delta cap ran and passed" from "the delta cap did not run", which is the one
    # distinction this repo has lost seventeen recorded times (CLAUDE.md §6.6).
    print(
        f"✓ payload budget OK — {len(budget.get('bundles', {}))} bundles, "
        f"{len(budget.get('pages', {}))} sampled pages, "
        f"{fmt(cur['html_total_bytes'])} total HTML across {cur['html_file_count']} files · "
        f"policy: {checked} metric(s) checked against a committed baseline, "
        f"{len(warnings)} over target"
    )


if __name__ == "__main__":
    main()
