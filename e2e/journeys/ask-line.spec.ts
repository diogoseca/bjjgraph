import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

// VIDEO3: real authored questions and native text line boxes, not layout arithmetic.
// The harness omits remote fonts/provider media; all bounds are relative to the
// rendered choices row and its existing spacing token. Owner images use a real browser.
// Source controls must reject a skipped desktop fit and a detached desktop hint.
// v1.435.0: THE LINE STANDS AFTER THE FILM, and the film after the choices (it stood 6px under the choices, in their own band on a computer, with the
// film under it or beside it). So its neighbours are the film above it and the article's first tile below, and it is reached by scrolling: what was
// measured against the choices' band is measured against the page's grid, and presses are sampled once a player's scroll has brought it up. A window
// at most 500px high keeps the line in the choices' band, and the row's padding for it: pinned there, by the last test.
const PATH = "/Positions/Side-Control/Bottom"
const ASK = "[data-land-ask-text]"
const GO = "[data-land-ask-go]"

async function boot(page: Page, width: number, height = 900) {
  await page.setViewportSize({ width, height })
  const j = journey(page)
  await j.boot(PATH, { beforeNavigate: async () => {
    await page.route("**/static/neural/content/*.json", route => route.continue())
  } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator(ASK)).toBeVisible()
  await j.readerLayoutSettled()
  return j
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const a = (window as any).__neural, row = a.optionsRef.current as HTMLElement
    const ask = document.querySelector("[data-land-ask-text]") as HTMLElement
    const go = document.querySelector("[data-land-ask-go]") as HTMLElement
    const boxes = (el: Element) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return [...range.getClientRects()].filter(b => b.width && b.height).map(b => b.toJSON())
    }
    // Only leaf text ranges count: the control's 44px padded hit target is not a line box.
    const text = boxes(ask)
    const label = [...go.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).flatMap(n => {
      const range = document.createRange(); range.selectNode(n)
      return [...range.getClientRects()].filter(b => b.width && b.height).map(b => b.toJSON())
    })
    const lines: { top: number, bottom: number }[] = []
    for (const b of [...text, ...label].sort((x, y) => x.top - y.top)) {
      const line = lines.find(l => b.top < l.bottom && b.bottom > l.top)
      if (line) { line.top = Math.min(line.top, b.top); line.bottom = Math.max(line.bottom, b.bottom) }
      else lines.push({ top: b.top, bottom: b.bottom })
    }
    const cards = [...row.querySelectorAll("[data-tech]")].map(c => ({
      id: c.getAttribute("data-tech"), box: c.getBoundingClientRect().toJSON()
    })).filter(c => c.box.width && c.box.height)
    if (!cards.length || !text.length || !label.length) throw Error("Missing painted choices or question text")
    const css = getComputedStyle(a._landEl)
    return { row: row.getBoundingClientRect().toJSON(), film: a._landFilmEl.getBoundingClientRect().toJSON(), cards, text, label, lines,
      full: ask.dataset.full || ask.textContent!, shown: ask.textContent!, link: go.textContent,
      padding: css.padding, token: parseFloat(css.getPropertyValue("--section-gap")),
      gap: ask.getBoundingClientRect().top - Math.max(...cards.map(c => c.box.bottom)), under: ask.getBoundingClientRect().top - a._landFilmEl.getBoundingClientRect().bottom,
      scroll: a._reader.root.scrollTop, clipped: ask.parentElement!.scrollWidth > ask.parentElement!.clientWidth + 1 }
  })
}

for (const width of [1024, 1440, 1920]) {
  test(`VIDEO3 at ${width}px the collapsed question is one hint line under the film, inside its edges`, async ({ page }) => {
    const j = await boot(page, width)   // every card's place is kept below
    const g = await geometry(page)
    await test.info().attach("collapsed-question", { body: JSON.stringify(g), contentType: "application/json" })
    expect(g.lines, "VIDEO3 the collapsed question and Answer for Points occupy one line").toHaveLength(1)
    expect(g.text).toHaveLength(1)
    for (const box of [...g.text, ...g.label]) {
      expect(box.top, "VIDEO3 the question stands under the film").toBeGreaterThanOrEqual(g.film.bottom)
      expect(box.left, "VIDEO3 the question stays inside the film's edges").toBeGreaterThanOrEqual(g.film.left - 2)
      expect(box.right, "VIDEO3 the question stays inside the film's edges").toBeLessThanOrEqual(g.film.right + 2)
    }
    expect(g.link).toBe("Answer for Points")
    expect(g.shown.length).toBeGreaterThan(3)
    // v1.253.0 (owner, 2026-11-09): the one-line tease spans the choices row, so the authored question (at most 100 characters in
    // the whole corpus) stands whole on it at every width here; it was "needs trimming" in a column. The fit's trim no longer meets
    // real content in columns, and nothing in this file covers it now.
    expect(g.shown, "the question stands whole on its one line").toBe(g.full)
    expect(g.clipped).toBe(false)
    expect(g.padding).toBe("0px 0px 0px 3px")
    expect(g.under, "VIDEO3 the hint keeps the parts' step under the film").toBeGreaterThanOrEqual(15)
    expect(g.under, "VIDEO3 the hint keeps the parts' step under the film").toBeLessThanOrEqual(16 + g.token + 1)
    await j.scrollTo(GO); await j.clickByMouse(GO)
    await j.readerLayoutSettled()
    await expect(page.locator(GO)).toHaveCount(0)
    const expanded = await page.evaluate(() => {
      const a = (window as any).__neural, row = a.optionsRef.current, q = a._landEl.querySelector("[data-land-q]")
      return { text: q.firstElementChild.textContent, inert: q.lastElementChild.inert,
        scroll: a._reader.root.scrollTop, played: !!a._played,
        cards: [...row.querySelectorAll("[data-tech]")].map((c: Element) => ({ id: c.getAttribute("data-tech"), top: c.getBoundingClientRect().top })) }
    })
    expect(expanded.text, "the expanded card restores the complete authored question").toBe(g.full)
    expect(expanded.inert).toBe(false)
    expect(expanded.played, "reading takes up the question without starting a roll").toBe(false)
    // the page scrolls, the choices move with it and by nothing else (fractions of a pixel are the scroller's own)
    expect(expanded.cards.map(c => c.id)).toEqual(g.cards.map(c => c.id))
    for (const [i, c] of expanded.cards.entries()) expect(c.top + expanded.scroll - g.scroll, "opening the question moves no choice").toBeCloseTo(g.cards[i].box.top, 0)
  })
}

// The link's 44px target has to fit between the choices and the film, and every neighbour keeps its own presses: 8px of
// it had lain over the bottom of the choice above, where a press opened the question instead of playing the move, and
// the first repair moved those 8px onto the film's Watch and Hide controls. elementFromPoint, because no press at a
// control's centre ever meets either. Tablets and short phones attach the line the same way, without the band; only a
// tall phone stands its two-line question apart.
for (const [width, height] of [[390, 631], [390, 844], [768, 900], [1024, 900], [1440, 900], [1920, 900]]) {
  test(`VIDEO3 at ${width}x${height} Answer for Points takes no press from the choices or the film`, async ({ page }) => {
    const j = await boot(page, width, height)
    const reach = await page.evaluate(() => { const r = document.querySelector("[data-land-ask-go]")!.getBoundingClientRect(); return r.top - Math.max(...[...(window as any).__neural.optionsRef.current.querySelectorAll("[data-tech]")].map((c: Element) => c.getBoundingClientRect().bottom)) })
    expect(reach, "VIDEO3 Answer for Points starts below the choices, a film away").toBeGreaterThan(150)
    await j.scrollTo("[data-land-ask-go]")
    const g = await page.evaluate(() => {
      const a = (window as any).__neural, row = a.optionsRef.current as HTMLElement
      const go = document.querySelector("[data-land-ask-go]") as HTMLElement
      const cards = [...row.querySelectorAll("[data-tech]")].filter(c => c.getBoundingClientRect().height)
      const film = a._landFilmEl as HTMLElement | null
      const sample = (el: Element, rows: number[]) => {
        const b = el.getBoundingClientRect(); let samples = 0, stolen = 0
        for (let x = b.left + 8; x < b.right - 8; x += 4) for (const y of rows) {
          const at = document.elementFromPoint(x, y)
          if (!at) continue
          samples++
          if (go.contains(at)) stolen++
        }
        return { samples, stolen }
      }
      const filmBottom = film ? film.getBoundingClientRect().bottom : null
      const onFilm = film ? sample(film, Array.from({ length: 12 }, (_, i) => filmBottom! - 1 - i)) : null
      go.focus({ preventScroll: true })
      const box = go.getBoundingClientRect(), ring = getComputedStyle(go, "::before")
      const range = document.createRange()
      range.selectNode([...go.childNodes].find(n => n.nodeType === Node.TEXT_NODE)!)
      const label = range.getBoundingClientRect()
      const f = film?.getBoundingClientRect()
      return { onFilm, filmBottom,
        overlapsFilm: !!f && box.left < f.right && f.left < box.right && box.top < f.bottom && f.top < box.bottom, layout: a._reader.game.dataset.mediaLayout,
        height: box.height, top: box.top, bottom: box.bottom, cardsBottom: Math.max(...cards.map(c => c.getBoundingClientRect().bottom)),
        focused: go.matches(":focus-visible"), ringStyle: ring.outlineStyle, label: { top: label.top, bottom: label.bottom },
        ring: { top: box.top + parseFloat(ring.top), bottom: box.bottom - parseFloat(ring.bottom) } }
    })
    expect(g.top, "VIDEO3 Answer for Points starts below the choices").toBeGreaterThanOrEqual(g.cardsBottom)
    expect(g.onFilm?.samples, "premise: this page shows its film").toBeGreaterThan(0)
    expect(g.onFilm!.stolen, "VIDEO3 Answer for Points takes no press from the film").toBe(0)
    expect(g.overlapsFilm, "VIDEO3 Answer for Points never overlaps the film").toBe(false)
    expect(g.top, "VIDEO3 Answer for Points starts under the film").toBeGreaterThanOrEqual(g.filmBottom! - .5)
    expect(g.height, "VIDEO3 the link keeps its 44px target").toBeGreaterThanOrEqual(44)
    expect(g.focused, "premise: the link shows keyboard focus").toBe(true)
    if (width <= 640 && height >= 700) return
    expect(g.ringStyle, "VIDEO3 the focus ring is drawn").toBe("solid")
    expect(g.ring.top, "VIDEO3 the focus ring stays on the label").toBeLessThanOrEqual(g.label.top)
    expect(g.ring.bottom, "VIDEO3 the focus ring stays on the label").toBeGreaterThanOrEqual(g.label.bottom)
    expect(g.ring.bottom - g.ring.top, "VIDEO3 the focus ring stays on the label").toBeLessThanOrEqual(g.label.bottom - g.label.top + 12)
  })
}

// With the film closed the next thing under the link is the article's ✕. Their boxes overlap in a corner neither one
// paints; the ✕ takes it. On dev the link took 91px² of it, and the hang above grew that to 142px².
// With the film closed the next thing under the link is the first open tile's ✕ (v1.253.0, U114 a, retired the article's ✕ that
// was there before). Their boxes overlap in a corner neither one paints; the ✕ takes it (the reader raises it there). Measured on this
// page before the fix (#354's review, finding 3): the link took 328px² of the ✕'s 1,936px², so a press on the ✕'s top took the
// question up instead of closing the tile.
// Round 7's review (nit 7): sampled straight after the film closes, with no scroll that would lay the reader out again, so a pass that
// decided on the tiles' old places would show here. 768 too (174px² there before the fix).
// v1.435.0: the first tile stands right under the link with the film there too (the film is over the link now), so both are pressed.
for (const [width, height] of [[390, 631], [768, 900]] as const) for (const film of ["open", "closed"] as const)
test(`VIDEO3 at ${width}x${height} with the film ${film} the first tile's close keeps its presses`, async ({ page }) => {
  const j = await boot(page, width, height)
  if (film === "closed") { await j.scrollTo("[data-land-film]"); await j.clickByMouse("[data-film-close]") }
  // U131 b2: the film's message holds its place for five seconds, between the question and the first tile; the corner this claims is
  // there once that place closes, so it is sampled straight after (the mouse moved off first: a mouse over a message holds it).
  await page.mouse.move(2, 2)
  await page.waitForFunction(() => !document.querySelector('[data-hidesec-notice="videos"]'), null, { timeout: 15000 })
  for (let i = 0; i < 6; i++) await j.advance(100)
  await j.readerLayoutSettled()
  await j.scrollTo("[data-land-ask-go]", { air: 90 })   // the link, and the head of the tile under it
  // a message that closes shields what slides into its place from a press meant for it, for 0.4 s (hidden-sections.spec.ts pins that)
  if (film === "closed") await page.waitForTimeout(600)
  const g = await page.evaluate(() => {
    const go = document.querySelector("[data-land-ask-go]") as HTMLElement
    const tile = [...document.querySelectorAll("[data-reader-body] > .ng-section-card")].find(e => e.getClientRects().length && (e as HTMLElement).dataset.collapsed !== "true") as HTMLElement
    const close = tile.querySelector("[data-section-toggle]") as HTMLElement
    const c = close.getBoundingClientRect(), b = go.getBoundingClientRect()
    let inBoth = 0, stolen = 0, corner: [number, number] | null = null
    for (let x = c.left + .5; x < c.right; x++) for (let y = c.top + .5; y < c.bottom; y++) {
      const both = x >= b.left && x <= b.right && y >= b.top && y <= b.bottom
      if (both) inBoth++
      const stack = document.elementsFromPoint(x, y)
      if (stack.includes(close) && go.contains(stack[0])) stolen++
      // A point the ✕'s own hit shape holds (its rounded corner is outside it) and the link's box reaches: the contested corner.
      if (both && stack.includes(close)) corner ||= [x, y]
    }
    return { type: tile.dataset.sectionType!, inBoth, stolen, height: b.height, corner }
  })
  expect(g.inBoth, "premise: the link's box reaches the first tile's close").toBeGreaterThan(0)
  expect(g.stolen, "VIDEO3 Answer for Points takes no press from the first tile's close").toBe(0)
  expect(g.height, "VIDEO3 the link keeps its 44px target").toBeGreaterThanOrEqual(44)
  // And a real press in that corner does what the ✕ does, not what the link does.
  await page.mouse.click(...g.corner!); await j.readerLayoutSettled()
  // A closed tile holds its message in its place (U131 b2; it moved to Hidden sections before), so it is found by its type.
  await expect(page.locator(`.ng-section-card[data-section-type="${g.type}"]`).first(), "a press in the shared corner closes the tile")
    .toHaveAttribute("data-collapsed", "true")
  await expect(page.locator(GO), "and does not take the question up").toHaveCount(1)
})

test("VIDEO3 resize and reveal restore the choices row's original padding", async ({ page }) => {
  // in a low window, where the line still stands in the choices' band (`_fold` false at 500px and under)
  const j = await boot(page, 900, 490)
  const padding = () => page.evaluate(() => getComputedStyle((window as any).__neural.optionsRef.current).paddingBottom)
  const original = await padding()
  const resize = async (width: number) => {
    await page.setViewportSize({ width, height: 490 })
    for (let i = 0; i < 6; i++) await j.advance(100)
    await j.readerLayoutSettled()
  }
  await resize(1440)
  expect(parseFloat(await padding()), "VIDEO3 the desktop row includes its hint").toBeGreaterThan(parseFloat(original))
  await resize(900)
  expect(await padding(), "VIDEO3 narrowing restores the original choices padding").toBe(original)
  const narrow = await geometry(page)
  expect(narrow.gap).toBeCloseTo(narrow.token, 1)
  await resize(1440)
  await j.scrollTo(GO); await j.clickByMouse(GO)
  await j.readerLayoutSettled()
  expect(await padding(), "VIDEO3 revealing restores the original choices padding").toBe(original)
})
