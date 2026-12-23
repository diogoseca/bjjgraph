import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** THE BELT'S SHEET, DEFERRED (v1.401.0, D1; the BELT BYTES ruling, 9 Dec 2026, and the orchestrator's D2 re-ruling, 14 Dec 2026:
 * "a drawer that a player opened must be drawn and take presses at once").
 *
 * The rules of the belt drawn (D1) left helmet.html's eager <style> for neural/src/belt-art.css, which the build writes into the
 * deferred `app/belt-art.js`; the app writes it as `<style id="ng-belt-css">` when that module lands (`_ensureBeltArt`). The
 * drawer foot's rules went with them (D2) and the drawer's first open waited for them; the re-ruling put them back in the eager
 * sheet and took the wait away. What a player sees, on the served build:
 *   D1. THE BELT LOOKS AS IT DID: the drawn parts' computed styles (the drawing, every class of both vocabularies, the tag) are
 *       the build's before the move, for a white, a blue and a black belt, at 1440x900 and 390x844 (the table below was read
 *       off that build, 08f9a8d11, and this file runs green there). And with the module held, nothing it styles is ever on
 *       screen: no drawing and no tag exist, in any frame, and the moment they are put in, the sheet is already in.
 *   D2. THE DRAWER IS DRAWN AT ONCE AND NEVER UNSTYLED: with the module held, the drawer opened by every way the app has (the
 *       logo, the search, the map's player and play, "/", a touch on the logo and on the player at 390x844, a hub that opens it
 *       at boot, a press made before the data and honoured at boot) is sampled on every animation frame and every DOM change
 *       from the press: shown on the press (no frame with the drawer open and not shown), its foot styled whenever it is shown,
 *       and released, the drawing lands into the open drawer. Esc shuts it, and the release does not reopen it. Landed before
 *       the press: the same. A failed load touches nothing: the drawer opens at once, styled, and the next open asks again under
 *       its own URL and draws the belt. ABORTED (the independent reader's M2, as the re-ruling reduced it): with every request
 *       for app/belt-art.js aborted, at 1440x900 by mouse and 390x631 by touch, the drawer opens at once, the foot's two icons are
 *       their intended size (the slab's play 20 px, the cog 18 px), every control of the foot takes a press (the cog and the
 *       badge open Settings, on General and on Account since v1.409.0 (SIDE2; one menu until then), the guest's link its dialog, the slab Master the game), and the avatar shows its disc without its
 *       belt until the drawing lands (the slab's own ask, let through).
 * REMOVED BY THE RE-RULING (each named in the PR body with what replaced it): "the open waits for the foot's rules (not shown while
 * they are held)" and "premise, the drawer was open and waiting" (now: shown on the press, no frame open and not shown);
 * "released, the drawer shows" (now: released, the drawing lands into the open drawer); Esc's "waiting" (now: shown at once);
 * the failed load's "waiting while the load is under way", "the failed load ends the wait" and "styled late, when the retry
 * lands" (now: shown and styled at once; the retry the next open's, under its own URL); and the load that never answers, "still
 * waiting at 3 s" and "shown once the bound has passed" (now: the ABORTED proof, and the held module's "shown on the press").
 * The run on the build before the move (08f9a8d11): D1 green (nothing visible was to change).
 * Red-proof (each applied to the source, rebuilt, this file run alone after a green control, restored; recorded in the
 * archive entry, v1.401.0):
 *   S1 a rule of the drawing dropped from belt-art.css (`.ng-belt-art .slv`)        → "the belt looks as it did"
 *   S2 the sheet written a task after the drawing (`setTimeout`)                     → "nothing it styles is on screen before it"
 *   W1 the wait brought back alone (the opened drawer at opacity 0 while belt-art.js is on its way; its rules still eager)
 *                                                                                    → D2 "shown on the press", every way
 *   W2 D2 whole (the build before the re-ruling, 3e8435319: the foot's rules in belt-art.js, the wait)
 *                                                                                    → D2 "shown on the press", and ABORTED's
 *                                                                                      "the foot's icons are their size"
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")

async function bootRecord(page: Page, lvl: number | null, payloads?: Record<string, { never?: boolean }>, path = "/") {
  const { ratingFixture } = await import("../../tests/_rating_fixture.mjs")
  const fx = ratingFixture(SERVED)
  const blob = JSON.parse(JSON.stringify(fx.blob))
  if (lvl != null) blob.belts = { won: {}, lvl: { n: lvl, t: 1 } }
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page)
  await j.boot(path, { initialState: blob, payloads })
  await expect.poll(() => page.evaluate(() => {
    const x = (window as W).__neural
    return !!(x && x.nodes && x.nodes.length && x.flashcards && x.flashcards.decks && x.curriculum && x.belts && x.belts.lvl && x._progressLoaded)
  }), { timeout: 60_000, message: "graph, decks, curriculum and the belt sync in" }).toBe(true)
  return j
}
const asked = (j: ReturnType<typeof journey>) => j.payloadTimeline().filter((e) => /\/app\/belt-art\.js/.test(e.url)).length

// ── D1 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SHAPE = ["fill", "stroke", "strokeWidth", "strokeDasharray", "strokeLinecap", "strokeLinejoin", "opacity", "display"]
const ROOT = ["position", "zIndex", "left", "top", "width", "height", "overflow", "pointerEvents", "filter"]
const TAG = ["display", "position", "zIndex", "left", "top", "height", "paddingLeft", "paddingRight", "borderRadius", "backgroundColor", "color",
  "fontWeight", "fontSize", "lineHeight", "fontVariantNumeric", "whiteSpace", "boxShadow", "pointerEvents"]
/** each avatar's drawn parts, as computed: the drawing, the first of each class #89 draws, the knot generator's classes (#89
 *  draws none: a probe of each is put in the drawing and taken out again), and the tag; one "a|b|c" string a part */
const drawnLook = (page: Page) => page.evaluate(({ SHAPE, ROOT, TAG }) => {
  const read = (el: Element, props: string[]) => { const c = getComputedStyle(el) as any; return props.map((p) => c[p]).join("|") }
  return [".ngAcctChip .ng-you-av", "[data-map-player] .ng-you-av"].map((sel) => {
    const host = document.querySelector(sel)!, svg = host.querySelector(".ng-belt-art")!, tag = host.querySelector("[data-belt-tag]")!
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "g")
    probe.innerHTML = '<rect class="ksh"/><rect class="kl"/><rect class="kd"/><rect class="kin"/><path class="ke"/><path class="khl"/>'
    svg.appendChild(probe)
    const out: Record<string, string> = { svg: read(svg, ROOT), tag: read(tag, TAG) }
    for (const k of ["cl", "st", "bk", "hl", "cr", "slv", "sp1", "sp2", "sp3", "sp4", "ksh", "kl", "kd", "kin", "ke", "khl"]) out[k] = read(svg.querySelector("." + k)!, SHAPE)
    probe.remove()
    return out
  })
}, { SHAPE, ROOT, TAG })
// THE TABLE, read off the build before the move (08f9a8d11, its rules eager in helmet.html), the same at 1440 and 390:
// what every belt shares, then what each one wears
const BASE: Record<string, string> = {
  svg: "absolute|3|0px|0px|48px|56px|visible|none|drop-shadow(rgba(0, 0, 0, 0.6) 0px 1.1px 1.1px) drop-shadow(rgba(0, 0, 0, 0.45) 0px 0px 0.4px)",
  bk: "rgba(0, 0, 0, 0.2)|none|1px|none|butt|miter|1|inline",
  hl: "none|rgba(255, 255, 255, 0.55)|0.45px|none|round|miter|1|inline",
  cr: "none|rgba(0, 0, 0, 0.3)|0.5px|none|round|miter|1|inline",
  ksh: "rgb(0, 0, 0)|none|1px|none|butt|miter|0.42|inline",
  kd: "rgb(0, 0, 0)|none|1px|none|butt|miter|0.2|inline",
  kin: "rgb(0, 0, 0)|none|1px|none|butt|miter|1|inline",
  ke: "none|rgba(0, 0, 0, 0.42)|0.32px|none|butt|round|1|inline",
  khl: "none|rgba(255, 255, 255, 0.55)|0.45px|none|round|miter|1|inline",
}
const WEARS: Record<string, Record<string, string>> = {
  white: {
    tag: "none|absolute|5|24px|38px|11px|2px|2px|2.5px|rgb(184, 40, 47)|rgb(255, 255, 255)|700|8.5px|11px|tabular-nums|nowrap|rgba(0, 0, 0, 0.55) 0px 1px 2px 0px, rgba(255, 255, 255, 0.2) 0px 0px 0px 0.5px inset|none",
    cl: "rgb(230, 226, 214)|none|1px|none|butt|miter|1|inline",
    st: "none|rgba(0, 0, 0, 0.17)|0.32px|0.85px, 0.55px|butt|miter|1|inline",
    slv: "rgb(20, 20, 24)|none|1px|none|butt|miter|1|inline",
    sp1: "rgb(241, 237, 226)|none|1px|none|butt|miter|1|inline",
    sp2: "rgb(241, 237, 226)|none|1px|none|butt|miter|1|inline",
    sp3: "rgb(241, 237, 226)|none|1px|none|butt|miter|1|inline",
    sp4: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|inline",
    kl: "rgb(255, 255, 255)|none|1px|none|butt|miter|0.26|inline",
  },
  blue: {
    tag: "none|absolute|5|24px|38px|11px|2px|2px|2.5px|rgb(184, 40, 47)|rgb(255, 255, 255)|700|8.5px|11px|tabular-nums|nowrap|rgba(0, 0, 0, 0.55) 0px 1px 2px 0px, rgba(255, 255, 255, 0.2) 0px 0px 0px 0.5px inset|none",
    cl: "rgb(44, 82, 153)|none|1px|none|butt|miter|1|inline",
    st: "none|rgba(255, 255, 255, 0.15)|0.32px|0.85px, 0.55px|butt|miter|1|inline",
    slv: "rgb(20, 20, 24)|none|1px|none|butt|miter|1|inline",
    sp1: "rgb(241, 237, 226)|none|1px|none|butt|miter|1|inline",
    sp2: "rgb(241, 237, 226)|none|1px|none|butt|miter|1|inline",
    sp3: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|inline",
    sp4: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|inline",
    kl: "rgb(255, 255, 255)|none|1px|none|butt|miter|0.16|inline",
  },
  black: {
    tag: "block|absolute|5|24px|38px|11px|2px|2px|2.5px|rgb(184, 40, 47)|rgb(255, 255, 255)|700|8.5px|11px|tabular-nums|nowrap|rgba(0, 0, 0, 0.55) 0px 1px 2px 0px, rgba(255, 255, 255, 0.2) 0px 0px 0px 0.5px inset|none",
    cl: "rgb(29, 29, 34)|none|1px|none|butt|miter|1|inline",
    st: "none|rgba(255, 255, 255, 0.15)|0.32px|0.85px, 0.55px|butt|miter|1|inline",
    slv: "rgb(179, 38, 45)|none|1px|none|butt|miter|1|inline",
    sp1: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|none",
    sp2: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|none",
    sp3: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|none",
    sp4: "rgba(241, 237, 226, 0.1)|none|1px|none|butt|miter|1|none",
    kl: "rgb(255, 255, 255)|none|1px|none|butt|miter|0.16|inline",
  },
}
const BELTS = [{ name: "white", lvl: 3 }, { name: "blue", lvl: 7 }, { name: "black", lvl: 20 }]
// THE MAP'S TAG wears the lab's own shadow, one soft shadow (#11's `.mxp-elo`; LAB PARITY at 390x631, v1.401.0, belt-art.css);
// the foot's keeps #10's, the table's. STALE SPEC: "both avatars wear it alike" ran first, unchanged, on the build with that fix
// (served belt-art.js af9f7069), red for every belt at both sizes (the map's tag 0 1px 3px against the foot's 0 1px 2px and its
// inset hairline). Restated: alike in every part and every property but the tag's shadow, and the map's tag's shadow claimed
const SHADOW = TAG.indexOf("boxShadow"), MAP_TAG_SHADOW = "rgba(0, 0, 0, 0.55) 0px 1px 3px 0px"
const butShadow = (look: Record<string, string>) => ({ ...look, tag: look.tag.split("|").filter((_, i) => i !== SHADOW).join("|") })

for (const v of [{ w: 1440, h: 900 }, { w: 390, h: 844 }]) for (const b of BELTS) test(`D1: the belt looks as it did, ${b.name} (${v.w}x${v.h})`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  await bootRecord(page, b.lvl)
  await page.keyboard.press("Shift")   // the first key asks for the drawing (the harness deals no hand by itself)
  await expect(page.locator(".ng-you-av .ng-belt-art"), "the belt is drawn in both avatars").toHaveCount(2, { timeout: 30_000 })
  if (b.name === "black") await expect(page.locator("[data-map-player] [data-belt-tag]"), "the number is in").toHaveText(/^\d{4}$/, { timeout: 30_000 })
  const [foot, map] = await drawnLook(page)
  expect(butShadow(foot), `${b.name}: both avatars wear it alike, but for the tag's shadow`).toEqual(butShadow(map))
  expect(map.tag.split("|")[SHADOW], `${b.name}: the map's tag wears the lab's own shadow (#11)`).toBe(MAP_TAG_SHADOW)
  expect(foot, `${b.name}: the belt looks as it did (each drawn part's computed style)`).toEqual({ ...BASE, ...WEARS[b.name] })
})

/** the frames and DOM changes a player could see, from now: each records whether a drawn part exists, and whether the sheet is in */
const watchDrawing = (page: Page) => page.evaluate(() => {
  const w = window as W, S: any[] = (w.__drawS = []); w.__drawOn = true
  const look = (how: string) => ({ how, parts: document.querySelectorAll(".ng-belt-art,.ng-belt-tag").length, sheet: !!document.getElementById("ng-belt-css") })
  const step = () => { if (!w.__drawOn) return; S.push(look("frame")); requestAnimationFrame(step) }
  requestAnimationFrame(step)
  const mo = new MutationObserver(() => S.push(look("change")))
  mo.observe(document.documentElement, { subtree: true, childList: true })
  w.__drawStop = () => { w.__drawOn = false; mo.disconnect(); return S }
})

test("D1: with the drawing held, nothing it styles is on screen before its sheet, in any frame", async ({ page }) => {
  const j = await bootRecord(page, 20, { "app/belt-art.js": { never: true } })
  await watchDrawing(page)
  await page.keyboard.press("Shift")
  await expect.poll(() => asked(j), { message: "the first key asks for the drawing" }).toBe(1)
  await page.waitForTimeout(500)
  expect(await page.locator(".ng-belt-art,.ng-belt-tag").count(), "held: no drawing, no tag").toBe(0)
  await expect(page.locator("[data-map-player] .ng-badge-av"), "the map's disc shows on its own").toBeVisible()
  j.releasePayload("app/belt-art.js")
  await expect(page.locator(".ng-you-av .ng-belt-art"), "landed: drawn in both avatars").toHaveCount(2, { timeout: 30_000 })
  await expect(page.locator("[data-map-player] [data-belt-tag]"), "a black belt's number on its tag").toBeVisible({ timeout: 30_000 })
  const S: any[] = await page.evaluate(() => (window as W).__drawStop())
  const bad = S.filter((s) => s.parts && !s.sheet)
  expect(bad, "nothing it styles is on screen before its sheet: never a drawn part without the sheet, at a frame or a change").toEqual([])
  expect(S.filter((s) => s.parts).length, "premise: the drawing was seen going in").toBeGreaterThan(0)
})

// ── D2 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// THE FOOT'S LOOK, as the sheet styles it (unstyled, each of these is the browser's default): the foot a column, the slab 44 px
// with 12 px corners, you a 48 px flex row, the cog 34 px, the line a block. WHILE MASTER THE GAME IS OPEN (the map's play opens
// the drawer straight on the practice card) the sheet gives the slab the card's lower corners only (v1.401.0, LAB PARITY: the
// owner's lab #38, #58, belt-art.css): that look is the sheet's too, and still not the browser's default (0px). STALE SPEC: the
// one-look claim ran first on the build with the slab joined to the card, red at "the map's play" (radius "0px 0px 12px 12px")
// A GUEST'S FOOT (v1.418.0) has the goal on the badge's row, 48 px: the third look, and the one these guests rest on. The first is the
// signed-in foot's now, so a guest shown it, for a frame, saw the foot change under the eye: claimed below, never.
const SIGNED_IN_LOOK = "column|44px|12px|flex|48px|34px|block"
const STYLED_LOOKS = [SIGNED_IN_LOOK, "column|44px|0px 0px 12px 12px|flex|48px|34px|block", "column|48px|12px|flex|48px|34px|block"]
const STYLED = { has: (look: string) => STYLED_LOOKS.includes(look) }
/** sampled on every animation frame and every DOM change from now: is the foot on screen (a box, nothing over it hiding it,
 *  no ancestor at opacity 0), and does it wear the sheet's look; the drawer's state beside it */
const watchFoot = async (page: Page) => page.evaluate(() => {
  const w = window as W, S: any[] = (w.__footS = []); w.__footOn = true
  const look = (how: string) => {
    const q = (s: string) => document.querySelector(s) as HTMLElement | null, foot = q(".ng-acctwrap")
    if (!foot) return { how, t: performance.now(), open: false, shown: false, styled: "" }
    let shown = foot.getClientRects().length > 0 && getComputedStyle(foot).visibility !== "hidden", op = 1
    for (let e: HTMLElement | null = foot; e && shown; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === "none") shown = false; op *= Number(c.opacity) }
    const cs = (s: string) => getComputedStyle(q(s)!) as any
    const styled = [cs(".ng-acctwrap").flexDirection, cs(".ng-goal-go").height, cs(".ng-goal-go").borderRadius, cs(".ng-you").display,
      cs(".ngAcctChip").height, cs(".ng-you-cog").width, cs(".ng-goal-line").display].join("|")
    return { how, t: performance.now(), open: !!w.__neural?.deckShown, shown: shown && op > 0.01, styled }
  }
  const step = () => { if (!w.__footOn) return; S.push(look("frame")); requestAnimationFrame(step) }
  requestAnimationFrame(step)
  const mo = new MutationObserver(() => S.push(look("change")))
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true })
  w.__footStop = () => { w.__footOn = false; mo.disconnect(); return S }
})
const stopFoot = (page: Page): Promise<any[]> => page.evaluate(() => (window as W).__footStop())
const shownNow = (page: Page) => page.evaluate(() => {
  const f = document.querySelector(".ng-acctwrap") as HTMLElement
  let op = 1; for (let e: HTMLElement | null = f; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity)
  return f.getClientRects().length > 0 && op > 0.01
})
/** the claims every way shares (D2 re-ruled): the press opens it (state), it is shown on the press while the module is held (no
 *  frame or change open and not shown), its foot styled whenever shown, and released, the drawing lands into the open drawer */
async function drawnAtOnce(page: Page, j: ReturnType<typeof journey>, how: string) {
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: `${how}: the press opens the drawer` }).toBe(true)
  expect(await shownNow(page), `${how}: shown on the press, the drawing still held (nothing waits for it)`).toBe(true)
  await expect.poll(() => asked(j), { message: `${how}: the drawing asked for` }).toBeGreaterThan(0)
  await page.waitForTimeout(400)
  const held: any[] = await page.evaluate(() => (window as W).__footS.slice())
  expect(held.filter((s) => s.shown && !STYLED.has(s.styled)).slice(0, 3), `${how}: the foot is never on screen unstyled, while the module is held (${held.length} frames and changes sampled)`).toEqual([])
  expect(held.filter((s) => s.open && !s.shown).slice(0, 3), `${how}: shown on the press: no frame or change with the drawer open and not shown, while the module is held`).toEqual([])
  j.releasePayload("app/belt-art.js")
  await expect(page.locator(".ngAcctChip .ng-you-av .ng-belt-art"), `${how}: released, the drawing lands into the open drawer`).toHaveCount(1, { timeout: 30_000 })
  expect(await shownNow(page), `${how}: released, the drawer is still shown`).toBe(true)
  const S = await stopFoot(page)
  const bad = S.filter((s) => s.shown && !STYLED.has(s.styled))
  expect(bad.slice(0, 3), `${how}: the foot is never on screen unstyled, from the press to the drawing landed (${S.length} frames and changes sampled)`).toEqual([])
  expect(S.some((s) => s.shown), `${how}: premise, the foot was seen on screen`).toBe(true)
  expect(S.filter((s) => s.shown && s.styled === SIGNED_IN_LOOK).slice(0, 3), `${how}: a guest is never shown the signed-in foot first, not for a frame`).toEqual([])
  expect(S.filter((s) => s.open && !s.shown).slice(0, 3), `${how}: shown on the press: no frame or change open and not shown, from the press to the drawing landed`).toEqual([])
}
const HELD = { "app/belt-art.js": { never: true } }

test.describe("D2: the drawer opened is drawn at once, by every way it opens, the drawing held (1440)", () => {
  const ways: { how: string; press: (page: Page, j: ReturnType<typeof journey>) => Promise<void> }[] = [
    { how: "the logo", press: (_p, j) => j.clickByMouse(".ng-logo", "the drawer icon") },
    { how: "the search", press: (_p, j) => j.clickByMouse(".ng-search", "the search icon") },
    { how: "the map's player", press: (_p, j) => j.clickByMouse("[data-map-player]", "the player on the map") },
    { how: "the map's play", press: (_p, j) => j.clickByMouse("[data-map-play]", "the play on the map") },
    { how: "the key /", press: async (p) => { await p.keyboard.press("/") } },
  ]
  for (const w of ways) test(w.how, async ({ page }) => {
    const j = await bootRecord(page, 7, HELD)
    await watchFoot(page)
    await w.press(page, j)
    await drawnAtOnce(page, j, w.how)
  })
  test("a hub, which opens the drawer itself at boot", async ({ page }) => {
    const j = await bootRecord(page, 7, HELD, "/Positions")
    await watchFoot(page)
    await drawnAtOnce(page, j, "a hub at boot")
  })
  test("a press made before the data, honoured at boot (EARLY1)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/", { payloads: { "graph-data.json": { never: true }, "app/belt-art.js": { never: true } }, unready: true })
    await expect(page.locator(".ng-logo"), "the logo is on screen before the data").toBeVisible({ timeout: 60_000 })
    await watchFoot(page)
    await j.clickByMouse(".ng-logo", "the drawer icon, before the data")
    await expect(page.locator(".ng-logo"), "the press was taken (EARLY1's pressed look)").toHaveAttribute("aria-busy", "true")
    j.releasePayload("graph-data.json")
    await drawnAtOnce(page, j, "the early press")
  })
  test("Esc shuts the drawer opened with the drawing held, and the release does not reopen it; the next open shows at once", async ({ page }) => {
    const j = await bootRecord(page, 7, HELD)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown)).toBe(true)
    expect(await shownNow(page), "shown on the press, the drawing held").toBe(true)
    await page.keyboard.press("Escape")
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "Esc shuts the drawer" }).toBe(false)
    j.releasePayload("app/belt-art.js")
    await expect(page.locator(".ng-you-av .ng-belt-art"), "the drawing lands").toHaveCount(2, { timeout: 30_000 })
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "the release does not reopen it").toBe(false)
    await watchFoot(page)
    await j.clickByMouse(".ng-logo", "the drawer icon again")
    const S = await stopFoot(page)
    expect(await shownNow(page), "landed: the next open shows on the press").toBe(true)
    expect(S.filter((s) => s.shown && !STYLED.has(s.styled)), "never unstyled").toEqual([])
  })
})

test.describe("D2: by touch at 390x844", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  async function tap(page: Page, sel: string, what: string) {
    const at = await page.evaluate((s) => {
      const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length) as HTMLElement | undefined
      if (!el) return null
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
      return top && (top === el || el.contains(top)) ? { x, y } : null
    }, sel)
    expect(at, what + ": its centre is on screen and nothing covers it").not.toBeNull()
    await page.touchscreen.tap(at!.x, at!.y)
  }
  for (const w of [{ how: "a touch on the logo", sel: ".ng-logo" }, { how: "a touch on the map's player", sel: "[data-map-player]" }]) test(w.how, async ({ page }) => {
    const j = await bootRecord(page, 7, HELD)
    await watchFoot(page)
    await tap(page, w.sel, w.how)
    await drawnAtOnce(page, j, w.how)
  })
})

test("D2: landed before the press, no wait: the drawer shows on the press, styled", async ({ page }) => {
  const j = await bootRecord(page, 7)
  await page.keyboard.press("Shift")
  await expect(page.locator(".ng-you-av .ng-belt-art"), "the drawing (and the foot's rules) landed first").toHaveCount(2, { timeout: 30_000 })
  await watchFoot(page)
  await j.clickByMouse(".ng-logo", "the drawer icon")
  // read in the press's own task chain: open and shown together, no frame of waiting
  const now = await page.evaluate(() => ({ open: !!(window as W).__neural.deckShown, wait: (document.querySelector(".ng-drill") as HTMLElement).hasAttribute("data-foot-wait") }))
  expect(now, "open, and not waiting").toEqual({ open: true, wait: false })
  await page.waitForTimeout(100)
  const S = await stopFoot(page)
  expect(S.filter((s) => s.open && !s.shown), "no frame open and not shown").toEqual([])
  expect(S.filter((s) => s.shown && !STYLED.has(s.styled)), "never unstyled").toEqual([])
})

test("D2: a failed load touches nothing: the drawer opens at once, styled; the next open asks again under its own URL and draws the belt", async ({ page }) => {
  const j = await bootRecord(page, 7)
  const urls: string[] = []
  // the first request fails 300 ms after it is made (the drawer is open by then), every later one is served
  await page.route(/\/app\/belt-art\.js/, (r) => { urls.push(r.request().url()); return urls.length === 1 ? new Promise<void>((ok) => setTimeout(() => ok(r.abort()), 300)) : r.fallback() })
  const t0 = Date.now()
  await j.clickByMouse(".ng-logo", "the drawer icon")
  expect(await shownNow(page), "shown at once, while the load is under way").toBe(true)
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".ng-goal-go")!).height), "styled at once, before any load lands (a guest's, 48 px)").toBe("48px")
  expect(Date.now() - t0, "at once").toBeLessThan(2_000)
  await expect.poll(() => page.evaluate(() => ((window as W).__neural._beltArtTries || 0) >= 1), { message: "premise: the first load failed" }).toBe(true)
  expect(await shownNow(page), "the failure leaves the drawer as it was: shown").toBe(true)
  await page.keyboard.press("Escape")
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown)).toBe(false)
  await j.clickByMouse(".ng-logo", "the drawer icon again")
  await expect.poll(() => urls.length, { message: "asked again by the next open at the latest, under its own URL" }).toBe(2)
  expect(new URL(urls[1]).searchParams.get("retry")).toBe("1")
  await expect(page.locator(".ngAcctChip .ng-you-av .ng-belt-art"), "the retry lands: the belt is drawn").toHaveCount(1, { timeout: 30_000 })
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".ng-goal-go")!).height), "still styled").toBe("48px")
})

/** ABORTED (M2): every request for the module aborted, the foot measured and pressed as a player presses it */
for (const [label, viewport, touch] of [["1440x900 by mouse", { width: 1440, height: 900 }, false], ["390x631 by touch", { width: 390, height: 631 }, true]] as const) {
  test.describe(`D2, ABORTED: ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`with app/belt-art.js aborted, the drawer opens at once, the foot's icons are their size, every foot control takes a press, and the avatar shows without its belt until the drawing lands (${label})`, async ({ page }) => {
      await bootRecord(page, 7)
      const urls: string[] = []
      let abort = true
      await page.route(/\/app\/belt-art\.js/, (r) => { urls.push(r.request().url()); return abort ? r.abort() : r.fallback() })
      const press = async (sel: string, what: string) => {
        const at = await page.evaluate((s) => {
          const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length) as HTMLElement | undefined
          if (!el) return { ok: false, why: "nothing on screen matches", x: 0, y: 0 }
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
          return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
        }, sel)
        expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
        if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y)
      }
      /** the Settings group up, or null: the cog opens General and the badge Account (SIDE2, v1.409.0; one menu until then) */
      const settingsOn = () => page.evaluate(() => { const a = (window as W).__neural, m = a.modalRef.current as HTMLElement; return m && m.style.display === "flex" ? a._settingsTab : null })
      await press(".ng-logo", "the drawer icon")
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "the press opens the drawer" }).toBe(true)
      expect(await shownNow(page), "the drawer opens at once, the drawing's request aborted").toBe(true)
      await expect.poll(() => urls.length, { message: "premise: the drawing was asked for, and its request aborted" }).toBeGreaterThan(0)
      await expect.poll(() => page.evaluate(() => !(window as W).__neural._beltArtLoad), { message: "premise: the load failed" }).toBe(true)
      const look = await page.evaluate(() => {
        const box = (s: string) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }
        const disc = document.querySelector(".ngAcctChip .ng-badge-av") as HTMLElement
        return { play: box(".ng-goal-play svg"), cog: box(".ng-you-cog svg"), slab: box(".ng-goal-go")![1], chip: box(".ngAcctChip")![1],
          disc: box(".ngAcctChip .ng-badge-av"), discShown: getComputedStyle(disc).visibility !== "hidden" && getComputedStyle(disc).display !== "none",
          belt: document.querySelectorAll(".ng-you-av .ng-belt-art").length, landed: !!(window as W).__neural._beltArt }
      })
      // a guest's foot since v1.418.0: the goal stands on the you row, as tall as it, its play 18 px (until then the slab over the row,
      // 44 px with a 20 px play, which it still is signed in: guest-foot.spec.ts claim 4)
      expect([look.play, look.cog], "the foot's icons are their intended size: the goal's play and the cog, 18 px").toEqual([[18, 18], [18, 18]])
      expect([look.slab, look.chip], "the foot is laid out: the goal and you, one row of 48 px").toEqual([48, 48])
      expect({ disc: look.disc, shown: look.discShown, belt: look.belt, landed: look.landed }, "the avatar shows its disc without its belt").toEqual({ disc: [38, 38], shown: true, belt: 0, landed: false })
      // every control of the foot takes a press
      await press(".ng-you-cog", "the cog")
      await expect.poll(settingsOn, { message: "the cog opens Settings on General" }).toBe("app")
      await page.keyboard.press("Escape")
      await expect.poll(settingsOn, { message: "Esc shuts Settings" }).toBe(null)
      await press(".ngAcctChip", "the badge")
      await expect.poll(settingsOn, { message: "the badge opens Settings on Account" }).toBe("account")
      await page.keyboard.press("Escape")
      await expect.poll(settingsOn, { message: "Esc shuts Settings" }).toBe(null)
      const cta = await page.evaluate(() => { const c = document.querySelector(".ngSignupCta") as HTMLElement; return { shown: c.getClientRects().length > 0 && getComputedStyle(c).display !== "none", kind: c.getAttribute("data-cta") } })
      expect(cta.shown, "premise: the guest's link is shown (a guest with a record here)").toBe(true)
      await press(".ngSignupCta", "the guest's link")
      await expect(page.locator("body"), "the guest's link opens its dialog").toContainText(cta.kind === "save" ? "Create your account" : "Welcome back")
      await page.evaluate(() => (window as W).__neural.closeModal())
      // the drawing let through now: the slab's own open asks again (its next intent), and the belt lands
      abort = false
      await press('[data-goal-slab] [data-b="due"]', "the goal slab")
      await expect(page.locator(".ng-drill[data-practice-page]"), "the slab opens Master the game").toHaveCount(1)
      await expect(page.locator(".ngAcctChip .ng-you-av .ng-belt-art"), "the avatar wears its belt once the drawing lands").toHaveCount(1, { timeout: 30_000 })
    })
  })
}
