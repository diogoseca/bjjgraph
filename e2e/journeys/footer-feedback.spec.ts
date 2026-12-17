import { expect, test } from "@playwright/test";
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
 * no backend. The GitHub link is a link always, "GitHub ★"; the star count paints after the star only from a day-cached
 * value or a successful lazy fetch (the harness aborts non-localhost requests, so in test the link must stay "GitHub ★"
 * and NEVER throw — the .catch is load-bearing). The count is asked for when the sidebar opens, never at boot, and once a
 * page (SIDE2: until v1.409.0 when the menu first rendered); the second test pins both. Its mutant, gh-at-boot
 * (tests/artifacts/neural_app_mutants.mjs), asks at boot and is red at "no request before the sidebar opens".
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

test("the GitHub link paints a day-cached star count and reads GitHub ★ without one, asks once a page and only once the sidebar opens, and never throws", async ({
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
  // no cache, fetch aborted by the harness → "GitHub ★", zero page errors
  await j.openFoot();
  await expect(page.locator("[data-gh-chip]"), "the link says where it goes").toHaveText("GitHub ★");
  await expect(page.locator("[data-gh-label]")).toHaveText("★");
  await expect(page.locator("[data-gh-chip]")).toHaveAttribute("aria-label", "GitHub: star the project");
  await expect.poll(() => gh, { message: "the sidebar's first open asked once" }).toBe(1);
  await j.clickByMouse(".ng-explorer-close", "the drawer's own close");
  await j.openFoot();
  await expect(page.locator("[data-gh-chip]")).toHaveText("GitHub ★");
  await page.waitForTimeout(300);
  expect(gh, "a second open the same page asks nothing more").toBe(1);

  // seed the day cache, re-boot: the link paints the count without any network
  await page.evaluate(() => localStorage.setItem("gh-stars", JSON.stringify({ n: 1234, at: Date.now() })));
  await j.boot("/", { preserveStorage: true });
  await j.openFoot();
  await expect(page.locator("[data-gh-label]")).toHaveText("★ 1.2k");
  await expect(page.locator("[data-gh-chip]")).toHaveText("GitHub ★ 1.2k");
  await expect(page.locator("[data-gh-chip]")).toHaveAttribute("href", "https://github.com/diogoseca/bjjgraph");
  expect(gh, "the day's cache: no request at all").toBe(1);

  expect(errors, "the aborted fetch never surfaced as a page error").toHaveLength(0);
});
