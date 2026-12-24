import { test, expect } from "@playwright/test";
import { journey } from "../dsl";

/**
 * THE HARNESS ITSELF, UNDER TEST: `j.pick(technique)` scrolls to a card and presses it (v1.424.6).
 *
 * An untouched hand sorts itself once, when its win chances land from a worker in real time. Until v1.424.6 that could fall between
 * `pick`'s scroll and its press: the card then stood elsewhere, now and then out of the row, and the press was measured on what lies
 * beside the row. A player cannot meet that, because his own scroll touches the hand and a touched hand never sorts itself. Here the
 * win chances are held until the scroll is made and let in before the press: the hand keeps its order, the card its place, and the
 * card asked for is the one played.
 *
 * MUTANT: `pick` without the line that touches the hand → red at "the hand kept its order".
 */
test("the win chances land between pick's scroll and its press: the card stays where it was scrolled to, and is played", async ({ page }) => {
  let free!: () => void;
  const held = new Promise<void>((r) => (free = r));
  await page.route(/\/app\/game-values\.js(?:\?|$)/, async (route) => { await held; await route.continue(); });
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  await j.readerLayoutSettled();
  const hand = () => page.evaluate(() => {
    const a = (window as any).__neural;
    return { order: a._optList.map((o: any) => o.node.t) as string[], status: (a._choiceValues?.snapshot()?.status ?? null) as string | null };
  });
  const dealt = await hand(), aim = dealt.order[6];
  expect(aim, "premise: the hand has a seventh card, which needs a scroll").toBeTruthy();
  expect(["ready", "bounded"], "premise: the win chances have not landed").not.toContain(dealt.status);
  const place = () => page.evaluate((t) => Math.round(document.querySelector(`[data-tech="${t}"] .ng-choice-title-button`)!.getBoundingClientRect().left), aim);

  const proto = Object.getPrototypeOf(page.locator("x")), scroll = proto.scrollIntoViewIfNeeded;
  const seen: { order: string[]; at: number }[] = [];
  proto.scrollIntoViewIfNeeded = async function (...args: unknown[]) {
    await scroll.apply(this, args);
    seen.push({ order: (await hand()).order, at: await place() });
    free();
    await expect.poll(async () => (await hand()).status, { message: "premise: the win chances landed before the press", timeout: 60_000 }).toMatch(/^(ready|bounded)$/);
    seen.push({ order: (await hand()).order, at: await place() });
  };
  try { await j.pick(aim); } finally { proto.scrollIntoViewIfNeeded = scroll; }

  expect(seen.length, "premise: pick scrolled once, and the win chances landed after it").toBe(2);
  expect(seen[1].order, "the hand kept its order").toEqual(seen[0].order);
  expect(seen[1].at, "the card kept its place").toBe(seen[0].at);
  await expect(page.locator("[data-executing-tech]"), "the press played a card").toHaveCount(1);
  expect(await page.evaluate(() => { const a = (window as any).__neural; return a.nodes[a._execution.idx].t; }), "and it is the card asked for").toBe(aim);
});
