import { expect, test, type Page } from "@playwright/test";
import { journey, lateSettingsGlide } from "../dsl";
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk";

/**
 * SETTINGS → NOTIFICATIONS, AND THE TRAINING-DAY EMAIL WHILE IT IS NOT LIVE.
 *
 * History: the email switch shipped inside Flashcards (v1.105.7) and moved, alone, to its own
 * Notifications tab (owner, 2026-08-31: "a notifications tab would do great"). On 12 Nov 2026 the
 * owner answered U139 a: "Hide it while the digest is off." The digest cannot send (its two tables
 * are not in production, supabase/schema.sql's header), so turning the switch on sent nothing and
 * only started recording a day log. `NG_DIGEST_LIVE` (neural/src/app.src.jsx) is false, and while it
 * is false `openSettings` decides, once per opening:
 *
 *  1. Signed in with the setting off: no Notifications tab and no row. A link to it (and the arrow
 *     keys) never land on it; the link opens the first tab. Nothing stored changes: opening Settings
 *     and pressing every tab writes no `emailDigest`, locally or to the account.
 *  2. Signed in with the setting STORED ON (seeded in the account's cloud blob, the real case): the
 *     tab and the row stay, so the account can turn it off; the row says no email is being sent yet.
 *     Off stores false (the key the digest worker reads), the row stays for the rest of this opening,
 *     and the tab is gone from the next opening on. Pressed by mouse at 1440 and by a real touch tap
 *     at 390.
 *  3. Signed out (DIGEST2, the orchestrator's correction of his own brief): no tab either. The guest's
 *     line, "Sign in … to turn it on", would send them to sign in for a switch that is not there; a link
 *     to the tab opens the first one. The tab shows for exactly one case: an account with it stored on.
 *  4. Flipped (the constant true, served by rewriting the built bundle): v1.259.1's Settings. Eight
 *     tabs (Account, second, since v1.409.0, SIDE2) for a signed-in player with the setting off, the row without the not-sent sentence, and On
 *     stores true. The rewrite must match exactly once, or the test fails naming it.
 *  5. NOTIF284: the flipped case again with the Email press's glide held back 300 ms (a slow runner's late start, made certain):
 *     `j.settingsAtRest()` waits for the press's glide, and On is pressed where it rests (its mutants are above the test).
 *
 * The same rules over the real app and Settings code, without a browser, are in
 * tests/settings_presentation.test.mjs (the U139 a and "flipped" tests), including a check that the
 * flipped row's words are v1.259.1's to the letter.
 *
 * @curated (CURATED36: the deploy gate is near its ceiling) is on two tests only, the ones that guard what
 * must never reach the preview broken: an account with it off has nothing written, and an account with
 * it on can turn it off. The rest run in the PR's e2e-full.
 *
 * MUTANTS (v1.261.1, DIGEST1 and DIGEST2; the table and the exact rows are in docs/Changelog-Archive.md): 13 of 13
 * killed here on the served bundle (the tab always drawn, the stored setting ignored, no deep-link
 * fallback, the keys walking the full list, the sentence missing or shown when live, the per-opening
 * choice never resetting or made on every render, opening Settings writing the key, a guest keeping the
 * tab, a guest with it stored on seeing it, the flag ignored, u60-notifications-lost), with a green
 * control. Non-kills: none.
 *
 * NOT covered here: anything about sending (the worker's own tests), the cloud merge of the setting
 * across devices (per-key LWW, unchanged), and the visual placement of the "Beta" badge.
 */

const SETTINGS_TABS = '[role="tablist"][data-settings-tabs] [role="tab"]';
const ROW = "[data-digest-setting]";
const OFF = "[data-digest-setting] button:nth-of-type(2)";
const ON = "[data-digest-setting] button:nth-of-type(1)";
// SET1 (v1.295.3): Settings is one page of groups (since SETH2 A, v1.298.2, General first: General, Practice, Rolling, Articles,
// Your odds, Email, Keyboard); the ids are the tabs' were, so "notifications" is the Email group and "modifiers" Your odds. At 390 the list is a row of chips wider than
// the phone, so a chip off the row is brought in by a real horizontal wheel over the row before it is tapped.
async function bringChip(page: Page, id: string) {
  const at = () =>
    page.evaluate((i) => {
      const row = document.querySelector('[role="tablist"][data-settings-tabs]')!.getBoundingClientRect();
      const c = document.querySelector(`[data-settings-tab="${i}"]`)!.getBoundingClientRect();
      return { l: row.left, r: row.right, t: row.top, b: row.bottom, cl: c.left, cr: c.right };
    }, id);
  const p = await at();
  if (p.cl >= p.l && p.cr <= p.r) return;
  await page.mouse.move((p.l + p.r) / 2, (p.t + p.b) / 2);
  await page.mouse.wheel(p.cl < p.l ? -800 : 800, 0);
  await expect.poll(async () => { const q = await at(); return q.cl >= q.l - 0.5 && q.cr <= q.r + 0.5; }, { message: `the ${id} chip scrolled into the row` }).toBe(true);
}
const UNSENT = "No email is being sent yet.";
// v1.259.1's own words for the row, for the flipped test's "to the letter".
const V1259_ROW =
  "After a day you reviewed something: your techniques, your Game Knowledge, your streak — mailed to player@example.com.";

const tabIds = (page: Page) =>
  page.locator(SETTINGS_TABS).evaluateAll((els) => els.map((e) => e.getAttribute("data-settings-tab")));
/** The selected tab's id, or null when none is (read at once, so a missing selection is a red, not a wait). */
const selected = (page: Page) =>
  page.evaluate(() => {
    const t = document.querySelector('[role="tablist"][data-settings-tabs] [role="tab"][aria-selected="true"]');
    return t ? t.getAttribute("data-settings-tab") : null;
  });
const stored = (page: Page) =>
  page.evaluate(() => {
    const a = (window as any).__neural;
    return { value: (a.settings || {}).emailDigest, at: (a._settingsAt || {}).emailDigest };
  });
/** Every write the account received, reduced to what it said about the switch. */
const cloudWrites = (page: Page) =>
  page.evaluate(() =>
    (window as any).__authOwnerFixture.snapshot().writes.map((w: any) => (w.neural && w.neural.settings ? w.neural.settings.emailDigest : undefined)),
  );

async function bootSignedIn(page: Page, id: string, cloudSetting?: boolean, before?: (page: Page) => Promise<void>) {
  const j = journey(page);
  await j.boot("/", {
    beforeNavigate: async (p) => {
      await beforeNeuralAuthNavigate(p);
      if (before) await before(p);
    },
  });
  await waitNeuralAuthOwner(page, null);
  if (cloudSetting !== undefined)
    await page.evaluate(
      ([id, on]) =>
        (window as any).__authOwnerFixture.seedCloud(id, { v: 2, settings: { emailDigest: on }, settingsAt: { emailDigest: 1000 }, updatedAt: 1000 }),
      [id, cloudSetting] as [string, boolean],
    );
  await signInNeuralAuthSDK(page, id, { email: "player@example.com", name: "Player" });
  await j.land("Mount Top");
  return j;
}

/** Settings the way a player opens it: the cog at the sidebar's foot, by mouse (SIDE2, v1.409.0; the badge's menu until then). Settings is a
 *  deferred chunk, so nothing is read until its tab row is drawn. */
async function openSettingsFromMenu(page: Page, j: ReturnType<typeof journey>, what = "the cog") {
  await j.openSettings(undefined, what);
  await expect(page.locator('[role="tablist"][data-settings-tabs]')).toBeVisible();
}

/** Esc closes Settings (the modal is hidden, its last render stays in the DOM until the next one). */
async function closeSettings(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.locator('[role="tablist"][data-settings-tabs]')).toBeHidden();
}

/**
 * A REAL TOUCH TAP at the centre of the part of `sel` that is on screen and inside `within` (a tab
 * can sit half under the row's fade at 390). The point is proven to be the target's own first, so a
 * tap that would miss fails here instead of proving nothing.
 */
async function tap(page: Page, sel: string, what: string, within?: string) {
  const p = await page.evaluate(
    ([sel, within]) => {
      const el = document.querySelector(sel as string);
      if (!el) return { ok: false, x: 0, y: 0, why: "no element matches" };
      const r = el.getBoundingClientRect();
      let l = Math.max(r.left, 0), rt = Math.min(r.right, innerWidth), t = Math.max(r.top, 0), b = Math.min(r.bottom, innerHeight);
      if (within) {
        const w = document.querySelector(within as string)!.getBoundingClientRect();
        l = Math.max(l, w.left); rt = Math.min(rt, w.right); t = Math.max(t, w.top); b = Math.min(b, w.bottom);
      }
      if (rt - l < 4 || b - t < 4) return { ok: false, x: 0, y: 0, why: `only ${(rt - l).toFixed(1)}x${(b - t).toFixed(1)}px of it is on screen` };
      const x = (l + rt) / 2, y = (t + b) / 2, top = document.elementFromPoint(x, y);
      return { ok: !!top && (top === el || el.contains(top)), x, y, why: top ? top.outerHTML.slice(0, 120) : "nothing" };
    },
    [sel, within || ""],
  );
  expect(p.ok, `${what}: a touch at its visible centre lands on it (${p.why})`).toBe(true);
  await page.touchscreen.tap(p.x, p.y);
}

test("U139 a: signed in with the email off, Settings has no Notifications tab and nothing is written @curated", async ({ page }) => {
  const j = await bootSignedIn(page, "digest-off-user");
  expect(await stored(page), "a fresh account has never stored the switch").toEqual({ value: undefined, at: undefined });
  await openSettingsFromMenu(page, j);

  expect(await tabIds(page), "seven groups: Email is not drawn").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "shortcuts"]);
  await expect(page.locator("#ng-stab-notifications")).toHaveCount(0);
  await expect(page.locator(ROW)).toHaveCount(0);
  // every drawn group, pressed by mouse: none of them carries the switch
  for (const t of ["account", "flashcards", "rolling", "reading", "modifiers", "shortcuts", "app"]) {
    await j.clickByMouse(`#ng-stab-${t}`, t);
    expect(await selected(page)).toBe(t);
    await expect(page.locator(ROW), t).toHaveCount(0);
  }
  // the arrow keys walk the seven drawn groups: Your odds → Keyboard, never the hidden one
  await j.clickByMouse("#ng-stab-modifiers", "Modifiers");
  await page.keyboard.press("ArrowRight");
  expect(await selected(page), "ArrowRight from Modifiers skips the hidden tab").toBe("shortcuts");
  await page.keyboard.press("ArrowRight");
  expect(await selected(page), "and wraps over seven").toBe("app");
  await closeSettings(page);

  // a link to the hidden tab opens the first tab, with its own panel
  await page.evaluate(() => (window as any).__neural.openSettings("notifications"));
  await expect(page.locator('[role="tablist"][data-settings-tabs]')).toBeVisible();
  expect(await selected(page)).toBe("app");
  await expect(page.locator('[role="tabpanel"]')).toHaveAttribute("aria-labelledby", "ng-stab-app");
  await expect(page.locator(ROW)).toHaveCount(0);
  await expect(page.locator("[data-notif-signedout]")).toHaveCount(0);
  await closeSettings(page);

  // NOTHING STORED CHANGES: no key, no timestamp, and no write to the account ever named it
  await page.evaluate(() => (window as any).__neural._flushSave());
  expect(await stored(page)).toEqual({ value: undefined, at: undefined });
  expect((await cloudWrites(page)).filter((v: unknown) => v !== undefined), "no account write carries emailDigest").toEqual([]);
});

test("U139 a: an account with the email stored on keeps the tab and row to turn it off, and Off hides them from the next opening @curated", async ({ page }) => {
  const j = await bootSignedIn(page, "digest-on-user", true);
  expect(await stored(page), "the account's stored setting arrived").toMatchObject({ value: true });
  const before = await stored(page);
  await openSettingsFromMenu(page, j);

  expect(await tabIds(page), "eight groups while it is stored on").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "notifications", "shortcuts"]);
  // one page (SET1): the row is drawn, in the Email group and nowhere else
  await expect(page.locator(`[data-settings-group="notifications"] ${ROW}`), "the switch is in the Email group").toHaveCount(1);
  await expect(page.locator(ROW)).toHaveCount(1);
  await j.clickByMouse("#ng-stab-notifications", "Notifications");
  await j.settingsAtRest(); // SET1: the press glides the one page to the Email group
  await expect(page.locator(ROW)).toBeVisible();
  await expect(page.locator(ROW)).toContainText("mailed to player@example.com.");
  await expect(page.locator(ROW), "the row says no email is sent yet").toContainText(UNSENT);
  expect(await stored(page), "opening and choosing the tab write nothing").toEqual(before);
  expect((await cloudWrites(page)).filter((v: unknown) => v === false), "no write turned it off for the player").toEqual([]);

  await expect(page.locator(OFF)).toHaveText("Off");
  await j.clickByMouse(OFF, "Off");
  expect((await stored(page)).value, "Off stores false under the key the worker reads").toBe(false);
  await expect(page.locator(ROW), "the row stays for the rest of this opening").toBeVisible();
  expect(await tabIds(page)).toContain("notifications");
  await closeSettings(page);

  await openSettingsFromMenu(page, j);
  expect(await tabIds(page), "reopened: the tab is gone").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "shortcuts"]);
  await expect(page.locator(ROW)).toHaveCount(0);
});

test.describe("at 390, by touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("U139 a: a phone with the email stored on taps Notifications and Off; the next opening has no tab", async ({ page }) => {
    const j = await bootSignedIn(page, "digest-on-phone", true);
    await openSettingsFromMenu(page, j);
    expect(await tabIds(page)).toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "notifications", "shortcuts"]);
    await bringChip(page, "notifications");
    await tap(page, "#ng-stab-notifications", "the Email chip", '[role="tablist"][data-settings-tabs]');
    await expect.poll(() => selected(page)).toBe("notifications");
    await j.settingsAtRest();
    await expect(page.locator(ROW)).toBeVisible();
    await expect(page.locator(ROW)).toContainText(UNSENT);
    await expect(page.locator(OFF)).toHaveText("Off");
    await tap(page, OFF, "Off");
    await expect.poll(async () => (await stored(page)).value, { message: "the tap stored false" }).toBe(false);
    await expect(page.locator(ROW)).toBeVisible();
    await closeSettings(page);
    await openSettingsFromMenu(page, j);
    expect(await tabIds(page), "reopened on the phone: no tab").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "shortcuts"]);
  });

  test("U139 a: a phone signed in with the email off sees seven groups and no switch", async ({ page }) => {
    const j = await bootSignedIn(page, "digest-off-phone");
    await openSettingsFromMenu(page, j);
    expect(await tabIds(page)).toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "shortcuts"]);
    await bringChip(page, "modifiers");
    await tap(page, "#ng-stab-modifiers", "the Your odds chip", '[role="tablist"][data-settings-tabs]');
    await expect.poll(() => selected(page)).toBe("modifiers");
    await expect(page.locator(ROW)).toHaveCount(0);
  });
});

test("U139 a: a guest has no Notifications tab, and a link to it opens the first tab", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  await openSettingsFromMenu(page, j, "the guest's cog");
  expect(await tabIds(page), "a guest sees seven groups while the email is not live").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "shortcuts"]);
  await expect(page.locator("#ng-stab-notifications")).toHaveCount(0);
  // the arrow keys walk the seven drawn groups
  await j.clickByMouse("#ng-stab-modifiers", "Modifiers");
  await page.keyboard.press("ArrowRight");
  expect(await selected(page), "ArrowRight from Modifiers skips the hidden tab").toBe("shortcuts");
  await closeSettings(page);
  // a link to the hidden tab opens the first tab, and no line sends the guest to sign in for a switch
  await page.evaluate(() => (window as any).__neural.openSettings("notifications"));
  await expect(page.locator('[role="tablist"][data-settings-tabs]')).toBeVisible();
  expect(await selected(page), "the link opens the first tab").toBe("app");
  await expect(page.locator('[role="tabpanel"]')).toHaveAttribute("aria-labelledby", "ng-stab-app");
  await expect(page.locator("[data-notif-signedout]")).toHaveCount(0);
  await expect(page.locator(ROW)).toHaveCount(0);
});

test("U139 a: a guest whose device stored the switch on gets no tab either", async ({ page }) => {
  const j = journey(page);
  await j.boot("/", { initialState: { v: 2, settings: { emailDigest: true }, settingsAt: {} } });
  await j.land("Mount Top");
  expect((await stored(page)).value, "this device stored it on").toBe(true);
  await openSettingsFromMenu(page, j, "the guest's cog");
  expect(await tabIds(page), "still seven groups: only an account sees the switch").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "shortcuts"]);
  expect((await stored(page)).value, "and nothing stored changes").toBe(true);
});

/** Serve this build's own bundle with the one constant flipped. The pattern is the minified `NG_DIGEST_LIVE = false` that follows
 *  the tab list; it must match exactly once (each serving's count is pushed to `swaps`, and the tests assert [1]), or a test is about
 *  the shipped constant and would pass on nothing. */
async function serveDigestLive(p: Page, swaps: number[]) {
  await p.route(/\/app\/neural\.js(?:\?|$)/, async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    const re = /(\["shortcuts","Keyboard"\]\],)([\w$]+)=!1([,;])/g;
    const n = (body.match(re) || []).length;
    swaps.push(n);
    await route.fulfill({ response: res, body: n === 1 ? body.replace(re, "$1$2=!0$3") : body });
  });
}

test("flipped: with NG_DIGEST_LIVE true, a signed-in player's Settings are v1.259.1's", async ({ page }) => {
  const swaps: number[] = [];
  const j = await bootSignedIn(page, "digest-live-user", undefined, (p) => serveDigestLive(p, swaps));
  expect(swaps, "the bundle was served once, with the constant flipped exactly once").toEqual([1]);
  await openSettingsFromMenu(page, j);
  expect(await tabIds(page), "eight groups, setting off").toEqual(["app", "account", "flashcards", "rolling", "reading", "modifiers", "notifications", "shortcuts"]);
  await j.clickByMouse("#ng-stab-notifications", "Notifications");
  await j.settingsAtRest();
  await expect(page.locator(ROW)).toBeVisible();
  const sub = await page.locator(ROW).evaluate((el) => (el.firstElementChild!.children[1] as HTMLElement).textContent);
  expect(sub, "the row's words are v1.259.1's, with no not-sent sentence").toBe(V1259_ROW);
  await expect(page.locator(ON)).toHaveText("On");
  await j.clickByMouse(ON, "On");
  expect((await stored(page)).value, "On stores true under the key the worker reads").toBe(true);
});

// NOTIF284 (16 Dec 2026): the test above went red once on e2e-full's slow shard 3 (39.2 min against ~20): "On is reachable by mouse
// where it sits: centre (995,4015) is OUTSIDE the 1440x900 viewport". The Email press's glide had not started when
// `j.settingsAtRest()`'s 150 ms stillness window passed (its first movement comes 98-134 ms after the press here), and 4015 is where
// On sits with the panel unmoved. The app was right (it glides and arrives); the wait now holds a pending press first
// (`settingsGlideDone`, e2e/dsl.ts). This test makes that slow start certain: the press's glide is held back 300 ms
// (`lateSettingsGlide`) and On must still be pressed where it rests. MUTANTS, each alone, against a green run (the PR has the runs):
// `settingsGlideDone` made a no-op (the old wait) -> red at "On is reachable by mouse where it sits: centre (995,4015) is OUTSIDE the
// 1440x900 viewport", CI's own message; the app's `_settingsHold` renamed (settings-ui.src.js; the wait then reads nothing) -> the
// same red; the app's press never gliding -> the test above red at that same On message (the wait does not hide an app fault), and
// this one red earlier, at "the press's own glide was the one held back, once" (nothing glided, so nothing was held).
test("NOTIF284: flipped, with the Email press's glide starting 300 ms late, On is still pressed where it rests", async ({ page }) => {
  const swaps: number[] = [];
  const j = await bootSignedIn(page, "digest-late-glide", undefined, async (p) => {
    await serveDigestLive(p, swaps);
    await lateSettingsGlide(p);
  });
  expect(swaps, "the bundle was served once, with the constant flipped exactly once").toEqual([1]);
  await openSettingsFromMenu(page, j);
  await page.evaluate(() => { (window as any).__lateGlideMs = 300; });
  await j.clickByMouse("#ng-stab-notifications", "Notifications");
  await j.settingsAtRest();
  expect(await page.evaluate(() => (window as any).__lateGlides), "the press's own glide was the one held back, once").toBe(1);
  await j.clickByMouse(ON, "On");
  expect((await stored(page)).value, "On stores true").toBe(true);
});
