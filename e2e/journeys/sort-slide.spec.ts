import { test, expect, type Page } from "@playwright/test";
import { journey } from "../dsl";

/**
 * THE CARDS TRAVEL TO THEIR NEW PLACES WHEN THE HAND SORTS ITSELF (v1.425.2; `_slideCards`, app.src.jsx).
 *
 * An untouched hand sorts itself once, when its win chances land. Until v1.425.2 the cards changed places between two frames: a player
 * saw that something had changed and not what. They travel for 0.25 s now, inside the half second in which no press plays a card
 * (press-after-sort.spec.ts). The movement is `translate` alone, so no frame lays the page out, and `transform` stays the hover's.
 *
 * THE SLIDE IS SEEKED, NOT RACED: every animation of `translate` is stopped as it starts, and the test sets its time. What is asked is
 * where each card stands at the start (where it stood), at the end (on its layout to the pixel's hundredth) and when it is broken off.
 *
 * THE DICE of the roll (the opponent's strength, its length) are fixed, as in press-after-sort.spec.ts: the order hangs on them.
 *
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs, `sort-slide-`):
 *   the rising card not lifted                → "over the others if it rises"
 *   a touched hand lets the slide run on      → "every card is on its layout", the wheel and the button
 *   reduced motion not asked                  → "nothing slides"
 *   a start half way                          → "starts where it stood"
 * NOT ASKED HERE: the opponent's threats, which sort by the same function, and a move played from the map while the cards travel.
 */
type W = any;
test.use({ viewport: { width: 1440, height: 900 } });
const sorted = () => { const a = (window as W).__neural; return a._autoSortedHand != null && a._autoSortedHand === a._choiceHandId; };
/** each own card: where it is seen, and where its layout puts it (what it would be with no animation) */
const cards = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural;
  return (a._optionCards as W[]).filter((c) => !c.opt.threat).map((c) => {
    const el = c.card as HTMLElement, row = el.parentElement!;
    return { t: c.opt.node.t as string, seen: el.getBoundingClientRect().left, laid: row.getBoundingClientRect().left + el.offsetLeft - row.offsetLeft, slides: el.getAnimations().filter((x: W) => x.__slide).length };
  });
});
/** a hand read by a player at Standing, top (or, from the map, at Mount, top), its win chances not there yet */
async function hand(page: Page, map = false) {
  await page.addInitScript(() => {
    const was = Element.prototype.animate, w = window as W;
    w.__slides = [];
    Element.prototype.animate = function (this: Element, frames: W, opts: W) {
      const x = was.call(this, frames, opts) as W;
      if (Array.isArray(frames) && frames.some((f: W) => "translate" in f)) { x.__slide = { frames, opts }; x.pause(); x.currentTime = 0; w.__slides.push(x); }
      return x;
    };
  });
  await page.addInitScript(() => { (window as W).__NEURAL_RIG = { "ai-skill": [0.5], "max-moves": [0.5] }; });   // the roll's two dice (header)
  let free!: () => void;
  const held = new Promise<void>((r) => (free = r));
  await page.route(/\/app\/game-values\.js(?:\?|$)/, async (route) => { await held; await route.continue(); });
  const j = journey(page);
  await j.boot(map ? "/" : "/Positions/Standing-Position/Top");
  if (map) await j.land("Mount Top");
  await expect.poll(async () => { await j.advance(500); return page.locator("[data-tech]").count(); }, { message: "premise: a hand is dealt", timeout: 60_000 }).toBeGreaterThan(0);
  await j.readerLayoutSettled();
  const before = await cards(page);
  return { j, before, sort: async () => { free(); await page.waitForFunction(sorted, null, { timeout: 90_000 }); return cards(page); } };
}
const own = (page: Page) => page.evaluate(() => (window as W).__slides.map((x: W) => ({ keys: [...new Set(x.__slide.frames.flatMap((f: W) => Object.keys(f)))], ms: x.effect.getComputedTiming().endTime, state: x.playState })));
const off = (c: { seen: number; laid: number }) => Math.abs(c.seen - c.laid);

test("each card starts where it stood, moves by translate alone for a quarter second, and ends on its layout", async ({ page }) => {
  const h = await hand(page), start = await h.sort();
  const old = new Map(h.before.map((c) => [c.t, c.seen]));
  expect(start.map((c) => c.t), "premise: the order changed").not.toEqual(h.before.map((c) => c.t));
  for (const c of start) expect(Math.abs(c.seen - old.get(c.t)!), `${c.t} starts where it stood`).toBeLessThan(0.51);   // offsetLeft is a whole pixel
  for (const c of start) expect(c.slides, `${c.t} slides only if its place changed`).toBe(Math.abs(c.laid - old.get(c.t)!) > 0.5 ? 1 : 0);
  // the card that rises is the news: it passes over the ones that give way
  const over = await page.evaluate(() => (window as W).__neural._optionCards.filter((c: W) => !c.opt.threat).map((c: W) => getComputedStyle(c.card).zIndex));
  start.forEach((c, i) => expect(over[i], `${c.t}: over the others if it rises`).toBe(c.laid < old.get(c.t)! - 0.5 ? "2" : "auto"));
  const how = await own(page);
  expect(how.length, "premise: cards slide").toBeGreaterThan(1);
  for (const x of how) expect([x.keys, x.ms], "translate alone, 0.25 s").toEqual([["translate"], 250]);
  await page.evaluate(() => (window as W).__slides.forEach((x: W) => { x.currentTime = 249.9; }));
  for (const c of await cards(page)) expect(off(c), `${c.t}, a tenth of a millisecond before the end, is where it will stay`).toBeLessThan(0.5);
  await page.evaluate(() => Promise.all((window as W).__slides.map((x: W) => { x.play(); return x.finished; })));
  for (const c of await cards(page)) expect([off(c) < 0.01, c.slides], `${c.t} ends on its layout, and nothing is left on it`).toEqual([true, 0]);
  expect(await page.evaluate(() => (window as W).__neural._optionCards.filter((c: W) => c.card.style.zIndex || c.card.style.translate).length), "nor in its style").toBe(0);
});

for (const [what, by] of [
  // across: down the page a wheel over the hand scrolls the page and leaves the row alone (reader.src.js, its root's wheel listener)
  ["a wheel that moves the row", async (page: Page, x: number, y: number) => { await page.mouse.move(x, y); await page.mouse.wheel(40, 0); }],
  ["a button going down on it", async (page: Page, x: number, y: number) => { await page.mouse.move(x, y); await page.mouse.down(); }],
] as const) test(`${what} lands the cards at once`, async ({ page }) => {
  const h = await hand(page), start = await h.sort();
  expect(start.some((c) => off(c) > 100), "premise: cards are on their way").toBe(true);
  const at = await page.evaluate(() => { const r = (window as W).__neural._optionCards[0].card.parentElement.getBoundingClientRect(); return { x: r.left + 60, y: r.top + r.height / 2 }; });
  await by(page, at.x, at.y);
  await expect.poll(async () => (await cards(page)).filter((c) => off(c) > 0.01 || c.slides).length, "every card is on its layout").toBe(0);
});

test("a new hand takes nothing over from a slide under way", async ({ page }) => {
  const h = await hand(page, true), start = await h.sort();
  expect(start.some((c) => off(c) > 100), "premise: cards are on their way").toBe(true);
  await page.evaluate(() => (window as W).__neural.startRoll());
  await h.j.land("Back Control Top");
  const now = await cards(page);
  expect(now.map((c) => c.t), "premise: another hand").not.toEqual(start.map((c) => c.t));
  for (const c of now) expect([off(c) < 0.01, c.slides], `${c.t} stands on its layout`).toEqual([true, 0]);
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("the cards stand in their new places at once", async ({ page }) => {
    const h = await hand(page), now = await h.sort();
    expect(now.map((c) => c.t), "premise: the order changed").not.toEqual(h.before.map((c) => c.t));
    expect((await own(page)).length, "nothing slides").toBe(0);
    for (const c of now) expect(off(c), `${c.t} stands on its layout`).toBeLessThan(0.01);
  });
});
