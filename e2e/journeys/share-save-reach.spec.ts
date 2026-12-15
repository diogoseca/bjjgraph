import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { journey } from "../dsl";

/** A RECEIVED CLASS'S SAVE IS UNDER A THUMB THE MOMENT THE CLASS OPENS, ON A SHORT PHONE (GALLERY2, v1.401.1; SCREENS1's
 * finding 1, the gallery rows share-cue and share-already-saved). At 390x631 (a tenth of real phones are that short or
 * shorter) a stranger's 5-technique class opened from "Class ▸" drew Save at y 523-551, under the drawer's two-tier foot
 * (`.ng-acctwrap`, 512-631): 0 px of it could be pressed until the list was scrolled. share-mobile.spec.ts never saw it: it
 * runs at 390x844 and presses Save with `locator.click()`, which scrolls the element into view and dispatches on it (§6.3).
 * The class's actions (Show on graph · Drill these · Save) now sit under its title, above its techniques (`_sharedBlock`).
 *   1. a stranger's 5-technique class: Save inside the drawer's list and above its foot with the list at scroll 0, a
 *      thumb's every point down its centre line on Save, and a tap there saves the class;
 *   2. a 12-technique class, taller than the list's room (its last technique is drawn under the foot): Save still is.
 * Every press is a touch at MEASURED coordinates (the cue, then Save); nothing is scrolled, by the spec or a locator.
 * MUTANTS (v1.401.1; each built into the served bundle, the MDP pin re-hashed, this file run against each under the lock;
 * every one red where named, a neutral control (a pixel more air under the actions row) green, the clean bundle green before
 * and after, all seven served neural.js distinct):
 *   R1 the old order (the actions after every technique) → 1 and 2 at "Save is drawn inside the drawer's list" (1: Save y
 *      523-551, the list ends at 512: the finding, reproduced; fixed, Save is at 378-406)
 *   R2 the actions under the title only for a class of 5 or fewer → 2 at "Save is drawn inside the drawer's list"
 *   R3 Save drawn but not pressable (its own `pointer-events:none`) → 1 and 2 at "a thumb lands on Save" (0 of 13 points)
 *   R4 a tap on Save saves nothing → 1 at "the tap on Save saved the class"
 * NOT COVERED: a recipient who left a long Explore category open (the class sits under it, so they scroll, as for any row
 * there); the wide drawer, which opens by itself at arrival (1440x900 shows the whole class); "Not for me" kept far from Save
 * (share-mobile.spec.ts, "the arrival surface has no thumb trap", at 390x844).
 */

type W = any;
test.use({ viewport: { width: 390, height: 631 }, hasTouch: true });

const shell = readFileSync(resolve(__dirname, "../../source/public/l.html"));
/** the production `/l/* /l.html 200` rewrite, with no Function in the path */
const serveShell = (page: Page) =>
  page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }));

/** n techniques spread over the ordinal range (the gallery's class, for n 5), and the code a coach would post for them */
const classOf = (page: Page, n: number) =>
  page.evaluate((count) => {
    const a = (window as W).__neural;
    const usable = a.nodes.filter((x: W) => typeof x.o === "number" && (x.ty === "transitions" || x.ty === "submissions")).sort((p: W, q: W) => p.o - q.o);
    const step = Math.max(1, Math.floor(usable.length / count)), ids: string[] = [];
    for (let i = 0; ids.length < count && i * step < usable.length; i++) ids.push(usable[i * step].id);
    const lid = a.newList(); for (const id of ids) a.addToList(id, lid);
    return { ids: ids.slice().sort(), code: a.listShareCode(lid) as string };
  }, n);

/** where a control is drawn, and which of the points down its vertical centre line a thumb would land on it */
const reachOf = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, pts: number[] = [], own: number[] = [];
    for (let y = Math.ceil(r.top) + 1; y < r.bottom - 1; y += 2) { pts.push(y); const t = document.elementFromPoint(x, y); if (t && (t === el || el.contains(t))) own.push(y); }
    const centre = document.elementFromPoint(x, r.top + r.height / 2) as HTMLElement | null;
    return { x, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, pts: pts.length, own: own.length,
      at: centre ? `${centre.tagName}.${String(centre.className || "").slice(0, 30)}${centre.getAttribute("data-shared-save") ? "[Save]" : ""}` : "nothing" };
  }, sel);

/** a stranger opens the coach's link and taps "Class ▸" where it is drawn */
async function arriveAndOpen(page: Page, j: ReturnType<typeof journey>, code: string) {
  await serveShell(page);
  await j.boot(`/l/${code}`);
  await expect(page.locator('[data-share-open="class"]'), "premise: the phone's cue offers the class").toBeVisible();
  const cue = await reachOf(page, '[data-share-open="class"]');
  expect(cue.own, `premise: "Class ▸" is under a thumb where it is drawn (${cue.at} owns its centre)`).toBe(cue.pts);
  await page.touchscreen.tap(cue.x, cue.y);
  await j.advance(300);
  await expect(page.locator("[data-shared-list]"), "premise: the drawer opened on the class").toBeVisible();
  await page.waitForTimeout(250); await j.advance(200); // the drawer's rows settle (the alias line moves to the foot)
}

/** the drawer's list, its foot and Save, read together with the list's scroll */
const layout = (page: Page) =>
  page.evaluate(() => {
    const R = (sel: string) => { const r = document.querySelector(sel)!.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
    const list = document.querySelector(".ng-drill .ng-learning-list") as HTMLElement;
    const items = document.querySelectorAll("[data-shared-item]");
    const last = items[items.length - 1] as HTMLElement | undefined;
    return { list: R(".ng-drill .ng-learning-list"), scrollTop: list.scrollTop, room: list.scrollHeight - list.clientHeight,
      foot: R(".ng-drill .ng-acctwrap"), save: R("[data-shared-save]"), items: items.length,
      lastItemBottom: last ? last.getBoundingClientRect().bottom : 0 };
  });

async function saveIsUnderAThumb(page: Page, n: number) {
  const L = await layout(page);
  const where = `Save y ${Math.round(L.save.top)}-${Math.round(L.save.bottom)}, the list ${Math.round(L.list.top)}-${Math.round(L.list.bottom)} at scroll ${L.scrollTop} of ${L.room}, the foot from ${Math.round(L.foot.top)}`;
  expect(L.items, "premise: every technique of the class is listed").toBe(n);
  expect(L.scrollTop, `premise: nothing scrolled the drawer's list (${where})`).toBe(0);
  expect(L.save.top >= L.list.top && L.save.bottom <= L.list.bottom, `Save is drawn inside the drawer's list (${where})`).toBe(true);
  expect(L.save.bottom <= L.foot.top, `Save is above the account foot (${where})`).toBe(true);
  const s = await reachOf(page, "[data-shared-save]");
  expect(s.pts, "premise: Save has a centre line to sample").toBeGreaterThan(5);
  expect(s.own, `a thumb lands on Save at every point down its centre line (${s.own} of ${s.pts}; ${s.at} owns its centre; ${where})`).toBe(s.pts);
  return { s, L };
}

test.describe("a received class's Save on a 390x631 phone, by touch", () => {
  test("1: a 5-technique class: Save is under a thumb the moment the class opens, and a tap there saves it", async ({ page }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    const cls = await classOf(page, 5);
    expect(cls.ids.length, "premise: a 5-technique class").toBe(5);
    await arriveAndOpen(page, j, cls.code);
    expect(await page.evaluate(() => Object.keys((window as W).__neural.lists || {}).length), "premise: a stranger, no list of their own").toBe(0);
    const { s } = await saveIsUnderAThumb(page, 5);
    await page.touchscreen.tap(s.x, s.y);
    await j.advance(300);
    await expect.poll(() => page.evaluate(() => Object.keys((window as W).__neural.lists || {}).length), { message: "the tap on Save saved the class" }).toBe(1);
    const saved = await page.evaluate(() => { const L = (window as W).__neural.lists; const l = L[Object.keys(L)[0]]; return l.items.map((it: W) => (typeof it === "string" ? it : it.id)).sort(); });
    expect(saved, "the saved list is the class, technique for technique").toEqual(cls.ids);
    await expect(page.locator("[data-shared-list]"), "and the offer is answered").toHaveCount(0);
  });

  test("2: a 12-technique class, taller than the list's room: Save is still under a thumb", async ({ page }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    const cls = await classOf(page, 12);
    expect(cls.ids.length, "premise: a 12-technique class").toBe(12);
    await arriveAndOpen(page, j, cls.code);
    const L = await layout(page);
    expect(L.lastItemBottom, `premise: the class is taller than the list's room (its last technique ends at y ${Math.round(L.lastItemBottom)}, the foot starts at ${Math.round(L.foot.top)})`).toBeGreaterThan(L.foot.top);
    await saveIsUnderAThumb(page, 12);
  });
});
