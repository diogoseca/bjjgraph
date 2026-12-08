import { expect, test, type Page } from '@playwright/test'
import { journey } from '../dsl'

// MORE2 (the owner's U269 a, 8 Dec 2026: "build both", over the MORE1 sheets of a technique's More area; his note, in his words:
// "related principles should have the link be a small icon right of the principle name, and it should show after essential
// principles"). A technique's article (a transition or a submission) reads How it works, then Common mistakes, then Essential
// principles and Related principles; a related principle opens IN PLACE, and the small icon right of its name opens its whole page
// in a new tab, so reading one never ends a roll. Search by another name was already shipped and is not this file's.
// neural/src/reader.src.js (TECHNIQUE_ORDER; the principle-links bucket in splitSections and the methods relatedPrinciples and principleWhy; open's
// PRINCIPLES_WAIT_MS) and the emitter's `refs` (scripts/regenerate_neural_data.py, build_concepts) carry the reasoning.
//
// REAL CONTENT: the harness serves `{}` for dossier chunks (e2e/dsl.ts), and a principle's "why" line lives in its own dossier, so
// every boot here routes the chunks through to the built tree. The concepts index (concepts.json) is served by the harness as built.
// The new tab is a popup of this context; it is closed as soon as it exists, before its own app boots.
//
// THE CLAIMS, each red under the mutant named, all on the built reader (the mutants and their runs: docs/Changelog-Archive.md, v1.393.0):
//  1. Common mistakes is a technique's third section, right after How it works, and only a technique's: a submission's guide still
//     goes last (S1 a) and a position keeps its own order.        M1 technique pages back on the shared order · M2 positions on it too
//  2. Related principles follows Essential principles and lists exactly the principles that NAME the move, both halves (a principle's
//     own links, a move's own links) and never a blanket principle's applicability; it is a section like any other.
//                                                                 M3 the section before Essential principles (the MORE1 place)
//                                                                 M4 refs from applicability (nodeMask) · M5 refs without the reverse half
//  3. The icon right of a principle's name: a real 44px target where it sits, a name a screen reader reads, and a press on it opens
//     the whole page in a new tab and leaves the row and the roll as they were.
//                                                                 M6 the icon also toggles its row · M7 the icon opens in the same tab
//  4. A principle opens in place: its gist and why it names this move; the roll keeps its seat, its answered question, its log, its
//     hand and its address; the rest of the row closes it again. M8 the name opens the principle's page (dev's way, `_readArticle`)
//                                                                 M9 it opens in place but leaves the roll (`_leaveRollForReference`)
// Positions' and reference pages' own orders are pinned by article-order.spec.ts and article-sections.spec.ts.

const READY = '[data-reader][data-reader-ready="true"]'
const HIP = '/Transitions/Hip-Bump-Sweep/Attacker'
// The four principles whose own pages name Hip Bump Sweep (content/Principles/*.json, related_content); Hip Bump Sweep names none.
const NAMED = ['Action and Reaction', 'Kuzushi', 'Maximum Efficiency Principle', 'Posture']
// Kuzushi's own line on Hip Bump Sweep (content/Principles/Kuzushi.json, its related_content `relationship`)
const WHY = 'Classic example of creating off-balance through bridging power and grip control'
const LINKS = '[data-reader-body] > .ng-section-card[data-section-type="principle-links"]'
const KUZUSHI = `${LINKS} .ng-principle[data-principle="Principles/Kuzushi"]`
const VIEWPORTS = [{ width: 390, height: 631, touch: true }, { width: 1440, height: 900, touch: false }]

async function open(page: Page, path: string) {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot(path, { beforeNavigate: async () => { await page.route('**/static/neural/content/*.json', r => r.continue()) } })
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
const names = (page: Page) => page.locator(`${LINKS} .ng-principle-name`).allTextContents()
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
  // the other half of the rule: a move that names a principle whose own page does not name it back
  await open(page, '/Transitions/Back-Step/Attacker')
  expect(await names(page), 'a principle the move names itself').toContain('Leg Entanglement')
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
    const k = KUZUSHI, icon = `${k} .ng-principle-page`
    const g = await page.locator(k).evaluate(r => {
      const box = (e: Element) => e.getBoundingClientRect().toJSON()
      return { name: box(r.querySelector('.ng-principle-name')!), icon: box(r.querySelector('.ng-principle-page')!), glyph: box(r.querySelector('.ng-principle-page svg')!) }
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
    const before = await roll(page)
    // a new tab within 15 s, or none: an assertion, never this test's own timeout
    const tab = page.waitForEvent('popup', { timeout: 15000 }).catch(() => null)
    await press(page, icon, vp.touch, 'the icon')
    const opened = await tab
    expect(opened, 'a new tab opens').not.toBeNull()
    await expect.poll(() => new URL(opened!.url()).pathname, { message: 'the whole page, in it' }).toBe('/Principles/Kuzushi')
    await opened!.close()
    await expect(page.locator(`${k} .ng-principle-name`), 'the row stays closed').toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator(`${k} .ng-principle-body`)).toBeHidden()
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
    await press(page, `${k} .ng-principle-name`, vp.touch, 'Kuzushi')
    await expect(page.locator(`${k} .ng-principle-name`)).toHaveAttribute('aria-expanded', 'true')
    const summary = await page.evaluate(() => (window as any).__neural.concepts.find((c: any) => c.name === 'Kuzushi').summary)
    await expect(page.locator(`${k} .ng-principle-body`), 'its gist, in place').toContainText(summary)
    await expect(page.locator(`${k} [data-why]`), 'and why it names this move').toHaveText(WHY)
    expect(await roll(page), 'the roll is where it was').toEqual(before)
    expect(j.navigations(), 'nothing navigated').toEqual([])
    // the rest of the row is the same press: it closes it again
    await j.readerLayoutSettled()
    await press(page, `${k} .ng-principle-fold`, vp.touch, 'the rest of the row')
    await expect(page.locator(`${k} .ng-principle-name`)).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator(`${k} .ng-principle-body`)).toBeHidden()
    expect(await roll(page), 'still where it was').toEqual(before)
  })
})
