# The Neural app — behaviour spec

How the app behaves **today**, in the present tense. This is the only place that spec exists: the
code carries the mechanism, `CLAUDE.md` §6 carries the traps, and `docs/Changelog-Archive.md`
carries the story of how each rule was arrived at. When those disagree with this file, the code
wins and this file is the bug.

Scope: `neural/src/app.src.jsx` (one imperative component),
plus `challenge-*.src.js`, `sound.src.js`, `lists.src.js`, `lists-codec.src.js` and `helmet.html`,
composed by `neural/build/build.mjs`.

---

## 1. What the app is

The site's static pages are the SEO and no-JS surface. The app is an overlay mounted into
`#neural-root` that turns the knowledge graph into a playable state machine: you stand in a
position, you are dealt a hand of the moves that are legal from there, you choose one under a
clock, the outcome is drawn from the authored distribution, and you land somewhere new.

It is the **only** front-end. `?variant=legacy` is accepted and ignored.

---

## 2. Data delivery

| payload | when | notes |
|---|---|---|
| `graph-data.json` | boot | the graph IS the game. A **compact wire**; `ingest()` expands it to the legacy shapes |
| `app/neural.js` + `.css` | boot | the bundle |
| `flashcards/_index.json` | boot | the deck **manifest**: card counts by node **ordinal** + seat |
| `curriculum.json` | boot | `scoreWeightsByOrd` is what `gameScore` sums |
| `flashcards/<hash>.json` | on demand | one deck's cards |
| `content/<hash>.json` | on demand | one node's dossier, **and one page's body** (`<Name>\|Principle`, `\|Learning`, `\|System`) |
| `systems-index.json` | first read | the Systems list, then a system's record (`content/system-records/<sha>.json`); `systems.json` is build-internal |
| `concepts.json` | first read | the Principles + Learning index. Same posture as the Systems list |
| `app/reference.css` | first reference read | shared Systems and concept reference-page styles; excluded from the game boot |
| `aliases.json` | Explore/search intent | exact site IDs, own aliases and attributed family aliases; versioned URL, shared request and bounded retries |

Chunks are addressed by `fnv1a32(key)` — the app's own `qhash`, ported byte-identically into
`scripts/_neural_content.py`. A chunk holds a `{key: value}` map, so a hash collision shares a file
rather than losing an entry.

**Residency rules.**
- `_cardsOf(d)` is the only legal way to read a deck's cards. A manifest stub is truthy.
- The manifest's `n` is load-bearing: `deckMastery` computes `Σ min(stage,3)/3 ÷ n` from the
  persisted grades when cards are absent, which is the same arithmetic as the resident branch.
- `_bumpStageVer()` is the single writer of `_stageVer`; hydration nulls `_qkDecks` and rebuilds any
  open study surface, because `_entryForKey` takes a `.slice()`.
- MC distractor pools must not depend on residency. `_warmMcPool` dry-runs the pooler inside an RNG
  transaction, hydrates what it asked for, repeats until nothing is cold, then the real call draws
  from an untouched stream. A consult that was not warmed emits `mc_pool_cold` — never silence.
- The warm-up **signal** is bounded (`NG_LAND_WARM_CEILING_MS`, wall clock); the **work** is not.
  On timeout the app emits `land_warm_stalled`, so "no question here" always has a named cause.

No `cache: "no-cache"` anywhere — the edge serves these with real Cache-Control tiers.

---

## 3. The roll

### Landing

`renderLandCard(node, mode, hooks)` docks `.ng-landcard` above the options tray:
**film → one three-option question → your options → complete article**. The timed card has no header,
footer, name or side. Top-right: card-layer ✕, then noninteractive grey `done/total` text.

The star beside each graph seat label opens the list picker: outline if unsaved, gold if listed.
It remains after card dismissal. Lists save whole techniques across both seats.

Three modes share `renderLandCard`: `land` for a position, `attempt` for a technique or
staged exchange, and `defense` above the escape hand. Every defending half owns its deck,
stack, paging and films (v1.227.0). Only the drill question is timed: expiry reveals a miss
without a boost or tap-out, and escapes remain available. A live catch fogs the field to
threat + seat + escapes (`_dangerSet`), frames them (`frameNodes`), and yields the brand to
the vignette. The complete linked article appears below the game controls.

**Reading and minimizing.** Articles survive grading and card replacement, with native
scrolling and 16px prose. The node's other half changes role; no role switch (D-318).
Order (D-338, U104): Moves, Questions, Videos (no headers), then the titled sections: How it works,
principles, setup/recognition, options, safety, mistakes, the rest, Related (a submission's safety guide moves to
just before Related, S1 a; its page keeps only the injury risks and a go-slow line, U112 a); 6px gaps. A position reads: Also known as, Often confused with, Position definition (a faint eyebrow), principles, Decisions, safety, mistakes, Statistics (both with a Beta pill), How it works, prerequisites, training, Related. Learning/System Sources stays last; missing groups are omitted. Hubs include the full Top/Attacker guide; role pages add only
shared hub safety. **U100 a:** Transitions, Submissions, any width: a tile per Training phase. Failed loads offer Retry.

**The desktop article: two columns.** Above 660px of grid, on
every article, each open section in reading order goes to the column that is shorter now, and a draw goes left.
`layoutNow` reads real heights and names the side (`data-right`); floats place it, so the DOM never moves: head tops down the page,
Tab and the index are one order. With the index shown (from 1,350px free, U97 b) the grid is centred 12px clear of it, sharing both edges with
the choices row; narrower it is centred, at most 902px. **U110 a:** under 1,024px free, all that
stacks is one centred box, at most 496px. **U65 b: tiles end at their own
content.** The only gap is below the shorter column at the article's end, where the map shows and the reader grid owns input. Closing a tile reflows only what follows it. **U90 a, U99 b:** on a
desktop the map ends at half the window, or `NG_LIVE_ANSWER_ROOM` above its bottom if that is higher, never under
144px; it reads the window alone, so nothing moves when a question opens. Half of all cards need a scroll for their last
answer (his ruling). **U90 note:** the asking line's text starts on the "Your moves" label's left edge. **U101 b, U103 a:** a position's How it works opens short, a hub on both text sections; Read more opens the rest in place, one way. Each tile's
text is a centred 46ch column, except an article holding a wide table.
The media slot is outside the prose measure. The reader ends above the conditional share cue in the corner;
the account badge lives in the drawer. When the grid's width changes (Explore
opening, a resize) and the article has scrolled above the reader's top, `layoutNow` keeps the text block nearest the
reader's top, in either column, in place; at the arrival the stage holds still. A tile click does nothing; the node band, Moves and question
keep their places; ≤640px keeps its stacked geometry. **U65 note:** game pages omit the duplicate Videos credits
tile; the film remains in the stage above. Videos keeps its index entry; reopened, it shows the film and
focuses its close button.
Reference pages keep their Videos tile and player.

One close icon (D-338): the card's and hand's ghost ✕, on every section's corner. **U131 b2:** a closed part leaves
only its message, 5 s (bold name, Settings link, Undo; press rule in `reader.src.js`); Settings → Articles
(`readerSection.*`, per key) or its Contents row restores it; a one-landing tap keeps its label. Contents floats left, taking no space, hidden at height ≤500px or under 1,350px free
width (U97 b); its rows navigate and dim what is closed, its heading reads role first ("Escaping Loop Choke from Half
Guard"); the Moves tray ends short of it. Arrival centres the node above sections; scrolled prose covers it.

No control turns the article, Map or Feedback off (U114 a: `readerBook`, `landMap`, `landFeedback`
unread). The key shows on the map alone (`_mapAlone`); the win bar yields 12px from Contents. `landFilm/Card/Hand` store
normal visibility; the film follows `readerSection.videos`.
Hidden questions are not built; hidden hands stay dealt and untimed. Card and hand publish once
the landing's article renders (≤800ms, D-351); late Videos or film never move them. The hand starts its Win
chance only after the reader has laid its landing out once (`_readerAwaited`, D-354; 3 s at most). D-338 retired Focus:
`readingFocus`, `readingCard/Hand/Map/Feedback` unread. Restores start no play. References offer Study tools.

Content URLs and links prepare dormant controls (`NG_READING_DEFAULT_ON_CONTENT_URL`).
A move or answer starts play, without a Practice gate, prior clock or miss.
Principle, Learning, System and content-only pages have no seat. Automatic articles never pause
a move; scrolling, selection or prose focus declines the live question and pauses without a
miss. Reading keys, links, minimizing and Escape never start play or discard the
article. See [Reading delivery](Architecture.md#reading-delivery) for source and media ownership.

**A revealed answer can be put back.** `_recallBlock` builds Show / Hide / Review again / Got it
once and `paint()`s the pair the state calls for, so revealing is not destructive: you can cover
the answer and try again before committing to a grade. **Space toggles** the live block — the app
publishes it as `this._recall`, the way `this._mc` carries A/B/C — and refuses one that has left
the screen or is inert behind the pane or video viewer (`_recallLive`). An open pane owns keyboard
shortcuts; exposed landing controls still accept pointers. Grading releases the key. Space goes to a study surface and a
focused mini-row first.

**Answer mode, one switch for every card** (v1.282.0): Auto (nothing stored, never written), Multiple choice
(`mc`), Recall (`classic`); `_cardAsksMc` decides everywhere but checkpoints and the defence drill.
Auto: multiple choice until the question reaches stage 2 in any deck, then front and back for good (the grade's floor). `recallInPlay`, `recallCarry`, `quizOnPages`, `focus`: kept, read by nothing. `renderChallengeCue` only removes a stale cue card. **Win chance explains itself** in the score tooltip (§4).

**Technique navigation** keeps the chosen node's camera (`camFocus`), URL (`_syncUrl`),
focus, flare and card; the roll's seat remains its origin position. `_stagedTech = {idx, side}`
uses the seat role versus `fromRole`. `_runStagedTech` consumes the `_played` latch to commit
an attacking technique through the ordinary pick path. Another commit or `clearOptions`
consumes the latch. Family hubs resolve to their most-connected member. Telemetry remains
`roll_staged {technique}` and `staged_exchange {technique, side}`.

**Every navigation starts a calm journey** (v1.227.0):
URL/reload, Back/Forward, sidebar/Browse/search, article/perspective/list/shared links, orb
clicks and manual restaging. Submission defenders receive their escape hand and generic card;
transitions keep their staged landing. Answering or starting a dormant defense also stays calm.

**Only an opponent catch from another state in the same active journey enables danger.**
`_catchProvenance` captures source and journey before travel; `clearEngagement` invalidates it.
Submission-choice waits preserve it and reject stale callbacks, even after same-seat navigation.
Deferred alias defense cannot create a catch. Live MC mechanics and timing remain unchanged:
`_panicKey` freezes the existing residency-based odds bonus independently of the displayed deck.

The sticky ✕ persists `landCard`; a press on the bare map closes the page. Counts open nothing;
Master the game is the study route. The generic defending card uses `_landCardChrome`, reads the
Defender article, and hydrates its own deck. Hiding the question leaves catch and escapes live.

**Paging browses the current deck.** Horizontal swipes (40px / 700ms), accumulated trackpad
`deltaX` (one page per gesture), outside chevrons and `←`/`→` call `_landPageTo(dir)`. Keys yield to pane History and
drill arrows and refuse `_landHidden()`. Paging replaces only `[data-land-q]`, clamped at the ends.
The per-landing cache restores spent time and re-parents the same shuffle without another RNG draw; answered cards
return graded and disabled. Cold distractors warm through `_landWarmP` (replace-not-clear).
A capture-phase suppressor swallows synthesized clicks after movement >6px. Live defense
uses the same paging controls. Paging resets the native game scroll; Home/End read the question, while focused
article content retains native document keys.

**Every card counts; momentum and evidence once per landing** (v1.221.0). The FIRST card resolved
(answered or timed out) is the landing question: combo and `land_q_answered` (evidence), once. The k-th resolved adds row k of `NG_LAND_ANSWER_STEPS` to `_qMod` (none
past the table) and takes the same hit; a later one emits `land_q_extra {k}`. A timeout takes its
card's wrong step. Skips are free; a card keeps one clock window per landing (`_landResolved`;
`_landAnswers` drives completion). Committing after any answer fires no `land_q_ignored`.

The card **backfills**: `_landBackfill()` re-renders a live card when a late payload lands, but
only one that has never shown a question, on the current position, with a live decision window —
re-mounting an answered question would hand out a second attempt at credit already scored.

The current media card (`.ng-landfilm`) is the film's one host. It shares the game's scrollport and
moves between game and article slots (see Reading delivery). Its ghost ✕ (`data-film-close`) hides
while a clip expands. With columns the question sits left, the film right (U104, U108 a). With no video it keeps one
clip's size, no ✕, and asks for one through Feedback (`kind: "video"`, U109 b). Its reel has no scrollbar, earned fades (`_syncEdgeFade`) and
`data-film-prev/next` chevrons toward hidden clips; each press glides one clip (`_filmPage`).
**Technique films** come from their own `perspectives.{attacker,defender}.clips`; the node's fixed
half selects them on reader/link arrivals and live catches. `renderLandCard` assigns `_landIdx`
before selection. Missing or unauthored defender clips show no reel and never borrow another half's
content. Position clips use the half-local array followed by explicitly tagged hub clips,
deduplicated by video ID.
**Recognition comes first, everywhere** (v1.132.2): the emitter's `_hard_clip` bridge
makes every display answer one-line-comparable (word-boundary ≤150 + ellipsis, full text in `d`),
so every deck in the corpus builds a real MC. The recall block survives only as a last-resort safety net (a deliberately-opened card
is never chrome-only) with no live trigger in this corpus; authored `answer_line` (Phase B)
remains the quality upgrade over truncation. Dealt, lit names (`_planNames`, v1.275.0)
clear every name, control, edge, orb (acted-on may cross an orb); claims: flight or position,
pointer, acted-on, kept, row, trail. Pointer's label mirrors once, may trim.

**Three options, and the trap is always one of them** (v1.148.0). `MC_DISTRACTORS = 2`
(`app.src.jsx`, mirrored in `scripts/audit_mc_viability.py`) is the one seam, read by `_mcBlock`
AND `_warmMcPool`'s dry pass. The ask now equals the recall floor, so a block is exactly three
options or it is not an MC block. **Selection order is load-bearing:** the corpus is uniformly 2
`plausible` + 1 `trap`, so the pooler takes the TRAP FIRST — consulting `plausible` first leaves
the trap tier unreachable corpus-wide with every gate still green — then rotates which plausible
fills the last slot. Display order is still the `…-mc-shuffle` shuffle. Pinned by
`mc-oneline.spec.ts`; full story in the archive.

### Choosing a move and watching its video

v1.231.0: **Your move** replaces Inspect
and its option sheet. A title sits above the first clip
only if it has `front: true` in the move's own role. Otherwise the media region stays empty.
Escape choices never borrow destination footage.

The 176px card commits once anywhere except its centered 44px **play circle**, which opens
the theater without committing and plays at once (VID1: "not wait for me to press play
a second time"). D-318 removes the Choose/Read footer. Digits
1–9 sit inside the title's category shape: diamond transition, triangle submission, circle
position. Current-node cards use the shape without a digit. Move / Works / Submit / Escape %
and Win % keep their meaning. A digit commits a card in view; drags and Shift do nothing.
Hidden hands, text entry, reading, a viewer and the visible quiz retain keyboard priority.
Threat cards can offer eligible playback but cannot execute.

Opening a video marks the hand touched, declines its question and pauses it without
reordering. Closing restores focus and pause state. Close directly precedes the player:
Shift+Tab leaves the cross-origin iframe for Close. Tab stays within the dialog.

The owner dropped the Inspect/JIT drill on 2026-10-15 (question 6), including its RNG tags,
warm-up latch and styles. Landing, node and session decks retain `_mcAnswer`,
`gradeRecall` and `refreshOptionOdds`. Playback (since VID1, the opening press) earns the
once-per-technique film-look modifier. Legacy `sheet_opened` evidence and saved
challenge keys remain, with new action copy. Cards retain Suggested / Recommended, pending
and stale states.

After commit, the live hand is cleared and a non-actionable copy of the chosen card remains,
exactly where the card was (the row's padding, i.e. the open pane, comes off its offset), escapes
included (v1.218.1). Its face rises 1/12 of its
height and settles (`_placeOnTable`, 0.44 s, none under reduced motion); its holder never moves.
The execution handoff retains the measured row position and game height through its result;
the same dock supplies fixed-layout callers. Resizing or reading releases the reservation.
It keeps the displayed odds and shows Executing, then the actual Landed, Failed or Countered
result. Submission entry shows Entering and remains deterministic; it does not acquire a roll
or a new interpretation of its printed odds. The existing sweep lasts **1.08 seconds** and
uses the same probability and conditional outcome draws. Its band and needle use the drawn
orb coordinate, and its progress pauses with its verdict timer.

Execution owns the announcer and frames the whole painted pair/name in free 2-D space,
retaining above-card bounds where that band exists and the clicked rectangle within 2px.
Reduced motion snaps the camera; pan, pinch, wheel or a focus lease releases it. Arrival,
opponent handoff, round end, restaging and teardown clear card/announcer ownership; replay
borrows the announcer. `tests/roll_execution.test.mjs` pins source behavior;
`e2e/journeys/roll-execution.spec.ts` measures real input and painted clearance in a browser.

### Hidden moves (v1.255.0, owner U115 b + U116)

"Hide moves until I look" (Rolling settings, `hideMoves`, off by default) deals every card — yours,
threats, escapes — with its **name and film face down**; Works % and Win % stay, and the map names
no dealt move until its card is up. Hiding is CSS on `data-hide`: the card's DOM and text never change.
A hover stands the card out and turns it up at once (a transform, none under reduced motion); on
touch a first tap turns it up, a second plays. The word by "Your moves" (Hidden/Shown)
flips it; keys 1–9 play blind; the stand-in is always face up; a peek touches the hand. The film button
animates on its own hover only. Face up, an unknown move asks "Did you get it?" (Yes only); a known
move that is due asks "Still got it?" (Yes / No); a known move not due
stays face up (v1.266.0). `moves[state][move] = [due, ivl, last, ok]` (state `<site ordinal>/<role>`,
an escape `e` + qhash(label)) rides the blob beside `srs`, never inside `stage` or `srs`, and merges
by `srs`'s rule (`ngProgressMergeMoves`). `ok = 1` (the last answer a Yes) is a known move.
Pinned by `e2e/journeys/hidden-moves.spec.ts`.

**What a known move is worth (v1.256.0, U124 a, U122 a).** As much as a learned deck: +0.15 on its
technique deck, and 0.15 × the share of its seat's dealt moves known on the seat's deck, under one
0.15 cap with the flashcards: one count per deck (`_knowCount`), and the card (`mastery`) and the
worker (`_knowledgePrep`) apply the law's own function to it, so they read one double; a No takes it
back. Practice and weak spots keep the flashcard-only figure (`_flashMastery`); with a comparison in
hand, a deck the moves fill keeps its weak-spots place (`oddsFull`). A known move's
orb wears a gold line outside; a move whose own deck is learned, gold inside with its own colour as
the border, from rs 2.4 px (`NG_MAP_MARKS`, `_answered`). A card's seal (`_sealCard`): ring = a Yes,
disc = deck learned, both = the disc in the ring.
"Moves known N of M" sits under Mastered. A threat's Yes files under the opponent's seat; an escape
gets the seal, no odds. Pinned by `e2e/journeys/moves-mastery.spec.ts`, `tests/moves_account_safety.test.mjs`.

### The current node's media card

`_landFilmEl` has a fixed title, role and **Win %** footer, no execute percentage, and one
full clip plus a 10% peek. Curated order wins over duration. Multi-clip frames are about
241px high at 400px wide and 220px at 358px; `currentFilmHeight()` measures the actual height.
Beside the practice card it takes 1152px of free pane and no collapsed hint (`filmLayout`); below that it fills the reading column, 680px at most.
At 390px, 358px media sits 12px above a 286px practice face (viewport minus 104px).
The 44px deck arrows remain outside the face. Sections owns the slot; the media observer
calls `reader.layout()` only after a measured height change and never resizes the host itself.

The footer consumes chrome's `currentWinView()` snapshot as `{text, stale, handId}`. It preserves
the formatted percent, certified range or dash verbatim, adding only stale styling, an ellipsis
and accessible “updating” wording. The map and current card never calculate separate values.
The Win label and value align to the right edge on both card types (U8 / D-338). Posters reset
the article image margin and keep their crop centered; an explicit choice-grid track prevents
intrinsic image dimensions from overflowing the frame. The shared player fills its frame
without an iframe border. Single-video and multi-video cards use the same image rule.

Sections owns the normal game slot, `[data-reader-media-slot]` and the one `place(target)` move.
Videos owns contents; the theater plays them (VID1).
Collapse hides the section without destroying its host. Reopening never autoplays.
Only closing a clip or changing node/role destroys it. `reading-media-placement.spec.ts` pins the
shared ownership contract; `video-cards.spec.ts` pins the contents and real input.

**The theater** (VIDEO1; since VID1 every video: the current card's, a move's, a reference or Principle
clip, Resume). A press loads YouTube, asking it to play; on `onAutoplayBlocked` it plays
muted (YouTube's unmute shows) and fires `video_autoplay_muted`. `_openFilmTheater` portals only the player rectangle into a modal `<dialog>`; the card keeps
its place. The rectangle zooms from there over 360ms, or appears at once under reduced motion, to 95% of
the viewport's width, capped at 95% of its height, over a 60% black backdrop. Close, the dim and Escape
destroy the player and return focus to Play; Escape inside the iframe stays the provider's. Until the zoom settles neither
the player nor the dim takes a press: a quick second press cannot take Escape or close the video (VID1-R1). The modal
and `_graphInputOn` keep input off the map, and reward notices wait for it (D-326). A blocked script
shows the YouTube link and fires `video_load_failed`; a later Play retries. No video enters a
question or plays in place (VID1: "show the video only on top of everything, and dim the rest").

### The commit hands the camera to the roll (v1.135.1)

`userActiveNow()` (4 game-seconds since `lastInteract`) is the ONE condition that suppresses the
follow-cam — and the pick's own click wrote it, so the camera stood still while the pulse left.
`enterAttempt` ages the latch out and releases any focus lease: committing is the ownership
doctrine's "asking to go somewhere else is a decision" case. Execution framing then owns the
technique and result until handoff or a deliberate camera gesture. The previous follow-cam
regression remains covered by `roll-card.spec.ts`; the execution cases live in
`roll-execution.spec.ts`.

### The panic drill is multiple choice (v1.135.0)

The shared defending card uses `_mcBlock` on surface `"panic"` (`data-panic-mc-opt`, RNG tags
`panic-mc-pick`/`panic-mc-shuffle`), preserving its knowledge/telemetry identity. Defense always uses MC despite the in-play recall preference.
Correct answers pump escape odds and deal the next card; wrong answers reveal without a boost
and break momentum. Expiry reveals a miss. Reveal/Got-it is the cold-pool fallback, with one
warm-upgrade attempt per deck. Seeing the answer permanently prevents that upgrade, even
after Space hides it or paging brings it back. The meter is 165×7px.

**Danger animation**, beside Answer time in Rolling, uses permanent boolean `dangerAnimation`
(default `true`). Off removes pulsing edges and card warnings, retaining static catch status,
countdown and mechanics. Reduced motion also suppresses frame-driven glow without changing
the saved key. Pressure, settings, progress receipts and a cached motion-query change listener
synchronize visuals only when the effective state changes; frame ticks still drive the clock.
U36: a catch starts with one full-strength double beat in 1 second, then one
softer double beat every 30 seconds (peaks .4 and .296 opacity). The question clock cannot
accelerate it. Reduced motion keeps a static .144-opacity cue. Sound/volume still govern
caught and expiry cues; no heartbeat audio loops.

### The pair label (v1.135.0; compact qualified stack v1.173.2)

The pair label group anchors at the pair MIDLINE — "the name never moves". A role word adjacent to
the headline **rides its orb**: `subY = min(nameY − clearance, orbY + 4)` above (mirrored below), so
a wide split binds TOP to the blue orb it names instead of the red bottom orb. One exception keeps
a qualified lower label legible: `from …` and DEFENDING/ESCAPING are adjacent subtitle rows, one
`NG_LABEL_LEAD` apart, rather than letting the lower role chase its orb and open a large hole in the
stack. At merge scale `richLabel` preserves the same short headline plus qualifier row; zoom never
recomposes `from …` into the title. Geometry is published through `_lastPairLabel` and
`_lastRichLabel`; the pair behavior is pinned by `dual-pair.spec.ts` and `graph-naming.spec.ts`.

### The turn-based shell

A move needs an explicit commit. There is no transport or Space-to-pause control; live history
rows have no pause button. `setPaused` controls internal motion: staging pauses, committing
unpauses, and an open pane freezes travel.

One press on empty sky closes the page whole: the card is declined freely, a played roll is
archived, the tray cleared, the article and Contents hidden (not a page; U123), and you roam
centred where you stood (`_enterRoam`, `roam_entered`); the address becomes the root's, pushed, so Back
restores the page. A node click stages fresh; the layer ✕ handles persist through `setLayer`.

A staged technique's own option gets the action accent and commit verb ("Finish it" for a
submission, "Execute" otherwise), with its deal position preserved (`_highlightStagedCard`).
Commit executes in place with pulse path `[tech, tech]`; the pair label names the action.
Arriving on or clicking the defending orb opens the generic defending card and escape hand
calmly. Only an in-roll opponent catch enables the vignette and defensive question clock. The meter reads Win (blue) left and
Lose (red) right, mirroring `adv.cur`; category tracking is .05em so SUBMISSION fits.

### The hand

`optionsFor` deals **every legal move** — origin-filtered (or a `deal_here` listing, wire `alsoFrom`) and role-filtered, uncapped — ranked by
EDGE, then sorted ONCE by Win chance (§4). The order is otherwise **frozen at deal time**: `ord` and `ordOdds` are stamped once, and `_cmpDealt`
compares only stamped values (EDGE desc → odds desc → attempt% desc → name asc, unvalued last and
never as 0). A study grade must move the printed numbers and must never re-sort a tray the
player is already reaching into.

Choice cards show a direct title, approved video, immediate chance and Win chance; the shortcut
sits inside the same category shape used on the map. A threat card's colour is your win chance.

U47 d + U52 b: a landing, attempt or catch arrives **asking** — no card at all, only its question as a
quiet line **immediately after the Your moves row** (`_landAsk`, `[data-land-ask]`; on a stacked
phone stage the Videos card now follows the question), with **Answer for Points** inline at its
end. No container, fill or border; a soft text shadow keeps it legible over the map. `_fitAskLine`
trims the question with an ellipsis, never the link, to one line (two on a tall phone), so a 390×631
phone shows both at arrival. Its text sits one `--section-gap` under the cards at every width; with
1024px of free pane it is a hint inside the choices row's bottom band and takes no row of its own,
the panic drill included. The card's answers are built but inert, so no key, click or
paging gesture acts on them, letters a/b/c included, and no clock runs. Its ✕ hides Questions;
an open card's ✕ folds to it (U136). Answer for Points (Tab + Enter too), or a tap on the question, calls
`_landReveal`: the card opens in place as today's card (multiple choice, or the recall flashcard)
for the rest of that landing; paging and backfill keep it shown, each card keeps its own window.
A take-up moves nothing above the card: the line keeps the deck's step (only its width differs) and the
reader lays out at once, so the answers paint first at their final rect (D-351). After one take-up, later landings show the full card directly (`NG_LAND_ASK_MEMORY`, "session":
this browser tab), and a landing rendered while the pane is open (Study, Challenges, Last rolls,
Explore) is always the full card. Study keeps its own arrows: ↑/↓ the node (lesson, roll,
technique), ←/→ the card. In a roll the take-up starts the question clock; a reading (URL) arrival
stays dormant "as it already works" — the answer starts play. For 500 ms after a take-up, clicks
on land/panic answers are ignored (`NG_LAND_TAP_GUARD_MS`). Each take-up emits `land_q_taken_up`
(funnel side mark `question_taken_up`). An asking question is pending: committing past
it emits `land_q_ignored`, and an article link, Learn, the pane, ✕ or a background tap decline it
(`land_q_declined`); a wheel or touch scroll never does, nor one reaching a taken-up card's hidden answer.
Phone catch answers use 5px top/bottom padding instead of 9px.
D-433 (D-370 adapted to U35, 2026-10-26): the live phone catch puts the question before
the same native Moves row. The asking question, its Answer for Points and every shown answer
must be hit-testable without scrolling or an automatic scroll writer, at 390×844 and 390×631. The live band
is 144px on the taller phone and 80px below 700px viewport height; it holds through the
pick and returns to the normal 186px at the result. Account, typography and target sizes
stay unchanged. Moves may require user scrolling; they remain separate and untimed.

Standing owner rule: question cards, MC and flashcards contain no technique video, poster,
Watch control or next-video step. Video belongs to the video card or Videos section. The
catch covers only its question; native Moves remain separate and untimed. U37: there is no
next-step overlay inside a video player.

The clock times the QUESTION, never the hand (v1.133.0). `decisionSec` (the "Answer time" slider, 5–15s, flat) arms when the player presses **Answer for Points**
(`_armLandClock`) — or, for a card that arrives already shown (after one take-up in this tab, U52 b), on arrival
once the player has engaged; with the pane open (study) it does not run (`_clockGate`: `!deckShown`) — and drains a 3px bar on the card's top edge (neutral, red at ≤3s, "Answer
3…2…1" in the announcer). Expiry (`_expireLandQ`) reveals the answer as a MISS — correct option
highlighted, a failed SRS review, −4% and momentum broken (a later card: its smaller step) — and
the hand stays
live: the player still picks, untimed. Committing past an open question is a FREE SKIP, and so is
anything that puts the question away — the ✕, a background tap, the pane, the video viewer or its card leaving view — all
DECLINE it (`land_q_declined`, mapped to the same funnel side-mark; momentum untouched). The
penalty exists only for letting it expire while it faces you. **The question clock never
pauses** (v1.134.0) — it drains on the real game frame,
staged boards and internal pauses included — **but it never STARTS before the player does**
(v1.137.0): no
window arms until the player presses Answer for Points (or taps the question; a card shown on arrival
after an opt-in needs only engagement) and the card is visible; engagement alone (click, keypress or graph hover) cannot take the question up. An early arm parks in
`_cwArm` (a FLAG — the bar element resolves at arm time, because the card can re-render
between park and engagement) and fires the moment both hold. Brand-new visitors
(`_returningVisitor()` false) get a 1.5× grace window; returning players keep full pressure; the last three seconds pulse the card itself
(`ng-clock-hot` — a MARKER class since v1.135.1: the pulse is frame-driven border/box-shadow
writes in `_tickDecision`, because a CSS animation on the card replayed its entry animation and
flashed; the disarm eases both the glow and the clock bar off through one-shot transitions,
never a snap). **Expiry spends the block** (v1.135.0): the miss is taken once — −4%, combo
break, one failed SRS review, answer revealed — and the revealed buttons are inert
(`truth.spent`, the closure's own door); a late click grades nothing, charges nothing, emits
nothing. After ANY resolution — graded or
expired — the buttons still TALK: a clicked wrong answer takes the red mark (the previous
exploratory red lets go), the green never moves, and none of it emits a beat or touches a
ledger (`explore` in `_mcBlock`). A landing that asks nothing has no clock at all. The option cards' bottom bars are static — nothing on the hand drains. Deck warm-up takes the hand's first `NG_PREFETCH_CAP` cards

The tray scrolls by wheel (larger of `deltaX`/`deltaY`) and by mouse drag (mouse only — touch is
the platform's job). A drag
that moved more than a few pixels suppresses the click, or every drag ending over a card would
commit that move. One rAF owns `scrollLeft`: `_trayStop()` is called by a new grab, by `tweenScroll`
and by `clearOptions`.

### Resolution

`resolve()` decides success or miss on `moveChance`, then `drawOutcome(act, branch)` restricts the
authored table to that branch and renormalises **inside** it — exactly the conditional the authored
weights state. Exactly one `rng("outcome")` draw per resolution. Omitting `branch` (the opponent's
destination draw) uses the whole table.

`momentumSkew()` scales counter rows down inside the miss branch, so "too fast to capitalise" reads
as written.

**Initiative is asymmetric, and it is the shipped rule.** A success returns to `enterLand(false)` —
you move again. A miss that moves you costs a ply and hands over the turn; a miss that leaves you
in place costs nothing. `opponentDefend` always ends by handing the board back, so the opponent
never keeps initiative.

**Hesitating costs nothing but the question.** Expiry is a missed answer, never a lost turn.

### The announcer

One slot, stamped owners. **The landing question's outcomes are not in it** (v1.218.0, owner: the
toast was distracting and "−4%" read as "wait, what?"). They land on the cards (`_outcome`): each
"Your options" card whose printed chance moves takes a hit — red flash and recoil for a cost, green
glint for a gain — and the REAL before/after delta pops off its number with the card's own word for
it, "−4% move" (`_cardHit`, hooked in
`paintChoiceValues`, so a card that does not move takes nothing; threat odds never move, so threats
never take one). The cause is named once, rising from the measured "Your options" label ("too
slow", "missed", "that one hurts", "correct"; a broken streak stacks "×N momentum lost"), with one
polite aria-live sentence. Wall-clock CSS, `pointer-events:none`, z 16; reduced motion keeps the
flash and the number change only. **One subject per label**: the announcer names
**who is initiating** ("You go for" /
"Opponent goes for"), and the graph verb names **your posture** toward that move. They can never
contradict because they answer different questions. Whoever writes the slot owns its lifetime —
`_tickDecision` stamps `_evCountdown` when it writes the countdown, every other `setEvent` releases
the stamp, and `clearOptions` drops the line only if the stamp still stands.

---

## 4. Win chance — the number on every card

**Win chance** is the chance you win this roll if you take this move and then keep choosing the
best moves, against the game's own opponent, counting what you have studied: an MDP solved in a
deferred worker (`game-model.worker.js`; mechanics under `static/neural/mdp/`) over the LIVE rules —
seats, gi/no-gi, move counter, momentum, sharpness, question penalty, belt verdict, `opponentDefend`. Objective `max-win/min-loss/min-nontermination`. Practice moves odds and forward
value through ONE module (`knowledge-profile.src.js`), so a correct answer moves the numbers.

- **Card**: equal score columns under small labels **Move % / Works % / Submit % / Escape %** and
  **Win %**, with whole-number values and no repeated percent sign. Certified intervals and honest
  endpoint qualifiers stay intact. A stale value reads “52…” and is announced “…, updating”. A
  submission entry prints **Works**, the follow-up finish chance, never the certain step's
  100%. The best card is **Suggested** (certified) or **Recommended** (exact).
  The tooltip keeps the engine's decomposition
  `P(lands)·[win | lands] + P(misses)·[win | misses]`; a non-reconciling split is dropped.
- **Order**: dealt by EDGE, **sorted once** by Win chance when every card has one unless touched
  (`_handTouched`; not the word or Retry), never again; ties keep dealt order. Then
  "Sorted by win chance", or that sort offered.
- **Threat cards**: YOUR win chance if the opponent tries that move now (threat probes,
  `threatIds`; on your submission, their escapes), most dangerous first. Defending: V(s).
- **Current Win**: the map and current media footer consume chrome's `currentWinView()`
  (`{text, stale, handId}`), published after the existing all-values gate. No second solve or
  formatter supplies the footer. Between decisions the shared view names its stale state.
- **"—"** keeps the move playable: pending, failed, or over admission (40k states, 400k branches,
  10 s build, 15 s solve). Values follow the first hand.

EDGE (`cal.ev`) is no longer printed: it is the dealt order, FLOW's feature and the opponent's
tie-break. The wire
ships one block (`evLam = [2]`); **"Winning vs not losing" is retired** (owner) and the stored
`lossAversion` key is never read (CLAUDE.md §6.6).

**Where the roll starts** is a user setting (Settings → Rolling, above Uniform; v1.165.0, third
pill unlocked v1.166.0): Standing · Anywhere (default — the historical draw: first-impression
bias, then uniform) · **My weak spots** — each roll opens on a spot FLOW says your game leaks
from, where a spot is a **position + seat pair, never a position alone** (owner, 2026-09-02).
`_weakStates` maps each `weakSpots().ranked` deck — the SAME list the pane's "N weak spots"
prints, never a second ranking — to `(posId, role)`: a position deck by its key's own suffix, a
technique deck by `fromPositionId` + `fromRole` with a `|Defender` deck flipping the seat. It
keeps the `leaking` tier (widened to the top 8 mapped rows when that tier maps fewer than 3),
dedupes on `posId + "/" + role` so two cracks in one state do not double its weight, and
publishes the window as `_lastWeakWindow` for the specs. `_weakStart` then takes ONE
`rng("start-pos")` draw, inverse-CDF weighted by FLOW gain — the biggest leak opens most often,
never every time — and `startRoll` overrides `playerRole` with the spot's own seat (the role draw
is still consumed, so draw counts are identical in every mode). `startFrom()` is the one reader;
`startRoll` consults it after the `rigStart` rail and before the first-impression branch, still
consuming ONE `start-pos` value per roll. An empty window (no ranking, or nothing maps into the
playable pool) and a wire with no playable standing-position both fall back to the ordinary draw
and emit `start_from_fallback {want, have}`. The Settings note under "My weak spots" names the
live spot — the crack, its seat, and where the roll opens — from the same window, and the opening
toast reads "Your weak spot: &lt;crack&gt;". Pinned by `e2e/journeys/start-from.spec.ts`
(10 journeys).

**Honesty.** EDGE describes the corpus's opponent: `opponentDefend` never reads
`attemptProbability` (from standing, no-gi, P(I finish) 0.35 vs the corpus's 0.72;
`scripts/semantics/app_game.py`). Win chance plays `opponentDefend` itself: a model probability
under authored rates, not validated on real rolls.

---

## 4b. FLOW — what a DECK is worth (v1.138.0)

**`GAIN(deck) = V₀(you, that deck mastered) − V₀(you, now)`** ranks weak spots, the daily
dose and study queue. EDGE prices a move; FLOW evaluates the played policy π, not EDGE's
argmax policy. Kernel: `neural/src/flow.src.js`; reference: `scripts/solve_flow.py`
(`npm run validate:flow`).

The kernel uses the ruleset's hands (`cal.ev` / `cal.evGi`), rates and outcomes, renormalised
per state. Start: uniform for Anywhere/My weak spots, both Standing seats otherwise.
An adjoint sweep estimates derivatives; the displayed shortlist is re-solved exactly.
Negative gain is a backfiring class. Tiers share current recoverable value; mastered decks
score zero. Personalisation shrinks to the prior (`pseudo_count = 8`); `resolve()` records
per-browser G-Counters. Game Knowledge weights attackers, defenders and positions.

History: [archive](Changelog-Archive.md), v1.138.0, v1.145.13, v1.209.0.

## 5. The pair

Visual glossary; game states: GraphSemantics §12.

| Term | Meaning |
|---|---|
| **Site** | Named position/technique at one ground point; exchange, joint node or visual hub. |
| **Pair** | Its two perspectives; also dual pair, twins or sides. |
| **Half / member / role-node** | Runtime node with fixed role, base colour and deck; role-node is the model term. No half-circle implied. |
| **Seat** | Contextual position role (`playerRole`), resolved through `fromRole` for a technique choice. |
| **Performer / opponent** | Performer attempts; defender receives; either may be on top. Opponent is player-relative. |
| **Representative / partner** | `rep` is top/attacker; `pi` joins its bottom/defender partner. No strength ordering implied. |
| **Upper / lower** | Rep above, partner below with depth shade `colU`. `seatWord`'s “primary” means rep. |
| **Hub** | Qualify: edgeless `graph.json` content aggregator, collapsed layout input, or zoomed-out site orb. |
| **Orb / glyph** | Rendered half/site: circle = position, diamond = transition, triangle = submission. |
| **Pole / base strength** | `n.dom`: own `s[si]` when present, else title heuristic `dominance()`. Positive blue, negative red, zero grey; fixed strength, not live Win chance or knowledge. `n.col = domColor(n.dom)` remains the base. |
| **Mastery** | `deckMastery`: mean `min(stage,3)/3` over cards, not P3 bonus `mastery(key)`. Gold is knowledge. |
| **Site mix** | Equal pigment weights from both halves, regardless of deck size, degree or rep. |

| Category | Rep role / deck suffix | Partner role / deck suffix | Existing pair words |
|---|---|---|---|
| Position | top / Top | bottom / Bottom | TOP / BOTTOM |
| Transition | attacker / Attacker | defender / Defender | ATTEMPTING / DEFENDING |
| Submission | attacker / Attacker | defender / Defender | FINISHING / ESCAPING |

Role fixes perspective, not pole. `seatWord` owns pair copy; travel words name posture.
Chooser/article wording is unchanged.
Merged = one orb (`kLOD=0`); mitosis = separation (`0<kLOD<1`); split = two (`kLOD=1`).

`_deriveDualPairs` runs at ingest. Rep keeps hub id/ordinal/URL; partner adds `/Bottom` or
`/Defender`, no ordinal. Kind-1 edges re-key to members; `rSite` recovers radius. Kind-2
`adj` shares site techniques (ties/order may differ); never role-split it. `deg` is geometry,
`siteDeg` the site. Both halves retain `cal.ev`. `?dual=legacy` is retired; only test rail
`noPairs` keeps the control.

**Strength/coverage register.** Recompute:
`npm run regenerate:neural && node tests/artifacts/mastery_gold_survey.mjs`.
v1.225.2 exceptions: **empty**. All 2,896 halves / 1,448 sites have strength and decks;
no unresolved/duplicate keys. The survey names missing halves/keys.

| Category | With deck | Without | Cards |
|---|---:|---:|---:|
| Positions | 266 | 0 | 2,608 |
| Transitions | 2,050 | 0 | 14,547 |
| Submissions | 580 | 0 | 4,606 |
| Total | 2,896 | 0 | 21,761 |

The survey's visible position/transition/submission halves: gi 242/2,050/580, no-gi 220/1,872/510.
All have decks and shared knowledge. Resolved heuristic entries:

| Former attacker entry | Former defender entry |
|---|---|
| Fireman's Carry — Attacker | Fireman's Carry — Defender |
| Counter Entry to Opponent's Leg — Attacker | Counter Entry to Opponent's Leg — Defender |
| 100% Sweep — Attacker | 100% Sweep — Defender |

All now use strength; no application allowlist.

**Mastery gold (switch retired v1.280.0).** **Turn what you know gold** left Settings; the key
`masteryGold` stays stored and synced and nothing reads it for paint. Knowledge shows as the marks
(`NG_MAP_MARKS`, above). `_answered` keys the half's own deck:
`ngWireDeckName(node) + "|" + capitalized(node.role)`, never the played seat; manifest counts work unhydrated.

`mastery-gold.src.js` keeps the overview's site mix (`NG_MIX_SITES_BY_DEFAULT = true`): sites average
the halves' grey/blue/red weights, never final RGB; halves keep `n.col`/`n.colU`; focus and rest keep
`myColor`, a previous-roll replay included. `kLOD` blends the site mix to the halves. Opposite
technique poles share purple-grey. It warms after the first playable hand paints (idle, 1s
deadline); base paint holds until then. DOM glyphs, labels and advantage chrome never read it.

`tests/mastery_gold.test.mjs` pins the mix (purple band, continuity) and that the stored key changes
nothing; journeys pin the row's absence, draw, reload and default boot bytes.

**Labels.** `pairGroup` pins name/qualifier at the midline; roles ride their halves except
qualified lower roles join the subtitle stack. `richLabel` retains name/qualifier at merge;
`graphName` never bakes in role.

---

## 6. Camera

`rollCamTarget(f, moving)` is the single seam for framing. Vertically it centres the node's **label**
in the visible graph rect (`_viewRect`: beside the pane, below the announcer, above the highest
showing row; `frameNodes` fits into the same rect) — measured, never a constant, and before a
landing's rows mount it frames into the band they will leave.

The camera has velocity (v1.219.0, `_camStep`): a new destination is an eased flight (zooming
out for a long pan), tracking is a damped spring, and a row that mounts unannounced is cleared
within 0.35 s, never in one frame.
Horizontally it parks the node at ~44% of the width on desktop, because a name runs left-to-right
*from* its node; on a phone it centres the **orb + label block**, with `NG_LABEL_LEFT_MIN` as a floor
on the drawn silhouette.

**The opening and every staged restart are directed** (v1.237.0, owner U50 d, "S2 · Z2"; `_openingPose`,
`NG_CAM_OPEN_*`; clock x0.4 at OPEN1). One log-width zoom runs from the first frame to the landing (pick at 1.3
s, landing pick + 2.4 s) and touches down at rest. The named node holds until the reader section mounts (pick +
0.8 s), then rises into the band on `cubic-bezier(.4,0,.2,1)` over 0.8 s, the board riding a fixed distance
below it. **The name is one text** (`_arriveName`): the map's label, drawn from the pick where the heading's
name stands (centred, its size) and carried on the rise to its place by the orbs; the kicker fades with the
rise. The board's state is on the app wrap (`data-ng-open`, `NG_CAM_OPEN_CSS`), its two values stamped (not
inherited) on the parts that read them, so adoption restyles a row at once; below 10% opacity the rows are
hidden, so take no tap, and the Win chance is asked again the frame they show. A restart first breathes out
while the old board fades, its article held; the board waits for a long breath out. Reduced motion snaps twice,
the name never travelling; a pan, pinch or drag hands the camera over at once, and it stays the player's until
their next move, navigation or roll. A pause or a lease ends the arrival without taking the camera; every exit
leaves the label at rest. Pinned by `e2e/journeys/opening-camera.spec.ts` and `tests/camera_opening.test.mjs`.

A focus flight takes a **lease** (`holdCamera`, ~7s). While it is live every automatic retarget
yields; a real pan, pinch or wheel releases it, as do the user's own "go somewhere else" paths. The
lease expires on its own.

`camFocus` is `pairMid` — the drawn midpoint of the two members — so a swap between halves moves the
camera not at all.

The arrival is the event: `flare(idx, amp)` blooms where the roll **stops**, and `REST_GLOW` is the
resting presence that the bloom decays into, so there is no cliff and no stale state. Nothing is
drawn inside a node at any zoom; zoom changes how many nodes you can see, never what one says.

---

## 7. The pane

One pane, anchored left, 360px: **the drawer** (v1.242.0, owner A5 / E1 / T-b), opened by one
drawer icon with no label (an amber dot while reviews are owed). It is ONE list, in the owner's
order: Search, **Explore** (an expandable list: Positions, Transitions, Submissions, Systems,
Principles, Learning — the category folds below), **Master the game** (U60 b: no Train header; the Path row left in
v1.287.0), **Your lists**, **Last rolls**, and the **badge** at the foot, which shows today ("Today: 12
of 20 cards · 2 rolls"; the day's rolls persist as `rollDays`) before it is opened and opens a short menu (Settings,
Feedback, sign in/out; Terms · Privacy · GitHub small). Master the game is a list (L1):
a button, then the places you have been to, each opening the session (§8); "Belt lessons"
holds the corridor. Last rolls: the roll history. The brand leads back.
The view ids are `explore` · `history`; a request for `challenges` (or `collection`) opens Master the game
(`openCorridor`), and a stored `challenges` lands on the list, not written back. A lit page fades the rest of the
map to 20%, easing on the wall clock. The icon stays reachable during a catch (U16 b, U66 a);
opening the drawer pauses the roll through the same pane law.

Desktop opening, "/" and the search icon by it (`openSearchPane`, phones too) focus Search. Cold index arrivals
preserve Practice focus; closing returns focus to the opener (`challenges-ui.spec.ts`).

Master the game's corridor emits `challenges_opened` (the White objective "Open Challenges") once per open drawer, on
its first visible draw; a hidden render neither emits nor consumes it (`path-visit-telemetry.spec.ts`).

U61 c leaves About out. U67 a provides one **Feedback** form: one text box, optional
**Technique request**, and checked **about: <current page>** context. General feedback emits
`neural_issue_reported`; requests emit `neural_technique_requested`. Both retain `text` (≤500),
`node` (null when unchecked), `signed_in`, `app_version` and the existing `track()` variant.
Empty Send leaves the form open and captures nothing (`feedback-modal.spec.ts`).

The card, videos, article and camera shift beside the pane with the choices. The article fits
the free width; game-control overlap paints beneath the pane. Phones retain the overlay drawer, and short landscape
retains its two columns. Closing restores the layout without resetting the card or reading position.

**Pane law: the pane is manual-only.** Nothing in the roll loop opens or closes it. **Open = the
game stops. Close = the game resumes, but only if the pane is what stopped it** — one latch
(`_paneAutoPaused`) for the whole pane, taken in `applyDeckVisibility` rather than `setDeckOpen`,
because several study entry points assign `deckOpen` directly. A hand-paused roll stays paused.
Closing Settings through its backdrop keeps the pause while the drawer is open, including during a catch.
The catch-time drawer icon also owns its wheel input, so scrolling over it cannot zoom the map.

Every pauser owns its own latch — `_paneAutoPaused`, `_replayAutoPaused` — so releasing gives back only the pause you took, transferring it to any
still-open pane or replay. Reading holds play until a move or landing-card answer.

On a phone the pane is an 88vw drawer and **is** the screen, so closing it is how you look at the
graph: a list focus survives a mobile close, and closing it during a replay hands the clock to the
film rather than resuming.

**A left swipe closes the drawer** (v1.242.0). The tab pager (v1.147.0, v1.151.1) went with the
tabs; a horizontal-dominant touch drag toward the left edge closes the drawer instead, a vertical drag
belongs to the scroller, a drag begun inside a horizontal scroller is that scroller's, and a second
finger makes it a pinch. A study surface keeps the gesture: the full-screen deck pages its cards with
it, and an inline deck, a Practice session or a cold study ignores it, so a swipe never closes the
drawer on a session it would throw away (`_paneStudyActive`). A swipe is never a tap: a capture-phase
suppressor eats the click the browser synthesises at the end of one.

**Explore** starts open; its six category sections start collapsed. Every fold persists in
`exploreOpenSections`, including `Your lists` (absent means closed). Search (`searchRank`) precedes sections. Your lists follows Path with the shared three-rung indent. Opening the drawer
requests Systems and Concepts indexes, deferred until Explore. `_revealLists` opens Your lists
for the session, without persisting its fold, when making, adding, restoring or lighting a shared
class through arrival or its cue. Systems have counted topic branches and indented leaves.
Topic folds start collapsed, remain independent, and survive detail/back and section folds for
the session.

**A page-shaped entry (Principle · Learning · System) opens as a READ.** The deferred index
(`concepts.json`, `systems-index.json`) carries the card and the ids it lights; the body rides the
on-demand chunk a node dossier already uses, keyed `<Name>|Principle|Learning|System`, drawn by ONE
renderer — `_bodyDocHTML`, with `NG_DOC_LABELS` naming each library's blocks (no label, not drawn).
A cached `null` is a MISS here, never an answer: `_docBody` forces one re-read per key per session
and `_hydrateContent` retries a transport failure (`NG_CHUNK_TRIES`) while still caching a 404.
Principles lead with a short definition and practical overview. Independent disclosures preview
3 key points, 2 examples, 2 mistakes, and 1 drill. Section headings separate groups; entry labels
stay close to their explanations. Related concepts precede the collapsed technique browser,
whose rows show names and position/role qualifiers without repeated applicability descriptions.
The principle sidebar has no coverage boilerplate or link back to its own page.
Principles with curated clips show Film study immediately below the title and summary. Clips
arrive with the deferred body, use the shared thumbnail row/player, and put Shorts first. They
play only on activation, award no study credit, and stop when the reading panel is rebuilt or
left. A principle without clips has no empty Film study section.
Learning pages carry their complete edited content in that deferred body: application outcomes,
optional self-assessment and sources included. Independent disclosures initially show 3 takeaways,
2 examples, 2 mistakes and 1 exercise. Related reading precedes the collapsed technique browser;
sources come last. There is no link back to the same page to obtain missing content. Disclosures
and scroll survive background hydration and ruleset changes; a new reading visit starts at the top.
Loading failures show an explicit retry. Optional `title` labels are editorial: canonical `name`,
route, dossier key and analytics identity remain unchanged. Self-assessment does not score a deck.
Arriving on `/Principles/<slug>` (or `/Learning/`, `/Systems/`) opens that entry and lights its
techniques, and starts **nothing** — no seat, no hand, no roll (`_refPage`, set from the path in
`_seedPageFromUrl`). A roll begins only when the player clicks a position, transition or
submission. A bare CATEGORY HUB — `/Positions`,
`/Transitions`, `/Submissions`, `/Systems`, `/Principles`, `/Learning` — is the same law one level
up (v1.169.0): the arrival opens the pane on Explore with that ONE section expanded, written
through the same persisted `exploreOpenSections` map a header click uses (neighbours keep their
folds), and starts nothing. The deferred sections render expanded when their payload lands,
because the map is written before their first render asks.

**Path and Practice belt sections** (v1.248.0, U76; U163 c, v1.270.0). Every section is open:
the belt only shows. In Practice, earlier belts
sit behind “Show earlier belts” at the end. The worn belt drives default
opening and Path arrival; lesson progress still drives the next-lesson highlight. All material
remains available through reference, lists and gameplay, and all due reviews remain eligible.
Path keeps its original corridor temporarily as the owner's UI reference (U86).

**Inline deck keys.** Session queues and corridor lessons share `_miniReg`: `←/→`
pages, `↑/↓` walks techniques (corridor lesson order, skipping folded belts), `Space` flips,
and `⏎` grades *Got it* and advances. Opening a lesson focuses its deck box (`tabindex="-1"`),
which owns neither activation key; Tab-then-Space on a lesson row still works. Evidence repaints
rebuild the registry and reopen the same deck/card. `_miniDeck` advances before grading, so a
grade-triggered repaint shows the next card.

**Every ▶ asks, and the seat is the player's** (v1.197.0). `confirmPlayFrom` — behind an Explore or list row's ▶, the option
sheet's "Play from here" and a Last-rolls ▶ — offers both seats with the derived one preselected,
so an untouched Start plays what it always did: Attacker / Defender for a technique (Defender is the
other side of the same origin position, and the sheet says so), Top / Bottom for a position. The
title names only the place ("Roll from Half Guard?"); the seat is the "Play as" control plus the
body's side word. Start passes an explicit role and `_seatMember` seats you on the orb that plays
it, so the URL (`…/Bottom`) re-seats you on reload. Esc closes the sheet alone, and keys pressed
inside it stay there. A graph tap
needs no sheet: the pair's two orbs are the seat choice.

**Last rolls** — a roll's places, in memory: per row ▶ (stage a roll there, side as played, clock
held), ⟲ (replay), its gold, Show on the map (`Space`, lit; a phone holds the clock) and Practise here
(`⏎`; a focused button keeps its key).

**Every roll you played reaches the shelf, and the shelf repaints when it does (v1.174.0).**
`_closeRoll()` is the ONE seam the three roll-enders call — `startRoll`, `rollFromPosition`,
`_enterRoam` — and it archives, clears `rollLog`, emits `roll_archived` / `roll_discarded`, and
refreshes the tab through `_refreshHistoryRows()`. A roll counts if it ran (`_played`) and either
visited two states, reached a verdict, or had a move committed in it (`_rollActed`): so the
one-exchange roll — you finish from the state you opened in, or get caught there — is kept and
titled by its FINISH via `replayEnds`, while a board that was only staged and abandoned still
files nothing. The archive records the earlier missing-history and stale-tab defects.

**A replay is a film of a roll you already rolled.** It credits nothing — `_replayBeat()` pushes to
the beat stream and stops, deliberately not through `fx()`, which is the challenge-evidence seam.
Graph input ends it, except the tap that closes the phone drawer so the film can be seen.
If that same closing gesture becomes a pan or pinch, it ends the film. A replay holds the clock
on its own latch and never touches the pane.

---

## 8. Progress

**Progress is stored per owner**: `bjj-neural-owner:<guest|account:id>:*`. A guest's first load
adopts the old unowned `bjj-neural-progress` once, bytes kept. **A sign-in's first successful pull joins the
guest copy's practice to the account** once, saying so (`joinGuest`): it only adds; the guest
copy stays. **Local-only**: a device whose SDK cannot load, or cannot check its session, plays the
account's local copy under a banner, never syncs, and on re-verify merges before a push.

**Game Knowledge is the one skill score:** `score = Σ (weight_i × mastery_i)`, weights summing to 1.
`weight_i` is how often a roll actually passes through technique *i* — the stationary distribution
of the graph as a Markov chain, computed at build time into `curriculum.weights`. `mastery_i` is
`deckMastery(key)`. No rare technique is cut: it counts proportionally to how rare it is.

**The score spans the WHOLE corpus (v1.145.13).** One roll step exercises three separable kinds of
knowledge, each happening once per step: **where you are**, **what you do from there**, and **what
is being done to you**. Three blocks — position occupancy `pi`, technique visit-rate `visits`, and
those visits mirrored to the defending seat — each summing to 1; the score is their mean. Not a
tuning knob: attempt probabilities sum to 100 on **272 of 272** role-nodes, so `sum(pi)` and
`sum(visits)` are both exactly 1 — three readings of one unit step.

Positions share one third of score mass, like attacking and defending technique knowledge.

**Nothing about the score decays.** `deckMastery` moves only on answers — the score cannot drop
because time passed (a failed card can lower it; it can never lower a belt, below). Retention-vs-pressure is the schedule's (`ngKnowledgeScheduleRow`: his ladder, 1 day to 8 years,
then a fitted curve; a late right answer earns more than a step, a miss 1 day): *what you are shown*, never what a deck is *worth*. A card
climbs its step at a steady pace: each day you waited before answering right earns the same share of the step, whenever
you answer (his formula, at the ratio of the step the card is in). So an early right answer never leaves a card due sooner
than without it. A card can end ahead of answering on time only by whole days, never in exact days: at most 3 in the
reader's early-only search, adding about a day per on-time answer as a card ages (`tests/schedule_rung.test.mjs`).

**Practice is one session** (v1.278.0, U171 a).
It asks what is due first, position by position, worth most first (`practice-queue.src.js`), at most 6 a visit;
the 3 due longest come every session (an untouched one planned before the live set lands is replanned:
`_practiceGuard`). A new card comes only when nothing due in this ruleset is left (a card it hides waits
in “Everything owed, oldest first”). A place's moves come first, as a cloze (L2; not on
“Multiple choice”). The default goal is 20 (`dailyGoal`); it counts distinct graded questions and
asked moves, mistakes included, once a day. Reveal earns nothing. With no game or answer yet, today's order serves, reviews
first, and says so. “Keep practising” deals the next round into
the session, past the goal too; “More new cards” and a Path lesson add new ones at the player's press. A shared
question is one obligation.

Practice keeps the drawer's width. Under its Back: belt, stripes, format, progress.
“Session details & queue” keeps reviewed counts, blocked debt, day notices, reasons, comparison controls
and loading/retry states. Planner arrival appends even after a reveal or grade; it never replaces
an engaged card or an in-flight press. Opening asks for the planner. Comparison
stays deliberate (Open study plan, Refresh plan). Back restores the originating view;
Close/Esc keep the pane's pause owner.

**Wire.** `curriculum.scoreWeightsByOrd` is `{div, p:{o,r,gi,nogi}, t:{o,gi,nogi}}`: each seat
once by node ordinal, per ruleset, with both technique seats in each `t` entry. `ngWireScoreWeights`
(`wire-keys.src.js`) expands it; the emitter round-trips every frame and refuses a broken mirror.
`o` is the union; zero means "not attemptable here". `frame` is required. `gameScore` memoises on
`(_stageVer, frame)` and expansion is cached per frame. Gate: `validate:score-coverage -- --gate`.

**Game Knowledge is a percentage and decides no belt** (v1.211.0, owner). Its bands (white .20 ·
blue .40 · purple .60 · brown .70 · black .80; MC caps a card at 2/3, so recognition tops out at
0.667) were the knowledge belt and gated recall in play and the Recall Mode lock while this line
said "nothing is gated by the score". They now decide nothing; the grandfather reads them once.

**The belt you wear** (`wornBelt()`; rule and merge in `belt.src.js`). Everyone starts in white;
you wear the belt AFTER the last belt, in an unbroken run from white, whose units are all proven
(live lessons done + checkpoint); clearing black leaves you black, four stripes. Stripes are the
worn belt's proven units, 0–4; the capstone stays an optional patch. Readers, all of them: the tab
belt, the Recall Mode patch at black, the email's "Next belt" line (`dayLog[day].b`, read
by `workers/digest`) and, through `belts.held`, the kept carry-over fact (`_recallCarryLive`).
It opens nothing (U163 c).

**It never falls.** `belts.held` (v2 blob) is a high-water mark that `_syncBelt` raises at every
evidence seam (`_publishKnowledge`, a checkpoint pass, curriculum and manifest arrival, both sides
of a ruleset flip), so a gi ↔ no-gi flip, a failed card, a curriculum edit or a stale device lower
nothing; a belt below the held one counts as proven. It merges as **MAX by rank**
(`ngMergeHeldBelt` in `_mergeProgressFields`, whose `belts` assign keeps only local keys), never as
a settings key. **The grandfather** (`belts.gf`, once): `held` = max(the old tab colour, its
all-done case read as black; the band; the rule), both rulesets, marked once the manifest is
resident; the mark survives a merge only when both sides carry it, so a pre-v1.211.0 device's
progress is grandfathered again. Gated by `tests/belt_worn.test.mjs`, `belt-worn.spec.ts`.

**Spaced repetition.** `srs = {deckKey: {qhash: [due, ivl, last]}}` in the v2 blob, local epoch-day
ints, plus `[A, t0]` while a card sits between steps. One writer, `_schedule(key, q, ok)`, fed by both grade chokes. Success climbs the interval
ladder; any failure resets to 1 day. **Due-ness decides what you are SHOWN; mastery stays
stage-based and moves only on answers** — the score cannot drop because time passed.

**Challenges** persist as `{progress, done, t}`; collectibles as `{t, context?}`. `fx()` is the
single evidence seam. Rewards are patches and joke coins: neither is spendable and neither changes
odds, score, timers, content access or opponent behaviour. A notice waits while a move executes and
shows once it lands.

**Momentum** is a per-roll combo on consecutive correct landing answers. Wrong or ignored breaks it;
a landing that asks nothing carries it. It adds a capped bonus to `moveChance` **and**
`escapeChance` — momentum is morale, so it defends too.

---

## 9. Lists and share links

A list is a set of techniques — "what we learned in class". **Lists are stored as node ids and
shared as ordinals.** `siteIdOf` normalises to the site in the **list layer**, not at the capture
button, so a surface added later cannot bypass it: only a hub carries an ordinal, and half of all
landings stand on the partner.

**`node_ordinals.json` is committed and append-only.** Ordinals are assigned once, never renumbered,
never reused; a deleted node's entry is **retired, not removed**. A node's array index can never go
in a URL — the node list is derived from filesystem iteration order, so adding one content file
would silently renumber a link. `validate:ordinals` is a hard gate.

**The wire codec** (`neural/src/lists-codec.src.js`, pure, three consumers: `node --test`, the
browser bundle, a Pages Function). Format v2 is a version byte, a varint count, then gap-varints of
the sorted unique ordinals. The `−1` in each gap makes duplicates and out-of-order sets
*unrepresentable*, so the encoding is **canonical**: one set has exactly one spelling on every
device, which is what lets `share_id` join creator and recipient with no server state. The count
byte exists so **truncation is detectable** — clients clip long URLs, and without it a clipped code
decoded cleanly into a strict prefix of the class. v1 still decodes forever; only v2 is minted.
Decode never throws.

**Four arrivals, four different sentences:** resolvable → the offer · valid but unknown to this
build → "your app is older" · damaged → "this link is incomplete" · not code-shaped → nothing at
all. A received list is **offered, never adopted**.

On a phone nothing opens on arrival: the class is lit, the camera framed, and the offer arrives on
a standalone band control — which serves pane law better, not worse.

`_redirects` carries `/l/* /l.html 200`, a **rewrite**, so the client-side decode is the whole
experience with no Function at all; `functions/l/[[path]].js` only adds the social preview, because
link unfurlers fetch server-side and never run JS. Headers for `/l/*` come from **one place at a
time** — the Function when deployed, `_headers` on the rewrite rung — and the two must agree.

## 9b. The monthly allowance of new pages (v1.309.0, built OFF)

A device opens a number of NEW Positions, Transitions and Submissions pages each calendar month (`NG_METER.limit`, 30);
past it, a new page shows its name, its opening paragraph and one panel: the month's allowance is used, when it renews,
and that pages already opened this month, and pages whose questions are answered, stay open. The panel has one action
slot (`NG_METER.action`; "Keep playing" is the only one built). **It is off**: `NG_METER.on` is false, and `?meter=on`
turns it on for one visit only (held on the window, never stored). Code and the full rule: `neural/src/meter.src.js`;
the wall is the deferred reader's (`meter`, `wallUp`, `unwall` in `neural/src/reader.src.js`).

- **What counts** is a place the player CHOSE: a map tap, a row, a search hit, an article link, a URL, Back/Forward. The
  app marks a staged seat (`rollFromPosition`, `_meterPick`); a reading open is chosen by definition. **A landing a move
  reaches inside a roll is free and whole** (`countRollLandings: false`), and Practice never opens the reader.
- **The unit is the site**: the hub and both halves are one page. A re-open this month is free and writes nothing.
- **Free past the wall**: Principles, Learning, Systems, and any page whose half `_answered` (the map's inside gold).
  A walled page counts that half's cards at stage 3 and opens in place when the last one gets there.
- **The key** `bjj_meter` (`{m: "YYYY-MM", p: [site paths]}`) is a plain browser key, never in the progress blob, never
  a setting: the allowance is per device and nothing syncs it (`tests/meter.test.mjs` 6). Everything fails open:
  storage unreadable, full or damaged walls nothing; a different month, a clock set back included, starts afresh.
- The static HTML still carries the whole article for crawlers and no-JS readers.

---

## 10. Sound

`neural/src/sound.src.js` owns both `NGSound` and `NG_SOUND_CATALOG`. There is exactly one audio
engine and one catalog of default-runtime sounds; never maintain a second.

The catalog documents beats that **actually fire**. Adding a mapped `fx()` beat means adding a cue;
retiring one means deleting it. Test mode records `{beat, patch, volume}` without creating an
`AudioContext`, and every noise and pitch draw goes through `app.rng("sfx")`.

`/dev/sounds/` is built from `forward/sounds/` by `scripts/build_forward_components.mjs`.

---

## 11. Chrome and layout rules

**The z ladder** (in `neural/src/helmet.html`): 1–9 ambient state chrome · 10–49 ambient fx ·
50–79 coaching · **90–99 deliberate temporary screens**. The app wrap is `position:fixed` and
therefore its own stacking context, so anything that must sit above root-plane chrome **portals to
the app root**. Esc walks the ladder top-down, pane last. New overlay → pick a band, never a loose
number.

**Dock from measurements.** `_landDatum` measures the hand; fixed card/film writers yield to
the reader's shared native scrollport, to the fold or one gap above chrome under it (`_readerReserve`); the hand ✕
hugs the last choice and the film ✕ the last thumbnail. `_bandBot` keeps the tightest observed
play band. The [reading layout contract](Architecture.md#reading-delivery) defines the media
slots, outside arrows, coalesced layout and optional `readerChromeFrame` hook.

**Control sizes.** 24px is the pane's control figure (WCAG 2.2 AA 2.5.8 Target Size Minimum); 44px
is for surfaces a thumb uses mid-roll — the option hand, the escape hand, the landing card. Glyphs
stay small and hit areas grow via padding plus a matching negative margin, so a 44px target never
sets a 24px row's layout box. Flex `gap` measures between **margin** boxes, so control gaps must
account for negative margins. `title` is not an accessible name — use `aria-label`. Hover, active
and focus-visible states belong in CSS, never JS hover painting, which cannot express
`:focus-visible`.

**A row of tabs never decides its panel's width** (v1.196.1). Settings' tabs are one declared list
(`NG_SETTINGS_TABS`), rendered as a real tablist by `_settingsTabRow`. ←/→ wrap and Home/End jump,
each selecting on arrival, and none of these keys reaches `_onKey`. Opening Settings focuses the
active tab, and Esc still closes it. The tabs use one scrolling row: all five tabs
fit the 440px card, and a phone scrolls, centring the active tab. An edge fade (`data-fade`) dims
a side only while a tab is hidden past it. A new tab row copies this, not the pane's fixed
three-column grid, which cannot take a sixth tab.

**Voice.** Never the words *lambda*, *EV*, *MDP*, *utility* or *optimization* on a player-facing
surface — the axis a white belt has is sport ↔ self-defence. Never render a technique's short name
alone on a list or share surface: hundreds of nodes share a short name, and the `from <position>`
qualifier is the disambiguator.

---

*Traps that will cost you a day if you do not know them: `CLAUDE.md` §6.
Why any of this is the way it is: `docs/Changelog-Archive.md`.*
