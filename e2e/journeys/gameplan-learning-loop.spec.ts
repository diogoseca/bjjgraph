import { expect, test } from "@playwright/test";
import { barTakes, journey, masterListSeam } from "../dsl";
// v1.282.0 (rulings R2, SET1-GO): written when nothing stored meant Classic recall in the sidebar; since then nothing
// stored is Auto (a new card asks multiple choice), so every journey here states the mode it was written under,
// Recall, through the DSL (`journey(page, CLASSIC)`), and keeps every assertion.
const CLASSIC = { answerMode: "classic" } as const

// Real mounted pane and grading. Recommendation fixtures test the consumer only:
// they are NOT production MDP or corpus evidence. No gameplay random branch used.
async function setup(page: any, recommendations = true, runtime = true, beforeOpen?: () => Promise<void>) {
  const j = journey(page, CLASSIC);
  await j.boot("/");
  if (beforeOpen) await beforeOpen();
  const fixture = await page.evaluate(async ({ recommendations, runtime }: { recommendations: boolean, runtime: boolean }) => {
    const a = (window as any).__neural;
    if (runtime && !await a._ensureGameplanRuntime()) throw Error("Study runtime did not load");
    a.setPaused(true);
    const due = "Mount|Top", next = "Side Control|Top";
    await a.hydrateDecks([due, "Mount|Bottom", next]);
    a.srs = {}; a.prep = {}; a.stage = {}; a.rec = {}; a.cardDone = new Set(); a._miniGraded = new Set();
    const cards = a._cardsOf(a.flashcards.decks[due]);
    const day = a._epochDay();
    a.prep[due] = 5; // old lesson credit used to cause false completion
    a.srs[due] = Object.fromEntries(cards.slice(0, 2).map((c: any) => [a.cardKey(c), [day - 1, 3, day - 4]]));
    a.settings.dailyGoal = recommendations ? 7 : 2;
    a._gameplanProvider = recommendations ? { status: "ready", kind: "learning-opportunity", stamp: a._gameplanStamp(),
      assumptions: ["Fixture: one declared Top start; gi; reoptimized model study scenario."],
      rows: [{ key: next, role: "Top", status: "ready", headroom: .15, exposure: .5, score: .03,
        reason: "Top practice credit has headroom at a modeled opportunity." }] } : null;
    a.setViewMode("explore"); a.openExplorer(); a.renderExplorer();
    const plan = a.planSummary();
    return { due, next, day, dueCount: a.dueCount(), newCount: plan && plan.fresh.length, newCards: plan && plan.newCards, overrun: plan && plan.overrun };
  }, { recommendations, runtime });
  // L2 (v1.292.0): Master the game asks a place's moves before its cards, and takes them out of the day's goal. These
  // journeys are about the cards, so their player knows the moves today's plan would ask (`knowsPlanMoves`, e2e/dsl.ts),
  // and the fixture's counts are read off the plan as it then stands. Not when the journey fails the planner on purpose.
  if (runtime) {
    await j.knowsPlanMoves();
    Object.assign(fixture, await page.evaluate(() => {
      const a = (window as any).__neural, plan = a.planSummary();
      a.renderExplorer();
      return { newCount: plan && plan.fresh.length, newCards: plan && plan.newCards, overrun: plan && plan.overrun };
    }));
  }
  return { j, fixture };
}

// PRACTICE MIXES NEW CARDS INTO A REVIEW DAY (owner U56 e, v1.242.0): two owed reviews now buy one
// new card, so with no comparison the weak-spots ranking adds a new deck and the session is not done
// until it is learned too (practice-mix.spec.ts pins that). The tests that use this are about the
// REVIEW half, so they take a comparison that offers nothing new: a real state ("partial", no rows),
// not a stub of the planner.
async function noNewMaterial(page: any) {
  await page.evaluate(() => {
    const a = (window as any).__neural;
    a._gameplanProvider = { status: "ready", kind: "learning-opportunity", stamp: a._gameplanStamp(),
      assumptions: ["Fixture: a comparison with nothing new to add."], rows: [] };
    a.renderExplorer();
  });
}

// L1-R2 (the second reader of PR #434, its point 9; the same kind as the first read's finding 3): the count line sits inside
// the folded "Session details & queue", and a text read of it while the fold is closed reads what no player sees. So it
// is read with the fold OPEN, opened by its own summary, and the fold is put back as it was (later steps open it themselves).
async function inDetails(page: any, read: () => Promise<void>) {
  // PUX1: with a card open the fold is on the list, behind ≡: there and back, the list's button bringing the card again
  const listed = (await page.locator("[data-master-dock]").isVisible()) && !(await page.locator("[data-practice-details]").isVisible());
  if (listed) await journey(page).masterList();
  const d = page.locator("[data-practice-details]");
  const was = await d.evaluate((el: HTMLDetailsElement) => el.open);
  if (!was) { await d.locator("> summary").scrollIntoViewIfNeeded(); await d.locator("> summary").click(); }
  await expect(d, "the fold is open, so the count line is on screen").toHaveAttribute("open", "");
  await expect(page.locator('[data-session-section="Practice"]'), "the count line is visible").toBeVisible();
  await read();
  if (!was) { await d.locator("> summary").click(); await expect(d).not.toHaveAttribute("open", ""); }
  // (back to a card only when there is one to open: a finished session's list says "Today's N are done", its button disabled,
  // and the list is where the player is then, with "More new cards" on it)
  if (listed && await page.locator("[data-master-start]").isEnabled()) await journey(page).startMaster();
}
// P1 moves the live review count to the queue details; the title stays compact.
async function dueHeader(page: any, text: string) {
  const count = text.match(/(\d+) reviews?/)![1];
  await inDetails(page, () => expect(page.locator('[data-session-section="Practice"]'), "P1-F: live page debt matches the drawer")
    .toContainText(count + (count === "1" ? " card to review" : " cards to review")));
}
async function noDueHeader(page: any) {
  await inDetails(page, () => expect(page.locator('[data-session-section="Practice"]')).not.toContainText("to review"));
}

// WHAT IS WORTH MOST (v1.278.0, owner U171 a). The session a player with owed cards now opens is the worth plan: positions by
// how often they come up and how close each card is to forgotten, at most 6 a position, at least a fifth new. Until then the
// tests below read it as "the owed reviews, then new decks", with a count line "N cards to review across T techniques · M new
// across K techniques, <ranking>". They now read the plan the session HOLDS (the order's arithmetic is
// tests/practice_queue.test.mjs's) and walk it the way a player does.
async function worthPlan(page: any) {
  await expect.poll(() => page.evaluate(() => (window as any).__neural._session?.plan?.order || null), { message: "the worth plan lands" }).toBe("worth");
  return page.evaluate(() => { const p = (window as any).__neural._session.plan;
    return { queue: p.queue.slice(), dueCards: p.dueCards, newCards: p.newCards, byValue: !!(p.value && p.value.status === "ok"), total: p.total, overrun: p.overrun, positions: p.visits.length,
      due: p.due.map((r: any) => r.key), fresh: p.fresh.length, first: p.visits[0].seat } });
}
async function worthLine(page: any, plan: any) {
  const cards = (n: number) => n + (n === 1 ? " card" : " cards");
  await inDetails(page, () => expect(page.locator('[data-session-section="Practice"]'), "the count line prints the plan's own figures").toHaveText(
    plan.positions + (plan.positions === 1 ? " position: " : " positions: ") + (plan.dueCards ? cards(plan.dueCards) + " to review \u00b7 " : "") +
    // ANKI1: new cards only when nothing is due, and a day of reviews says so; until then "N new, by how often they come up in
    // your rolls and how close you are to forgetting them"
    // BLEND1 (v1.313.0): new cards that came by value say so; a plan priced without FLOW (cold) keeps the traffic words
    (plan.newCards ? plan.newCards + (plan.byValue ? " new, by how much and how often " + (plan.newCards === 1 ? "it helps" : "they help") : " new, by how often they come up in your rolls") : "new cards come when nothing is due")));
}
// answer every card the session holds, through its own controls: Reveal, then Got it (or Review again for the first, when
// `again`), the deck's next card, and the queue's own walk to the next unfinished row (`_sessionGraded`, 520 ms). ONE action
// per look at the card: a press that met a card mid-transition is simply pressed again on the next look, never awaited.
async function answerAll(page: any, touch: boolean, again = false) {
  // every lookup and press is scoped to what is VISIBLE: a deck a row closed stays in the DOM, hidden, with its own buttons
  const open = (x: string) => '[data-session-row][aria-expanded="true"] + div ' + x + ':visible';
  const shown = async (x: string) => (await page.locator(open(x)).count()) > 0;
  // L1-R0 (v1.290.0): the open card's buttons are moved into the drawer's foot, one bar (`_masterDock`); its words stay on the card
  const bar = (x: string) => "[data-master-bar] " + x + ":visible", inBar = async (x: string) => (await page.locator(bar(x)).count()) > 0;
  for (let i = 0; i < 120; i++) {
    if (await page.locator("[data-session-complete]").count()) return;
    // the card's own state: graded (a miss stays put for a re-read) → its next card; revealed → grade it; face down →
    // reveal it (`[data-mini-reveal]` is the Reveal / Hide answer toggle, present in every state)
    const grade = again ? "[data-mini-again]" : "[data-mini-got]";
    // a row whose every card is answered is left to the queue's own walk (520 ms): a press aimed at it in that window meets
    // a deck that is closing (measured: the walk hid the Reveal between the measure and the press, 2 of 3 runs)
    // (since v1.416.2 a MISS that answers the row's last card waits to be read, and the player's › goes on from it: F1, card-faults.spec.ts)
    const [done, held] = await page.evaluate(() => { const a = (window as any).__neural, s = a._session; return [a._sessionRowDone(s, s.keys[s.idx]), !!(s.missed && s.missed[s.keys[s.idx]])]; });
    if (done) { if (held) await hit(page, bar(".mn"), touch); await page.waitForTimeout(400); continue; }
    await journey(page, CLASSIC).scrollSettled('[data-session-row][aria-expanded="true"] + div');
    if (await shown("[data-mini-graded]")) await hit(page, bar(".mn"), touch);
    else if (await inBar(grade)) { await hit(page, bar(grade), touch); again = false; }
    else if (!(await shown("[data-mini-a]")) && await inBar("[data-mini-reveal]")) await hit(page, bar("[data-mini-reveal]"), touch);
    await page.waitForTimeout(400);
  }
  throw new Error("the session never completed");
}

async function hit(page: any, selector: string, touch: boolean) {
  await barTakes(page);
  // PUX1: while an ask is open the list (the session's details with it) waits behind ≡ in the navigation; a target of the
  // list not on screen then is reached the way a player reaches it, ≡ first (a target inside the closed details is opened below)
  if (selector !== "[data-master-list]" && await page.locator("[data-master-dock]").isVisible() && !(await page.locator(selector).first().isVisible()) && !(await page.locator("[data-practice-details]").first().isVisible())) await masterListSeam(page);   // (no ≡ since v1.400.0, the owner's lab #43: the list through the doors' seam)
  // Scroll is deliberate here because the reader chose a section. The actual
  // hit still checks the measured centre, opacity and intercepting ancestors.
  const target = page.locator(selector).first();
  const hiddenByDetails = await target.evaluate((el: Element) => {
    const d = el.closest("[data-practice-details]") as HTMLDetailsElement | null;
    return d && !d.open && d.firstElementChild !== el;
  });
  if (hiddenByDetails) await hit(page, "[data-practice-details] > summary", touch);
  await expect(target).toBeVisible({ timeout: 10_000 });
  await target.scrollIntoViewIfNeeded();
  const point = await target.evaluate((el: HTMLElement) => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    let visible = true;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const s = getComputedStyle(node); if (s.visibility === "hidden" || Number(s.opacity) === 0) visible = false;
    }
    return { x, y, visible, reachable: top === el || !!(top && el.contains(top)), height: r.height };
  });
  expect(point.visible).toBe(true); expect(point.reachable).toBe(true);
  if (touch) await page.touchscreen.tap(point.x, point.y); else await page.mouse.click(point.x, point.y);
}

// PUX1: Master the game opens on its first card again, by itself once the plan is in (between L1, v1.290.0, and PUX1 it opened
// as a list whose button opened it): the row, then the card, open by itself or by the button (`startMaster`).
async function openPractice(page: any, touch: boolean) {
  await hit(page, '[data-explore-stats] [data-b="due"]', touch);
  await journey(page).startMaster(touch);
}

test("dashboard and opened plan share counts, target overrun and keyboard-accessible reasons", async ({ page, isMobile }) => {
  const { fixture } = await setup(page);
  await expect(page.locator('[data-explore-stats] [data-b="due"]')).toHaveAttribute("data-new", String(fixture.newCount));
  await openPractice(page, isMobile);
  // the Practice head repeats the cell's count and says what orders it (v1.242.0: one head, not two). Until v1.278.0 it
  // read "M new across K techniques, ranked by your study comparison" and a whole new deck overran the 7-card goal; the
  // worth plan (U171 a) deals cards, not whole decks, and orders them by how often they come up and how close to forgotten
  const plan = await worthPlan(page);
  expect(plan.fresh, "the drawer's new count is the opened plan's").toBe(fixture.newCount);
  expect(plan.newCards).toBe(fixture.newCards);
  await hit(page, "[data-practice-details] > summary", isMobile);
  await worthLine(page, plan);
  if (plan.overrun) await expect(page.locator('[data-gameplan-summary]')).toContainText(plan.overrun + (plan.overrun === 1 ? " card" : " cards") + " over the goal");
  else await expect(page.locator('[data-gameplan-summary]'), "no overrun, none claimed").not.toContainText("over the goal");
  // The summary box holds TWO folds: "Why these decks?" (this test's keyboard-accessible
  // reasons) and the study panel's "Study comparison coverage" (_gameStudyPanel). A bare
  // `summary` / `details` selector matches both, so scope to the reasons fold by its own text
  // and assert it is there exactly once (CLAUDE.md §6.7).
  const reasons = page.locator('[data-gameplan-summary] details', { has: page.locator("summary", { hasText: /^Why these decks\?$/ }) });
  await expect(reasons, "exactly one reasons fold").toHaveCount(1);
  await expect(reasons).not.toHaveAttribute("open", "");
  const summary = reasons.locator("summary");
  await summary.focus(); await page.keyboard.press("Enter");
  await expect(reasons).toHaveAttribute("open", "");
  // until v1.278.0: "Reviews come back on your memory schedule", the oldest-first order's reason; until ANKI1 (the owner's
  // Anki rule): "Practice goes position by position, starting where it is worth most"
  // ANKI1-R1 and the merge with v1.276.0: the view is named "Master the game" (owner U169 c) and new cards come only when
  // nothing due in this ruleset's game is left (until then "Practice asks …" and "… only when nothing is due.")
  await expect(reasons, "opening it shows the reasons").toContainText("Master the game asks the cards that are due first, position by position, starting where it is worth most");
  await expect(reasons, "and the owner's rule for new cards").toContainText("New cards come only when nothing due in this game is left");
  // v1.382.0 (U267 a, win chance only): the new cards' reason ends at "the way you play" and names no loss weight (until then
  // ", a loss counting as 3 wins" followed, U229 c). v1.402.0 (LOSS4: a win +1, a loss -1, no setting) changes no word: the
  // weight is still not named. POSITIVE on purpose: a "not.toContainText" alone would also pass on a plan that never reached its
  // value order. Mutant W2 (the words back): red here and in tests/plan_blend.test.mjs
  // v1.402.0 (the reader's M1): the clause says the rule, "first what most improves a roll from standing, the way you play: more
  // wins, fewer losses"; until then "the ones that most raise your chance of winning a roll from standing first", false at a win +1
  // and a loss -1. v1.423.0 (the deeper plan): how often it comes up counts too, and what the player has met goes first
  await expect(reasons, "no loss weight named; the rule said as it is").toContainText("first what helps you win and comes up most, and of two close ones the one you have met; a card due");
  // v1.248.0: the owner's plain copy (item 9) ends on what the ranking is NOT. A compaction once cut it
  // while the sentence above was the only pin, so the caveat carries its own. Mutant: drop that sentence.
  await expect(reasons, "the ranking's own caveat stays").toContainText("that is not a measure of real grappling");
  const geometry = await page.locator('[data-gameplan-summary]').evaluate((el) => {
    const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, width: innerWidth };
  });
  expect(geometry.left).toBeGreaterThanOrEqual(0); expect(geometry.right).toBeLessThanOrEqual(geometry.width);
  expect(await page.evaluate(() => (window as any).__neural.paused)).toBe(true);
});

test("capped due deck requires real reviews, one failure clears today's debt and completion emits once", async ({ page, isMobile }) => {
  const { fixture } = await setup(page, false);
  await noNewMaterial(page);
  await page.evaluate(() => {
    const a = (window as any).__neural, original = a.track.bind(a);
    (window as any).__gameplanCompleted = 0;
    a.track = (name: string, props: any) => { if (name === "neural_session_completed") (window as any).__gameplanCompleted++; original(name, props); };
  });
  await openPractice(page, isMobile);
  await expect(page.locator('[data-session-complete]')).toHaveCount(0);
  // until v1.278.0: "2 cards to review", then "1" after a failure, then complete once the owed pile was clear; a worth
  // session (U171 a) is complete when what IT holds is answered, a failure counting as answered for today
  const plan = await worthPlan(page);
  expect(plan.total, "the session holds cards").toBeGreaterThan(1);
  // a revealed answer is not an answer
  await hit(page, '[data-master-bar] [data-mini-reveal]', isMobile);
  expect(await page.evaluate(() => (window as any).__neural.practiceToday().done), "revealing answers nothing").toBe(0);
  await hit(page, '[data-master-bar] [data-mini-again]', isMobile);
  await expect(page.locator('[data-session-complete]'), "one failure is not the whole session").toHaveCount(0);
  await answerAll(page, isMobile);
  await expect(page.locator('[data-session-complete]')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__neural.practiceToday().done), "every card it held, the failure included, answered once").toBe(plan.total);
  await page.evaluate(() => { const a = (window as any).__neural; a.renderSession(); a.renderSession(); });
  expect(await page.evaluate(() => (window as any).__gameplanCompleted)).toBe(1);
  // A long-lived completed pane must stop claiming completion when tomorrow arrives.
  await page.evaluate((day: number) => {
    (window as any).__NG_EPOCH_DAY__ = day + 1;
    (window as any).__neural._refreshGameplanUI();
  }, fixture.day);
  await expect(page.locator('[data-session-complete]')).toHaveCount(0);
  await expect(page.locator('[data-gameplan-current]')).toContainText("A new day");
});

// A SESSION NOT DRAWN YET IS DRAWN WHOLE (PR #532, 16 Dec 2026; app.src.jsx `_practiceAppend`). study-story.spec.ts:26 went red on
// CI twice in 50 runs, "the corridor is drawn in Master the game" (0 of 1): a press on Master the game made a session that was
// `engaged` as it opened, the plan's append painted that session before it was drawn, and `_paintPractice` threw (`s.goal`
// undefined), leaving Master the game open with nothing drawn. A session is engaged as it opens when its first owed deck was
// already shown in this page (`_deckState`, kept across sessions), or when today's count moves under the plan's build (a press
// at the stroke of midnight: CI's second red); reproduced locally only with the page's midnight struck inside the story (3 of
// 36, and 1 of 12 on dev's own gameplan.js). Here the first way is made with no clock: a card of the open deck shown and left
// unanswered, the session ended (the drawer shut and opened on its list, `_exitStudyTo`, the way study-story left its study),
// that deck made the day's oldest debt (a fixture write, as this file's other tests seed `srs`), and Master the game pressed
// again. MUTANT practice-append-undrawn (tests/artifacts/neural_app_mutants.mjs: the guard taken out, the paint into a page not
// there) -> red at "Master the game draws its page".
test("a deck shown and left, then owed: Master the game opened again draws its page", async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const { fixture } = await setup(page, false);
  await noNewMaterial(page);
  await openPractice(page, isMobile);
  await hit(page, '[data-master-bar] [data-mini-reveal]', isMobile);
  const shown = await page.evaluate(() => { const a = (window as any).__neural, s = a._session, k = s.keys[s.idx]; return a._deckState?.[k]?.revealed ? k : null; });
  expect(shown, "a card of the open deck is shown, not answered").toBeTruthy();
  await page.evaluate(() => { const a = (window as any).__neural; a.toggleExplorer(); a.toggleExplorer(); });
  expect(await page.evaluate(() => (window as any).__neural._session), "the session is over").toBeNull();
  await page.evaluate(({ k, day }: { k: string, day: number }) => {
    const a = (window as any).__neural, c = a._cardsOf(a.flashcards.decks[k])[0];
    a.srs[k] = { ...(a.srs[k] || {}), [a.cardKey(c)]: [day - 10, 3, day - 14] };
  }, { k: shown as string, day: fixture.day });
  const owed = await page.evaluate(() => (window as any).__neural.bucketTechniques("due"));   // the day's owed decks, the order Master the game opens on
  expect(owed[0], "the shown deck is the first owed").toBe(shown);
  await hit(page, '[data-explore-stats] [data-b="due"]', isMobile);
  await expect(page.locator(".ng-drill[data-practice-page]"), "Master the game draws its page").toHaveCount(1);
  await expect(page.locator(".ng-drill[data-practice-page] .ng-corridor"), "with its corridor").toHaveCount(1);
  // ...and it is the PLAN's page, not a bare queue drawn whole (L3 of PR #532's re-check, 16 Dec): the plan on the session and
  // its rows laid. MUTANT practice-append-undrawn-bare (neural_app_mutants.mjs: a session engaged and not drawn yet returns
  // before the append, the wrong fix that still draws a page and its corridor) -> red at "the session holds the plan".
  await expect.poll(() => page.evaluate(() => !!(window as any).__neural._session?.plan), { message: "the session holds the plan" }).toBe(true);
  await expect(page.locator(".ng-drill[data-practice-page] [data-master-rows] [data-master-row]"), "and the plan's rows").not.toHaveCount(0);
  expect(errors, "and no page error").toEqual([]);
});

test("live debt changes without reranking; missing provider remains visible through refresh", async ({ page, isMobile }) => {
  await setup(page, false);
  await openPractice(page, isMobile);
  // D1 (owner, 2026-09-30): the plan says what orders it. Until v1.278.0, with no comparison, "weakest spots first"; the
  // worth plan (U171 a) names its own order
  await worthPlan(page);
  await expect(page.locator('[data-gameplan-summary]')).toContainText("Positions come in order of what is worth most");
  const order = await page.locator('[data-session-row]').evaluateAll((els) => els.map((el) => el.getAttribute("data-session-row")));
  await page.evaluate(() => {
    const a = (window as any).__neural, d = a._epochDay();
    a.srs["missing content|Defender"] = { ghost: [d - 1, 3, d - 4] };
    a._onGameplanKnowledgeChanged({ reason: "merge", revision: 5 });
  });
  // until v1.278.0 the live line counted the whole owed pile ("3 cards to review") and a refresh merged the new card in; a
  // worth plan counts what it holds, a session in progress is never re-planned under the player (STAGE3-R1, the reader's
  // finding 4), and a card that comes due mid-session waits for the next round by worth or "Everything owed": the rows do
  // not move, and no line promises that a refresh would bring it in
  await page.waitForTimeout(400);
  await expect(page.locator('[data-gameplan-current]')).not.toContainText("New reviews came due");
  expect(await page.locator('[data-session-row]').evaluateAll((els) => els.map((el) => el.getAttribute("data-session-row")))).toEqual(order);
  await hit(page, '[data-gameplan-refresh]', isMobile);
  await expect(page.locator('[data-gameplan-current]')).toContainText("isn't available");
  await expect(page.locator('[data-session-complete]')).toHaveCount(0);
});

test("keyboard-only review advances real cards and earns completion through the shared grade path", async ({ page, isMobile }) => {
  await setup(page, false);
  await noNewMaterial(page);
  await openPractice(page, isMobile);
  // until v1.278.0: two owed cards, Space/Enter twice, then no card owed at all; a worth session (U171 a) holds what is worth
  // most, so the keys walk all of it, and completion means every card it held is answered
  const plan = await worthPlan(page);
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await barTakes(page); await page.keyboard.press("Space");
  await expect(page.locator('[data-mini-a]')).toBeVisible();
  await barTakes(page); await page.keyboard.press("Enter");
  for (let i = 0; i < 40 && !(await page.locator('[data-session-complete]').count()); i++) {
    await page.waitForTimeout(650);
    if (await page.locator('[data-master-bar] [data-mini-reveal]').count()) { await barTakes(page); await page.keyboard.press("Space"); await barTakes(page); await page.keyboard.press("Enter"); }
    else { await barTakes(page); await page.keyboard.press("ArrowRight"); }
  }
  await expect(page.locator('[data-session-complete]')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__neural.practiceToday().done), "every card it held, by keys alone").toBe(plan.total);
});

test("post-grade callback can complete a mounted plan through shared-question credit", async ({ page, isMobile }) => {
  await setup(page, false);
  await noNewMaterial(page);
  await openPractice(page, isMobile);
  // until v1.278.0 the plan was the two owed Mount|Top cards, credited through Mount|Bottom, which shares them; a worth plan
  // (U171 a) holds what is worth most, so EVERY card it holds is credited, each through ANOTHER deck that shares it where
  // one does, and at least one is
  await worthPlan(page);
  const viaOther = await page.evaluate(async () => {
    const a = (window as any).__neural, p = a._session.plan, rows = p.due.concat(p.fresh);
    await a.hydrateDecks(rows.map((r: any) => r.key));
    let other = 0;
    for (const r of rows) for (const qh of r.questions) {
      const list: string[] = (a._sharedQ && a._sharedQ.get(qh)) || [r.key];
      const via = list.find((k) => k !== r.key && (a._cardsOf(a.flashcards.decks[k]) || []).some((c: any) => a.cardKey(c) === qh)) || r.key;
      if (via !== r.key) { await a.hydrateDecks([via]); other++; }
      const card = (a._cardsOf(a.flashcards.decks[via]) || []).find((c: any) => a.cardKey(c) === qh);
      if (!card) throw Error("no card for " + qh + " in " + via);
      a.gradeRecall(via, card, true);
    }
    // the placeholders a row still holds bind to the deck's first unanswered cards once it is loaded: answer those too
    a._paintGameplanProgress(a._session);
    for (const r of a._session.plan.due.concat(a._session.plan.fresh)) for (const qh of r.questions) {
      if (a.srs[r.key] && a.srs[r.key][qh] && a.srs[r.key][qh][2] === a._epochDay()) continue;
      const card = (a._cardsOf(a.flashcards.decks[r.key]) || []).find((c: any) => a.cardKey(c) === qh);
      if (card) a.gradeRecall(r.key, card, true);
    }
    // The learning owner's post-transaction seam; no inline onGrade is called.
    a._onGameplanKnowledgeChanged({ reason: "grade", revision: a._knowledgeRevision });
    return other;
  });
  expect(viaOther, "at least one card is credited through another deck that shares it").toBeGreaterThan(0);
  await expect(page.locator('[data-session-complete]')).toBeVisible();
  await noDueHeader(page);
});

test("no-gi defender recommendations retain their actual role and reason", async ({ page, isMobile }) => {
  await setup(page, false);
  const key = await page.evaluate(async () => {
    const a = (window as any).__neural;
    a._giMode = "nogi"; a.srs = {}; a.prep = {};
    a.moves = {}; a._movesRev = (a._movesRev || 0) + 1;   // this journey's own record: the moves setup marked were the gi plan's
    const key = Object.keys(a.flashcards.decks).find((k) => k.endsWith("|Defender") &&
      a._deckCardCount(a.flashcards.decks[k]) > 0 && a.rsAllowsIdx(a.nodeForKey(k)) && a.curriculum.belts.find((b: any) => b.id === a.wornBelt().id).units.some((u: any) => u.lessons.some((l: any) => l.deckKey.split("|")[0] === k.split("|")[0])));
    if (!key) throw new Error("No legal defender fixture");
    await a.hydrateDeck(key);
    a._gameplanProvider = { status: "ready", kind: "learning-opportunity", stamp: a._gameplanStamp(),
      assumptions: ["Fixture: no-gi; explicit defender exposure."], rows: [{ key, role: "Defender", status: "ready",
        headroom: .15, exposure: .2, score: .01, reason: "Remaining defense practice credit applies at the declared opportunity." }] };
    a.renderExplorer(); return key;
  });
  await journey(page).knowsPlanMoves();   // L2: the cards are the subject; the moves of THIS record's plan (no-gi) are known
  await openPractice(page, isMobile);
  // PLAN2 (v1.398.0, U270 a): this record has no answer, so until v1.398.0 its plan fell back to the ranking and the comparison's
  // defender row led today's cards. Today's new cards now come by value from standing, as they did for every player with an
  // answer (a defending half is priced at nothing); the comparison's rows come with "More new cards", which keeps its
  // ranking and opens the first deck it adds. The claim is unchanged: that row keeps its role and the comparison's reason
  await expect(page.locator("[data-plan-more]"), "More new cards keeps the comparison's ranking").toHaveText(/ranked by your study comparison/);
  await hit(page, "[data-plan-more]", isMobile);
  // the row it opens is a CARD since v1.400.0 (Master the game is a card over the sidebar), and the card draws its one ask, no
  // reason line under it (`ngMasterLookCSS`). Restated on the practice branch's merge of PLAN2: the old claim (the reason
  // paragraph visible), run first on the merged build, was red with that deck's card open and its reason in the DOM, hidden.
  // Now: that row, opened (its card shown); its role and the comparison's reason, as before, the next two claims
  await expect(page.locator(`[data-session-row="${key}"][aria-expanded="true"]`), "the defender row, opened (its card)").toBeVisible();
  // one plain sentence per card (item 9): the role is the row's own subtitle, the reason the provider's
  await expect(page.locator(`[data-session-row="${key}"]`)).toContainText("Defender");
  await expect(page.locator(`[data-gameplan-reason="${key}"]`)).toContainText("defense practice credit");
  await expect(page.locator('[data-session-complete]')).toHaveCount(0);
});

// SIDE-R2 B1 (v1.242.0): the intent is now the drawer's OPENING — its Practice row is the one door — so
// the planner is asked for there, never at boot; a queue graded before it lands is still never replaced.
test("planner loads only on intent while eager reviews finish without queue replacement", async ({ page, isMobile }) => {
  let requests = 0, release!: () => void;
  page.on("request", (request) => { if (request.url().includes("/app/gameplan.js")) requests++; });
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await setup(page, false, false, async () => {
    expect(requests, "boot never asks for the planner").toBe(0);
    // Install after boot's generic routing, so that it cannot shadow this delay.
    await page.route("**/app/gameplan.js*", async (route) => { await gate; await route.continue(); });
  });
  await expect.poll(() => requests, { message: "the drawer's opening asked for it, once" }).toBe(1);
  expect(await page.locator('[data-explore-stats] [data-b="due"]').getAttribute("data-new")).toBeNull();
  try {
  await openPractice(page, isMobile);
  await expect(page.locator('[data-gameplan-loading]')).toContainText("Loading study suggestions");
  await page.evaluate(() => { (window as any).__dueQueue = (window as any).__neural._session; });
  await hit(page, '[data-master-bar] [data-mini-reveal]', isMobile); await hit(page, '[data-master-bar] [data-mini-again]', isMobile);
  await hit(page, '[data-master-bar] .mn', isMobile);
  await hit(page, '[data-master-bar] [data-mini-reveal]', isMobile); await hit(page, '[data-master-bar] [data-mini-got]', isMobile);
  await expect(page.locator('[data-session-complete]')).toBeVisible();
  expect(requests).toBe(1); release();
  await expect.poll(() => page.locator('[data-session-row][data-practice-kind="new"]').count(), { message: "P1-D: graded cold queue receives new work" }).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__dueQueue === (window as any).__neural._session)).toBe(true);
  // until v1.278.0: "weakest spots first", the ranking that dealt new decks; the worth plan names its own order (U171 a)
  await expect(page.locator('[data-gameplan-summary]')).toContainText("Positions come in order of what is worth most");
  } finally { release(); }
});

// SIDE-R2 B1: the drawer's opening asks first, and the Practice press asks again when that failed, so
// both are aborted here; the retry under test is still the deliberate one, the button.
test("failed planner load keeps due cards actionable and retries on deliberate intent", async ({ page, isMobile }) => {
  let requests = 0;
  await setup(page, false, false, async () => {
    await page.route("**/app/gameplan.js*", async (route) => { if (++requests <= 2) await route.abort(); else await route.continue(); });
  });
  await expect.poll(() => requests, { message: "the drawer's opening asked, and failed" }).toBe(1);
  await openPractice(page, isMobile);
  await expect(page.locator('[data-gameplan-loading]')).toContainText("could not load");
  // A plain read is sound HERE: the line above shows the press's own failure only after the route has
  // counted and aborted it. (The press first renders the drawer's older failure, but a 0 ms timer it
  // queues repaints that "Loading" before the press returns; with request 2 counted 300 ms late this
  // never lost, 40 of 40.)
  expect(requests, "the press asked again, and failed").toBe(2);
  await dueHeader(page, "Practice \u00b7 2 reviews");
  await expect(page.locator('[data-master-bar] [data-mini-reveal]')).toBeVisible();
  expect(await page.locator('[data-explore-stats] [data-b="due"]').getAttribute("data-new")).toBeNull();
  await page.evaluate(() => { (window as any).__retryQueue = (window as any).__neural._session; });
  expect(requests, "nothing retried on its own before the button").toBe(2);
  await hit(page, '[data-gameplan-load]', isMobile);
  // EACH LINE BELOW WAITS ON ITS OWN CLAIM (v1.262.2). They used to read `requests` straight after a
  // toBeVisible() on the Practice line, which hit() had just shown by opening its fold, so the wait
  // waited for nothing and the deploy of v1.261.1 read 2: the press's import had not reached the route
  // yet. That wait was also true only BEFORE the plan lands (until v1.278.0 landing re-rendered the fold closed; since FOLD1
  // it keeps the fold the player opened, asserted below), and
  // nothing proved the retry landed at all: with the third request aborted too, the old lines passed.
  // Control arms and mutants: docs/Changelog-Archive.md, v1.262.2.
  await expect.poll(() => requests, { message: "the retry is the deliberate one: the button asked a third time" }).toBe(3);
  // the retry lands: "Open study plan" becomes "Refresh plan", which _gameplanIntro builds only for a plan
  await expect(page.locator("[data-gameplan-refresh]"), "the retry lands: the plan is built").toHaveCount(1);
  await expect(page.locator("[data-gameplan-load], [data-gameplan-loading]"), "and the failure line is gone").toHaveCount(0);
  // and the queue it reopened, untouched, becomes the plan (SIDE-R2 B1): the same session, now planned
  expect(await page.evaluate(() => {
    const s = (window as any).__neural._session; return { same: s === (window as any).__retryQueue, plan: !!s.plan, review: !!s.review };
  }), "the reopened queue itself becomes the plan").toEqual({ same: true, plan: true, review: false });
  // until v1.278.0 the reviews led it ("Due reviews · 2 cards", the review the first row, "2 cards to review across 1
  // technique" first on the count line); the untouched queue now becomes the worth plan WHOLE (U171 a): its first row is the
  // plan's first, the open card is titled by its position, still answerable, and the count line is the plan's own.
  // PLAN2 round 2 (M1): its value is priced after the frame, and a session nobody touched takes the priced plan when it lands,
  // so the plan is read once it has settled (the line moved from "by how often…" to "by how much…" under a read made before)
  await journey(page).planSettled();
  const plan = await worthPlan(page);
  await expect(page.locator('[data-session-row][data-session-idx="0"]'), "the first row is the plan's first").toHaveAttribute("data-session-row", plan.queue[0]);
  // RESTATED (v1.400.0, after G8's late landing, 51a4f3686): the value lands after the retry's plan, so the untouched queue
  // reopens on the priced plan's first place AS THE BUTTON OPENS IT (`_masterStart`: the list's first row, `s.first`, its moves
  // first as a cloze). Here that row is Standing Position, bottom (dev's L2 list puts a place asked for its moves first), so the
  // open thing is its cloze, not the review at `s.idx`. The old read named the card at `s.idx` and ignored an open cloze: run
  // first on 5430fbc89's build it was red 4 of 4 (CI run 49286238908, shard 2: "3-4 Mount \u00b7 Bottom \u00b7 position 1 of 3" read,
  // "Standing Position \u00b7 Bottom \u00b7 position 3 of 3" shown). The claim is kept (the title names what is open) and one is added
  // (what is open is the button's place). Mutant: the late landing without its `_masterStart` (the pre-G8 redraw) is red at it
  const open = await page.evaluate(() => { const s = (window as any).__neural._session;
    const r = s.czOpen == null ? s.plan.due.concat(s.plan.fresh).find((x: any) => x.key === s.keys[s.idx]) : null;
    const seat = r ? r.seat : s.czOpen, at = r ? r.visit : s.plan.visits.findIndex((v: any) => v.seat === seat);
    return { seat: seat || "", first: s.first ? s.first.seat || "" : null, cz: !r,
      title: (seat ? seat.replace("|", " \u00b7 ") : "Other cards") + " \u00b7 position " + (at + 1) + " of " + s.plan.visits.length }; });
  expect(open.seat, "the untouched queue opens on the plan's first place, as the button does").toBe(open.first);
  await expect(page.locator("[data-practice-section]"), "the open card is titled by its position").toHaveText(open.title);
  // still answerable: a card's reveal, or the cloze's Show when the place asks its moves (the old line read the card's alone)
  await expect(page.locator(open.cz ? "[data-master-bar] [data-cz-show]" : "[data-master-bar] [data-mini-reveal]"), "still answerable").toBeVisible();
  // FOLD1 (v1.278.0): the player opened "Practice details & session queue" to press "Open study plan"; the plan's arrival
  // re-rendered the queue, and the fold is still open (until then it snapped shut, and this step had to open it again)
  await expect(page.locator("[data-practice-details]"), "FOLD1: the fold the player opened is still open").toHaveAttribute("open", "");
  await worthLine(page, plan);
});

// D1 (owner, 2026-09-30): "when no study comparison exists, fall back to the weak-spots ranking so
// every player, a new one included, always has a plan". The first half stands: a player with nothing due and no comparison
// opens a plan with new rows. The second, the weak spots dealing them, gave way to PLAN2 (v1.398.0; the owner's U270 a, 9 Dec
// 2026: every pick of the next new technique prepares for a roll that starts standing): they come by value from standing, as
// every other player's new things do, and the plan's words say so. Mutants, recorded 2026-09-30: dropping the fallback in
// ngGameplanBuild leaves the new rows absent and turns this red at its first assertion; PLAN2's P1 (the "empty" gate back in
// practice-queue.src.js) turns it red at "by value" (e2e/journeys/plan-start-standing.spec.ts carries P1's own record).
test("D1, PLAN2: a new player with no comparison still gets a plan, its new rows by value from standing", async ({ page, isMobile }) => {
  await setup(page, false);
  await page.evaluate(() => {
    const a = (window as any).__neural; a.srs = {}; a.prep = {}; a.settings.dailyGoal = 30;
    a.moves = {}; a._movesRev = (a._movesRev || 0) + 1;   // a NEW player: no answer of any kind
    a.renderExplorer();
  });
  // the value is priced after the frame (lazy, v1.340.0); asked here as the drawer's count asks, and waited for
  await expect.poll(() => page.evaluate(() => { const p = (window as any).__neural.planSummary(); return p && p.value ? p.value.status : null; }),
    { timeout: 90_000, message: "the value is priced for a player with no answer" }).toBe("ok");
  await openPractice(page, isMobile);
  await inDetails(page, async () => {
    await expect(page.locator('[data-session-section="Practice"]'), "the count line of a plan by value").toContainText("new, by how much and how often they help");
    await expect(page.locator('[data-gameplan-summary]')).toContainText("new ones by how much they help you win and how often they come up");
    // item 9's caveat on the path every first session takes, in the plan's own words: the game is not the mat
    await expect(page.locator('[data-gameplan-summary]'), "the game caveat stays").toContainText("that is not a measure of real grappling");
  });
  const got = await page.evaluate(() => {
    const a = (window as any).__neural, s = a._session;
    return { status: s.plan.status, order: s.plan.order, value: s.plan.value && [s.plan.value.status, s.plan.value.start], comparison: s.plan.comparison,
      fresh: s.plan.fresh.map((r: any) => r.key), first: s.plan.visits.slice(0, 2).map((v: any) => v.seat) };
  });
  expect(got.status, "no comparison: the ranking the plan holds is the weak spots").toBe("weak-spots");
  expect([got.order, got.value], "its new things by value, from standing").toEqual(["worth", ["ok", "standing-position"]]);
  expect(got.fresh.length, "a new player is dealt new techniques").toBeGreaterThan(0);
  // first of all until v1.423.0; now a place as good to win from, and more often met, can come just before it (plan-start-standing.spec.ts
  // pins the whole order)
  expect(got.first, "standing among the first two places").toContainEqual(expect.stringMatching(/^Standing Position\|/));
  await expect(page.locator("[data-plan-more]"), "More new cards, by the same rule").toHaveText("More new cards \u00b7 for rolls that start standing");
  // the cell is painted by `_refreshGameplanUI`'s zero-delay timer (`_paintTrain`), so it is waited on, not read once
  // (FLAKE1: green as a one-shot read even under a 60 ms repaint delay, the plan landing before the press; nothing promises it)
  await expect(page.locator('[data-explore-stats] [data-b="due"]'), "the Explore cell counts the same plan").toHaveAttribute("data-new", String(got.fresh.length));
  // one plain sentence: why it is here. Read off the plan's row: the first new deck of a plan by value is a PLACE's own deck
  // (Standing Position), and Master the game draws no row for a place's own deck (L1-R0), so no line of its own is on the page;
  // dev's D1 read it from the page because the weak spots' first deck had a row. A returning player's plan is the same since
  // v1.340.0
  expect(await page.evaluate(() => (window as any).__neural._session.plan.fresh[0].reason), "one plain sentence: why it is here")
    .toBe("New cards, picked for how much they help you win and how often they come up in rolls.");
});

// P1 deliberately replaces the old completion gate: more work belongs to the same visit.
test("P1-C: completion celebrates the real ledger and continuation appends to the same session", async ({ page, isMobile }) => {
  await setup(page, false);
  await page.evaluate(() => { const a = (window as any).__neural; a.settings.dailyGoal = 5; a.renderExplorer(); });
  await openPractice(page, isMobile);
  const before = await page.evaluate(() => {
    const a = (window as any).__neural, s = a._session;
    (window as any).__originalSession = s;
    return { keys: s.keys.length, total: s.plan.total, more: s.plan.more.length };
  });
  expect(before.more, "P1-C: continuation fixture has eligible work").toBeGreaterThan(0);
  await expect(page.locator('[data-plan-more]'), "P1-C: no completion gate").toBeEnabled();
  await expect(page.locator('[data-plan-goal-progress]')).toHaveText("Reviewed 0/" + before.total);
  await page.evaluate(async () => {
    const a = (window as any).__neural, s = a._session;
    await a.hydrateDecks(s.keys); a._gameplanProgress(s);
    for (const row of s.plan.due.concat(s.plan.fresh)) {
      const want = new Set(row.questions);
      for (const c of a._cardsOf(a.flashcards.decks[row.key]).filter((c: any) => want.has(a.cardKey(c)))) a.gradeRecall(row.key, c, true);
    }
    a._onGameplanKnowledgeChanged({ reason: "grade", revision: a._knowledgeRevision });
  });
  await expect(page.locator('[data-session-done-title]')).toHaveText("Session complete");
  await expect(page.locator('[data-session-complete]'), "P1-C: the end card states the real ledger").toContainText("You reviewed " + before.total + " of " + before.total + " cards today.");
  await expect(page.locator('[data-plan-goal-progress]')).toHaveText("Reviewed " + before.total + "/" + before.total);
  await noDueHeader(page);
  await hit(page, '[data-plan-more]', isMobile);   // (PUX1: the session done, "More new cards" stands under the end card)
  expect(await page.evaluate(() => (window as any).__originalSession === (window as any).__neural._session), "P1-C: same session after continuation").toBe(true);
  await expect.poll(() => page.locator('[data-session-row]').count()).toBeGreaterThan(before.keys);
  await expect(page.locator('[data-mini-q]:visible')).toHaveCount(1);
  await expect(page.locator('[data-session-complete]')).toHaveCount(0);
});

test("P1-B: White can study an advanced deck (its section was locked until U163 c, v1.270.0; the study never was)", async ({ page }) => {
  const { j } = await setup(page, false);
  const key = await page.evaluate(() => {
    const a = (window as any).__neural;
    a.belts = { held: { id: "white", t: 1 }, gf: 1, won: {} };
    const lesson = a.curriculum.belts.find((b: any) => b.id === "black").units.flatMap((u: any) => u.lessons).find((l: any) => a._lessonLive(l));
    a.setDeckOpen(false); return lesson.deckKey;
  });
  await j.land(key.replace("|", " "));
  await page.evaluate((k: string) => (window as any).__neural.openStudy(k), key);
  await expect.poll(() => page.evaluate((k: string) => {
    const a = (window as any).__neural, e = a.drillEntries && a.drillEntries[0];
    return !!(a.isDrillOpen() && e && e.info.key === k && e.cards && e.cards.length);
  }, key), { message: "P1-B: advanced gameplay study is open", timeout: 15_000 }).toBe(true);
});
