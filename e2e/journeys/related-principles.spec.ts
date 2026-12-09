import { expect, test, type Page } from '@playwright/test'
import { journey } from '../dsl'

// MORE2 (the owner's U269 a, 8 Dec 2026: "build both", over the MORE1 sheets of a technique's More area; his note, in his words:
// "related principles should have the link be a small icon right of the principle name, and it should show after essential
// principles"). A technique's article (a transition or a submission) reads How it works, then Common mistakes, then Essential
// principles and Related principles; a related principle opens IN PLACE, and the small icon right of its name opens its whole page
// in a new tab, so reading one never ends a roll. Search by another name was already shipped and is not this file's.
// neural/src/reader.src.js (TECHNIQUE_ORDER; the section's methods, drawn with the article or late; open asks for the index
// with the page and never waits for it) and the emitter's `refs` (scripts/regenerate_neural_data.py, build_concepts) carry the reasoning.
//
// REAL CONTENT: the harness serves `{}` for dossier chunks (e2e/dsl.ts), and a principle's "why" line lives in its own dossier, so
// every boot here routes the chunks through to the built tree. The concepts index (concepts.json) is served by the harness as built.
// The new tab is a popup of this context; it is closed as soon as it exists, before its own app boots.
//
// THE CLAIMS, each red under the mutant named, all on the built reader (the mutants and their runs: docs/Changelog-Archive.md, v1.393.0):
//  1. Common mistakes is a technique's third section, right after How it works, and only a technique's: a submission's guide still
//     goes last (S1 a) and a position keeps its own order.        M1 technique pages back on the shared order · M2 positions on it too
//  2. Related principles follows Essential principles and lists exactly the principles that NAME the move, both halves (a principle's
//     own links, a move's own links) and never a blanket principle's applicability, on the move's Attacker, Defender and hub pages
//     alike; a bare name the site links to a Position names no principle; it is a section like any other.
//                                                                 M3 the section before Essential principles (the MORE1 place)
//                                                                 M4 refs from applicability (nodeMask) · M5 refs without the reverse half
//                                                                 M10 the section on an Attacker page only
//                                                                 M11 a bare name read as the principle (Leg Entanglement back)
//  3. The icon right of a principle's name: a real 44px target where it sits, a name a screen reader reads, rel=noopener, and a press
//     on it opens the whole page in a new tab and leaves the row and the roll as they were.
//                                                                 M6 the icon also toggles its row · M7 the icon opens in the same tab
//                                                                 M12 the icon without rel=noopener · M7b without target, rel kept
//  4. A principle opens in place: its gist and why it names this move; the roll keeps its seat, its answered question, its log, its
//     hand and its address; the rest of the row closes it again. M8 the name opens the principle's page (dev's way, `_readArticle`)
//                                                                 M9 it opens in place but leaves the roll (`_leaveRollForReference`)
//  5. Opening a principle is reading: the reader takes it up by itself, whatever delivered the press (an assistive click has no
//     pointer and no focus of its own, which the reader's other listeners answer), and the roll stays stopped.
//                                                                 M13 the open without its own reading call (what every reader control makes)
//  6. The article never waits for the index: drawn while concepts.json is held, and the section arrives when it lands, in its place,
//     with its index row, and the line being read stays where it is on the screen.
//                                                                 M14 the 2 s wait back · M15 the late section never drawn
//                                                                 M16 the late section drawn without the held line (it moves)
//  7. A failed index is asked again by the next technique article, and Explore's lists are not emptied for the session.
//                                                                 M17 the reader keeps the failed fetch
//  8. The reader's classes are its own: Explore's principle card and the belt's principle rows compute the same with the article's
//     stylesheet (reading.css) on and off, and the reader's gist the same with the index's (reference.css) on and off; the gist keeps
//     the look the owner saw on the sheets (13px).          M18 the gist back on `ng-principle-body` · M19 the row on `ng-principle-row`
//                                                                 M21 an article rule that reaches Explore's card body
//  9. A family's one sentence for all is never the "why": a principle that reaches the move only through a family selector shows its
//     summary alone.                                              M20 the family sentence shown
// NOT KILLED, stated: none of the above.
// Positions' and reference pages' own orders are pinned by article-order.spec.ts and article-sections.spec.ts.

const READY = '[data-reader][data-reader-ready="true"]'
const HIP = '/Transitions/Hip-Bump-Sweep/Attacker'
// The four principles whose own pages name Hip Bump Sweep (content/Principles/*.json, related_content); Hip Bump Sweep names none.
const NAMED = ['Action and Reaction', 'Kuzushi', 'Maximum Efficiency Principle', 'Posture']
// Kuzushi's own line on Hip Bump Sweep (content/Principles/Kuzushi.json, its related_content `relationship`)
const WHY = 'Classic example of creating off-balance through bridging power and grip control'
// Stack Defense names Frames in its own related_content, and Frames' page does not name it back: the reverse half alone
const STACK = '/Transitions/Stack-Defense/Attacker'
// FAMILY: a submission whose principle reaches it only through the principle's family selector (graph_applicability.families)
const FAMILY = { path: '/Submissions/Armbar/from-Mount/Attacker', principle: 'Principles/Hyperextension' }
const LINKS = '[data-reader-body] > .ng-section-card[data-section-type="principle-links"]'
const KUZUSHI = `${LINKS} .ng-rp[data-principle="Principles/Kuzushi"]`
const VIEWPORTS = [{ width: 390, height: 631, touch: true }, { width: 1440, height: 900, touch: false }]

const chunks = (page: Page) => page.route('**/static/neural/content/*.json', r => r.continue())
async function open(page: Page, path: string) {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot(path, { beforeNavigate: async () => { await chunks(page) } })
  await expect(page.locator(READY)).toBeVisible()
  await expect(page.locator(READY)).toHaveAttribute('data-reader-path', path)
  await j.readerLayoutSettled()
  return j
}
// the page's sections in the order it shows them (a Training phase repeats its type; a game page's Videos card is its control only)
const order = (page: Page) => page.locator('[data-reader-body] > .ng-section-card').evaluateAll(cs =>
  [...new Set(cs.map(c => c.getAttribute('data-section-type')!))].filter(t => t !== 'videos'))
const indexOrder = (page: Page) => page.locator('.ng-reader-toc-row[data-toc-type]').evaluateAll(rows =>
  rows.map(r => r.getAttribute('data-toc-type')!).filter(t => !['hand', 'card', 'videos'].includes(t)))
const names = (page: Page) => page.locator(`${LINKS} .ng-rp-name`).allTextContents()
// the reader scrolled so the related principles stand under the stage, as a reader's own scroll would leave them
async function reveal(page: Page, j: ReturnType<typeof journey>) {
  await expect(page.locator(LINKS), 'the move has its Related principles').toHaveCount(1)
  await page.locator(LINKS).evaluate(card => { const r = card.closest('[data-reader]')!; r.scrollTop += card.getBoundingClientRect().top - r.getBoundingClientRect().top - 120 })
  await j.readerLayoutSettled()
}
const centre = (page: Page, sel: string) => page.locator(sel).evaluate(e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })
// a press as a player makes it: a finger's tap or the mouse, at the measured centre, which must be the control's own
async function press(page: Page, sel: string, touch: boolean, what: string) {
  const at = await centre(page, sel)
  expect(await page.evaluate(([x, y, s]) => { const e = document.elementFromPoint(x as number, y as number); return !!e && !!e.closest(s as string) }, [at.x, at.y, sel] as const),
    `${what}: a press at its centre reaches it`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y)
}
// everything a roll is, that reading must not touch
const roll = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural
  return { seat: a.nodes[a.currentPos]?.id ?? null, trail: (a.trail || []).length, answered: !!a._landQ?.answered, log: (a.rollLog || []).length,
    filed: (a._pastRolls || []).length, hand: document.querySelectorAll('[data-tech]').length, url: location.pathname + location.search,
    reading: document.querySelector('[data-reader]')!.getAttribute('data-reader-path') }
})
// what one stylesheet adds to the elements a selector matches: their computed values with it on and with it off, in one task
const PROPS = ['display', 'align-items', 'min-height', 'margin-top', 'margin-bottom', 'margin-left', 'font-size', 'line-height', 'color', 'font-weight']
const across = (page: Page, sheet: string, sel: string) => page.evaluate(({ sheet, sel, props }) => {
  const sheets = [...document.styleSheets].filter(s => s.href && new URL(s.href).pathname.endsWith('/' + sheet))
  const els = [...document.querySelectorAll(sel)]
  const read = () => els.map(e => { const c = getComputedStyle(e); return props.map(p => p + ' ' + c.getPropertyValue(p)) })
  const on = read()
  sheets.forEach(s => { s.disabled = true })
  const off = read()
  sheets.forEach(s => { s.disabled = false })
  return { sheets: sheets.length, els: els.length, on, off }
}, { sheet, sel, props: PROPS })

test('1. a technique reads Common mistakes third, right after How it works, and only a technique', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, HIP)
  const sections = await order(page)
  expect(sections.slice(0, 2), 'How it works, then Common mistakes').toEqual(['overview', 'mistakes'])
  expect((await indexOrder(page)).slice(0, 2), 'the index reads the same').toEqual(['overview', 'mistakes'])
  // a submission: the same, and its guide still last (S1 a)
  await open(page, '/Submissions/Americana/from-Side-Control/Attacker')
  const sub = await order(page)
  expect(sub.slice(0, 2), 'a submission too').toEqual(['overview', 'mistakes'])
  expect(sub.filter(t => t !== 'related').at(-1), 'its injury risks still close it').toBe('safety')
  // a position keeps the owner's own order for it, where How it works comes after the mistakes (the technique order reverses them)
  await open(page, '/Positions/Mount/Top')
  const pos = await order(page)
  expect(pos.indexOf('mistakes'), 'premise: the position has its mistakes').toBeGreaterThan(-1)
  expect(pos.indexOf('overview'), 'a position keeps its order: How it works after the mistakes').toBeGreaterThan(pos.indexOf('mistakes'))
})

test('2. Related principles follows Essential principles and names the move\'s own principles, a section like any other', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await open(page, HIP)
  const sections = await order(page)
  expect(sections.indexOf('principle-links'), 'directly after Essential principles').toBe(sections.indexOf('principles') + 1)
  expect(sections.indexOf('principles'), 'premise: the move has Essential principles').toBeGreaterThan(-1)
  const index = await indexOrder(page)
  expect(index.indexOf('principle-links'), 'its index row follows too').toBe(index.indexOf('principles') + 1)
  await expect(page.locator(`${LINKS} .ng-section-title`)).toHaveText('Related principles')
  await expect(page.locator('.ng-reader-toc-row[data-toc-type="principle-links"] a')).toHaveText('Related principles')
  expect(await names(page), 'exactly the principles that name the move').toEqual(NAMED)
  // its own ✕ closes it like any section's, as a saved choice by type
  await reveal(page, j)
  await j.clickByMouse('[data-section-toggle="principle-links"]', 'its close')
  expect(await page.evaluate(() => (window as any).__neural.get('readerSection.principle-links', true)), 'the choice is saved by type').toBe(false)
  await expect(page.locator(`${LINKS} .ng-section-body`)).toBeHidden()
  await page.evaluate(() => (window as any).__neural.openSettings('rolling'))
  const box = page.locator('[data-section-setting="principle-links"]')
  await expect(box, 'Settings has its switch, off').not.toBeChecked()
  expect(await box.evaluate(e => e.parentElement!.textContent), 'by its name').toBe('Related principles')
  await page.evaluate(() => (window as any).__neural.set('readerSection.principle-links', true))
  // the move's other pages carry the same list: its Defender and its hub (the refs name the move, not one seat of it)
  for (const path of ['/Transitions/Hip-Bump-Sweep/Defender', '/Transitions/Hip-Bump-Sweep']) {
    await open(page, path)
    expect(await names(page), `the same principles on ${path}`).toEqual(NAMED)
  }
  // the other half of the rule: a move that names a principle whose own page does not name it back
  await open(page, STACK)
  expect(await names(page), 'a principle the move names itself').toContain('Frames')
  // and a bare name is what the site's own link says it is: Back Step's "Leg Entanglement" links to the Position (its hub page
  // carries its Related links; a seat's page shows the hub's safety only), so no principle
  await open(page, '/Transitions/Back-Step')
  expect(await page.locator('.ng-section-body a[href$="/Positions/Leg-Entanglement"]').count(), 'premise: the page links the name to the Position').toBeGreaterThan(0)
  expect(await names(page), 'the Position is not a principle').not.toContain('Leg Entanglement')
  // and nothing of it on a position or a reference page
  for (const path of ['/Positions/Mount/Top', '/Principles/Frames']) {
    await open(page, path)
    expect(await page.locator(LINKS).count(), `none on ${path}`).toBe(0)
  }
})

for (const vp of VIEWPORTS) test.describe(`${vp.width}`, () => {
  test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch })
  const how = vp.touch ? 'by touch' : 'by mouse'

  test(`3. the icon right of a principle's name opens its whole page in a new tab and leaves the row as it was (${vp.width}, ${how})`, async ({ page }) => {
    const j = await open(page, HIP)
    await reveal(page, j)
    const k = KUZUSHI, icon = `${k} .ng-rp-page`
    const g = await page.locator(k).evaluate(r => {
      const box = (e: Element) => e.getBoundingClientRect().toJSON()
      return { name: box(r.querySelector('.ng-rp-name')!), icon: box(r.querySelector('.ng-rp-page')!), glyph: box(r.querySelector('.ng-rp-page svg')!) }
    })
    expect(g.icon.width, 'a 44px target').toBeGreaterThanOrEqual(44)
    expect(g.icon.height, 'a 44px target').toBeGreaterThanOrEqual(44)
    expect(g.icon.left, 'beside the name, never over it').toBeGreaterThanOrEqual(g.name.right - 0.5)
    expect(g.glyph.left - g.name.right, 'right of the name, close to it').toBeLessThanOrEqual(24)
    expect(g.glyph.width, 'a small icon').toBeLessThanOrEqual(16)
    expect(Math.abs((g.glyph.top + g.glyph.bottom) / 2 - (g.name.top + g.name.bottom) / 2), 'on the name\'s line').toBeLessThanOrEqual(3)
    // its whole target answers where it sits: the centre, and 2px in from every edge and corner (elementFromPoint, real content)
    const misses = await page.locator(icon).evaluate(el => {
      const b = el.getBoundingClientRect(), xs = [b.left + 2, b.left + b.width / 2, b.right - 2], ys = [b.top + 2, b.top + b.height / 2, b.bottom - 2]
      return xs.flatMap(x => ys.map(y => [x, y])).filter(([x, y]) => { const e = document.elementFromPoint(x, y); return !e || !el.contains(e) }).map(p => p.map(Math.round))
    })
    expect(misses, 'every sampled point of the icon is the icon').toEqual([])
    await expect(page.getByRole('link', { name: 'Kuzushi: the whole page, in a new tab' }), 'a name a screen reader reads').toHaveCount(1)
    // the new page gets no handle on this one (a principle's page is ours, but a tab that can steer its opener is never needed)
    await expect(page.locator(icon), 'rel=noopener').toHaveAttribute('rel', /(^|\s)noopener(\s|$)/)
    const before = await roll(page)
    // a new tab within 15 s, or none: an assertion, never this test's own timeout
    const tab = page.waitForEvent('popup', { timeout: 15000 }).catch(() => null)
    await press(page, icon, vp.touch, 'the icon')
    const opened = await tab
    expect(opened, 'a new tab opens').not.toBeNull()
    await expect.poll(() => new URL(opened!.url()).pathname, { message: 'the whole page, in it' }).toBe('/Principles/Kuzushi')
    await opened!.close()
    await expect(page.locator(`${k} .ng-rp-name`), 'the row stays closed').toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator(`${k} .ng-rp-body`)).toBeHidden()
    expect(await roll(page), 'and the roll is where it was').toEqual(before)
    expect(j.navigations(), 'this page went nowhere').toEqual([])
  })

  test(`4. a principle opens in place, and the roll keeps its seat, its answered question, its log and its address (${vp.width}, ${how})`, async ({ page }) => {
    const j = await open(page, HIP)
    // a roll with something to lose: the arrival's question taken up and answered
    const q = await j.landQuestion()
    expect(q, 'premise: the arrival asks a question').not.toBeNull()
    await j.openQuestion()
    await page.locator(`[data-land-mc-opt="${q!.correct}"]`).evaluate(e => e.scrollIntoView({ block: 'nearest' }))
    await j.readerLayoutSettled()
    await j.clickByMouse(`[data-land-mc-opt="${q!.correct}"]`, 'the right answer')
    await expect.poll(() => page.evaluate(() => !!(window as any).__neural._landQ?.answered), { message: 'premise: answered' }).toBe(true)
    await reveal(page, j)
    const before = await roll(page)
    expect(before.seat, 'premise: a seat').not.toBeNull()
    const k = KUZUSHI
    await press(page, `${k} .ng-rp-name`, vp.touch, 'Kuzushi')
    await expect(page.locator(`${k} .ng-rp-name`)).toHaveAttribute('aria-expanded', 'true')
    const summary = await page.evaluate(() => (window as any).__neural.concepts.find((c: any) => c.name === 'Kuzushi').summary)
    await expect(page.locator(`${k} .ng-rp-body`), 'its gist, in place').toContainText(summary)
    await expect(page.locator(`${k} [data-why]`), 'and why it names this move').toHaveText(WHY)
    expect(await roll(page), 'the roll is where it was').toEqual(before)
    expect(j.navigations(), 'nothing navigated').toEqual([])
    // the rest of the row is the same press: it closes it again
    await j.readerLayoutSettled()
    await press(page, `${k} .ng-rp-fold`, vp.touch, 'the rest of the row')
    await expect(page.locator(`${k} .ng-rp-name`)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator(`${k} .ng-rp-body`)).toBeHidden()
    expect(await roll(page), 'still where it was').toEqual(before)
  })

  test(`6. the article never waits for the concepts index, and the section arrives later without moving the line being read (${vp.width})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    // when the reader says ready, in page time (a MutationObserver from the first script on)
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const w = window as any
        if (!w.__readyAt && document.querySelector('[data-reader][data-reader-ready="true"]')) w.__readyAt = performance.now()
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-reader-ready'] })
    })
    let asked = 0, release!: () => void
    const gate = new Promise<void>(done => { release = done })
    const j = journey(page)
    await j.boot(HIP, { beforeNavigate: async () => {
      await chunks(page)
      await page.route('**/static/neural/concepts.json', async r => { asked++; await gate; await r.fallback() })
    } })
    // NOT readerLayoutSettled while the index is held: it waits for the owed section (e2e/dsl.ts), so this file's own settle is used
    await expect(page.locator(READY)).toBeVisible()
    expect(asked, 'premise: the article asked for the index, and it is held').toBe(1)
    expect(await page.locator(LINKS).count(), 'drawn without it').toBe(0)
    // drawn as soon as its pages were: the last page fetch's end to "ready" (the old wait added 2,000 ms after it)
    const gap = await page.evaluate(() => {
      const fetched = performance.getEntriesByType('resource').filter((e: any) => e.initiatorType === 'fetch' && new URL(e.name).pathname.startsWith('/Transitions/Hip-Bump-Sweep'))
      return { pages: fetched.length, gap: (window as any).__readyAt - Math.max(...fetched.map((e: any) => e.responseEnd)) }
    })
    expect(gap.pages, 'premise: the reader fetched its pages').toBeGreaterThan(0)
    expect(gap.gap, 'ready within a moment of its pages, not 2 s after').toBeLessThan(1500)
    await j.scrollSettled('[data-reader]')
    // the line being read: Setup's first line, 2px under the reader's top (the first line at or under it, as the reader picks it)
    const line = '[data-reader-body] > .ng-section-card[data-section-type="setup"] li'
    await page.locator(line).first().evaluate(e => { const r = e.closest('[data-reader]')!; r.scrollTop += e.getBoundingClientRect().top - r.getBoundingClientRect().top - 2 })
    await j.scrollSettled('[data-reader]')
    const at = () => page.evaluate(sel => {
      const r = document.querySelector('[data-reader]')!, top = r.getBoundingClientRect().top, held = document.querySelector(sel)!
      const first = [...(window as any).__neural._reader.articleEl.querySelectorAll('p,li')]
        .map(e => ({ e, y: e.getBoundingClientRect().top })).filter(x => x.y >= top - 0.5).sort((x, y) => x.y - y.y)[0]?.e
      return { y: held.getBoundingClientRect().top, first: first === held, text: held.textContent }
    }, line)
    const before = await at()
    expect(before.first, 'premise: it is the line at the reader\'s top').toBe(true)
    release()
    await expect(page.locator(LINKS), 'the section arrives with the index').toHaveCount(1)
    await j.readerLayoutSettled()
    const sections = await order(page), index = await indexOrder(page)
    expect(sections.indexOf('principle-links'), 'in its place, right after Essential principles').toBe(sections.indexOf('principles') + 1)
    expect(index.indexOf('principle-links'), 'with its index row in its place').toBe(index.indexOf('principles') + 1)
    expect(await names(page), 'the same principles').toEqual(NAMED)
    const after = await at()
    expect(after.text, 'the same line').toBe(before.text)
    expect(Math.abs(after.y - before.y), `the line being read stays where it was (${before.y} -> ${after.y})`).toBeLessThanOrEqual(1)
    if (vp.touch) expect(await page.locator(LINKS).evaluate(c => c.getBoundingClientRect().bottom), 'premise: one column, the section arrived above the line')
      .toBeLessThanOrEqual(after.y)
  })
})

test('5. opening a principle is reading: the reader takes it up by itself, whatever delivered the press', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await open(page, HIP)
  await reveal(page, j)
  // an assistive activation: a click and nothing else (no pointer and no focus, which the reader's own listeners answer). A URL
  // arrival's roll is already stopped (`_readerIntent`), so what the open adds is the reading itself: the reader takes the reading
  // state (data-reading-expanded, as a section's ✕ or an anchor gives it) and the clock stays stopped.
  const r = await page.locator(`${KUZUSHI} .ng-rp-name`).evaluate(name => {
    const a = (window as any).__neural, root = document.querySelector('[data-reader]')!
    const was = root.hasAttribute('data-reading-expanded');
    (name as HTMLElement).click()
    return { was, now: root.hasAttribute('data-reading-expanded'), paused: a.paused, open: name.getAttribute('aria-expanded') }
  })
  expect(r.was, 'premise: nothing has started the reading yet').toBe(false)
  expect(r.open, 'premise: the row opened').toBe('true')
  expect(r.now, 'the open is reading, as any reader control is').toBe(true)
  expect(r.paused, 'and the roll stays stopped').toBe(true)
})

test('7. a failed index is asked again by the next technique article, and Explore keeps its lists', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  let asked = 0
  const j = journey(page)
  await j.boot(HIP, { beforeNavigate: async () => {
    await chunks(page)
    // the first answer fails (a network blip on the first technique article), every later one is the built file
    await page.route('**/static/neural/concepts.json', r => ++asked === 1 ? r.abort('failed') : r.fallback())
  } })
  await expect(page.locator(READY)).toBeVisible()
  await j.readerLayoutSettled()
  expect(asked, 'premise: the first article asked once').toBe(1)
  expect(await page.locator(LINKS).count(), 'premise: no index, no section').toBe(0)
  await page.evaluate(path => (window as any).__neural._readArticle(path), STACK)
  await expect(page.locator(READY)).toHaveAttribute('data-reader-path', STACK)
  await j.readerLayoutSettled()
  expect(asked, 'the next technique article asked again').toBe(2)
  expect(await names(page), 'and has its Related principles').toContain('Frames')
  await page.evaluate(() => (window as any).__neural.openPane('explore'))
  await expect(page.locator('[data-explore-section="Principles"]'), 'Explore still lists the principles').toBeVisible()
  await expect(page.locator('[data-explore-section="Learning"]'), 'and the learning pages').toBeVisible()
})

test('8. the reader\'s classes are its own: Explore\'s principle card and the belt\'s rows are styled the same with an article\'s stylesheet', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await open(page, HIP)
  await reveal(page, j)
  // the reader's gist, open, against the index's stylesheet (reference.css, Explore's card and Systems' pages)
  await j.clickByMouse(`${KUZUSHI} .ng-rp-name`, 'Kuzushi')
  await expect(page.locator(`${KUZUSHI} [data-why]`)).toHaveText(WHY)
  const gist = await across(page, 'reference.css', `${KUZUSHI} .ng-rp-body > p, ${KUZUSHI} .ng-rp-body, ${KUZUSHI} .ng-rp-row`)
  expect([gist.sheets, gist.els], 'premise: reference.css is loaded once, and the gist, its two lines and its row are there').toEqual([1, 4])
  expect(gist.off, 'the index\'s stylesheet does not reach the reader\'s gist').toEqual(gist.on)
  await expect(page.locator(`${KUZUSHI} .ng-rp-body`), 'the gist keeps the look the owner saw on the sheets').toHaveCSS('font-size', '13px')
  // the belt's principle rows, drawn by their own renderer (no curriculum ships them yet: challenge-curriculum.spec.ts)
  const belt = await page.evaluate(() => {
    const a = (window as any).__neural, b = a.curriculum.belts[0]
    b.principles = [{ name: 'Base', blurb: 'Stay heavy through your hips.' }, { name: 'Frames' }]
    const g = a.renderBeltPrinciples(b.id)
    g.setAttribute('data-test-belt', '')
    document.body.append(g)
    return !!g
  })
  expect(belt, 'premise: the belt drew its group').toBe(true)
  const rows = await across(page, 'reading.css', '[data-test-belt] .ng-principle-row, [data-test-belt] .ng-principle-row > *')
  expect([rows.sheets, rows.els], 'premise: reading.css is loaded once, and the two rows and their three parts are there').toEqual([1, 5])
  expect(rows.off, 'the article\'s stylesheet does not reach the belt\'s rows').toEqual(rows.on)
  // Explore's own principle card, opened as the menu opens it
  await page.evaluate(() => (window as any).__neural.openConcept('Principles/Kuzushi'))
  const card = '[data-concept-body="Principles/Kuzushi"].ng-principle-body'   // the card's body, drawn beside its head in Explore's list
  await expect(page.locator(`${card} > p`).first(), 'premise: Explore\'s card with its text').toBeVisible()
  const explore = await across(page, 'reading.css', `${card}, ${card} > p`)
  expect(explore.sheets, 'premise: reading.css is loaded once').toBe(1)
  expect(explore.els, 'premise: the card and its lines').toBeGreaterThan(1)
  expect(explore.off, 'the article\'s stylesheet does not reach Explore\'s card').toEqual(explore.on)
})

test('9. a family\'s one sentence for all is never the why: the summary alone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await open(page, FAMILY.path)
  await reveal(page, j)
  const row = `${LINKS} .ng-rp[data-principle="${FAMILY.principle}"]`
  await expect(page.locator(row), 'premise: the principle is listed').toHaveCount(1)
  await j.clickByMouse(`${row} .ng-rp-name`, FAMILY.principle)
  // its body (the dossier with its glue) has landed, so the line had its chance
  const key = await page.evaluate(id => (window as any).__neural._conceptsById[id].key, FAMILY.principle)
  await expect.poll(() => page.evaluate(k => !!(window as any).__neural._docBody(k)?.glue, key), { message: 'premise: its body landed' }).toBe(true)
  // the glue that names THIS move (its site and either seat, as the reader matches it): a family selector's, and nothing authored
  const glue = await page.evaluate(([k, path]) => {
    const a = (window as any).__neural, n = a.nodes[a._nodeAndRoleForPath(path.replace(/\/(Attacker|Defender)$/, '')).idx]
    const ids = new Set([n.id, n.pairId, a.siteIdOf(n.id)].filter(Boolean))
    return a._docBody(k).glue.filter((g: any) => (g.nodes || []).some((id: string) => ids.has(id))).map((g: any) => !!g.fam)
  }, [key, FAMILY.path] as const)
  expect(glue.length, 'premise: its own page names the move').toBeGreaterThan(0)
  expect(glue.every(Boolean), 'premise: only through a family selector').toBe(true)
  await j.readerLayoutSettled()
  await expect(page.locator(`${row} [data-why]`), 'no "why" line').toBeHidden()
  await expect(page.locator(`${row} .ng-rp-body`), 'its summary').toContainText(await page.evaluate(id => (window as any).__neural._conceptsById[id].summary, FAMILY.principle))
})
