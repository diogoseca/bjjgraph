import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { barTakes, journey, masterListSeam } from "../dsl";

/**
 * EVERY PICK OF YOUR NEXT NEW TECHNIQUE PREPARES FOR A ROLL THAT STARTS STANDING (PLAN2, v1.398.0; the owner's U270 a, 9 Dec 2026:
 * "can we do all ubiquitously now 'Rolls that start standing, as in a match' … and mark 'b / Rolls that start in a scramble on
 * the ground' … as a coming soon tagged feature switch in settings?").
 *
 * THE CLAIMS, pressed as a player does (a real mouse at 1074x796, a touch tap at 390x631, each at a measured point the control
 * owns; the keyboard at 1074x796):
 *  1. DAY ONE: a player with no answer at all opens Practice on the value order from standing, a win +1 and a loss -1 (the
 *     plan's `value`: start standing-position, weight 1 since v1.402.0, LOSS4; 0, win chance only, until then), with no fallback
 *     named. Its places are, in order, the ones the units freeze for a new player (tests/artifacts/plan_value_first20.json, "gi
 *     fresh"), standing among the first two: under v1.423.0's price (winning plus half the share of the game) side control from
 *     below comes just before standing in the gi, and standing first in no-gi; until then standing was first in both. Until v1.398.0 this player got the weak spots (`orderStatus` "empty", order "oldest"): VISION1's one gap.
 *     A FAST TAPPER TOO (round 2, PR #523's reader, M1): the planner's chunk is held past the press (the warm-up lives in it, so
 *     the press lands before any price, by construction) and then let through. The empty frame waits for the one price that settles
 *     the first place (v1.424.4), and the card it opens stays: one card shown, the priced plan's first place, and the rest of the
 *     price puts its places behind it. A planner later than the frame's 3 s opens the traffic order's card, and that card stays
 *     too, the priced places behind it. A session with one answer (its first place's moves confirmed; the CPU slowed 20x
 *     through CDP so the price is still out when the answer lands) keeps its rows and the plan it opened with.
 *     A DAY THAT OPENS ON MOVES (v1.400.0; CI run 49243864412 met the two sides of the price's race disagreeing): the page
 *     opens the priced plan's first place, as the button does and as a session priced before the press opens. Moves due at the
 *     first place (no card there) stay open through the landing; and a day of
 *     moves alone (no deck of cards at all) takes the priced plan, where it kept the traffic order and its value pending.
 *  2. "MORE NEW CARDS" says it prepares for the same roll: "More new cards · for rolls that start standing". On a DAY OF REVIEWS
 *     (a player owing more than the goal) the open still prices nothing (v1.340.0's rule, practice-order.spec.ts) and the button
 *     says the same words. Its decks are priced after the frame, in slices, once the button is first in view, NEVER INSIDE A
 *     PRESS (round 2, M2: listeners on either side of every click read the solve count, and no click's own task made one); one
 *     solve in all, and the press adds ten by value. A press before the price is in says so on the button ("finding the best…",
 *     the CPU slowed 20x so the press lands first) and is answered once: a second press while it waits adds nothing more, and
 *     the event goes once, with the ranking that was really used ("worth", L3). The deck the press opens says why it is here in
 *     the value's words (M3). After ten presses (100 decks) the button says why it stops (L9; the mouse size only).
 *  3. THE SETTINGS ROW ("New techniques prepare you for", the Practice group, whose id is `flashcards`): standing is chosen; the scramble is shown, tagged "Coming
 *     soon", read as an unavailable radio, reached by the arrows and never chosen by a mouse, a touch tap, Space, Enter or an
 *     arrow; a press on it says why in a line (so it is never a dead target), brought into view, and a second press or Space says
 *     it again (the line's text changes: round 2, L7; the same text written again is not read again). Opening the row and pressing it writes NO setting
 *     and NO stored key, and fires no event and no beat. At 390x631 the card is a 44 px target whose edges are its own.
 *
 * MUTANTS (each against a green control, the source restored byte for byte after; reports/planner.md, PLAN2):
 *  P1  the "empty" gate back in ngPracticeItems (a record with no answer is not a session)  → claim 1 red, both sizes
 *  P2  "More new cards" back to the weak spots (`moreFrom` never "worth")                     → units only: tests/plan_blend.test.mjs,
 *      "More new cards come by value…" (not run against this journey)
 *  P3  the scramble an ordinary choice: choiceCards' soon guards gone, the row picks and stores like Answer mode → claim 3 red
 *      at "the press chooses nothing", mouse and touch
 *  P3b the arrows' guard alone gone, the row storing like Answer mode (a press and Space still say why) → claim 3 red at "an arrow
 *      reaches the scramble and does not choose it", the keyboard (mouse size; the touch size presses no key)
 *  P4  the row writes its choice when drawn (`planStart` stored)                               → claim 3 red, both sizes
 * MUTANTS, round 2 (the same way, both sizes unless said; reports/planner.md, PLAN2 round 2):
 *  M1R `ready` never takes the priced plan (`_practiceValueLanded` returns at once)        → claim 1's fast tapper red at "the priced plan is the session's"
 *  M1T `_practiceTouched` always false (a touched session re-planned)                      → claim 1's one answer red at "and the plan it opened with"
 *  M2R More's solve back inside the call that asked (practice-queue.src.js, `lazy` ignored) → the press before the price red at "both presses
 *      landed" (the price, solved whole in the task that first saw the button, was in before the press, whose deck put More behind ≡).
 *      "No solve inside a press" STAYED GREEN under it: that solve runs in the sighting's task, not a press. The unit pins `lazy`
 *  M3R More's rows keep the weak spots' reasons (gameplan.src.js)                          → claim 2 red at "the deck it opened says why…"
 *  L7R the second press writes the same line                                               → claim 3 red at "a second press says it again"
 *  L9R no stop words (the button greys without one)                                        → claim 2 red at "it says why it stops" (mouse size)
 * MUTANTS, v1.400.0 (the late landing on a day that opens on moves; built, the served neural.js by sha256, the source restored after):
 *  KA  `ready` takes the "still empty" branch first again → "a day of moves alone" red at "the priced plan is the session's", both sizes
 *  KC  no opening as the button after the landing        → "a day of moves alone" red at "it opens on the priced plan's first place"
 *      (nothing open) and "moves due at the first place" red at "the landing opens…" (Closed Guard, bottom), both sizes
 *  KK  that opening only for a day of no deck of cards   → practice-list-route.spec.ts's G8, the price forced late, red 3 of 3 (Closed
 *      Guard, bottom); not run against this journey
 *  KM  `_masterStep` not marking a step from cloze to cloze as the player's move (the landing fix alone) → "a step to the next
 *      place's moves" red at "the place the player stepped to is still the one open" (Mount, bottom), both sizes
 * NOT covered here: which places come after the first visit (tests/plan_blend.test.mjs freezes the first 20 for every sample
 * player, and checks More new cards' order against FLOW's own pricer).
 */

type W = any;
const ROW = "[data-plan-start]";
const pick = (v: string) => `[data-plan-start-pick="${v}"]`;
const PANEL = '[role="tabpanel"]';
const NOTE = "Coming soon. Until then, every new technique is picked for rolls that start standing.";
const WORTH_WHY = "New cards, picked for how much they help you win and how often they come up in rolls.";
const MORE = "[data-plan-more]";

/** Hold the planner's chunk (gameplan.js) until `release()`: the warm-up lives in it, so nothing is priced while it is held.
 *  Armed after boot (boot's routes come first; this one wins: list-deck.spec.ts does the same) and counted (§6.4). */
async function holdPlanner(page: Page) {
  let release!: () => void, asked = 0;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route("**/app/gameplan.js*", async (route) => { asked++; await gate; await route.continue(); });
  return { release: () => release(), asked: () => asked };
}

/** The Practice count line's every text, in order, from now on (the page's own words: "by how often…" is the traffic order). */
const countLines = (page: Page) => page.evaluate(() => {
  const w = window as W, seen: string[] = (w.__countLines = []);
  const read = () => { const e = document.querySelector('[data-practice-details] [data-session-section="Practice"]'); const t = e ? (e.textContent || "") : "";
    if (t && seen[seen.length - 1] !== t) seen.push(t); };
  new MutationObserver(read).observe(document.body, { subtree: true, childList: true, characterData: true });
});

/** A day of reviews (a player owing more than the goal), Practice open on its worth plan. */
async function bootReviews(page: Page, touch: boolean, beforeOpen?: () => Promise<void>) {
  // read at test time, never at module load: a shard holds only source/public (practice-order.spec.ts does the same)
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs");
  const fx = orderFixture(resolve(__dirname, "../../source/public/static/neural"));
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d; }, fx.day);
  const j = journey(page);
  await j.boot("/", { initialState: fx.blob });
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural;
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum);
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true);
  await press(page, j, ".ng-logo", "open the drawer", touch);
  // the plan as it is in the frame it lands (an animation frame runs before the button's first sighting is reported, and More's
  // price runs after that): what the open itself did
  await page.evaluate(() => {
    const w = window as W; w.__firstPlan = null;
    const tick = () => { const a = w.__neural, s = a && a._session, p = s && s.plan;
      if (p && p.order === "worth") { w.__firstPlan = { value: p.value && p.value.status, newCards: p.newCards, moreFrom: p.moreFrom, morePrice: !!p.morePrice,
        solves: a._gameplanRuntime.ngPracticeCounts().solves, keys: s.keys.slice() }; return; }
      requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  if (beforeOpen) await beforeOpen();
  await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
  await expect.poll(() => page.evaluate(() => (window as W).__firstPlan), { timeout: 60_000, message: "the plan lands" }).not.toBeNull();
  const open = await page.evaluate(() => (window as W).__firstPlan);
  expect([open.value, open.newCards, open.moreFrom, open.morePrice], "premise: a day of reviews, More new cards not priced yet").toEqual(["unused", 0, "weak-spots", true]);
  expect(open.solves, "the open priced nothing").toBe(0);
  return { j, open };
}

/** Listeners on either side of every click (capture first, bubble last): the solves made inside each click's own task. */
const watchClicks = (page: Page) => page.evaluate(() => {
  const w = window as W, rt = w.__neural._gameplanRuntime, log: number[] = (w.__clickSolves = []);
  let s0 = 0;
  document.addEventListener("click", () => { s0 = rt.ngPracticeCounts().solves; }, true);
  document.addEventListener("click", () => { log.push(rt.ngPracticeCounts().solves - s0); });
});
/** Every `neural_find_more_weaknesses` the app sends from here on, with its properties. */
const watchMore = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, o = a.track.bind(a), log: W[] = (a.__moreSent = []);
  a.track = (n: string, d: W) => { if (n === "neural_find_more_weaknesses") log.push(d); return o(n, d); };
});

/** Press at the control's measured centre, which must be its own (a real mouse, or a touch tap). With a card up in Master the
 *  game (PUX1), "More new cards" is on the list behind the card, so the journey opens the list first. SINCE U280 d (the owner,
 *  10 Dec 2026: "There is no way to the list or to Compare practice choices until the daily goal is met - there shouldnt ever
 *  be") the card has no press to its list: route 4's title (the open place's row, a "Guess the moves" card's ⌄, the open deck's
 *  own row), which stood here, is gone, so the journey takes the app's one seam to the list (`masterListSeam`, what the app's
 *  own doors call), as the other journeys do. Run first on the build without route 4: red at the title's press (no ⌄, and the
 *  header took no press). */
async function unfold(page: Page) {
  await masterListSeam(page);
}
async function press(page: Page, j: ReturnType<typeof journey>, sel: string, what: string, touch: boolean) {
  await barTakes(page);
  if (await page.locator("[data-master-dock]").isVisible() && !(await page.locator(sel).first().isVisible()))
    await unfold(page);
  await page.locator(sel).first().scrollIntoViewIfNeeded();
  const at = await page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null;
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 };
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + ">" : "nothing", x, y };
  }, sel);
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true);
  if (touch) await page.touchscreen.tap(at.x, at.y);
  else await j.clickByMouse(sel, what);
}

/** Two presses back to back on one control (a double press), after the same hit check `press` makes. */
/** Two presses back to back, as a player's double press is: measured at the control's centre (the list first when it is behind the card),
 *  then sent as ONE batch of input events (mouse: a move, down, up, down, up; touch: start, end, start, end), so no round trip of
 *  the test runs between the presses. ONE BATCH, NOT TWO PRESSES (PLAN4, 14 Dec 2026): as two awaited presses, a round trip of
 *  the test ran between them, and More's price (it starts when the button is first in view, `moreSeen`: on this card, when the
 *  list is shown through the app's seam, `unfold` / `masterListSeam`; the card has no ≡) lands at 20x CPU 78 to 114 ms after the
 *  second press here; on dev 2018450c0's e2e-full (shard 3, 10 Dec) it landed between them: the first press was answered (ten decks,
 *  the first open) and the second fell on the card ("both presses landed": 1). With 200 ms between the two presses that red
 *  comes 2 runs of 3 by mouse; batched, 0 of 6 at both sizes, the two presses 30 to 40 ms apart. What is left is the FIRST
 *  press's own margin (the price must still be out when the batch lands): the scroll and the measure are one evaluate for that,
 *  and a 300 ms wait before the batch loses it by mouse (3 of 3), named at "premise: the press landed before the price". */
async function doublePress(page: Page, j: ReturnType<typeof journey>, sel: string, what: string, touch: boolean) {
  if (await page.locator("[data-master-dock]").isVisible() && !(await page.locator(sel).first().isVisible()))
    await unfold(page);
  const at = await page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null;
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 };
    el.scrollIntoView({ block: "nearest" });
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + ">" : "nothing", x, y };
  }, sel);
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true);
  const cdp = await page.context().newCDPSession(page);
  try {
    if (touch) {
      const p = [{ x: at.x, y: at.y, radiusX: 1, radiusY: 1, force: 1, id: 1 }];
      const t = (type: string) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchStart" ? p : [] });
      await Promise.all([t("touchStart"), t("touchEnd"), t("touchStart"), t("touchEnd")]);
    } else {
      const m = (type: string) => cdp.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: type === "mouseMoved" ? "none" : "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
      await Promise.all([m("mouseMoved"), m("mousePressed"), m("mouseReleased"), m("mousePressed"), m("mouseReleased")]);
    }
  } finally { await cdp.detach(); }
}

/** Bring a control wholly into the Settings panel by a real wheel over the panel, and wait until it holds still. */
async function intoPanel(page: Page, j: ReturnType<typeof journey>, sel: string) {
  for (let i = 0; i < 30; i++) {
    await j.scrollSettled(sel);
    const r = await page.locator(sel).boundingBox(), p = (await page.locator(PANEL).boundingBox())!;
    if (r && r.y >= p.y && r.y + r.height <= p.y + p.height) return;
    await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
    await page.mouse.wheel(0, r && r.y < p.y ? -160 : 160);
  }
  throw Error(`${sel} never came wholly into the Settings panel`);
}

/** Every stored key and value, and every setting's write stamp. */
const stored = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, ls: Record<string, string | null> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; ls[k] = localStorage.getItem(k); }
  return { ls, stamps: { ...(a._settingsAt || {}) } as Record<string, number> };
});
/** What the row shows: each card's checked and disabled state, the line a press writes. */
const row = (page: Page) => page.evaluate(([r, s, t]) => {
  const card = (v: string) => document.querySelector(`${r} [data-plan-start-pick="${v}"]`);
  return { standing: card("standing")?.getAttribute("aria-checked"), scramble: card("scramble")?.getAttribute("aria-checked"),
    disabled: card("scramble")?.getAttribute("aria-disabled") ?? null, focus: (document.activeElement as HTMLElement | null)?.getAttribute(s) ?? null,
    note: document.querySelector(`${r} .ng-set-soon`)?.textContent?.trim() ?? null, raw: document.querySelector(`${r} .ng-set-soon`)?.textContent ?? null,
    tag: card("scramble")?.querySelector(t)?.textContent ?? null };
}, [ROW, "data-plan-start-pick", ".ng-set-tag"] as const);

/** Count every event, beat and setting write from here on (the app's own three doors). */
const spy = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural;
  a.__plan2Spy = [];
  for (const f of ["track", "fx", "set"]) { const o = a[f].bind(a); a[f] = (...x: W[]) => { a.__plan2Spy.push(f + " " + x[0]); return o(...x); }; }
});
const spied = (page: Page) => page.evaluate(() => (window as W).__neural.__plan2Spy as string[]);

/** The places a new player's first session visits, in order: the units' frozen list of what it asks (each ask "… @ place" or a card) */
const DAY_ONE: string[] = [...new Set((JSON.parse(readFileSync(resolve(__dirname, "../../tests/artifacts/plan_value_first20.json"), "utf8"))
  .players["gi fresh"].first20 as string[]).filter((x) => x.includes(" @ ")).map((x) => x.split(" @ ")[1]))];
async function bootFresh(page: Page) {
  const j = journey(page);
  await j.boot("/");
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural;
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum);
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true);
  return j;
}

/** A player who knows moves and has answered no card: six moves due at each of `PLACES`. The default is practice-card-over.spec.ts's
 *  player (practice-list-route.spec.ts's "Guess the moves" one too), six due at each of three places: A DAY OF MOVES ALONE, its
 *  session holds no deck of cards (`keys` empty) */
async function bootMoves(page: Page, PLACES = ["Side Control|Bottom", "Mount|Bottom", "Closed Guard|Bottom"]) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d; }, 20774);
  const j = journey(page, { answerMode: "classic" });
  await j.boot("/", { initialState: { v: 2, explored: PLACES } });
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural;
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum);
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true);
  await page.evaluate((places: string[]) => {
    const a = (window as W).__neural, d = a._epochDay();
    a.moves = a.moves || {};
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || [];
      const r = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {});
      dl.slice(0, 6).forEach((m: string, n: number) => { r[m] = [d - 1 - n, 7, d - 8 - n, 1, 7, 7]; });
    }
    a._movesRev = (a._movesRev || 0) + 1;
    a._saveProgress(); a._flushSave();
    a.setPaused(true);
  }, PLACES);
  return j;
}
/** The fast tapper's press (claim 1): the planner held, the drawer opened, Master the game pressed, then the planner let through;
 *  every plan the session mounts is logged as it is mounted (`__mounts`: its value, and how many decks of cards it holds) */
async function pressedBeforeThePrice(page: Page, j: ReturnType<typeof journey>, touch: boolean) {
  const held = await holdPlanner(page);
  await press(page, j, ".ng-logo", "open the drawer", touch);
  await expect.poll(held.asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
  await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
  await expect(page.locator("[data-practice-page]")).toHaveCount(1);
  expect(await page.evaluate(() => !!(window as W).__neural._gameplanRuntime), "premise: the press landed before the planner, so before any price").toBe(false);
  await page.evaluate(() => {
    const a = (window as W).__neural, o = a._practiceAppend, log: W[] = (a.__mounts = []);
    a._practiceAppend = function (this: W, s: W, ...x: W[]) { const r = o.call(this, s, ...x); if (s.plan) log.push([s.plan.value && s.plan.value.status, s.keys.length]); return r; };
  });
  held.release();
}
/** Every ask the page shows from now on, in order: the place whose moves are asked, or the card's deck and number; nothing while the
 *  empty frame waits (`aria-busy`). A card that is replaced is a second entry */
const watchAsks = (page: Page) => page.evaluate(() => {
  const w = window as W, a = w.__neural, seen: string[] = (w.__asks = []);
  const read = () => { const s = a._session, e = document.querySelector("[data-master-ask]:not([hidden]) :is([data-cloze],[data-mini-deck])") as HTMLElement | null;
    if (!s || !e || e.closest("[aria-busy]") || !e.offsetParent) return;
    const t = s.czOpen != null ? "moves at " + s.czOpen : "a card of " + s.keys[s.idx] + ", " + ((a._deckState || {})[s.keys[s.idx]]?.idx || 0);
    if (seen[seen.length - 1] !== t) seen.push(t); };
  new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "aria-busy", "style"] });
});
/** The open plan still waits on a price: none in, or the first alone (`_priceDue`) */
const priceOut = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, p = a._session?.plan; return !!p && p.order === "worth" && a._priceDue(p); });
/** The plan's price as the session holds it */
const priceOf = (page: Page) => page.evaluate(() => (window as W).__neural._session?.plan?.value?.status ?? null);
/** What the page has open against the priced plan's first place (its first visit), and the place its button would open */
const openAt = (page: Page) => page.evaluate(() => {
  const s = (window as W).__neural._session, v0 = s.plan.visits[0] && s.plan.visits[0].seat;
  return { open: s.czOpen === v0 ? "the first place" : s.czOpen ?? "nothing", button: s.first && s.first.seat === v0 ? "the first place" : s.first ? s.first.seat : null, keys: s.keys.length, moved: !!s.moved, list: !!s.list };
});

for (const [w, h, touch] of [
  [1074, 796, false],
  [390, 631, true],
] as [number, number, boolean][])
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });

    test(`day one: a player with no answer is dealt by value from standing, the frozen places in order (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      expect(await page.evaluate(() => Object.keys((window as W).__neural.srs || {}).length), "premise: not one answer stored").toBe(0);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      // the drawer's Practice row counts the plan, which warms the value up after the frame; the tap then plans from it
      await expect.poll(() => page.evaluate(() => { const rt = (window as W).__neural._gameplanRuntime; return !!(rt && rt.ngPracticeCounts().warmed > 0 && !rt.ngPracticeCounts().pending); }),
        { timeout: 90_000, message: "the value warmed up for a player with no answer" }).toBe(true);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000, message: "the plan lands" }).toBe("worth");
      const r = await page.evaluate(() => {
        const a = (window as W).__neural, p = a._session.plan;
        return { orderStatus: p.orderStatus, value: p.value && [p.value.status, p.value.start, p.value.lam], places: p.visits.map((v: W) => v.seat), gi: a._giMode,
          beats: a.beats.filter((b: W) => b.beat === "practice_order_fallback").map((b: W) => b.reason), due: p.dueCards,
          kinds: [...document.querySelectorAll("[data-session] [data-session-row]")].map((x) => x.getAttribute("data-practice-kind")) };
      });
      expect(r.orderStatus, "the value order, not a fallback").toBe("ok");
      expect(r.value, "priced for a roll from standing, a win +1 and a loss -1 (LOSS4)").toEqual(["ok", "standing-position", 1]);
      expect(r.beats, "no fallback named").toEqual([]);
      expect(r.due, "nothing is owed").toBe(0);
      expect(r.kinds.length, "a session is served").toBeGreaterThan(0);
      expect(r.kinds.every((k: string | null) => k === "new"), "of new things").toBe(true);
      expect(r.gi, "premise: a new player rolls in the gi, the frozen list's ruleset").not.toBe("nogi");
      expect(r.places, "the places the units freeze for a new player, in their order").toEqual(DAY_ONE);
      expect(DAY_ONE.slice(0, 2), "standing is one of the first two").toContainEqual(expect.stringMatching(/^Standing Position\|/));
      // claim 2: the fold's button names the roll its decks prepare for
      await expect(page.locator("[data-plan-more]"), "More new cards, by the same rule").toHaveText("More new cards \u00b7 for rolls that start standing");
    });

    // claim 1, a FAST TAPPER (round 2, M1): pressed with the planner still held, so before anything is priced
    test(`a press before the value is priced: the empty frame waits for it, and the priced first place is the one card shown (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      const held = await holdPlanner(page);
      expect(await page.evaluate(() => !!(window as W).__neural._gameplanRuntime), "premise: no planner yet").toBe(false);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      await expect.poll(held.asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
      await countLines(page);
      await watchAsks(page);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect(page.locator("[data-practice-page]")).toHaveCount(1);
      expect(await page.evaluate(() => !!(window as W).__neural._gameplanRuntime), "premise: the press landed before the planner, so before any price").toBe(false);
      held.release();
      await expect.poll(() => page.evaluate(() => { const p = (window as W).__neural._session?.plan; return p && p.value ? p.value.status : null; }),
        { timeout: 90_000, message: "the priced plan is the session's" }).toBe("ok");
      const lines: string[] = await page.evaluate(() => (window as W).__countLines);
      expect(lines.some((t) => /new, by how often they come up in your rolls/.test(t)), `premise: its first plan was the traffic order, under the frame (${JSON.stringify(lines)})`).toBe(true);
      await expect(page.locator('[data-practice-details] [data-session-section="Practice"]'), "and now says the value").toContainText("new, by how much and how often they help");
      const r = await page.evaluate(() => { const a = (window as W).__neural, p = a._session.plan; return { first: p.visits[0] && p.visits[0].seat, start: p.value.start }; });
      expect(r, "the priced plan's first place, priced from standing").toEqual({ first: DAY_ONE[0], start: "standing-position" });
      await expect(page.locator("[data-master-start]"), "the page's button names it").toContainText(DAY_ONE[0].split("|")[0]);
      // and the card card first had opened (PUX1, the traffic order's place) is drawn again at that place, its moves first (L2)
      await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return s.list ? "the list" : s.czOpen != null ? "moves at " + s.czOpen : "a card at " + s.keys[s.idx]; }),
        { timeout: 30_000, message: "the page opens on its first place's moves" }).toBe("moves at " + DAY_ONE[0]);
      expect(await page.evaluate(() => (window as W).__asks), "and showed no other card before it").toEqual(["moves at " + DAY_ONE[0]]);
    });

    // WHAT HAS BEEN SHOWN STAYS (v1.424.4): the planner comes after the frame's 3 s, so the page opens on the traffic order's first
    // place (a card at once is worth more than the best one later). When the price lands, that card stays, and the priced places
    // follow it. Until v1.424.4 the priced first place replaced it, whenever the price landed
    test(`a planner later than the frame: the card it opened stays when the price lands, the priced places after it (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      const held = await holdPlanner(page);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      await expect.poll(held.asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
      await watchAsks(page);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect(page.locator("[data-practice-page]")).toHaveCount(1);
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session.frame), { timeout: 10_000, message: "the frame gave way at 3 s" }).toBe(false);
      held.release();
      await expect.poll(() => priceOf(page), { timeout: 90_000, message: "the whole price is in the session's plan" }).toBe("ok");
      await page.evaluate(() => new Promise((r) => setTimeout(() => requestAnimationFrame(() => setTimeout(r, 0)), 0)));
      const r = await page.evaluate(() => { const a = (window as W).__neural, s = a._session, seats = (p: W) => p.visits.map((v: W) => v.seat);
        return { asks: (window as W).__asks as string[], open: s.czOpen as string | null, places: seats(s.plan) as string[], priced: seats(a.planSummary()) as string[], asked: s.plan.newCards + (s.plan.moves || []).length }; });
      expect(r.asks, "one card shown, and never replaced").toHaveLength(1);
      expect(r.priced.slice(0, 2), "premise: the price puts another place first").toEqual(DAY_ONE.slice(0, 2));
      expect(r.places[0], "premise: which is not the one the page opened").not.toBe(DAY_ONE[0]);
      expect(r.open, "its moves are still the ones asked").toBe(r.places[0]);
      expect(r.places.slice(1), "after it, the priced places in their order").toEqual(r.priced.filter((s) => s !== r.places[0]).slice(0, r.places.length - 1));
      expect(r.asked, "a whole day of it").toBeGreaterThanOrEqual(20);
    });

    // claim 1, ONE ANSWER BEFORE THE PRICE (round 2, M1): the CPU slowed 20x before the planner is let through, so the answer lands
    // while the price is still out; the session keeps its rows and the plan it opened with
    test(`a session with one answer keeps its rows when the value lands (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      const held = await holdPlanner(page);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      await expect.poll(held.asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect(page.locator("[data-practice-page]")).toHaveCount(1);
      const cdp = await page.context().newCDPSession(page);
      try {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 });   // before the planner is let through: its warm-up is slowed too
        held.release();
        await expect.poll(() => priceOut(page), { timeout: 90_000, message: "a plan is mounted, its price still out" }).toBe(true);
        // one answer: the page opens its first place on its moves by itself (card first, PUX1), else its button does (`startMaster`
        // waits for the plan to settle, so it is not used here: this answer must land BEFORE the price); Show, then › (v1.400.0's
        // card grades the moves with › after Show: the cloze's Done left with the owner's lab #50 and #52. Restated on the practice
        // branch's merge of PLAN2: the old press of `[data-cz-done]`, run first on the merged build, found no Done and timed out)
        await page.locator("[data-master-dock]").waitFor({ state: "visible", timeout: 20_000 }).catch(() => {});
        if (!(await page.locator("[data-master-dock]").isVisible())) await press(page, j, "[data-master-start]", "Start today's session", touch);
        await expect(page.locator("[data-master-bar] [data-cz-show]"), "premise: the first place asks its moves").toBeVisible({ timeout: 30_000 });
        await press(page, j, "[data-master-bar] [data-cz-show]", "Show", touch);
        const before = await page.evaluate(() => (window as W).__neural._session.keys.slice());   // shown: touched from here on
        await press(page, j, "[data-master-bar] [data-cz-step]", "›: the moves graded", touch);
        await expect.poll(() => page.evaluate(() => (window as W).__neural.practiceToday().done), { timeout: 30_000, message: "an answer counted" }).toBeGreaterThan(0);
        expect(await priceOut(page), "premise: the answer landed while the price was out").toBe(true);
        const held0 = await priceOf(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await expect.poll(() => page.evaluate(() => { const rt = (window as W).__neural._gameplanRuntime; return rt.ngPracticeCounts().warmed > 0 && !rt.ngPracticeCounts().pending; }),
          { timeout: 90_000, message: "the value lands" }).toBe(true);
        await page.waitForTimeout(500);   // `ready` acts after any press in flight (`_afterPress`): give it the time it would take
        const after = await page.evaluate(() => { const s = (window as W).__neural._session; return { keys: s.keys.slice(), value: s.plan && s.plan.value && s.plan.value.status }; });
        expect(after.keys, "a touched session keeps its rows").toEqual(before);
        expect(after.value, "and the plan it opened with").toBe(held0);
      } finally {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    });

    // M3 (the reader of PR #526; Cobbler's ruling, 10 Dec 2026): A CLOZE SHOWN ONCE IS TOUCHED, whatever "Try again" did after
    // (`_practiceTouched` reads `showN`). Try again set `shown` false, so the late swap found the session untouched and replaced
    // the card the player was working on with the priced plan's first place. RED BEFORE on b49e0d25e's build: "the cloze the
    // player shown is still the one open"
    test(`a cloze shown, then Try again, before the price: the session is touched and keeps its card when the value lands (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      const held = await holdPlanner(page);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      await expect.poll(held.asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect(page.locator("[data-practice-page]")).toHaveCount(1);
      const cdp = await page.context().newCDPSession(page);
      try {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 });
        held.release();
        await expect.poll(() => priceOut(page), { timeout: 90_000, message: "a plan is mounted, its price still out" }).toBe(true);
        await page.locator("[data-master-dock]").waitFor({ state: "visible", timeout: 20_000 }).catch(() => {});
        if (!(await page.locator("[data-master-dock]").isVisible())) await press(page, j, "[data-master-start]", "Start today's session", touch);
        await expect(page.locator("[data-master-bar] [data-cz-show]"), "premise: the first place asks its moves").toBeVisible({ timeout: 30_000 });
        await press(page, j, "[data-master-bar] [data-cz-show]", "Show", touch);
        await page.waitForTimeout(450);   // (H1: a flip within 400 ms of the last is none)
        await press(page, j, "[data-master-bar] [data-cz-hide]", "Try again", touch);
        const before = await page.evaluate(() => { const s = (window as W).__neural._session; return { seat: s.czOpen, keys: s.keys.slice(), shown: s.cz.get(s.czOpen).shown, showN: s.cz.get(s.czOpen).showN }; });
        expect([before.shown, before.showN], "premise: shown once, then hidden again by Try again").toEqual([false, 1]);
        expect(await page.evaluate(() => (window as W).__neural.practiceToday().done), "premise: nothing graded").toBe(0);
        expect(await priceOut(page), "premise: the price is still out").toBe(true);
        const held0 = await priceOf(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await expect.poll(() => page.evaluate(() => { const rt = (window as W).__neural._gameplanRuntime; return rt.ngPracticeCounts().warmed > 0 && !rt.ngPracticeCounts().pending; }),
          { timeout: 90_000, message: "the value lands" }).toBe(true);
        await page.waitForTimeout(500);   // `ready` acts after any press in flight (`_afterPress`): give it the time it would take
        const after = await page.evaluate(() => { const s = (window as W).__neural._session; return { seat: s.czOpen, keys: s.keys.slice(), value: s.plan && s.plan.value && s.plan.value.status }; });
        expect(after.seat, "M3: the cloze the player showed is still the one open").toBe(before.seat);
        expect(after.keys, "M3: a touched session keeps its rows").toEqual(before.keys);
        expect(after.value, "and the plan it opened with").toBe(held0);
      } finally {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    });

    // claim 1, A DAY OF MOVES ALONE (v1.400.0, the other side of CI run 49243864412's race): the fast tapper above, for a player whose
    // day asks only moves, so the session holds no deck of cards. The value landed on `ready`'s "session still empty" branch, and the
    // plan that branch takes keeps a worth plan's rows (`_practiceAppend`, a session in progress): the untouched session kept the
    // traffic order and its value "pending" for good (practice-list-route.spec.ts's "Guess the moves" card then waited out
    // planSettled's 90 s, 1 run in 10 there, every run with the planner held). It now takes the priced plan as a session of cards
    // does, and opens on the priced plan's first place, as the button would (`_masterStart`): it has no card to open again
    test(`a day of moves alone, pressed before the price: the untouched session takes the priced plan, its first place open (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootMoves(page);
      await pressedBeforeThePrice(page, j, touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural.__mounts[0] || null), { timeout: 30_000, message: "premise: the session opened on the traffic order, no deck of cards in it" }).toEqual(["pending", 0]);
      await expect.poll(() => page.evaluate(() => { const p = (window as W).__neural._session?.plan; return p && p.value ? p.value.status : null; }),
        { timeout: 60_000, message: "the priced plan is the session's" }).toBe("ok");
      await expect.poll(() => openAt(page), { timeout: 30_000, message: "it opens on the priced plan's first place, as the button would, and is still untouched" })
        .toEqual({ open: "the first place", button: "the first place", keys: 0, moved: false, list: false });
      await expect(page.locator("[data-master-ask] [data-cloze]"), "its moves asked, as a cloze").toBeVisible();
    });

    // claim 1, MOVES DUE AT THE FIRST PLACE (v1.400.0; CI run 49243864412's red, its two sides): six moves due at Standing Position,
    // bottom, and no card there, so the priced plan's first place asks only moves and its first deck of cards is at another place.
    // Pressed before the price, the session opens on those moves (the traffic order's first place too); when the value landed, the
    // redraw opened the place of the first deck of cards (Closed Guard, bottom), the due moves closed under the player. A value
    // priced before the press opened Standing Position. It now opens the priced plan's first place, as the button does, either way
    test(`moves due at the first place, pressed before the price: the landing keeps that place open, as the button would (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootMoves(page, ["Standing Position|Bottom"]);
      await pressedBeforeThePrice(page, j, touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural.__mounts[0]?.[0] || null), { timeout: 30_000, message: "premise: the session opened on the traffic order" }).toBe("pending");
      await expect.poll(() => page.evaluate(() => { const p = (window as W).__neural._session?.plan; return p && p.value ? p.value.status : null; }),
        { timeout: 60_000, message: "the priced plan is the session's" }).toBe("ok");
      const plan = await page.evaluate(() => { const a = (window as W).__neural, s = a._session, v0 = s.plan.visits[0].seat;
        return { first: v0, cards: s.keys.filter((k: string) => a._masterSeatOf(s, k) === v0).length, keys: s.keys.length }; });
      expect(plan.first, "premise: the priced plan's first place is the one the moves are due at").toBe("Standing Position|Bottom");
      expect([plan.cards, plan.keys > 0], "premise: it asks only moves there, and the plan's decks of cards are at other places").toEqual([0, true]);
      await expect.poll(() => openAt(page), { timeout: 30_000, message: "the landing opens the priced plan's first place, as the button would, and the session is still untouched" })
        .toEqual({ open: "the first place", button: "the first place", keys: plan.keys, moved: false, list: false });
      await expect(page.locator("[data-master-ask] [data-cloze] .mx-where"), "its moves asked, as a cloze").toHaveText("from Standing Position Bottom?");
    });

    // claim 1, A STEP TO THE NEXT PLACE BEFORE THE PRICE (v1.400.0): › from one place's moves to the next place's is the player
    // opening another place, so the session is touched and keeps that place when the value lands. A step from cloze to cloze set
    // nothing `_practiceTouched` reads (a step onto cards sets `moved`), so once a day of moves alone could take the priced plan
    // (the fix above) the landing took the place back under the player. RED on that fix alone (its build, 14 Dec): "the place the
    // player stepped to" received Mount, bottom, the first place, at both sizes; green on HEAD 86ab982d9's build, whose landing never
    // took such a day's plan. practice-card-over.spec.ts's "→ moves on" went red once on that build (1 run of 1, 0 of 4 after): the
    // same step, the clock deciding; this test forces it
    test(`a step to the next place's moves before the price: the session is touched and keeps that place when the value lands (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootMoves(page);
      const held = await holdPlanner(page);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      await expect.poll(held.asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect(page.locator("[data-practice-page]")).toHaveCount(1);
      const cdp = await page.context().newCDPSession(page);
      const seat = () => page.evaluate(() => (window as W).__neural._session.czOpen as string | null);
      try {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 });   // before the planner is let through: its warm-up is slowed too
        held.release();
        await expect.poll(() => priceOut(page), { timeout: 90_000, message: "a plan is mounted, its price still out" }).toBe(true);
        await expect(page.locator("[data-master-ask] [data-cloze]"), "premise: the first place asks its moves").toBeVisible({ timeout: 30_000 });
        const first = await seat();
        await press(page, j, "[data-master-bar] [data-cz-step]", "›", touch);
        await expect.poll(seat, { timeout: 30_000, message: "premise: › opened the next place's moves" }).not.toBe(first);
        const next = await seat();
        expect(next, "premise: a place's moves").not.toBeNull();
        expect(await page.evaluate(() => (window as W).__neural.practiceToday().done), "premise: nothing graded (› on moves never shown writes nothing)").toBe(0);
        expect(await priceOut(page), "premise: the price is still out").toBe(true);
        const held0 = await priceOf(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await expect.poll(() => page.evaluate(() => { const rt = (window as W).__neural._gameplanRuntime; return rt.ngPracticeCounts().warmed > 0 && !rt.ngPracticeCounts().pending; }),
          { timeout: 90_000, message: "the value lands" }).toBe(true);
        await page.waitForTimeout(500);   // `ready` acts after any press in flight (`_afterPress`): give it the time it would take
        const after = await page.evaluate(() => { const s = (window as W).__neural._session; return { seat: s.czOpen, value: s.plan && s.plan.value && s.plan.value.status }; });
        expect(after.seat, "the place the player stepped to is still the one open").toBe(next);
        expect(after.value, "and the plan it opened with").toBe(held0);
      } finally {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    });

    test(`a day of reviews: More new cards is priced after the frame, never inside its press, and adds by value from standing (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const { j, open } = await bootReviews(page, touch);
      await watchClicks(page); await watchMore(page);
      await expect(page.locator(MORE), "the button says the roll it prepares for").toHaveText("More new cards \u00b7 for rolls that start standing");
      await press(page, j, MORE, "More new cards", touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session.keys.length), { message: "decks were added" }).toBeGreaterThan(open.keys.length);
      const after = await page.evaluate(() => {
        const a = (window as W).__neural, p = a._session.plan;
        return { moreFrom: p.moreFrom, solves: a._gameplanRuntime.ngPracticeCounts().solves, added: a._session.keys.slice(), clicks: (window as W).__clickSolves, sent: a.__moreSent };
      });
      expect(after.moreFrom, "priced from standing").toBe("worth");
      expect(after.solves, "with one solve in all").toBe(1);
      expect(after.clicks.length, "clicks were read (a positive count)").toBeGreaterThan(0);
      expect(after.clicks.filter((n: number) => n !== 0), "no solve inside a press").toEqual([]);
      expect(after.added.slice(open.keys.length).length, "ten new decks").toBe(10);
      expect(after.sent.map((d: W) => [d.techniques, d.ranking]), "one event, naming the ranking really used").toEqual([[10, "worth"]]);
      const first = after.added[open.keys.length];
      await expect(page.locator(`[data-gameplan-reason="${first}"]`), "the deck it opened says why, in the value's words").toContainText(WORTH_WHY);
      await expect(page.locator(MORE), "and the button still says so").toHaveText("More new cards \u00b7 for rolls that start standing");
    });

    test(`a day of reviews: a press before More's price is in says so, and is answered once (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const cdp = await page.context().newCDPSession(page);
      try {
        // slowed before the open: More's price starts when its button is first seen (maybe at once), and is still out at the press
        const { j, open } = await bootReviews(page, touch, () => cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 }).then(() => {}));
        await watchMore(page);
        // A DOUBLE PRESS, the two back to back as a player's are (two separate presses race the price: the first run's second
        // press came after it, when the deck it opened had put More behind ≡). Each press is read in the page as it lands, after
        // the button's own handler: what the press left
        await page.evaluate((m) => {
          const w = window as W, log: W[] = (w.__morePresses = []);
          document.addEventListener("click", (e) => { const b = document.querySelector(m); if (!b || !b.contains(e.target as Node)) return;
            log.push({ pending: !!w.__neural._session.morePending, text: b.textContent, busy: b.getAttribute("aria-busy") }); });
        }, MORE);
        await doublePress(page, j, MORE, "More new cards, twice", touch);
        await expect.poll(() => page.evaluate(() => (window as W).__morePresses.length), { timeout: 60_000, message: "both presses landed" }).toBe(2);
        const [w, w2] = await page.evaluate(() => (window as W).__morePresses);
        expect(w.pending, "premise: the press landed before the price").toBe(true);
        expect([w.text, w.busy], "the button says it is working").toEqual(["More new cards \u00b7 finding the best for rolls that start standing\u2026", "true"]);
        expect(w2.pending, "premise: the second press landed while it waited").toBe(true);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await expect.poll(() => page.evaluate(() => (window as W).__neural._session.keys.length), { timeout: 60_000, message: "the press is answered" }).toBeGreaterThan(open.keys.length);
        await page.waitForTimeout(500);
        const r = await page.evaluate(() => { const a = (window as W).__neural, s = a._session; return { n: s.keys.length, pending: !!s.morePending, sent: a.__moreSent }; });
        expect(r.n - open.keys.length, "ten decks, once: the second press added nothing more").toBe(10);
        expect([r.pending, r.sent.length, r.sent[0] && r.sent[0].ranking], "one event, by value").toEqual([false, 1, "worth"]);
        await expect(page.locator(MORE), "the button says its rule again").toHaveText("More new cards \u00b7 for rolls that start standing");
        await expect(page.locator(MORE)).not.toHaveAttribute("aria-busy", "true");
      } finally {
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    });

    test(`a day of reviews: after 100 decks More new cards says why it stops (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      test.skip(touch, "ten presses at one size: the claim is the words, and the target is pinned above at both");
      const { j, open } = await bootReviews(page, touch);
      let n = open.keys.length;
      for (let i = 1; i <= 10; i++) {
        await press(page, j, MORE, `More new cards, press ${i}`, touch);
        await expect.poll(() => page.evaluate(() => (window as W).__neural._session.keys.length), { timeout: 30_000, message: `press ${i} adds decks` }).toBeGreaterThan(n);
        await expect.poll(() => page.evaluate(() => !!(window as W).__neural._session.morePending), { message: `press ${i} answered` }).toBe(false);
        n = await page.evaluate(() => (window as W).__neural._session.keys.length);
      }
      expect(n - open.keys.length, "the session holds the 100 it added").toBeLessThanOrEqual(100);
      await expect(page.locator(MORE), "it says why it stops").toHaveText("A session adds at most 100 new techniques");
      await expect(page.locator(MORE)).toBeDisabled();
    });

    test(`Settings: the scramble start is shown, Coming soon, and cannot be chosen; nothing is stored (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      // THE PLAYER'S FIRST INTERACTION COMES FIRST (dsl.ts `engage`). A first press anywhere fires "engaged", and on the harness's
      // boot (the 20 White objectives done, dsl.ts) that beat mints the White patch (challenge_track_cleared, tutorial_done,
      // patch_earned) and saves the progress blob: any first press does that, not the row. The snapshot is taken once stored data
      // holds still, BEFORE Settings opens, so a write when the row is drawn is still caught
      await j.engage();
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural._engaged), { message: "premise: the player has interacted" }).toBe(true);
      let last = "";
      await expect.poll(async () => { const now = JSON.stringify((await stored(page)).ls); const same = now === last; last = now; return same; },
        { intervals: [400], timeout: 15_000, message: "stored data holds still" }).toBe(true);
      const before = await stored(page);
      await page.evaluate(() => (window as W).__neural.openSettings("flashcards"));
      await expect(page.locator(ROW), "the row is drawn").toHaveCount(1);
      await j.settingsAtRest();
      await spy(page);
      // what a screen reader is told: a group of two, standing checked, the scramble unavailable and named Coming soon
      const group = page.getByRole("radiogroup", { name: "New techniques prepare you for" });
      await expect(group.getByRole("radio"), "two choices").toHaveCount(2);
      await expect(group.getByRole("radio", { name: /^Rolls that start standing, as in a match/, checked: true }), "standing is chosen").toHaveCount(1);
      await expect(group.getByRole("radio", { name: /^Rolls that start in a scramble on the ground\s*Coming soon$/, disabled: true, checked: false }),
        "the scramble: unavailable, named Coming soon").toHaveCount(1);
      let s = await row(page);
      expect([s.standing, s.scramble, s.disabled, s.tag, s.note], "drawn: standing chosen, the scramble tagged, no line yet").toEqual(["true", "false", "true", "Coming soon", ""]);
      // a press on the scramble, as a player presses: it says why, and chooses nothing
      await intoPanel(page, j, pick("scramble"));
      if (touch) {
        // THE TARGET AT 390x631: 44 px or more, and every edge point is the card's own: the four edges' midpoints 3 px in, the four
        // corners inside the card's rounded corner (a point 3 px in at a 12 px corner is outside the card's shape, a miss by
        // design), and the centre
        const t = await page.evaluate((sel) => {
          const el = document.querySelector(sel) as HTMLElement, r = el.getBoundingClientRect(), i = 3;
          const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, c = Math.ceil(rad * (1 - Math.SQRT1_2)) + i;
          const pts: [number, number][] = [[r.left + c, r.top + c], [r.left + r.width / 2, r.top + i], [r.right - c, r.top + c], [r.left + i, r.top + r.height / 2],
            [r.left + r.width / 2, r.top + r.height / 2], [r.right - i, r.top + r.height / 2], [r.left + c, r.bottom - c], [r.left + r.width / 2, r.bottom - i], [r.right - c, r.bottom - c]];
          const miss: string[] = [];
          for (const [x, y] of pts) { const e = document.elementFromPoint(x, y); if (!e || !(e === el || el.contains(e))) miss.push(`${x.toFixed(0)},${y.toFixed(0)} ${e ? e.tagName.toLowerCase() + "." + (e.className || "") : "nothing"}`); }
          return { w: r.width, h: r.height, miss };
        }, pick("scramble"));
        expect(t.h, "the card is a 44 px target").toBeGreaterThanOrEqual(44);
        expect(t.miss, "every sampled edge point is the card's own").toEqual([]);
      }
      await press(page, j, pick("scramble"), "the scramble card", touch);
      // what it chose first, then what it says (a row wired to choose draws itself again, and its line goes with it)
      await j.settingsAtRest();
      s = await row(page);
      expect([s.standing, s.scramble], "the press chooses nothing").toEqual(["true", "false"]);
      await expect.poll(async () => (await row(page)).note, { message: "a press says why" }).toBe(NOTE);
      await expect(page.locator(`${ROW} .ng-set-soon`), "the line is on screen").toBeInViewport();
      // a second press says it again (round 2, L7): the line's text changes, its words the same (a polite line reads a change)
      const said = (await row(page)).raw;
      await press(page, j, pick("scramble"), "the scramble card, again", touch);
      await expect.poll(async () => (await row(page)).raw, { message: "a second press says it again" }).not.toBe(said);
      expect((await row(page)).note, "the same words").toBe(NOTE);
      if (!touch) {
        // THE KEYBOARD: Tab from Answer mode's choice lands on standing; the arrows reach the scramble and never choose it; Space
        // and Enter on it say why; the arrows come back round to standing
        await page.locator('[data-answer-mode] [role="radio"][aria-checked="true"]').focus();
        await page.keyboard.press("Tab");
        expect((await row(page)).focus, "Tab enters the group on the chosen card").toBe("standing");
        await page.keyboard.press("ArrowDown");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "an arrow reaches the scramble and does not choose it").toEqual(["scramble", "true", "false"]);
        const prior = (await row(page)).raw;
        await barTakes(page); await page.keyboard.press("Space");
        await expect.poll(async () => (await row(page)).raw, { message: "Space on it says why, again" }).not.toBe(prior);
        expect((await row(page)).note, "in the same words").toBe(NOTE);
        await barTakes(page); await page.keyboard.press("Enter");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "Space and Enter choose nothing").toEqual(["scramble", "true", "false"]);
        await page.keyboard.press("ArrowDown");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "the next arrow comes back to standing").toEqual(["standing", "true", "false"]);
        await page.keyboard.press("ArrowUp");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "and the other way, the same").toEqual(["scramble", "true", "false"]);
      }
      expect(await spied(page), "no event, no beat, no setting written").toEqual([]);
      const after = await stored(page);
      expect(after.stamps, "no setting's write stamp moved").toEqual(before.stamps);
      expect(Object.keys(after.ls).filter((k) => after.ls[k] !== before.ls[k] && !/^bjj-neural-(sim|session|last)/.test(k)).filter((k) => /plan|start|scramble/i.test(k)),
        "no stored key for the choice").toEqual([]);
      expect(Object.keys(after.ls).filter((k) => !(k in before.ls)), "no new stored key").toEqual([]);
    });
  });
