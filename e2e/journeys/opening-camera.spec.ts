import { test, expect, type Page } from "@playwright/test";
import { journey } from "../dsl";

/**
 * THE OPENING AND EVERY STAGED RESTART ARE DIRECTED (v1.237.0, owner U48 → U50 d, "S2 · Z2").
 *
 * Owner, 2026-10-27, on the round-1 preview: "It seems weird that the graph ... moves up. It would make
 * sense if the scaffold was already appearing ... the zoom should already have started in the first
 * frames and accelerate ... until we land on the node (... so it lands smoothly rather than abruptly)".
 * Measured on the old arrival (Mount Top, 390x844): the wide graph panned 317px up over an empty screen
 * (beat 1's pre-lift aims at `_predictBottom`'s H*0.1 guess), 95px past its landing, and came back
 * down; the board then appeared at full opacity on one frame and the heading jumped 251px. Four
 * variants were built and shown side by side; the owner picked S2 · Z2 (`_openingPose`, NG_CAM_OPEN_*).
 *
 * TWO LAWS SINCE v1.422.0 (the owner's pick of 23 Dec 2026): what follows is a RESTART's; the FIRST opening turns about its place and its
 * board comes once, whole, where it stands. Its order and places are read on the real pages, in real time, by opening-once.spec.ts; here
 * its exact path is read on the pumped clock (TIME, ZOOM-*, SOFT, STILL, FADE, FAINT and the rest of its one test). The claims about the
 * rise, the ride and the travelling name (RIDE, FILM-RIDE, TRAVEL, HIT, EXIT mid-rise, RELEASE, SNAP) moved with their law: they are
 * asked of a restart now, unweakened. HOLD is the first opening's STILL (the node never moves again once it is named, where it used to
 * hold for 0.8 s and then rise), GLIDE is 0 px for it (its kicker stays where it is), and the landing no longer waits for its rows.
 *
 * EVERY NUMBER IS READ THROUGH draw()'s TRANSFORM (CLAUDE.md 6.2), one pumped 1/60 s frame at a time,
 * never from `camTarget`. The board's styles are wrap state (`data-ng-open`, NG_CAM_OPEN_CSS), so they
 * are read as COMPUTED values on the elements a player sees. The claims, one assertion each:
 *   ZOOM-START   the zoom is already moving in the first half-second
 *   ZOOM-ON      ...and never stops or reverses until it lands
 *   SOFT         it touches down at rest
 *   HOLD         the named node does not move on the glass until the board mounts
 *   FADE         the board is invisible on the frame it mounts and only grows
 *   FADE-ROWS    ...and so is the Moves row, wherever it stands (with the Book put away it IS the board)
 *   FAINT        while the board is faint (opacity < 0.1) its rows are hidden: an invisible row takes no tap
 *   NO-FLASH     (Book on) no board row paints outside the reader section when the reader adopts it inside the faint
 *                window (~0.24 s), as it does here; a later adoption shows the loose row fading with the board, as
 *                dev shows it at the reveal (the B1 rule: never hidden waiting for the reader)
 *   RIDE         the board rides up with the node: node-to-Moves-row distance constant through the rise
 *   GLIDE        the heading never jumps (the old cut moved it 251px; Book off once moved it 51.9px)
 *   HOLD-ARTICLE (Book on) a restart's fading article stays where it sat in its board (the old cut: 748px)
 *   BOUNDS       camera-continuity's per-frame MOVE / KICK / ZOOM bounds hold on a restart too
 *   SNAP         reduced motion: two cuts only, the overview then the landing, and the board is never styled
 *   STALL        a clock that stops while the board is faint leaves no row hidden (the last resort)
 *   HEADING      a camera lease mid-arrival (holdCamera: a share cue, a session) still takes the heading down: its
 *                target is 0 at the arrival's end, and its fade settles within its own transition (wall clock)
 *   PAUSE        a pause during the arrival does not freeze the camera: it frames the node after the game resumes
 *   HANDOFF      two quick restarts do not pop the old board back to full
 *   INPUT        a 2px drag takes the camera at once, and nothing takes it back
 *   RELEASE      a gesture's 0.2s release leaves no state and no transition behind
 *   ASK-FAINT    while faint, a tap on #319's "Answer for Points" line does not reach the link
 *   FAINT-INERT  while faint, no control in the reader section (article links, tools, section labels) is live
 *   MOUNT        rows whose wall-clock reveal timer fires before the rAF clock reaches the reveal are styled at once
 *   PAUSE-EARLY  a pause between the pick and the reveal runs no wide zoom-out (beat 1 is retired with the arrival)
 *   FILM-FADE    (real content, a Videos row) the film's effective opacity is the section's: it fades once
 *   FILM-RIDE    ...the film-to-Moves distance is constant through the rise: it rides once
 *   FILM-FAINT   ...and the film is hidden while the board is faint, over reading.css's visible!important
 * OPEN1 (v1.306.0, owner 28 Nov): the clock x0.4 (first frame to landing 3.7 s, was 9.2) and THE ONE NAME, its copies counted
 * from each frame's own fillText calls and the centre block's computed paint (`expectOneName`):
 *   TIME     the opening names its node 1.3 s in and lands 3.7 s after its first frame
 *   ONE      from 0.1 s after the pick to rest, exactly one visible copy of the state's name on every frame
 *   TRAVEL   it sets out centred where the heading's name stood, at its size; mid-flight it is on its way; it never jumps
 *   REST     it ends as the map's label, whole beside its orbs (v1.439.0: on the side that has the room; was "to the right of"), the flight over, the centre block naming nothing
 *   BREATH   a restart's board waits for a breath out that outlasts the kicker
 *   EXIT     a pause, a drag before the board or a drag mid-flight leaves one name, the label at rest, from the next frame
 *   STILL    under reduced motion the name never flies, and is one name on every frame
 *   HIT      in flight a tap where the name is reaches what is under it, never the name or a seat star; at rest the cards and
 *            the seat star are hit as before (390x631)
 * The rows held hidden until the reader adopted them (PR #320's CI) are killed at the cold-start journeys
 * (coldstart-spine's watch-button visibility); the pick hand-over in tests/camera_opening.test.mjs.
 * Mutation kills (each at its own message, against a green control; the archive entry for v1.237.0):
 *   the rise starts at the pick → HOLD           zoom held until the pick → ZOOM-START   Z1 → SOFT
 *   the board pops at full opacity → FADE        no loose-row fade → FADE-ROWS (Book off)
 *   no faint hiding → FAINT                       S1 (no ride) → RIDE                     the heading cut → GLIDE
 *   no ride compensation in _viewRect → RIDE (Book off)                                   no article hold → HOLD-ARTICLE
 *   a 0.15s rise → BOUNDS                         reduced motion ignored → SNAP           no last resort → STALL
 *   the hide gated on the token → HEADING         a pause that takes the camera → PAUSE
 *   a retirement that ends the board on a restart → HANDOFF   a drag that does not cancel → INPUT
 *   a release that is never cleared → RELEASE     the band skips the faint rows → RIDE (Book off)
 *   the board rides against the spring's goal → RIDE (Book off)
 *   reduced motion lands before the reader adopts the rows → SNAP (Book off)
 *   the film styled as loose too (fade) → FILM-FADE (Book on)   ...(ride) → FILM-RIDE (Book off)
 *   no faint rule for the homed film → FILM-FAINT   no faint rule for the section's controls → FAINT-INERT
 *   the ask link made visible over its card's hide → ASK-FAINT
 *   the reveal timer that does not style the board → MOUNT       a retirement that keeps beat 1 → PAUSE-EARLY
 * OPEN1's (v1.306.0), each red at its own message against a green control:
 *   the clock back to x1 → TIME                    the label drawn at rest during the flight (two names) → ONE
 *   the name snapped to its rest → TRAVEL           a takeover that does not end the flight → EXIT (drag mid-rise)
 *   reduced motion ignored, the name set flying → STILL
 *   and the relaxed ones re-proved: the board popping at full opacity → FADE (under 0.1), no ride → RIDE (board frames only),
 *   a zoom landing at speed → SOFT (against its peak)
 * U261 a (owner, 2026-12-07: "22.5 px when it fits the screen, 18 px only for a name that would run off"; PR #513, v1.395.0):
 *   TRAVEL's size claim was ONE assertion, `start > rest + 4`, whose 4px stood in for "at the heading's size" while a phone's
 *   label rested at 18px under a 26px heading (8px apart). A phone's label now rests at 22.5px where its name fits (Mount Top's
 *   does), 3.5px under the heading, so the stand-in went red at 390 on a build whose claim holds (CI run 47898072344 at
 *   c86c6e24a: :311, :543 and :576 at 390x844, "26 > 26.5"). It is now the claim itself, two assertions: the name sets out AT
 *   the heading's computed size (`headPx`: the `.ng-evc-name` font size `_arriveStartPose` reads; |start - heading| < 0.5), and
 *   larger than the label's (start > rest, strict). The old assertion was run against the fix first (the CI triage, on
 *   c86c6e24a's bundle): false at 390 (start 26, heading 26, rest 22.5; dev 26, 26, 18), true at 1440 (38, 38, 30). Run again
 *   on this tree in place of the pair (local config, port 8491, under the lock, 8 Dec 2026): false in the three 390 tests (the
 *   restart and the one name at 390x844, the one name at 390x631: start 26, heading 26, rest 22.5, "26 > 26.5"), true at
 *   1440x900 (38, 38, 30: 38 > 34). The snapped-name mutant (`drawTravel`'s start size set to the rest's, `sPx = nm.px`),
 *   rebuilt into the served bundle and run alone against the pair after a green control (4 of 4): red in all four tests at the
 *   first, "TRAVEL: ...it starts at the heading's size" (22.5 against the heading's 26 at 390, 30 against 38 at 1440); the
 *   source restored, the build back byte-identical.
 * WHAT THE HARNESS DOES NOT DO (CLAUDE.md 6.4), and so what a case here must author itself:
 *   - every content chunk is served as `{}`, so no node has a Videos row: the real-content cases inject Mount Top's
 *     content with two clips (a re-review found the film riding twice and fading at o-squared where no spec looked);
 *   - `after()` timers fire inside `advance()`, in lockstep with the game clock, so the reveal's wall-clock timer can
 *     never fire ahead of the rAF clock here: MOUNT fires it early by hand;
 *   - CSS transitions (the heading's hand-off, the release) run on the document timeline, which is WALL clock, never the
 *     pumped one: HEADING and RELEASE read them without pumping (CI's faster pump once read the heading at 0.066).
 * NOT PINNED HERE: the live frame rate (the pump is deterministic), and a wheel mid-rise, which scrolls
 * the reading column by design and so does not cancel (app.src.jsx's document capture listener).
 */

const MOVE_PX: Record<number, number> = { 1440: 120, 390: 48 };
const KICK_PX: Record<number, number> = { 1440: 14, 390: 6 };
const ZOOM_RATIO = 1.07;

type Line = { text: string; x: number; y: number; px: number; w: number; rest: { x: number; y: number; px: number } };
type F = { t: number; el: number; W: number; H: number; cx: number; cy: number; vw: number; node: { x: number; y: number } | null;
  pick: number | null; secO: number | null; open: string; hand: number | null; handO: number | null; head: number | null;
  headO: number; article: number | null; loose: number; rowsShown: number; rowsHidden: number;
  film: number | null; filmO: number | null; filmVis: string | null; secLive: number; askHit: boolean | null;
  // OPEN1, the one name: the token's land and kick, the name as the frame drew it in flight (`_lastArriveName`), the label
  // at rest (`_lastPairLabel`/`_lastRichLabel`, null `travel`), and the VISIBLE COPIES of the state's name this frame
  // `headPx` (U261 a): the centre block's name line's computed font size, the size the travelling name sets out at
  t0: number; land: number | null; kick: number | null; wait: number; name: string | null; copies: number; headPx: number;
  tv:{ p: number; alpha: number; name?: Line; role?: Line } | null; label: { ox: number; nameY: number; travel: number | null } | null; domName: number };
// `article` is measured from the board's own top: in a restart the board sinks while it fades, on purpose

const frame = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, w = window as any;
  // WHAT THE FRAME PAINTED (OPEN1): every canvas fillText of this one frame, with its fill colour, so the name's copies on the map
  // are counted from the draw itself, never inferred from what the app says it drew (CLAUDE.md 6.3)
  if (!w.__ngFills) {
    const P = CanvasRenderingContext2D.prototype as any, orig = P.fillText, log: any[] = (w.__ngFills = []);
    P.fillText = function (t: any, x: number, y: number) { log.push([String(t), String(this.fillStyle), x, y]); return orig.apply(this, arguments as any); };
  }
  w.__ngFills.length = 0;
  a.advance(1000 / 60);
  const W = a.W, H = a.H, s = W / a.cam.vw;
  const n = a.currentPos != null && a.currentPos >= 0 ? a.nodes[a.currentPos] : null, mid = n ? a.pairMid(n) : null;
  const sec = a._readerEl || a._reader?.root;
  const shown = (el: any) => el && el.isConnected && el.offsetHeight && getComputedStyle(el).display !== "none";
  const eff = (el: any) => { let o = 1; for (let q = el; q && q.nodeType === 1; q = q.parentElement) o *= parseFloat(getComputedStyle(q).opacity); return o; };
  const secO = shown(sec) ? eff(sec) : null;
  const handEl = a._handShown?.() && shown(a.optionsRef?.current) && a.optionsRef.current.offsetHeight > 40 ? a.optionsRef.current : null;
  const box = a.evCenterRef.current, blk = box?.firstElementChild, br = blk?.getBoundingClientRect();
  const art = a._reader?.articleEl;
  // a card of any height counts: #319's asking line is ~37px (the re-review's m-e)
  const rows = [a._landFilmEl, a._landEl, a.optionsRef?.current].filter((el: any) => el && el.isConnected && el.offsetHeight > (el === a._landEl ? 0 : 40));
  const film = a._landFilmEl && shown(a._landFilmEl) && a._landFilmEl.offsetHeight > 40 ? a._landFilmEl : null;
  const open = a.wrapRef.current.dataset.ngOpen || "";
  // the section's own controls a tap or Tab could reach (only counted while faint: it walks the article)
  const secLive = open === "faint" && sec ? [...sec.querySelectorAll("a,button,input,select,textarea,summary,[tabindex]")]
    .filter((e: any) => e.getAttribute("tabindex") !== "-1" && getComputedStyle(e).visibility !== "hidden" && e.getClientRects().length).length : 0;
  // #319's interplay: what a tap at the centre of "Answer for Points" reaches while faint (null: no link, or not faint)
  const go = open === "faint" ? document.querySelector("[data-land-ask-go]") as HTMLElement | null : null, gr = go?.getBoundingClientRect();
  const hit = go && gr && gr.width > 0 ? document.elementFromPoint(gr.left + gr.width / 2, gr.top + gr.height / 2) : null;
  const askHit = go && gr && gr.width > 0 ? !!hit && (hit === go || go.contains(hit)) : null;
  // a board row PAINTING outside the reader section: the old reveal frame showed Videos at y 67
  const loose = rows.filter((el: any) => !(sec && sec.isConnected && sec.contains(el)) && getComputedStyle(el).visibility !== "hidden" && eff(el) > 0.02).length;
  // THE NAME'S COPIES, as painted: the centre block's name line (its computed visibility and effective opacity, the CSS
  // transitions read at their own clock as a player's screen shows them) and every fillText of the name on the map this frame
  // (the label at rest or in flight, or any second copy), read from the draw itself; `tv` and `label` say where it went
  const name = n ? a.graphName(n) : null, txt = a.evcTextRef.current;
  const domName = txt && getComputedStyle(txt).visibility !== "hidden" && txt.textContent === name ? eff(txt) : 0;
  const pl = a._lastPairLabel && a._lastPairLabel.focused ? a._lastPairLabel : a._lastRichLabel && a._lastRichLabel.big ? { ...a._lastRichLabel, main: a._lastRichLabel.name, travel: null } : null;
  const tv = a._lastArriveName || null;
  // the map's copies: the fillTexts of the state's name this frame at a visible alpha (a colour without one is opaque), on canvas
  const alphaOf = (c: string) => { const m = /^rgba\(([^)]+)\)$/.exec(c); return m ? +m[1].split(",")[3] : 1; };
  const painted = name ? w.__ngFills.filter((f: any) => f[0] === name && Number.isFinite(f[2]) && Number.isFinite(f[3]) && alphaOf(f[1]) > 0.05).length : 0;
  const copies = (domName > 0.05 ? 1 : 0) + painted;
  const op = a._camOpen;
  return { t: a.now, el: a.now - a.startTime, W, H, cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw, t0: a.startTime,
    land: op?.land ?? null, kick: op?.kick ?? null, wait: op?.waitRate || 0, name, copies, domName,
    headPx: txt ? parseFloat(getComputedStyle(txt).fontSize) : NaN, tv:tv ? JSON.parse(JSON.stringify(tv)) : null,
    label: pl ? { ox: pl.ox, nameY: pl.nameY, travel: pl.travel ?? null } : null,
    node: mid ? { x: W / 2 + (mid.x - a.cam.cx) * s, y: H / 2 + (mid.y - a.cam.cy) * s } : null,
    pick: a._camOpen?.pick ?? null, secO, open,
    film: film ? film.getBoundingClientRect().top : null, filmO: film ? eff(film) : null, filmVis: film ? getComputedStyle(film).visibility : null, secLive, askHit,
    hand: handEl ? handEl.getBoundingClientRect().top : null, handO: handEl ? eff(handEl) : null,
    head: br && parseFloat(getComputedStyle(box).opacity) > 0.05 ? br.top + br.height / 2 : null, headO: parseFloat(getComputedStyle(box).opacity),
    article: shown(art) && shown(sec) ? art.getBoundingClientRect().top - sec.getBoundingClientRect().top : null, loose,
    rowsShown: rows.length, rowsHidden: rows.filter((el: any) => getComputedStyle(el).visibility === "hidden").length };
}) as Promise<F>;

const record = async (page: Page, frames: number) => { const out: F[] = []; for (let i = 0; i < frames; i++) out.push(await frame(page)); return out; };
/** Frames until `done` holds on one (inclusive), at most `cap`: an instant named by the app's own state, not a frame count. */
const recordUntil = async (page: Page, done: (f: F) => boolean, cap: number) => {
  const out: F[] = [];
  for (let i = 0; i < cap; i++) { const f = await frame(page); out.push(f); if (done(f)) break; }
  return out;
};
const rigStart = (page: Page, title: string) => page.evaluate((title) => {
  const a = (window as any).__neural, m = a.nodes.filter((n: any) => n.ty === "positions" && n.rep && n.t === title);
  if (m.length !== 1) throw new Error("expected one " + title + ", got " + m.length);
  a.rigStart(m[0].idx);
}, title);
const rigAmbient = async (j: ReturnType<typeof journey>) => { await j.rig("ai-skill", [0.5]); await j.rig("role", [0]); await j.rig("max-moves", [0.5]); };
// `fresh` (OPEN1): a first visitor's White track, as `keepTutorial` keeps it. The harness otherwise pre-completes it, so the first
// landing mints a patch whose card (`ng-challenge-reward`) covers the band at 390 wide, and the map's label rule (POSNAME: no
// name under paint) rightly withholds the state's name under it: a case about the one name must not be about that card
// A QUICK DEVICE: these cases are the opening a quick device sees. This spec pumps the game clock a frame per round trip, faster than
// any device runs the opening, so the reader module (a wall-clock fetch) would arrive late in it; the boot loads it first, as such a
// device's cache has it. The slow device is opening-rows-wait's and opening-once's.
const bootTo = async (page: Page, title: string, book: "on" | "off" = "on", fresh = false) => {
  const j = journey(page);
  // v1.253.0 (U114 a): readerBook is no longer read; every boot shows the article.
  await j.boot("/", fresh ? { keepTutorial: true } : {});
  // no await inside the page (a collected promise reads as "context destroyed"): started there, polled from here
  await page.evaluate(() => { const w = window as any; w.__readerWarm = 0; import(w.__neural._appAsset("reader.js")).then(() => { w.__readerWarm = 1; }, () => { w.__readerWarm = -1; }); });
  await expect.poll(() => page.evaluate(() => (window as any).__readerWarm), { message: "premise: a quick device: the reader module is in before the opening" }).toBe(1);
  await rigAmbient(j); await rigStart(page, title);
  return j;
};
/** Frames until `s` seconds after the pick, whenever the place was drawn (v1.422.0: at the first frame that holds the curriculum) */
const recordToPick = (page: Page, s: number) => recordUntil(page, (f) => f.pick != null && f.t >= f.pick + s, 400);
/** THE FIRST OPENING FLOWN TO ITS END (5 s of the game's clock, it takes 3.7) and read there, once: the restart cases only look at what it
 *  leaves. Half a second to a call (v1.425.1), where each of the 300 frames was a call of its own that read the whole board for nothing.
 *  Between two calls the page has its turn, and its CSS transitions, which run on the WALL clock, are waited for: 300 calls had outlasted them. */
const settle = async (page: Page, j: ReturnType<typeof journey>) => {
  for (let i = 0; i < 10; i++) await j.advance(500);
  await j.readerLayoutSettled();
  return frame(page);
};
/** A RESTART onto `title`, from a first opening come to rest on Side Control */
const restartOn = async (page: Page, title: string, fresh = false) => {
  const j = await bootTo(page, "Side Control Top", "on", fresh);
  const settled = await settle(page, j);
  expect(settled.pick, "premise: the first opening is over").toBeNull();
  await rigStart(page, title);
  return { j, settled };
};
const again = (page: Page) => page.evaluate(() => (window as any).__neural.resetRoll());
/** the restart's frames, and its reveal and landing */
const recordRestart = async (page: Page, frames = 300) => {
  const S = await record(page, frames), pick = S[0].pick!, E = pick + S[0].kick!;
  expect(pick, "premise: the restart was directed").toBeTruthy();
  return { S, pick, E };
};

/** camera-continuity's three per-frame bounds (its header has the derivation). */
const motion = (S: F[]) => {
  let move = 0, kick = 0, zoom = 1, prev: [number, number] = [0, 0];
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], b = S[i], s0 = a.W / a.vw, s1 = b.W / b.vw;
    let m = 0;
    for (const [px, py] of [[0, 0], [b.W, 0], [0, b.H], [b.W, b.H]])
      m = Math.max(m, Math.hypot((a.cx - b.cx) * s1 + (px - b.W / 2) * (s1 / s0 - 1), (a.cy - b.cy) * s1 + (py - b.H / 2) * (s1 / s0 - 1)));
    const c: [number, number] = [(a.cx - b.cx) * s1, (a.cy - b.cy) * s1];
    kick = Math.max(kick, Math.hypot(c[0] - prev[0], c[1] - prev[1])); prev = c;
    move = Math.max(move, m); zoom = Math.max(zoom, s1 / s0, s0 / s1);
  }
  return { move, kick, zoom };
};
const span = (xs: number[]) => (xs.length ? Math.max(...xs) - Math.min(...xs) : NaN);

/** OPEN1, THE ONE NAME (owner 28 Nov: "the letters shouldnt fade out and fade in, rather they should be the same component,
 *  fluidly from one state to another ... becoming left aligned (which initially it was centered)"), read off what each frame
 *  painted (the frame record's `copies`, `tv`, `label`, `domName`):
 *   ONE     from 0.1 s after the pick (inside its one 0.55 s fade in) to the end: exactly one visible copy on every frame
 *   TRAVEL  it sets out centred where the heading's name stood, at the heading's size; mid-flight it is on its way (never
 *           snapped to its rest) and still larger; it never jumps; the frame after the flight draws the label where it flew to
 *   REST    it ends as the map's label, whole and beside its orbs, on either side, the flight over, the centre block naming nothing */
const expectOneName = (S: F[], pick: number) => {
  const named = S.filter((f) => f.t >= pick + 0.1);
  expect(named.length, "premise: at least 40 named instants").toBeGreaterThanOrEqual(40);
  expect(named.filter((f) => f.copies !== 1).map((f) => `+${(f.t - pick).toFixed(3)}s: ${f.copies}`), "ONE: exactly one visible copy of the name on every frame").toEqual([]);
  const fl = S.filter((f) => f.tv?.name);
  expect(fl.length, "premise: the name was in flight").toBeGreaterThan(20);
  const n0 = fl[0].tv!.name!;
  expect(Math.abs(n0.x + n0.w / 2 - fl[0].W / 2), `TRAVEL: it sets out centred (its centre at ${(n0.x + n0.w / 2).toFixed(1)} of ${fl[0].W})`).toBeLessThan(2);
  // (U261 a: the two halves of what was `n0.px > n0.rest.px + 4`, the header says why)
  expect(Math.abs(n0.px - fl[0].headPx), `TRAVEL: ...it starts at the heading's size (${n0.px} against the heading's ${fl[0].headPx})`).toBeLessThan(0.5);
  expect(n0.px, "TRAVEL: ...larger than the label's (U261 a: a phone's 22.5px where the name fits)").toBeGreaterThan(n0.rest.px);
  const mid = fl.find((f) => f.tv!.p >= 0.4 && f.tv!.p <= 0.7);
  expect(mid, "premise: a frame mid-flight").toBeTruthy();
  const m = mid!.tv!.name!;
  expect(Math.hypot(m.x - m.rest.x, m.y - m.rest.y), "TRAVEL: mid-flight the name is on its way, not at its resting place").toBeGreaterThan(8);
  expect(m.px - m.rest.px, "TRAVEL: ...and still larger than at rest").toBeGreaterThan(0.5);
  const steps = fl.map((f, i) => (i ? Math.hypot(f.tv!.name!.x - fl[i - 1].tv!.name!.x, f.tv!.name!.y - fl[i - 1].tv!.name!.y) : 0));
  expect(Math.max(...steps), "TRAVEL: the name never jumps (px per frame)").toBeLessThan(25);
  const after = S[S.indexOf(fl.at(-1)!) + 1], last = fl.at(-1)!.tv!.name!;
  expect(!!after?.label && after.label.travel == null, "premise: the frame after the flight draws the label at rest").toBe(true);
  expect(Math.hypot(after!.label!.ox - last.x, after!.label!.nameY - last.y), "TRAVEL: it rests where it flew to").toBeLessThan(2);
  const end = S.at(-1)!;
  expect([end.tv, end.label?.travel ?? null, end.domName], "REST: the flight is over and the centre block paints no name").toEqual([null, null, 0]);
  // (v1.439.0: was "to the right of its orbs, left-aligned". A place stands where its moves have room now, near the right edge too, and its name takes the other side there)
  const side = [end.label!.ox, end.label!.ox + last.w].map(Math.round), orb = Math.round(end.node!.x);
  expect(side[0] > orb || side[1] < orb, `REST: the label stands beside its orbs, not over them (${side} against ${orb})`).toBe(true);
  expect(side[0] >= 0 && side[1] <= end.W, `REST: ...and whole on the screen (${side} of ${end.W})`).toBe(true);
};

// v1.253.0 (U114 a): Book off was a saved state with no way back, and it is no longer read; its variant is retired.
for (const book of ["on"] as const) {
test.describe(`the directed arrival, Book ${book}`, () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("first opening: the zoom runs from the first frames, the named place never moves again, the board fades in where it stands", async ({ page }) => {
    await bootTo(page, "Mount Top", book, true);
    const S = await record(page, 300);
    const pick = S.find((f) => f.pick != null)?.pick, land = S.filter((f) => f.land != null).at(-1)?.land;
    expect(pick && land, "premise: the first opening was directed (a token with a pick and a landing)").toBeTruthy();
    const at = (t: number) => S.reduce((b, f) => (Math.abs(f.t - t) < Math.abs(b.t - t) ? f : b));
    expect(pick! - S[0].t0, "TIME: the place is drawn within 1.3 s of the first frame").toBeLessThan(1.35);
    expect(land! - S[0].t0, "TIME: ...and the camera lands within 3.7 s of it").toBeLessThan(3.75);
    expect(land! - pick!, "TIME: ...2.4 s after the pick").toBeCloseTo(2.4, 2);

    expect(S[0].vw / at(S[0].t + 0.5).vw, "ZOOM-START: the zoom is already moving in the first half-second").toBeGreaterThan(1.005);
    const on = S.filter((f) => f.t > S[0].t + 0.1 && f.t < land! - 0.1);
    expect(on.filter((f, i) => i && !(f.vw < on[i - 1].vw)).length, "ZOOM-ON: the zoom narrows on every frame until the landing").toBe(0);
    const li = S.findIndex((f) => f.t > land! + 1e-9), tail = S.slice(Math.max(0, li - 3), li);
    const rate = Math.max(...tail.map((f, i) => (i ? Math.abs(Math.log(f.vw / tail[i - 1].vw)) * 60 : 0)));
    const peak = Math.max(...S.map((f, i) => (i ? Math.abs(Math.log(f.vw / S[i - 1].vw)) * 60 : 0)));
    expect(rate, `SOFT: it touches down at rest (ln-width per second over the last frames; peak ${peak.toFixed(2)})`).toBeLessThan(0.08 * peak);
    const m = motion(S);
    expect([m.move <= MOVE_PX[390], m.kick <= KICK_PX[390], m.zoom <= ZOOM_RATIO], `BOUNDS: ${JSON.stringify(m)}`).toEqual([true, true, true]);

    const lit = S.filter((f) => f.t >= pick! + 0.9 && f.node), named = S.filter((f) => f.t >= pick! + 1);   // NG_CAM_OPEN_GLIDE 0.9 s
    expect(lit.length, "premise: frames from the glide's end on").toBeGreaterThan(120);
    expect([span(lit.map((f) => f.node!.x)), span(lit.map((f) => f.node!.y))].every((v) => v < 0.5), "STILL: from the glide's end the place does not move on the glass").toBe(true);
    expect(S.filter((f) => f.t < pick! + 0.9 && f.copies > 0).map((f) => +f.t.toFixed(3)), "ONE: nothing names it while it moves").toEqual([]);
    expect(named.filter((f) => f.copies !== 1).map((f) => +f.t.toFixed(3)), "ONE: ...then exactly one visible copy of its name on every frame").toEqual([]);
    expect(S.filter((f) => f.tv).length, "ONE: ...the map's own label, which never flies").toBe(0);

    const up = S.filter((f) => f.handO != null);
    expect(up.length, "premise: the Moves row mounted").toBeGreaterThan(60);
    expect(up[0].handO!, "FADE-ROWS: the Moves row is invisible on the frame it mounts").toBeLessThan(0.02);
    expect(up.filter((f, i) => i && f.handO! < up[i - 1].handO! - 1e-6).length, "FADE-ROWS: ...and only grows").toBe(0);
    const sec = S.filter((f) => f.secO != null);
    expect(sec[0].secO!, "FADE: the board is invisible on the frame it mounts").toBeLessThan(0.02);
    expect(sec.filter((f, i) => i && f.secO! < sec[i - 1].secO! - 1e-6).length, "FADE: ...and its opacity only grows").toBe(0);
    expect(S.filter((f) => f.loose > 0 && f.t < land!).map((f) => +f.t.toFixed(3)), "NO-FLASH: no board row paints outside the reader section").toEqual([]);
    const seen = S.filter((f) => f.hand != null && f.handO! > 0.02 && f.open !== "faint");
    expect(seen.length, "premise: frames with the Moves row in sight").toBeGreaterThan(60);
    expect(span(seen.map((f) => f.hand!)), "STILL: ...nor does the Moves row, from its first visible frame").toBeLessThan(0.5);
    const faint = S.filter((f) => f.open === "faint" && f.rowsShown > 0);
    expect(faint.length, "premise: the board was faint for a few frames").toBeGreaterThan(3);
    expect(faint.filter((f) => f.rowsHidden < f.rowsShown).map((f) => +f.t.toFixed(3)), "FAINT: a faint board's rows are hidden, not merely transparent").toEqual([]);
    const asking = faint.filter((f) => f.askHit != null);
    expect(asking.length, "premise: the landing asks with #319's Answer for Points line while the board is faint").toBeGreaterThan(0);
    expect(asking.filter((f) => f.askHit).map((f) => +f.t.toFixed(3)), "ASK-FAINT: a tap on Answer for Points while faint does not reach the link").toEqual([]);
    expect(faint.filter((f) => f.secLive > 0).map((f) => [+f.t.toFixed(3), f.secLive]), "FAINT-INERT: no control in the reader section is live while faint").toEqual([]);

    const heads = S.filter((f) => f.head != null);
    expect(heads.length, "premise: the kicker was up").toBeGreaterThan(20);
    expect(span(heads.map((f) => f.head!)), "GLIDE: the kicker leaves from where it stood").toBeLessThan(0.5);
    expect(S.at(-1)!.open, "premise: nothing of the board's state outlives the arrival").toBe("");
  });

  test(`a restart (Book ${book}) breathes out, holds the old article while it fades, and lands inside the bounds`, async ({ page }) => {
    const settled = await settle(page, await bootTo(page, "Side Control Top", book, true));   // where the article sits
    await rigStart(page, "Mount Top");
    await page.evaluate(() => (window as any).__neural.resetRoll());
    const S = await record(page, 300);
    const pick = S[0].pick;
    expect(pick, "premise: the restart was directed").toBeTruthy();
    const E = pick! + S[0].kick!;
    if (book === "on") {
      expect(settled.article, "premise: the settled board shows its article").not.toBeNull();
      const fading = S.filter((f) => f.t < E && f.secO != null && f.secO > 0.01 && f.article != null);
      expect(fading.length, "premise: frames with the old board fading").toBeGreaterThan(30);
      // against the frame BEFORE the restart: the clears reflow the reader before the first recorded frame
      expect(Math.max(...fading.map((f) => Math.abs(f.article! - settled.article!))), "HOLD-ARTICLE: the fading article stays where it sat in its board").toBeLessThan(1);
    }
    const m = motion(S);
    expect(m.move, "BOUNDS: MOVE").toBeLessThanOrEqual(MOVE_PX[390]);
    expect(m.kick, "BOUNDS: KICK").toBeLessThanOrEqual(KICK_PX[390]);
    expect(m.zoom, "BOUNDS: ZOOM").toBeLessThanOrEqual(ZOOM_RATIO);
    // OPEN1: from a landing the breath out is held to its zoom speed and outlasts the 0.8 s kicker; the board waits for it
    // (the old HOLD window, between the breath out and the board, is empty now by design: the board mounts as it ends)
    expect(S[0].kick!, "premise: from a landing the board waits past the kicker, for the breath out").toBeGreaterThan(0.8);
    const widening = S.filter((f, i) => i && f.vw > S[i - 1].vw * (1 + 1e-6));
    expect(widening.length, "premise: the camera breathed out").toBeGreaterThan(10);
    expect(widening.at(-1)!.t, "BREATH: the board mounts only once the breath out is over (its last sliver, the frame at the reveal)").toBeLessThanOrEqual(E + 1 / 60);
    expect(S.at(-1)!.open, "premise: nothing of the board's state outlives the arrival").toBe("");
    expectOneName(S, pick!);
    // the rise, asked of the first opening until v1.422.0
    const rise = S.filter((f) => f.t >= E && f.t <= E + 0.8 && f.hand != null && f.node && f.handO! > 0.02 && f.open !== "faint");   // NG_CAM_OPEN_RISE 0.8 s
    expect(rise.length, "premise: rise frames with the Moves row up").toBeGreaterThanOrEqual(30);
    expect(span(rise.map((f) => f.hand! - f.node!.y)), "RIDE: the node stays a fixed distance above the Moves row through the rise").toBeLessThan(1.5);
    expect(rise[0].node!.y - rise.at(-1)!.node!.y, "premise: the node did rise").toBeGreaterThan(20);
    const heads = S.filter((f) => f.head != null);
    expect(Math.max(...heads.map((f, i) => (i ? Math.abs(f.head! - heads[i - 1].head!) : 0))), "GLIDE: the heading never moves more than 20px in one frame").toBeLessThan(20);
    const land = S.filter((f) => f.land != null).at(-1)!.land!, li = S.findIndex((f) => f.t > land + 1e-9), tail = S.slice(Math.max(0, li - 3), li), rates = S.map((f, i) => (i ? Math.abs(Math.log(f.vw / S[i - 1].vw)) * 60 : 0));
    expect(li, "premise: it landed").toBeGreaterThan(0);
    expect(Math.max(...tail.map((f, i) => (i ? Math.abs(Math.log(f.vw / tail[i - 1].vw)) * 60 : 0))), "SOFT: it touches down at rest").toBeLessThan(0.08 * Math.max(...rates));
  });

  test("reduced motion: a restart cuts twice, the overview then the landing, and its board is never styled", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await restartOn(page, "Mount Top", true);
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), "premise: reduced motion is emulated").toBe(true);
    await again(page);
    const S = await record(page, 300);
    // a change of VIEW is one a player could see: a hundredth of a pixel (the token's retirement re-states the
    // landing pose with float noise of 1e-10 world units, which is not a frame of motion; a snap is hundreds of px).
    // The overview is the FIRST frame's cut, so S[0] already shows it; every later change is counted.
    const moves = S.filter((f, i) => i > 0 && motion([S[i - 1], f]).move > 0.01);
    expect(moves.length, "premise: the camera cut to the landing").toBeGreaterThanOrEqual(1);
    expect(moves.map((f) => +f.el.toFixed(3)), "SNAP: after the overview the camera changes view on one frame only (the landing)").toHaveLength(1);
    expect(S.filter((f) => f.open !== "").length, "SNAP: the board is never styled").toBe(0);
    // OPEN1: the name does not travel either: it is the map's label beside its node from the frame it is named
    const pick = S.find((f) => f.pick != null)!.pick!, named = S.filter((f) => f.t >= pick + 0.1);
    expect(named.length, "premise: named frames").toBeGreaterThan(40);
    expect(S.filter((f) => f.tv).length, "STILL: under reduced motion the name never flies").toBe(0);
    // ...but where the PREVIOUS board's article is still up over its place: reduced motion leaves that board standing until the new one
    // is dealt, and the map writes no name under paint (POSNAME). Seen in 4 of 6 runs of this test
    const kick = S.find((f) => f.kick != null)!.kick!, under = (f: F) => f.copies === 0 && f.article != null && f.t < pick + kick + 1 / 60;
    expect(named.filter((f) => f.copies !== 1 && !under(f)).map((f) => `+${(f.t - pick).toFixed(3)}s: ${f.copies}`), "STILL: ...and it is one name on every frame, the label").toEqual([]);
  });
});
}

test.describe("the directed arrival: what it hands back", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("a clock that stops while the board is faint leaves no row hidden", async ({ page }) => {
    await bootTo(page, "Mount Top");
    const S = await recordUntil(page, (f) => f.open === "faint" && f.rowsShown > 0 && f.rowsHidden > 0, 240);   // the reveal: faint
    expect(S.at(-1)!.open, "premise: the board is faint when the clock stops").toBe("faint");
    expect(S.at(-1)!.rowsHidden, "premise: its rows are hidden").toBeGreaterThan(0);
    await page.waitForTimeout(1000);   // wall clock: nothing advances the app's own (a hidden tab, a stopped test clock)
    const hidden = await page.evaluate(() => {
      const a = (window as any).__neural;
      return [a._landFilmEl, a._landEl, a.optionsRef?.current, a._layerDockEl].filter((el: any) => el && el.isConnected && getComputedStyle(el).visibility === "hidden").length;
    });
    expect(hidden, "STALL: no board row is left hidden when nothing advances the opening").toBe(0);
  });

  test("a camera lease mid-arrival still takes the heading down", async ({ page }) => {
    await bootTo(page, "Mount Top");
    const before = await recordToPick(page, 0.5);   // the heading's kicker is up, before the board
    expect(before.at(-1)!.headO, "premise: the heading is up").toBeGreaterThan(0.9);
    await page.evaluate(() => (window as any).__neural.holdCamera(7));   // a share cue's or a session's flight
    await record(page, 360);   // to pick + 6.5
    // THE APP'S DECISION, clock-free: by the arrival's end the hand-off and the hide have both set the heading's target
    // to 0. Gated on the token a lease retires (review M1), neither ran and the target stayed "1" for good.
    expect(await page.evaluate(() => (window as any).__neural.evCenterRef.current.style.opacity), "HEADING: the arrival's end takes the heading down (its target opacity is 0)").toBe("0");
    // THE FADE ITSELF is the hand-off's CSS transition (NG_ARRIVE_HANDOFF, 0.7 s since OPEN1) on the document timeline, WALL clock,
    // while this recording pumps the game clock: CI's faster pump read 0.066 at the last sample, where this box's timeline
    // had run 2.4-4.0 s (CAM-CI). So it is read without pumping, until it settles, bounded at its own 1.8 s + 0.7 s.
    await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle((window as any).__neural.evCenterRef.current).opacity)),
      { message: "HEADING: ...and the heading's fade settles within its own 1.8 s transition (+0.7 s)", timeout: 2500, intervals: [25] }).toBeLessThan(0.05);
  });

  test("a pause during the arrival does not freeze the camera", async ({ page }) => {
    await bootTo(page, "Mount Top", "on", true);
    await recordToPick(page, 1.0);   // the place just lit, its zoom running, its board on its way
    await page.evaluate(() => (window as any).__neural.setPaused(true));   // the pane opens
    await record(page, 96);    // 1.6s with the game stopped
    await page.evaluate(() => (window as any).__neural.setPaused(false));  // ...and closes
    const S = await record(page, 300);
    const band = await page.evaluate(() => (window as any).__neural._viewRect());
    const end = S.at(-1)!;
    expect(end.node && end.node.y >= band.top && end.node.y <= band.bottom, `PAUSE: the camera frames the node in the band after the pause (node ${end.node?.y.toFixed(1)}, band ${band.top}-${band.bottom})`).toBe(true);
    expect(end.secO, "PAUSE: ...and the board came, whole, once the game ran again").toBe(1);
    expect(S.filter((f) => f.copies !== 1).map((f) => +f.el.toFixed(3)), "EXIT: ...and it is one name on every frame").toEqual([]);
  });

  test("a pause while a restart's name travels ends its flight for good (v1.422.0: the case above is the first opening's, whose name never flies)", async ({ page }) => {
    await restartOn(page, "Mount Top", true);
    await again(page);
    const before = await recordUntil(page, (f) => (f.tv?.p ?? 0) > 0.3, 200);
    expect(before.at(-1)!.tv?.p, "premise: the name is on its way").toBeGreaterThan(0.3);
    await page.evaluate(() => (window as any).__neural.setPaused(true));
    await record(page, 60);
    await page.evaluate(() => (window as any).__neural.setPaused(false));
    const S = await record(page, 200);
    expect(S.filter((f) => f.tv).length, "EXIT: after a pause mid-flight the name never flies again").toBe(0);
    // (none for the first 0.35 s, on v1.417.0 too: the board let in by the pause passes over the label, and the map names nothing under paint)
    expect(S.filter((f) => f.copies > 1).map((f) => +f.el.toFixed(3)), "EXIT: ...it is never there twice").toEqual([]);
    expect(S.slice(40).filter((f) => f.copies !== 1).map((f) => +f.el.toFixed(3)), "EXIT: ...and it is the label, once, from then on").toEqual([]);
  });

  test("rows whose reveal timer fires before the clock reaches the reveal are styled at once, never shown unstyled", async ({ page }) => {
    await bootTo(page, "Mount Top");
    await recordToPick(page, 0.72);   // a few frames short of the reveal (NG_ARRIVE_KICKER 0.8 s)
    const r = await page.evaluate(() => {
      const a = (window as any).__neural, op = a._camOpen;
      if (!op || !op.reveal || op.pick == null) return null;
      const early = op.pick + a.NG_ARRIVE_KICKER - a.now;
      op.reveal._fire();   // the reveal's own wall-clock timer, as a real browser can fire it: ahead of the rAF clock
      const rows = [a._landFilmEl, a._landEl, a.optionsRef?.current].filter((el: any) => el && el.isConnected && el.offsetHeight > 0);
      return { early, open: a.wrapRef.current.dataset.ngOpen || "", rows: rows.length, visible: rows.filter((el: any) => getComputedStyle(el).visibility !== "hidden").length };
    });
    expect(r, "premise: the arrival carries its reveal timer").not.toBeNull();
    expect(r!.early, "premise: fired before the clock reached the reveal").toBeGreaterThan(0);
    expect(r!.rows, "premise: the timer mounted the rows").toBeGreaterThan(0);
    expect([r!.open, r!.visible], "MOUNT: rows mounted before the reveal are styled at once: faint, and hidden").toEqual(["faint", 0]);
  });

  test("a pause between the pick and the reveal runs no wide zoom-out", async ({ page }) => {
    await bootTo(page, "Mount Top");
    await recordToPick(page, 0.5);   // before the reveal
    expect(await page.evaluate(() => (window as any).__neural._camOpen?.pick != null), "premise: the arrival has picked").toBe(true);
    await page.evaluate(() => (window as any).__neural.setPaused(true));
    await record(page, 30);
    await page.evaluate(() => (window as any).__neural.setPaused(false));
    const S = await record(page, 120);   // past beat 1's old deadline (pick + kick + 0.5)
    const widest = Math.max(...S.map((f, i) => (i ? f.vw / S[i - 1].vw : 1)));
    expect(widest, "PAUSE-EARLY: after the pause the view never widens (beat 1's zoom-out-and-back is retired with the arrival)").toBeLessThan(1.002);
  });

  test("two quick restarts do not pop the old board back to full", async ({ page }) => {
    await bootTo(page, "Side Control Top");
    await record(page, 300);
    await rigStart(page, "Mount Top");
    await page.evaluate(() => (window as any).__neural.resetRoll());
    // the first restart's board mid-rise: an instant read off the board itself (OPEN1: when it rises depends on the breath out)
    const A = await recordUntil(page, (f) => f.pick != null && f.t > f.pick + f.kick! && f.secO != null && f.secO > 0.3 && f.secO < 0.8, 300);
    expect(A.at(-1)!.secO!, "premise: the first restart's board is mid-fade").toBeLessThan(0.9);
    await rigStart(page, "Side Control Top");
    await page.evaluate(() => (window as any).__neural.resetRoll());
    const B = await record(page, 60);
    const all = [A.at(-1)!, ...B].filter((f) => f.secO != null);
    const up = Math.max(...all.map((f, i) => (i ? f.secO! - all[i - 1].secO! : 0)));
    expect(up, "HANDOFF: the old board fades on from where it stood, never back to full").toBeLessThan(0.1);
  });
});

test.describe("the directed arrival on desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a 2px drag during the first opening takes the camera at once, nothing takes it back, and the board still comes", async ({ page }) => {
    await bootTo(page, "Mount Top", "on", true);
    await recordToPick(page, 0.5);   // the whole map is on its way, its place not lit yet
    await page.mouse.move(900, 600); await page.mouse.down(); await page.mouse.move(902, 600);
    const [f1, f2] = await record(page, 2);   // the button is still down: the first 2px must already own the camera
    expect(Math.hypot(f2.cx - f1.cx, f2.cy - f1.cy) + Math.abs(Math.log(f2.vw / f1.vw)), "INPUT: the first 2px of a drag stop the directed camera at once").toBe(0);
    await page.mouse.move(930, 610, { steps: 5 }); await page.mouse.up();   // a pan, not a tap (a tap navigates)
    const after = await record(page, 360);   // through the reveal, the rise and the landing
    expect(after.at(-1)!.secO, "INPUT: ...the board still comes, whole").toBe(1);
    const moved = after.filter((f, i) => i && (f.cx !== after[i - 1].cx || f.cy !== after[i - 1].cy || f.vw !== after[i - 1].vw));
    expect(moved.length, "INPUT: after the drag the camera never moves on its own").toBe(0);
    const lit = after.filter((f) => f.t > f2.pick! + 1);   // NG_CAM_OPEN_GLIDE 0.9 s, and its fade in
    expect(lit.length, "premise: named frames after the drag").toBeGreaterThan(200);
    expect(lit.filter((f) => f.copies !== 1).map((f) => +f.el.toFixed(3)), "EXIT: ...and the place is named, once, where the drag left it").toEqual([]);
  });

  test("a drag mid-rise releases the board in 0.2s and leaves no state or transition behind", async ({ page }) => {
    await restartOn(page, "Mount Top", true);
    await again(page);
    const S = await recordUntil(page, (f) => f.pick != null && f.t >= f.pick + f.kick! + 0.4, 300);   // 0.4 s into the rise
    expect(S.at(-1)!.open, "premise: the board is mid-rise").toBe("board");
    expect(S.at(-1)!.tv?.p, "premise: the name is in flight").toBeLessThan(0.9);
    // POINT MOVED, CLAIM UNCHANGED (U55 b, 2026-10-28). Old: the drag started at (1300,760), which was map
    // beside the centred 902px article. The desktop dashboard now runs the sections to the right edge, so that
    // point is an article tile and the press was reading, not a drag. New: the right side of the node band,
    // which the reader keeps clear by design (article-dashboard.spec.ts pins that).
    // POINT MOVED AGAIN, CLAIM UNCHANGED (TOCR1, v1.404.3): the reading index stands in the RIGHT margin now (1216-1416 at 1440,
    // from 118 down), so (1300,160) is the index (PR #553's shard 3: a DIV, not the canvas). The band's left side, which the
    // index left, is the map.
    const at = { x: 140, y: 160 };
    // DASH-R4 (review finding 9e): the premise names what the point IS, the map's canvas, not only what it is not.
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at),
      "premise: the drag starts on the map (its canvas), not on an article tile or a game part").toBe("CANVAS");
    await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x + 2, at.y);
    await page.mouse.move(at.x + 30, at.y + 10, { steps: 5 }); await page.mouse.up();
    // OPEN1: the takeover ends the name's flight on its next frame: from then on it is the label, at rest, one copy
    const T = await record(page, 30);
    expect(T.filter((f) => f.tv).length, "EXIT: a drag mid-flight ends the name's flight: no frame after it draws it flying").toBe(0);
    expect(T.filter((f) => f.copies !== 1).map((f) => +f.el.toFixed(3)), "EXIT: ...one name on every frame, the label").toEqual([]);
    await page.waitForTimeout(700);   // the release is a CSS transition: wall clock
    const left = await page.evaluate(() => {
      const a = (window as any).__neural, wrap = a.wrapRef.current, sec = a._readerEl || a._reader?.root;
      return { open: wrap.dataset.ngOpen || "", vars: wrap.style.getPropertyValue("--ng-open-o"), dur: getComputedStyle(sec).transitionDuration, o: getComputedStyle(sec).opacity };
    });
    expect(left, "RELEASE: no state, no transition and a fully shown board after the release").toEqual({ open: "", vars: "", dur: "0s", o: "1" });
  });
});

/** Mount Top's content with two clips, so the landing has a Videos row (the harness serves `{}` for every chunk). */
const withFilm = (page: Page, title: string) => page.evaluate((title) => {
  const w = window as any, a = w.__neural, n = a.nodes.filter((x: any) => x.ty === "positions" && x.rep && x.t === title)[0];
  w.NG_CONTENT ||= {}; w.NG_CONTENT.decks ||= {};
  const keys = [...new Set([n, n.pi >= 0 ? a.nodes[n.pi] : null].filter(Boolean).map((m: any) => a.deckKeyFor(m).key))];
  for (const key of keys) {
    w.NG_CONTENT.decks[key] = { cat: "Position", role: "Top", lead: "Opening fixture: a real Videos row.",
      principles: ["Keep the connection while your partner changes direction."],
      clips: [{ id: "aQ2vFXXBn-o", title: "First mounted demonstration" }, { id: "aQ2vFXXBn-o", title: "Second mounted demonstration" }] };
    a.onContentReady(key);
  }
  return keys;
}, title);

// v1.253.0 (U114 a): Book off was a saved state with no way back, and it is no longer read; its variant is retired.
for (const book of ["on"] as const) {
test.describe(`the directed arrival with a Videos row, Book ${book}`, () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test(`the film fades and rides once, with the section, and is hidden while faint (Book ${book})`, async ({ page }) => {
    await restartOn(page, "Mount Top");
    expect((await withFilm(page, "Mount Top")).length, "premise: the content is authored").toBeGreaterThan(0);
    await again(page);
    const { S, E } = await recordRestart(page, 282);
    const withF = S.filter((f) => f.t >= E && f.t <= E + 0.8 && f.film != null);   // NG_CAM_OPEN_RISE 0.8 s (OPEN1)
    expect(withF.length, "premise: the Videos row mounted with the board").toBeGreaterThanOrEqual(40);
    const seen = withF.filter((f) => f.filmVis !== "hidden" && f.filmO! > 0.02 && f.secO != null && f.hand != null);
    expect(seen.length, "premise: rise frames with the film, the section and the Moves row up").toBeGreaterThanOrEqual(36);
    expect(Math.max(...seen.map((f) => Math.abs(f.filmO! - f.secO!))), "FILM-FADE: the film's effective opacity is the section's (it fades once)").toBeLessThan(0.01);
    expect(span(seen.map((f) => f.hand! - f.film!)), "FILM-RIDE: the film-to-Moves distance is constant through the rise (it rides once)").toBeLessThan(1.5);
    const faint = S.filter((f) => f.t >= E && f.open === "faint" && f.film != null);
    expect(faint.length, "premise: faint frames with the film mounted").toBeGreaterThan(3);
    expect(faint.filter((f) => f.filmVis !== "hidden").map((f) => +f.t.toFixed(3)), "FILM-FAINT: the film is hidden while the board is faint").toEqual([]);
  });
});
}

test.describe("the one name at 390x631 (OPEN1)", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true });

  test("the state's name travels as one text, takes no tap on its way, and at rest the reader's controls and the seat star take theirs", async ({ page }) => {
    await restartOn(page, "Mount Top", true);
    await again(page);
    const S: F[] = [], hits: string[] = [];
    let probed = 0;
    for (let i = 0; i < 282; i++) {
      const f = await frame(page); S.push(f);
      // three instants in flight: what a tap at the drawn name's middle reaches (CLAUDE.md 6.1: elementFromPoint, on real layout)
      if (f.tv?.name && probed < 3 && f.tv.p > 0.2 + probed * 0.25) {
        probed++;
        const n = f.tv.name, r = await page.evaluate(({ x, y }) => {
          const a = (window as any).__neural, el = document.elementFromPoint(x, y) as HTMLElement | null, n = a.nodes[a.currentPos];
          return { tag: el?.tagName || null, centre: !!el && a.evCenterRef.current.contains(el), star: !!el?.closest("[data-seat-star]"),
            stars: document.querySelectorAll(`[data-seat-star="${n.idx}"],[data-seat-star="${n.pi}"]`).length };
        }, { x: n.x + n.w / 2, y: n.y - n.px * 0.35 });
        if (r.centre || r.star || r.stars) hits.push(`p ${f.tv.p.toFixed(2)}: ${JSON.stringify(r)}`);
      }
    }
    expect(probed, "premise: three instants in flight were probed").toBe(3);
    expect(hits, "HIT: in flight, a tap where the name is reaches what is under it (the map, or the hand), never the name: no element of it, and no seat star yet").toEqual([]);
    expectOneName(S, S.find((f) => f.pick != null)!.pick!);
    // at rest, the controls are the reader's as before: a Moves card is hit at its middle, and the label's seat star is back
    const rest = await page.evaluate(() => {
      const a = (window as any).__neural, card = a.optionsRef.current?.querySelector("[data-tech]") as HTMLElement | null, n = a.nodes[a.currentPos];
      const c = card?.getBoundingClientRect(), star = document.querySelector(`[data-seat-star="${n.idx}"],[data-seat-star="${n.pi}"]`) as HTMLElement | null, sr = star?.getBoundingClientRect();
      const hit = (r: DOMRect | undefined, el: HTMLElement | null) => { if (!r || !el) return null; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === el || el.contains(t)); };
      return { card: hit(c, card), star: sr && { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 }, starO: star ? +getComputedStyle(star).opacity : null };
    });
    expect(rest.card, "HIT: at rest a Moves card is hit at its middle").toBe(true);
    // (the star's by a tap: on a touch screen its place on the reading column's ground lies over it, v1.436.11)
    expect(rest.star, "HIT: ...and the label's seat star is back").toBeTruthy();
    await page.touchscreen.tap(rest.star!.x, rest.star!.y);
    await expect(page.locator("[data-list-picker]"), "HIT: ...and a tap at its middle opens its menu").toHaveCount(1);
  });
});

test.describe("the one name at 390x844 and 1440x900 (OPEN1)", () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) test(`${viewport.width}x${viewport.height}: a restart's one name from the pick to rest, travelling from the heading to the label`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await restartOn(page, "Mount Top", true);
    await again(page);
    const { S, pick } = await recordRestart(page);
    expectOneName(S, pick);
  });
});
