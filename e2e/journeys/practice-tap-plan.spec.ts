import { expect, test, type Page } from "@playwright/test";
import { journey } from "../dsl";

/** TAP1. A TAP on Practice gets the plan a CLICK gets: the same decks in the same order, and the
 * same count line ("N positions: M new, by how much they raise your win chance"; until v1.398.0, for a player with no answer,
 * "N new across M techniques, weakest first"), which is not empty.
 *
 * The defect (v1.248.0 to v1.256.5, production included): `_afterPress` held Practice's plan while
 * the drawer list matched `:hover`, waiting for a pointerleave. After a tap Chrome keeps `:hover` on
 * the list for about 0.1 s while the finger's pointerleave has already fired, so a tap got the cold
 * one-deck queue and an EMPTY count line for good. A click recovered: its browser fires pointerleave
 * when the list hides under the mouse. The fix asks which pointer last entered the drawer.
 *
 * Both presses are a player's: `j.clickByMouse`, and a touchscreen tap at the measured centre after
 * `elementFromPoint` names the target (no locator click, CLAUDE.md §6.3). The tap runs FIRST, on a
 * page the mouse has never touched, so no resting mouse can fire the leave that rescues it.
 * Each run boots afresh (`j.boot` clears storage): the two plans are a guest's, from the same state.
 * The harness serves the real gameplan.js and decks from this worktree's build, so the plan is the
 * real planner's; dossiers are its empty stub, and no claim here reads one.
 *
 * THE DEFECT'S CONDITION: a press with the planner NOT yet in, so the plan is adopted after the press (`_afterPress`), where the
 * hold was. Since DRAW2 (v1.300.1) a planner already in draws the plan inside the press and the deferred adoption does nothing,
 * so a press after the planner landed cannot meet the defect. The first test holds the planner's chunk until the tap or click
 * has landed (counted, §6.4), then lets it through; the plan is then priced after the frame and the untouched session takes the
 * priced plan (PLAN2 round 2, M1), so both runs are read once their plan is priced, from the same state. The second test (PLAN2,
 * v1.398.0) presses after the planner is in and the value priced: the same plan either way.
 *
 * Mutant (kills here): drop `!this._paneHoverTouch &&` from `_afterPress`, restoring the wait. Both viewports went red at the
 * tap's count line (receipt: docs/Changelog-Archive.md, v1.256.6). PLAN2 round 2 (PR #523's reader, M4) re-ran it: against round 1's
 * spec (the priced wait alone) it SURVIVED at both viewports (the planner already in); the held test is red at both, at "after a
 * tap, Practice's count line is written by the plan", and the priced test stays green. */
test.use({ hasTouch: true });

const PRACTICE = '[data-explore-stats] [data-b="due"]';
const COUNT = '[data-practice-details] [data-session-section="Practice"]';

async function tap(page: Page, selector: string, what: string) {
  const hit = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 };
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 1 || r.height < 1 || x < 0 || y < 0 || x > innerWidth || y > innerHeight)
      return { ok: false, why: "centre off screen " + JSON.stringify(r), x, y };
    const top = document.elementFromPoint(x, y);
    return { ok: !!top && (top === el || el.contains(top)), why: "elementFromPoint is " + (top ? "<" + top.tagName.toLowerCase() + " class=" + JSON.stringify(String(top.className)) + ">" : "nothing"), x, y };
  }, selector);
  expect(hit.ok, `${what} is reachable by a finger where it sits: ${hit.why}`).toBe(true);
  await page.touchscreen.tap(hit.x, hit.y);
}

async function openPractice(page: Page, how: "tap" | "click", held: boolean) {
  const j = journey(page);
  await j.boot("/");
  await page.waitForFunction(() => !!(window as any).__neural.curriculum);
  let release = () => {}, asked = 0;
  if (held) {
    const gate = new Promise<void>((r) => { release = r; });
    await page.route("**/app/gameplan.js*", async (route) => { asked++; await gate; await route.continue(); });   // after boot's routes: it wins
  }
  if (how === "tap") await tap(page, ".ng-logo", "the drawer icon");
  else await j.clickByMouse(".ng-logo", "the drawer icon");
  await expect(page.locator(PRACTICE)).toBeVisible();
  if (held) {
    await expect.poll(() => asked, { message: "premise: the drawer asked for the planner, and it is held" }).toBeGreaterThan(0);
    expect(await page.evaluate(() => !!(window as any).__neural._gameplanRuntime), "premise: the press lands with no planner").toBe(false);
  } else {
    // PLAN2 (v1.398.0): a guest's first plan is the value order from standing, priced after the frame once the drawer counts it
    // (lazy, v1.340.0). This run presses once it is priced
    await expect.poll(() => page.evaluate(() => { const rt = (window as any).__neural._gameplanRuntime; return !!(rt && rt.ngPracticeCounts().warmed > 0 && !rt.ngPracticeCounts().pending); }),
      { timeout: 90_000, message: "the value is priced" }).toBe(true);
  }
  if (how === "tap") await tap(page, PRACTICE, "Practice");
  else await j.clickByMouse(PRACTICE, "Practice");
  release();   // (held: the planner lands just after the press, as it did on a slow load)
  await expect(page.locator("[data-practice-page]")).toHaveCount(1);
  // Only the planner writes this line; the cold queue a held plan leaves behind writes nothing.
  await expect.poll(() => page.locator(COUNT).evaluate((e) => e.textContent || ""), {
    timeout: 20_000, message: `after a ${how}, Practice's count line is written by the plan`,
  }).not.toBe("");
  // both runs read once their plan is priced (a plan adopted after the press opens on the traffic order, and the untouched
  // session takes the priced plan when it lands: PLAN2 round 2, M1), so the two are compared from the same state
  await expect.poll(() => page.evaluate(() => { const p = (window as any).__neural._session?.plan; return p && p.value ? p.value.status : null; }),
    { timeout: 90_000, message: `after a ${how}, the session's plan is priced` }).toBe("ok");
  return page.evaluate((sel) => ({
    count: document.querySelector(sel)!.textContent || "",
    rows: [...document.querySelectorAll("[data-practice-page] [data-session-row]")].map((r) => r.getAttribute("data-session-row") || ""),
  }), COUNT);
}

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) for (const held of [true, false]) {
  test(`TAP1: ${viewport.width}×${viewport.height} a tap on Practice gets the plan a click gets${held ? ", the planner landing after the press" : ", the value already priced"}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const tapped = await openPractice(page, "tap", held);
    const clicked = await openPractice(page, "click", held);
    expect(clicked.count, "a click's count line names new work").toMatch(/\d+ new, by how much they raise your win chance/);
    expect(tapped.count, "the count line a tap gives is the count line a click gives").toBe(clicked.count);
    expect(clicked.rows.length, "deck rows compared (a positive count)").toBeGreaterThan(0);
    expect(tapped.rows, "a tap gives the same decks, in the same order").toEqual(clicked.rows);
  });
}
