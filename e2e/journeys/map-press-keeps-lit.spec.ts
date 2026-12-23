import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { journey } from "../dsl"

/**
 * WALKING A LIT SET ONE PLACE AT A TIME, BESIDE THE DRAWER (PR #513's independent reader, H1; the orchestrator's ruling, 7 Dec
 * 2026: "a press on a lit place beside the drawer must NOT wipe what lit it ... Walking a System or a shared class one place at
 * a time is a capability dev has, and it stays").
 * On dev a press on a lit place beside the drawer stages a roll there (`stageRollAt`), and the drawer, which a map press never
 * closed on a computer, stays on the System's guide with its techniques lit: the player walks the set one orb at a time. UXLAB
 * #25 made that press close the drawer, and the close cleared what lit the map (`applyDeckVisibility` → `clearFocus`: the
 * System, the Principle or the list, the focus set, the System's preview), so the walk ended at its first step. Now a close that
 * comes from a press on the map keeps the lit set, as a phone's close always kept a lit list (`keepList`: there "closing it is
 * how you look at the graph"; on a computer the drawer covers less, and a press on the map is the same wish).
 * THE CLAIMS, at 1440x900, by a real mouse at a point the app's own picker reads as a lit place beside the drawer:
 *  - the press stages the roll there, as on dev (one `roll_staged`, the place selected);
 *  - the drawer closes (UXLAB #25), and what lit the map stays: the same System, Principle or list, the same lit set, and for a
 *    System its preview, the same element still mounted;
 *  - a press on the bare map puts the staged place's page away (BGCLOSE; its article and hand stand over the map's middle), the
 *    set still lit, as on dev; and a second lit place, pressed with the drawer shut, stages there too, the set still lit (and its
 *    page is put away the same way);
 *  - THE HAND SHOWN FIRST (v1.416.3, G0): the place's new hand is held hidden while its article is laid out, and a press on the map
 *    in that moment does nothing (`_mapWaits`; card-faults-2.spec.ts). The hold runs on the real clock, 800 ms at most (a second one
 *    can follow it when the question's card comes late), and `j.advance` steps the app's, so a script pressed inside it, at
 *    every CPU speed. It waits for what a person waits for, the hand on the screen (`handShown`), and one case
 *    holds the other half of the rule: the hold over, the FIRST press on the bare map closes the page;
 *  - the drawer opened again is on what lit the map (a System's guide, a Principle's page), one press from the walk;
 *  - and a press beside it on the orb you stand on (the router's other road, `openDossier`: a fresh roll there) closes it the
 *    same way, the light, and a System's preview, kept.
 * Three sources: a System (its own page's "Study tools"), a Principle (the same), and a list of the player's own (its row's
 * chevron, which lights it).
 * MUTANTS (red here by name after a clean control): the close's keep dropped (`applyDeckVisibility` clearing on every close) →
 * "the drawer closes, and what lit the map stays"; `openDossier` stopping the preview on a map press → "the orb you stand on:
 * the drawer closes, and what lit the map stays" (the System's walk).
 * The map deaf as long as a hand stands on it (fault2-map-deaf-while-a-hand-stands) → "the hold over, the first press on the bare map closes
 * the page"; the hold that never lifts (fault2-hold-never-lifts) → "the hold ended by itself: the hand is dealt and shown".
 * A SHARED CLASS (its link, `/l/<code>`; a checker of the fixes): the link opens the drawer at arrival, before the intro has
 * chosen a place, so the drawer's pause was read as a live roll's and the first press on a lit place only closed the drawer, the
 * intro then starting a roll somewhere else. Now, as on dev, the press stages the place pressed and the board holds its clock
 * there (dev: staged, held, the drawer open beside it); the drawer closes and the class stays lit. MUTANTS: the drawer's pause
 * counted with no place yet (`currentPos` unread) → "a shared class: the press stages the roll there, as on dev"; the drawer's
 * pause given back by the close that follows a staging → "a shared class: the board holds its clock there".
 */

type W = any
test.use({ viewport: { width: 1440, height: 900 } })

// a System of 40 places, framed whole: its page's article stands over the map's middle, and some of its light is beside it
const SYSTEM = "Systems/Danaher-Side-Crucifix-System"
const PRINCIPLE = "Principles/Compression-Locks"

const lit = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return {
    drawer: !!a.deckShown, system: a._systemId as string | null, concept: a._conceptId as string | null, list: a._listFocusId as string | null,
    set: a._focusIdxSet ? ([...a._focusIdxSet] as number[]).sort((x, y) => x - y).join(",") : "",
    preview: a._systemMedia ? !!(window as W).__keptPreview && a._systemMedia.el === (window as W).__keptPreview && a._systemMedia.el.isConnected : null,
  }
})
const staged = (page: Page) => page.evaluate(() => (((window as W).__neural.beats || []) as any[]).filter((b) => b.beat === "roll_staged").length)

/** A lit place on the map, beside the drawer when it shows, not one of `skip` (either half), or exactly `only` (the orb you
 *  stand on: the router opens it only when the picker reads that very node). The candidate points are the lit orbs' centres as
 *  the frame published them (`_LY`, the camera), then a 5px sweep of the map beside the drawer (an orb whose centre is under
 *  the article may show its edge); a point counts only where the canvas owns it and the app's own picker (`_updateHover`, the
 *  tap's) finds the place there. */
const litPoint = (page: Page, skip: number[], only: number | null = null) => page.evaluate(([skip, only]) => {
  const a = (window as W).__neural, was = a._hover, set = a._focusIdxSet, ly = a._LY || ((q: W) => q.y)
  const left = a.deckShown ? document.querySelector(".ng-explorer")!.getBoundingClientRect().right : 0
  if (!set) return null
  const r = a.canvasRef.current.getBoundingClientRect(), k = a.W / a.cam.vw
  const want = (h: number) => only != null ? h === only : h >= 0 && set.has(h) && !skip.includes(h) && !skip.includes(a.nodes[h].pi)
  try {
    for (const i of (only != null ? [only] : [...set]) as number[]) {
      if (only == null && (skip.includes(i) || skip.includes(a.nodes[i].pi))) continue
      const cx = r.left + a.W / 2 + (a.nodes[i].x - a.cam.cx) * k, cy = r.top + a.H / 2 + (ly(a.nodes[i]) - a.cam.cy) * k
      for (const [dx, dy] of [[0, 0], [0, -4], [0, 4], [-4, 0], [4, 0]]) {
        const x = Math.round(cx + dx), y = Math.round(cy + dy)
        if (x < left + 8 || x > innerWidth - 8 || y < 90 || y > innerHeight - 90 || document.elementFromPoint(x, y) !== a.canvasRef.current) continue
        a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
        const h = a._hover ? a._hover.idx : -1
        if (want(h)) return { at: [x, y] as [number, number], idx: h, pi: a.nodes[h].pi as number }
      }
    }
    for (let y = 90; y < innerHeight - 90; y += 5) for (let x = innerWidth - 8; x > left + 8; x -= 5) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      const h = a._hover ? a._hover.idx : -1
      if (want(h)) return { at: [x, y] as [number, number], idx: h, pi: a.nodes[h].pi as number }
    }
    return null
  } finally { a._hover = was }
}, [skip, only] as const)

/** Press a lit place by mouse (the pointer moved onto it first, as a hand does), and say what the map named under it. */
async function pressLit(page: Page, j: ReturnType<typeof journey>, skip: number[], what: string, only: number | null = null) {
  const place = await litPoint(page, skip, only)
  expect(place, `premise: ${what}: a lit place on the map, the map itself under it`).not.toBeNull()
  await page.mouse.move(place!.at[0] - 20, place!.at[1] - 20); await page.mouse.move(...place!.at)
  expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return h ? h.idx : -1 }), `premise: ${what}: the map names the lit place under the pointer`).toBe(place!.idx)
  await page.mouse.click(...place!.at); await j.advance(800)
  return place!
}

/** A point of bare map: the canvas owns it and the app's own picker finds no place there. */
const barePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  try {
    for (let y = 100; y < innerHeight - 60; y += 17) for (let x = innerWidth - 30; x > 30; x -= 19) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
    }
    return null
  } finally { a._hover = was }
})

/** The staged place's hand is dealt, and shown: until then the map takes no press (v1.416.3, `_mapWaits`). By the hand, not by a time,
 *  and on three frames in a row: between the deal and the layout that begins the hold the cards are in the row without its mark, for
 *  less than a frame, and a wait that read that instant pressed inside the hold (3 of 3). */
const handShown = (page: Page, what: string) => expect.poll(() => page.evaluate(async () => {
  for (let n = 0; n < 3; n++) {
    await new Promise(requestAnimationFrame)
    const r = (window as W).__neural.optionsRef.current as HTMLElement | null
    if (!r?.querySelector("[data-tech]") || r.hasAttribute("data-reader-pending")) return false
  }
  return true
}), { message: `${what}: the hand is dealt and shown`, timeout: 15_000, intervals: [20] }).toBe(true)

/** The staged place's page put away: its article and its hand stand over the map's middle, so the player presses the bare map,
 *  which closes the page (BGCLOSE: free roam, the address the site's root, the map pulled back) and, as on dev, leaves the light. */
async function putPageAway(page: Page, j: ReturnType<typeof journey>, kind: string, before: object, which: string) {
  await handShown(page, `premise: ${kind}, ${which} place's page`)
  const bare = await barePoint(page)
  expect(bare, `premise: ${kind}, ${which} place's page: a point of bare map`).not.toBeNull()
  await page.mouse.click(...bare!); await j.advance(1500)
  expect(await page.evaluate(() => location.pathname), `premise: ${kind}: the bare map's press closed ${which} place's page`).toBe("/")
  expect(await lit(page), `${kind}: ${which} place's page closed, the map is still lit by the same ${kind}`).toEqual({ ...before, drawer: false })
}

const at = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { focus: a.focusIdx as number, staged: a._staged != null } })

async function walk(page: Page, j: ReturnType<typeof journey>, kind: "system" | "principle" | "list", detail: string | null) {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await j.advance(2500)   // the lit set's camera flight (`frameNodes`)
  const before = await lit(page)
  expect(before.drawer, `premise: ${kind}: the drawer is open beside the map`).toBe(true)
  expect(before.set.length > 0, `premise: ${kind}: the map is lit`).toBe(true)
  const n0 = await staged(page)
  // THE FIRST PRESS: a lit place beside the drawer
  const one = await pressLit(page, j, [], `${kind}, the first press`)
  const after1 = await at(page)
  expect({ staged: (await staged(page)) - n0, there: [one.idx, one.pi].includes(after1.focus) && after1.staged },
    `${kind}: the press stages the roll there, as on dev`).toEqual({ staged: 1, there: true })
  expect(await lit(page), `${kind}: the drawer closes, and what lit the map stays`).toEqual({ ...before, drawer: false })
  await putPageAway(page, j, kind, before, "the first")
  // THE SECOND PRESS: another lit place, the drawer shut
  const two = await pressLit(page, j, [one.idx, one.pi], `${kind}, the second press`)
  const after2 = await at(page)
  expect({ staged: (await staged(page)) - n0, there: [two.idx, two.pi].includes(after2.focus) && after2.staged },
    `${kind}: a second lit place stages there too`).toEqual({ staged: 2, there: true })
  expect(await lit(page), `${kind}: and the map is still lit by the same ${kind}`).toEqual({ ...before, drawer: false })
  await putPageAway(page, j, kind, before, "the second")
  // THE DRAWER AGAIN: on what lit the map
  await j.clickByMouse(".ng-logo", "the drawer icon")
  if (detail) await expect(page.locator(detail), `${kind}: the drawer opened again is on its page, one press from the walk`).toBeVisible()
  expect(await lit(page), `${kind}: and the map is lit as it was`).toEqual(before)
  // THE ORB YOU STAND ON, beside the drawer (its page put away, so neither its article nor its hand stands over it): the router opens
  // it (`openDossier`, a fresh roll there), and that close keeps the light too
  const stand = await page.evaluate(() => (window as W).__neural.currentPos as number)
  expect([two.idx, two.pi], `premise: ${kind}: the roll stands on the second place`).toContain(stand)
  await pressLit(page, j, [], `${kind}, the orb you stand on`, stand)
  const after3 = await at(page)
  expect({ staged: (await staged(page)) - n0, there: after3.focus === stand && after3.staged }, `${kind}: the orb you stand on restages there`).toEqual({ staged: 3, there: true })
  expect(await lit(page), `${kind}: the orb you stand on: the drawer closes, and what lit the map stays`).toEqual({ ...before, drawer: false })
  expect(errors, "no page error").toEqual([])
}

async function studyTools(page: Page, j: ReturnType<typeof journey>) {
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible({ timeout: 20_000 })
  if (await page.locator("[data-reward-close]").isVisible()) await j.clickByMouse("[data-reward-close]", "dismiss the fixture's grandfathered reward")
  await j.readerLayoutSettled()
  await j.clickByMouse("[data-reader-study]", "Study tools")
}

test("a System: a press on a lit place beside its drawer stages there and keeps the System, its lit set and its preview (H1)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/" + SYSTEM)
  await expect.poll(() => page.evaluate(() => (window as W).__neural._systemId), { timeout: 20_000, message: "premise: the System's page opened its System" }).toBe(SYSTEM)
  await studyTools(page, j)
  await expect(page.locator(`[data-system-detail="${SYSTEM}"]`), "premise: the drawer shows the System's guide").toBeVisible()
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; (window as W).__keptPreview = a._systemMedia ? a._systemMedia.el : null; return !!a._systemMedia }),
    { message: "premise: the guide carries its preview" }).toBe(true)
  await walk(page, j, "system", `[data-system-detail="${SYSTEM}"]`)
})

test("a System: the place's hand held as long as it can be, the first press on the bare map after it closes the page (v1.416.3)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/" + SYSTEM)
  await expect.poll(() => page.evaluate(() => (window as W).__neural._systemId), { timeout: 20_000, message: "premise: the System's page opened its System" }).toBe(SYSTEM)
  await studyTools(page, j)
  await j.advance(2500)
  // the place's article never answers, so the hold ends by its own ceiling and by nothing else
  await page.route((u) => /^\/(Positions|Transitions|Submissions)\//.test(u.pathname), (route) => route.request().resourceType() === "fetch" ? undefined : route.continue())
  await page.evaluate(() => {
    const w = window as W, a = w.__neural
    new MutationObserver(() => { const r = a.optionsRef.current; if (r?.hasAttribute("data-reader-pending") && r.querySelector("[data-tech]")) w.__wasHeld = true })
      .observe(document.documentElement, { attributes: true, childList: true, subtree: true, attributeFilter: ["data-reader-pending"] })
  })
  const place = await pressLit(page, j, [], "the held hand")
  await handShown(page, "premise: the hold ended by itself")
  expect(await page.evaluate(() => !!(window as W).__wasHeld), "premise: the hand was held first").toBe(true)
  expect(await page.evaluate(() => location.pathname), `premise: the page of the place pressed is open (${place.idx})`).not.toBe("/")
  const bare = await barePoint(page)
  expect(bare, "premise: a point of bare map").not.toBeNull()
  await page.mouse.click(...bare!)
  expect(await page.evaluate(() => location.pathname), "the hold over, the first press on the bare map closes the page").toBe("/")
})

test("a Principle: a press on a lit place beside its drawer stages there and keeps the Principle and its lit set (H1)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/" + PRINCIPLE, { keepTutorial: true })
  await studyTools(page, j)
  await expect(page.locator(`[data-concept-detail="${PRINCIPLE}"]`), "premise: the drawer shows the Principle").toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as W).__neural._conceptId), { message: "premise: the Principle lights the map" }).toBe(PRINCIPLE)
  await walk(page, j, "principle", `[data-concept-detail="${PRINCIPLE}"]`)
})

test("a list: a press on a lit place beside its drawer stages there and keeps the list lit (H1)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  // free roam (Esc leaves the roll, ESC2): a list is walked from the map, as a System is from its page; during a live roll the
  // first press beside the drawer only closes it (M2, live-roll-drawer-press.spec.ts)
  await page.keyboard.press("Escape"); await j.advance(600)
  expect(await page.evaluate(() => !!(window as W).__neural._roam), "premise: free roam").toBe(true)
  // the player's own list of four places near Mount, made the app's way
  const id = await page.evaluate(() => {
    const a = (window as W).__neural, lid = a.newList()
    for (const k of ["Mount|Top", "Side Control|Top", "Knee on Belly|Top", "North-South|Top"]) { const i = a.nodeForKey(k); if (i != null && i >= 0) a.addToList(a.nodes[i].id, lid) }
    return lid as string
  })
  expect(await page.evaluate((lid) => (window as W).__neural.lists[lid].items.length, id), "premise: the list holds four places").toBe(4)
  await j.clickByMouse(".ng-logo", "the drawer icon")
  for (let k = 0; k < 2 && (await page.evaluate((lid) => (window as W).__neural._listFocusId !== lid, id)); k++) {
    for (let t = 0; t < 3; t++) {   // the drawer's list may re-render under the scroll (its row replaced): ask for the row again
      try { await page.locator(`[data-list-open="${id}"]`).scrollIntoViewIfNeeded({ timeout: 5000 }); break } catch { await j.advance(300) }
    }
    await j.clickByMouse(`[data-list-open="${id}"]`, "the list's chevron")
  }
  expect(await page.evaluate(() => (window as W).__neural._listFocusId), "premise: the list's press lit it").toBe(id)
  await walk(page, j, "list", null)
})

test("a shared class's link: a press on a lit place beside its drawer stages there, the board held, and keeps the class lit (H1)", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  const code = await page.evaluate(() => {
    const a = (window as W).__neural, lid = a.newList()
    for (const k of ["Mount|Top", "Side Control|Top", "Knee on Belly|Top", "North-South|Top", "Closed Guard|Bottom", "Half Guard|Bottom"]) { const i = a.nodeForKey(k); if (i != null && i >= 0) a.addToList(a.nodes[i].id, lid) }
    return a.listShareCode(lid) as string
  })
  // the site serves `/l/<code>` with its link shell (source/public/l.html); the test server serves files only
  const shell = readFileSync(`${__dirname}/../../source/public/l.html`)
  await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))
  await j.boot(`/l/${code}`)
  await j.advance(3000)
  const before = await lit(page)
  expect({ drawer: before.drawer, lit: before.set.split(",").length }, "premise: the class's drawer open at arrival, its six places lit").toEqual({ drawer: true, lit: 6 })
  const n0 = await staged(page)
  const one = await pressLit(page, j, [], "a shared class, the first press")
  const after1 = await at(page)
  expect({ staged: (await staged(page)) - n0, there: [one.idx, one.pi].includes(after1.focus) && after1.staged },
    "a shared class: the press stages the roll there, as on dev").toEqual({ staged: 1, there: true })
  expect(await lit(page), "a shared class: the drawer closes, and what lit the map stays").toEqual({ ...before, drawer: false })
  await j.advance(2000)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return { stands: a.currentPos as number, paused: !!a.paused, played: !!a._played } }),
    "a shared class: the board holds its clock there").toEqual({ stands: after1.focus, paused: true, played: false })
  expect(await lit(page), "a shared class: and the map is still lit by it").toEqual({ ...before, drawer: false })
  expect(errors, "no page error").toEqual([])
})

/**
 * N3 (PR #513's independent reader, Re-check 2): A SYSTEM'S PREVIEW DOES NOT PLAY ON IN THE SHUT DRAWER. H1's close (a press on the
 * map, `setDeckOpen(false, 1)`) keeps what lit the map and, with it, the System's preview mounted (`applyDeckVisibility` skips
 * `clearFocus`, whose `_stopSystemPreview` the drawer's own close runs), so a preview the player had unmuted played on with no
 * control on screen while the new roll staged. The keep close now PAUSES it and keeps it mounted (H1's "the preview kept"
 * stands): opened again, the drawer shows it where it was, paused; the drawer's own close (its ✕) still stops it whole. A preview
 * whose player comes ready after such a close is paused as it arrives.
 * The harness serves no provider (every request off the site is answered by it, never fetched), so the player here is a fixture
 * of the provider's own API (Bunny's player.js, this System's provider, as systems-surface.spec.ts serves it), the calls the
 * System's preview receives logged ("play" for the autoplay its embed asks for, at ready); the iframe's page is a stub. The app
 * reaches it only through the preview's handle (system-preview.src.js: `destroy`, and now `pause`).
 * THE CLAIMS, at 1440x900 by mouse, on the System's guide: (1) its preview playing, a press on a lit place beside the drawer stages
 * there and closes the drawer (H1), the preview still mounted, and the player is told to pause and nothing else; nothing plays it
 * while the drawer is shut; the drawer opened again shows the same preview, still paused; its ✕ then stops it. (2) The player's
 * script held until the same press has shut the drawer, then let through: it comes ready, its autoplay starts, and it is paused
 * at once. RED WITHOUT EACH HALF (8 Dec 2026, each built alone and run after a green control, the served neural.js the mutant's
 * by sha256, the build back byte-identical after): MN3, the keep close's pause removed → red at (1) "the shut drawer's preview
 * is told to pause, and nothing else" (["play"] alone), (2) green; MN3b, the ready's pause removed → red at (2) "it comes ready,
 * its autoplay starts, and it is paused at once" (["play"] alone for 5 s), (1) green.
 */
async function fakePlayer(page: Page, gate: Promise<void> | null = null) {
  await page.route(/https:\/\/(iframe\.mediadelivery\.net|player\.mediadelivery\.net)\/embed\//, (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>Synthetic official player fixture.</p>" }))
  await page.route("https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js", async (r) => {
    if (gate) await gate
    await r.fulfill({ contentType: "application/javascript", body: `
      window.__playerCalls = window.__playerCalls || [];
      window.playerjs = { Player: class {
        constructor(frame) { this.callbacks = {}; this.mine = !!(frame && frame.closest && frame.closest("[data-system-media]")); }
        log(c) { if (this.mine) window.__playerCalls.push(c); }
        on(name, callback) { this.callbacks[name] = callback; if (name === "ready") Promise.resolve().then(() => { if (this.callbacks[name] === callback) { this.log("play"); callback(); } }); }
        off(name) { delete this.callbacks[name]; }
        pause() { this.log("pause"); }
        play() { this.log("play"); }
      } };` })
  })
}
const calls = (page: Page) => page.evaluate(() => [...((window as W).__playerCalls || [])] as string[])
async function systemGuide(page: Page, j: ReturnType<typeof journey>, gate: Promise<void> | null = null) {
  await j.boot("/" + SYSTEM, { beforeNavigate: () => fakePlayer(page, gate) })
  await expect.poll(() => page.evaluate(() => (window as W).__neural._systemId), { timeout: 20_000, message: "premise: the System's page opened its System" }).toBe(SYSTEM)
  await studyTools(page, j)
  await expect(page.locator(`[data-system-detail="${SYSTEM}"]`), "premise: the drawer shows the System's guide").toBeVisible()
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; (window as W).__keptPreview = a._systemMedia ? a._systemMedia.el : null; return !!a._systemMedia?.handle }),
    { timeout: 20_000, message: "premise: the guide's preview is mounted" }).toBe(true)
  await j.advance(2500)   // the lit set's camera flight (`frameNodes`)
}
test("a System's preview pauses in the drawer a press on the map shut, stays mounted, and is there paused when it opens again (N3)", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const j = journey(page)
  await systemGuide(page, j)
  await expect.poll(() => calls(page), { message: "premise: the preview plays (its player ready, the embed's autoplay)" }).toEqual(["play"])
  const before = await lit(page), n0 = await staged(page)
  const one = await pressLit(page, j, [], "a System, its preview playing")
  const after1 = await at(page)
  expect({ staged: (await staged(page)) - n0, there: [one.idx, one.pi].includes(after1.focus) && after1.staged }, "premise: the press stages the roll there (H1)").toEqual({ staged: 1, there: true })
  expect(await lit(page), "the drawer closes, and the System, its light and its preview (the same element, mounted) stay (H1)").toEqual({ ...before, drawer: false })
  expect(await calls(page), "the shut drawer's preview is told to pause, and nothing else").toEqual(["play", "pause"])
  await j.advance(3000)
  expect(await calls(page), "nothing plays it while the drawer is shut").toEqual(["play", "pause"])
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(`[data-system-detail="${SYSTEM}"]`), "the drawer opened again is on the System's guide").toBeVisible()
  expect(await page.evaluate(() => { const a = (window as W).__neural, el = a._systemMedia?.el as HTMLElement | undefined; return { same: !!el && el === (window as W).__keptPreview && el.isConnected, shown: !!el && el.getBoundingClientRect().height > 0 } }),
    "the same preview, shown").toEqual({ same: true, shown: true })
  expect(await calls(page), "and still paused: opening the drawer plays nothing").toEqual(["play", "pause"])
  await j.clickByMouse(".ng-explorer-close", "the drawer's ✕"); await j.advance(300)
  expect(await page.evaluate(() => ({ media: (window as W).__neural._systemMedia, mounted: !!(window as W).__keptPreview?.isConnected })), "the drawer's ✕ still stops the preview whole, as before").toEqual({ media: null, mounted: false })
  expect(errors, "no page error").toEqual([])
})
test("a System's preview whose player comes ready after a press on the map shut its drawer is paused as it arrives (N3)", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  let release!: () => void
  const gate = new Promise<void>((done) => { release = done })
  const j = journey(page)
  await systemGuide(page, j, gate)
  expect(await calls(page), "premise: the player's script is held: nothing ready, nothing played").toEqual([])
  const before = await lit(page)
  await pressLit(page, j, [], "a System, its player not yet ready")
  expect(await lit(page), "premise: the drawer closed, the preview kept (H1)").toEqual({ ...before, drawer: false })
  release()
  await expect.poll(() => calls(page), { message: "it comes ready, its autoplay starts, and it is paused at once" }).toEqual(["play", "pause"])
  await j.advance(3000)
  expect(await calls(page), "and stays paused while the drawer is shut").toEqual(["play", "pause"])
  expect(errors, "no page error").toEqual([])
})
