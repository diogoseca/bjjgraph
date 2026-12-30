import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE INDEX IS A BAND OF THE MAP'S LEFT COLUMN (UXLAB #88 and #91, owner 2026-12-04: "TOC fits between search and play",
 * "TOC: more room between items"). TOCR1 (owner, 2026-12-17: "move the toc right pls"): it stands in the RIGHT margin now, with the
 * same top (12px under the drawer button and search, read wherever the index stands), width, rows, fade and scrolling. toc-right.spec.ts
 * pins the side; the claims here are the band's own. v1.436.10: that top is where the index stands once the page is up (`pageUp`); at rest it
 * begins on the moves' line (index-beside-moves.spec.ts).
 *
 * The index stood at the reader's own top and ran to the article's end, its rows 44px apart (v1.228.0's 44px minimum) with a
 * scrollbar down its side. Now (the lab's #88 took the rows to 28px, its #91 back up to 34px):
 *  - its top is 12px under the lowest control at the top of its column (the drawer button and search), measured, not assumed;
 *  - its rows are 34px apart, each row's box its whole pitch, and 8px of air under its heading; each row's PRESS ZONE is its own
 *    box, the boundary midway between two rows' words, and the first and last rows answer 5px past the list's ends (U260 a,
 *    owner 2026-12-07; PR #513's M4: zones that do not overlap cannot be 44px at a 34px pitch, and the first cut's overlapping
 *    44px areas opened the row below for a press just under a row's words; the second test);
 *  - it shows no scrollbar; it fades at an edge only while there is more to scroll that way (`data-toc-fade`: t, b, tb, or none);
 *  - its foot is 12px over the reader's end, or over a map control in that corner (`[data-map-foot]`, the seam a corner's controls
 *    join; the legend was one until v1.436.10: its key never shows beside an index).
 * The reader's layout (`layoutNow`) is the one writer of the index's geometry; the fade is `indexFade`, on its scroll.
 *
 * THE CLAIMS, at 1440x900 and 1440x520 by mouse, with the page's real article (its rows are its sections), and a control
 * that joins the foot's seam (a fixture box carrying `data-map-foot`, as agent B's bottom-left controls will).
 * Mutants, each alone on the served bundle, red here by name: the rows back to v1.228.0's 44px ("row 1 is 34px under row
 * 0"); the scrollbar back ("no scrollbar"); the fade always on ("no fade with nothing to scroll"); the fade never updated on
 * scroll ("both edges fade in the middle"); the foot's seam ignored ("12px over a control at its foot"). NOT red here: the band's top back at the reader's own top. Dev already put the
 * index 12px under the drawer button (`ownTop`, 74px at every desktop size measured), and the search shares that row, so
 * "12px under the search" pins today's place; the band's own rule only differs once a control in that column sits lower.
 */
const band = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, t = a._readerTocEl as HTMLElement, r = t.getBoundingClientRect(), cs = getComputedStyle(t)
  // TOCR1: the drawer button and search, read wherever the index stands (WAS only over the index's x-range, while it stood under them)
  const over = [...document.querySelectorAll(".ng-logo,.ng-search")].map(e => e.getBoundingClientRect()).filter(b => b.height)
  const rows = [...t.querySelectorAll(".ng-reader-toc-row a")].map(e => e.getBoundingClientRect())
  const h2 = t.querySelector("h2")!.getBoundingClientRect()
  return { left: r.left, top: r.top, bottom: r.bottom, controls: Math.max(...over.map(b => b.bottom)), rows: rows.map(b => [b.top, b.height]), h2: h2.bottom,
    bar: t.offsetWidth - t.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth), barStyle: cs.scrollbarWidth,
    over: t.scrollHeight - t.clientHeight, scroll: t.scrollTop, fade: t.getAttribute("data-toc-fade"), mask: cs.maskImage || (cs as any).webkitMaskImage }
})

/** v1.436.10: at rest the index stands lower, on the moves' line (index-beside-moves.spec.ts); its band is this one once the page is up */
const pageUp = async (page: Page, j: ReturnType<typeof journey>) => {
  await page.locator("[data-reader]").evaluate((e) => { e.scrollTop = 700 })
  await j.scrollSettled("[data-reader]"); await j.advance(50)
}

test.use({ viewport: { width: 1440, height: 900 } })

test("the index sits 12px under the search, its rows 34px apart, no scrollbar, and fades only toward more", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
  await j.readerLayoutSettled(); await pageUp(page, j)
  const tall = await band(page)
  expect(tall.rows.length, "premise: the real article gives the index its rows").toBeGreaterThan(8)
  expect(tall.top - tall.controls, `12px under the search (and the drawer button) ${JSON.stringify(tall)}`).toBeCloseTo(12, 0)
  expect(tall.rows[0][0] - tall.h2, "8px of air under the heading").toBeCloseTo(8, 0)
  for (let i = 1; i < tall.rows.length; i++) expect(tall.rows[i][0] - tall.rows[i - 1][0], `row ${i} is 34px under row ${i - 1}`).toBeCloseTo(34, 0)
  for (const [, h] of tall.rows) expect(h, "each row's box is its whole pitch").toBeCloseTo(34, 0)
  expect([tall.bar, tall.barStyle], "no scrollbar").toEqual([0, "none"])
  expect(tall.over, "premise: at 1440x900 every row fits").toBeLessThanOrEqual(0)
  expect([tall.fade, tall.mask], "no fade with nothing to scroll").toEqual([null, "none"])

  // THE FOOT'S SEAM: a map control in the index's corner carrying `data-map-foot` (the seam agent B's bottom-left controls join),
  // and the band's foot is 12px over it; the rows that no longer fit scroll, and the foot fades. Taken away, the band runs on.
  const footTop = Math.round(tall.rows[tall.rows.length - 1][0] - 40)   // 40px above the last row: the band must cut it
  await page.evaluate((footTop) => {
    const a = (window as any).__neural, wrap = a.wrapRef.current as HTMLElement, wr = wrap.getBoundingClientRect(), t = a._readerTocEl.getBoundingClientRect()
    const d = document.createElement("div"); d.id = "rib-foot"; d.setAttribute("data-map-foot", "")
    Object.assign(d.style, { position: "absolute", left: t.left - wr.left + "px", top: footTop - wr.top + "px", width: "120px", height: "36px", pointerEvents: "none" })
    wrap.appendChild(d); a._reader.layout()
  }, footTop)
  await j.readerLayoutSettled(); await j.advance(50)
  const footed = await band(page)
  expect(footed.bottom, `12px over a control at its foot ${JSON.stringify(footed)}`).toBeCloseTo(footTop - 12, 0)
  expect(footed.top, "its top stays").toBeCloseTo(tall.top, 0)
  expect(footed.fade, "the rows under the foot scroll, and the foot fades").toBe("b")
  await page.evaluate(() => { document.getElementById("rib-foot")!.remove(); (window as any).__neural._reader.layout() })
  await j.readerLayoutSettled(); await j.advance(50)
  expect((await band(page)).bottom, "the control gone: the band runs to the rows' end again").toBeCloseTo(tall.bottom, 0)

  // A SHORT SCREEN (the index shows above 500px of height): the rows scroll inside the band
  await page.setViewportSize({ width: 1440, height: 520 }); await j.advance(50); await j.readerLayoutSettled(); await j.advance(50)
  const short = await band(page)
  expect(short.over, `premise: at 1440x520 the rows overflow the band ${JSON.stringify(short)}`).toBeGreaterThan(40)
  expect(short.bottom, "the band ends on the screen").toBeLessThanOrEqual(520)
  expect(short.top - short.controls, "still 12px under the search").toBeCloseTo(12, 0)
  expect([short.bar, short.barStyle], "no scrollbar, rows overflowing").toEqual([0, "none"])
  expect(short.fade, "at the top only the foot fades").toBe("b")
  expect(short.mask, "and the fade is painted").not.toBe("none")
  await page.mouse.move(short.left + 80, short.top + 120)   // over the index, wherever it stands (TOCR1: WAS x 80, the left margin)
  await page.mouse.wheel(0, 20)
  await expect.poll(async () => (await band(page)).fade, { message: "both edges fade in the middle" }).toBe("tb")
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(40) }
  await expect.poll(async () => (await band(page)).fade, { message: "at the foot only the top fades" }).toBe("t")
  const end = await band(page)
  expect(end.scroll, "premise: the rows are scrolled to their end").toBeGreaterThanOrEqual(end.over - 1)
  // the last row answers its press where it sits
  const last = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".ng-reader-toc-row a")] as HTMLElement[], el = rows[rows.length - 1], r = el.getBoundingClientRect()
    const e = document.elementFromPoint(r.left + 24, r.top + r.height / 2)
    return { inView: r.top >= 0 && r.bottom <= innerHeight, hit: !!e && el.contains(e) }
  })
  expect(last, "the last row is on screen and owns its point").toEqual({ inView: true, hit: true })
})

/**
 * U260 a (owner, 2026-12-07) AS A PLAYER GETS IT, every row live (PR #513's M4; the orchestrator's ruling: "the 34 px pitch
 * stands ... measure the zone a player really gets with the neighbours enabled ... if a press 3 to 7 px under a row's words opens
 * the row below, centre each row's exclusive zone on its words"). The first cut gave each link a hit area 5px past its box above
 * and below (`::before`, `inset:-5px 0`); the lower row, painted later, won every seam, so each middle row answered 34px shifted
 * 5px UP: measured on that build at 1440x900, every row live, y in 1px steps (Side Control bottom, Mount top, Closed Guard bottom,
 * 13 or 14 rows each), a middle row answered [box top - 5, box top + 29), its words standing at [box top + 9, box top + 24], so a
 * press from 4px under its words to its box's foot opened the row below (by real presses, 3px under: the row; 6px: the next). 44px zones
 * that do not overlap cannot exist at a 34px pitch. Now a middle row answers its own box, the boundary midway between two rows'
 * words, and only the ends reach past the list: the first row 5px above it, the last 5px below it (reading.css).
 * By the page's own hit-testing (`elementFromPoint`) down the index in 0.5px steps at the words' x, and by real mouse presses:
 *  - no point down the list is dead, from 5px above the first row to 5px below the last;
 *  - a press anywhere on a row's own words opens that row;
 *  - each middle row answers exactly its own 34px box (its exclusive height), the boundary midway between the words; the first
 *    row answers 39px (5px above its box), the last 39px (5px below its box);
 *  - a real press 3px and 6px under a middle row's words opens that row, not the next.
 * MUTANT (red here by name after a clean control): the first cut's `inset:-5px 0` on every row ("row 1 answers its own 34px box").
 */
test("each index row answers its own words, the boundaries midway, the ends 5px past the list (U260 a, PR #513 M4)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
  await j.readerLayoutSettled(); await pageUp(page, j)
  const m = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".ng-reader-toc-row a")] as HTMLElement[], x = rows[0].getBoundingClientRect().left + 24
    const hit = (y: number) => { const e = document.elementFromPoint(x, y); return rows.findIndex((r) => !!e && r.contains(e)) }
    const box = rows.map((r) => { const b = r.getBoundingClientRect(); return [b.top, b.bottom] })
    const words = rows.map((a) => { const g = document.createRange(); g.selectNodeContents(a); const rs = [...g.getClientRects()]; return [Math.min(...rs.map((r) => r.top)), Math.max(...rs.map((r) => r.bottom))] })
    const zone = rows.map(() => [Infinity, -Infinity]), dead: number[] = []
    for (let y = box[0][0] - 10; y <= box[rows.length - 1][1] + 10; y += 0.5) {
      const i = hit(y)
      if (i >= 0) { zone[i][0] = Math.min(zone[i][0], y); zone[i][1] = Math.max(zone[i][1], y + 0.5) }
      else if (y >= box[0][0] - 5 && y < box[rows.length - 1][1] + 5) dead.push(y)
    }
    return { n: rows.length, x, box, words, zone, dead }
  })
  expect(m.n, "premise: the real article gives the index its rows").toBeGreaterThan(8)
  expect(m.dead, "no dead point down the list").toEqual([])
  const last = m.n - 1
  for (let i = 0; i < m.n; i++) {
    const [top, bottom] = m.box[i], [wt, wb] = m.words[i], [zt, zb] = m.zone[i]
    expect(bottom - top, `premise: row ${i} looks 34px tall`).toBeCloseTo(34, 0)
    expect(zt <= wt && zb >= wb, `a press anywhere on row ${i}'s own words opens it ${JSON.stringify({ zone: m.zone[i], words: m.words[i] })}`).toBe(true)
  }
  // the exclusive heights (hit-testing rounds a coordinate to the pixel, so an edge reads within half a pixel): the middle rows
  // first, then the ends
  const near = (a: number, b: number) => Math.abs(a - b) <= 0.5
  for (let i = 1; i < last; i++) {
    const [top, bottom] = m.box[i], [zt, zb] = m.zone[i]
    expect([near(zt, top), near(zb, bottom)], `row ${i} answers its own 34px box ${JSON.stringify({ zone: m.zone[i], box: m.box[i] })}`).toEqual([true, true])
  }
  expect([near(m.zone[0][0], m.box[0][0] - 5), near(m.zone[0][1], m.box[0][1])], `the first row answers 39px, 5px above its box ${JSON.stringify({ zone: m.zone[0], box: m.box[0] })}`).toEqual([true, true])
  expect([near(m.zone[last][0], m.box[last][0]), near(m.zone[last][1], m.box[last][1] + 5)], `the last row answers 39px, 5px below its box ${JSON.stringify({ zone: m.zone[last], box: m.box[last] })}`).toEqual([true, true])
  for (let i = 0; i < last; i++) expect(Math.abs(m.zone[i][1] - (m.words[i][1] + m.words[i + 1][0]) / 2), `the boundary under row ${i} is midway between its words and the next row's`).toBeLessThanOrEqual(1)
  // a player's press under a row's words, inside its own box: the link it reaches (the index's own click, `link`)
  await page.evaluate(() => { const w = window as any; w.__tocClicks = []; document.querySelector(".ng-reader-toc")!.addEventListener("click", (e) => { w.__tocClicks.push((e.target as HTMLElement).closest("a")?.getAttribute("data-section-link") ?? null) }, true) })
  const ids = await page.evaluate(() => [...document.querySelectorAll(".ng-reader-toc-row a")].map((a) => a.getAttribute("data-section-link")))
  for (const i of [1, 2, 3]) for (const under of [3, 6]) {
    const words = await page.evaluate((i) => { const a = document.querySelectorAll(".ng-reader-toc-row a")[i], g = document.createRange(); g.selectNodeContents(a); return Math.max(...[...g.getClientRects()].map((r) => r.bottom)) }, i)
    await page.mouse.click(m.x, words + under); await j.advance(300); await j.readerLayoutSettled()
    expect(ids.indexOf(await page.evaluate(() => (window as any).__tocClicks.slice(-1)[0])), `a press ${under}px under row ${i}'s words opens row ${i}, not the next`).toBe(i)
  }
})

/**
 * A SECTION THAT ARRIVES LATE (PR #519, dev v1.393.0, merged here at v1.395.0; the orchestrator's ruling: "PR #519 added a
 * late-arriving Related principles section to the reader ...: check your reader index band and the held line against a section
 * that arrives late"). A technique's article is drawn without waiting for the concepts index, and its Related principles land
 * when the index does (the reader's lateLinks): the card in its place, its index row (its tocRow), one `layoutNow` (the band's one writer,
 * which reads the fade, `indexFade`), and THE HELD LINE: the line being read, the first paragraph or list item at or under the
 * reader's top (the pick `layoutNow`'s `held` makes for a change of the grid's width), put back where it stood on screen.
 * THE CLAIMS, at 1440x900 by mouse, on Hip Bump Sweep's attacking page (four principles name the move), concepts.json held until
 * the page and its index are laid out, the article scrolled so Setup's first line is the one being read (below the section's
 * place, so the late card lands above it), and a control at the band's foot (a fixture carrying `data-map-foot`, the seam the
 * corner's controls join) set so every row fits with 17px to spare: released, the index gains Related principles' row, right after
 * Essential principles; the band keeps its top 12px under the search and its foot 12px over the control, its rows 34px apart,
 * and each row answers its own box (the page's own hit-testing at its words' middle, the new row with them); one row more than
 * the band holds, the rows now scroll and the fade says where more of them are (measured: "b", painted, the index not scrolled
 * since the release, so the layout the section brought wrote it); the held line has not moved. The fixture taken away, the band
 * runs to the rows' end, the fade gone.
 * No fix was needed: green on the merged tree as first built (8 Dec 2026). MUTANTS (each built alone and run after a green
 * control, the served reader.js the mutant's by sha256, the build back byte-identical after): MLATE, `indexFade` dropped from
 * `layoutNow`'s band (its scroll's call kept) → red at "the rows scroll now, and the fade says where more of them are" (null and
 * no mask, where "b": scrolled 0 of 17, the index not scrolled once since the release); MHELD, the reader's lateLinks without its held
 * line's scroll (dev's) → red at "the held line stays where it was" (76.2 -> 343.2 px). UNGUARDED: the reader's lateLinks' own
 * `layoutNow` (MLAYOUT, the sync's verifier, 9 Dec 2026: that one call removed, this test stays green: the new card's
 * ResizeObserver lays the reader out again, and the row, the band, its fade and the held line come out the same). The outcomes
 * are pinned here, not that call.
 */
test("a section that arrives late: the index gains its row, the band still fits and answers by row, its fade follows, the held line stays", async ({ page }) => {
  const HIP = "/Transitions/Hip-Bump-Sweep/Attacker"
  let asked = 0, release!: () => void
  const gate = new Promise<void>((done) => { release = done })
  const j = journey(page)
  await j.boot(HIP, { beforeNavigate: async () => {
    await page.route("**/static/neural/content/*.json", (route) => route.continue())
    await page.route("**/static/neural/concepts.json", async (r) => { asked++; await gate; await r.fallback() })
  } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
  expect(asked, "premise: the article asked for the concepts index, and it is held").toBe(1)
  const LINKS = '[data-reader-body] > .ng-section-card[data-section-type="principle-links"]'
  expect(await page.locator(LINKS).count(), "premise: the article is drawn without it").toBe(0)
  // NOT readerLayoutSettled while the index is held: it waits for the owed section (e2e/dsl.ts)
  await pageUp(page, j)
  const t0 = await band(page)
  // a control at the band's foot: every row fits, 17px to spare
  const footTop = Math.round(t0.top + (t0.over + (await page.evaluate(() => (window as any).__neural._readerTocEl.clientHeight))) + 17 + 12)
  await page.evaluate((footTop) => {
    const a = (window as any).__neural, wrap = a.wrapRef.current as HTMLElement, wr = wrap.getBoundingClientRect(), t = a._readerTocEl.getBoundingClientRect()
    const d = document.createElement("div"); d.id = "rib-late-foot"; d.setAttribute("data-map-foot", "")
    Object.assign(d.style, { position: "absolute", left: t.left - wr.left + "px", top: footTop - wr.top + "px", width: "120px", height: "36px", pointerEvents: "none" })
    wrap.appendChild(d); a._reader.layout()
  }, footTop)
  await j.scrollSettled("[data-reader]"); await j.advance(50)
  const before = await band(page), room = () => page.evaluate(() => { const t = (window as any).__neural._readerTocEl as HTMLElement; return { max: parseFloat(getComputedStyle(t).maxHeight), content: t.scrollHeight } })
  const r0 = await room()
  expect({ fits: before.over <= 0, fade: before.fade, end: Math.round(before.top + r0.max) }, `premise: the band ends 12px over the control and every row fits (${Math.round(r0.max - r0.content)}px to spare), no fade ${JSON.stringify({ before, r0 })}`)
    .toEqual({ fits: true, fade: null, end: footTop - 12 })
  // the line being read: Setup's first line, 2px under the reader's top (as related-principles.spec.ts, test 6, holds it)
  const line = '[data-reader-body] > .ng-section-card[data-section-type="setup"] li'
  await page.locator(line).first().evaluate((e) => { const r = e.closest("[data-reader]")!; r.scrollTop += e.getBoundingClientRect().top - r.getBoundingClientRect().top - 2 })
  await j.scrollSettled("[data-reader]")
  const held = () => page.evaluate((sel) => {
    const r = document.querySelector("[data-reader]")!, top = r.getBoundingClientRect().top, e = document.querySelector(sel)!
    const first = [...(window as any).__neural._reader.articleEl.querySelectorAll("p,li")].map((x: Element) => ({ x, y: x.getBoundingClientRect().top }))
      .filter((q: { y: number }) => q.y >= top - 0.5).sort((p: { y: number }, q: { y: number }) => p.y - q.y)[0]?.x
    return { y: e.getBoundingClientRect().top, first: first === e, text: e.textContent }
  }, line)
  const h0 = await held()
  expect(h0.first, "premise: it is the line at the reader's top").toBe(true)
  await page.evaluate(() => { const w = window as any; w.__tocScrolls = 0; w.__neural._readerTocEl.addEventListener("scroll", () => { w.__tocScrolls++ }) })
  release()
  await expect(page.locator(LINKS), "the section arrives with the index").toHaveCount(1)
  await j.readerLayoutSettled(); await j.advance(50)
  const types = await page.locator(".ng-reader-toc-row[data-toc-type]").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-toc-type")))
  expect(types.indexOf("principle-links"), `the index gains Related principles' row, right after Essential principles (${types.join(", ")})`).toBe(types.indexOf("principles") + 1)
  const after = await band(page)
  expect(after.rows.length, "one row more").toBe(before.rows.length + 1)
  expect(after.top, "the band's top stays 12px under the search").toBeCloseTo(before.top, 0)
  expect(after.bottom, "its foot stays 12px over the control").toBeCloseTo(footTop - 12, 0)
  for (let i = 1; i < after.rows.length; i++) expect(after.rows[i][0] - after.rows[i - 1][0], `row ${i} is 34px under row ${i - 1}`).toBeCloseTo(34, 0)
  const answers = await page.evaluate(() => {
    const t = (window as any).__neural._readerTocEl as HTMLElement, b = t.getBoundingClientRect()
    return [...t.querySelectorAll(".ng-reader-toc-row a")].map((a) => {
      const g = document.createRange(); g.selectNodeContents(a); const rs = [...g.getClientRects()]
      const x = rs[0].left + 4, y = (Math.min(...rs.map((r) => r.top)) + Math.max(...rs.map((r) => r.bottom))) / 2
      if (y < b.top || y > b.bottom) return null   // under the fold of the band: scrolled to, not pressed here
      const e = document.elementFromPoint(x, y)
      return !!e && a.contains(e)
    })
  })
  expect(answers.filter((x) => x === false), `each row in the band answers its own words (${JSON.stringify(answers)})`).toEqual([])
  expect(answers.filter((x) => x === true).length, "premise: the rows in the band were pressed for").toBeGreaterThan(8)
  expect(after.over, `premise: one row more than the band holds ${JSON.stringify(after)}`).toBeGreaterThan(0)
  // the fade says where more rows are: "t" above (scrolled), "b" below (more under the foot), as the rows stand now
  const where = (after.scroll > 1 ? "t" : "") + (after.scroll < after.over - 1 ? "b" : "")
  expect({ fade: after.fade, painted: after.mask !== "none" }, `the rows scroll now, and the fade says where more of them are (scrolled ${after.scroll} of ${after.over}; index scrolls since the release: ${await page.evaluate(() => (window as any).__tocScrolls)})`)
    .toEqual({ fade: where || null, painted: true })
  const h1 = await held()
  expect(h1.text, "the same line").toBe(h0.text)
  expect(Math.abs(h1.y - h0.y), `the held line stays where it was (${h0.y} -> ${h1.y})`).toBeLessThanOrEqual(1)
  await page.evaluate(() => { document.getElementById("rib-late-foot")!.remove(); (window as any).__neural._reader.layout() })
  await j.readerLayoutSettled(); await j.advance(50)
  const free = await band(page)
  expect({ fits: free.over <= 0, fade: free.fade }, "the control gone: the band runs to the rows' end again, no fade").toEqual({ fits: true, fade: null })
})

/**
 * A CONTROL TOLD TO STEP ASIDE LEAVES THE BAND AT ONCE (SIDE2, v1.409.0). The map's player carries `data-map-foot`, and when a
 * surface takes his corner he is told to step aside (`data-crowd`, `_paintMapYou`), which asks the reader for a pass; his fade
 * (helmet.html: `visibility 0s .2s`) hides him only 0.2 s later. The band read the column by computed visibility alone, so the
 * pass the toggle asked for still saw him, and a later pass moved the band: a write in a settled page (reading-media-placement
 * .spec.ts at 390 went red on it, 12 of 15 runs, once the reader's pass asked the player). The column now drops a control that
 * carries `data-crowd` at once. Claimed with a fixture that joins the foot's seam as the player does (the first test's
 * pattern), told to step aside with a fade like his but 1 s long (his is 0.2 s: the longer one keeps a slow machine's two
 * frames inside it): the pass the toggle asks for runs the band on, and a pass after the fade writes nothing. MUTANT (by hand, reader.js; the archive's v1.409.0): index-crowd, the 0.2 s back, red here.
 */
test("a control told to step aside leaves the band in the pass its toggle asks for, and a pass after its fade writes nothing", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
  await j.readerLayoutSettled(); await pageUp(page, j)
  const tall = await band(page)
  const footTop = Math.round(tall.rows[tall.rows.length - 1][0] - 40)
  await page.evaluate((footTop) => {
    const a = (window as any).__neural, wrap = a.wrapRef.current as HTMLElement, wr = wrap.getBoundingClientRect(), t = a._readerTocEl.getBoundingClientRect()
    const d = document.createElement("div"); d.id = "rib-crowd"; d.setAttribute("data-map-foot", "")
    Object.assign(d.style, { position: "absolute", left: t.left - wr.left + "px", top: footTop - wr.top + "px", width: "120px", height: "36px", pointerEvents: "none", transition: "visibility 0s 1s" })
    wrap.appendChild(d); a._reader.layout()
  }, footTop)
  await j.readerLayoutSettled(); await j.advance(50)
  expect((await band(page)).bottom, "premise: the band ends 12px over the control").toBeCloseTo(footTop - 12, 0)
  // told to step aside, as `_paintMapYou` tells the player: the attribute, his fade starting, and a pass asked for
  const first = await page.evaluate(async () => {
    const a = (window as any).__neural, d = document.getElementById("rib-crowd")!, t0 = performance.now()
    d.setAttribute("data-crowd", ""); d.style.visibility = "hidden"; a._reader.layout()
    await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame)
    return { bottom: a._readerTocEl.getBoundingClientRect().bottom, seen: getComputedStyle(d).visibility, ms: performance.now() - t0 }
  })
  expect([first.seen, first.ms < 1000], `premise: the pass ran inside the fade, the control still visible ${JSON.stringify(first)}`).toEqual(["visible", true])
  expect(first.bottom, `the pass its toggle asks for runs the band on to the rows' end ${JSON.stringify(first)}`).toBeCloseTo(tall.bottom, 0)
  await page.waitForTimeout(1200)
  const after = await page.evaluate(async () => {
    const a = (window as any).__neural, toc = a._readerTocEl as HTMLElement, set = CSSStyleDeclaration.prototype.setProperty
    let sets = 0, calls = 0; const now = a._reader.layoutNow
    a._reader.layoutNow = function () { calls++; return now.call(this) }
    CSSStyleDeclaration.prototype.setProperty = function (this: CSSStyleDeclaration, ...args: Parameters<typeof set>) { if (this === toc.style) sets++; return set.apply(this, args) }
    try { a._reader.layout(); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame) }
    finally { CSSStyleDeclaration.prototype.setProperty = set; a._reader.layoutNow = now }
    return { calls, sets, seen: getComputedStyle(document.getElementById("rib-crowd")!).visibility }
  })
  expect([after.calls, after.seen], "premise: one pass, after the fade").toEqual([1, "hidden"])
  expect(after.sets, "a pass after the fade writes nothing on the index").toBe(0)
})
