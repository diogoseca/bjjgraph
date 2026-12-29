import { expect, test } from "@playwright/test";
import { journey } from "../dsl";

/**
 * ONE SUBJECT PER LABEL (v1.104.1).
 *
 * Owner, mid-roll: the announcer read "OPPONENT DEFENDS Crucifix Maintenance" while the graph
 * read "DEFENDING Crucifix Maintenance" — "wtf is this incoherence? also seems to me like
 * opponent tried to go for crucifix and we're defending right?" Right on all counts. Two labels
 * were describing one event with two different subjects, and one of them was picked by a
 * top/bottom test standing in for an offence/defence test — the same defect class as
 * roleIdx-vs-valIdx (v1.103.0), so a bottom-authored attack announced itself as a defence.
 *
 * The rule the owner set, and what this pins:
 *   opponent acts -> announcer "Opponent goes for X",  graph verb "Defending"
 *   you act       -> announcer "You go for Y",         graph verb "Attacking" for a submission, "Attempting" for any
 *                    other move of yours (v1.436.5: a guard pass or an escape is no attack)
 *
 * The announcer names WHO IS INITIATING. The graph verb names YOUR posture toward that move.
 * They can never contradict, because they are no longer answering the same question.
 */

// setEvent writes STRAIGHT to the DOM (evKickerRef / evTextRef) — there is no state object to
// read, so the announcer is measured where the user reads it.
const announced = (page: any) =>
  page.evaluate(() => {
    const a: any = (window as any).__neural;
    const k = a.evKickerRef && a.evKickerRef.current;
    const t = a.evTextRef && a.evTextRef.current;
    return { label: k ? k.textContent : null, detail: t ? t.textContent : null };
  });

const graphVerb = (page: any) =>
  page.evaluate(() => {
    const a: any = (window as any).__neural;
    return a.activeMove ? { verb: a.activeMove.verb, idx: a.activeMove.idx } : null;
  });

for (const [what, ty, verb] of [
  ["a submission", "submissions", "Attacking"],
  ["a move to another place", "transitions", "Attempting"],
])
test(`when YOU act: announcer says you go for it, graph says ${verb.toLowerCase()} for ${what}`, async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");

  const tech = await page.evaluate((ty) => {
    const a: any = (window as any).__neural;
    const i = (a.optionIdxs || []).find((k: number) => a.nodes[k].ty === ty);
    return i != null ? a.nodes[i].t : null;
  }, ty);
  expect(tech, "a hand to pick from").toBeTruthy();

  await j.pick(tech!);
  await page.waitForTimeout(150);

  const ev = await announced(page);
  const gv = await graphVerb(page);
  expect(ev.label, "the announcer names the actor: you").toBe("You go for");
  // the announce block renders splitName(): main, with the `from …` qualifier under it
  expect(tech!.startsWith(ev.detail!.split("from")[0].trim()), "and the move it is about").toBe(true);
  expect(gv!.verb, "your posture toward your own move").toBe(verb);
});

test("when the OPPONENT acts: announcer says they go for it, graph says defending", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");

  // drive the opponent's turn through the same seam the roll uses
  await page.evaluate(() => (window as any).__neural.opponentDefend());
  await page.waitForTimeout(150);

  const ev = await announced(page);
  const gv = await graphVerb(page);
  expect(ev.label, "the announcer names the actor: the opponent").toBe("Opponent goes for");
  expect(gv!.verb, "YOUR posture while they attack — never 'Attacking'").toBe("Defending");

  // THE COHERENCE ITSELF: the two labels are about the same move and cannot contradict.
  const sameMove = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return a.splitName(a.nodes[a.activeMove.idx].t).main;
  });
  expect(ev.detail!.startsWith(sameMove), "both labels describe one move").toBe(true);
});

test("BOTH opponent branches use the same verb — a submission attempt is not you attacking", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");

  // The two opponent branches (submission attempt vs positional move) used OPPOSITE graph verbs:
  // "Attacking" on one, "Defending" on the other, for the same actor. Walk enough opponent turns
  // to hit both and assert they never disagree.
  const verbs = new Set<string>();
  for (let n = 0; n < 12 && verbs.size < 2; n++) {
    await j.land("Mount Top");
    await page.evaluate(() => (window as any).__neural.opponentDefend());
    await page.waitForTimeout(60);
    const gv = await graphVerb(page);
    const ev = await announced(page);
    if (gv) verbs.add(gv.verb);
    if (ev.label) {
      expect(ev.label, "every opponent action names the opponent").toBe("Opponent goes for");
      expect(gv!.verb, "and leaves YOU defending, on every branch").toBe("Defending");
    }
  }
  expect(verbs.has("Attacking") || verbs.has("Attempting"), "no opponent branch may claim YOU are attacking").toBe(false);
});

/**
 * "DECIDE 1…" IS THE HAND'S SENTENCE AND CANNOT OUTLIVE THE HAND (v1.128.1).
 *
 * Owner: "when i click another node amid a 'Decide 3/2/1' the Decide number (in this case '1...')
 * gets stuck there, even tho i navigated to another node and the time bars are now back full at
 * 100% and the game is correctly paused. (the 'Decide 1...' makes no sense in this UX gameplay
 * state)."
 *
 * ROOT CAUSE, and it is a guard doing more than it says. `enterLand` DOES drop a stale announcer —
 * but only `if (!first)`, and clicking a node stages a fresh board whose landing IS a roll's
 * opening state, so it passes `first` and skipped the clear. Flipping that guard would wipe
 * legitimate arrival copy, so instead the countdown sentence now OWNS ITS OWN LIFETIME:
 * `_tickDecision` stamps `_evCountdown = d` when it writes the line, any other `setEvent` clears
 * the stamp (so "Time's up" is untouched — it reaches `setEvent` too), and `clearOptions` drops
 * the line if the stamp is still standing when the hand is torn down.
 *
 * ESC2 (v1.359.0): the owner's press on another node amid the countdown now LEAVES the roll for the
 * bare map instead of staging that node (ruling a: "if I click the graph, it exits it with no
 * trace"), so this test was renamed from "...does not survive staging another node" and its
 * staging premise became the leave's. Every assertion on the line, the window and the stamp stands.
 */
test("a Decide countdown does not survive a press on another node", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  // THE START IS RIGGED (v1.198.2, §6.3). Left to `rng("start-pos")` this journey opened somewhere
  // new every run and so clicked a different node every run. From Front Headlock its old picker —
  // "any position inside the box", ruleset-blind — chose Guillotine Control, which the no-gi mask
  // removes from the hit test: the click staged nothing, the countdown stood, and CI shard 1/4
  // went red on a correct build (it passed on the previous commit, whose draw opened elsewhere).
  // Front Headlock stays the start BECAUSE it is the case that picker got wrong. Measured over
  // every position as a start: the picker below finds an exposed alternative from 126 of 133;
  // the 7 it cannot are submission holds (Guillotine/Darce/Aoki/Anaconda/Kneebar/Omoplata/Estima
  // Lock Control), which is why the start is pinned rather than left to the draw.
  await j.rig("role", [0]);
  await page.evaluate(() => {
    const a: any = (window as any).__neural;
    const idx = a.nodes.findIndex((n: any) => n.id === "Positions/Front-Headlock");
    if (idx < 0) throw new Error("position not found: Positions/Front-Headlock");
    a.rigStart(idx);
  });
  await j.advance(6000);
  await j.engage(); // v1.137.0: the clock waits for the player — this journey plays one

  await j.openQuestion(); // U47 d: Answer for Points starts this card's clock; engagement alone is free.

  // burn the live window down into the <=3s warning band, where the countdown is written
  for (let i = 0; i < 40; i++) {
    await j.advance(500);
    if ((await announced(page)).label === "Answer") break;
  }
  const hot = await announced(page);
  expect(hot.label, "the countdown really is on screen").toBe("Answer");
  const shown = await page.evaluate(
    () => (window as any).__neural.evRef.current.style.opacity,
  );
  expect(shown, "and visible").toBe("1");

  // The larger article flow can cover the only other position at roll zoom.
  // Reveal more of the graph through the real wheel before choosing the target;
  // the live countdown below must survive this map gesture until the node click.
  const canvasPoint = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    for (let y = 180; y < a.H - 30; y += 80) for (let x = 30; x < a.W - 30; x += 80)
      if (document.elementFromPoint(x, y) === a.canvas) return { x, y };
    return null;
  });
  expect(canvasPoint, "the map has an exposed wheel target").not.toBeNull();
  await page.mouse.move(canvasPoint!.x, canvasPoint!.y);
  await page.mouse.wheel(0, 700);
  await j.advance(150);

  // Select a real, exposed alternative POSITION, not merely a projected point.
  // The live pointerup hit test uses all ruleset-visible node types, so reject
  // coincident/nearby competitors and DOM overlays before performing the gesture.
  const target = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    const rect = a.canvas.getBoundingClientRect();
    const scale = a.W / a.cam.vw;
    const visible = a._rulesetMask();
    for (const n of a.nodes) {
      if (n.idx === a.currentPos || n.idx === a.focusIdx || n.ty !== "positions"
        || !visible[n.idx] || !a.rsAllowsIdx(n.idx)) continue;
      const x = (n.x - a.cam.cx) * scale + a.W / 2;
      const y = (a._LY(n) - a.cam.cy) * scale + a.H / 2;
      // Sections move the card/hand into a native scrollport. Its real hit boxes
      // replace the old fixed 320px/340px exclusion, which hid exposed nodes.
      if (!(x > 24 && x < a.W - 24 && y > 68 && y < a.H - 24)) continue;
      const sx = rect.left + x, sy = rect.top + y;
      if (document.elementFromPoint(sx, sy) !== a.canvas) continue;
      // Avoid float-rounded ties and the pointermove-only seat-star affordance.
      if (a.nodes.some((m: any) => m.idx !== n.idx && visible[m.idx]
        && Math.hypot(m.x - n.x, a._LY(m) - a._LY(n)) * scale < 2)) continue;
      if ((a._seatStarAnchors || []).some((p: any) =>
        x >= p.roleX - 36 && x <= p.x + 22 && Math.abs(y - p.y) <= 22)) continue;
      return { idx:n.idx, id:n.id, from:a.currentPos, sx, sy };
    }
    return null;
  });
  expect(target, "an exposed alternative playable position exists").not.toBeNull();
  await page.mouse.move(target!.sx, target!.sy);
  const premise = await page.evaluate((t) => {
    const a: any = (window as any).__neural;
    return { hit:a._hover?.idx, from:a.currentPos,
      exposed:document.elementFromPoint(t.sx,t.sy) === a.canvas,
      hot:a._evCountdown === a._decision && a._evCountdown != null,
      kicker:a.evKickerRef.current?.textContent, opacity:a.evRef.current?.style.opacity };
  }, target!);
  expect(premise, "the real pointer reaches the alternative node while the old countdown is live")
    .toEqual({ hit:target!.idx, from:target!.from, exposed:true,
      hot:true, kicker:"Answer", opacity:"1" });
  await page.mouse.click(target!.sx, target!.sy);
  // ESC2 (v1.359.0, the orchestrator's ruling a on the owner's "if I click the graph, it exits it with no trace"): a press on
  // a node DURING A ROLL leaves the roll for the bare map; until then it staged the node pressed, and this test asserted that
  // staging ({ current, focus, staged } = the node). The owner's complaint is the same, and so is every assertion after this
  // one: the sentence must not outlive its hand, whichever way the hand ends. The leave reaches `clearOptions` (in
  // `_enterRoam`), which releases the stamped line as staging did; `_bareMap` then hides the announcer outright, so a mutant of
  // `clearOptions`' stamp alone (R10) no longer turns this test red (the bare map covers it; the search test below names it). Staging another node one press away,
  // from the bare map, is restart-notice.spec.ts claim 2 and esc-leaves-roll.spec.ts.
  const left = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return { roam:!!a._roam, focus:a.focusIdx, paused:!!a.paused };
  });
  expect(left, "the real click amid the countdown left the round: free roam, nothing selected, the game stopped")
    .toEqual({ roam:true, focus:-1, paused:true });
  await j.advance(1500);

  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    const k = a.evKickerRef.current;
    return {
      opacity: a.evRef.current ? a.evRef.current.style.opacity : null,
      kicker: k ? k.textContent : null,
      paused: !!a.paused,
      // the three facts the owner listed as contradicting the sentence
      remaining: a._decision ? a._decision.remaining : null,
      total: a._decision ? a._decision.total : null,
      stamp: a._evCountdown == null,
    };
  });
  // THE CLAIM IS "THE COUNTDOWN IS NOT WHAT YOU ARE LOOKING AT", not "the announcer is blank".
  // A first version asserted `opacity === "0"` and failed once in a full-suite run at opacity "1" —
  // on a build with the fix in — because the staged landing had legitimately said something ELSE
  // by the time it read. Standing the announcer down and REPLACING the sentence are both correct
  // outcomes; leaving "Decide 1…" up is the only wrong one.
  const orphaned = after.opacity !== "0" && after.kicker === "Answer";
  expect(
    orphaned,
    `the stuck countdown is gone (opacity ${after.opacity}, kicker "${after.kicker}")`,
  ).toBe(false);
  expect(after.paused, "the game is stopped, as the owner observed (free roam now, a staged board until v1.359.0)").toBe(true);
  // v1.133.0: the window belongs to the QUESTION — after staging it is either a fresh window or
  // not yet armed; a drained orphan is the bug. v1.134.0 sharpened "fresh": the clock never
  // pauses ("that's our test to the user", owner), so the staged question's window is already
  // draining when we read it — fresh means WELL ABOVE the ≤3s band the orphan was stuck in,
  // not byte-equal to total.
  expect(after.remaining == null || after.remaining > 3000, "no drained orphan window").toBe(true);
  expect(after.stamp, "the ownership stamp was released with it").toBe(true);
});

/**
 * ...AND STAGED FROM THE DRAWER (ESC2-R2, the reader of PR #508, F5). The press above now leaves the roll, and the leave hides
 * the announcer whole (`_bareMap`). A place picked in the drawer's search is the other road off a live countdown, and it has
 * TWO releases (a probe traced the calls): the reference teardown runs first (`_leaveRollForReference`, whose own
 * `setEvent("", "", "muted")` releases the stamp and blanks the line), then the staging (`rollFromPosition` -> `clearOptions`
 * -> `_dropCountdownEvent`). So `clearOptions`' release alone (R10) is a NON-KILL here as above, named: the teardown releases
 * the stamp too. With both dropped (R10x) this test is red ("the countdown is gone": opacity 1, kicker "Answer"): what it pins
 * is the road's outcome, whichever of its writers does it. R10 ALONE is red at "a Decide countdown does not survive a
 * technique's roll started from the drawer's Explore".
 */
test("a Decide countdown does not survive a place staged from the drawer's search", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.rig("role", [0]);
  await page.evaluate(() => {
    const a: any = (window as any).__neural;
    const idx = a.nodes.findIndex((n: any) => n.id === "Positions/Front-Headlock");
    if (idx < 0) throw new Error("position not found: Positions/Front-Headlock");
    a.rigStart(idx);
  });
  await j.advance(6000);
  await j.engage();
  await j.openQuestion();
  for (let i = 0; i < 40; i++) {
    await j.advance(500);
    if ((await announced(page)).label === "Answer") break;
  }
  expect((await announced(page)).label, "the countdown really is on screen").toBe("Answer");
  await j.clickByMouse(".ng-search", "the search icon");
  await expect(page.locator(".ng-explorer-search input"), "the drawer's search, focused").toBeFocused();
  await page.keyboard.type("side control");
  await expect(page.locator(".ng-learning-list"), "its results").toContainText(/\d+ results?/);
  const premise = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return { hot: a._evCountdown != null && a._evCountdown === a._decision, kicker: a.evKickerRef.current?.textContent, opacity: a.evRef.current?.style.opacity };
  });
  expect(premise, "the countdown line is still up, stamped, as the place is picked").toEqual({ hot: true, kicker: "Answer", opacity: "1" });
  await j.clickByMouse('div:has(> [data-search-row="Positions/Side-Control"]) [data-seat-press="top"]', "Side Control's Top in the search");
  await j.advance(1500);
  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return { t: a.nodes[a.currentPos]?.t || "", opacity: a.evRef.current.style.opacity, kicker: a.evKickerRef.current?.textContent, stamp: a._evCountdown == null };
  });
  expect(after.t, "the pick staged Side Control").toMatch(/Side Control/);
  expect(after.opacity !== "0" && after.kicker === "Answer", `the countdown is gone (opacity ${after.opacity}, kicker "${after.kicker}")`).toBe(false);
  expect(after.stamp, "the ownership stamp was released with it").toBe(true);
});

/** A Decide countdown on screen: Front-Headlock, engaged, its question open, until the announcer says "Answer". */
async function decideCountdown(page: any, j: any) {
  await j.boot("/");
  await j.rig("role", [0]);
  await page.evaluate(() => {
    const a: any = (window as any).__neural;
    const idx = a.nodes.findIndex((n: any) => n.id === "Positions/Front-Headlock");
    if (idx < 0) throw new Error("position not found: Positions/Front-Headlock");
    a.rigStart(idx);
  });
  await j.advance(6000);
  await j.engage();
  await j.openQuestion();
  for (let i = 0; i < 40; i++) {
    await j.advance(500);
    if ((await announced(page)).label === "Answer") break;
  }
  expect((await announced(page)).label, "the countdown really is on screen").toBe("Answer");
}
const countdownOf = (page: any) => page.evaluate(() => {
  const a: any = (window as any).__neural;
  return { drawer: !!a.deckShown, here: a.currentPos, hot: a._evCountdown != null && a._evCountdown === a._decision, kicker: a.evKickerRef.current?.textContent, opacity: a.evRef.current?.style.opacity, stamp: a._evCountdown == null };
});

/**
 * ...AND BESIDE THE OPEN DRAWER (ESC2-R3, the reader of PR #508's R2-2; PR #513's M2). A press on a place beside the open drawer
 * used to stage it (`stageRollAt` -> `rollFromPosition` -> `clearOptions`), the road on which `clearOptions`' release
 * (`_dropCountdownEvent`) was the only writer that took the line (R10). Since PR #513's M2 (the orchestrator's ruling, 7 Dec
 * 2026: during a live roll "the first press on the map, bare OR on a place, only closes the drawer") that press closes the
 * drawer and nothing else: the question and its countdown are the roll's and go on. R10's road is now a technique's ▶ in the
 * drawer's Explore (its sheet's Start roll: `playFrom` -> `rollFromPosition` -> `clearOptions`, no reference teardown), where
 * the release is again the only writer of the stamp: R10 is red there ("the ownership stamp was released with it").
 */
test("a Decide countdown beside the open drawer: the first press on a place only closes the drawer, and the countdown goes on", async ({ page }) => {
  const j = journey(page);
  await decideCountdown(page, j);
  await j.clickByMouse(".ng-logo", "open the drawer");
  await j.advance(300);
  // a position orb beside the drawer: the canvas owns its drawn point and the app's own picker gives it there
  const target = await page.evaluate(() => {
    const a: any = (window as any).__neural, rect = a.canvas.getBoundingClientRect(), scale = a.W / a.cam.vw, was = a._hover;
    const seat = a.nodes[a.currentPos], visible = a._rulesetMask();
    try {
      for (const n of a.nodes) {
        if (n.ty !== "positions" || n.pairId === seat.pairId || !visible[n.idx] || !a.rsAllowsIdx(n.idx)) continue;
        const sx = rect.left + (n.x - a.cam.cx) * scale + a.W / 2, sy = rect.top + (a._LY(n) - a.cam.cy) * scale + a.H / 2;
        if (!(sx > 24 && sx < innerWidth - 24 && sy > 68 && sy < innerHeight - 24) || document.elementFromPoint(sx, sy) !== a.canvas) continue;
        a._hover = null; a._updateHover({ type: "pointerup", clientX: sx, clientY: sy });
        if (a._hover?.idx === n.idx) return { idx: n.idx, t: n.t, sx, sy };
      }
    } finally { a._hover = was; }
    return null;
  });
  expect(target, "a pressable position orb beside the drawer").not.toBeNull();
  const before = await countdownOf(page);
  expect({ drawer: before.drawer, hot: before.hot, kicker: before.kicker, opacity: before.opacity }, "the drawer open, the countdown line still up and stamped, as the place is pressed")
    .toEqual({ drawer: true, hot: true, kicker: "Answer", opacity: "1" });
  await page.mouse.click(target!.sx, target!.sy);
  await j.advance(100);
  const after = await countdownOf(page);
  expect({ drawer: after.drawer, here: after.here, hot: after.hot, kicker: after.kicker, opacity: after.opacity },
    `the press closes the drawer and stages nothing (${target!.t} not staged): the countdown goes on, stamped`).toEqual({ drawer: false, here: before.here, hot: true, kicker: "Answer", opacity: "1" });
});

test("a Decide countdown does not survive a technique's roll started from the drawer's Explore", async ({ page }) => {
  const j = journey(page);
  await decideCountdown(page, j);
  await j.clickByMouse(".ng-logo", "open the drawer");
  await page.evaluate(() => (window as any).__neural.openPane("explore"));
  await j.advance(300);
  const head = page.locator("[data-explore-section]", { hasText: /^Transitions/ }).first();
  let hb = await head.boundingBox();
  for (let k = 0; k < 30 && !hb; k++) { await j.advance(100); hb = await head.boundingBox(); }   // the section drawn
  expect(hb, "Explore's Transitions section").not.toBeNull();
  await page.mouse.click(hb!.x + 20, hb!.y + hb!.height / 2);
  await j.advance(300);
  const row = page.locator("[data-play-from]").first();
  await row.scrollIntoViewIfNeeded();
  const id = await row.getAttribute("data-play-from");
  await j.clickByMouse(`[data-play-from="${id}"]`, "a technique's ▶ in Explore");
  await j.advance(100);
  const before = await countdownOf(page);
  expect({ hot: before.hot, kicker: before.kicker }, "the countdown line still stamped, as the roll is started").toEqual({ hot: true, kicker: "Answer" });
  await j.clickByMouse(".ng-cf-yes", "the sheet's Start roll");
  await j.advance(1500);
  const after = await countdownOf(page);
  expect(after.here, "the roll started elsewhere").not.toBe(before.here);
  expect(after.opacity !== "0" && after.kicker === "Answer", `the countdown is gone (opacity ${after.opacity}, kicker "${after.kicker}")`).toBe(false);
  expect(after.stamp, "the ownership stamp was released with it").toBe(true);
});

/**
 * ...AND THE NEXT REAL SENTENCE IS NOT COLLATERAL.
 *
 * `clearOptions` runs on the way into EVERY landing, so a naive "clear the announcer when the hand
 * goes" would eat whatever the roll said next. The stamp is what keeps them apart: every other
 * `setEvent` releases it, so only an orphaned countdown is ever dropped. This walks a real roll
 * through an expiry and asserts the sentences after it reach the screen and stay.
 *
 * DISCLOSED, PRE-EXISTING, NOT FIXED: **"Time's up" never reaches the screen at all.**
 * `_tickDecision` writes it and then calls `pick(chosen)` on the very next line, and that runs
 * `enterAttempt` -> `setEvent("You go for", ...)` SYNCHRONOUSLY, so the expiry's own explanation is
 * overwritten before a single frame renders. Measured on HEAD's bundle as well as this one: the
 * visible sequence is `Decide -> You go for -> Failed -> Opponent goes for`, with no "Time's up"
 * in it on either build. So the one message that explains why the position moved without the
 * player choosing is dead copy. It is left alone here because fixing it is a gameplay-copy change
 * the owner has not asked for, and this commit is about a stuck countdown.
 */
test("the sentences after an expiry survive the hand being torn down", async ({ page }) => {
  // v1.218.0: the expiry no longer WRITES the announcer — its cause rises over "Your options" and
  // the cards take the hit (outcome-on-cards.spec.ts). So the claim moves with it: the countdown is
  // RELEASED at expiry (never left pinned on "Answer 1…"), the expiry is named by the cause, and
  // the roll's next real sentence still reaches the screen and stays — it is not collateral.
  const j = journey(page);
  await j.boot("/");
  await j.advance(6000);
  await j.engage(); // v1.137.0: the clock waits for the player — this journey plays one
  await j.openQuestion(); // U47 d: the question expires only after Answer for Points

  const seen: string[] = [];
  let named = false;
  for (let i = 0; i < 220 && !named; i++) {
    await j.advance(100);
    const s = await page.evaluate(() => {
      const n: any = (window as any).__neural;
      const k = n.evKickerRef.current;
      return {
        label: k ? k.textContent : null,
        opacity: n.evRef.current ? n.evRef.current.style.opacity : null,
        stamp: n._evCountdown == null,
        cause: Array.from(document.querySelectorAll(".ng-cause")).map((e: any) => e.textContent.trim()),
      };
    });
    if (s.label && s.opacity === "1") {
      seen.push(s.label);
      // anything that is NOT the countdown must have released the stamp
      if (s.label !== "Answer") expect(s.stamp, `"${s.label}" released the countdown stamp`).toBe(true);
    }
    if (s.cause.includes("too slow")) named = true;
  }
  expect([...new Set(seen)], "the countdown was reached").toContain("Answer");
  expect(named, "the expiry named itself — as the cause over your options").toBe(true);
  const at = await page.evaluate(() => {
    const n: any = (window as any).__neural;
    return { stamp: n._evCountdown == null, opacity: n.evRef.current?.style.opacity, kicker: n.evKickerRef.current?.textContent };
  });
  expect(at.stamp, "the countdown stamp was released at expiry").toBe(true);
  expect(at.opacity === "1" && at.kicker === "Answer", `the countdown is not left pinned (opacity ${at.opacity}, "${at.kicker}")`).toBe(false);

  // the roll's next real sentence reaches the screen and stays
  await j.rig("resolve", [0.99]);
  await j.rig("outcome", [0.99]);
  await page.evaluate(() => { const a: any = (window as any).__neural; a._optPick(a._optList[0]); });
  await j.advance(300);
  const next = await page.evaluate(() => {
    const n: any = (window as any).__neural;
    return { label: n.evKickerRef.current?.textContent, opacity: n.evRef.current?.style.opacity };
  });
  expect(next.opacity, `the next sentence ("${next.label}") is on screen`).toBe("1");
  expect(next.label, "and it is the roll's, not a leftover").not.toBe("Answer");
});

/**
 * THE CLOCK BELONGS TO THE QUESTION (v1.133.0, owner).
 *
 * v1.129.0's hesitation branch ("you freeze, they move first") is retired with the hand clock it
 * rode on. "Pressure should not be on the choices … the choices are fun to click. When the clock
 * runs out, the algorithm doesn't choose for you. You still choose." What expiry does now is
 * REVEAL the landing question's answer as a miss — and the cause is still read before any
 * effect: "too slow" is named the moment it happens — over your options since v1.218.0, the cards
 * taking the hit beneath it — with the hand untouched.
 */
test("the clock running out reveals the answer, says so, and steals nothing", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.advance(10200); // past the opening and the deal (3.7 s since OPEN1, was intro 3.2s + the staged arrival 6.2s)
  await j.engage(); // v1.137.0: the clock waits for the player — this journey plays one
  await j.openQuestion(); // U47 d: Answer for Points before testing expiry; asking time is free.

  const handBefore = await page.evaluate(() => ((window as any).__neural.optionIdxs || []).length);
  // walk the announcer at 100ms so the ORDER of the sentences is observed, not inferred
  const said: string[] = [];
  for (let i = 0; i < 240; i++) {
    await j.advance(100);
    const s = await page.evaluate(() => {
      const n: any = (window as any).__neural;
      const k = n.evKickerRef.current;
      return { label: k ? k.textContent : null, opacity: n.evRef.current?.style.opacity };
    });
    if (s.label && s.opacity === "1" && said[said.length - 1] !== s.label) said.push(s.label);
    // v1.218.0: the expiry SAYS SO over your options (the cause), not in the announcer
    if (await page.evaluate(() => Array.from(document.querySelectorAll(".ng-cause")).some((e: any) => e.textContent.trim() === "too slow"))) break;
  }
  expect(
    await page.evaluate(() => Array.from(document.querySelectorAll(".ng-cause")).map((e: any) => e.textContent.trim())),
    `the expiry named itself over your options (announcer saw ${JSON.stringify(said)})`,
  ).toContain("too slow");
  expect(said, "and the announcer does not carry it").not.toContain("Too slow");
  expect(
    await page.evaluate(() => document.querySelector("[data-outcome-live]")?.textContent),
    "one polite sentence says it in full",
  ).toBe("Too slow: the answer is revealed, and your chances on these moves drop 4 points.");

  const beats = (await j.beats()).map((b) => b.beat);
  expect(beats, "the reveal is a named beat").toContain("land_q_expired");
  expect(beats, "the hesitation branch is retired").not.toContain("hesitated");
  expect(beats, "the old auto-pick stays retired").not.toContain("auto_pick");
  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return { hand: (a.optionIdxs || []).length, revealed: !!document.querySelector("[data-land-q] [data-mc-result]") };
  });
  expect(after.hand, "the hand survives — nothing was played for the player").toBe(handBefore);
  expect(after.revealed, "and the answer is on the table").toBe(true);
});

/**
 * ...AND THE PENALTY IS THE QUESTION'S, NOT THE TURN'S. After an expiry the player still commits
 * whatever they like; the roll goes on exactly as if they had answered wrong.
 */
test("a timed-out question costs the answer, not the exchange", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.advance(6000);
  await j.engage(); // v1.137.0: the clock waits for the player — this journey plays one
  await j.openQuestion(); // U47 d: the question expires only after Answer for Points
  for (let i = 0; i < 240; i++) {
    await j.advance(100);
    const b = (await j.beats()).map((x) => x.beat);
    if (b.indexOf("land_q_expired") >= 0) break;
  }
  expect((await j.beats()).map((b) => b.beat), "the question really expired").toContain("land_q_expired");
  const penalty = await page.evaluate(() => ({ qMod: (window as any).__neural._qMod }));
  expect(penalty.qMod, "priced exactly like a wrong answer").toBeLessThan(0);
  // the player commits AFTER the expiry — their turn was never taken
  await page.evaluate(() => { const a: any = (window as any).__neural; a._optPick(a._optList[0]); });
  await j.advance(1500);
  expect((await j.beats()).map((b) => b.beat), "the commit is theirs").toContain("commit");
});

/**
 * THE ANNOUNCER NEVER OUTRANKS THE STATE IT DESCRIBES (v1.138.0).
 *
 * Owner: "the announcement ... is larger than the current label of the current node, and it
 * shouldn't be the case. The current node is the fucking URL of the page ... it should be
 * absolutely the biggest text that's shown on this page, not the announcement."
 *
 * It was: the toast shipped at 22px from the original design import and the focused pair label at
 * 18px. That label is the ONLY place the current node is named during a roll — `renderLandCard`
 * carries no header BECAUSE "the graph names the focused node beside it" (v1.101.1) — so a
 * transient status line outranked the page's own subject, at 1.22x, at every viewport.
 *
 * WHAT THIS READS, AND WHY IT IS NOT A SECOND IMPLEMENTATION (CLAUDE.md 6.3). The announcer is
 * real DOM, so `getComputedStyle` IS the render's output — and it is the only oracle that sees
 * `_applyTypeScale`'s runtime write beating the template's first-frame guess, which is exactly
 * where a cascade mistake would hide. The canvas half has no DOM and its font lives in a
 * draw-local, so the frame PUBLISHES what it drew (`_lastPairLabel.namePx`, the `this._LY = LY`
 * pattern); re-deriving it spec-side would agree with a broken build by construction.
 *
 * Both viewports, because the two sides step independently: the phone label is pinned by
 * `dual-pair.spec.ts`'s width bound and cannot grow, so there the rank is restored by the
 * announcer alone. A gate that only checked desktop would have proved nothing about the device
 * the complaint's own sentence looks worst on.
 *
 * Companion gate: tests/neural_type_scale.test.mjs pins the ORDERING in pure node on every PR,
 * plus the draw/`_labelWidthPx` agreement this spec cannot see. Mutants that must die here:
 * announcer back to 22px; `NG_NAME_PX` back to 18; `_applyTypeScale` never called from `resize()`.
 *
 * KNOWN BLIND SPOTS, recorded so nobody reads this as more than it is (CLAUDE.md 6.3). It asserts
 * the RANK, not the absolute sizes. It says nothing about the round-end centre announcer
 * (`evcTextRef`, up to 68px) — that surface is still ungated, and three of its four callers do not
 * clear this toast. And one mutant SURVIVES it by construction: making `_lastPairLabel.namePx`
 * lie UPWARD (99) still passes, because a bigger reported name cannot falsify a "the announcer is
 * smaller" claim. What kills that one is tests/neural_type_scale.test.mjs, which pins that the
 * published field is the variable the draw actually used.
 */
for (const vp of [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
]) {
  test(`on ${vp.name} the state's name reads larger than the announcer`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const j = journey(page);
    await j.boot("/Positions/Mount/Top");
    await j.advance(6000);
    // v1.280.0 (POSNAME): the position's own name is never written under a control. The reading arrival can mint White
    // Foundations, whose phone card covers the node band: the name used to be drawn under it, unreadable; dismissed here as
    // article-sections.spec.ts dismisses it, so the name this test measures is one a player reads
    await j.dismissReward();
    // the pair group only draws once the roll has settled at roll zoom — pump until it publishes
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => document.body.getBoundingClientRect().top);
      await j.advance(400);
      if (await page.evaluate(() => !!(window as any).__neural._lastPairLabel)) break;
    }

    const m = await page.evaluate(() => {
      const a: any = (window as any).__neural;
      // the owner's literal sentence, from the `Too slow` branch that prompted this
      a.setEvent("Too slow", "Answer revealed · −4% on this exchange", "bad");
      const t = a.evTextRef && a.evTextRef.current;
      const box = a.evRef && a.evRef.current;
      const L = a._lastPairLabel;
      return {
        namePx: L ? L.namePx : null,
        name: L ? L.main : null,
        focused: L ? L.focused : null,
        toastPx: t ? parseFloat(getComputedStyle(t).fontSize) : null,
        toastText: t ? t.textContent : null,
        // the INLINE opacity, which is what `setEvent` writes and what the tests above already
        // read: the box carries a .45s CSS transition and the frame clock here is PUMPED, so a
        // computed alpha is still mid-fade and would report a lit toast as hidden. The size is
        // read computed (below) because that is where the runtime write has to be proved; the
        // liveness is read inline because that is where the app states its intent.
        toastLit: box ? box.style.opacity === "1" : false,
      };
    });

    // SELF-CHECK FIRST (CLAUDE.md 6.6): "no label was drawn" and "the label is big enough" must
    // never produce the same pass, and neither must a toast that is not actually on screen.
    expect(m.focused, "the FOCUSED pair group drew its label this frame").toBe(true);
    expect(m.namePx, `the frame published the size it drew "${m.name}" at`).toBeGreaterThan(0);
    expect(m.toastPx, "the announcer resolved a real computed size").toBeGreaterThan(0);
    expect(m.toastLit, "…and the announcer is actually lit").toBe(true);
    expect(m.toastText?.length ?? 0, "…with the sentence in it").toBeGreaterThan(10);

    expect(
      m.toastPx,
      `${vp.name}: the announcer (${m.toastPx}px) must read clearly below "${m.name}" (${m.namePx}px)`,
    ).toBeLessThanOrEqual(m.namePx! / 1.15);
  });
}

/**
 * AN EXPIRY NEVER PINS (v1.218.0; it was v1.138.0's "the expiry sentence is a lease"). Owner then:
 * "the 'Answer revealed · −4% on this exchange' banner stays pinned while exploring other
 * cards/nodes". v1.138.0 answered with a lease on the announcer (`_evExpiry` + a drop seam + a ~5s
 * age-out). v1.218.0 takes the outcome OFF the announcer entirely — it rises over "Your options"
 * and lands on the cards — so there is nothing left to lease: the lease code is deleted, and the
 * claim it served becomes this: the announcer never carries the expiry, and the cause is gone
 * within ~1.6 s of WALL clock even while the roll is PAUSED (a game-clock removal would pin it).
 * Mutants that must die: the cause removed on the game clock; the announcer written again.
 */
test("an expiry never pins — off the announcer, and gone in ~1.6 s even when paused", async ({
  page,
}) => {
  const j = journey(page);
  // This is the game's expiry contract. OWNERQ1 content arrivals stay dormant.
  await j.boot("/");
  await j.advance(12000); // let the root intro relinquish its delayed start
  await j.landQuestion();
  await page.evaluate(() => { const a = (window as any).__neural; a.rollFromPosition(a.nodes.findIndex((n: any) => n.id === "Positions/Side-Control"), true, "bottom"); });
  await j.landQuestion();
  await j.advance(7000);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.body.getBoundingClientRect().top);
    await j.advance(400);
  }
  await page.mouse.move(4, 4);
  await page.mouse.move(6, 6);
  await j.advance(300);
  await j.openQuestion() // U47 d: expiry begins only after Answer for Points.
  const armed = await page.evaluate(() => {
    const a: any = (window as any).__neural;
    return !!(a._decision && a._decision.remaining != null);
  });
  expect(armed, "a landing question armed the clock").toBe(true);

  await page.evaluate(() => ((window as any).__neural._decision.remaining = 30));
  await j.advance(400);
  const at = await page.evaluate(() => ({
    kicker: (window as any).__neural.evKickerRef.current.textContent,
    cause: Array.from(document.querySelectorAll(".ng-cause")).map((e: any) => e.textContent.trim()),
  }));
  expect(at.cause, "the expiry named itself").toContain("too slow");
  expect(at.kicker, "the announcer does not carry it").not.toBe("Too slow");

  // the roll pauses (the pane opens) — the cause must still finish on its own
  await page.evaluate(() => (window as any).__neural.setDeckOpen(true));
  expect(await page.evaluate(() => !!(window as any).__neural.paused), "the roll is paused").toBe(true);
  await page.waitForTimeout(1700);
  expect(
    await page.evaluate(() => document.querySelectorAll(".ng-cause, .ng-hitpop").length),
    "gone within ~1.6 s of wall clock, paused or not",
  ).toBe(0);
});
