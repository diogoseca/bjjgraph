import { expect, test } from "@playwright/test";
import { expectPlaced } from "../place-framing";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { journey } from "../dsl";

const CURRICULUM = JSON.parse(
  readFileSync(
    resolve(__dirname, "../../source/public/static/neural/curriculum.json"),
    "utf8",
  ),
);
const WHITE = CURRICULUM.belts[0];
const UNIT1 = WHITE.units[0];

function unit1DoneBlob() {
  const prep: Record<string, number> = {};
  for (const lesson of UNIT1.lessons) prep[lesson.deckKey] = 3;
  return { v: 1, prep, days: {}, settings: {} };
}

async function openChallenges(page: any, opts: { curriculum?: boolean } = {}) {
  await journey(page).openCorridor(opts); // v1.287.0: the Path row left the drawer; its corridor is Master the game's, opened by its row (the DSL's one door)
  await expect(page.locator(".ng-track-card").first()).toBeVisible();
}

test.describe("Challenge curriculum", () => {
  // v1.242.0 (owner A5 / E1 / T-b): the tabs became one drawer list, so there is no "default tab" any
  // more. The drawer always opens on its list; Path (the old Challenges tab) was one row away, and the
  // stat band's cells moved to the Practice row and the badge's menu (Settings' Account since v1.409.0; sidebar.spec.ts and sidebar-foot.spec.ts pin those). v1.287.0 (SET1 slice B):
  // the Path row left the drawer; its corridor is Master the game's, the row that is now one press away.
  test("the drawer opens on its list, and the corridor is one row away from it, in Master the game", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await page.evaluate(() => (window as any).__neural.toggleExplorer());
    await expect(page.locator("[data-drawer-explore]")).toBeVisible();
    await expect(page.locator(".ng-drawer-brand")).toHaveText("BJJGraph");
    await j.openCorridor({ allBelts: false });
    await expect(page.locator(".ng-track-card").first()).toBeVisible();
    await expect(page.locator(".ng-drill[data-practice-page]"), "Master the game is open (before: the brand read ‹ Master the game; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card)").toHaveCount(1);

    await j.boot("/", { preserveStorage: true });
    await page.evaluate(() => (window as any).__neural.toggleExplorer());
    await expect(page.locator("[data-drawer-explore]"), "reopened on the list").toBeVisible();
    await expect(page.locator(".ngStat[data-b='due']"), "Practice sits on the list").toBeVisible();
  });

  test("earned tracks keep lessons open while proof gates checkpoints and capstones", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await page.evaluate(() => { const a = (window as any).__neural; a.belts = { ...a.belts, held: { id: "black", t: 1 }, gf: 1 }; });
    await openChallenges(page);

    const tracks = page.locator(".ng-track-card");
    await expect(tracks).toHaveCount(CURRICULUM.belts.length);
    for (const track of CURRICULUM.belts) {
      const card = page.locator(`.ng-track-card[data-track="${track.id}"]`);
      await card.click();
      await expect(card).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".ng-challenge-lesson").first()).toBeEnabled();
      await expect(
        page.locator(".ng-challenge-checkpoint").first(),
      ).toBeDisabled();
      await expect(
        page.locator(`[data-capstone="${track.id}"] button`),
      ).toBeDisabled();
    }
  });

  test("a lesson row selects its node and URL while keeping its cards inline", async ({
    page,
  }) => {
    // Start on Mount Top, then choose Mount Bottom: even the other role of the same
    // technique must replace the selection. A camera-only flight cannot satisfy this.
    const j = journey(page);
    await j.boot("/");
    await j.hydrateAll();
    await j.land("Mount Top");
    await openChallenges(page);
    await expect(page.locator(".ng-challenge-ladder [data-list-add]")).toHaveCount(0);
    const previousFocus = await page.evaluate(() => (window as any).__neural.focusIdx);

    const lesson = UNIT1.lessons[0];
    await page
      .locator(`.ng-challenge-lesson[data-lesson="${lesson.deckKey}"]`)
      .click();
    await j.advance(2500); // let the camera converge on its target
    await expect(page).toHaveURL(/\/Positions\/Mount\/Bottom(?:\?|$)/);

    const state = await page.evaluate((deckKey) => {
      const app = (window as any).__neural;
      const node = app.nodes[app._lessonNodeIdx(deckKey)];
      const cam = app.cam;
      const W = app.W || 1200;
      const scale = W / cam.vw;
      const sx = (node.x - cam.cx) * scale + W / 2;
      const sy = (app._LY(node) - cam.cy) * scale + (app.H || 800) / 2;
      return {
        sx, sy, W, H: app.H || 800,
        focus: app.focusIdx,
        selectedId: app.nodes[app.focusIdx].id,
        paneOpen: !!app.deckShown,
        // a full-pane takeover (a deck, a checkpoint, the study view); Master the game itself is a session, and stays
        takeover: !!(app.deck || app._checkpoint || app._studyOpen) || !app._practiceInDrawer(),
        miniOpen: !!document.querySelector(`[data-mini-deck="${deckKey}"]`),
        navVisible: !!(app.viewToggleRef.current && app.viewToggleRef.current.style.display !== "none"),
      };
    }, lesson.deckKey);

    expect(state.paneOpen, "the pane STAYS open").toBe(true);
    expect(state.takeover, "and is never taken over by the row click").toBe(false);
    expect(state.navVisible, "the tab nav survives — you can still see where you are").toBe(true);
    expect(state.miniOpen, "the lesson's cards opened in the session (inline in the Path's corridor until v1.287.0)").toBe(true);
    expect(state.focus, "the previous node is deselected").not.toBe(previousFocus);
    expect(state.selectedId).toBe("Positions/Mount/Bottom");
    // the node is in the VISIBLE region: right of the pane, inside the viewport, roughly centred
    expect(state.sx, "right of the 360px pane").toBeGreaterThan(360);
    expect(state.sx).toBeLessThan(state.W);
    expect(state.sy).toBeGreaterThan(0);
    expect(state.sy).toBeLessThan(state.H);
    // v1.439.0: was "centred in the VISIBLE half, not the viewport": the free map is still what is right of the pane
    const p = await expectPlaced(page, "beside the open pane");
    expect(p.room.l, "the pane's width is not map").toBeGreaterThanOrEqual(360);
  });

  test("technique rows replace selection and history without list stars", async ({ page }) => {
    const j = journey(page);
    await j.boot("/", { keepTutorial: true });
    await j.hydrateAll();
    await j.land("Mount Top");
    await openChallenges(page);

    const picks = [
      { key: "Upa Escape|Attacker", id: "Transitions/Upa-Escape" },
      { key: "Kimura from Guard|Attacker", id: "Submissions/Kimura/from-Guard" },
    ];
    let previous = await page.evaluate(() => (window as any).__neural.focusIdx);
    for (const pick of picks) {
      const row = page.locator(`.ng-challenge-lesson[data-lesson="${pick.key}"]`);
      await row.scrollIntoViewIfNeeded();
      await j.clickByMouse(`.ng-challenge-lesson[data-lesson="${pick.key}"]`);
      await j.advance(2500);
      await expect(page).toHaveURL(new RegExp("/" + pick.id + "(?:\\?|$)"));
      const selected = await page.evaluate(() => {
        const a = (window as any).__neural;
        return { index: a.focusIdx, id: a.nodes[a.focusIdx].id, history: history.length };
      });
      expect(selected.index).not.toBe(previous);
      expect(selected.id).toBe(pick.id);
      await expect(page.locator(".ng-challenge-ladder [data-list-add]")).toHaveCount(0);
      await expect(page.locator(`[data-mini-deck="${pick.key}"]`)).toBeVisible();
      await expect(page.locator(".ng-drill[data-practice-page]"), "the pick stays on Master the game (before: the brand read ‹ Master the game; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card)").toHaveCount(1);

      // Choosing the same row again keeps its cards open without duplicating history.
      await row.click();
      await j.advance(1000);
      expect(await page.evaluate(() => history.length)).toBe(selected.history);
      await expect(page.locator(`[data-mini-deck="${pick.key}"]`)).toBeVisible();
      previous = selected.index;
    }
    // #108: until v1.435.8 Back re-created the app in place (+10 ms no window.__neural, +20 ms a new
    // instance with focusIdx -1, +40 ms the first pick focused), and a one-shot read landed inside that
    // window on a slow deploy runner (run 40717372089). The app stays now; the wait on the state Back
    // settles in stays too. The premise keeps the claim non-vacuous:
    // the second pick holds the selection until Back moves it.
    const focusedId = () => page.evaluate(() => {
      const a = (window as any).__neural;
      return a?.nodes?.[a.focusIdx]?.id ?? null;
    });
    expect(await focusedId(), "premise: the second pick holds the selection before Back").toBe(picks[1].id);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp("/" + picks[0].id + "(?:\\?|$)"));
    await expect.poll(focusedId, { message: "Back returns the selection to the first pick" }).toBe(picks[0].id);
  });

  test("finishing a lesson records Challenge evidence without locking other lessons", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    const lesson = UNIT1.lessons[0];
    await j.drill(3, lesson.deckKey);
    await j.expectBeat("lesson_done");
    await openChallenges(page);

    // EVIDENCE IS IN THE LEDGER, NOT ON SCREEN (v1.137.0). This used to read the rendered row
    // `[data-challenge-id='white.lesson']`. `renderTutorialSection()` was deleted that version
    // ("remove the whole tutorial section") and the twenty White objectives lost their only
    // surface — deliberately: `white-challenges.spec.ts` asserts `.ng-challenge-row` is count 0
    // and that they still tick. This spec was the one place the old contract survived, so it
    // asserted a row that no longer renders anywhere and had been red ever since.
    //
    // The claim worth keeping is the one in the title: finishing a lesson RECORDS evidence and
    // does not lock the other lessons. Both are checkable without the deleted surface.
    expect(
      await page.evaluate(
        () => (window as any).__neural.challengeProgress("white.lesson").done,
      ),
      "the lesson objective ticked in the ledger",
    ).toBe(true)
    await expect(
      page.locator("[data-challenge-id='white.lesson']"),
      "and nothing renders it — White's objectives are ledger-only",
    ).toHaveCount(0)
    await expect(page.locator(".ng-challenge-lesson").nth(1)).toBeEnabled();
  });

  test("a checkpoint starts only after every live lesson has evidence", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: unit1DoneBlob() });
    await j.land("Mount Top");
    await openChallenges(page);

    const checkpoint = page.locator(
      `[data-checkpoint="${WHITE.id}/${UNIT1.id}"]`,
    );
    await expect(checkpoint).toBeEnabled();
    await checkpoint.click();
    await j.advance(400);
    // the quiz pool is this unit's decks, fetched when the quiz starts (v1.80.4)
    await j.decksSettled();
    await j.expectBeat("checkpoint_start");
    expect(
      await page.evaluate(() => !!(window as any).__neural._checkpoint),
    ).toBe(true);
    await expect(page.locator("[data-mc-opt]").first()).toBeVisible();
  });

  test("switching to no-gi filters gi-only lessons without closing their content track", async ({
    page,
  }) => {
    const owner = CURRICULUM.belts
      .flatMap((track: any) =>
        track.units.flatMap((unit: any) =>
          unit.lessons.map((lesson: any) => ({ track, lesson })),
        ),
      )
      .find(
        ({ lesson }: any) =>
          lesson.frames?.length === 1 && lesson.frames[0] === "gi",
      );
    test.skip(!owner, "curriculum has no gi-only lesson");

    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    await page.evaluate(() => (window as any).__neural.setGiMode("nogi"));
    await page.evaluate((id) => { const a = (window as any).__neural; a.belts = { ...a.belts, held: { id, t: 1 }, gf: 1 }; }, owner.track.id);
    await openChallenges(page);
    await page
      .locator(`.ng-track-card[data-track="${owner.track.id}"]`)
      .click();

    await expect(
      page.locator(
        `.ng-challenge-lesson[data-lesson="${owner.lesson.deckKey}"]`,
      ),
    ).toHaveCount(0);
    await expect(
      page.locator(`.ng-track-card[data-track="${owner.track.id}"]`),
    ).toBeEnabled();
  });

  test("Explore restores the full graph instead of carrying Challenge focus", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    await openChallenges(page);
    expect(await page.evaluate(() => !!(window as any).__neural._pathDim)).toBe(
      true,
    );

    await page.locator("[data-view='explore']").click();
    expect(await page.evaluate(() => !!(window as any).__neural._pathDim)).toBe(
      false,
    );
    // v1.287.0: the corridor is Master the game's, whose page is hidden (not torn down) when the brand leads home, so the claim
    // is about what is ON SCREEN
    await expect(page.locator(".ng-track-card:visible")).toHaveCount(0);
    await expect(page.locator(".ng-explorer-search")).toBeVisible();
  });

  test("v1 progress migrates to v2 with recall evidence grandfathered", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", {
      initialState: {
        v: 1,
        prep: { "Mount|Top": 3 },
        days: {},
        settings: {},
      },
    });
    const state = await page.evaluate(() => {
      const app = (window as any).__neural;
      return {
        rec: app.rec?.["Mount|Top"] ?? null,
        blobV: app._progressBlob().v,
      };
    });
    expect(state.rec).toBe(3);
    expect(state.blobV).toBe(2);
  });

  test("Challenges focuses the graph on curriculum nodes", async ({ page }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    await openChallenges(page);
    const focus = await page.evaluate(() => {
      const app = (window as any).__neural;
      const set = app._curriculumIdxSet;
      if (!set || !set.size) return null;
      let outsider = -1;
      for (let index = 0; index < app.nodes.length; index += 1) {
        if (!set.has(index)) {
          outsider = index;
          break;
        }
      }
      return {
        size: set.size,
        hasOutsider: outsider >= 0,
        focusActive: !!app._pathDim,
      };
    });

    expect(focus).toBeTruthy();
    expect(focus!.size).toBeGreaterThan(50);
    expect(focus!.hasOutsider).toBe(true);
    expect(focus!.focusActive).toBe(true);
  });

  test("the ladder carries no prose, per belt or overall", async ({ page }) => {
    const j = journey(page);
    await j.boot("/");
    await openChallenges(page);

    // v1.162.0: the last corridor-wide line is gone too — the per-track prose block was
    // display-retired in v1.96.0, and .ng-ladder-note followed it.
    await expect(page.locator(".ng-ladder-note")).toHaveCount(0);
    await expect(
      page
        .locator(".ng-challenge-curriculum")
        .filter({ hasText: "OPEN CURRICULUM PRACTICE" }),
    ).toHaveCount(0);
  });

  // v1.287.0: the ▸ opened the deck INLINE in the Path's corridor; in Master the game it opens the lesson's cards as a session
  // row (`_practiceLesson`), the corridor staying put and nothing taking the drawer over
  test("a finished lesson wears an edge check and its deck opens in the session, the ladder staying put", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: unit1DoneBlob() });
    await openChallenges(page);

    const doneKey = UNIT1.lessons[0].deckKey;
    const done = page.locator(`.ng-challenge-lesson[data-lesson="${doneKey}"]`);
    await expect(done.locator(".ng-lesson-check")).toBeVisible();

    // a lesson without evidence wears no check
    const fresh = CURRICULUM.belts[0].units[1].lessons[0].deckKey;
    await expect(
      page
        .locator(`.ng-challenge-lesson[data-lesson="${fresh}"]`)
        .locator(".ng-lesson-check"),
    ).toHaveCount(0);

    // the row's disclosure opens the lesson's cards in the session — the ladder stays put (no takeover)
    await page.locator(`[data-lesson-deck-toggle="${doneKey}"]`).click();
    await expect(page.locator(`[data-session] [data-mini-deck="${doneKey}"]`)).toBeVisible();
    await expect(page.locator(".ng-track-card").first()).toBeVisible();
    expect(
      await page.evaluate(() => { const a = (window as any).__neural; return !!(a.deck || a._checkpoint || a._studyOpen) || !a._practiceInDrawer(); }),
    ).toBe(false);
  });

  test("technique lesson rows carry their category tint", async ({ page }) => {
    const j = journey(page);
    await j.boot("/");
    await openChallenges(page);

    // every lesson row declares its category; a position row and a technique row differ
    const cats = await page.evaluate(() => {
      const rows = Array.from(
        document.querySelectorAll(
          "[data-track-curriculum='white'] .ng-challenge-lesson[data-cat]",
        ),
      );
      return {
        total: document.querySelectorAll(
          "[data-track-curriculum='white'] .ng-challenge-lesson",
        ).length,
        tagged: rows.length,
        kinds: Array.from(
          new Set(rows.map((r) => r.getAttribute("data-cat"))),
        ).sort(),
        borders: Array.from(
          new Set(rows.map((r) => getComputedStyle(r).borderLeftColor)),
        ).length,
      };
    });
    expect(cats.tagged).toBe(cats.total);
    expect(cats.kinds.length).toBeGreaterThan(1);
    expect(cats.borders).toBeGreaterThan(1);
  });

  test("a belt renders its principles group only when curriculum data provides one", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await openChallenges(page);

    // no curriculum data ships principles yet — the slot stays silent
    await expect(page.locator("[data-principles]")).toHaveCount(0);

    // the moment a belt carries a principles array, the group renders ahead of its units
    await page.evaluate(() => {
      const app = (window as any).__neural;
      app.curriculum.belts[0].principles = [
        { name: "Base", blurb: "Stay heavy through your hips." },
        { name: "Frames" },
      ];
      app._practiceCorridor(); // Master the game's corridor repaints (the Path's renderExplorer until v1.287.0)
    });
    const group = page.locator("[data-principles='white']");
    await expect(group).toBeVisible();
    await expect(group).toContainText("Principles of this level");
    await expect(group.locator(".ng-principle-row")).toHaveCount(2);
    await expect(group).toContainText("Stay heavy through your hips.");
    expect(
      await page.evaluate(() => {
        const g = document.querySelector("[data-principles='white']");
        const u = document.querySelector(
          "[data-track-curriculum='white'] .ng-challenge-group",
        );
        return !!(
          g &&
          u &&
          g.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_FOLLOWING
        );
      }),
    ).toBe(true);
  });

  test("missing curriculum keeps action Challenges usable and reports the unavailable practice", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { noCurriculum: true });
    await j.land("Mount Top");
    await openChallenges(page, { curriculum: false });

    const state = await page.evaluate(() => {
      const app = (window as any).__neural;
      return {
        curriculum: app.curriculum ?? null,
        practice: !!app._practiceInDrawer(),   // the corridor's view: the Path until v1.287.0, Master the game since
        nodes: app.nodes.length,
      };
    });
    expect(state.curriculum).toBeNull();
    expect(state.practice).toBe(true);
    expect(state.nodes).toBeGreaterThan(1000);
    await expect(page.locator(".ng-challenge-curriculum").first()).toContainText(
      "Curriculum is unavailable right now",
    );
    await expect(page.locator(".ng-belt-section")).toHaveCount(5);
    // Until v1.270.0 this asserted `[data-belt-locked]` x4: the four belts above white were locked. U163 c (owner, 13 Nov,
    // "everything opens") opened them, so every section is an ordinary one with its own fold toggle.
    await expect(page.locator(".ng-belt-section [data-belt-toggle]")).toHaveCount(5);
  });
});
