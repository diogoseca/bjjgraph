# BJJGraph SEO Implementation

## Schema Markup

Schema markup is generated automatically by Jinja2 templates during build.

### Schema Types

| Schema Type | Content Type | Purpose |
|-------------|--------------|---------|
| **HowTo** | Positions, Transitions, Submissions | Step-by-step technique instructions |
| **FAQ** | Common mistakes sections | Q&A format for featured snippets |
| **BreadcrumbList** | All pages | Navigation hierarchy |
| **WebPage** | All pages | Page metadata |
| **VideoObject** (in ItemList) | Pages with curated `clips` | Film-study YouTube clips. An item is emitted only for a clip whose `upload_date` is stored (Google requires `name`, `thumbnailUrl` and `uploadDate`); the visible Film Study section shows every clip. The date is the host's own (`scripts/enrich_clip_dates.py`), and `scripts/check_video_items.py` holds the source and the built tree |

### How Schema Is Generated

1. JSON source files contain structured data
2. Jinja2 templates read JSON and output schema in `<script type="application/ld+json">`
3. Quartz builds static HTML with embedded schema
4. Search engines can read the markup; eligibility and display depend on their supported features and policies.

### Example HowTo Schema

```json
{
  "@context": "https://schema.org",
  "@type": "HowTo",
  "name": "Hip Bump Sweep",
  "description": "The Hip Bump Sweep starts in Closed Guard. Sit up into the opponent, trap the posting arm and bump with the hip to come up in Mount.",
  "step": [
    {"@type": "HowToStep", "name": "Setup", "text": "Establish collar grip..."},
    {"@type": "HowToStep", "name": "Movement", "text": "Begin sit-up motion..."}
  ],
  "totalTime": "PT5M"
}
```

### Validation

Test schema at: https://search.google.com/test/rich-results

---

## Keyword Strategy

A page is written for the words a player uses for the thing it teaches: the name of the position or
technique, and its other names (`aliases`). No search volume or ranking is kept in this file: such a figure
is worth nothing without its source and its date.

### Hub Pages

One index page per category, written by `npm run regenerate:hubs` from the category's own sources:

| Hub page | What it lists |
|----------|---------------|
| `/Positions` | every position, the guards included |
| `/Transitions` | every transition: sweeps, passes, escapes, takedowns, entries |
| `/Submissions` | every submission |
| `/Systems` | every System guide |
| `/Principles` | every principle |
| `/Learning` | every learning page |

The first three answer "bjj positions", "bjj techniques" and "bjj submissions". Guards, sweeps, guard passing
and escapes have no index page of their own.

### Pages Kept Out of Search

They answer readers and carry `noindex, follow`: the tag pages (`tagPage.tsx`), a submission family's folder
with no page of its own (`folderPage.tsx`), and a page whose frontmatter says `noindex: true` (`Head.tsx`).

---

## Meta Tags

### Title Format

```
[Content Name] | [Content Type] | BJJ Graph
```

Examples:
- "Mount | BJJ Position Guide | BJJ Graph"
- "Hip Bump Sweep | BJJ Technique | BJJ Graph"
- "Armbar from Mount | BJJ Submission | BJJ Graph"

### Description Template

**Positions:**
```
[Position] is [top, bottom or neutral]: [who is where, in one line]. [What holds it], and [two or three things that follow from it].
```

**Transitions:**
```
The [Technique] starts in [Start]. [The one grip or act that makes it work], then [the movement] to [End].
```

A description names no success rate at all, on any page: the page shows the one from `success_rate`, which moves with each calibration, and a sentence does not. `validate:json` fails on a percent sign in a description, names excepted (100% Sweep).

**Submissions:**
```
The [Submission] attacks [the joint or the neck] from [Start]. [How the pressure is made]. [What to be careful with, in a few words].
```

Say what it is and how it works, with facts from the page's own file. Do not open with Master, Learn or Complete guide: thousands of pages would start alike, and the first words are the ones a search result shows.

### Description Length

- Target: 140-160 characters
- Never exceed 160 (truncated in search results)

---

## Internal Linking

### Rules

- Each page links to 3-5 related positions/techniques
- Use descriptive anchor text (not "click here")
- Link from high-authority pages to new content
- Create link clusters around topic hubs

### Example

```markdown
From [[Positions/Closed Guard/Bottom]], you can execute this sweep to reach [[Positions/Mount]].
If the sweep fails, you may end up in [[Positions/Half Guard/Bottom]].
```

---

## PostHog Analytics

| Dashboard | Purpose |
|-----------|---------|
| Content Performance | Page views, time on page, bounce rate |
| User Analytics | Traffic sources, user paths |

**Dashboard URL**: https://us.posthog.com/project/236155

### Event taxonomy

Neural-app events are `neural_<noun>_<verb>` in snake_case, captured through the single guarded
seam `app.track()` in `neural/src/app.src.jsx` (it injects `variant: "neural"` and the release as `app_version`, and is a no-op when
the PostHog token is absent, e.g. on localhost). Never call `posthog.capture` from the app directly.

**That no-op is a gate, not a hope.** `scripts/check_analytics_surface.py` (`npm run
validate:analytics`, wired into both deploy workflows after the Quartz build) reads the built
`postscript.js` and asserts the injection matches the environment the build ran in, both ways: with
`POSTHOG_API_KEY` set, exactly one `posthog.init()` carrying *that* key plus the stub loader; with
it unset, zero of either anywhere in the emitted JS, so `window.posthog` stays undefined and the
guarded reads above short-circuit. The second direction is the one that costs you data silently — a
build that stops injecting stops collecting, and nothing errors. `tests/analytics_surface_gate.test.mjs`
pins the gate's own discrimination on every PR.

### Page views

The library sends one `$pageview` on a full load. The app sends one for each page opened inside it (v1.430.16), from its one
writer of addresses (`_writeUrl`), after the new address and title stand: a new history entry at another address that somebody
opened. That is an article, a principle, a system, a legal page, or a place chosen through `_trackExplore`. None for the
addresses a roll writes itself, for the page opened again where it stands, for the closed map, or for Back and Forward.
None while the library is still loading: its own first page view is of the page open when it lands. The library ends the page
before with each one (`$prev_pageview_*`, its time included); `$pageleave` stays one a visit. Pinned by
`tests/page_views.test.mjs` and `e2e/journeys/page-views.spec.ts`.

### Failures on a visitor's device

| Event | Trigger |
|-------|---------|
| `neural_error_raised` | An uncaught error or a refused promise in one of the app's own files, or a start that broke (v1.431.0). Each place once, five a page load at most |

It carries `kind` (the error's name) and `at` (function, file with its version, line and column, as the browser writes them). The
message is never sent: a failed `JSON.parse` quotes the text it could not read. Only from bjjgraph.org and its preview, never from a
browser under remote control, and not for a file or an answer that did not arrive. Two listeners in `neural/build/build.mjs` fetch
`errors.js` (`neural/src/errors.src.js`) once something has failed. Pinned by `tests/errors.test.mjs` and `e2e/journeys/errors.spec.ts`.
To find the place: check out the commit whose `package.json` has that version, run `npm run dev:neural:app`, and open the file of
that name in `neural/dist/` at the line and column. Method names survive the build. No source map is built or served.

### Answers

| Event | Trigger |
|-------|---------|
| `neural_answer_given` | Once for each answer somebody gives to a question of the cards, right or wrong, the first or a later one (v1.436.13): in a roll, against a finish, in the study deck, in a practice run |
| `neural_card_answered` | **Less than its name says:** a right answer that earns the card's first credit on that page. A wrong answer sends none, nor does a card known already and answered again |
| `neural_move_recalled` | A hidden move's Yes, or its No. Only a move known already whose day has come offers a No: who does not know a new one sends nothing |
| `neural_cloze_done` | The blanks of one place in Master the game, once they are confirmed |

`neural_answer_given` carries `correct` and nothing else: no card, no text. A question whose clock runs out, one put away and an answer
only looked at send none. An answer given before the reader's file is there is sent once it is, so its time can be a little late, and it is lost
when the page closes first. To ask whether somebody answered anything, take it with the last two; before v1.436.13 only right answers can be
counted. Pinned by `e2e/journeys/answer-given.spec.ts`; `neural_cloze_done` by `tests/progress_owner.integration.test.mjs`.

### An article's sections (v1.436.12)

| Event | Trigger |
|-------|---------|
| `neural_section_seen` | Once a visit (a load of the page), the first time an article's sections stand in the window for a second: 60 px of them, the first one's head. By a scroll, or at once where they are on the first screen |
| `neural_sections_drawn` | Once a browser, while the sections' own test runs (v1.438.0; off as shipped, `NG_SECTIONS_WINNER` in `sections-look.src.js`): when an article's sections come onto the screen, by a scroll or after a second where they stand there as the page opens. `group` (`today` or `new`), `loaded` (compare only `true`), `view` (`phone` up to 640 px, else `wide`), `node_type`; with `loaded` also `$feature/sections`, for PostHog's Experiments. From then on every event carries `sections`, the group, and `sections_own: true` once somebody has chosen a look, here or on another device of the account: leave those out of a comparison |
| `neural_sections_chosen` | Each time somebody chooses how sections close: `to` (`original`, `accordion`, `new`, or `auto`, which gives the choice back), `how` (`address`, `settings`), `group` (empty for a browser never drawn) |

`neural_section_seen` carries `node_type` (`positions`, `transitions`, `submissions`, `principles`, `learning` or `systems`) and nothing else: no place, no
address, no scroll depth. Counted by browser and day it says how many people get as far as the text. A legal page sends none. Written in
`seeSection` (`neural/src/reader.src.js`); pinned by `e2e/journeys/section-seen.spec.ts`.

### Deliberate exploration

`_trackExplore()` observes explicit navigation inputs, before focus changes. Each accepted
node choice emits **one** event, in this priority order:

| Event | Trigger |
|-------|---------|
| `neural_side_crossed` | Choose the other role of the same site, through a graph orb or article perspective link |
| `neural_connection_followed` | Follow an article link to a different graph site, or choose an adjacent graph orb (either source pair member's adjacency) |
| `neural_node_opened` | Any other explicit node choice in Browse/search, graph, lists, reference member rows or node links |

All three carry `surface` (`browse`, `search`, `graph`, `article_link`, `list`, `reference`,
`node_link`), `node_type` (`positions`, `transitions`, `submissions`), `role` and `from_role`
(`top`, `bottom`, `attacker`, `defender`, or null), `from_type` (the same node types or null),
`ruleset` (`gi`, `nogi`), and the existing `variant: neural`. A technique's physical seat is
translated to its attacker/defender role. No titles, IDs, URLs, search terms or free text are
added, and no new cookies or storage are created. Existing SDK identity/session properties
still accompany captures. `track()` respects SDK opt-out and stays inert without the SDK.

The event measures a choice, not successful article loading or time spent reading. Repeating
a real choice counts again; hydration, reader retries, automatic camera/seat/URL changes,
initial URLs, Back/Forward restoration and replay do not. Study/game commits and reference-page
openings themselves are outside this node-exploration measure. Share arrivals already have
`neural_share_list_opened`/`neural_share_list_reopened`; arrival alone is not exploration.

For returning-explorer totals, define a PostHog Action matching the union of these three names.
Use its first observed occurrence after rollout as the cohort start, then count each browser
identity once if it performs the Action in a different session between 24 hours and 28 days
later. Report only fully observed 28-day cohorts, their starting size, return count and rate.
Do not sum daily retention cells (a visitor can occur in several). A daily Retention insight
is useful alongside the bounded, deduplicated total; "on or after" is unbounded and does not
by itself enforce the 28-day ceiling. Anonymous identity loss, opt-out and different devices
limit this to observed browser returns, not a census of people.

Pinned by `tests/analytics_exploration.test.mjs`: production input callbacks, role/connection
classification, single capture, quiet lifecycle paths, opt-out and keyless consumers.
Built SDK absence remains the separate `validate:analytics:nokey` gate above.

### Practice visits

| Event | When | `surface` |
|-------|------|-----------|
| `neural_practice_opened` | Once per deliberate visit that starts a Practice session (`openPlanSession`, `_openOwedPractice` in `app.src.jsx`); a refresh or a plan landing on the open session sends nothing | `practice`: the Practice page, from any of its entries (the drawer's row, a due or new-cards bucket) · `owed` (v1.278.0): "Everything owed, oldest first", the door inside "Practice details & session queue" that opens the whole owed pile |

It carries no deck key, card or count. Pinned by `e2e/journeys/practice-page.spec.ts` (P1-F: one event per visit, the
page's `practice`) and `tests/practice_page.test.mjs` (the door's `owed`).

`neural_practice_unguarded` (v1.278.2, R409): once per Practice session whose plan was built without a whole guard (the 3
cards due longest not all known answerable, because the rating's live set was not in hand) and was kept, or was taken again
with the set and is still short (`_practiceGuard` in `app.src.jsx`). An untouched session is planned again when the set lands
and sends nothing. `reason`: `touched` (a row opened, a card turned or answered before the set landed) · `reading` (untouched,
but the new plan does not hold the row or card on screen) · `short` (taken or mounted with the set in hand, still short: a
deck the live files do not list) · `failed` (the check could not read the files) · `unasked` (no check for this deck list and
fingerprint) · `fallback` (the plan at landing is today's order) · `ended` (the session was closed before the set landed).
`short`: how many of the 3 the guard could not take; `owed`: cards owed in this ruleset's game. Counts and a word only: no
deck key, card or text. Its rate against `neural_practice_opened` is a LOWER bound on how often a plan runs without the
guard: a session replaced by a new one before the set lands, a session still open but not on screen when it lands (the
drawer shut, the Path open), and a page closed before it lands send nothing. Pinned by `tests/practice_page.test.mjs` and
`e2e/journeys/practice-order.spec.ts` (the touched case).

### The introduction (v1.430.0)

A device nobody has played on is given one of three openings, once, by chance and in equal parts: `today` (the app as it is, no
introduction), `watch` or `pick`. Both of these tell the same short film; in `pick` the visitor also picks the side they stand on.
The group stands in the device's own key `bjj_onboarding` (`neural/src/intro-draw.src.js`). The opening of `today` waits for the same
small file (`intro.js`) as that of the other two, so compare the three groups with each other, and not `today` with the weeks before the
test. **The three belong together from v1.436.5 on.** Until then a device drew `today`, `light`, `film` or `map`: a device that holds one of
the last three is over and sends none of these events again, and `today` was drawn before too, so take its draws by `app_version` as well.

| Event | When |
|-------|------|
| `neural_onboarding_drawn` | Once per device, when the group is drawn: on the front page when the app is ready to choose its first place, before anything of a story shows; on an article with the line. `loaded`: the library was there already; false means the event waited in the page's queue |
| `neural_onboarding_step` | Once per step passed, with `step` (1 to 6). **From v1.430.3 on step 3 is the choice of a side** and carries `side` (`top` or `bottom`); until v1.430.2 it was a question answered. In `watch` nobody picks, and the side is always `top`. Compare groups within one of the two, by `app_version` |
| `neural_onboarding_left` | Once per device at most, with `step` (where) and `why`: `skip`, `closed` (the page was left, and the next one may go on with it), `failed` (its file did not load, or the introduction broke), `late` (its file missed the opening, so this visit had no introduction), `busy` (its file came when the visitor had begun something of their own: they saw no introduction) or `resized` (a phone was turned or a window made small in the middle, and it ended). A device that is `failed`, `late` or `busy` stays in its group when groups are compared. `closed` can be followed by more steps and by `done`, and a later `skip` is then not told: let `done` win |
| `neural_onboarding_done` | The sixth step was passed |

All four events carry `group` and `how`: `auto` (the front page began it) or `asked` (the line "Show me how it works" on an article was offered). The
two are never to be added up. After `drawn` every other event of that page carries `onboarding` and `onboarding_how`, and every event
sent while the introduction stands carries `in_story: true`, none after it. **Which device is in which group is read from its `drawn`,
and only from draws with `loaded: true`:** an event waiting in a page's queue is lost with the page, and how often that happens depends on
the group. The label `onboarding` is a convenience, not a measure: a device through with its introduction names it only while the
library keeps its copy. **In PostHog's Experiments** the exposure event is `neural_onboarding_drawn` with the filters `how` = `auto` and `loaded` = true:
from v1.430.3 on those draws, and no others, carry `$feature/onboarding: <group>` (baseline `today`). An introduction shown on request (Settings, or `?onboarding=` in the address) draws, keeps and sends none of the
four. No name, address or answer is in any of them. Pinned by `tests/intro_draw.test.mjs` and `e2e/journeys/introduction.spec.ts`.

### A film opened

Opening a film has no event of its own: it is a click the library captures by itself, on `[data-film-play]`. Whatever opens a film carries that
attribute, on a move card too, and nothing else may (closing one is a click in the same card). Pinned by `e2e/journeys/fold.spec.ts`.

### The allowance's wall (v1.404.0, WALLEV1)

**Since v1.418.0 the app no longer talks to the edge's hold** (`neural/src/meter.src.js`): `METER_HOLD` must not be switched on with
this app. The app's own wall, and the events below, are as they were.

While a monthly allowance of new pages is held (the app's own, `NG_METER` in `neural/src/meter.src.js`, or the edge's,
`METER_HOLD` in `site/allowance-edge.mjs`; both off today), the wall says what happens at it. Sent by the reader
(`wallSeen`, `wallPress` in `neural/src/reader.src.js`) through `app.track()`; with both holds off nothing is sent.

| Event | When |
|-------|------|
| `neural_wall_shown` | Once per page the reader opens and shows walled; a re-render of the same page sends nothing |
| `neural_wall_action` | Once per press of a control on the wall, from the control's own handler |

Both carry `surface` (`app`: the app's own wall; `page`: the wall the edge served, which the app shows in its reader, on a
plain navigation or a fetched page), `signed_in` (a stored session, the auth façade's answer at the wall), `section`
(`Positions`, `Transitions`, `Submissions`), `used` and `limit` (the wall's own count: the app's, or the edge's verdict,
which the edge writes on its wall; null when not a whole number), and `variant: neural`. `neural_wall_action` adds `action`:
`keep_playing` (the app's wall), `self_host` (the muted line at the foot of both walls, to the repository's page, v1.405.0),
and `link` (a link in the wall's opening paragraph). `section_toggle`, `section_undo` and `section_settings` were sent in
v1.404.0 only: since v1.405.0 the reader's tile that holds the edge's wall always shows and carries no ✕, so they cannot
happen. No page text, address or account id. Pinned by `e2e/journeys/wall-events.spec.ts` and `tests/meter.test.mjs`.

### Lists and the free account (v1.418.0)

`neural_list_picker_opened` (the list menu opens) carries `door`: true when a guest with no list met "Lists are kept in a free
account." in its place, false when the menu itself opened. The door has two `surface` values of its own, `lists-head` (the + beside Your
lists) and `shared-save` (Save on a received class): there the menu never opens, so both are always `door: true`. `signin` is the
menu opening by itself after a sign-in made from the door. For the old series, count `door: false` and leave `signin` out.
The save line on a guest's first list is gone, so `neural_save_line_shown`, `_saved` and `_hidden` say `line: belt` or `done` only.
A guest's "Create account" in the sidebar's foot has no event of its own: its press is `button.ng-join` in the automatic capture.

### Settings and the sidebar's foot (v1.409.0, SIDE2)

| Event | When |
|-------|------|
| `neural_settings_opened` | Once per opening of Settings (`openSettings` in `app.src.jsx`), with `tab`: the group it opens on. `app` from the cog at the sidebar's foot, `account` from the badge, or `rolling` / `reading` from the reader's notice on a hidden part (its Settings button). And `from`, where it was opened (v1.409.0): `cog` or `account` (the badge: its avatar and its name) from the sidebar's foot, `reader` from the reader's notice, or `signout_failed` when a failed sign-out opens Account again by itself (no press: an opening nobody asked for) |
| `neural_account_menu_opened` | **Ended in v1.409.0.** The badge's menu is gone; the badge opens Settings on Account, so a press on it is now `neural_settings_opened` with `tab: account`. Its `signed_in` property has no successor |

A plain opening has said `tab: app` since v1.298.2 (General first; `flashcards` before it), and the cog's opening still
does; `tab: account` is new in v1.409.0. Before it, the badge's presses were `neural_account_menu_opened` and the menu's
Settings row a second `neural_settings_opened` with `tab: app`; a funnel across the change counts the badge by both. From v1.409.0 on,
`from: account` reads the badge's presses apart, and `from: cog` the cog's; every opening carries a `from`.

### Cold-start funnel (v1.82.0)

The first-visit path is measured by an OBSERVER of the `fx()` beat stream (`_cs*` in
`app.src.jsx`) — no second event channel, no beacon, no blocking request.

| Event | When | Key properties |
|-------|------|----------------|
| `neural_coldstart_step` | Once per funnel mark, per session | `step`, `step_index`, `spine`, `cold`, `ms_since_nav`, `ms_since_prev` |
| `neural_coldstart_abandoned` | On `pagehide` / tab hidden, mid-funnel | `furthest_step`, `furthest_index`, `reason`, `cold`, `marks` |

**Spine** (build the funnel on the `step` property of `neural_coldstart_step`, in this order):
`app_ready` → `hand_dealt` → `question_shown` → `move_committed` →
`outcome_seen` → `roll_ended`.

**Side marks** (measured, but off the spine — `spine: false`): `unseen_question` (the landing
question was about a node with NO study history — the suspected cold-start confusion),
`question_answered`, `question_ignored` (committed past an unanswered question),
`question_skipped` (with a reason), `pane_opened`, `deck_card_graded`.

`cold: true` means the visitor arrived with no `bjj-neural-progress` and no `bjj-neural-coached`
in localStorage. A tab-switch also fires `neural_coldstart_abandoned`, and the report re-arms
whenever the spine advances — take the LAST abandoned event per session; the step events are the
authoritative funnel. Gated by `e2e/journeys/coldstart-funnel.spec.ts`.

---

## Technical SEO

### Implemented

| Item | Status |
|------|--------|
| XML Sitemap | `sitemap.xml`, the one full list, auto-generated by Quartz; `sitemap-index.xml`, the same addresses in one file per family |
| Meta descriptions | All pages |
| Canonical URLs | Default enabled |
| Mobile responsive | Full support |
| HTTPS | Enforced |
| Fast load times | Static site (~50ms TTFB) |

### Core Web Vitals

| Metric | Target | Current |
|--------|--------|---------|
| LCP (Largest Contentful Paint) | <2.5s | ~1.2s |
| FID (First Input Delay) | <100ms | <50ms |
| CLS (Cumulative Layout Shift) | <0.1 | ~0.02 |

---

## Content Bot SEO Improvements

The daily content improvement bot (`content-improvement-bot.yml`) applies SEO enhancements:

- Converts statements to questions (featured snippets)
- Front-loads key facts in descriptions
- Fills missing success rates
- Fixes broken wikilinks

---

## Monitoring

### Google Search Console

- Monitor indexation status
- Track keyword rankings
- Check for crawl errors
- Review rich results performance

### PostHog

- Track user engagement
- Analyze content performance
- Identify high-converting pages

---

## Quick Checklist

### Before Publishing Content

- [ ] Title follows format: `[Name] | [Type] | BJJ Graph`
- [ ] Description is 140-160 characters
- [ ] 3+ internal wikilinks included
- [ ] No success rate by belt or experience level (rates are per ruleset, `{gi, nogi}`)
- [ ] Schema markup will be auto-generated from template

### Monthly SEO Tasks

- [ ] Check Google Search Console for errors
- [ ] Review keyword rankings
- [ ] Update underperforming content
- [ ] Add internal links to new content
- [ ] Verify schema with Rich Results Test


## Search and AI assistant discovery

The public introduction describes BJJ Graph as a free BJJ study app: remembering
techniques after class, learning positions, exploring escapes, and connecting moves.
It states the beta status, optional account sync, and the limits of simulated odds.
The homepage's WebApplication entity describes the same visible features without
invented ratings, testimonials, or instructor endorsements. `content/index.md` is
an authored root page (it has no JSON generator); category articles remain JSON-first.

`npm run regenerate:agents` runs **after Quartz and affiliate stamping** in the
local build and both deployment workflows. It copies the canonical robots.txt to
`source/public/robots.txt`; Quartz's Static emitter alone puts it at
`/static/robots.txt`, which crawlers do not use. Search/retrieval bots and ordinary
crawlers can read public content. Private, development, share, and action routes
are excluded, and so is the app's folder, `/static/neural/`, except its
stylesheet, `app/neural.css`. A renderer that obeys the file is refused the app's
bundle, so the loader puts the static article back, on the dark ground that
stylesheet gives it, on a page that scrolls to the article's end; players are
unaffected. `tests/robots_rules.test.mjs` holds
the rule by the longest match, and `e2e/journeys/robots-render.spec.ts` replays
the built file against a home, position, technique and role page. `Content-Signal: search=yes, ai-input=yes` welcomes search and
answers grounded in public content. Training permission is left unspecified;
existing content licensing still applies.

The same step reads sitemap-listed built HTML and emits `/markdown/{path}.md`,
`/site-index.json`, `/auth.md`, `/api.md`, `/openapi.json`, and the RFC 9727
`/.well-known/api-catalog`. It removes `noindex` pages from the sitemap. It does
not export source JSON, drafts, private progress, or user-created share lists.
Markdown retains article text, links, tables, and visible disclosures. Canonical
links point to the ordinary human-facing article. The API describes anonymous
**reading only**; it does not advertise delegated login, purchases, or writes.

`npm run regenerate:sitemaps` runs right after the export and publishes the sitemap a
second time: `sitemap-index.xml` and the ten files it names, one per family (the home,
privacy, terms and contact pages; learning; principles; systems; positions; transitions;
submissions), with the Top/Bottom and Attacker/Defender pages in files of their own. A
search engine reports its indexing per sitemap file, so the families can be read apart.
`sitemap.xml` is unchanged and stays the full list every script and gate reads.
`robots.txt` names both. Each entry is copied with its date, never recomputed, and every
address is in exactly one file: `validate:sitemap-dates` checks the files against the
full list in both deploys and on every PR build. A new top-level folder stops the build
until `scripts/split_sitemap.py` says which file it goes in.

The Pages middleware serves Markdown on public article URLs when the request
explicitly prefers `text/markdown` in Accept. Browser requests receive the app's
HTML. Other Functions, including share previews and unsubscribe, pass through.
Missing Markdown falls back to normal routing. The build derives `_routes.json`
from public article prefixes plus existing Function routes; static assets and
explicit Markdown downloads remain static.

Both representations set `Vary: Accept`. Negotiated responses bypass the shared
CDN cache because Cloudflare's default cache key does not include Accept; static
article/Markdown assets still benefit from the asset cache. Normal HTML retains
its browser cache policy. Negotiated Markdown is `private, no-store` and drops
asset validators and encoding headers. Direct `/markdown/*` URLs are noindex;
that header is explicitly removed from negotiated canonical URLs. Security
headers are applied in the Function because Pages does not apply `_headers` there.

Validation: `npm run test:agents` exercises actual handler responses, content
export, crawler exclusions, links, tables, headers, and existing-route passthrough.
The Node tests also run in `test:units`; the Python tests run in validation CI.
After deployment, check the edge responses, not just the files on disk:

```bash
curl -i https://bjjgraph.org/robots.txt
curl -i https://bjjgraph.org/sitemap-index.xml
curl -I https://bjjgraph.org/
curl -i -H 'Accept: text/markdown' https://bjjgraph.org/
curl -i -H 'Accept: text/markdown' https://bjjgraph.org/Positions/Mount
curl -i https://bjjgraph.org/.well-known/api-catalog
curl -I https://bjjgraph.org/static/neural/app/neural.js
```

Cloudflare dashboard settings are independent of these files. Check AI Crawl
Control and WAF challenges if a retrieval bot is still blocked, and verify any
managed robots policy does not override these search/input preferences. The
origin already implements Markdown negotiation; Cloudflare's automatic converter
is optional. Re-scan agent readiness after deployment. These capabilities support
discovery; they do not guarantee indexing, rankings, citations, or recommendations.

References: [Cloudflare agent readiness](https://blog.cloudflare.com/agent-readiness/),
[Markdown negotiation](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/),
[API catalog format](https://www.rfc-editor.org/rfc/rfc9727.html), and
[Google AI search guidance](https://developers.google.com/search/docs/appearance/ai-features).
