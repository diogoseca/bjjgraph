import { expect, test, type Page } from '@playwright/test'
import { journey } from '../dsl'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// v1.230.0 reverses v1.218.1 Inspect and v1.220.0 sheet/score layout.
// Value freshness, order, identity and playable-unavailable contracts are retained.
//
// THE CARDS ON THE TABLE AND THEIR WIN CHANCES, WITH NUMBERS OF OUR OWN (`control`): what a card shows before, while and after a sum runs, and
// that no card moves but by the player's press. That a hand COMES sorted, with the real sum and the real file, late and missing, is
// hand-sorted.spec.ts; the sum itself is tests/hand_odds.test.mjs, its life in the app tests/hand_odds_app.test.mjs. Dossier content
// is absent in this harness; these tests do not infer authored-content coverage.
// WHAT LEFT WITH THE SOLVER BEHIND THE HAND, and where the claim is held now: an old result made inert by a changed role, ruleset, clock or
// record (tests/hand_odds_app.test.mjs: "an answer", "another place"); a late, failed and replaced runtime (hand-sorted.spec.ts: the file late,
// missing, and Retry); a hand that sorts itself once when its values land (it never does: hand-sorted.spec.ts STILL).
test.beforeAll(async ({ request }) => {
  for (const file of ['neural.js', 'neural.css', 'hand-odds.js']) {
    const response = await request.get('/static/neural/app/' + file)
    expect(response.ok()).toBe(true)
    const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex')
    const served = hash(await response.body()), built = hash(readFileSync('neural/dist/' + file))
    expect(served, 'served ' + file + ' must match this checkout\'s fresh bundle').toBe(built)
    console.log('[choice-assets]', file, served)
  }
})

async function ready(page: Page, defense = false, { file = true } = {}) {
  const j = journey(page), asked: string[] = []
  await j.boot(defense ? '/Submissions/Triangle-Choke/from-Triangle-Control/Defender' : '/', {
    // journey.boot registers a later catch-all route.continue(); install this override
    // after those defaults so the very first import is actually intercepted.
    beforeNavigate: async page => { if (!file) await page.route(/\/app\/hand-odds\.js(?:\?|$)/, async route => { asked.push(route.request().url()); await route.abort('failed') }) },
  })
  if (defense) await j.advance(4000)
  else await j.land('Mount Top')
  await j.decksSettled()
  if (!file) expect(asked.length, 'the file was asked for, and refused').toBeGreaterThan(0)
  return j
}

/** The app's sum replaced by one of ours, under the hand on the table: it runs until `land` gives it numbers. By default the dealt second card
 *  is worth 65%, the first 35%, the rest 20% (a tie: they keep the dealt order). `works`: the chance of the finish an entry leads to. */
async function control(page: Page, works = .4) {
  await page.evaluate((works) => {
    const a = (window as any).__neural, f: any = a._choiceFixture = { running: true, why: '', wins: null, changes: 0 }
    a._odds = { busy: () => f.running, lost: () => f.why, ready: () => true, finish: () => true, want() {}, changed() { f.running = true; f.changes++ },
      hand(own: any[], threats: any[]) {
        if (f.running || f.why) return null
        const of = (win: number, suggested = false) => ({ win, value: a.choicePercent(win), works, suggested, tooltip: 'Win chance ' + a.choicePercent(win) })
        const wins = own.map((_, i) => f.wins?.[i] ?? (i === 1 ? .65 : i === 0 ? .35 : .2)), order = own.map((_, i) => i).sort((x, y) => wins[y] - wins[x] || x - y)
        const cards = new Map(own.map((o, i) => [o, of(wins[i], i === order[0])])); threats.forEach((o) => cards.set(o, of(.3)))
        return { cards, best: cards.get(own[order[0]]), order: order.map(i => own[i]), danger: threats }
      } }
    f.land = (wins?: number[]) => { f.running = false; f.wins = wins || null; a._oddsRest() }
    f.fail = (why: string) => { f.running = false; f.why = why; a._oddsRest() }
    a._handOdds = null; a.refreshChoiceValues()
  }, works)
  await expect.poll(() => wins(page).then(list => list.length > 1 && list.every(v => v === '—')), { message: 'premise: the hand waits for our numbers' }).toBe(true)
}
const land = (page: Page, wins?: number[]) => page.evaluate((w) => (window as any).__neural._choiceFixture.land(w), wins)

const names = (page: Page) => page.locator('[data-choice-group="you"] [data-tech]').evaluateAll(cards => cards.map(c => c.getAttribute('data-tech')))
// THE ONE STATUS SLOT (v1.258.0, the owner's note on U130, s2): the status line beside "Your moves" and its one press
// ("Sort by win chance" or "Retry"), which replaced the bold "Sort by win chance" / "Retry win chances" buttons. Read
// off the DOM the player sees: its text, the press, and where the line ENDS against the hand's ✕ (and the screen
// edge), with the title's line height. Every state that can be the widest is asserted clear of the ✕ at 390 below:
// "Win chance unavailable · Retry" (the native-failure test), "Calculating win chances…", "Sort by win chance" and
// "Sorted by win chance" (the explicit-sort test). "Updating…" is narrower than "Calculating…".
// What changed and what it claimed before: the explicit-sort test pressed the bold button ('[data-choice-value-sort]')
// and now presses the slot's "Sort by win chance"; the re-solve test's "status empty" now also reads the press that
// offers the sort; the native-failure test gains the slot's Retry and the clearance.
const slot = (page: Page) => page.evaluate(() => {
  const t = document.querySelector('[data-choice-group="you"] > div') as HTMLElement
  const st = t.querySelector('[data-choice-value-status]')!, pr = t.querySelector('[data-choice-value-press]') as HTMLElement
  const shown = getComputedStyle(pr).display !== 'none'
  const end = (el: Element) => { const g = document.createRange(); g.selectNodeContents(el); return g.getBoundingClientRect().right }
  const x = (window as any).__neural._handCloseEl, xr = x && x.isConnected && getComputedStyle(x).visibility !== 'hidden' ? x.getBoundingClientRect() : null
  return { status: st.textContent, press: shown ? pr.textContent!.replace('\u00a0·\u00a0', '') : null, act: shown ? pr.getAttribute('data-act') : null,
    end: Math.round(Math.max(end(st), shown ? end(pr) : 0)), limit: Math.round(Math.min(xr && xr.width ? xr.left : innerWidth, innerWidth)), line: t.getBoundingClientRect().height }
})
const clearOfClose = (s: { end: number, limit: number, line: number }) => s.end <= s.limit && s.line === 24
const wins = (page: Page) => page.locator('[data-choice-group="you"] [data-choice-win]').allTextContents()

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`without the file the values are honestly unavailable and the choices usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
    const j = await ready(page, false, { file: false })
    const own = page.locator('[data-choice-group="you"]')
    expect((await wins(page)).length).toBeGreaterThan(1)
    expect((await wins(page)).every(v => v === '—')).toBe(true)
    await expect(own.locator('[data-choice-value-status]')).toHaveText('Win chance unavailable')
    const failed = await slot(page)
    expect([failed.press, failed.act], 'the slot offers Retry after the status, in its own type').toEqual(['Retry', 'retry'])
    await expect(own.locator('[data-choice-value-press]'), 'Retry is named in full').toHaveAccessibleName('Retry win chances')
    expect(clearOfClose(failed), `"Win chance unavailable · Retry" ends clear of the ✕ on one 24px line: ${JSON.stringify(failed)}`).toBe(true)
    await expect(own.locator('[data-choice-read], footer')).toHaveCount(0)
    await page.keyboard.press('Shift+Digit1')
    await expect(page.locator('[data-choice-value-detail], [data-go]')).toHaveCount(0)
    await page.keyboard.press('1')
    await expect(page.locator('[data-executing-tech]')).toHaveCount(1)
    expect(errors).toEqual([])
  })

  test(`values that come after the hand repaint it where it lies; sorting is the player's own press at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const j = await ready(page)
    await control(page)
    const before = await names(page)
    const first = page.locator('[data-choice-group="you"] [data-choice-execute]').first()
    // STALE CONTRACT (D-318 U4a): on a phone the hand starts below the reader's scroll edge, so
    // focusing a card's control natively scrolls it into view (measured 660 -> 298). The claim is about
    // the async repaint, so the origin is taken after focus, before the values resolve.
    await first.focus()
    const origin = await page.locator('[data-choice-group="you"] [data-tech]').first().boundingBox()
    await expect(page.locator('[data-choice-value-status]')).toHaveText('Calculating win chances…')
    const calculating = await slot(page)
    expect([calculating.press, clearOfClose(calculating)], `"Calculating win chances…" alone in the slot, clear of the ✕: ${JSON.stringify(calculating)}`).toEqual([null, true])
    await land(page)
    await expect.poll(() => wins(page)).toContain('65')
    expect(await names(page)).toEqual(before)
    const settled = await page.locator('[data-choice-group="you"] [data-tech]').first().boundingBox()
    expect(settled?.x).toBeCloseTo(origin!.x, 0)
    expect(settled?.y).toBeCloseTo(origin!.y, 0)
    await expect(first).toBeFocused()
    await expect(page.locator('[data-choice-recommended]').filter({ hasText: 'Suggested' })).toHaveCount(1)
    const rects = await page.locator('[data-choice-group="you"] [data-tech]').evaluateAll(cards => cards.map(card => {
      const r = card.getBoundingClientRect(), win = card.querySelector('[data-choice-win]')!.getBoundingClientRect()
      const bottom = r.bottom
      return { height: r.height, winBottom: win.bottom, bottom, clipped: card.scrollHeight > card.clientHeight + 1, scroll: card.scrollHeight, client: card.clientHeight, children: [...card.children].map(c => ({ tag: c.tagName, cls: c.className, h: c.getBoundingClientRect().height })) }
    }))
    for (const r of rects) { expect(r.height).toBeCloseTo(176, 0); expect(r.winBottom).toBeLessThanOrEqual(r.bottom - 1); expect(r.clipped, JSON.stringify(r)).toBe(false) }
    // the hand does not sort itself: the slot offers the sort, quietly, where the status was
    const offered = await slot(page)
    expect([offered.status, offered.press, offered.act], 'a hand whose values came after it is offered "Sort by win chance"').toEqual(['', 'Sort by win chance', 'sort'])
    expect(clearOfClose(offered), `...clear of the ✕: ${JSON.stringify(offered)}`).toBe(true)
    await expect(page.locator('[data-choice-value-press]')).toHaveAccessibleName('Sort by win chance')
    await j.clickByMouse('[data-choice-value-press]', 'explicit score sorting ("Sort by win chance")')
    expect((await names(page))[0]).toBe(before[1])
    const sorted = await slot(page)
    expect([sorted.status, sorted.press], 'pressed: the slot says the hand is sorted, and offers nothing').toEqual(['Sorted by win chance', null])
    expect(clearOfClose(sorted), `...clear of the ✕: ${JSON.stringify(sorted)}`).toBe(true)
    const next = page.locator('[data-choice-group="you"] [data-choice-execute]').first()
    await expect(next).toBeFocused()
    await expect(next).toHaveAccessibleName(/Win chance 65%/)
    await page.keyboard.press('Shift+Digit1')
    await expect(page.locator('[data-choice-value-detail]')).toHaveCount(0)
    await expect(next).toHaveAccessibleName(/Win chance 65%/)
    await page.keyboard.press('1')
    await expect(page.locator('[data-executing-tech]')).toHaveAttribute('data-executing-tech', /.+/)
  })
}

// THE LAST NUMBER STAYS WHILE THE SAME HAND IS WORKED OUT AGAIN (WINLAT1, 2026-10-05; the owner, on a phone: "the
// probabilities (win chance) take a while to load properly"). An answer changes the record: the card's own chance follows at once, its
// Win chance stays, dimmed, until the new one lands. A stale number is never CURRENT: it suggests nothing, is not the state's own
// and moves no card. A new deal without numbers starts from "—". Mutants (WINLAT1), each red at the named line:
//   the last numbers dropped while a sum runs (`_readHand`)  -> "every card keeps its last number";
//   a stale view still suggested (`choiceValueView`)         -> the "no suggestion" count;
//   the [data-choice-stale] CSS rule removed                 -> "dimmed: computed opacity".
// ...and it SAYS so (v1.220.0, #267 review), each red at the named line, recorded 2026-10-06:
//   the `[data-choice-stale]::after` ellipsis rule removed -> "a stale number trails an ellipsis";
//   the stale strong's aria-label removed                  -> "a stale number is announced as updating".
// NOT pinned here: the threat card's and the entry's stale words (tests/hand_paint_app.test.mjs has both).
test('a re-solve after an answer keeps each card\'s last Win chance, dimmed, and never treats it as current', async ({ page }) => {
  const j = await ready(page)
  const question = await j.landQuestion()
  expect(question).toBeTruthy()
  await j.openQuestion() // U47 d: Answer for Points precedes the answer; keys cannot take an asking question up.
  await control(page)
  await land(page)
  await expect.poll(() => wins(page)).toContain('65')
  const sorted = await names(page), shown = await wins(page), chance = await page.locator('[data-choice-group="you"] .ngodds').allTextContents()
  expect(shown.every(v => /^\d+$/.test(v)), 'the first values are on every card').toBe(true)
  // the state's own Win % (`currentWinView`, the film's seat row's; the Win/Lose bar's label printed it until WINBAR3)
  await expect.poll(() => page.evaluate(() => String((window as any).__neural.currentWinView().text))).toMatch(/%/)
  await page.keyboard.press('ABC'[question!.correct])
  await j.expectBeat('mc_correct')
  await expect.poll(() => page.evaluate(() => (window as any).__neural._choiceFixture.changes), { message: 'the answer asks for new numbers' }).toBeGreaterThan(0)
  await expect.poll(() => page.locator('[data-choice-group="you"] .ngodds').allTextContents(), { message: "the cards' own chances follow the answer at once" }).not.toEqual(chance)
  const stale = page.locator('[data-choice-group="you"] [data-choice-win][data-choice-stale]')
  expect(await wins(page), 'every card keeps its last number while the same hand re-solves').toEqual(shown)
  await expect(stale).toHaveCount(shown.length)
  await expect(page.locator('[data-choice-value-status]')).toHaveText('Updating win chances…')
  const opacity = await stale.first().evaluate(el => +getComputedStyle(el).opacity)
  expect(opacity, 'dimmed: computed opacity of a stale number').toBeLessThan(0.7)
  // ...AND IT SAYS SO (v1.220.0, #267 review: "dimming alone is easy to miss on a phone or under Dark
  // Reader"): it reads "52%…" and its aria-label is "Win chance 52%, updating".
  const cue = await stale.first().evaluate(el => ({ after: getComputedStyle(el, '::after').content, aria: el.getAttribute('aria-label'), text: el.textContent }))
  expect(cue.after, 'a stale number trails an ellipsis ("52%…")').toBe('"\u2026"')
  expect(cue.aria, 'a stale number is announced as updating').toBe(`Win ${cue.text}%, updating`)
  // a stale number is not current: no suggestion, no state's Win % (it was the legend's number until WINBAR3), no card moved
  await expect(page.locator('[data-choice-group="you"] [data-choice-recommended]').filter({ hasText: /\S/ })).toHaveCount(0)
  expect(await page.evaluate(() => String((window as any).__neural.currentWinView().text)), 'a stale number is not current (the state\'s Win %)').toBe('—')
  expect(await names(page)).toEqual(sorted)
  // the new values land undimmed; a new best does not move a card
  const n = shown.length
  await land(page, [.1, .1, .8, ...Array(n - 3).fill(.1)])
  await expect.poll(() => wins(page)).toContain('80')
  await expect(stale).toHaveCount(0)
  const fresh = await page.locator('[data-choice-group="you"] [data-choice-win]').first().evaluate(el => ({ after: getComputedStyle(el, '::after').content, aria: el.getAttribute('aria-label') }))
  expect(fresh.after, 'a current number has no ellipsis').toBe('none')
  expect(fresh.aria).not.toContain('updating')
  await expect(page.locator('[data-choice-value-status]')).toHaveText('')
  // ...and the new best is OFFERED, not applied: the slot reads "Sort by win chance" (v1.258.0; before, the bold button)
  expect([(await slot(page)).press, (await slot(page)).act], 'a re-solve that changes the best offers the sort, it never applies it').toEqual(['Sort by win chance', 'sort'])
  expect(await names(page)).toEqual(sorted)
  // a new deal has no previous numbers: it starts from "—"
  await page.keyboard.press('1')
  await page.evaluate(() => (window as any).__neural._odds.changed())
  await j.nextHand()
  expect((await wins(page)).every(v => v === '—'), 'a new deal starts from —').toBe(true)
  await expect(stale).toHaveCount(0)
})

// THE KEY'S SHOW STEP (FOLLOW2-R1, v1.293.3; the reader of PR #443, its mutant M3). A digit whose card is scrolled out of the row shows and
// marks it and plays nothing; the same digit again plays it (option-reach.spec.ts). That is safe only if the hand stays as it lies between
// the two presses. It always does now (it once sorted itself when its values landed, unless something had touched it); the values here
// are dealt so that a sort would turn the hand right round (the last card the best). Mutant: `_readHand`'s numbers sort the hand on the table.
test('values that land between two presses of a digit move no card: the second press plays the card the first one showed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await ready(page)
  await control(page)
  const before = await names(page)
  expect(before.length, 'premise: the hand has a seventh card').toBeGreaterThanOrEqual(7)
  const seventh = () => page.evaluate(() => {
    const a = (window as any).__neural, card = a._optionCards[6].card as HTMLElement, r = card.getBoundingClientRect()
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return { tech: card.getAttribute('data-tech'), seen: !!at && card.contains(at), marked: document.activeElement === card.querySelector('[data-choice-execute]') }
  })
  const first = await seventh()
  expect([first.tech, first.seen, first.marked], 'premise: the seventh card is out of view and nothing is marked').toEqual([before[6], false, false])
  expect((await slot(page)).status, 'premise: the win chances have not landed').not.toBe('Sorted by win chance')
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('7')
  await expect.poll(async () => { const c = await seventh(); return [c.seen, c.marked] }, { message: 'the first 7 shows the seventh card and marks it' }).toEqual([true, true])
  await expect(page.locator('[data-executing-tech]'), 'and plays nothing').toHaveCount(0)
  // the win chances land now, between the two presses: the last card the best, so a sort would turn the hand round
  const n = before.length
  await land(page, before.map((_, i) => 0.1 + 0.7 * i / (n - 1)))
  await expect.poll(() => wins(page), { message: 'premise: the values landed (the last card reads 80)' }).toContain('80')
  expect(await names(page), 'the hand did not sort itself between the two presses').toEqual(before)
  const s = await slot(page)
  expect([s.press, s.act], 'the sort is offered, not applied').toEqual(['Sort by win chance', 'sort'])
  await page.keyboard.press('7')
  await expect(page.locator('[data-executing-tech]'), 'the same digit again plays a card').toHaveCount(1)
  expect(await page.evaluate(() => { const a = (window as any).__neural, x = a._execution; return x && a.nodes[x.idx] ? a.nodes[x.idx].t : null }), 'and it is the card that was shown').toBe(before[6])
})

for (const width of [390, 1440]) {
  test(`defender card preserves its own odds and escape identity at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const j = await ready(page, true)
    await control(page)
    const labels = await names(page)
    await land(page)
    await expect.poll(() => wins(page)).toContain('65')
    await j.clickByMouse('[data-choice-value-press]', 'Sort by win chance')
    // Both escapes carry the SAME data-tech (one technique, two defenses), so identity is the
    // card's title. Sorted by the player: the fixture's 65% escape (dealt second) leads.
    const tray = await page.locator('[data-choice-group="you"] .ngchoice-title').allTextContents()
    expect(tray.map(t => t.trim()), 'the 65% escape first').toEqual(['Stack escape', 'Posture up'])
    const chosen = page.locator('[data-choice-group="you"] [data-tech]').first()
    await expect(chosen.locator('[data-choice-read]')).toHaveCount(0)
    await page.keyboard.press('Shift+Digit1')
    await expect(page.locator('[data-choice-preview]')).toHaveCount(0)
    expect(await names(page)).toEqual(labels)
    await j.rig('escape', [0])
    await chosen.locator('.ng-choice-title-button').scrollIntoViewIfNeeded()
    await j.clickByMouse('[data-choice-group="you"] [data-tech]:first-child .ng-choice-title-button', 'choose the identified escape')
    await j.advance(4000)
    // Stack escape's authored destination; Posture up would have landed in open-guard.
    expect(await page.evaluate(() => (window as any).__neural.nodes[(window as any).__neural.currentPos].posId)).toBe('half-guard')
  })
}

test('committing while the values are worked out: values that land late cannot alter the selected card', async ({ page }) => {
  const j = await ready(page)
  await control(page)
  await page.keyboard.press('1')
  const card = page.locator('[data-executing-tech]')
  await expect(card.locator('.ngchoice-title')).not.toBeEmpty()
  await expect(card.locator('[data-cat]')).toHaveText(/Executing|Entering/)
  await expect(card.locator('button')).toHaveCount(0)
  const before = await card.textContent()
  await land(page)
  await expect(card).toHaveText(before!)
  await expect(page.locator('[data-choice-group="you"]')).toHaveCount(0)
  await j.advance(200)
})

for (const defense of [false, true]) {
  test(`unchanged refresh preserves Works and tiny immediate values; defense ${defense}`, async ({ page }) => {
    await ready(page, defense)
    await page.evaluate(() => { (window as any).__neural.choiceChance = () => .001 })
    await control(page, .001)
    await land(page)
    await expect.poll(() => wins(page)).toContain('65')
    const own = page.locator('[data-choice-group="you"]')
    const before = await own.locator('.ngodds').allTextContents()
    expect(before).toContain('<1')
    if (!defense) {
      // an entry prints the finish it leads to ("Works"), never its certain step (v1.213.0)
      const entry = own.locator('[data-tech]').filter({ has: page.locator('[data-immediate-label]', { hasText: 'Works' }) })
      expect(await entry.count()).toBeGreaterThan(0)
      for (const p of await entry.locator('.ngodds').allTextContents()) expect(p).toBe('<1')
    }
    const shown = await wins(page), lies = await names(page)
    await page.evaluate(() => { const a = (window as any).__neural; a.refreshOptionOdds(); a.refreshEscapeOdds(); a.refreshChoiceValues() })
    await land(page)
    await expect.poll(() => own.locator('.ngodds').allTextContents()).toEqual(before)
    expect([await wins(page), await names(page)], 'the same numbers again: nothing changes and nothing moves').toEqual([shown, lies])
    const label0 = (await own.locator('[data-immediate-label]').first().textContent())!.trim()
    await page.keyboard.press('Shift+Digit1')
    await expect(page.locator('[data-choice-value-detail]')).toHaveCount(0)
    await expect(own.locator('[data-immediate-label]').first()).toHaveText(label0)
    expect(await own.locator('.ngodds').allTextContents()).toEqual(before)
  })
}

test('a failed calculation explains the error while keeping the move executable', async ({ page }) => {
  await ready(page); await control(page)
  await page.evaluate(() => (window as any).__neural._choiceFixture.fail('broken'))
  await expect(page.locator('[data-choice-value-status]')).toHaveText('Win chance unavailable')
  expect((await slot(page)).act, 'and Retry is offered').toBe('retry')
  expect((await wins(page)).every(v => v === '—')).toBe(true)
  await page.keyboard.press('Shift+Digit1')
  await expect(page.locator('[data-choice-value-detail]')).toHaveCount(0)
  await expect(page.locator('[data-choice-execute]').first()).toBeEnabled()
  await page.keyboard.press('1')
  await expect(page.locator('[data-executing-tech] .ngchoice-title')).not.toBeEmpty()
})

test('after unmount a sum that comes to rest is inert', async ({ page }) => {
  await ready(page); await control(page)
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  const before = await page.locator('[data-choice-win]').allTextContents()
  await page.evaluate(async () => { const a = (window as any).__neural; a.destroy(); a._choiceFixture.land(); await Promise.resolve(); await Promise.resolve() })
  expect((await page.locator('[data-choice-win]').allTextContents()).every((v, i) => v === before[i]), 'nothing is painted').toBe(true)
  expect(errors).toEqual([])
})

test.describe('touch choice controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('touch the empty media region commits its move and preserves an inert status card', async ({ page }) => {
    const j = await ready(page)
    const card = page.locator('[data-choice-group="you"] [data-tech]').first()
    const name = await card.locator('.ngchoice-title').textContent()
    await card.scrollIntoViewIfNeeded()
    const inspect = card.locator('[data-choice-media]')
    const p = await inspect.evaluate(el => {
      const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
      return { x, y, hit: el.contains(document.elementFromPoint(x, y)) }
    })
    expect(p.hit).toBe(true)
    await page.touchscreen.tap(p.x, p.y)
    await expect(page.locator('[data-executing-tech] .ngchoice-title')).toHaveText(name!)
    await expect(page.locator('[data-executing-tech] button')).toHaveCount(0)
    await j.advance(100)
  })
})


test('Enter on the focused card commits its move; choice groups remain separate', async ({ page }) => {
  await ready(page)
  const card = page.locator('[data-choice-group="you"] [data-tech]').first()
  const name = await card.locator('.ngchoice-title').textContent()
  const before = await page.evaluate(() => ((window as any).__neural.beats || []).filter((b: any) => b.beat === 'commit').length)
  const groups = await page.locator('[data-choice-group]').evaluateAll(groups => groups.map(g => ({ left: g.getBoundingClientRect().left, right: g.getBoundingClientRect().right })))
  expect(groups.length).toBeGreaterThan(1)
  expect(groups[0].right).toBeLessThanOrEqual(groups[1].left)
  await card.locator('[data-choice-execute]').focus()
  await page.keyboard.press('Enter')
  expect(await page.evaluate(() => ((window as any).__neural.beats || []).filter((b: any) => b.beat === 'commit').length)).toBe(before + 1)
  await expect(page.locator('[data-executing-tech] .ngchoice-title')).toHaveText(name!)
})
