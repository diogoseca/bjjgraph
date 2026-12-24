import { test, expect } from "@playwright/test";
import { journey } from "../dsl";

/**
 * THE DEFENCE QUESTION IS ASKED ABOVE THE HAND, NOT INSIDE IT (v1.104.4).
 *
 * Owner, on the panic drill: it "should show alike the ng-landcard, in fact it should be a
 * ng-landcard i think. it should never be in the options row lol wtf".
 *
 * It was a 236px flex item inserted as the FIRST CHILD of the escape tray — so the question you
 * have to read sat in the row of things you have to choose between, shifted every escape card one
 * slot right, and competed with them for the same glance under a 4-9s clock. Everywhere else in
 * the app a question is asked ABOVE the hand.
 *
 * It is not merely styled like a landing card, it IS one: the element goes in `_landEl`, so
 * `_dockLandCard`, `_suppressLand`, `attachInput`'s pointer-capture early-return and
 * `clearLandCard` all apply to it without a second copy of any of them.
 */

const enterDefence = (page: any) =>
  page.evaluate(() => {
    const a: any = (window as any).__neural;
    const sub = a.adj[a.currentPos].find((k: number) => a.nodes[k].ty === "submissions");
    a._rollActed = true; // fixture: a prior committed move; navigation alone is calm (v1.227.0)
    a.enterDefense(sub != null ? sub : a.nodes.findIndex((n: any) => n.ty === "submissions"), a._catchProvenance());
  });

const geo = (page: any) =>
  page.evaluate(() => {
    const a: any = (window as any).__neural;
    const p = document.querySelector("[data-landcard=defense]") as HTMLElement;
    if (!p) return null;
    const row = a.optionsRef.current as HTMLElement;
    const pb = p.getBoundingClientRect(), rb = row.getBoundingClientRect();
    const cards = [...row.querySelectorAll("[data-tech]")].filter((c) => c.getBoundingClientRect().height);
    // VIDEO3: a collapsed question, the drill's included, is one hint line inside the row's bottom band, so the
    // row's box now holds this card by design. "Clear of the escape hand" is a claim about the CARDS, and about a
    // press as much as a picture: Answer for Points kept a 44px target and took the bottom 8px of the escape under
    // it, which paints nothing and which a press at a card's centre never meets.
    let samples = 0, stolen = 0;
    for (const c of cards) {
      const b = c.getBoundingClientRect();
      for (let x = b.left + 8; x < b.right - 8; x += 4) for (let up = 1; up <= 12; up++) {
        const at = document.elementFromPoint(x, b.bottom - up);
        if (!at) continue;
        samples++;
        if (p.contains(at)) stolen++;
      }
    }
    return {
      inOptionsRow: row.contains(p),
      isLandCard: p.classList.contains("ng-landcard"),
      isLandEl: a._landEl === p,
      mode: p.getAttribute("data-landcard"),
      // D-338: the article view reads Moves then Questions, so the drill sits below the escape tray;
      // the map view keeps it above. D-352 N3: each view asserts its own direction.
      view: a.get("readerBook", true) !== false ? "article" : "map",
      belowTray: Math.round(pb.top - Math.max(...cards.map((c) => c.getBoundingClientRect().bottom))),
      edge: { samples, stolen },
      aboveTray: Math.round(rb.top - pb.bottom),
      width: Math.round(pb.width),
      escapeCards: row.querySelectorAll("[data-tech]").length,
    };
  });

// STALE CONTRACT (D-338, CI 11e7f83ff): "above the escape hand" was the pre-D-338 order; the claim kept is
// that the drill is a landing card clear of the escape hand, in whichever order the view stacks them.
test("the panic drill is a landing card, clear of the escape hand", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.hydrateAll();
  await j.land("Mount Top");
  await enterDefence(page);
  await page.waitForTimeout(400);

  const g = await geo(page);
  expect(g, "a panic drill (the position deck has cards)").toBeTruthy();
  expect(g!.inOptionsRow, "NEVER in the options row").toBe(false);
  expect(g!.isLandCard, "it is a landing card").toBe(true);
  expect(g!.isLandEl, "...and occupies the landing-card slot, so all its machinery applies").toBe(true);
  expect(g!.mode).toBe("defense");
  // measured before the fix at 1440x900: card bottom 664 vs tray top 657, a 7px overlap
  if (g!.view === "article") expect(g!.belowTray, "in the article view it sits below the escape tray, clear of it (D-338: Moves, then Questions)").toBeGreaterThanOrEqual(0);
  else expect(g!.aboveTray, "in the map view it sits above the escape tray, clear of it").toBeGreaterThanOrEqual(0);
  expect(g!.view, "premise: this journey reads the article view").toBe("article");
  expect(g!.edge.samples, "premise: the escape cards' bottom edges were sampled").toBeGreaterThan(0);
  expect(g!.edge.stolen, "a press on an escape card's bottom edge is that escape, never the drill").toBe(0);
  expect(g!.width, "card width, not a 236px tray item").toBeGreaterThan(300);
  expect(g!.escapeCards, "and every escape is still dealt").toBeGreaterThan(0);
});

test("grading the drill in time pumps the escape odds and spends the window (v1.133.0)", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.hydrateAll();
  await j.land("Mount Top");
  await enterDefence(page);
  await page.waitForTimeout(400);
  // STALE TIMING (D-351, H61): the drill now publishes once the submission's defender article has
  // rendered, and its parked clock arms on the next frame; this pumped harness ticks only when asked.
  await j.landSettled();
  await j.advance(17);
  if (!(await geo(page))) test.skip();

  await j.openQuestion();
  const before = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return { rem: a._decision.remaining, odds: Object.fromEntries(a._optList.map((o: any) => [o.node.t, a.escapeChance(o)])) as Record<string, number> };
  });
  expect(before.rem, "the DRILL carries the question clock (v1.133.0)").not.toBeNull();

  // v1.135.0: MC when warm (the landing idiom, danger skin); reveal/got is the cold fallback
  const mcIdx = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    const card = document.querySelector("[data-landcard=defense]");
    return card && card.querySelector("[data-panic-mc-opt]") && a._mc && a._mc.surface === "panic"
      ? a._mc.correct
      : null;
  });
  if (mcIdx != null) {
    // v1.252.1 (cobbler's round-5 item): the correct option is a draw (mc-shuffle is not rigged here), and at 1440x900 the third sits
    // with its centre at 883 or 901, below the reader's scrollport (880): 5 of 20 isolated runs, all five the third option, and all
    // fifteen others above 880, so a race it is not. U99 b only asks that answers be reachable by scrolling; pressAnswer wheels it up
    // over the question, game input, as a player does.
    await j.pressAnswer(`[data-panic-mc-opt="${mcIdx}"]`, "the correct MC option");
  } else {
    await j.clickByMouse("[data-panic-reveal]", "Show answer");
    await page.waitForTimeout(150);
    await j.clickByMouse("[data-panic-got]", "Got it");
  }
  await page.waitForTimeout(250);

  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return { rem: a._decision.remaining, odds: Object.fromEntries(a._optList.map((o: any) => [o.node.t, a.escapeChance(o)])) as Record<string, number> };
  });
  expect(after.rem, "drilled in time — the window is spent, not refunded").toBeNull();
  // By name: the escapes sort themselves once too, and by index a sort alone read as a climb (v1.424.8). `some` said less than its message.
  expect(Object.keys(before.odds).length, "premise: escapes are dealt").toBeGreaterThan(0);
  expect(Object.keys(before.odds).filter((t) => !(after.odds[t] > before.odds[t])), "every escape's odds climb").toEqual([]);
  await j.expectBeat("escape_odds_pumped");
});

test("it goes when the defence does", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.hydrateAll();
  await j.land("Mount Top");
  await enterDefence(page);
  await page.waitForTimeout(400);
  if (!(await geo(page))) test.skip();

  await page.evaluate(() => {
    const a: any = (window as any).__neural;
    a._optPick(a._optList[0]);           // take an escape
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => !!document.querySelector("[data-landcard=defense]")),
    "no panic card survives the escape").toBe(false);
  expect(await page.evaluate(() => (window as any).__neural._landEl === null ||
    (window as any).__neural._landMode !== "defense"),
    "and the landing-card slot is free for the next landing").toBe(true);
});
