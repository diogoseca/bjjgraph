import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { journey } from "../dsl";

/**
 * EVERY PICK OF YOUR NEXT NEW TECHNIQUE PREPARES FOR A ROLL THAT STARTS STANDING (PLAN2, v1.398.0; the owner's U270 a, 9 Dec 2026:
 * "can we do all ubiquitously now 'Rolls that start standing, as in a match' … and mark 'b / Rolls that start in a scramble on
 * the ground' … as a coming soon tagged feature switch in settings?").
 *
 * THE CLAIMS, pressed as a player does (a real mouse at 1074x796, a touch tap at 390x631, each at a measured point the control
 * owns; the keyboard at 1074x796):
 *  1. DAY ONE: a player with no answer at all opens Practice on the value order from standing, win chance only (the plan's
 *     `value`: start standing-position, weight 0), with no fallback named. Its first visit is a standing seat (takedowns and guard
 *     pulls first). Until v1.398.0 this player got the weak spots (`orderStatus` "empty", order "oldest"): VISION1's one gap.
 *  2. "MORE NEW CARDS" says it prepares for the same roll: "More new cards · for rolls that start standing". On a DAY OF REVIEWS
 *     (a player owing more than the goal) the open still prices nothing (v1.340.0's rule, practice-order.spec.ts), the button
 *     says the same words, and the player's press prices the decks then (one solve) and adds them by value.
 *  3. THE SETTINGS ROW ("New techniques prepare you for", the Practice group, whose id is `flashcards`): standing is chosen; the scramble is shown, tagged "Coming
 *     soon", read as an unavailable radio, reached by the arrows and never chosen by a mouse, a touch tap, Space, Enter or an
 *     arrow; a press on it says why in a line (so it is never a dead target). Opening the row and pressing it writes NO setting
 *     and NO stored key, and fires no event and no beat. At 390x631 the card is a 44 px target whose edges are its own.
 *
 * MUTANTS (each against a green control, the source restored byte for byte after; reports/planner.md, PLAN2):
 *  P1  the "empty" gate back in ngPracticeItems (a record with no answer is not a session)  → claim 1 red, both sizes
 *  P2  "More new cards" back to the weak spots (`moreFrom` never "worth")                     → units only: tests/plan_blend.test.mjs,
 *      "More new cards come by value…" (not run against this journey)
 *  P3  the scramble an ordinary choice: choiceCards' soon guards gone, the row picks and stores like Answer mode → claim 3 red
 *      at "the press chooses nothing", mouse and touch
 *  P3b the arrows' guard alone gone, the row storing like Answer mode (a press and Space still say why) → claim 3 red at "an arrow
 *      reaches the scramble and does not choose it", the keyboard (mouse size; the touch size presses no key)
 *  P4  the row writes its choice when drawn (`planStart` stored)                               → claim 3 red, both sizes
 * NOT covered here: which places come after the first visit (tests/plan_blend.test.mjs freezes the first 20 for every sample
 * player, and checks More new cards' order against FLOW's own pricer).
 */

type W = any;
const ROW = "[data-plan-start]";
const pick = (v: string) => `[data-plan-start-pick="${v}"]`;
const PANEL = '[role="tabpanel"]';
const NOTE = "Coming soon. Until then, every new technique is picked for rolls that start standing.";

/** Press at the control's measured centre, which must be its own (a real mouse, or a touch tap). With a card up in Master the
 *  game (PUX1), "More new cards" is on the list behind ≡, so the player presses ≡ first (practice-order.spec.ts does the same). */
async function press(page: Page, j: ReturnType<typeof journey>, sel: string, what: string, touch: boolean) {
  if (sel !== "[data-master-list]" && await page.locator("[data-master-dock]").isVisible() && !(await page.locator(sel).first().isVisible()))
    await press(page, j, "[data-master-list]", "≡: Master the game's list", touch);
  await page.locator(sel).first().scrollIntoViewIfNeeded();
  const at = await page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null;
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 };
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + ">" : "nothing", x, y };
  }, sel);
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true);
  if (touch) await page.touchscreen.tap(at.x, at.y);
  else await j.clickByMouse(sel, what);
}

/** Bring a control wholly into the Settings panel by a real wheel over the panel, and wait until it holds still. */
async function intoPanel(page: Page, j: ReturnType<typeof journey>, sel: string) {
  for (let i = 0; i < 30; i++) {
    await j.scrollSettled(sel);
    const r = await page.locator(sel).boundingBox(), p = (await page.locator(PANEL).boundingBox())!;
    if (r && r.y >= p.y && r.y + r.height <= p.y + p.height) return;
    await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
    await page.mouse.wheel(0, r && r.y < p.y ? -160 : 160);
  }
  throw Error(`${sel} never came wholly into the Settings panel`);
}

/** Every stored key and value, and every setting's write stamp. */
const stored = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, ls: Record<string, string | null> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; ls[k] = localStorage.getItem(k); }
  return { ls, stamps: { ...(a._settingsAt || {}) } as Record<string, number> };
});
/** What the row shows: each card's checked and disabled state, the line a press writes. */
const row = (page: Page) => page.evaluate(([r, s, t]) => {
  const card = (v: string) => document.querySelector(`${r} [data-plan-start-pick="${v}"]`);
  return { standing: card("standing")?.getAttribute("aria-checked"), scramble: card("scramble")?.getAttribute("aria-checked"),
    disabled: card("scramble")?.getAttribute("aria-disabled") ?? null, focus: (document.activeElement as HTMLElement | null)?.getAttribute(s) ?? null,
    note: document.querySelector(`${r} .ng-set-soon`)?.textContent ?? null, tag: card("scramble")?.querySelector(t)?.textContent ?? null };
}, [ROW, "data-plan-start-pick", ".ng-set-tag"] as const);

/** Count every event, beat and setting write from here on (the app's own three doors). */
const spy = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural;
  a.__plan2Spy = [];
  for (const f of ["track", "fx", "set"]) { const o = a[f].bind(a); a[f] = (...x: W[]) => { a.__plan2Spy.push(f + " " + x[0]); return o(...x); }; }
});
const spied = (page: Page) => page.evaluate(() => (window as W).__neural.__plan2Spy as string[]);

async function bootFresh(page: Page) {
  const j = journey(page);
  await j.boot("/");
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural;
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum);
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true);
  return j;
}

for (const [w, h, touch] of [
  [1074, 796, false],
  [390, 631, true],
] as [number, number, boolean][])
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });

    test(`day one: a player with no answer is dealt by value from standing, standing first (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      expect(await page.evaluate(() => Object.keys((window as W).__neural.srs || {}).length), "premise: not one answer stored").toBe(0);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      // the drawer's Practice row counts the plan, which warms the value up after the frame; the tap then plans from it
      await expect.poll(() => page.evaluate(() => { const rt = (window as W).__neural._gameplanRuntime; return !!(rt && rt.ngPracticeCounts().warmed > 0 && !rt.ngPracticeCounts().pending); }),
        { timeout: 90_000, message: "the value warmed up for a player with no answer" }).toBe(true);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000, message: "the plan lands" }).toBe("worth");
      const r = await page.evaluate(() => {
        const a = (window as W).__neural, p = a._session.plan;
        return { orderStatus: p.orderStatus, value: p.value && [p.value.status, p.value.start, p.value.lam], first: p.visits[0] && p.visits[0].seat,
          beats: a.beats.filter((b: W) => b.beat === "practice_order_fallback").map((b: W) => b.reason), due: p.dueCards,
          kinds: [...document.querySelectorAll("[data-session] [data-session-row]")].map((x) => x.getAttribute("data-practice-kind")) };
      });
      expect(r.orderStatus, "the value order, not a fallback").toBe("ok");
      expect(r.value, "priced for a roll from standing, win chance only").toEqual(["ok", "standing-position", 0]);
      expect(r.beats, "no fallback named").toEqual([]);
      expect(r.due, "nothing is owed").toBe(0);
      expect(r.kinds.length, "a session is served").toBeGreaterThan(0);
      expect(r.kinds.every((k: string | null) => k === "new"), "of new things").toBe(true);
      expect(r.first, "the first place is standing: takedowns and guard pulls first").toMatch(/^Standing Position\|(Top|Bottom)$/);
      // claim 2: the fold's button names the roll its decks prepare for
      await expect(page.locator("[data-plan-more]"), "More new cards, by the same rule").toHaveText("More new cards · for rolls that start standing");
    });

    test(`a day of reviews: the open prices nothing, and the press on More new cards prices them from standing (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      // read at test time, never at module load: a shard holds only source/public (practice-order.spec.ts does the same)
      const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs");
      const fx = orderFixture(resolve(__dirname, "../../source/public/static/neural"));
      await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d; }, fx.day);
      const j = journey(page);
      await j.boot("/", { initialState: fx.blob });
      await expect.poll(() => page.evaluate(() => {
        const a = (window as W).__neural;
        return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum);
      }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true);
      await press(page, j, ".ng-logo", "open the drawer", touch);
      await press(page, j, '[data-explore-stats] [data-b="due"]', "the Practice row", touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000, message: "the plan lands" }).toBe("worth");
      const open = await page.evaluate(() => {
        const a = (window as W).__neural, p = a._session.plan;
        return { value: p.value && p.value.status, newCards: p.newCards, moreFrom: p.moreFrom, solves: a._gameplanRuntime.ngPracticeCounts().solves, keys: a._session.keys.slice() };
      });
      expect([open.value, open.newCards, open.moreFrom], "premise: a day of reviews, More new cards not priced").toEqual(["unused", 0, "weak-spots"]);
      expect(open.solves, "its open priced nothing").toBe(0);
      await expect(page.locator("[data-plan-more]"), "the button says the roll it prepares for").toHaveText("More new cards \u00b7 for rolls that start standing");
      await press(page, j, "[data-plan-more]", "More new cards", touch);
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session.keys.length), { message: "decks were added" }).toBeGreaterThan(open.keys.length);
      const after = await page.evaluate(() => {
        const a = (window as W).__neural, p = a._session.plan;
        return { moreFrom: p.moreFrom, solves: a._gameplanRuntime.ngPracticeCounts().solves, added: a._session.keys.slice(), more: p.more.length };
      });
      expect(after.moreFrom, "the press priced them").toBe("worth");
      expect(after.solves, "with one solve").toBe(1);
      expect(after.added.slice(open.keys.length).length, "ten new decks").toBe(10);
      await expect(page.locator("[data-plan-more]"), "and the button still says so").toHaveText("More new cards \u00b7 for rolls that start standing");
    });

    test(`Settings: the scramble start is shown, Coming soon, and cannot be chosen; nothing is stored (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = await bootFresh(page);
      // THE PLAYER'S FIRST INTERACTION COMES FIRST (dsl.ts `engage`). A first press anywhere fires "engaged", and on the harness's
      // boot (the 20 White objectives done, dsl.ts) that beat mints the White patch (challenge_track_cleared, tutorial_done,
      // patch_earned) and saves the progress blob: any first press does that, not the row. The snapshot is taken once stored data
      // holds still, BEFORE Settings opens, so a write when the row is drawn is still caught
      await j.engage();
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural._engaged), { message: "premise: the player has interacted" }).toBe(true);
      let last = "";
      await expect.poll(async () => { const now = JSON.stringify((await stored(page)).ls); const same = now === last; last = now; return same; },
        { intervals: [400], timeout: 15_000, message: "stored data holds still" }).toBe(true);
      const before = await stored(page);
      await page.evaluate(() => (window as W).__neural.openSettings("flashcards"));
      await expect(page.locator(ROW), "the row is drawn").toHaveCount(1);
      await j.settingsAtRest();
      await spy(page);
      // what a screen reader is told: a group of two, standing checked, the scramble unavailable and named Coming soon
      const group = page.getByRole("radiogroup", { name: "New techniques prepare you for" });
      await expect(group.getByRole("radio"), "two choices").toHaveCount(2);
      await expect(group.getByRole("radio", { name: /^Rolls that start standing, as in a match/, checked: true }), "standing is chosen").toHaveCount(1);
      await expect(group.getByRole("radio", { name: /^Rolls that start in a scramble on the ground\s*Coming soon$/, disabled: true, checked: false }),
        "the scramble: unavailable, named Coming soon").toHaveCount(1);
      let s = await row(page);
      expect([s.standing, s.scramble, s.disabled, s.tag, s.note], "drawn: standing chosen, the scramble tagged, no line yet").toEqual(["true", "false", "true", "Coming soon", ""]);
      // a press on the scramble, as a player presses: it says why, and chooses nothing
      await intoPanel(page, j, pick("scramble"));
      if (touch) {
        // THE TARGET AT 390x631: 44 px or more, and every edge point is the card's own: the four edges' midpoints 3 px in, the four
        // corners inside the card's rounded corner (a point 3 px in at a 12 px corner is outside the card's shape, a miss by
        // design), and the centre
        const t = await page.evaluate((sel) => {
          const el = document.querySelector(sel) as HTMLElement, r = el.getBoundingClientRect(), i = 3;
          const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, c = Math.ceil(rad * (1 - Math.SQRT1_2)) + i;
          const pts: [number, number][] = [[r.left + c, r.top + c], [r.left + r.width / 2, r.top + i], [r.right - c, r.top + c], [r.left + i, r.top + r.height / 2],
            [r.left + r.width / 2, r.top + r.height / 2], [r.right - i, r.top + r.height / 2], [r.left + c, r.bottom - c], [r.left + r.width / 2, r.bottom - i], [r.right - c, r.bottom - c]];
          const miss: string[] = [];
          for (const [x, y] of pts) { const e = document.elementFromPoint(x, y); if (!e || !(e === el || el.contains(e))) miss.push(`${x.toFixed(0)},${y.toFixed(0)} ${e ? e.tagName.toLowerCase() + "." + (e.className || "") : "nothing"}`); }
          return { w: r.width, h: r.height, miss };
        }, pick("scramble"));
        expect(t.h, "the card is a 44 px target").toBeGreaterThanOrEqual(44);
        expect(t.miss, "every sampled edge point is the card's own").toEqual([]);
      }
      await press(page, j, pick("scramble"), "the scramble card", touch);
      // what it chose first, then what it says (a row wired to choose draws itself again, and its line goes with it)
      await j.settingsAtRest();
      s = await row(page);
      expect([s.standing, s.scramble], "the press chooses nothing").toEqual(["true", "false"]);
      await expect.poll(async () => (await row(page)).note, { message: "a press says why" }).toBe(NOTE);
      if (!touch) {
        // THE KEYBOARD: Tab from Answer mode's choice lands on standing; the arrows reach the scramble and never choose it; Space
        // and Enter on it say why; the arrows come back round to standing
        await page.locator('[data-answer-mode] [role="radio"][aria-checked="true"]').focus();
        await page.keyboard.press("Tab");
        expect((await row(page)).focus, "Tab enters the group on the chosen card").toBe("standing");
        await page.evaluate(() => { const n = document.querySelector("[data-plan-start] .ng-set-soon"); if (n) n.textContent = ""; });
        await page.keyboard.press("ArrowDown");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "an arrow reaches the scramble and does not choose it").toEqual(["scramble", "true", "false"]);
        await page.keyboard.press("Space");
        await expect.poll(async () => (await row(page)).note, { message: "Space on it says why" }).toBe(NOTE);
        await page.keyboard.press("Enter");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "Space and Enter choose nothing").toEqual(["scramble", "true", "false"]);
        await page.keyboard.press("ArrowDown");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "the next arrow comes back to standing").toEqual(["standing", "true", "false"]);
        await page.keyboard.press("ArrowUp");
        s = await row(page);
        expect([s.focus, s.standing, s.scramble], "and the other way, the same").toEqual(["scramble", "true", "false"]);
      }
      expect(await spied(page), "no event, no beat, no setting written").toEqual([]);
      const after = await stored(page);
      expect(after.stamps, "no setting's write stamp moved").toEqual(before.stamps);
      expect(Object.keys(after.ls).filter((k) => after.ls[k] !== before.ls[k] && !/^bjj-neural-(sim|session|last)/.test(k)).filter((k) => /plan|start|scramble/i.test(k)),
        "no stored key for the choice").toEqual([]);
      expect(Object.keys(after.ls).filter((k) => !(k in before.ls)), "no new stored key").toEqual([]);
    });
  });
