import { expect, test, type Page } from "@playwright/test";
import { journey } from "../dsl";

// ══════════════════════════════════════════════════════════════════════════════════════
// THE SCORE BELT IS RETIRED AS A VISUAL (v1.98.1) — this file pins its absence.
//
// History: the Game Knowledge meter was a woven belt in the pane header (v1.90.0), gained
// the band road (v1.93.0), learned the white-floor rule — "everybody starts as white,
// there is never 0% to white, always 0% to blue" (v1.95.0) — moved to the top of Explore
// when the header died (v1.96.0), and was removed from Explore by the owner in v1.98.1
// ("we should no longer see this"). The renderer lives in git history (v1.96.0's
// _knowledgeBlock) if a home is ever wanted again (Settings' Account? victory screen?).
//
// What remains, and is pinned here:
//   · NO score-belt visual anywhere — no .ng-knowledge-header, no [data-knowledge], no
//     .ng-knowledge-meter, no .ng-belt-road, on any tab;
//   · the score stays exposed in ONE place: the Explore tab subtitle, "Mastered N%"
//     (word first, integer percent — gameScore() itself is untouched);
//   · the ONLY belt visuals left are the belt WORN, drawn round your avatar (v1.401.0, the owner's
//     lab "medal" #89: the badge's at the drawer's foot and the map player's, one drawing,
//     .ng-you-av .ng-belt-art; e2e/journeys/belt-avatar.spec.ts owns it), Master the game's own
//     belt row (.ng-belt; tests/belt_row.test.mjs), and the corridor's section rails
//     (challenges-ui.spec.ts owns those). The drawer list's belt row (v1.276.0, the Challenges tab's
//     mini ladder belt before it) left with the list's Master the game row in v1.401.0.
// ══════════════════════════════════════════════════════════════════════════════════════

const openTab = async (page: Page, view: string) => {
  await page.evaluate((v) => {
    const app = (window as any).__neural;
    app.setViewMode(v);
    app.openExplorer();
  }, view);
  await expect(page.locator(".ng-drawer-head")).toBeVisible();
};

test.describe("Score belt retired", () => {
  test("no score-belt visual on any tab; the score lives in the Explore subtitle alone", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");

    for (const view of ["explore", "challenges", "history"]) {
      await openTab(page, view);
      await expect(page.locator(".ng-knowledge-header"), view).toHaveCount(0);
      await expect(page.locator("[data-knowledge]"), view).toHaveCount(0);
      await expect(page.locator(".ng-knowledge-meter"), view).toHaveCount(0);
      await expect(page.locator(".ng-belt-road"), view).toHaveCount(0);
    }

    // the one remaining exposure of the score, and it is live
    // v1.242.0: the Explore tab's "Mastered N%" moved to the badge's menu, its one exposure; v1.409.0 (SIDE2): to Settings'
    // Account, which the badge opens
    await openTab(page, "explore");
    await j.openAccount();
    const sub = await page.locator('[data-settings-group="account"] [data-account-mastered] .ng-set-t').innerText();
    const score = await page.evaluate(
      () => (window as any).__neural.gameScore().score,
    );
    expect(sub).toMatch(new RegExp("^Mastered \\d+ · " + Math.round(score * 100) + "%$"));
    await page.keyboard.press("Escape");

    // the belt worn, round your avatar, the badge's and the map player's (v1.401.0, one drawing; before: the drawer list's
    // one belt on its "Master the game" row, "[data-belt-row] .ng-belt", v1.276.0, and the Challenges tab's ladder belt under
    // the Path row before that, "[data-path-belt] .ng-tab-belt")
    await expect(page.locator(".ng-you-av .ng-belt-art")).toHaveCount(2);
    await expect(page.locator(".ng-drill .ng-learning-list [data-belt-row]"), "no belt row in the drawer's list").toHaveCount(0);
  });

  test("a seeded score moves the subtitle — and conjures no meter back", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await openTab(page, "explore");

    await page.evaluate(() => {
      const a = (window as any).__neural;
      // `f` is REQUIRED since v1.146.0: the weights table is per ruleset, so `gameScore`
      // memoises on (_stageVer, frame). A seed without it misses and the real score is
      // recomputed, which reads as "the subtitle ignored my seed". Derived, never hard-coded,
      // so it cannot drift from the app's own default.
      a._scoreCache = {
        v: a._stageVer || 0,
        f: a._giMode === "nogi" ? "nogi" : "gi",
        out: { score: 0.5, belt: "blue", next: "purple", stripes: 2 },
      };
    });
    await j.openAccount();
    await expect(page.locator('[data-settings-group="account"] [data-account-mastered] .ng-set-t')).toHaveText(/ · 50%$/);
    await expect(page.locator(".ng-knowledge-meter")).toHaveCount(0);
  });
});
