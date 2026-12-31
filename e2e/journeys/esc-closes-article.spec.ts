import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * ESC CLOSES THE OPEN ARTICLE (ESC1, v1.343.0)
 *
 * The owner, 1 Dec 2026: "pressing Esc should close current article (also change url without reloading the whole page and zoom
 * out slowly to reveal all nodes as visible in the viewport basically".
 *
 * WHAT IT WAS (measured on v1.308.0 at 1440x900 and 390x631): with nothing above the page, Esc did nothing; the ladder in
 * `_onKey` ended at the drawer. NOW its last rung is the page: the bare map's own close (`_closePage`: the page whole, free
 * roam, `/` pushed with the close's mark), then a pull-back over NG_ESC_PULL seconds of the frame clock to the Principle
 * map's whole-map fit (`_pullBack`).
 *
 * THE CLAIMS, by real keys and a real mouse on the real page (its article, its question and its videos are routed, not the
 * harness's empty ones; the video provider is the hermetic fixture of video-theater.spec.ts):
 *  1. One press per layer, top first: Esc with the video player open closes only the player; with the drawer open (the keys
 *     out of its search field), only the drawer; then Esc closes the page whole. The address is the map's (`/`), pushed as a new entry; the app, its canvas and
 *     its drawing context are the SAME objects, the window was not reloaded and the app was not fetched again.
 *  2. The camera TRAVELS: on the frame after the press it has barely moved, half way through it is half way (in log width),
 *     and it comes to rest at the end with every node the map draws inside the visible map (below the top row, beside the
 *     drawer, above any bottom row), at 1440x900 and at 390x631. And it STAYS when the camera's 7 s lease ends: a staged
 *     board's framing (`stagedIdle`) used to fly it back to the closed page's node at reading zoom, after Esc and after the
 *     map press alike (measured on v1.308.0: Esc's 2241 → 147, the press's 220 → 147, at 8 s). Free roam now ends that
 *     framing (`_enterRoam`); the map press's half is claim 7.
 *  3. Back brings the page back whole; Forward closes it again.
 *  4. A drag mid-flight takes over: the camera stays at the zoom the drag found and moves no more after it.
 *  5. Esc in the search field closes the drawer, never the page.
 *  6. Reduced motion: the final framing on the first frame, and no travel after it (the camera is snapped there: a flight of
 *     zero length once sent the zoom out to 31 million and back over 3 s).
 *  7. The map press (`_tapBackground`, the same close): its camera stays where the press left it once the lease ends.
 *
 * §6.3's traps, as kept: keys are the keyboard's, the drag is the mouse's at a measured point the canvas owns; node points are
 * projected through the frame's own lift (`_LY`), never `n.y`; the camera is read from `cam` (what is drawn), never from
 * `camTarget`; reduced motion by `page.emulateMedia`, never the fixture option (§6.4).
 *
 * Mutants (each alone, in the served bundle, a clean control first): see docs/Changelog-Archive.md, ESC1, for the table.
 *   E1 the player's Esc goes on down the ladder (its `return` dropped) → claim 1 at "Esc closes only the video player"
 *   E2 the drawer and the page in one press (the rung's `else` dropped) → claim 1 at "Esc closes only the drawer"
 *   E3 the address not written → claim 1 at "the address is the map's"
 *   E4 a reload on close (`location.assign`) → claim 1 at "the same app, not reloaded, not fetched again"
 *   E5 the camera jumps (snapped onto the whole map at the press) → claim 2 at "the frame after the press: the camera has
 *      barely moved"
 *   E6 a press mid-flight ignored (`_pullStop` off the pointerdown) → claim 4 at "the zoom stays where the drag took it"
 *   E7 reduced motion ignored → claim 6 at "the final framing on the first frame"
 *   E8 no pull-back at all (the press's small framing) → claim 2 at "every node the map draws is inside the visible map"
 *   E9 free roam keeps the staged framing (`_enterRoam`'s `_stagedCamFree = false` dropped) → claim 2 at "the whole map stays
 *      after the camera's lease has ended", and claim 7 at "the map press's camera stays after its lease"
 * NOT COVERED: `!typing` on the rung. Every text field today is in the drawer (whose rung takes Esc first) or stops Esc itself
 * (the list fields), so no journey reaches the guard; it stays as the rule for a field outside the drawer. A Principle, a
 * Learning entry or a System page (Esc stops where the map press stops: free-roam-article.spec.ts pins that `_closePage` does);
 * a held Esc's repeats (`e.repeat`, read, not driven); a phone (it has no Esc).
 */

type W = any
const PATH = "/Transitions/Knee-Slice-Pass/Attacker"
const PLAY = "[data-land-film]:not([data-reference-film]) [data-film-play]"
const THEATER = ".ng-video-theater"
const api = `window.__players=[]; window.YT={Player:function(host,opts){
  const f=document.createElement('iframe'), r={vars:opts.playerVars,play:0,destroy:0};
  window.__players.push(r); f.src='https://www.youtube.com/embed/'+opts.videoId;
  this.getIframe=()=>f; this.playVideo=()=>{r.play++}; this.pauseVideo=()=>{};
  this.destroy=()=>{r.destroy++; f.remove()}; f.onload=()=>opts.events.onReady({target:this});
  host.replaceWith(f);
}}; window.onYouTubeIframeAPIReady();`

/** what of the page is on the screen (boxes with a size, not hidden), and the browser's own address and history */
const seen = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  if (!a || !a.nodes || !a.cam || !a.optionsRef?.current || a.__ngDestroyed) return null as never
  const on = (el: Element | null | undefined) => {
    if (!el || !el.isConnected || el.closest("[hidden]")) return false
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
    return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && cs.display !== "none"
  }
  return {
    sections: [...document.querySelectorAll("[data-reader-body] > [data-section-type]")].filter(on).length,
    question: on(a._landEl), videos: on(a._landFilmEl),
    hand: [...(a.optionsRef.current as HTMLElement).querySelectorAll("[data-tech]")].filter(on).length,
    index: on(document.querySelector(".ng-reader-toc")), player: !!document.querySelector(".ng-video-theater"),
    address: location.pathname, entries: history.length, mark: !!history.state?.ngMap, roam: !!a._roam, drawer: !!a.deckShown,
  }
})
/** the camera as drawn, and every node the map draws checked against the visible map: below the top row, right of the drawer,
 *  above any bottom row on the screen (each a measured box); points through the frame's own lift (CLAUDE.md 6.2) */
const view = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, ly = a._LY || ((q: W) => q.y)
  const shown = (el: HTMLElement | null | undefined) => !!el && el.isConnected && el.getClientRects().length > 0 && el.offsetHeight > 0
    && getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none"
  const top = Math.max(c.top, ...[".ng-logo", ".ng-search"].map((q) => (document.querySelector(q) as HTMLElement)?.getBoundingClientRect().bottom || 0))
  const left = c.left + a._paneLayout().left
  const rows = [a._landEl, a._landFilmEl, a._layerDockEl, ...[...(a.optionsRef.current as HTMLElement).querySelectorAll("[data-tech]")]].filter(shown)
  const bottom = Math.min(c.bottom, ...rows.map((el: HTMLElement) => el.getBoundingClientRect().top))
  let n = 0, out = 0
  const far: string[] = []
  for (const q of a.nodes) {
    if (!a.rsAllowsIdx(q.idx)) continue
    n++
    const x = c.left + a.W / 2 + (q.x - a.cam.cx) * s, y = c.top + a.H / 2 + (ly(q) - a.cam.cy) * s
    if (x < left || x > c.right || y < top || y > bottom) { out++; if (far.length < 3) far.push(q.id + "@" + Math.round(x) + "," + Math.round(y)) }
  }
  return { vw: a.cam.vw as number, cx: a.cam.cx as number, cy: a.cam.cy as number, n, out, far, rect: [Math.round(left), Math.round(top), Math.round(c.right), Math.round(bottom)], rows: rows.length }
})
const frames = (page: Page, ms: number) => page.evaluate((ms) => { const a = (window as W).__neural; if (a && a.nodes && a.cam && !a.__ngDestroyed) a.advance(ms) }, ms)
/** a point of bare map: the canvas owns it and the ring 14 px around it, and the app's own picker finds no node at any of them */
const bare = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ring = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [10, 10], [-10, 10], [10, -10], [-10, -10]]
  try {
    for (let y = innerHeight - 60; y > 90; y -= 17) for (let x = Math.round(innerWidth / 2); x < innerWidth - 40; x += 19) {
      if (!ring.every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy) === a.canvas)) continue
      if (ring.every(([dx, dy]) => { a._hover = null; a._updateHover({ type: "pointerup", clientX: x + dx, clientY: y + dy }); return !a._hover || a._hover.idx < 0 })) return { x, y }
    }
    return null
  } finally { a._hover = was }
})

/** the page as loaded, with its real article, question and videos (and the hermetic video provider); every part a premise */
async function arrived(page: Page) {
  const j = journey(page)
  await j.boot(PATH, { beforeNavigate: async (p) => {
    await p.route("**/static/neural/content/*.json", (route) => route.continue())
    await p.route("https://www.youtube.com/iframe_api", (route) => route.fulfill({ contentType: "text/javascript", body: api }))
    await p.route("https://www.youtube.com/embed/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Provider transport fixture</title><button>Player control</button>" }))
  } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.advance(1500)
  await j.readerLayoutSettled()
  await expect.poll(async () => { await j.advance(200); const s = await seen(page); return s.sections > 3 && s.question && s.videos && s.hand > 0 }, { message: "premise: the page is up whole: its sections, its question, its videos and its hand" }).toBe(true)
  const s = await seen(page)
  expect([s.address, s.roam, s.drawer], "premise: the page's address, a place, the drawer shut").toEqual([PATH, false, false])
  return j
}
const NOTHING = { sections: 0, question: false, videos: false, hand: 0, index: false }
const partsOf = (s: W) => ({ sections: s.sections, question: s.question, videos: s.videos, hand: s.hand, index: s.index })
/** the camera's progress from `a` to `b` in log width (the zoom a player sees) */
const progress = (a: { vw: number }, b: { vw: number }, now: { vw: number }) => Math.log(now.vw / a.vw) / Math.log(b.vw / a.vw)

test.describe("Esc closes the open article, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("one press per layer: the player, the drawer, then the page; the same app at the map's address; the camera travels to the whole map; Back and Forward", async ({ page }) => {
    const j = await arrived(page)
    const fetched: string[] = []
    let listen = false
    page.on("request", (r) => { if (listen && /\/static\/neural\/app\/neural\.js|\.html(\?|$)|\/Transitions\/Knee-Slice-Pass\/Attacker(\?|$)|\/(\?|$)/.test(new URL(r.url()).pathname + new URL(r.url()).search)) fetched.push(r.url()) })
    await page.evaluate(() => { const a = (window as W).__neural; (window as W).__escWindow = 1; a.__escMark = 1; (window as W).__escCanvas = a.canvas; (window as W).__escCtx = a.ctx })

    // the video player is above the page: Esc closes it, and only it
    await j.scrollTo(PLAY, { what: "the move's own video" })   // v1.435.0: in the article, under the first screen
    await j.clickByMouse(PLAY, "the move's own video")
    await expect(page.locator(THEATER), "premise: the player is open").toHaveCount(1)
    await page.locator(THEATER).evaluate(async (d) => { await Promise.all(d.getAnimations().map((x) => x.finished)) })
    await page.keyboard.press("Escape")
    await expect(page.locator(THEATER), "Esc closes only the video player: it is shut").toHaveCount(0)
    await frames(page, 300)
    let s = await seen(page)
    expect([s.address, s.roam, s.sections > 3, s.question, s.hand > 0], "Esc closes only the video player: the page is whole").toEqual([PATH, false, true, true, true])

    // the drawer is above the page: Esc closes it, and only it
    await j.clickByMouse(".ng-logo", "the drawer button")
    await expect.poll(async () => { await frames(page, 100); return (await seen(page)).drawer }, { message: "premise: the drawer is open" }).toBe(true)
    // the logo hands a desktop's keys to the search field (`toggleExplorer`), where Esc is the field's (the search test below);
    // Tab takes them out of the field (measured: to the page, a second Tab to the drawer's first row), so this press is the
    // drawer's rung alone, with no text field to guard the page (mutant E2 survived without it)
    await page.keyboard.press("Tab")
    await frames(page, 100)
    expect(await page.evaluate(() => { const t = document.activeElement as HTMLElement | null; return !!t && !(t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) }),
      "premise: the keys are out of the search field").toBe(true)
    await page.keyboard.press("Escape")
    await frames(page, 300)
    s = await seen(page)
    expect([s.drawer, s.address, s.roam, s.sections > 3, s.question, s.hand > 0], "Esc closes only the drawer: it is shut and the page is whole").toEqual([false, PATH, false, true, true, true])
    await frames(page, 600)
    const entries = s.entries, before = await view(page)

    // nothing is above the page: Esc closes it
    listen = true
    await page.keyboard.press("Escape")
    s = await seen(page)
    expect(partsOf(s), "Esc closes the page: nothing of it is left on the screen").toEqual(NOTHING)
    expect([s.address, s.mark, s.entries], "the address is the map's, written as a new entry with the close's mark").toEqual(["/", true, entries + 1])
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a.__escMark === 1, (window as W).__escWindow === 1, a.canvas === (window as W).__escCanvas, a.ctx === (window as W).__escCtx, !!a.canvas.isConnected] }),
      "the same app, not reloaded, not fetched again: the app, the window, the canvas and its drawing context are the ones before").toEqual([true, true, true, true, true])

    // the camera travels: the frame after the press, a quarter, half, three quarters, the end, and at rest
    await frames(page, 17)
    const first = await view(page)
    const at: W[] = []
    for (const ms of [608, 625, 625, 625, 1000]) { await frames(page, ms); at.push(await view(page)) }
    const rest = at[at.length - 1], end = at[at.length - 2]
    const p = (v: W) => progress(before, rest, v)
    expect([rest.n > 1000, rest.out, rest.far], `every node the map draws is inside the visible map ${JSON.stringify(rest.rect)}`).toEqual([true, 0, []])
    expect(rest.vw / before.vw, "premise: the camera pulled back (the whole map is several times wider than the page's view)").toBeGreaterThan(4)
    expect(p(first), "the frame after the press: the camera has barely moved (it travels, it does not jump)").toBeLessThan(0.05)
    expect([p(at[0]) > 0.05, p(at[0]) < 0.4], "a quarter of the way: under way, not near the end").toEqual([true, true])
    expect([p(at[1]) > 0.3, p(at[1]) < 0.75], "half way: about half the zoom").toEqual([true, true])
    expect(p(at[2]), "three quarters of the way: most of the zoom").toBeGreaterThan(0.6)
    expect(Math.abs(p(end) - 1), "at the end of the pull-back it has arrived").toBeLessThan(0.02)
    expect(Math.abs(end.vw - rest.vw) / rest.vw, "and comes to rest there").toBeLessThan(0.002)
    expect(fetched, "nothing of the app or the page was fetched again by the close").toEqual([])
    listen = false
    // ...and it stays: the pull-back's lease ends at 7 s and nothing takes the camera back to the page's node
    await frames(page, 6000)
    const late = await view(page)
    expect([Math.abs(late.vw - rest.vw) / rest.vw < 0.002, late.out], "the whole map stays after the camera's lease has ended").toEqual([true, 0])

    // Back brings the page back whole; Forward closes it again (the app that is up answers each step, as for the map press: v1.435.8)
    await page.evaluate(() => { (window as W).__neural.__escOld = true })
    await page.goBack()
    await expect.poll(async () => { await frames(page, 300); const n = await page.evaluate(() => { const a = (window as W).__neural; return !!a && a.__escOld && !!a.nodes && !!a.cam }); if (!n) return false; const t = await seen(page); return !!t && t.address === PATH && t.sections > 3 && !t.roam }, { message: "Back brings the page back whole, at its address", timeout: 30000 }).toBe(true)
    await page.evaluate(() => { (window as W).__neural.__escOld = true })
    await page.goForward()
    await expect.poll(async () => { await frames(page, 300); const n = await page.evaluate(() => { const a = (window as W).__neural; return !!a && a.__escOld && !!a.nodes && !!a.cam }); if (!n) return false; const t = await seen(page); return !!t && t.address === "/" && t.sections === 0 && !t.question && t.hand === 0 }, { message: "Forward closes it again", timeout: 30000 }).toBe(true)
  })

  test("a drag mid-flight takes over: the camera stays where the drag leaves it", async ({ page }) => {
    await arrived(page)
    const before = await view(page)
    await page.keyboard.press("Escape")
    await frames(page, 700)
    const mid = await view(page)
    expect([mid.vw > before.vw * 1.05, (await seen(page)).address], "premise: the pull-back is under way").toEqual([true, "/"])   // 1.05, not the 1.3 of before v1.439.0: a place stands farther out itself, so the way to the whole map is shorter. A map at rest does not move at all, so 5 % is the pull-back and nothing else
    const at = await bare(page)
    expect(at, "premise: a point of bare map to drag from").not.toBeNull()
    await page.mouse.move(at!.x, at!.y); await page.mouse.down()
    for (let i = 1; i <= 6; i++) { await page.mouse.move(at!.x - i * 10, at!.y - i * 4); await frames(page, 17) }
    await page.mouse.up()
    await frames(page, 17)
    const dropped = await view(page)
    await frames(page, 2500)
    const after = await view(page)
    expect(Math.abs(after.vw - dropped.vw) / dropped.vw, "the zoom stays where the drag took it").toBeLessThan(0.002)
    expect(Math.hypot(after.cx - dropped.cx, after.cy - dropped.cy) * 1440 / after.vw, "and the map moves no more after the drag (px)").toBeLessThan(1)
    expect(dropped.vw < mid.vw * 1.6, "premise: the drag came before the pull-back's end").toBe(true)
  })

  test("Esc in the search field closes the drawer, never the page", async ({ page }) => {
    const j = await arrived(page)
    await page.keyboard.press("/")
    await expect(page.locator(".ng-explorer-search input"), "premise: the search field has the keys").toBeFocused()
    await page.keyboard.type("arm")
    await page.keyboard.press("Escape")
    await j.advance(300)
    const s = await seen(page)
    expect([s.drawer, s.address, s.roam, s.sections > 3, s.question], "the drawer is shut and the page is whole, at its address").toEqual([false, PATH, false, true, true])
  })

  test("reduced motion: the final framing on the first frame, and no travel after it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await arrived(page)
    expect(await page.evaluate(() => (window as W).__neural._reducedMotion()), "premise: the app reads reduced motion").toBe(true)
    await page.keyboard.press("Escape")
    await frames(page, 17)
    const first = await view(page)
    await frames(page, 3000)
    const rest = await view(page)
    expect(Math.abs(first.vw - rest.vw) / rest.vw, "the final framing on the first frame").toBeLessThan(0.002)
    expect(Math.hypot(first.cx - rest.cx, first.cy - rest.cy) * 1440 / rest.vw, "the final framing on the first frame (px)").toBeLessThan(1)
    expect([rest.out, rest.far], "every node the map draws is inside the visible map").toEqual([0, []])
  })
  test("the map press: its camera stays where the press left it after the lease ends", async ({ page }) => {
    await arrived(page)
    const at = await bare(page)
    expect(at, "premise: a point of bare map to press").not.toBeNull()
    await page.mouse.click(at!.x, at!.y)
    await frames(page, 300)
    const s = await seen(page)
    expect([partsOf(s), s.address, s.roam], "premise: the press closed the page").toEqual([NOTHING, "/", true])
    await frames(page, 2500)
    const settled = await view(page)
    await frames(page, 7000)
    const late = await view(page)
    expect([Math.abs(late.vw - settled.vw) / settled.vw < 0.002, Math.hypot(late.cx - settled.cx, late.cy - settled.cy) * 1440 / late.vw < 1],
      `the map press's camera stays after its lease (vw ${Math.round(settled.vw)} → ${Math.round(late.vw)})`).toEqual([true, true])
  })
})

test.describe("Esc closes the open article, 390x631", () => {
  test.use({ viewport: { width: 390, height: 631 } })

  test("the page closes and the camera comes to rest with every node inside the visible map", async ({ page }) => {
    await arrived(page)
    const before = await view(page)
    await page.keyboard.press("Escape")
    const s = await seen(page)
    expect([partsOf(s), s.address], "Esc closes the page, and the address is the map's").toEqual([NOTHING, "/"])
    await frames(page, 17)
    const first = await view(page)
    await frames(page, 3500)
    const rest = await view(page)
    expect([rest.n > 1000, rest.out, rest.far], `every node the map draws is inside the visible map ${JSON.stringify(rest.rect)}`).toEqual([true, 0, []])
    expect(progress(before, rest, first), "the frame after the press: the camera has barely moved").toBeLessThan(0.05)
  })
})
