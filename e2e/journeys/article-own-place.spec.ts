import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * AN ARTICLE STANDS UNDER ITS OWN PLACE'S NAME OR NOT AT ALL (v1.430.8). A landing names its place at once and asks for its article a frame
 * and a timer later (`_queueReader`). Until then the reader held the last place's page: on a phone with a slow processor its first lines
 * stood under the new name for 0.15 to 0.3 s, then went. Here the ask is held back, so that moment lasts as long as the test looks, and
 * EVERY animation frame from the landing on is read: is the article, or the index beside it, of another place and on the screen?
 *
 * WITH THE CARD PUT AWAY the landing itself lays nothing out (the reader's layout comes a frame later), so there the landing's own word to
 * the reader is all that keeps that one frame clean.
 *
 * MUTANTS (in the served reader.js and neural.js): the article is left out of `turn` → "no frame shows the last place's article", every
 * case; the index is left out → "nor its index", the wide screen; the reader is not told at the landing (`_queueReader`) → the card put
 * away, one frame; `open` does not say that a page has come → "an article opened beside the board shows". NOT A KILL, and none is owed: `turn`
 * asking for `_landIdx` too is the same rule, the app has written it by then.
 */
const HOME = "Mount Top", MOVE = "Gift Wrap"

/** The landing's ask for its article waits for `__open`; each frame is read from the next landing on. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as any, a = w.__neural, read = a._readArticle, left = a._landIdx, L: any = (w.__frames = { n: 0, place: 0, article: 0, index: 0, first: null })
  let back = true
  a._readArticle = function (...x: any[]) { if (x[1] !== false || !back) { back = false; return read.apply(this, x) } w.__open = () => { back = false; read.apply(this, x) } }
  const inView = (e: any) => { if (!e?.isConnected) return false; const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && b.top < innerHeight && b.bottom > 0 }
  const shown = (e: any) => { if (!inView(e) || getComputedStyle(e).visibility !== "visible") return false; let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o > 0.02 }
  const tick = () => {
    if (!back) return
    requestAnimationFrame(tick)
    const r = a._reader, hit = a._nodeAndRoleForPath(r.path), body = r.articleEl.querySelector("[data-reader-body]"), part = [...(body?.children || [])].find(inView)
    if (a._landIdx == null || a._landIdx === left || hit?.idx === a._landIdx) return
    L.n++
    if (part) { L.place++; if (shown(part)) { L.article++; L.first ??= (part as HTMLElement).innerText.slice(0, 60) } }
    if (r.contents && !r.contents.hidden && shown(r.contents)) L.index++
  }
  requestAnimationFrame(tick)
})
const now = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, r = a._reader, i = a._landIdx, hit = r.path && a._nodeAndRoleForPath(r.path), b = r.articleEl.getBoundingClientRect()
  return { ready: r.root.dataset.readerReady, own: hit?.idx === i, path: r.path as string, article: getComputedStyle(r.articleEl).visibility, index: r.contents && !r.contents.hidden ? getComputedStyle(r.contents).visibility : "none", high: b.height > 100 }
})
const frames = (page: Page) => page.evaluate(() => ({ ...(window as any).__frames }))

for (const [width, height, touch] of [[1440, 900, false], [390, 631, true]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

  const home = async (page: Page) => {
    const j = journey(page)
    await j.boot("/")
    await j.land(HOME)
    await j.readerLayoutSettled()
    await expect.poll(() => now(page), { message: "premise: the first landing's own article is there" }).toMatchObject({ ready: "true", own: true, article: "visible", high: true, index: width > 1350 ? "visible" : "none" })
    await watch(page)
    return j
  }
  /** the new place's hand is up and its article still held back: two seconds of frames, as many as there are */
  const looked = async (j: ReturnType<typeof journey>, page: Page) => {
    for (let i = 0; i < 80 && (await frames(page)).n < 40; i++) { await j.advance(100); await page.waitForTimeout(25) }
    const f = await frames(page)
    console.log(`${width}: ${f.n} frames from the landing on, the last place's article within the screen in ${f.place}, shown in ${f.article} (${f.first}), its index in ${f.index}`)
    expect(f.n, "premise: frames were read with the article held back").toBeGreaterThan(20)
    expect(f.place, "premise: the last place's article lies within the screen, so it would be seen").toBeGreaterThan(5)
    expect(f.article, "no frame shows the last place's article").toBe(0)
    expect(f.index, "nor its index").toBe(0)
  }
  const opens = async (page: Page) => {
    await page.evaluate(() => (window as any).__open())
    await expect.poll(() => now(page), { message: "its own article is there" }).toMatchObject({ ready: "true", own: true, article: "visible", high: true, index: width > 1350 ? "visible" : "none" })
  }

  test("a move's landing: no frame shows the article of the place you left, then its own opens", async ({ page }) => {
    test.setTimeout(90_000)
    const j = await home(page)
    for (const [tag, values] of Object.entries({ resolve: [0.001], outcome: [0] })) await j.rig(tag, values)
    await j.pick(MOVE)
    for (let i = 0; i < 60 && !(await frames(page)).n; i++) await j.advance(250)
    await looked(j, page)
    await opens(page)
    const film = () => page.evaluate(() => { const f = (window as any).__neural._landFilmEl; return !!f?.isConnected && !f.hidden && f.getClientRects().length > 0 })
    await expect.poll(film, { message: "premise: the landing's film is there" }).toBe(true)
    // the practice card's "Show article" asks so (master-list.src.js): no intent, no landing, the last landing's request still standing
    const path = await page.evaluate(() => { const a = (window as any).__neural, p = a._nodeUrlPath(a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === "Side Control Top")); a._readArticle(p, false, false); return p })
    await expect.poll(() => now(page), { message: "an article opened beside the board shows" }).toMatchObject({ ready: "true", own: false, path, article: "visible", high: true })
    await j.readerLayoutSettled()
    expect(await film(), "and the landing's film is folded away while another place's article is read").toBe(false)
  })

  test("with the card put away: no frame shows the article of the place you left", async ({ page }) => {
    test.setTimeout(90_000)
    const j = await home(page)
    await page.evaluate(() => (window as any).__neural.setLayer("card", false, "test"))
    for (const [tag, values] of Object.entries({ resolve: [0.001], outcome: [0] })) await j.rig(tag, values)
    await j.pick(MOVE)
    for (let i = 0; i < 60 && !(await frames(page)).n; i++) await j.advance(250)
    expect(await page.evaluate(() => { const a = (window as any).__neural; return [a._layerOn("card"), !!a._landEl] }), "premise: this landing builds no card").toEqual([false, false])
    await looked(j, page)
    await opens(page)
  })

  test("a new roll's start: no frame shows the article of the last roll's place, and a page you ask for in that moment shows", async ({ page }) => {
    test.setTimeout(90_000)
    const j = await home(page)
    for (const [tag, value] of Object.entries({ "ai-skill": 0.5, role: 0, "max-moves": 0.5 })) await j.rig(tag, [value])
    await page.evaluate(() => { const a = (window as any).__neural; a.rigStart(a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === "Side Control Top")); a.resetRoll() })
    for (let i = 0; i < 60 && !(await frames(page)).n; i++) await j.advance(250)
    await looked(j, page)
    await page.evaluate(() => (window as any).__neural._readArticle("/Principles/Base", true, true))
    await expect.poll(() => now(page), { message: "the page you asked for is there" }).toMatchObject({ ready: "true", path: "/Principles/Base", article: "visible", high: true })
  })
})
