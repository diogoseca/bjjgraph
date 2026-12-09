import { test, expect } from "@playwright/test"
import { journey } from "../dsl"

/**
 * SHOW EVERY OPTION — the three things uncapping the hand had to pay for (v1.123.0).
 *
 * `option-hand.spec.ts` pins that every legal move is DEALT. This file pins the consequences the
 * owner would feel: the decision clock must not scale with the hand, the deck warm-up must not
 * scale with it either (it is on the first-hand payload bill), and the "see more" affordance must
 * sit ABOVE the hand rather than on top of the account chip — and must not appear on a small
 * screen at all.
 *
 * Owner: "show all, fold the overflow, we currently have a 'see more' suggestion already, but
 * should be shown ABOVE the options row, rather than on bottom of it cos in mobile that see more
 * overlaps user icon and text, and in mobile screens or small screens i mean dont show it."
 */

const TRAY = `(() => {
  const a = window.__neural, row = a.optionsRef.current;
  return {
    cards: row.querySelectorAll("[data-tech]").length,
    dsec: a._decisionDsec,
    scrollW: row.scrollWidth, clientW: row.clientWidth,
  };
})()`

/** Every live role-hand, with the clock the app actually armed for it. */
const CLOCKS = `(async () => {
  const a = window.__neural;
  const real = a.hydrateDecks.bind(a);
  let keys = null;
  a.hydrateDecks = (k) => { keys = (k || []).slice(); return Promise.resolve([]); };
  const out = [];
  for (let i = 0; i < a.nodes.length; i++) {
    const n = a.nodes[i];
    if (n.ty !== "positions" || !n.posId || n.cal?.stateAlias) continue;
    if (n.rep === false) continue;   // ONE ENTRY PER SITE (v1.125.0): both halves answer for the same two role-hands
    for (const role of ["top", "bottom"]) {
      a.currentPos = i; a.playerRole = role;
      keys = null;
      let cards = 0;
      try {
        cards = (a.optionsFor(i) || []).length;
        if (!cards) continue;
        a.enterLand(false);
      } catch (e) { continue }
      await new Promise((r) => setTimeout(r, 0));
      out.push({ st: n.posId + "/" + role, cards: cards, dsec: a._decisionDsec, armed: a._decision ? a._decision.remaining : "none", warmed: keys ? new Set(keys).size : 0 });
    }
  }
  a.hydrateDecks = real;
  return out;
})()`


test("the hand never expires — the clock belongs to the question (v1.133.0)", async ({ page }) => {
  // v1.123.0's Hick's-law knee is retired with the hand clock it shaped. The owner's inversion:
  // "pressure should not be on the choices … the choices are fun to click." Two claims, both
  // corpus-wide and both mutant-killable:
  //   1. every dealt hand's window is DISARMED at deal (CLOCKS stubs deck hydration, so no
  //      question can mount — and without a question there is NO clock at all);
  //   2. the flat per-question window is `decisionSec`, hand size irrelevant — 34 cards get the
  //      same seconds as 3 (the knee's constants are deleted; _decisionDsec IS the setting).
  const j = journey(page)
  await j.boot("/")
  const hands: any[] = await page.evaluate(CLOCKS)
  expect(hands.length, "every distinct position seat was driven through enterLand").toBe(242) // census:positionChoiceSeats
  for (const h of hands) {
    expect(h.armed, `${h.st} (${h.cards} cards) deals with a disarmed window`).toBe(null)
    expect(h.dsec, `${h.st}'s per-question window is the flat setting`).toBe(9)
  }
  // …and a REAL landing that times out keeps its hand: the reveal is the whole penalty.
  // (Fresh boot first: the CLOCKS sweep drives 272 direct pokes and leaves the camera unaimed —
  // the same reason the wheel journey arrives through j.land.)
  await j.boot("/")
  await j.land("Mount Top")
  const before = await page.evaluate(() => ((window as any).__neural.optionIdxs || []).length)
  await j.openQuestion() // U47 d: only a question taken up with Answer for Points can expire; Moves stay untimed.
  await j.advance(30_000)
  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural
    return { hand: (a.optionIdxs || []).length, beats: (a.beats || []).map((b: any) => b.beat) }
  })
  expect(after.hand, "the hand survives its question's expiry").toBe(before)
  expect(after.beats, "which is a named reveal, not a hesitation").toContain("land_q_expired")
  expect(after.beats).not.toContain("hesitated")
})

test("the hand uncapped; the deck warm-up did not", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  const hands: any[] = await page.evaluate(CLOCKS)

  // The warm-up is on the first-hand payload bill (payload-first-hand freezes its request set at
  // [data-tech], which resolves after enterLand's one-macrotask deferral — its own report shows
  // five flashcards/*.json rows). Warming every card of an uncapped hand costs +15,819 B gzip on
  // the average first visit against 7,050 B of headroom, so this is the one thing that had to
  // keep counting to ten: NG_PREFETCH_CAP options plus the position's own deck.
  for (const h of hands)
    expect(h.warmed, `${h.st} warmed ${h.warmed} decks for a ${h.cards}-card hand`).toBeLessThanOrEqual(11)

  // Hands over the cap warm fewer decks than they show. Both counts are census-tracked:
  // v1.229.0 combines Grasshopper's moves into Inverted, increasing both overflow counts.
  const overCap = hands.filter((h) => h.cards > 10)
  expect(overCap.length, "hands dealing more than the warm-up cap").toBe(22) // census:handsOverPrefetchCap
  const strictly = hands.filter((h) => h.cards > 11)
  expect(strictly.length, "hands warming strictly fewer decks than they deal cards").toBe(17) // census:handsOverWarmCap
  for (const h of strictly) {
    expect(h.warmed, `${h.st} caps its warm-up at 10 options + its own deck`).toBe(11)
    expect(h.warmed, `${h.st} warms fewer decks than it deals cards`).toBeLessThan(h.cards)
  }
  const stand = hands.find((h) => h.st === "standing-position/top")!
  // 34 until v1.250.2: H4 and H5 deal Kouchi Gari and Uchi Mata here.
  expect(stand.cards, "36 cards dealt").toBe(36)
  expect(stand.warmed, "11 decks warmed").toBe(11)
})

// THE GLIDE IS PACED BY FRAMES, SO IT IS MEASURED IN FRAMES (FLAKY1, v1.262.9). `_trayGlideBy` closes
// 22% of the gap on each animation frame, so a slow runner slows it down WITH its frame rate. This
// test used to give it fixed sleeps instead: 250 ms to pass 100 px, then 12 × 60 ms + 200 ms to land.
// With every frame callback delayed 60 ms (about 16 fps), the app untouched, the old form went red at
// "the last card is reachable" (9 of 9, 112-211 px short). Now the page counts its own frames: a sampler records
// the tray each frame and the frame of each wheel, the spec POLLS the glide to its end, and the pace
// is asserted in frames, which is what the old sleeps allowed at 60 fps (15 frames for the first
// 100 px, 40 frames from the wheel that sends the target to the end until the glide stops).
// Mutants, red here by name: the wheel handler removed ("a wheel over the hand scrolls the hand"); the
// v1.213.2 creep, no landing branch, so the rAF runs forever a few px short ("the glide finishes"; the
// old form passed it); a glide whose steps shrink to 2.2%, which creeps short the same way ("the glide
// finishes"); a glide four times slower that still lands ("lands within 40 frames"); a target 60 px
// short of the end ("the last card is reachable").
const TRAY_TRACE = `(() => {
  const w = window, a = w.__neural, el = a.optionsRef.current;
  const t = w.__trayTrace = { f: 0, on: true, wheels: [], samples: [] };
  // registered after the app's own wheel listener on the same row, so it reads the target that wheel set
  el.addEventListener("wheel", () => t.wheels.push({ f: t.f, to: a._trayTo }), { passive: true });
  const tick = () => {
    if (!t.on) return;
    t.f++;
    t.samples.push({ f: t.f, l: el.scrollLeft, gliding: !!a._trayRaf || a._trayTo != null });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`

// (the three "overflow hint" describes that lived here — above the hand, click+wheel, not on a
// phone, not in landscape — went with the hint itself in v1.171.1, owner: "it's too much on
// screen to have the see more and the x". The wheel half of the reach test survives below.)
test.describe("reaching the folded cards", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("a wheel over the hand scrolls it to the last card", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Standing Position Top") // finish the arrival before rendering the tray
    await page.locator("[data-tech]").first().waitFor({ state: "attached" })
    await j.advance(600)

    const left = () => page.evaluate(() => (window as any).__neural.optionsRef.current.scrollLeft)
    expect(await left(), "the tray starts at the beginning").toBe(0)
    expect(await page.locator(".ng-seemore").count(), "no see-more hint exists any more (v1.171.1)").toBe(0)

    // a wheel over the tray scrolls it. A VERTICAL wheel does not scroll a horizontally
    // overflowing element in any browser, so without the v1.123.0 handler a mouse user could not
    // reach card 34 by scrolling at all.
    // CLAIM CHANGED (UXLAB #90, owner 2026-12-04: "scrolling over the moves scrolls the page down, not the moves sideways"):
    // the hand lands inside the reader, which scrolls, so its vertical wheel is the page's now (reader-wheel.spec.ts). What
    // glides the row there is the across wheel (a trackpad's swipe, Shift+wheel), still the handler's, still preventDefaulted.
    const box = await page.evaluate(() => {
      const r = (window as any).__neural.optionsRef.current.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })
    await page.evaluate(TRAY_TRACE) // the page's frame count, from before the first wheel
    await page.mouse.move(box.x, box.y)
    await page.mouse.wheel(600, 0)
    await expect.poll(() => page.evaluate(() => (window as any).__trayTrace.samples.some((s: any) => s.l > 100)),
      { message: "a wheel over the hand scrolls the hand", timeout: 15_000 }).toBe(true)
    const first = await page.evaluate(() => {
      const t = (window as any).__trayTrace
      return { wheels: t.wheels.length, at: t.wheels[0]?.f, past: t.samples.find((s: any) => s.l > 100)?.f }
    })
    expect(first.wheels, "the page saw the one wheel").toBe(1)
    expect(first.past - first.at, "…and the tray passed 100 px within 15 frames of it (250 ms at 60 fps)").toBeLessThanOrEqual(15)

    // the far end is reachable: keep wheeling and the tray bottoms out at its full extent
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(900, 0); await page.waitForTimeout(60) }
    // poll the glide to its end: no frame left running and no target pending, however slow the frames
    await expect.poll(() => page.evaluate(() => { const a = (window as any).__neural; return !a._trayRaf && a._trayTo == null }),
      { message: "the glide finishes", timeout: 15_000 }).toBe(true)
    const end = await page.evaluate(() => {
      const w = window as any, el = w.__neural.optionsRef.current, t = w.__trayTrace, max = el.scrollWidth - el.clientWidth
      t.on = false
      const sent = t.wheels.find((x: any) => x.to === max) // the wheel that sent the glide's target to the end
      const landed = sent && t.samples.find((s: any) => s.f > sent.f && !s.gliding)
      return { l: el.scrollLeft, max, sent: sent ? sent.f : null, landed: landed ? landed.f : null }
    })
    expect(end.max - end.l, "the last card is reachable").toBeLessThan(4)
    expect(end.max - end.l, "…and the glide lands ON the end, not 1-2 px short of it (v1.213.2)").toBeLessThan(1)
    expect(end.sent, "a wheel sent the glide's target to the end").not.toBeNull()
    expect(end.landed, "the page saw the glide stop after that wheel").not.toBeNull()
    expect(end.landed! - end.sent!, "the glide lands within 40 frames of being sent to the end (what the old sleeps allowed at 60 fps)").toBeLessThanOrEqual(40)
  })
})
