import { expect, test, type Page } from "@playwright/test";
import { journey } from "../dsl";

/**
 * A STUDY EARNS NO COIN (OFF6, v1.401.2; the OFF5 finding, 14 Dec 2026; widened to every coin by the reader's H1 on PR #534, 15 Dec).
 * A study is the opponent's Off (`_studyRoll`, OFF1; opponent-off.spec.ts). Tap and Carry On is a sequence in the challenge engine
 * (`ngRewardChanges`): a lost roll arms it and the next staged roll pays it. Before OFF6 a study staged after a lost Normal roll
 * paid it (measured 14 Dec: `_studyRoll` true, then roll_staged, then coin_earned tap-and-carry-on, stored in `coins`): a coin for
 * a roll nobody played. The claim, as a player gets there: a Normal roll lost in a defender's seat (the escape rigged to fail);
 * Settings' Opponent at Off, then a roll staged from the map: a study, which pays no coin and stores none; Opponent back to
 * Normal, then a roll staged: the coin that waited is paid, once (it waits for the next Normal staging; New roll and a belt test
 * send no `roll_staged`). Research Position, the coins tied to a challenge and a snapshot taken mid-study are
 * tests/study_no_coins.test.mjs's, on the app's own `fx` and `noteChallenges`.
 * The seat is staged from the map (`stageRollAt`, the map's own entry) in a submission whose escapes land outside a submission;
 * the escape is pressed with a real mouse at 1440x900 (`clickByMouse`), its card read from the app (`_optList`, `choiceLabel`).
 * The setting is written with the app's own `set` (the Settings card that writes it is opponent-off.spec.ts's claim).
 * MUTANTS (each alone on a scratch copy of the source, the bundle rebuilt, against a green run, 15 Dec; this test red, at):
 * Tap and Carry On's `!study` term removed (the skip of every coin on a study's beat still stops the payment; the armed coin is
 * cleared, lost) -> "the next Normal staging: Tap and Carry On"; a study's staged roll clearing the armed coin -> the same; no
 * study mark (`noteChallenges`) -> "the study: no coin"; dev's code -> "the study: no coin". NON-KILL, recorded: the skip of
 * every coin removed alone is green here (Tap and Carry On's own term still holds it); the unit's test 2 kills it.
 */

const W = (page: Page) => page.evaluate.bind(page);
const beatCount = (page: Page) => page.evaluate(() => ((window as any).__neural.beats || []).length);
const beatsSince = (page: Page, n: number) => page.evaluate((k) => ((window as any).__neural.beats || []).slice(k).map((b: any) => b.beat), n);
const coinsPaid = (page: Page, k: number) => page.evaluate((n) => ((window as any).__neural.beats || []).slice(n)
  .filter((b: any) => b.beat === "coin_earned").map((b: any) => b.id), k);
const coinsHeld = (page: Page) => page.evaluate(() => Object.keys((window as any).__neural.coins || {}));

// a defender's seat in a submission whose escapes all land outside a submission, staged from the map; what it dealt is read from
// the app, never recomputed here
const SUB = "Loop Choke from Half Guard";
async function defenderSeat(page: Page, j: ReturnType<typeof journey>) {
  await W(page)((t) => {
    const a = (window as any).__neural, i = a.nodes.findIndex((n: any) => n.ty === "submissions" && n.t === t);
    if (i < 0) throw new Error("not on the wire: " + t);
    const fr = String(a.nodes[i].fromRole || "").toLowerCase();
    a.stageRollAt(i, fr === "top" ? "bottom" : "top");
  }, SUB);
  for (let i = 0; i < 12 && !(await W(page)(() => (window as any).__neural._defendSub != null)); i++) await j.advance(1000);
  return W(page)(() => {
    const a = (window as any).__neural, list = a._optList || [];
    const out = list.map((o: any) => ({ o, at: a.canonicalState(o.res, o.destinationRole) })).find((x: any) => !a.submissionNode(a.nodes[x.at]));
    return { study: a._studyRoll, sub: a._defendSub != null ? a.nodes[a._defendSub].t : null,
      escapes: list.length > 0 && list.every((o: any) => o.action === "escape"), label: out ? a.choiceLabel(out.o) : null };
  });
}
// an escape card's own press, by its execute button's name (the four escapes share their card's data-tech, the submission's
// name); the button's label is the name, a period, then the card's figures, so the name is matched as that prefix
const escapeSel = (label: string) => `[data-choice-action="escape"] [data-choice-execute][aria-label^="${label.replace(/"/g, '\\"')}."] .ng-choice-title-button`;
async function stageFromMap(page: Page, title: string) {
  await W(page)((t) => {
    const a = (window as any).__neural, i = a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === t);
    if (i < 0) throw new Error("not on the wire: " + t);
    a.stageRollAt(i, "top");
  }, title);
}

test("OFF6: a study staged after a lost roll earns no Tap and Carry On; the coin waits, and the next roll staged in Normal pays it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const s = await defenderSeat(page, j);
  expect({ study: s.study, sub: s.sub, escapes: s.escapes }, "premise: a Normal roll, in the submission's defense").toEqual({ study: false, sub: SUB, escapes: true });
  expect(s.label, "premise: an escape that lands outside a submission").not.toBeNull();
  await j.rig("escape", [0.999]);
  let n = await beatCount(page);
  const sel = escapeSel(s.label!);
  await expect(page.locator(sel), `premise: one escape card is named ${s.label}`).toHaveCount(1);
  await page.locator(sel).scrollIntoViewIfNeeded();
  await j.clickByMouse(sel, "Escape: " + s.label);
  await j.advanceUntil("roll_end", 16000);
  const ends = await page.evaluate((k) => ((window as any).__neural.beats || []).slice(k).filter((b: any) => b.beat === "roll_end").map((b: any) => b.outcome), n);
  expect(ends, "premise: tapped, the roll is lost").toEqual(["lose"]);
  expect(await coinsHeld(page), "premise: the coin is not held yet").not.toContain("tap-and-carry-on");
  // Off, then a roll staged from the map: a study
  await W(page)(() => (window as any).__neural.set("difficulty", "off"));
  n = await beatCount(page);
  await stageFromMap(page, "Side Control Top");
  await j.advance(300);
  expect(await W(page)(() => (window as any).__neural._studyRoll), "premise: the staged roll is a study").toBe(true);
  expect(await beatsSince(page, n), "premise: it was staged").toContain("roll_staged");
  expect(await coinsPaid(page, n), "the study: no coin").toEqual([]);
  expect(await coinsHeld(page), "the study: no coin held").not.toContain("tap-and-carry-on");
  // Normal again: the next roll staged pays the coin that waited, once
  await W(page)(() => (window as any).__neural.set("difficulty", "normal"));
  n = await beatCount(page);
  await stageFromMap(page, "Side Control Top");
  await j.advance(300);
  expect(await W(page)(() => (window as any).__neural._studyRoll), "premise: a Normal roll").toBe(false);
  expect(await coinsPaid(page, n), "the next Normal staging: Tap and Carry On").toEqual(["tap-and-carry-on"]);
  expect(await coinsHeld(page), "and it is held").toContain("tap-and-carry-on");
});
