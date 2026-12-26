import { test, expect, type Page } from "@playwright/test";
import { journey } from "../dsl";

/**
 * A PRESS THAT BEGINS JUST AFTER THE HAND SORTED ITSELF PLAYS NOTHING (v1.424.8; `_handTakes`, app.src.jsx).
 *
 * An untouched hand sorts itself once, when its win chances land from a worker: the cards change places at once, about when a player has
 * read the hand and reaches for one. The press then played whatever had come to lie under it. Standing, top, a real mouse on Deashi
 * Harai: Ankle Pick was played (the bundle of v1.423.0). Now a press that begins within half a second after the sort does nothing.
 *
 * THE CLOCK. The hand, the win chances and the sort are the app's own (the worker's file is held until the hand has been read, so that
 * the sort is met and not raced). Only the half second is dealt: at the press's own event, before the app sees it, the sort is dated
 * 400 or 600 ms back. A runner cannot press at 0.4 s to the tenth, and a wait would test the runner. That the app starts the clock at
 * the sort is asked first ("the hold began with the sort"), and the edges, 450 and 550 ms, are tests/press_hold.test.mjs's.
 *
 * THE DICE. The opponent's strength and the length of the round are drawn when a roll starts, and the win chances hang on both. They
 * are fixed here, as in the other journeys. Left free, 10 of 200 hands sorted only cards out of view (a weak opponent, a short round):
 * each place in view kept its card, and no press can be aimed at one card and meet another.
 *
 * MUTANTS (each in the served bundle, 24 Dec 2026):
 *   a hold of 0 ms                               → the mouse, the digit, Enter and the tap: another card is played
 *   a pointer asked where it is let go           → "however late the button comes up": Ankle Pick is played
 *   a digit not asked                            → "a digit … 0.4 s after the sort"
 *   Enter not asked                              → "nor does Enter on the card that stands there"
 *   the hold's clock never started (v1.424.6)    → "the sort began a hold"
 * The button already down is green on v1.424.6 too: it is what must stay.
 */
type W = any;
const sorted = () => { const a = (window as W).__neural; return a._autoSortedHand != null && a._autoSortedHand === a._choiceHandId; };
/** what a person could press now: each own card whose title's middle is on the screen and on top, with its place */
const inView = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural;
  return (a._optionCards as W[]).filter((c) => !c.opt.threat).map((c, i) => {
    const r = c.card.querySelector(".ng-choice-title-button").getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return { t: c.opt.node.t as string, n: i + 1, x, y, on: c.card.contains(document.elementFromPoint(x, y)) };
  }).filter((c) => c.on);
});
const played = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return a._execution ? a.nodes[a._execution.idx].t as string : null; });

/** the next press of this kind meets a hand that sorted itself `ms` ago (its own event is the clock) */
const sortedAgo = (page: Page, type: "pointerdown" | "keydown", ms: number) => page.evaluate(([type, ms]) => {
  const w = window as W;
  w.__press = null;
  w.__ago = (e: Event) => {
    const row = w.__neural._optionCards[0].card.parentElement;
    if (row._at) { row._at = performance.now() - (ms as number); row._by = e.timeStamp - (ms as number); }
    w.__press = { ms, hold: !!row._at };
  };
  window.addEventListener(type as string, w.__ago, { capture: true, once: true });
}, [type, ms] as const);

/** a hand read by a player, its win chances not there yet; `land()` lets them in */
async function hand(page: Page, at: string) {
  await page.addInitScript(() => { (window as W).__NEURAL_RIG = { "ai-skill": [0.5], "max-moves": [0.5] }; });   // the roll's two dice (header)
  let free!: () => void;
  const held = new Promise<void>((r) => (free = r));
  await page.route(/\/app\/game-values\.js(?:\?|$)/, async (route) => { await held; await route.continue(); });
  const j = journey(page);
  await j.boot(at);
  await expect.poll(async () => { await j.advance(500); return page.locator("[data-tech]").count(); }, { message: "premise: a hand is dealt", timeout: 60_000 }).toBeGreaterThan(0);
  await j.readerLayoutSettled();
  const before = await inView(page);
  expect(before.length, "premise: cards a person can press").toBeGreaterThan(0);
  expect(await page.evaluate(sorted), "premise: the hand has not sorted itself").toBe(false);
  return { before, free };
}
/** the win chances land and the hand sorts itself; the places in view that hold another card now */
async function sorts(page: Page, h: { before: { t: string; n: number; x: number; y: number }[]; free: () => void }) {
  const t0 = await page.evaluate(() => performance.now());
  h.free();
  await page.waitForFunction(sorted, null, { timeout: 90_000 });
  const clock = await page.evaluate(() => ({ at: (window as W).__neural._optionCards[0].card.parentElement._at ?? null, now: performance.now() }));
  expect(clock.at, "the sort began a hold").not.toBeNull();
  expect(clock.at, "the hold began with the sort").toBeGreaterThan(t0);
  expect(clock.at, "the hold began with the sort").toBeLessThanOrEqual(clock.now);
  // the cards travel to their places for a quarter second (v1.425.2, `_slideCards`): where they lie is read once they lie there
  await page.waitForFunction(() => (window as W).__neural._optionCards.every((c: W) => ["none", "0px"].includes(getComputedStyle(c.card).translate)), null, { timeout: 10_000 });
  const now = await inView(page);
  const moved = h.before.flatMap((b) => { const c = now.find((c) => Math.abs(c.x - b.x) < 2 && Math.abs(c.y - b.y) < 2); return c && c.t !== b.t ? [{ x: b.x, y: b.y, n: b.n, was: b.t, is: c.t }] : []; });
  expect(moved.length, "premise: a place in view holds another card than before").toBeGreaterThan(0);
  return moved[0];
}
const nothing = async (page: Page, say: string) => {
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (window as W).__press), "premise: the press reached the page inside the hold").toEqual({ ms: 400, hold: true });
  expect(await played(page), say).toBe(null);
  await expect(page.locator("[data-executing-tech]"), "and the hand stands").toHaveCount(0);
};

test.describe("a mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("0.4 s after the sort a press plays nothing, however late the button comes up; 0.6 s after it the card under the pointer plays", async ({ page }) => {
    const at = await sorts(page, await hand(page, "/Positions/Standing-Position/Top"));
    await page.mouse.move(at.x, at.y);
    await sortedAgo(page, "pointerdown", 400);
    await page.mouse.down();
    await page.waitForTimeout(200);   // let go 0.6 s after the sort: the press BEGAN inside the half second
    await page.mouse.up();
    await nothing(page, `the press aimed at ${at.was}, where ${at.is} lies now, plays neither`);
    await sortedAgo(page, "pointerdown", 600);
    await page.mouse.down(); await page.mouse.up();
    await expect.poll(() => played(page), "0.6 s after the sort the card under the pointer plays").toBe(at.is);
  });

  test("a button already down when the win chances land: the hand stays as it is, and the aimed card plays", async ({ page }) => {
    const h = await hand(page, "/Positions/Standing-Position/Top"), aim = h.before[0];
    const order = (await inView(page)).map((c) => c.t);
    await page.mouse.move(aim.x, aim.y);
    await page.mouse.down();
    h.free();
    await page.waitForFunction(() => ["ready", "bounded"].includes((window as W).__neural._choiceValues?.snapshot()?.status), null, { timeout: 90_000 });
    expect((await inView(page)).map((c) => c.t), "the hand kept its order").toEqual(order);
    await page.mouse.up();
    await expect.poll(() => played(page), "the aimed card plays").toBe(aim.t);
  });

  test("a digit or Enter 0.4 s after the sort plays nothing, 0.6 s after it the digit plays its card", async ({ page }) => {
    const at = await sorts(page, await hand(page, "/Positions/Standing-Position/Top"));
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await sortedAgo(page, "keydown", 400);
    await page.keyboard.press(String(at.n));
    await nothing(page, `${at.n} was ${at.was} and is ${at.is} now: it plays neither`);
    await page.evaluate((n) => (window as W).__neural._optionCards[n - 1].card.querySelector("[data-choice-execute]").focus({ preventScroll: true }), at.n);
    await sortedAgo(page, "keydown", 400);
    await page.keyboard.press("Enter");
    await nothing(page, `nor does Enter on the card that stands there, ${at.is}`);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await sortedAgo(page, "keydown", 600);
    await page.keyboard.press(String(at.n));
    await expect.poll(() => played(page), "0.6 s after the sort the digit plays its card").toBe(at.is);
  });
});

test.describe("a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("0.4 s after the sort a tap plays nothing; 0.6 s after it the card under the finger plays", async ({ page }) => {
    const at = await sorts(page, await hand(page, "/Positions/Half-Guard/Top"));
    await sortedAgo(page, "pointerdown", 400);
    await page.touchscreen.tap(at.x, at.y);
    await nothing(page, `the tap aimed at ${at.was}, where ${at.is} lies now, plays neither`);
    await sortedAgo(page, "pointerdown", 600);
    await page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => played(page), "0.6 s after the sort the card under the finger plays").toBe(at.is);
  });
});
