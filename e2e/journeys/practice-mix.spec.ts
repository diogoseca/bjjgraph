import { expect, test } from "@playwright/test";
import { barTakes, journey } from "../dsl";
// v1.282.0 (rulings R2, SET1-GO): written when nothing stored meant Classic recall in the sidebar; since then nothing
// stored is Auto (a new card asks multiple choice), so every journey here states the mode it was written under,
// Recall, through the DSL (`journey(page, CLASSIC)`), and keeps every assertion.
const CLASSIC = { answerMode: "classic" } as const

/**
 * PRACTICE IS ONE MIXED SESSION (owner U56 e, 2026-10-28, v1.242.0): "Practice is flashcards reviewing
 * which included past + new (new = gaps) okay? Similar to how Anki mixes known + new cards", and "The
 * goal today is to do 20 flashcards". Three claims, each read off the mounted session the player opens,
 * never recomputed here:
 *   1. a fresh player's Practice holds new cards, by value from standing (PLAN2, v1.398.0, the owner's U270 a; until then the
 *      weak-spots ranking, D1), and its words say which rolls they prepare for;
 *   2. a player with due cards gets the planner's queue — with the planner already loaded (2a), and pressed COLD
 *      (2b, SIDE-R2 B1): the drawer's opening asks for the planner, and a queue pressed before it lands is upgraded
 *      to the plan once it does; a revealed, ungraded card stays put (2c, SIDE-R3 N4), even when the planner lands
 *      late. Until v1.278.0 that queue was "reviews first, every owed deck, a new deck after four reviews"; since the
 *      owner's U171 a ("what is worth most … position by position", and since ANKI1 his Anki rule: due cards first, a new
 *      card only when nothing is due) it is the worth
 *      plan, position by position, the arithmetic pinned by tests/practice_queue.test.mjs;
 *   3. the 20-card goal shows progress and never blocks: past the goal, Practice still deals and grades. Until
 *      v1.278.0 the same session dealt the next owed review; since U171 a the day's session is what is worth most up
 *      to the goal, and its completion card's "Keep practising" deals the next round by worth in the same session; every
 *      owed card stays on offer through "Everything owed, oldest first" (STAGE3-R1).
 * The ratio and the quota are pinned at the planner by tests/gameplan.test.mjs; this file pins that the
 * session the player sees is the planner's queue, and that the goal line moves with real grades.
 *
 * Harness: the DSL serves `{}` for dossier chunks, which no claim here reads; deck chunks are real.
 * No gameplay rng branch is used: the roll is paused before any fixture is seeded.
 *
 * Mutants (tests/artifacts/sidebar_mutants.md has the table): the session dealt as reviews-then-new
 * (`plan.due` + `plan.fresh` in place of `plan.queue`) is red at claim 2; a planner that only fills
 * the goal from reviews' share is red at claim 1; a goal line that does not count today's answers is red
 * at claim 3's first read; a session that deals nothing once the goal is met is red at claim 3's rows;
 * the cold queue left as reviews alone when the planner lands (B1's upgrade reverted) is red at 2b, and
 * the drawer no longer asking for the planner as it opens is red at 2b's request count.
 * SIDE-R3: removing the revealed-card guard is red at 2c's queue identity assertion.
 */
// L1-R2 (the second reader of PR #434, its point 9): the count line sits inside the folded "Session details & queue"; it is
// read with the fold open (opened by its own summary), and the fold is put back as it was
async function inDetails(page: any, read: () => Promise<void>) {
  // PUX1: with a card open the fold is on the list, behind ≡: there and back, the list's button bringing the card again
  // (only when there is one to open: a finished session's list is where the player is then)
  const listed = (await page.locator("[data-master-dock]").isVisible()) && !(await page.locator("[data-practice-details]").isVisible());
  if (listed) await journey(page).masterList();
  const d = page.locator("[data-practice-details]");
  const was = await d.evaluate((el: HTMLDetailsElement) => el.open);
  if (!was) { await d.locator("> summary").scrollIntoViewIfNeeded(); await d.locator("> summary").click(); }
  await expect(d, "the fold is open, so the count line is on screen").toHaveAttribute("open", "");
  await expect(page.locator('[data-session-section="Practice"]'), "the count line is visible").toBeVisible();
  await read();
  if (!was) { await d.locator("> summary").click(); await expect(d).not.toHaveAttribute("open", ""); }
  // v1.401.0: the drawer's foot stays in practice (the owner's lab "medal" #44 / #46), so at 1440x900 the list scrolls and the
  // fold's summary, scrolled to above, leaves the list's button above the fold: scrolled back to, as a player does, then pressed
  if (listed && await page.locator("[data-master-start]").isEnabled()) { await page.locator("[data-master-start]").scrollIntoViewIfNeeded(); await journey(page).startMaster(); }
}
async function setup(page: any, seed: { due: number, answered: number }, beforeOpen?: () => Promise<void>) {
  const j = journey(page, CLASSIC);
  await j.boot("/");
  if (beforeOpen) await beforeOpen();
  const fx = await page.evaluate(async ({ due, answered, warm }: { due: number, answered: number, warm: boolean }) => {
    const a = (window as any).__neural;
    if (warm && !await a._ensureGameplanRuntime()) throw Error("Study runtime did not load");
    a.setPaused(true);
    a.srs = {}; a.prep = {}; a.stage = {}; a.rec = {}; a.cardDone = new Set(); a._miniGraded = new Set();
    a._gameplanProvider = null;   // no study comparison: new cards by value from standing (PLAN2; the weak spots until v1.398.0, D1)
    const day = a._epochDay();
    // reviews: ONE owed card in each of `due` real decks, so the planner's card ratio has rows to space
    const keys = Object.keys(a.flashcards.decks).filter((k) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 3).slice(0, due + 2);
    await a.hydrateDecks(keys);
    const dueKeys = [] as string[];
    for (const k of keys) {
      if (dueKeys.length >= due) break;
      const c = (a._cardsOf(a.flashcards.decks[k]) || [])[0];
      if (!c) continue;
      a.srs[k] = { [a.cardKey(c)]: [day - 1 - dueKeys.length, 3, day - 4 - dueKeys.length] };
      dueKeys.push(k);
    }
    // answered today: distinct questions graded today count toward the goal whatever deck they sit in
    if (answered) a.srs["Seed|Top"] = Object.fromEntries(Array.from({ length: answered }, (_, i) => ["s" + i, [day + 1, 1, day]]));
    a.setViewMode("explore"); a.openExplorer(); a.renderExplorer();
    return { dueKeys, day, goal: a.practiceToday().goal };
  }, { ...seed, warm: !beforeOpen });
  return { j, fx };
}

// L1-R0 (v1.290.0): the open card's buttons (Reveal, Review again, Got it, ‹ ›) are moved into the drawer's foot, one bar
// for the open ask (`_masterDock`): pressed there, `[data-master-bar]`, the same buttons with the same handlers
/** The Practice door the player has today: the stat row's due cell (the sidebar's Practice row later). */
async function openPractice(j: any, cold = false) {
  // L2 (v1.292.0): Master the game asks a place's moves before its cards; these journeys are about the cards, so their
  // player knows the moves today's plan would ask. `cold`: nothing is marked (a journey holding the planner's chunk, or claim
  // 1's fresh player), and its plan asks moves (the count below takes them out of the day's goal, as the plan does)
  if (!cold) await j.knowsPlanMoves();
  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Practice");
  // L1 (v1.290.0): Master the game opens as a list with one button; its press opens the day's first card, as the row did by itself before
  await j.startMaster();
}

/** A measured mouse press on a deck control, scrolled into the pane first: the pane chose the row. */
async function press(page: any, j: any, sel: string, what: string) {
  await barTakes(page);
  await expect(page.locator(sel)).toHaveCount(1, { timeout: 5_000 });
  // PUX1: while a card is open the list (the session's details with it) waits behind ≡; a list target not on screen then
  // is reached the way a player reaches it, ≡ first
  if (sel !== "[data-master-list]" && await page.locator("[data-master-dock]").isVisible() && !(await page.locator(sel).first().isVisible())) await j.masterList();
  await page.locator(sel).scrollIntoViewIfNeeded();
  await j.clickByMouse(sel, what);
}

/** What the session dealt: one entry per row, in screen order, by the row's own markers. */
async function readQueue(page: any) {
  let rows: { key: string, kind: string }[] = [];
  await expect.poll(async () => {
    rows = await page.evaluate(() => [...document.querySelectorAll("[data-session] [data-session-row]")]
      .map((r) => ({ key: r.getAttribute("data-session-row") as string, kind: r.getAttribute("data-practice-kind") || "" })));
    return rows.length;
  }, { message: "the Practice session mounts its rows" }).toBeGreaterThan(0);
  return rows;
}

test("Practice: a fresh player's session is new cards, by value from standing", async ({ page }) => {
  const { j, fx } = await setup(page, { due: 0, answered: 0 });
  expect(fx.goal, "the default daily goal is 20 cards").toBe(20);
  // A FRESH PLAYER AS THEY COME (PLAN2 round 2, PR #523's reader, L5: round 1 marked every move the plan asks known first, which
  // made this a player who knows every move): no answer, no known move, Practice pressed at once. The value is priced after the
  // frame (lazy, v1.340.0); a press before it opens on the traffic order, and the untouched session takes the priced plan when
  // it lands (round 2, M1). So the claim is read once the session's plan is priced. Its places ask their moves too (L2): the rows
  // read below are the deck rows
  expect(await page.evaluate(() => { const a = (window as any).__neural; return [Object.keys(a.srs || {}).length, Object.keys(a.moves || {}).length]; }),
    "premise: a fresh player, no answer and no known move").toEqual([0, 0]);
  await openPractice(j, true);   // (nothing marked)
  await expect.poll(() => page.evaluate(() => { const p = (window as any).__neural._session?.plan; return p && p.value ? p.value.status : null; }),
    { timeout: 90_000, message: "the session's plan is priced for a fresh player" }).toBe("ok");
  const rows = await readQueue(page);
  console.log(`[practice] fresh: ${rows.length} rows, kinds ${rows.map((r) => r.kind).join(",")}`);
  expect(rows.every((r) => r.kind === "new"), "every row is a new deck").toBe(true);
  // PLAN2: the worth plan, priced from standing, the same rule as every player's (which things, and in what order:
  // plan-start-standing.spec.ts and tests/plan_blend.test.mjs)
  expect(await page.evaluate(() => { const p = (window as any).__neural._session.plan; return [p.order, p.value && p.value.status, p.value && p.value.start]; }),
    "the worth plan, from standing").toEqual(["worth", "ok", "standing-position"]);
  await inDetails(page, () => expect(page.locator('[data-session-section="Practice"]')).toContainText("new, by how much they raise your win chance"));
  await expect(page.locator("[data-plan-more]"), "More new cards, by the same rule").toHaveText("More new cards \u00b7 for rolls that start standing");
  await expect(page.locator("[data-practice-goal]")).toHaveText("Daily goal: 0 of 20 today");
});

/** Claim 2's shape, read off the mounted rows against the plan the session holds: the rows ARE its queue, in its order,
 *  each marked review or new as the plan files it, and a new card only when nothing is due (the owner's Anki rule, ANKI1:
 *  until then "at least 4 new cards", U171 a). Until v1.278.0 this read "every owed deck, the most overdue first, the
 *  first new deck after four one-card reviews and before the last one". */
async function expectPlanned(page: any, rows: { key: string, kind: string }[]) {
  const plan = await page.evaluate(() => { const p = (window as any).__neural._session.plan;
    return { order: p.order, queue: p.queue.slice(), due: p.due.map((r: any) => r.key), newCards: p.newCards, dueCards: p.dueCards, target: p.target, reviewed: p.reviewed.length, moves: (p.moves || []).length } });
  expect(plan.order, "the worth plan").toBe("worth");
  expect(rows.map((r) => r.key), "the rows are the plan's queue, in its order").toEqual(plan.queue);
  expect(rows.map((r) => r.kind), "each marked as the plan files it").toEqual(plan.queue.map((k: string) => plan.due.includes(k) ? "due" : "new"));
  // new cards fill only what the due cards leave of the day's goal (a full round once it is met); while the due fill it, none.
  // L2 (v1.292.0): the moves the plan asks are answers of the day too, so they come out of the goal before the new cards
  const goal = plan.target - plan.reviewed > 0 ? plan.target - plan.reviewed : plan.target;
  expect(plan.newCards, "a new card only when nothing is due").toBe(Math.max(0, goal - plan.dueCards - plan.moves));
  return plan;
}

test("Practice (2b): pressed cold, before the planner has landed, the session becomes the mix once it does", async ({ page }) => {
  // THE PLAYER'S DEFAULT PATH (SIDE-R2 B1): nothing preloads the planner. Its chunk is held, so the press
  // provably lands first and deals the owed reviews alone; releasing it must upgrade that untouched queue.
  let requests = 0, release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const { j, fx } = await setup(page, { due: 8, answered: 0 }, async () => {
    page.on("request", (r: any) => { if (r.url().includes("/app/gameplan.js")) requests++; });
    await page.route("**/app/gameplan.js*", async (route: any) => { await gate; await route.continue(); });
  });
  try {
    expect(await page.evaluate(() => !!(window as any).__neural._gameplanRuntime), "premise: the planner has not landed").toBe(false);
    await expect.poll(() => requests, { message: "the drawer's opening asked for the planner, once" }).toBe(1);
    await openPractice(j, true);
    const waiting = await readQueue(page);
    expect(waiting.every((r) => r.kind !== "new"), "premise: pressed before the planner, the queue is the owed reviews").toBe(true);
    release();
    let rows: { key: string, kind: string }[] = [];
    await expect.poll(async () => { rows = await readQueue(page); return rows.some((r) => r.kind === "new"); },
      { message: "the planner's arrival turns the untouched queue into Practice's plan" }).toBe(true);
    console.log(`[practice] cold: ${rows.map((r) => r.kind).join(",")}`);
    await expectPlanned(page, rows);
    expect(fx.dueKeys.length, "premise: eight owed decks were waiting").toBe(8);
    expect(requests, "and no second request").toBe(1);
  } finally { release(); }
});

test("Practice (2a): a player with due cards gets reviews and new decks, interleaved", async ({ page }) => {
  const { j, fx } = await setup(page, { due: 8, answered: 0 });
  await openPractice(j);
  const rows = await readQueue(page);
  const kinds = rows.map((r) => r.kind);
  console.log(`[practice] mixed: ${kinds.join(",")}`);
  expect(fx.dueKeys.length, "premise: eight owed decks").toBe(8);
  const plan = await expectPlanned(page, rows);
  // until v1.278.0: "8 cards to review", every owed card; the count line now says what the day asks of them (U171 a)
  await inDetails(page, () => expect(page.locator('[data-session-section="Practice"]')).toContainText(plan.dueCards ? `${plan.dueCards} card${plan.dueCards === 1 ? "" : "s"} to review` : `${plan.newCards} new`));
});

// SIDE-R3 N4: a reveal is engagement even before a grade. The real held planner lands while the
// answer is visible; its session, question and answer must survive. Mutant: remove the reveal guard.
test("Practice (2c): a revealed ungraded answer survives the cold planner landing", async ({ page }) => {
  let release!: () => void, held = 0;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const { j } = await setup(page, { due: 2, answered: 0 }, async () => {
    await page.route("**/app/gameplan.js*", async route => { held++; await gate; await route.continue(); });
  });
  try {
    await expect.poll(() => held).toBe(1);
    await openPractice(j);
    await press(page, j, "[data-master-bar] [data-mini-reveal]", "Reveal before the planner lands");
    const answer = page.locator("[data-mini-a]");
    await expect(answer).toBeVisible();
    const text = await answer.innerText();
    await page.evaluate(() => { (window as any).__waitingPractice = (window as any).__neural._session; });
    expect(await page.evaluate(() => (window as any).__neural.practiceToday().done)).toBe(0);
    release();
    await page.waitForFunction(() => !!(window as any).__neural._gameplanRuntime);
    expect(await page.evaluate(() => (window as any).__waitingPractice === (window as any).__neural._session), "the revealed queue is not replaced").toBe(true);
    await expect(answer, "the same ungraded answer stays visible").toBeVisible();
    await expect(answer).toHaveText(text);
  } finally { release(); }
});

test("Practice: the daily goal shows progress and never blocks a review", async ({ page }) => {
  const { j } = await setup(page, { due: 3, answered: 19 });
  await openPractice(j);
  await readQueue(page);
  await expect(page.locator("[data-practice-goal]")).toHaveText("Daily goal: 19 of 20 today");
  // grade the open review: the goal line counts it, and reaches the goal
  await press(page, j, "[data-master-bar] [data-mini-reveal]", "Reveal");
  await press(page, j, "[data-master-bar] [data-mini-got]", "Got it");
  await expect(page.locator("[data-practice-goal]")).toHaveText("Daily goal: 20 of 20 today ✓");
  // past the goal, Practice still deals and still grades: a goal, never a cap. Until v1.278.0 the same session walked on to
  // the next owed review; since U171 a the session is what is worth most up to the goal, and when it is done its completion
  // card's "Keep practising" deals the next round by worth in the SAME session (STAGE3-R1, the reader's finding 5)
  const open = '[data-session-row][aria-expanded="true"] + div';
  for (let i = 0; i < 4 && !(await page.locator("[data-session-complete]").count()); i++) {
    await page.waitForTimeout(700);
    if (await page.locator(open + " [data-mini-graded]:visible").count()) { await press(page, j, "[data-master-bar] .mn", "the next card"); continue; }
    if (!(await page.locator(open + " [data-mini-a]:visible").count())) await press(page, j, "[data-master-bar] [data-mini-reveal]", "Reveal");
    await press(page, j, "[data-master-bar] [data-mini-got]", "Got it");
  }
  await expect(page.locator("[data-session-complete]"), "the day's session is done").toHaveCount(1);
  const done = await page.evaluate(() => (window as any).__neural.practiceToday().done);
  await press(page, j, "[data-session-complete] [data-plan-next]", "Keep practising, in place");
  await expect(page.locator("[data-session-complete]"), "it goes on").toHaveCount(0);
  await expect(page.locator("[data-master-bar] [data-mini-reveal]:visible"), "a card is open").toHaveCount(1, { timeout: 5_000 });
  await press(page, j, "[data-master-bar] [data-mini-reveal]", "Reveal past the goal");
  await press(page, j, "[data-master-bar] [data-mini-got]", "Got it past the goal");
  await expect(page.locator("[data-practice-goal]")).toHaveText(`Daily goal: ${done + 1} of 20 today ✓`);
  // and every owed card is still on offer. Until v1.278.0 this read "two of the three reviews were graded; one still owed,
  // still on offer" off `dueCount()`, the reviews being the session's own; the owed pile is now offered whole one level down,
  // in "Practice details & session queue": "Everything owed, oldest first" (STAGE3-R1), with how many are owed there
  const left = await page.evaluate(() => (window as any).__neural.dueCount());
  expect(left, "cards are still owed").toBeGreaterThan(0);
  await press(page, j, "[data-practice-details] > summary", "Practice details & session queue");
  await expect(page.locator("[data-practice-owed]"), "still on offer, every one of them").toHaveText(`Everything owed, oldest first · ${left} ${left === 1 ? "card" : "cards"}`);
});
