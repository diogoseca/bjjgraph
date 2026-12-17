import { expect, test, type Page } from "@playwright/test";
import { journey, stepTechnique } from "../dsl";
// v1.282.0 (rulings R2, SET1-GO): written when nothing stored meant Classic recall in the sidebar; since then nothing
// stored is Auto (a new card asks multiple choice), so every journey here states the mode it was written under,
// Recall, through the DSL (`journey(page, CLASSIC)`), and keeps every assertion.
const CLASSIC = { answerMode: "classic" } as const

/** PD1-PD5. Practice is a view INSIDE the drawer, at the drawer's width, as Path is (owner U135 a, v1.261.0).
 * From v1.248.0 to v1.260.0 it was its own 760 px page centred over the map, which hid the map that follows each card.
 *
 *  PD1  the drawer keeps its width while Practice is open (the home list's, Path's), and a strip of map stays at the
 *       right on a phone
 *  PD2  at 1440x900 each card's technique is flown to the free map beside the drawer: on screen, right of the drawer,
 *       in the middle of the free map, and the topmost thing at its centre is the map itself; Next and Previous
 *       technique, by mouse, page the session
 *  PD3  "‹ Practice" (the brand) is Practice's one Back and carries the study Back's marker; a deck study's own ‹ Back
 *       keeps it; pressing it by mouse returns to the opener; Esc closes the drawer and gives the game back its pause
 *  PD4  every answer button is at least 44 px tall, inside the drawer and on screen with the corpus's longest answer
 *       (160 characters, the ceiling `mcClip` allows a choice) and its longest explanation, at 390x631 too; and the
 *       choices of a recognition card
 *  PD5  Practice keeps its own solid background, and the drawer's foot stays while practising, its goal slab marked so
 *       (v1.401.0, the owner's lab "medal" #44 / #46; from v1.248.0 the foot, badge and all, was hidden while practising)
 *
 * Presses are a player's: `j.clickByMouse` (measured centre, `elementFromPoint` names the target, no scrolling); a
 * control below the fold is first scrolled to as a player scrolls the drawer. The harness serves the real
 * gameplan.js and decks from this worktree's build; dossiers are its empty stub, and no claim here reads one.
 * Positions come from measured rects and from the frame's own transform and lift (`_LY`), never from constants.
 *
 * Named mutants, each red here against a green baseline (receipts: docs/Changelog-Archive.md, v1.261.0):
 *  M1 the 760 px centred page restored in challenge-ui.css → PD1 at all three sizes
 *  M2a the card's camera flight dropped (`locateNode` in the session row) → PD2
 *  M2b the camera ignores the drawer (`_paneLayout` inset 0) → PD2 (the middle of the free map)
 *  M3a the brand without the Back marker → PD3 (and practice-page's three Back presses)
 *  M4 Practice's 44 px floor lowered to 40 px → PD4
 *  M5 Practice's solid background dropped → PD5;  M6 the badge shown while practising → PD5
 * Not covered here: the brand's Back restoring a Path origin (practice-page "P1-E: Back restores keyboard focus to
 * Path's maintenance opener" kills that mutant, M3b), and the touch tap's plan (practice-tap-plan TAP1, M7). */
test.use({ hasTouch: true });

const PRACTICE = '[data-explore-stats] [data-b="due"]';
const OPEN = '[data-session-row][aria-expanded="true"] + div';

/** A guest at white belt owing reviews on `due` techniques (due reviews ignore belt locks), the planner warm. */
async function seed(page: Page, due: { key: string; q?: string }[] | number) {
  return page.evaluate(async (due: any) => {
    const a = (window as any).__neural;
    a.setPaused(true);
    a.srs = {}; a.prep = {}; a.stage = {}; a.rec = {}; a.units = {};
    a.belts = { held: { id: "white", t: 1 }, gf: 1, won: {} };
    a._gameplanProvider = null; a._miniGraded = new Set(); a.settings.dailyGoal = 20;
    const day = a._epochDay();
    const rows = typeof due === "number"
      ? [...new Set(a.curriculum.belts.find((b: any) => b.id === "black").units.flatMap((u: any) => u.lessons)
          .filter((l: any) => a._lessonLive(l)).map((l: any) => l.deckKey))].slice(0, due).map((key) => ({ key }))
      : due;
    await a.hydrateDecks(rows.map((r: any) => r.key));
    const out = rows.map((r: any, i: number) => {
      const cards = a._cardsOf(a.flashcards.decks[r.key]) || [];
      const c = r.q ? cards.find((x: any) => x.q.startsWith(r.q)) : cards[0];
      if (!c) throw Error("no card " + r.key + " " + r.q);
      // most overdue first, so the queue opens on the first row
      a.srs[r.key] = { [a.cardKey(c)]: [day - 9 + i, 3, day - 12] };
      return { key: r.key, a: c.a.length, d: (c.d || "").length, node: a.nodeForKey(r.key) };
    });
    await a._ensureGameplanRuntime();
    a.setViewMode("explore");
    return out;
  }, due);
}

/** The drawer's rect, read once it has stopped moving (it slides in). */
async function drawer(page: Page) {
  let last = "", r: any = null;
  await expect.poll(async () => {
    r = await page.evaluate(() => {
      const b = document.querySelector(".ng-drill")!.getBoundingClientRect();
      return { left: Math.round(b.left), right: Math.round(b.right), width: Math.round(b.width) };
    });
    const now = JSON.stringify(r), same = now === last; last = now;
    return same;
  }, { intervals: [150], timeout: 10_000, message: "the drawer settles" }).toBe(true);
  return r as { left: number; right: number; width: number };
}

async function openPractice(page: Page, j: any) {
  // L2 (v1.292.0): Master the game asks a place's moves before its cards; these journeys are about the cards, so their
  // player knows the moves today's plan would ask
  await j.knowsPlanMoves();
  await j.clickByMouse(PRACTICE, "Practice");
  await expect(page.locator("[data-practice-page]")).toHaveCount(1);
  await page.waitForFunction(() => !!(window as any).__neural._session?.plan, null, { timeout: 30_000 });
}
// L1 (v1.290.0): Master the game opens as a list with one button; the journeys about its cards press it, by mouse, as a
// player does, and walk the techniques with the navigation the press shows (‹ and › in the drawer's foot, still named
// "Previous technique" and "Next technique"; until v1.290.0 two buttons under the card)
async function openCards(page: Page, j: any) {
  await openPractice(page, j);
  await j.startMaster();
}

for (const vp of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  // v1.287.0 (SET1 slice B): the Path view, which this compared too, left the drawer; Practice is held to the list's width
  test(`PD1: ${vp.width}×${vp.height} Practice opens inside the drawer, at the width the list has`, async ({ page }) => {
    await page.setViewportSize(vp);
    const j = journey(page, CLASSIC); await j.boot("/");
    await page.waitForFunction(() => !!(window as any).__neural.curriculum);
    await seed(page, 2);
    await j.clickByMouse(".ng-logo", "open the drawer");
    const home = await drawer(page);
    await openCards(page, j);   // L1: the button first; ↓ on the list as it opens is the button, not the next technique
    await expect(page.locator(".ng-drill[data-practice-page]"), "Master the game open (before: the brand named it; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view)").toHaveCount(1);   // before: "‹ Practice" (v1.276.0, owner U169 c)
    const practice = await drawer(page);
    await stepTechnique(page, 1); // the next technique (v1.400.0, the owner's lab #61: ↓ ↑ no longer page Master the game; → walks to the next technique): the drawer does not move as the session pages
    await expect.poll(() => page.evaluate(() => (window as any).__neural._session.idx)).toBe(1);
    const paged = await drawer(page);
    expect(practice, "PD1: Practice opens in the drawer at its width").toEqual(home);
    expect(paged, "PD1: and keeps it as the session pages").toEqual(home);
    expect(practice.left, "docked at the left edge").toBe(0);
    // what is left of the screen is map: on a phone a strip of it stays at the right, as in Path
    expect(vp.width - practice.right, "PD1: map beside the drawer").toBeGreaterThanOrEqual(vp.width <= 640 ? 40 : 300);
  });
}

test("PD2: 1440×900 each card's technique is flown to the free map beside the drawer, uncovered", async ({ page }) => {
  const j = journey(page, CLASSIC); await j.boot("/");
  await page.waitForFunction(() => !!(window as any).__neural.curriculum);
  await j.land("Mount Top");   // a landed board: on a bare boot, advance() starts the roll that retires the session
  const due = await seed(page, 2);
  expect(due.every((d) => d.node >= 0), "both techniques are on the map").toBe(true);
  await j.clickByMouse(".ng-logo", "open the drawer");
  await openCards(page, j);
  // §6.2: the orb's place on the glass through draw()'s own transform and lift (`_LY`), never camTarget; the game
  // clock is pumped here, so the camera's flight is given 3.5 s of it before each reading
  const glass = () => page.evaluate(() => {
    const a = (window as any).__neural, s = a._session, i = a.nodeForKey(s.keys[s.idx]), n = a.nodes[i];
    const k = a.W / a.cam.vw, ly = typeof a._LY === "function" ? a._LY(n) : a.pairMid(n).y;
    const x = Math.round(a.W / 2 + (n.x - a.cam.cx) * k), y = Math.round(a.H / 2 + (ly - a.cam.cy) * k);
    const d = document.querySelector(".ng-drill")!.getBoundingClientRect();
    const top = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
    // select's framing, by the app's own framing function (`rollCamTarget`, what a press on the orb flies to), on the side the
    // card asks about (`_seatMember`): where it puts the orb, against where the frame's camera has put it
    const key = s.keys[s.idx], m = a._seatMember(i, key.endsWith("|Bottom") ? "bottom" : "top"), p = a.pairMid(a.nodes[m]), t = a.rollCamTarget(p, false, m), kt = a.W / t.vw;
    const off = Math.round(Math.hypot((p.x - t.cx) * kt - (p.x - a.cam.cx) * k, (p.y - t.cy) * kt - (p.y - a.cam.cy) * k));
    return { key, idx: s.idx, x, y, W: innerWidth, H: innerHeight, right: Math.round(d.right), off,
      map: !!top && top === a.canvasRef.current, ringed: a._lastSessionRings ? a._lastSessionRings.set : null, m, node: i };   // (RINGS1: the frame's own set)
  });
  const seen: number[] = [];
  for (const step of [0, 1]) {
    if (step) {
      await stepTechnique(page, 1);   // v1.400.0, the owner's lab #61: ↓ ↑ no longer page Master the game; → walks to the next technique, across the deck's cards
    }
    await j.advance(3500);
    const at = await glass(), where = JSON.stringify(at);
    expect(at.idx, "the card in view is the one paged to").toBe(step);
    // until v1.278.0: "Practice opens on the most overdue review" (the seeded due[0]); it now opens on the plan's first row,
    // the position worth most (U171 a). This test's subject is the camera, which follows whichever card is open.
    if (step === 0) expect(at.key, "Practice opens on the plan's first row").toBe(await page.evaluate(() => (window as any).__neural._session.plan.queue[0]));
    else expect(at.node, "the next technique is another orb").not.toBe(seen[0]);
    seen.push(at.node);
    expect(at.y >= 0 && at.y <= at.H, `PD2: on screen vertically ${where}`).toBe(true);
    expect(at.x, `PD2: right of the drawer ${where}`).toBeGreaterThan(at.right);
    expect(at.x, `PD2: on screen ${where}`).toBeLessThan(at.W);
    // PUX1 (v1.353.0): a card's technique is framed as a press on its orb frames it (`_lookAt` → `rollCamTarget`; the owner,
    // 1 Dec 2026: "exactly as selecting the current node does"), which sets the orb left of the middle to leave its name room
    // on the right: 178 px left of the free map's middle at 1440x900 (until PUX1, `locateNode` centred it, and this read
    // "within a tenth of the free width"). Pinned EXACTLY (PUX1-R1, the reader of PR #494, finding 7; the first cut loosened
    // it to the free map's middle half): the orb where select's framing puts it, within 24 px of the flight's rest. Mutant
    // PUX1-R1 K7b (the look centred across, as `locateNode` did) → red here
    expect(at.off, `PD2: the orb where select's framing puts it ${where}`).toBeLessThanOrEqual(24);
    expect(at.map, `PD2: the topmost thing at the orb is the map itself ${where}`).toBe(true);
    expect(at.ringed, "PD2: the technique carries the session's ring, and no other place does (RINGS1)").toEqual([at.m]);
  }
  await stepTechnique(page, -1);   // ← back across (v1.400.0, #61: ↑ no longer pages)
  await expect.poll(() => page.evaluate(() => (window as any).__neural._session.idx), { message: "Previous technique pages back" }).toBe(0);
});

test("PD3: ‹ Practice is Practice's one Back; a deck study keeps its own", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const j = journey(page, CLASSIC); await j.boot("/");
  await page.waitForFunction(() => !!(window as any).__neural.curriculum);
  const [deck] = await seed(page, 1);
  await j.clickByMouse(".ng-logo", "open the drawer");
  await openPractice(page, j);
  const backs = () => page.evaluate(() => [...document.querySelectorAll("[data-pane-back]")].map((e) => ({
    brand: e.classList.contains("ng-drawer-brand"), text: (e.textContent || "").trim(), shown: e.getClientRects().length > 0 })));
  expect(await backs(), "PD3: one Back on screen, and it is the brand").toEqual([{ brand: true, text: "BJJGraph", shown: true }]);   // v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view; its press folds the card   // before: "‹ Practice"
  await j.clickByMouse("[data-pane-back]", "‹ Practice");
  await expect(page.locator("[data-drawer-explore]"), "PD3: Back returns to the list it was opened from").toBeVisible();
  await expect(page.locator(PRACTICE), "PD3: the opener has the focus back").toBeFocused();
  await expect(page.locator(".ng-drill[data-practice-page]"), "folded").toHaveCount(0);   // before: "‹ Practice"
  expect(await backs(), "PD3: the brand gives the marker back").toEqual([]);
  await page.evaluate((key) => (window as any).__neural.openStudy(key), deck.key);
  await expect(page.locator("[data-drawer-explore]"), "a deck study owns the body").toBeHidden();
  expect(await backs(), "PD3: a deck study's ‹ Back is its own, in its head").toEqual([{ brand: false, text: "‹Back", shown: true }]);
  await j.clickByMouse("[data-pane-back]", "the deck's ‹ Back");
  await expect(page.locator("[data-drawer-explore]")).toBeVisible();
  // Esc closes the drawer from inside Practice, and the game gets back only the pause the drawer took
  await j.clickByMouse(".ng-explorer-close", "close the drawer");
  await expect(page.locator(".ng-drill")).toBeHidden();
  await page.evaluate(() => (window as any).__neural.setPaused(false));
  await j.clickByMouse(".ng-logo", "open the drawer, the game running");
  await openPractice(page, j);
  expect(await page.evaluate(() => (window as any).__neural.paused), "the open drawer stops the game").toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator(".ng-drill"), "PD3: Esc closes Practice with the drawer").toBeHidden();
  expect(await page.evaluate(() => (window as any).__neural.paused), "PD3: and the game resumes").toBe(false);
});

/** Every visible button of the open card: its box, whether it sits inside the drawer and the viewport, and whether a
 * press at its centre lands on it. "On screen" is inside the drawer's scrolling list as well as the viewport: since L1
 * (v1.290.0) Practice's navigation sits in the drawer's pinned foot, under the list, so a control scrolled into that band
 * is clipped by the list and is not on screen (until then the foot was hidden on Practice and the list reached the bottom).
 * L1-R0 (v1.290.0): the open card's own buttons (Reveal, Review again, Got it, ‹ ›) are moved into that foot, one bar for the
 * open ask (`_masterDock`), so they are measured there too, on screen when inside the viewport. */
const answers = (page: Page) => page.evaluate((sel) => {
  const open = document.querySelector(sel)!, d = document.querySelector(".ng-drill")!.getBoundingClientRect();
  const l = (open.closest(".ng-pane-drillhead + div") as HTMLElement).getBoundingClientRect();
  return [...open.querySelectorAll("button, summary"), ...document.querySelectorAll("[data-master-bar] button")].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden").map((b) => {
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { t: (b.textContent || "").trim().slice(0, 24), h: Math.round(r.height * 10) / 10,
      inDrawer: r.left >= d.left - 0.5 && r.right <= d.right + 0.5, onScreen: open.contains(b) ? r.top >= Math.max(0, l.top) && r.bottom <= Math.min(innerHeight, l.bottom) : r.top >= 0 && r.bottom <= innerHeight,
      hit: !!top && (top === b || b.contains(top)) };
  });
}, OPEN);

async function checkAnswers(page: Page, sel: string, what: string) {
  const OPEN_ = /data-mini-(reveal|got|again)/.test(sel) ? "[data-master-bar]" : OPEN;   // L1-R0: the card's own buttons sit in the foot
  await page.locator(`${OPEN_} ${sel}`).first().scrollIntoViewIfNeeded(); // a player scrolls the drawer to it
  const all = await answers(page);
  expect(all.length, `${what}: buttons measured (a positive count)`).toBeGreaterThan(0);
  for (const b of all) {
    expect(b.h, `PD4: ${what}: "${b.t}" is at least 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(b.inDrawer, `PD4: ${what}: "${b.t}" sits inside the drawer`).toBe(true);
  }
  for (const b of all.filter((x) => x.onScreen)) expect(b.hit, `PD4: ${what}: a press on "${b.t}" lands on it`).toBe(true);
  const target = await page.locator(`${OPEN_} ${sel}`).first().evaluate((el) => {
    const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, H: innerHeight };
  });
  expect(target.top >= 0 && target.bottom <= target.H, `PD4: ${what}: ${sel} on screen ${JSON.stringify(target)}`).toBe(true);
}

// The corpus's longest answer and its longest explanation (measured over all 21,269 cards in PRACT1).
const LONGEST = [
  { key: "Reverse Armbar from Mount|Attacker", q: "What are the three acceptable tap signals" },
  { key: "Front Headlock to Guillotine|Attacker", q: "What is the upper body sequence for the front headlock" },
];
for (const vp of [{ width: 390, height: 631 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`PD4: ${vp.width}×${vp.height} every answer button is 44 px, in the drawer and on screen with the longest cards`, async ({ page }) => {
    await page.setViewportSize(vp);
    const j = journey(page, CLASSIC); await j.boot("/");
    await page.waitForFunction(() => !!(window as any).__neural.curriculum);
    const due = await seed(page, LONGEST);
    expect(due[0].a, "the longest authored answer (160 characters, mcClip's ceiling)").toBeGreaterThanOrEqual(160);
    expect(due[1].d, "the longest authored explanation").toBeGreaterThanOrEqual(1000);
    await j.clickByMouse(".ng-logo", "open the drawer");
    await openCards(page, j);
    // Until v1.278.0 the two owed longest cards opened the queue (most overdue first). The day's queue is now what is worth
    // most (U171 a), so the two decks are appended to the session through Practice's own append (the seam "Keep
    // practising" and a Path lesson use), and each is opened by its button in the session queue, the way a player reaches
    // a later row.
    await page.evaluate((keys: string[]) => {
      const a = (window as any).__neural, s = a._session, d = a._gameplanDecks();
      a._practiceAppend(s, s.plan, keys.map((key) => ({ key, questions: d[key].questions, pending: 0, reason: "The longest cards." })));
    }, due.map((d) => d.key));
    // PUX1: the session's queue is on the list, behind ≡ while a card is open: reached that way before each jump
    await j.masterList();
    await page.locator("[data-practice-details] > summary").scrollIntoViewIfNeeded();
    await j.clickByMouse("[data-practice-details] > summary", "Practice details & session queue");
    for (const [i, card] of due.entries()) {
      if (i) await j.masterList();
      await page.evaluate((k: string) => { const b = [...document.querySelectorAll("[data-practice-queue] button")].find((x) => x.textContent === k.replace("|", " \u00b7 ")); if (b) b.setAttribute("data-pd4-jump", k); }, card.key);
      await page.locator(`[data-pd4-jump="${card.key}"]`).scrollIntoViewIfNeeded();
      await j.clickByMouse(`[data-pd4-jump="${card.key}"]`, "the queue's button for " + card.key);
      await expect(page.locator('[data-session-row][aria-expanded="true"]'), "the card in view").toHaveAttribute("data-session-row", card.key);
      await checkAnswers(page, "[data-mini-reveal]", `${card.key}, before Reveal`);
      await j.clickByMouse("[data-master-bar] [data-mini-reveal]", "Reveal");
      await expect(page.locator(`${OPEN} [data-mini-a]`)).toBeVisible();
      await checkAnswers(page, "[data-mini-got]", `${card.key}, answered`);
      await checkAnswers(page, "[data-mini-again]", `${card.key}, answered`);
      if (i === 0) {
        await j.clickByMouse("[data-master-bar] [data-mini-got]", "Got it");
        await expect.poll(() => page.evaluate(() => (window as any).__neural.practiceToday().done), { message: "graded once" }).toBe(1);
      }
    }
  });

  test(`PD4: ${vp.width}×${vp.height} a recognition card's choices are 44 px, in the drawer and on screen`, async ({ page }) => {
    await page.setViewportSize(vp);
    const j = journey(page, CLASSIC); await j.boot("/");
    await page.waitForFunction(() => !!(window as any).__neural.curriculum);
    await seed(page, 0);
    await j.rig("practice-mc-pick", Array(100).fill(.31)); await j.rig("practice-mc-shuffle", Array(100).fill(.56));
    await page.evaluate(async () => {
      const a = (window as any).__neural;
      a.settings.mcMode = "mc";
      await a.hydrateDeck("Mount|Top");
      const c = a._cardsOf(a.flashcards.decks["Mount|Top"]).filter((x: any) => a.mcClip(x.a))[0];
      a.srs = { "Mount|Top": { [a.cardKey(c)]: [a._epochDay() - 1, 3, a._epochDay() - 3] } };
      await a._warmMcPool(c, "Mount|Top", "practice");
      await a._ensureGameplanRuntime();
    });
    await j.clickByMouse(".ng-logo", "open the drawer");
    await openCards(page, j);
    await expect(page.locator(`${OPEN} [data-practice-mc-opt]:visible`)).toHaveCount(3);
    await checkAnswers(page, "[data-practice-mc-opt]", "the choices");
  });
}

// PD5 SINCE v1.400.0 (the owner's lab #38, #58 and #71; before: the drawer turned opaque, #111522, and the badge hid while
// practising): the sidebar keeps its own background behind the card, the card is a solid dark sheet, and the foot's row stays,
// the seam the day's goal slab stands on
test("PD5: the card is a solid dark sheet over the sidebar, which keeps its background; the foot's row stays, its goal slab marked practising", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const j = journey(page, CLASSIC); await j.boot("/");
  await page.waitForFunction(() => !!(window as any).__neural.curriculum);
  await seed(page, 1);
  await j.clickByMouse(".ng-logo", "open the drawer");
  const look = () => page.evaluate(() => {
    const card = document.querySelector(".ng-drill[data-practice-page] > .ng-pane-drillhead + div") as HTMLElement | null;
    return { bg: getComputedStyle(document.querySelector(".ng-drill")!).backgroundColor, card: card ? getComputedStyle(card).backgroundColor : null,
      badge: getComputedStyle(document.querySelector(".ng-acctwrap")!).display !== "none",
      practising: document.querySelector("[data-goal-slab]")!.hasAttribute("data-practicing") };
  });
  const home = await look();
  expect(home.badge, "the badge shows at the foot of the list (control)").toBe(true);
  await openPractice(page, j);
  const practising = await look();
  expect(practising.bg, "PD5: the sidebar's own background, unchanged behind the card").toBe(home.bg);
  expect(practising.card, "PD5: the card is a solid dark sheet (#58)").toBe("rgb(11, 13, 24)");
  expect(practising.badge, "PD5: the foot's row stays under the card").toBe(true);
  // v1.401.0 (#44 / #46): the foot's goal slab, the card's seam, says the day's goal and the days to the next step
  expect(practising.practising, "PD5: its goal slab is marked practising").toBe(true);
  await j.clickByMouse("[data-pane-back]", "the dimmed head: fold");
  const back = await look();
  expect([back.badge, back.practising], "the foot is there with the list, its slab no longer practising").toEqual([true, false]);
});
