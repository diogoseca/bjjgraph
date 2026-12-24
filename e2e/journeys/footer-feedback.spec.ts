import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { journey } from "../dsl";

/**
 * THE MERGED FEEDBACK ROW, ON THE SIDEBAR'S LAST LINE (SIDE2, v1.409.0, the owner's 17 Dec: "the terms, privacy, stars, and
 * feedback should be a final line under the user card"; the badge's menu held it from v1.242.0, U67 a, until then; originally
 * v1.105.5, owner): "Requesting a missing technique or
 * reporting an issue should be done using post hoc [PostHog]. It should not be done using
 * GitHub. But there could be a GitHub icon in there... how many stars that project has."
 *
 * The modal's context checkbox is also pinned for LAYOUT here (see the block in the test): it
 * portals outside `.page article`, so a bare global checkbox rule in the Quartz stylesheet used
 * to drag it 22.4px left of its own label.
 *
 * Submit is a plain `track()` capture with the text as a property — PostHog-native collection,
 * no backend. The GitHub link is a link always, "★", named and titled GitHub (the word itself until v1.420.0); the star count paints after the star only from a day-cached
 * value or a successful lazy fetch (the harness aborts non-localhost requests, so in test the link must stay "★"
 * and NEVER throw — the .catch is load-bearing). The count is asked for when the sidebar opens, never before the person's
 * first press on the page, and once a page (SIDE2: until v1.409.0 when the menu first rendered); the second test pins the
 * sidebar's open and the once a page, the third the first press, the last what a press is (mutants first-press, first-press-ask,
 * first-press-shut, press-trusted, press-click and press-drag, tests/artifacts/neural_app_mutants.mjs). gh-at-boot (a call at
 * boot) is retired: with the wait, a call at boot asks nothing (equivalent at boot only: first-press-shut is the same drop of
 * the sidebar's condition at a later press).
 */

test("one Feedback row is reachable on every tab, and both kinds reach PostHog @curated", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  // stub capture the way systems-surface does — events land in a readable array
  await page.evaluate(() => {
    (window as any).__phEvents = [];
    (window as any).posthog = { capture: (e: string, p: any) => (window as any).__phEvents.push({ e, p }) };
  });
  await page.evaluate(() => (window as any).__neural.openPane("explore"));
  await page.waitForTimeout(400);

  // v1.242.0: the pane foot's links moved into the badge's menu (owner U46 b); v1.409.0 (SIDE2): onto the last line under
  // the card, in view on every view of the drawer that shows the foot
  for (const tab of ["explore", "challenges", "history"]) {
    await page.evaluate((t) => (window as any).__neural.openPane(t), tab);
    await j.openFoot();
    await expect(page.locator('[data-last="feedback"]'), `row from ${tab}`).toBeVisible();
    await expect(page.locator("[data-gh-chip]"), `link from ${tab}`).toBeVisible();
  }

  // request a technique: modal, typed text, send → ONE capture with the text + context node
  await j.pressLast("feedback", "the Feedback entry");
  await page.waitForTimeout(300);
  const ta = page.locator("[data-feedback-text]");
  await expect(ta).toBeVisible();

  // THE CONTEXT CHECKBOX SITS IN THE MODAL'S OWN COLUMN (v1.146.1, owner: "the checkbox is too
  // much to the left ... not properly aligned"). The modal PORTALS to the app root, so it wears
  // the Quartz stylesheet, whose `input[type="checkbox"]` rule carried `margin-inline-start:
  // -1.4rem` to hang a MARKDOWN TASK-LIST checkbox in its list gutter. Measured on the shipped
  // build: the box drew at x=418.6 against a label at x=441 and a card padding edge at x=421 —
  // 22.4px left of its own label and outside the card. Fixed in base.scss (the rule is scoped to
  // `.page article`) plus `margin:0;flex:none` stated inline, since the app cannot opt out of a
  // host global. Assert the DIFFERENTIAL against the controls that were always right: the
  // textarea above and the Send button below. Kills a re-widened margin from either side.
  const align = await page.evaluate(() => {
    const cb = document.querySelector("[data-feedback-ctx]") as HTMLElement | null;
    if (!cb) return null;
    const send = document.querySelector("[data-feedback-send]") as HTMLElement;
    const text = document.querySelector("[data-feedback-text]") as HTMLElement;
    const card = cb.closest(".ng-modal")!.firstElementChild as HTMLElement;
    const r = (e: HTMLElement) => e.getBoundingClientRect();
    return {
      cbLeft: r(cb).left,
      labelLeft: r(cb.closest("label") as HTMLElement).left,
      textLeft: r(text).left,
      sendLeft: r(send).left,
      cardLeft: r(card).left,
    };
  });
  expect(align, "the context checkbox renders when a state is current").not.toBeNull();
  // the column: textarea and Send agree, and the checkbox joins them
  expect(Math.abs(align!.textLeft - align!.sendLeft), "textarea and Send share a left edge").toBeLessThanOrEqual(1);
  expect(Math.abs(align!.cbLeft - align!.textLeft), "the checkbox shares that left edge").toBeLessThanOrEqual(1);
  // and it can never hang out of its own label or off the card
  expect(align!.cbLeft, "not left of its own label").toBeGreaterThanOrEqual(align!.labelLeft - 0.5);
  expect(align!.cbLeft, "inside the card").toBeGreaterThan(align!.cardLeft);

  // The fix has two halves and the inline `margin:0` above MASKS the other one — verified by
  // mutation: un-scoping the base.scss rule leaves every assertion above green. So gate the
  // stylesheet directly, with a control element mounted where the app mounts (outside
  // `.page article`): the markdown task-list gutter pull must not reach it. Kills that mutant.
  const strayMargin = await page.evaluate(() => {
    const probe = document.createElement("input");
    probe.type = "checkbox";
    document.body.appendChild(probe);
    const m = getComputedStyle(probe).marginInlineStart;
    probe.remove();
    return parseFloat(m);
  });
  expect(strayMargin, "Quartz's task-list gutter pull does not reach a checkbox outside .page article").toBeGreaterThanOrEqual(0);
  await j.clickByMouse("[data-feedback-text]", "the technique textarea");
  await page.keyboard.type("Imanari roll entry to saddle from combat base");
  await j.clickByMouse("[data-feedback-technique]", "mark this as a technique request");
  await j.clickByMouse("[data-feedback-send]", "send the technique request");
  await page.waitForTimeout(200);

  const ev = await page.evaluate(() => (window as any).__phEvents);
  const mine = ev.filter((x: any) => x.e === "neural_technique_requested");
  expect(mine, "exactly one capture").toHaveLength(1);
  expect(mine[0].p.text).toBe("Imanari roll entry to saddle from combat base");
  expect(mine[0].p.node, "the context node rode along").toBeTruthy();
  await expect(page.locator(".ng-modal"), "Send closes the modal").toBeHidden();

  // report an issue: the OTHER event name, and an empty send goes nowhere
  await j.pressLast("feedback", "the same Feedback entry");
  await page.waitForTimeout(300);
  await j.clickByMouse("[data-feedback-send]", "empty Send must not capture");
  await j.clickByMouse("[data-feedback-text]", "the issue textarea");
  await page.keyboard.type("The escape tray overlapped the card");
  await j.clickByMouse("[data-feedback-send]", "send the issue report");
  await page.waitForTimeout(200);
  const ev2 = await page.evaluate(() => (window as any).__phEvents);
  const issues = ev2.filter((x: any) => x.e === "neural_issue_reported");
  expect(issues, "one report, the empty send captured nothing").toHaveLength(1);
  expect(issues[0].p.text).toContain("escape tray");
});

test("the GitHub link paints a day-cached star count and reads ★ without one, GitHub its name and tooltip, asks once a page and only once the sidebar opens, and never throws", async ({
  page,
}) => {
  const j = journey(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let gh = 0;
  page.on("request", (r) => { if (r.url().startsWith("https://api.github.com/")) gh++; });

  await j.boot("/");
  await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded);
  await page.waitForTimeout(1500);   // boot's own idle work has run
  expect(gh, "no request before the sidebar opens").toBe(0);
  // no cache, fetch aborted by the harness → "★", zero page errors
  await j.openFoot();
  await expect(page.locator("[data-gh-chip]"), "the star alone").toHaveText("★");
  await expect(page.locator("[data-gh-chip]"), "a pointer resting on it reads where it goes").toHaveAttribute("title", "GitHub");
  await expect(page.locator("[data-gh-label]")).toHaveText("★");
  await expect(page.locator("[data-gh-chip]")).toHaveAttribute("aria-label", "GitHub: star the project");
  await expect.poll(() => gh, { message: "the sidebar's first open asked once" }).toBe(1);
  await j.clickByMouse(".ng-explorer-close", "the drawer's own close");
  await j.openFoot();
  await expect(page.locator("[data-gh-chip]")).toHaveText("★");
  await page.waitForTimeout(300);
  expect(gh, "a second open the same page asks nothing more").toBe(1);

  // seed the day cache, re-boot: the link paints the count without any network
  await page.evaluate(() => localStorage.setItem("gh-stars", JSON.stringify({ n: 1234, at: Date.now() })));
  await j.boot("/", { preserveStorage: true });
  await j.openFoot();
  await expect(page.locator("[data-gh-label]")).toHaveText("★ 1.2k");
  await expect(page.locator("[data-gh-chip]")).toHaveText("★ 1.2k");
  await expect(page.locator("[data-gh-chip]")).toHaveAttribute("href", "https://github.com/diogoseca/bjjgraph");
  await expect(page.locator("[data-gh-chip]"), "a screen reader hears the count it shows").toHaveAttribute("aria-label", "GitHub: star the project (1,234 stars)");
  expect(gh, "the day's cache: no request at all").toBe(1);

  expect(errors, "the aborted fetch never surfaced as a page error").toHaveLength(0);
});

/** a press on a blank of the open sidebar: a point in the drawer that reaches no control (nothing there opens, toggles or drags) */
const blankOfSidebar = (page: Page) => page.evaluate(() => {
  const d = (window as any).__neural.drillRef.current as HTMLElement, r = d.getBoundingClientRect()
  const live = (e: Element | null) => { for (let x = e; x && x !== d; x = x.parentElement) if (getComputedStyle(x).cursor === "pointer" || x.matches("button,a,input,select,textarea,label,summary,[role],[tabindex],[draggable=true]")) return true; return false }
  for (let y = r.top + 8; y < r.bottom - 8; y += 6) for (let x = r.left + 8; x < r.right - 8; x += 6) {
    const e = document.elementFromPoint(x, y)
    if (e && d.contains(e) && e !== d && !live(e)) return { x, y, what: e.className || e.tagName }
  }
  return null
})

/**
 * NO REQUEST FOR THE STAR COUNT BEFORE THE PERSON'S FIRST PRESS ON THE PAGE (the rule production holds). Boot itself opens the
 * sidebar on a category page (`_seedPageFromUrl`: /Positions, /Transitions, /Submissions, /Systems, /Principles, /Learning) and on
 * a desktop share-link arrival, and an open sidebar asks for the count (`applyDeckVisibility`, `_refreshGhChip`); v1.409.0's first
 * cut asked right there, a request to another origin from a visitor who had touched nothing. The request now waits for the first
 * press on the page, an activation (a trusted click, `_firstPress`): until then a stored count paints at once and otherwise the link reads
 * "★"; the first press, the sidebar up, asks, once a page. Each arrival here follows a page the test pressed on: the
 * browser's own record of a press (`navigator.userActivation`) carries over such a navigation, so it cannot stand for this rule.
 * A hover and a scroll are no press. MUTANT (by hand, on the served bundle; the archive's v1.409.0): first-press, the wait taken
 * out, red here at "/Positions: no request before a press".
 */
test("the star count waits for the first press: no request at boot on /, on a category page boot opens the sidebar on, or on a desktop share-link arrival; one after the first press, still one after a close and a reopen", async ({ page }) => {
  test.setTimeout(150_000);
  const j = journey(page);
  let gh = 0;
  page.on("request", (r) => { if (r.url().startsWith("https://api.github.com/")) gh++; });
  const idle = async () => {
    await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded && !!(window as any).__neural?.nodes?.length);
    await page.waitForTimeout(1500);   // boot's own idle work has run
  };
  const shown = () => page.evaluate(() => !!(window as any).__neural.deckShown);
  const firstPress = async (where: string) => {
    const at = await blankOfSidebar(page);
    expect(at, `${where}: premise, a blank of the open sidebar to press`).not.toBeNull();
    await page.mouse.click(at!.x, at!.y);
    await expect.poll(() => gh, { message: `${where}: the first press, the sidebar up, asks once` }).toBe(1);
    expect(await shown(), `${where}: the press on the blank did nothing else`).toBe(true);
  };
  const reopen = async (where: string) => {
    await j.clickByMouse(".ng-explorer-close", "the drawer's own close");
    await j.openFoot();
    await page.waitForTimeout(300);
    expect(gh, `${where}: a close and a reopen ask nothing more`).toBe(1);
  };

  // "/": the sidebar shut at boot; the press that opens it is the first press, and asks
  await j.boot("/");
  await idle();
  expect.soft(gh, "/: no request before a press").toBe(0);
  const code = await page.evaluate(() => {   // a list to share, made by script: no press
    const a = (window as any).__neural, id = a.newList("Class notes");
    for (const n of a.nodes.filter((x: any) => x.rep && typeof x.o === "number" && x.ty === "transitions").slice(0, 3)) a.addToList(n.id, id);
    return a.listShareCode(id) as string;
  });
  await j.openFoot();
  await expect.poll(() => gh, { message: "/: the first press, opening the sidebar, asks once" }).toBe(1);
  await reopen("/");

  // a category page: boot opens the sidebar; a hover and a scroll over it ask nothing; the first press does
  gh = 0;
  await j.boot("/Positions");
  await idle();
  expect(await shown(), "premise: boot opened the sidebar on a category page").toBe(true);
  expect.soft(gh, "/Positions: no request before a press").toBe(0);
  const box = (await page.evaluate(() => { const r = (window as any).__neural.drillRef.current.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  await page.mouse.move(box.x, box.y);
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(400);
  expect.soft(gh, "/Positions: a hover and a scroll over the open sidebar ask nothing").toBe(0);
  await firstPress("/Positions");
  await reopen("/Positions");

  // a desktop share-link arrival (the production /l/<code> rewrite, emulated with the built shell, share-lists.spec.ts)
  gh = 0;
  const shell = readFileSync(resolve(__dirname, "../../source/public/l.html"));
  await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }));
  await j.boot(`/l/${code}`);
  await idle();
  expect(await shown(), "premise: the arrival opened the sidebar").toBe(true);
  expect.soft(gh, "a share-link arrival: no request before a press").toBe(0);
  await firstPress("a share-link arrival");
});

/**
 * WHAT A PRESS IS (the orchestrator's round 2 on PR #554): THE FIRST PRESS IS AN ACTIVATION, a tap, a mouse click, a keyboard or
 * assistive activation of a control. A scroll, a pan, a scroll key and a lone modifier are not presses, and nor is a script's click.
 * The app reads a trusted `click` on the window (`_firstPress`): a pan the browser takes ends in no click, a key's activation of a
 * control is a click with no pointer, and a mouse that drags still ends in one, so a click a pointer made counts only under the
 * map's own tap travel (5 px). On /Positions (boot opened the sidebar), at 390x631 by touch and 1440x900 by mouse: a pan of the
 * list (and at 1440 a wheel and a drag of the map), Space, PageDown, ArrowDown, a lone Control and a script's click ask nothing; a
 * tap on a control asks; a Tab and an Enter with no pointer at all ask. On "/" (the sidebar shut) a tap on the bare map is a press
 * and asks nothing; opening the sidebar then asks. Red on 3dbf275db (a finger or a key down counted). MUTANTS (runner):
 * press-trusted (no `isTrusted`), press-click (the click listener gone), press-drag (no travel limit), first-press-shut (the
 * sidebar's condition gone at the press).
 */
const pressSpot = (page: Page, sel: string) => page.evaluate((s) => {
  const el = [...document.querySelectorAll(s)].find((e) => (e as HTMLElement).getClientRects().length) as HTMLElement | undefined
  if (!el) return null
  el.scrollIntoView({ block: "nearest" })
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
  return top && (top === el || el.contains(top)) ? { x, y } : null
}, sel)
/** the list's own scroller under the sidebar's middle, and where it stands */
const listTop = (page: Page) => page.evaluate(() => {
  const d = (window as any).__neural.drillRef.current as HTMLElement, r = d.getBoundingClientRect()
  for (let e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) as HTMLElement | null; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e.scrollTop
    if (e === d) break
  }
  return null
})
for (const [label, viewport, touch] of [["390x631 by touch", { width: 390, height: 631 }, true], ["1440x900 by mouse", { width: 1440, height: 900 }, false]] as const) {
  test.describe(`what a press is, ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`the first press is an activation: a pan, a scroll key, a lone modifier and a script's click ask nothing; a tap on a control asks, and so does Enter with no pointer; on "/" a tap on the map asks nothing until the sidebar opens (${label})`, async ({ page }) => {
      test.setTimeout(180_000)
      const j = journey(page)
      let gh = 0
      page.on("request", (r) => { if (r.url().startsWith("https://api.github.com/")) gh++ })
      const settle = async () => {
        await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded && !!(window as any).__neural?.nodes?.length)
        await page.waitForTimeout(1500)
      }
      const pressed = () => page.evaluate(() => !!(window as any).__neural._pressed)
      const none = async (what: string) => {
        await page.waitForTimeout(400)
        expect.soft(gh, `${what}: no request`).toBe(0)
        expect.soft(await pressed(), `${what}: no press`).toBe(false)
      }
      const tap = async (x: number, y: number) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y) }

      // 1. what is no press, then a tap on a control
      await j.boot("/Positions")
      await settle()
      expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "premise: boot opened the sidebar").toBe(true)
      await none("boot")
      const d = await page.evaluate(() => { const r = (window as any).__neural.drillRef.current.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
      const top0 = await listTop(page)
      expect(top0, "premise: the list scrolls").not.toBeNull()
      if (touch) {
        const cdp = await page.context().newCDPSession(page)
        const t = (type: string, y?: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: d.x, y }] })
        await t("touchStart", d.y + 120)
        for (let i = 1; i <= 12; i++) { await t("touchMove", d.y + 120 - i * 20); await page.waitForTimeout(16) }
        await page.waitForTimeout(150)
        await t("touchEnd")
        await cdp.detach()
      } else {
        await page.mouse.move(d.x, d.y)
        await page.mouse.wheel(0, 300)
      }
      await expect.poll(() => listTop(page), { message: "premise: the list moved" }).not.toBe(top0)
      await none(touch ? "a finger's pan of the list" : "a wheel over the list")
      if (!touch) {
        // a drag of the map beside the drawer: the mouse ends it with a click, 120 px from where it went down
        const left = await page.evaluate(() => (window as any).__neural._paneLayout().left)
        const x = left + (1440 - left) * 0.6, y = 450, cx = await page.evaluate(() => (window as any).__neural.cam.cx)
        await page.mouse.move(x, y); await page.mouse.down()
        for (let i = 1; i <= 8; i++) await page.mouse.move(x + i * 15, y, { steps: 1 })
        await page.mouse.up()
        expect(await page.evaluate((c) => (window as any).__neural.cam.cx !== c, cx), "premise: the drag moved the map").toBe(true)
        expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "premise: a drag leaves the drawer open").toBe(true)
        await none("a drag of the map")
      }
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      for (const k of ["Space", "PageDown", "ArrowDown"]) await page.keyboard.press(k)
      await page.keyboard.down("Control"); await page.keyboard.up("Control")
      await none("Space, PageDown, ArrowDown and a lone Control")
      await page.evaluate(() => document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 })))
      await none("a script's click")
      const cog = await pressSpot(page, ".ng-you-cog")
      expect(cog, "premise: the cog, where a press at its centre reaches it").not.toBeNull()
      await tap(cog!.x, cog!.y)
      await expect.poll(() => gh, { message: "a tap on a control, the sidebar up: asks once" }).toBe(1)

      // 2. a Tab and an Enter, no pointer at all
      gh = 0
      await j.boot("/Positions")
      await settle()
      await none("boot, again")
      await page.evaluate(() => (document.querySelector(".ng-you-cog") as HTMLElement).focus())
      await page.keyboard.press("Tab"); await page.keyboard.press("Shift+Tab")
      expect(await page.evaluate(() => !!document.activeElement?.matches(".ng-you-cog")), "premise: a Tab and back, the cog has the focus").toBe(true)
      await none("a Tab and a Shift+Tab")
      await page.keyboard.press("Enter")
      await expect.poll(() => gh, { message: "Enter on the cog, no pointer at all: asks once" }).toBe(1)

      // 3. "/": the sidebar shut, a tap on the bare map is a press that asks nothing; opening the sidebar asks
      gh = 0
      await j.boot("/")
      await settle()
      expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "premise: the sidebar shut on /").toBe(false)
      let spot: { x: number; y: number } | null = null
      for (const [fx, fy] of [[0.5, 0.18], [0.8, 0.25], [0.2, 0.3], [0.85, 0.12], [0.15, 0.15], [0.5, 0.35]]) {
        const x = viewport.width * fx, y = viewport.height * fy
        if (!(await page.evaluate(([x, y]) => document.elementFromPoint(x, y) === (window as any).__neural.canvasRef.current, [x, y]))) continue
        await page.mouse.move(x, y); await page.waitForTimeout(150)
        if (await page.evaluate(() => { const h = (window as any).__neural._hover; return !h || !(h.idx >= 0) })) { spot = { x, y }; break }
      }
      expect(spot, "premise: a spot of the bare map").not.toBeNull()
      await tap(spot!.x, spot!.y)
      await expect.poll(pressed, { message: "premise: a tap on the bare map is a press" }).toBe(true)
      expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "premise: the sidebar still shut").toBe(false)
      await page.waitForTimeout(400)
      expect(gh, "/: a tap on the map, the sidebar shut, asks nothing").toBe(0)
      const logo = await pressSpot(page, ".ng-logo")
      await tap(logo!.x, logo!.y)
      await expect.poll(() => gh, { message: "/: the sidebar opened after that press: asks once" }).toBe(1)
    })
  })
}
