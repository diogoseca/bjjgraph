# BJJGraph Content Standards

These standards cover authored content, its generated pages, and the estimates used by the graph.
Schema requirements and automated checks are identified separately from editorial guidance.
A valid file is not necessarily an accurate account of Brazilian Jiu-Jitsu.

## States, Roles, and Review

**State** is the umbrella term:

- **Position:** a relatively stable configuration of the players. Stable does not mean motionless,
  effortless, or free of opposing forces. Maintaining a position requires active adjustments.
- **Transition:** a transient state involving motion, forces, and players actively attempting to
  change the state. It is not merely an edge between two positions.
- **Submission:** a transient attacking state with a possible terminal finish. A defended or failed
  attempt can continue into another state; entering a submission does not guarantee `game-over`.

Author the configuration, actions, roles, and possible outcomes explicitly. The conceptual model
is not a promise that the UI pauses at every transient state.

The graph's navigable role nodes are distinct from its edgeless reference hubs and from the visual
projection used by the app. Top/Bottom describe position roles; Attacker/Defender describe roles in
an attempted technique. A position family can have its own role states as well as a reference hub.
A submission family hub summarizes variants rather than representing an attempt from one origin.
Systems, Principles, and Learning entries are reference material, not additional places in a roll.
See [Architecture](Architecture.md) for the data representations and [Neural](Neural.md) for UI behavior.

### Practitioner Review

Probabilities are authored and calibrated **modeled estimates**, checked for specific structural
and arithmetic properties by validators. They are not match statistics or expert-validated truth,
and remain open to correction.

A panel of black-belt BJJ practitioners should review:

- State boundaries, including whether an entry describes a position, transition, or submission.
- Which player can perform an action, its canonical origin, and the roles at each outcome target.
- Gi/no-gi equipment requirements and competition-rule, age, and skill restrictions.
- Attempt and outcome estimates, their assumptions, and plausible failures and counters.
- Body mechanics, instructional clarity, training progressions, and safety guidance.

This is needed review, not a claim that such a panel has validated the corpus. Schema gates,
graph checks, community votes, and AI-assisted enrichment or calibration cannot substitute for it.
Record the evidence and scope of any actual review rather than inferring approval from a passing gate.

## Content Workflow

### Edit JSON First

1. Edit the source JSON under `content/`, including nested variants, using the applicable schema.
2. Run the focused checks below and read their warnings as well as their exit status.
3. Regenerate the affected outputs, inspect the resulting pages, and build before shipping content.

Do not edit a generated `.md` that has a JSON source. Edit its JSON for data or its Jinja template
for layout. Some standalone Markdown pages, such as `content/Game Over.md`, are not JSON-generated.

### Browse in Obsidian

Open `content/` as an existing vault to browse the generated pages. Its shared settings open new
tabs in Reading view, use vault-root Wikilinks such as `[[Positions/Mount]]`, and disable automatic
link rewrites. The Git plugin is removed; Canvas, daily notes, templates, note composition, file
recovery and other authoring plugins are off. Desktop and mobile workspace files stay local and
ignored; an existing workspace can retain its previous tab modes. Reading view is a default,
not filesystem write protection: make content changes through the JSON workflow above.

### Checks and Generation Are Different

```bash
# Local checks; these do not invoke the AI content rewrite.
npm run validate:json
python3 scripts/validate_json.py --all --strict --strict-ruleset
npm run validate:graph

# Render authored JSON into Markdown without AI enrichment.
npm run regenerate:md

# Full content pipeline and site build; may invoke paid AI and change source JSON.
npm run regenerate:build

# Build and serve, or serve an existing build.
npm run dev
npm run serve
```

`validate:graph` reads authored content **and the existing generated `graph.json` and vote store**.
It does not regenerate a stale graph. `regenerate:md` only updates Markdown, not graph or app data.
Use `npm run regenerate:graph` for the graph pipeline, including layout, ordinals, and strength;
`npm run regenerate:neural` rebuilds the app bundle and its payload. These are generation commands,
not read-only checks. The broader dependency order is documented in [Architecture](Architecture.md).

`npm run regenerate` includes issue discovery, `regenerate:json`, connection expansion, ruleset
migration, graph validation, Markdown and category hubs, votes, graph generation, explorer, and
Neural output. `regenerate:json` can call Claude; `npm run regenerate:json -- --interval 0` removes its inter-file
wait and is **not** an AI-free validation shortcut. `regenerate:build` runs that chain and then
builds the site. `npm run dev` builds and serves but does not run the content regeneration chain.

### Retired Identities

`calibration/node_identity_retirements.json` preserves each retired source record and its
replacement path. The originals leave the active content tree; their ordinal assignments remain
in `node_ordinals.json` and are marked retired by the normal graph pipeline. Never reuse them.
After changing the archive mappings, run `python3 scripts/regenerate_identity_redirects.py`.

**A page you rename, merge or remove leaves its address behind.** `page_addresses.json` holds every address a page
was published at. Take the old one, and those of its two sides, out of `published` and either name the page that
teaches the same thing in `moved` (the build writes one exact 301 per row), or, if no page does, put it in `gone`
under a reason. `npm run validate:page-sources` fails until it is in one of them. For new pages run
`python3 scripts/check_page_sources.py --update`.

`regenerate_identity_redirects.py` regenerates the marked section of `source/quartz/static/_redirects`, with entry-specific
rules before family wildcards: the Title-Case hub and its wildcard, and the lowercase hub as an
exact rule only (nothing was ever published under a lowercase hub). The normal build then emits
two files from it: `_redirects`, every exact rule first, and `static/redirect-fallback.json`, every
rule under the three categories, which the Pages middleware bundles and answers before any page
lookup, because Cloudflare loads at most 100 wildcard rules. `npm run validate:redirect-limits`
checks both against Cloudflare's own parser, and that no rule hides a live page.

A page has one address, without a slash at its end. A page with sub-pages is also built as
`X/index.html`, which the host serves at `/X/`; the middleware (`site/agent-response.mjs`) answers
that form with a 301 to `/X`, the query kept, when `/X` itself is a page. A folder with no page of
its own keeps its `/X/`. The local servers run no Function, so `/X/` still answers 200 there.

## Probabilities and Published Rates

### Source Contract

Author technique `success_rate`, outcome `probability`, and position-choice `attempt_probability`
as two-key `{gi, nogi}` maps. Each non-null cell is an integer from 0 to 100.
The schemas retain legacy scalar alternatives; `--strict-ruleset` adds stricter migration checks.
Do not use the obsolete Beginner/Intermediate/Advanced success-rate format.

- `null` means the edge or rate does not exist in that ruleset.
- `0` means it exists but has zero modeled probability. It is not an equipment-exclusion marker.
- For each position role, non-null attempt cells sum to 100 in each present ruleset frame.
- For each transition or submission attempt, non-null outcome cells sum to 100 in each present frame.
- If every cell of a frame is null, that frame is absent and its sum check is explicitly skipped.
  An entire nonempty distribution absent in both frames is an error, as is a success rate absent
  in both frames. A bare `null` is not a replacement for a map.
- Keep an authored success rate coherent with the total of its `success` outcomes. Do not describe
  this editorial requirement as a source-level equality gate: the graph coherence check compares
  the **emitted scalar** headline with emitted success outcomes, with a tolerance of one point.

Position metrics have their own schema, often `{value, description}` objects. Do not convert every
numeric field to a ruleset map indiscriminately. Point values, duration, and vote counts are not odds.

This is a **partial excerpt**, not a complete schema-valid document, from
`content/Transitions/100% Sweep.json`. The name is not a claim of guaranteed success:

```json
{
  "from_position": "Closed Guard/Bottom",
  "success_rate": { "gi": 50, "nogi": 50 },
  "outcomes": [
    { "to": "Mount/Top", "probability": { "gi": 50, "nogi": 50 }, "result": "success" },
    { "to": "Closed Guard/Bottom", "probability": { "gi": 35, "nogi": 35 }, "result": "failure" },
    { "to": "Side Control/Bottom", "probability": { "gi": 15, "nogi": 15 }, "result": "counter" }
  ]
}
```

### Authored Values Are Not Always Published Values

`scripts/apply_calibration.py` writes eligible success-rate **priors** to `templates/votes.json`.
It does not write content outcome distributions, attempt probabilities, or community vote totals.
Proposals not flagged for human review can apply automatically; flagged proposals need a review
entry or override. These flags and provenance fields do not establish black-belt panel approval.

Calibration inputs live in [`calibration/`](../calibration/): `external_anchors.json`
supplies reference estimates, `overrides.json` holds explicit corrections, and `reviewed.json`
lists reviewed techniques. `occurrence_calibration.json` records move-attempt distributions and
their provenance; the occurrence application and validation scripts read it. Keep these four
files tracked. Cases, results, partial results, proposals and `occurrence_preview.md` are local,
ignored outputs in the same directory; moving them does not change published rates.
Use `python3 scripts/apply_calibration.py --dry-run` to inspect an existing proposal run without
changing `templates/votes.json`. Eliciting a new run can invoke paid model calls.

For each ruleset, `folded_rate` in `scripts/_votes.py` blends a usable prior with the community rate,
weighted by the prior's pseudo-count and `max(0, vote_count - 30)`. Thirty is the seed count, not
thirty observed votes. With no votes above the seed, a usable prior determines the rate. Without a
usable prior, the community rate is returned. Do not call every seeded rate real community evidence.

The graph emitter overrides matched technique role-node headlines with those folded rates.
`successRate` is the rounded no-gi scalar; matched entries also carry `successRateByRuleset`.
Defender rates complement attacker rates. Scalar outcome distributions are rescaled to the new
headline, preserving proportions within success and non-success groups before integer rounding;
absent rates or outcome cells cause that rescale to be skipped and counted.

The Markdown renderer also uses folded no-gi rates for technique headlines, falling back to authored
rates when no usable vote entry is found. It preserves a source-marked absent frame instead of
printing a percentage for it. Its outcome table still comes from the authored distribution, not
the graph's rescaled one. Therefore do not promise that source JSON, every page table, and game odds
are identical. Inspect both the source and emitted representation when investigating a discrepancy.

## Wikilinks and References

Use category-prefixed paths in authored wikilinks:

```markdown
[[Positions/Mount]]
[[Transitions/Knee Slice Pass]]
[[Submissions/Rear Naked Choke]]
```

Match the actual path and filename case, including nested variant directories. Omit `.md`.
Verify the target exists before adding a link. `[[game-over]]` is the special bare alias defined
by `content/Game Over.md`.

Structured JSON references are a different contract. Fields such as `transition`, `from_position`,
and `outcomes[].to` use technique names or role-qualified names as their schema requires; do not
wrap them all in wikilink syntax. Generated templates resolve these references into page links.

`validate:json` checks configured structured reference fields, with alias and name-normalization
fallbacks. It is **not a scan of every wikilink in arbitrary prose or generated Markdown**. Many
reference findings are non-blocking by default; `--strict` treats those findings as failures.
A clean schema check does not prove that all published links resolve.

### Attribution and External Sources

Use sources that support the specific mechanic or claim, and distinguish an instructor's approach
from a universal rule. Do not invent citations, video IDs, product links, or claimed endorsements.
Summarize in your own words and retain attribution.
Attribution lives in the cited-source line (a link whose label names the source), not in the sentence:
the prose says "the cited demonstration shows…" and never who shows it. See "Real people in authored
prose and cards" under Film-Study Clips for where a person's name may stand.

Use the fields the selected schema supports. Learning has optional `references` entries with
required `title` and `author`. `sameAs`, where supported, identifies the **same entity** on an
authoritative external site; it is not a general bibliography. Film-study provenance belongs in
`clips`. An external URL or a source's reputation alone does not validate probabilities or safety.

## Required Authored Content

The JSON schema selected for the file is authoritative for field types, required keys, and array
bounds. A schema's descriptive prose can be more aspirational than its actual constraints.
Do not copy a different content type's section list as if it were interchangeable.

### Answer-First Summary

All schema-backed content types require a root `summary`, with a schema length of 30–300 characters
(Principles cap it at 260).
Editorially, write one self-contained definition sentence, roughly 15–40 words. Avoid promotional
claims and keep it distinct from `overview`, which should supply context rather than repeat it.
Templates render summaries as bold leads and emit `DefinedTerm` JSON-LD on canonical hub/single pages.
There is no guarantee that a search or answer engine will quote them.

### Positions

DUAL and FAMILY positions author separate `top` and `bottom` objects. SINGLE positions put their
instructional fields at the root. A SINGLE authoring shape does not mean that every neutral
configuration in the current corpus uses it.

| Content | Required fields or guidance |
|---|---|
| Identity and overview | Root summary and overview; DUAL/FAMILY role names, descriptions, tags, and overviews are authored, not generated prose |
| State properties | `point_value`, `position_type`, `risk_level`, `energy_cost`, `time_sustainability` |
| Configuration and entry | `state_invariants` with anatomical detail, plus `prerequisites` |
| Instruction | `key_principles`, `decision_tree`, `common_errors`, `training_drills` |
| Choices | `transitions[]` entries with `transition` and `attempt_probability`, plus `deal_here` on a coherent away-from-origin listing (below) |
| Related material and metrics | Role `related_content` and `position_metrics`; root related fields vary by template |
| Variants | FAMILY adds `variations`; use the real variant names and slugs |

There is no universal schema requirement for a separate “Visual Description” section or four
transitions per role. Describe body configuration in the overview and invariants. DUAL/SINGLE
schemas specify 5–7 key principles, at least three decision-tree entries, five common errors, and
three drills. FAMILY has its own root and role requirements; consult it rather than imposing one
uniform count across all positions.

A position's choice list can reference a transition or a submission attempt. Match the technique's
canonical origin and performing role. Do not add a technically invalid move to satisfy a list size.

**The game deals a listed technique only at its canonical origin.** A listing at another position
of the same role is authored and shown, but never dealt there, unless it carries
`"deal_here": true`. Set that only where the technique's outcome table lands coherently from the
listing: a miss must not put the pair back at the technique's origin, a place they never were
(`validate:graph` rejects a `deal_here` whose miss branch puts at least half its mass there, one on
the origin itself, and one on the wrong seat). Where a generic move needs a different table from a
listing, `deal_here` alone is not the fix: give the listing its **own outcome table**.

**A listing may carry its own table** (`outcomes` and `success_rate`, in a Transition's own shapes),
used only when the move is played from that listing. Rules:
- It needs `deal_here: true`, and a table and a rate come together. The schema enforces both.
- It is for transitions only.
- Cells must be equal across frames. A `null` frame, in a cell or in the rate, is allowed only where
  the listing's `attempt_probability` is null in that same frame. The listing does not exist there,
  and the game does not deal it there (`absentAt` below). A null where the listing exists is refused.
- The rate is the listing's own. It has no community-vote stream, because votes are keyed by
  technique name. regenerate_graph rescales the table to it.
- `validate:graph` checks every one on the built graph (`check_listing_tables`).

The 107 tables the origin-coherence panel elicited live in `calibration/listing_tables.json` (an LLM
persona panel, not expert data).

### Transitions and Submission Attempts

DUAL techniques generate a hub page and Attacker/Defender pages from **authored** role content.
Templates arrange that content; they do not invent the defender's explanation.

| Authored role field | Attacker | Defender |
|---|---|---|
| Identity | `name`, `description`, `overview` | `name`, `description`, `overview` |
| Key principles | 5–7 | 5–7 |
| Entry or recognition | At least 4 `setup_requirements` | At least 3 `recognition_cues` |
| Execution or response | At least 6 `execution_steps`, each with step number, action, description | At least 3 `defensive_options` |
| Counters and outcomes | At least 3 `common_counters` | At least 1 `favorable_outcomes` entry |
| Errors | At least 5, with consequence and correction | At least 3, with consequence and correction |
| Training | At least 4 `training_progressions` | At least 3 `training_progressions` |
| Assessment | At least 5 `flashcards` | At least 3 `flashcards` |

Transition attackers additionally require a `safety_considerations` string. Submission attempts
instead require the shared root safety object, and their defender requires at least two
`escape_paths`. Submission execution steps may include `timing`; submission flashcards may carry
`safety_critical: true`. “Knowledge Assessment” is a rendered section label, not a replacement
for the technique schema's `flashcards` key.

Technique roots require summary, overview, description, tags, success rate, outcomes, related
content, and both role objects. Transition roots require `from_position`. Submission DUAL also
requires classification, target anatomy, `starting_position`, `from_positions`, and related
submissions. Its schema does not require `from_position`, but a navigable attempt should still
have one unambiguous role-qualified canonical origin. Broader reading lists are not extra origins.

Submission FAMILY records require `is_family` and variant/reference metadata with shared safety
content. They generate one family page, not Attacker/Defender pages. They do not require `outcomes`
and must not be treated as navigable submission attempts.

### Outcomes and Instructional Targets

For an attempt, author a useful distribution of success, failure, and counter possibilities.
Prefer 3–5 meaningful outcomes when the technique supports them; the DUAL schemas enforce a
minimum of **two**, not a universal 3–5 range.

- `success`: the attempt achieves its intended result, which need not be a terminal finish.
- `failure`: the attempt fails, possibly retaining or losing the starting configuration.
- `counter`: the opponent successfully counters the attempt.

Use a role-qualified position target, a real non-family submission attempt, or `game-over` as
appropriate to the model. Do not target bare position hubs or submission family hubs. Only
submission finishes should reach `game-over`; a transition that directly finishes is misclassified.
Returning to the origin position after an unsuccessful technique is legitimate; targeting the
technique's own node is not. These are modeling requirements, not a claim that every one is
exhaustively checked by the JSON validator.

| Instructional reference | Contract |
|---|---|
| `attacker.common_counters[].targets_outcome` | Optional in the schema; when present, use an authored outcome target |
| `defender.defensive_options[].targets_outcome` | Required by the DUAL schemas |
| `defender.favorable_outcomes[].outcome` | Required by the DUAL schemas |

These fields must match a value in `outcomes[].to` exactly. The semantic check tests set membership,
not whether precisely one row has that target, and it does not verify that the described defense
can actually produce it. `validate:json` reports mismatches as non-blocking unless `--strict` is
used; `validate:graph` also checks them. Some placeholder values are skipped by the implementation.
That is not permission to publish placeholders.

### Systems, Principles, and Learning

- **Systems:** follow `templates/Systems.json`. Keep identity and graph membership stable.
  `guide.display_title` is editorial; write one substantive overview of advertised instruction,
  fit and scope from inspected primary evidence. Listings do not establish technical mechanics.
  No invented exercises, study tasks, mastery claims or `guide.start_here`; do not move retired
  tasks into prose. No length quotas or repetitive legacy scaffolding. Summary stays useful for
  search and is not repeated above the overview. Never invent review credentials or endorsement.
  Optional `guide.alternatives` entries are `{system,reason}`: exact existing System name and a
  specific reason, including same-course/topic comparisons when useful. Emission resolves real
  internal `{system,reason,url,title}` entries in rich dossiers only; unknown names fail.
  `audience.consider_alternative_if` may be empty; named comparisons belong in alternatives.
  Source-free topic guides require root review; never fabricate evidence to fill them.
  Preserve source IDs, URLs and verification dates unless actually rechecked; report corrections.
  Optional previews use exact allowlisted official YouTube/Bunny URLs and mount inline with muted
  autoplay and visible player controls. Compact preview metadata in the Systems index allows immediate
  mounting while the full guide loads. `playback_verified_on` records actual playback checks; it does
  not gate playback by the visitor's origin. Browser-blocked autoplay leaves normal player controls.
  A page 200 never proves playback or instruction review. Unreviewed notes belong quietly in Sources.
  Static/app order: title and distinct pills/count, official preview, actual course/instructor CTA,
  overview, audience, coverage, final CTA, related guides/cards, compact Sources.
  Top/end CTAs share one primary product, with or without a preview. Related guide labels use the target editorial title; emitted `source_name` keeps stable
  identity and the URL stays unchanged. Related references
  include positions and are not proficiency evidence; render a shared qualifier, not one per node.
  Products use verified canonical `course_url` without tracking/query placeholders; only live
  links render. Every Systems BJJFanatics outbound source/blog/preview/course link is attributed at build
  time with valid `AFFILIATE_REF`; other hosts remain ordinary sources. Evidence URLs may retain
  nontracking query semantics. Rich BJJFanatics sources emit `canonical_url`, resolved `url` and
  boolean `affiliate`. Source Markdown stays neutral with course/source markers; built links get
  sponsored attributes without inline commission notices. Missing ref is neutral, invalid ref
  fails; rotation/removal recomputes canonical links and refreshes gzip/discovery copies. Never
  expose root `.env` values. Source and emitted gates run separately after the final resolver.
- **Principles:** author application and complexity levels, development timeline, component skills,
  relationships, application contexts, decision framework, errors, training approaches,
  developmental metrics, related content, root flashcards, and `graph_applicability`.
  Keep the reading sections concise: one definition sentence in `summary` (at most 260 characters),
  then 1–2 practical sentences in `overview` (40–320 characters). Skip origin stories, generic
  praise, and repeated definitions. Use 3–5 actionable key points, 3–5 distinct examples,
  3–4 mistakes with brief consequences and corrections, and 2–3 focused drills. Put the most
  useful entries first: the sidebar previews 3 points, 2 examples, 2 mistakes, and 1 drill,
  with independent disclosures for the rest. A drill needs setup, action, and a reset or stop
  condition; submission drills emphasize cooperative recognition and control without resisted
  joint or neck finishing pressure. The schema enforces section and entry length limits.
- **Learning:** answer one practical question for regular practitioners; keep introductory guides
  accessible to beginners. Use a one-sentence summary (at most 260 characters) and a distinct
  one- or two-sentence introduction (30–450 characters). Prefer recognizable situations, decisions,
  and useful limitations to repeated definitions or motivational padding. Overlapping articles
  need different purposes, not different wording for the same advice.
  Author 3–5 takeaways, 2–4 examples with observable outcomes, 1–3 mistakes with corrections, and
  1–2 exercises with setup, action, and reset or stop conditions. Optional `knowledge_assessment`
  contains at most four question/answer pairs inside the reader; it does not create a scored deck.
  Remove invented precision, guaranteed results, and unsupported progression promises. Cite only
  relevant primary sources actually inspected; external `references` are optional, not decoration.
  Optional `display_title` changes reader labels while `name`, filename, URL and dossier key stay
  stable. The app and static page share complete edited text, including example outcomes, assessment,
  sources and resolved related reading links to Learning, Principles and Systems. Never silently clip
  Learning prose to fit a payload: edit the source within schema limits and preserve payload budgets.
  Initially show 3 takeaways, 2 examples, 2 mistakes and 1 exercise, with independent native
  disclosures for the remainder. Self-assessment answers, the technique browser and sources start
  collapsed. Related reading precedes the technique browser. Omit empty sections; do not send a
  reader elsewhere to read the full article. Static disclosures must work without JavaScript.

## Flashcards

For Positions, Transitions, and Submissions, question strings are limited by schema to 100
characters, including spaces and punctuation. Ask one clear question in plain BJJ language.
Preserve the mechanic, player perspective, and safety conditions; put explanation in the answer.

```bash
# Corpus question-length audit
python3 scripts/rewrite_questions.py --check

# Resumable question-only AI rewrite; changes source and may incur costs
python3 scripts/rewrite_questions.py --apply
```

**The card style** (the owner's U238 a, 1 Dec 2026). A good card asks for one fact the player can recall in a few
seconds, says where they are before it asks, and reads in one glance. Its `answer_line` is the graded answer, so the
question asks for exactly what that line says.

1. **One fact.** One question mark. When a card asks two things, keep the part the answer line gives; the rest stays in
   the full answer. A "why" may become the "what" its answer line gives.
2. **Recall.** What, which, when, where, how. Never yes or no, never "which of the following".
3. **Where you are, first.** The position or the move in its everyday name, then a colon: "Kimura: when should you tap?".
   A role word only when the rest does not make it clear. Never "this position", never brackets.
4. **No story.** A situation keeps only its trigger: "Turtle, they get the seatbelt: what do you do first?".
5. **Words a white belt knows.** BJJ's own words stay (underhook, frame, figure-four); textbook words go
   ("configuration", "tactile cues", "perpendicular"). "You" and "they", never "the attacker" or "the practitioner".
6. **Said positively,** unless the negative is the fact ("their free hand can't reach to tap").
7. **The answer does not move.** The answer line stays right and every distractor stays wrong. Keep timing, role, safety,
   gi or no-gi, direction, and "best" or "main" where a distractor is partly right.
8. **70 characters or fewer** (a tall phone's two-line fold shows it whole). The schema still allows 100 for older
   cards, but for playable cards the question-length ratchet (`npm run validate:question-length`, in ci-validate) lets the
   count over 70 only fall: a new card over 70 fails, and a change that shortens long cards locks the gain in with
   `python3 scripts/check_question_length.py --accept --reason "<what shortened them>"`.

Rewording an existing question keeps its key (`id`, CARD1-S2), and rewords every card that holds the same text alike.
The batch tool does both, most-met first, and verifies the result against git (WORD1, v1.316.0). Model calls and token
use land in the batch folder, never in the repo:

```bash
B=logs/question_sweep/batches/b1
python3 scripts/rewrite_questions.py --select $B --target 70 --from 1 --to 250   # needs an emitted payload
python3 scripts/rewrite_questions.py --propose $B --model <writer>
python3 scripts/rewrite_questions.py --judge $B --model <a second model>
# read $B/sheet.md card by card; $B/overrides.json holds {unit: "question" | "skip"}
python3 scripts/rewrite_questions.py --apply-batch $B
python3 scripts/rewrite_questions.py --verify-batch $B --base origin/dev
```

A text held by cards with different answer lines is refused and listed in the batch: those are two facts under one key,
split by hand, never reworded together. The exception is a text reviewed as one fact said several ways: a row of
`tests/artifacts/shared_questions.json` naming exactly its copies (the shared-question gate's list). It is one unit, and
its new question must be answered by every copy's answer line, which the writer, the judge and the sheet all see.

`--select … --texts FILE` adds named texts to a batch whatever their length, each with a reviewer's note on what is
wrong with the card (`[{"text", "note"}]`: a question that repeats its own answer, a deck asking one question twice). The
writer must fix what the note names, the judge says "changed" if the fault remains, and the sheet shows it.

There is no universal 5–20-card bound. DUAL/SINGLE position role decks use 6–8 cards, technique roles
have the minima listed above, and Principles use 6–20; Systems have no minimum. FAMILY position role decks are not
required in the same way as DUAL role decks. Follow the selected schema and author useful questions,
not filler to reach a preferred count.

### Authored Tiers and Aggregation

- Author role-specific cards in `top`/`bottom` or `attacker`/`defender`.
- Position `flashcards_position` holds role-independent configuration knowledge.
- Position-family `flashcards_family` holds family-wide concepts and is inherited by variants.
  These are authored shared tiers, not a prohibition on all hub-level authoring.
- Standalone dual-position hubs aggregate role cards; position-family hubs use their authored
  family tier. Submission family hubs aggregate variant cards rather than authoring a separate deck.
- Principles and Systems author root flashcards.

The graph emitter deduplicates cards and carries position tiers separately. Preserve optional
curated `answer_line` and `distractors` fields when editing an existing card; the full answer is
still the explanatory detail.

The current Neural deck exporter reads Positions, Transitions and Submissions. Root flashcards
in Principles and Systems remain authored graph content but do not reach those playable decks;
`build_flashcards` in `scripts/regenerate_neural_data.py` reports the unaccounted cards. Their
schema requirement does not establish that the app delivers them.

### Question Focus by State Type

**Positions:** maintenance and escape, depending on role. Cover weight distribution, base, frames,
grips, pressure, common retention errors, opponent movement, and energy use. For example:
“How do you shut down the elbow escape from Mount?”

**Transitions:** timing and execution within a transient state. Cover entry conditions, force
direction, coordination, common failures, opponent responses, and follow-ups when blocked.
For example: “What is the most critical body movement in Scissor Sweep?”

**Submissions:** control, finishing mechanics, defensive recognition, and safe release. Cover target
anatomy, limits of control, failed attempts, escape opportunities, and injury risks. Do not teach a
universal “point of no escape” or encourage waiting for visible pain before releasing. For example:
“What must the attacker do when a partner taps during an Armbar?”

## Safety

All content should address material risks. Submission DUAL and FAMILY schemas require a shared
`safety_considerations` object with:

- At least two `injury_risks`, each with `injury`, `severity`, and `recovery_time`.
- `application_speed` guidance.
- At least three `tap_signals` and three `release_protocol` entries.
- At least two `training_restrictions`.

The fields' presence and counts are machine-checkable; medical accuracy and safe instruction are
not. Do not invent recovery guarantees to fill `recovery_time`. Explain uncertainty and avoid
presenting the field as individualized medical advice.

**What a page shows (owner, U112 a, 2026-11-09):** "Show only the injury risks, and a disclaimer with a
sensible warning to go slow and watch out for the tap at the end of the article". The three Submission
templates render the guide as "Injury risks" (U113 b: the heading names it once, with no label over the table),
the injury-risk table and one closing line, `Go slow. Apply this
gradually, with a partner who knows it is coming, and let go the moment they tap, by hand, foot or voice.`
Application speed, tap signals, release protocol and training restrictions stay required in the source,
and reach no page, no markdown export and no app dossier.

Keep warnings prominent and before execution instructions. Submission templates carry one line
directly above the steps: `Release immediately upon tap. Injury risks ↓` above Execution Steps on the
attacker and hub pages, `Tap early and often. Injury risks ↓` above Defensive Options on the defender
page and above Escape Paths on the hub. `Injury risks ↓` links to that section (`#safety-considerations`), the
last teaching section in the app, before Related. Family pages are the owner's exception (S3 a,
2026-11-06): they carry the guide and no line, though 59 of the 62 hold finishing prose in a closed
Mechanical variations block. “First visible content” is not an accurate description of their output.
Inspect the rendered page when changing safety copy or templates.

Teach early tapping, recognition of verbal and physical stop signals, and immediate release when
a partner taps or calls stop. Stop on suspected injury or impaired responsiveness rather than
waiting for a formal tap. Training restrictions and progressions should fit the technique,
partners, ruleset, and qualified supervision. Do not prescribe a universal week-by-week escalation
schedule or imply that elapsed time makes a dangerous technique safe.

## Curation-Safe Regeneration

`scripts/regenerate_content_json.py` checks that enrichment has not dropped existing position
transition names, changed a technique's canonical `from_position`, or dropped existing outcome
targets. This protects selected structural fields, not every possible editorial invariant.

Curated Systems `products` (including canonical course URLs), root/role `clips`, and flashcard `answer_line`/`distractors` are excluded
from the AI response contract and restored on save. Position attempt probabilities are restored
from the original by transition name before normalization. Do not describe the current save path
as freely retuning those authored occurrence estimates. Probability groups are normalized per
present ruleset frame; normalization does not establish empirical accuracy.

Review the source changes even after these checks pass. A structurally preserved edge can still
have an incorrect explanation, inappropriate role, or unsafe instruction.

## Film-Study Clips

Curate clips for the exact technique and player role, prioritizing clear, attributable instruction.
The schema allows up to four clips per holder. Positions support root overview clips and role
clips; techniques support root fallback clips and Attacker/Defender clips; Principles and submission
family pages can carry root clips. Availability in a schema does not mean every category has an
automated sourcing slot.

Only `id` and `title` are schema-required. Optional fields are `by`, `start`, `end`, `vertical`,
`channel`, `duration`, `front`, `verified`, and `upload_date`; position hub clips also allow `half`.
IDs must match the 11-character YouTube shape;
that regex does not establish that a video exists. Start/end are seconds. Provenance dates and
uploader metadata are not practitioner endorsements.

`upload_date` is the video's first publication exactly as its public watch page states it: date,
time and UTC offset (`2019-11-27T15:03:06-08:00`). `scripts/enrich_clip_dates.py` reads it, one
page at a time, and `scripts/source_clips.py` reads it through the same function when it accepts a
clip; a clip whose page gives no usable date is not accepted. Never type or guess one. A clip
without it still shows on the page, but emits no video item in the structured data, because an item
without `uploadDate` is invalid. `npm run validate:video-items` counts the entries left without one
against `tests/artifacts/video_items_baseline.json`, by id, and holds one date per video.

The array order is the curated order. Mark at most one clip per half with `front: true`, and put
it first. The front must teach the named position or technique (or an authored alias) in that
half's role, without being a teaser or sales pitch. Leave the front absent when no clip qualifies;
shorter runtime alone never establishes relevance. Curated clips carry `duration` in seconds.
On position hub clips, `half: "top"`, `"bottom"`, or `"both"` records the approved role mapping.
Omit `half` when the role is unknown; do not tag clips already inside a role block.

A submission's defender block may also carry `escape_clips`: one row per escape card,
`{ "escape": "<exact card label>", "clips": [...] }`. The label is what
`scripts/submission_choices.py` compiles from `defensive_options[].action`, or a
`defense_overrides` row, so copy it from the card. The clip must show that named escape, not
general defence of the submission; set `start` to the second it begins. An escape with no row
keeps the empty media area. A row that names no card fails validation, and the content bots may
neither touch these rows nor reword an action that has one: `restore_curated_clips.py` runs after
every direct bot edit, before validation. Rows sit beside `clips`, not inside
`defensive_options`, because that row is hashed into each defense's MDP identity.

```bash
# AI-assisted planning/curation of real search results, verification, and application
npm run clips:source

# Read-only availability report; preserve source metadata
npm run clips:verify -- --report-only --report-dir clips-verification

# Also remove confirmed dead or embedding-disabled clips; transient errors are kept
npm run clips:verify -- --prune

# Generate the local review report
npm run clips:report
```

Verification checks each eligible video ID once across all holders, with bounded retries for
transient errors, four workers, and a global 0.5-second request interval by default. A duplicate
with any stale reference is eligible under `--max-age-days`. `--report-dir` must be a fresh path
outside `content/`; it retains each completed result in JSONL plus JSON/Markdown summaries.
In report mode, dead IDs exit 1; zero coverage, errors or an incomplete run exit 2. The monthly
workflow uploads complete or partial results and publishes the coverage summary even on failure.
`--prune` only removes unavailable references and never refreshes surviving metadata.

Sourcing uses yt-dlp search results, AI-assisted selection from those results, and machine video
checks. “Never AI-authored” here means never invent IDs or let general content enrichment replace
curated clips; it does not mean the sourcing pipeline has no AI step. The generated
`clips_sourcing/review.html` report supports human inspection. Delete unsuitable selections from
the content JSON and regenerate the report. Its principle coverage table includes empty pages,
missing Shorts, and sourcing review notes so gaps remain visible alongside the selected videos.

Principle sourcing prefers focused YouTube Shorts and supplements existing instructionals.
`python3 scripts/source_clips.py --category Principles --redo-principles` refreshes the searches;
new selections are deduplicated by video ID, ordered with Shorts first, and capped at four.
Keep at least one existing longer instructional when Shorts would otherwise fill all four slots.
An empty search or unsuccessful verification never removes existing selections. A short runtime
alone is not evidence of the portrait format. Principle sourcing also reads instructor Shorts
tabs because yt-dlp's ordinary search applies a Videos-only filter; `--shorts-channel HANDLE`
can override the default instructor handles (repeat the flag for multiple channels). Picks still
require relevance curation and oEmbed verification. Format comes from portrait-thumbnail checks
or official Shorts-tab URLs with portrait thumbnail dimensions. Read-only availability checks
preserve all existing metadata and do not probe portrait thumbnails; sourcing still checks format
when choosing new clips.

`validate:json` rejects inverted loop bounds, multiple fronts in an array, a front after the first
clip, and `half` tags outside position hubs. It only warns about duplicate IDs and end times past
the recorded duration. Network availability checks belong to `verify_clips.py`; neither tool checks
whether the clip teaches the right mechanic safely. Watch the selected segment and confirm its
role, attribution, and safety before relying on it.

The app's dossier payload keeps player fields (`id`, `start`, `end`, `vertical`, `title`,
`duration`, `front`, `half`), not provenance metadata.

**No person's or gym's name in our own text** (owner, U195 a and U196 b, 17 Nov 2026). A clip `title`
names the technique, never who teaches it: a technique or position named after a person keeps that name
(Kimura, De La Riva, the London). `by` and `channel` stay in the source JSON as provenance, but nothing
renders them: no "taught by" credit, no JSON-LD `creator`, no name in the app's "Watch:" label, on the wire
or in the digest email. The YouTube player shows the channel when a video opens; that is YouTube's, not
ours. v1.289.0 took the gyms, channels, series and brands it found out of the titles (277 clip rows, 208 distinct
titles); a competition that describes the video (ADCC-style, a UFC finish) and a technique that shares a brand word
(the Matrix) stay.

**Real people in authored prose and cards** (owner, U203 a and U206 a, 17 Nov 2026): keep a name only where the name is
the thing itself. v1.291.0 took 172 mentions out of 140 fields of 66 records, each sentence reworded so it teaches the
same thing. Where a name stays:

- **an origin line**: a sentence of a technique's own record that says who THAT technique is named after, and nobody
  else (the opponent in the story goes; a first name in doubt takes the neutral "named after its creator"). It is not
  "one per page": each page of the technique may keep its own, and one record may keep more than one (the Mir Lock's
  summary and its overview each explain the name). Every allowed sentence is listed by record, field and exact text:
  23 sentences at 29 places on 2026-11-17, because a record's overview often stands again as its attacker's overview.
  A hub page repeats its records' descriptions, so the Positions hub prints Dead Orchard Control's origin line too;
- **a cited source**: a cited video or course keeps its author, inside the link that cites it (a link to an http(s)
  address: an "Instructional sources:" line, a "Narration:" line, or a link in running prose such as "[Keenan's
  introduction](…)"), never in a flashcard; and the one in-text citation of a Learning page's own listed reference;
- **a Systems guide**, which keeps the course and its author, and **a Learning page's references**. A guide's own
  title is its name wherever it stands: two technique sentences say "the Danaher leg lock system"
  (`.position_integration` of `Transitions/50-50 Guard to Inside Ashi` and of `Transitions/Kneebar Control
  Maintenance`), which is the title of the guide `Danaher Leg Lock System`, and they stay. The gate recognises a
  guide's title as one of the exact `name` values of `content/Systems/*.json` (83), standing whole, letter case
  ignored; inside a sentence it is allowed only where that sentence is listed, so a third one is a finding until
  someone reads it and lists it;
- **a technique's own word**: Kimura, De La Riva, Estima Lock, the London, Marcelotine.

Everything else says what is done, not who does it: "the cited demonstration shows…", "competitors popularized…", and
players in a narrated match are "the top player" and "the bottom player". A grip or a sweep nicknamed after a person
that the graph does not name ("Marcelo grip", "Faria Sweep") takes its plain name. Rewording a card's QUESTION changes
its stored key (a hash of the question text), so a player's saved answer to it no longer counts: reword a question
only when the rule requires it, and say so in the PR.

`npm run validate:no-names` (`scripts/check_no_names.py`) works from three lists, and none is the rule itself:

- the **name list**: every `by` and `channel` value on a clip in `content/`, less named exceptions (a generic word such
  as "Escapes", each with its reason). A name matches only as one whole value. The list has a floor (`NAME_FLOOR`,
  moved by hand);
- the **label list**, `tests/artifacts/no_names_labels.json`: the labels v1.289.0 removed from titles that are no
  clip's `by` or `channel` (a series, a show, a tag, a handle, a web address, a short form, "10th Planet"), each with
  the count of titles it left. A ratchet: none may come back in a clip title or a credit line. A label a technique is
  named by (the London, Kimura) never goes on it. The list has a floor (`LABEL_FLOOR`). **A refusal names the label**
  ("carries the removed label 'X'"). Eight labels are ordinary phrases ("BJJ Breakdown", "Daily BJJ", "Learn to
  Grapple", "Train For Real", "Armory", "The Merge", "First Day BJJ", "Who's Next"), so an honest title can trip one.
  A label comes off by hand: delete its row, write why in the file's `_meta.not_held`, and lower `LABEL_FLOOR` by one
  in the same change;
- the **names lexicon**, `tests/artifacts/no_names_lexicon.json` (v1.291.0): real people our text has named, and
  people only (an entry that does not parse as a person's name is refused: a gym, a team, a channel or a phrase).
  - Full names, and two phrases that say a person through a technique's word ("the Estima brothers"), match whole
    words in any case.
  - A surname, first name or nickname our text used alone (`single_tokens`) matches with its capital letters.
  - **Every listed person's surname is held alone too**, derived by the gate from the full names and never listed:
    "Wardzinski shows this" is refused. Of the 177 surnames, 160 are held. **The 17 that are not, exactly:** twelve
    that are a word of one of the graph's own names (Aoki, Darce, Estima, Flue, Kimura, Long, Mir, Orchard, Peterson,
    Riva, Suloev, Williams), one technique word (D'Arce), and four ordinary words the file names with their reasons
    (Brown, Hall, Hill, Shields; a cap in the script, moved by hand). The gate prints the three sets every run.
  - It is refused in every string of a source record, in cards, in clip titles and in credit lines, outside the
    allowed kinds above.
  - The file also lists the allowed places (origin lines, the citation, the two guide-title sentences), each as one
    record, one field and one exact sentence with the names the lexicon finds in it, and the technique words that may
    never be listed as people.
  - Its floor is exact (`LEXICON_FLOOR`, 232 entries that parse as a person's name on 2026-11-17): add a person and
    raise it in the same change. Recompute: `python3 scripts/check_no_names.py | grep -E '^(lexicon|surnames)'`.

What it holds, in CLAUDE.md §6.9's three forms:

- **Pinned** (`tests/artifacts/no_names_mutants.py` on a built page and `tests/artifacts/no_names_prose_mutants.py` on
  the source and the emitted payload: every mutant red at a named check, from green controls):
  - in a credit line: no listed name, no listed label, no "taught by"; in the film-study section: no listed name, no
    "taught by";
  - in a JSON-LD block that holds a VideoObject: no person-ish key and no listed name in any string; a block that
    mentions VideoObject and does not parse is a finding;
  - under `static/neural/**`: every clip carries only the player fields (an allow-list), with no listed name or label
    in its title, and no file of any kind holds a quoted `by` key;
  - in `--built` mode: the agent export's credit lines the same, no name next to "taught by" in `llms.txt`, and a
    missing export or `llms.txt` is a finding;
  - positive counts, each red on zero: names (at least the floor), labels (at least the floor), credit lines,
    VideoObjects, shipped clips and, built, the exported credit lines;
  - **prose and cards (v1.291.0):** in every string of every record under `content/` outside Systems, but a clip's
    own fields by key and a Learning page's references: no lexicon name outside the allowed kinds. A new section, a
    new field, a new key on a clip, a `references` list on a technique and free text in a field that mostly holds
    wiring are all read. Free text is told from wiring by value, not by field: a value that IS one of the graph's own
    names (with or without its role), the terminal or a guide's title is wiring; of the 2,284 `technique` values of
    the decision trees, 1,909 are wiring and 375 are free text that renders on the page and ships in the dossier.
  - **An allowed place is one record, one field and one exact sentence, once,** up to a cap per list (29 origin
    places, 1 citation, 2 guide-title sentences). Each of these is red: a second person added to a listed sentence;
    the same sentence in another record, in another field of its own record (a card's answer included) or twice in
    its field; a place listed past its cap; a listed sentence gone from its field; a row whose names the lexicon does
    not find in its sentence (which is what refuses a lexicon whose entries were all replaced).
  - **Cards and titles:** in every card the app is served (`static/neural/flashcards`): no lexicon name, and no
    allowed kind applies, which is what catches a `graph.json` that was not refreshed after a content change. In a
    credit line, a shipped clip's title and an exported credit: no lexicon name, so a person by surname is refused.
  - **The lexicon:** exactly its floor of entries that parse as a person's name; an entry that is not a person by
    shape is red; a technique's own word on it is red; an ordinary-word surname past its cap, or one that is no
    listed person's surname, is red; strings read, surnames held and cards read are positive.
- **Partially pinned:**
  - **A name matches only as one whole `by` or `channel` value.** A part of one (a surname, a possessive), the same
    name as a tag, a handle or hyphenated, and a person, gym, show or series that is no clip's `by` or `channel` and
    not on the label list all pass. Measured on v1.289.0's 208 rewritten titles, each put back: the name list flags
    53, the two lists together 193; the other 15 are named in the label file (`_meta.not_held`). The lexicon refuses
    2 more of them (195 of 208); the 13 left name no person.
  - **The lexicon is a list, not a detector:** a person nobody listed passes in prose. A new clip's teacher is on the
    name list for titles and credits at once, and on the lexicon only when someone adds them. First names are held
    only where someone listed one as a single token. A full name split by markup or a line break, glued, hyphenated
    or written with other accents passes. An entry with a person's shape that is nobody's name passes the shape check
    (every entry made up is red at the listed places; one made-up entry among real ones is not).
  - Prose is read from the source only: a name written into a generated page alone passes this gate, and the
    generator gate ("Generated content matches its generator") is what refuses that page. The payload's dossier prose
    and the page's FAQ JSON-LD are emitted from that same source and are not read again.
  - **Any link to an http(s) address allows the names inside it:** nothing checks that the address is a source or
    that the link stands in a sources line.
  - The label list is a ratchet on what was removed, not a detector: a new show or gym nobody listed passes.
  - The floor sits 48 under the list, so a smaller loss of names passes.
  - The checks are bound to today's markup: "taught by" in another element, an attribute or a meta description, a
    single-quoted class or script type, and a name on an exported film line with no "Watch on YouTube" pass.
  - A `by` written unquoted in a script passes; `static/contentIndex.json` and the RSS feed are not read; the counts
    are aggregate, not per-family floors.
  - The source JSON's titles are not read: a name back in a source title shows only once its page is regenerated
    (the generator gate refuses the unregenerated page).
- **UNGUARDED:** a listed person's surname that is not held, used alone: the four ordinary words ("Hall shows the
  entry": the prose probe keeps that mutant green on purpose) and the thirteen that are a technique's own word ("Aoki
  shows…": the word is the technique's, so a person meant by it passes). A person nobody listed. A person's name used
  as a technique's nickname that is no graph name ("Imanari Roll", "Schultz choke" in a clip title): the rule allows
  a technique's own word, and no list holds these. Gyms, schools and channels in prose ("10th Planet"): the rule is
  about people. Whatever stands inside an allowed kind (any name in a cited link, a Systems guide, a Learning
  reference). JSON-LD blocks with no VideoObject, and a bare name in `llms.txt`.

Position hub clips supplement a role dossier
only when `half` names that role or `both`; an untagged hub clip reaches neither role. A clip authored
in the role itself stays there even when an untagged hub duplicates its ID. After half routing,
the effective list deduplicates by video ID, with the half-local front, array order and metadata
taking priority over a hub duplicate (including a differently trimmed copy). The build reports the
number of unassigned hub clips and suppressed choice fronts. Choice cards consume only the first
clip with `front: true` in their own perspective; they never promote a later clip, sort by duration,
borrow the opposite role, or use a destination position's video for an escape. An escape card uses
only its own `escape_clips` row, never the submission's general defender reel. Missing approval
produces a quiet inert media area. The current node reel preserves curated array order. Generated Markdown also
renders film-study embeds and video structured data. Prefer focused technique demonstrations;
longer concept instruction can be appropriate for Principles. Duration preferences are editorial
sourcing choices, not a universal schema-enforced policy.

## Generated Frontmatter and Validation Scope

Do not paste frontmatter boilerplate into generated pages. Jinja templates own page titles,
descriptions, role-specific presentation, and JSON-LD. For example, the DUAL position, transition,
and submission hub templates emit `title` and authored `description`; they do not emit the old
three-item `tags` frontmatter example. Required JSON tags and generated YAML fields are not the
same contract. Inspect the selected template when changing metadata.

| Check | What it establishes | What it does not establish |
|---|---|---|
| `validate:json` | JSON Schema requirements, probability sums and null handling, selected references and semantic checks | All prose wikilinks, safe mechanics, or expert agreement; default severity permits some findings |
| `validate:graph` | Content connectivity/reference audits, probability checks, emitted headline coherence and defender complements, vote/prior checks | A fresh graph, universal per-source rate equality, or complete BJJ correctness |
| `regenerate:md` | Schema-backed rendering and explicit render failures | Correct graph payloads or a built site |
| `clips:verify` | Current oEmbed availability and explicit unique-ID coverage; source unchanged unless `--prune` is requested | Instructional relevance, copyright permission, or safety review |

Read the named errors and warnings, fix the source or template responsible, then regenerate the
relevant outputs. Passing automation is evidence only for the conditions actually checked.

## Schema Reference

| Type | Schema |
|---|---|
| Position family | `templates/Positions/TEMPLATE-FAMILY.json` |
| Position dual role | `templates/Positions/TEMPLATE-DUAL.json` |
| Position single | `templates/Positions/TEMPLATE-SINGLE.json` |
| Transition | `templates/Transitions/TEMPLATE-DUAL.json` |
| Submission attempt | `templates/Submissions/TEMPLATE-DUAL.json` |
| Submission family reference hub | `templates/Submissions/TEMPLATE-FAMILY.json` |
| System | `templates/Systems.json` |
| Principle | `templates/Principles.json` |
| Learning | `templates/Learning.json` |

## Principle Graph Applicability

Principles describe both performing a mechanic and denying it. Author `graph_applicability`
separately from the short `related_content` reading list:

- `scope: "all"` covers every graph site, including future additions. Use it for a principle that
  can guide either participant across positions, transitions, and submissions.
- `scope: "specific"` combines reading-list links, exact submission `families`, reverse principle
  references, and reviewed `terms` in selected instructional fields. Terms match whole words or
  phrases without case sensitivity; flashcards, clips, and related-link fields are excluded.
  Choose mechanical phrases carefully rather than matching a broad anatomical word indiscriminately.
- Matching techniques also include their starting positions. Applicability does not spread to every
  neighboring technique. Family selectors include variants and fail generation when unresolved.
- `rationale` explains the scope. Dossiers carry term evidence for specific matches. These are
  editorial membership rules, not proof that a term must appear whenever a principle applies.
  Use explicit family or reading-list references for implicit examples.

The emitter stores universal membership as a flag and specific membership as a hexadecimal bitset
of permanent share ordinals, not graph array indexes. Inspect the resulting membership as well as
the prose: a successful term match can still be a poor technical match.
