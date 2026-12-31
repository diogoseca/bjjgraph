import { expect, test, type Page } from '@playwright/test'
import { journey } from '../dsl'

// Sections are a view of the served article, not a second content pipeline.
// U65 b (owner, 2026-10-29) changes the occlusion claim: the current node stays stationary while
// the article crosses it; cards, gutters and space below shorter tiles may cover its hit target.
// The node visible through that space is NOT clickable: the reader grid owns the mouse there.
// U65 note retires game-page Film Study credits (their film already appears in the stage).
// Source preservation below excludes only those credits; reference-page Videos remain complete.
// Source equality is checked independently of the semantic order. Integrated
// section/media/game controls on the pre-D-318 head (2026-10-16): 46 retained assertion kills plus
// the corrected wheel and two review controls, 49 total. The original wheel
// delivery timeout was NOT a behavioral kill. Capture-phase delivery now reaches
// the ownership assertion. Receipts: orchestrator scratch/article-sections/
// verification-{2,3}-mutants and review-fixes-2-mutants; timeouts never count.
// Initial non-kill: head-over-map survived the dual-pair orb fixture because its
// orb was clear of the misplaced head. The approved-home assertion below rejects
// it; the unchanged native orb-tap journey also passes. TOC geometry/screenshots:
// scratch/article-sections/toc2-shots.json, including five shown widths.
// D-318 delta (2026-10-19): 55 of 58 controls killed at assertions; receipts in
// ci-e26/d318-{retained-controls,header-controls,late-header-control,game-controls}.
// Three remain pending View: reference-videos-removed, pane-card-overflow and
// film-only-node-band-lost. They are not counted as current kills. Initial
// non-kills: aria/contrast targets hit new game rules instead of their original
// semantic rules; corrected targets and separate game-header claims now fail.
// The sync-only body-ID control survived one natural ordering; forcing the real
// backfill after reader publication kills it at the target-identity assertion.
// D-322 retains those 55 results and adds the execution-occupied-space-lost
// assertion kill: 56/59 controls, the same three View cases pending. Receipt:
// ci-e26/d322-execution-control-final; both exact-e26 native-wheel cases also
// fail at the painted-overlap claim, not at input delivery or a readiness wait.
const READY = '[data-reader][data-reader-ready="true"]'
const KNEE = '/Transitions/Knee-Slice-Pass'
const LOOP = '/Submissions/Loop-Choke/from-Half-Guard/Defender'
// D-338 retired Focus (its reading* overrides are no longer read). QUIET seeds the same closed
// Questions and Moves and silent Feedback through the game layers; the map stays shown, as
// leaving Focus showed it for the other-half tap.
const QUIET = { v: 2, settings: { landCard: false, landHand: false, landFeedback: false }, settingsAt: {} }
const state = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural
  return { paused: a.paused, played: !!a._played, misses: (a.beats || []).filter((b: any) => b.beat === 'land_q_expired').length, deals: (a.beats || []).filter((b: any) => b.beat === 'options_dealt').length }
})

for (const path of [
  '/Positions/Mount', '/Positions/Mount/Top', '/Positions/Mount/Bottom',
  KNEE, KNEE + '/Attacker', KNEE + '/Defender',
  '/Submissions/Loop-Choke', '/Submissions/Loop-Choke/from-Half-Guard', LOOP,
  '/Submissions/Loop-Choke/from-Half-Guard/Attacker',
  '/Principles/Frames', '/Learning/Position-Over-Submission',
  '/Systems/Danaher-Pin-Escape-Fundamentals-System',
]) {
  // The deploy gate (@curated) runs ONE of these, the first route, /Positions/Mount: one quick test per surface (U147 a, v1.263.0).
  // Every case runs in e2e-full's core shards on each PR and each merge to dev; tests/artifacts/deploy_gate.json.
  test(`${path === '/Positions/Mount' ? '@curated ' : ''}semantic sections preserve every published source block: ${path}`, async ({ page }) => {
    const j = journey(page)
    await j.boot(path, { initialState: QUIET })
    await expect(page.locator(READY)).toBeVisible()
    const proof = await page.evaluate(async () => {
      // D-338 lifts the Videos section into the game flow above the hand: read the whole reader.
      const root = document.querySelector('[data-reader]')!, body = root
      const norm = (s: string | null) => (s || '').replace(/Play as /g, 'Read as ').replace(/\s+/g, ' ').trim()
      const sources = [...new Set([...body.querySelectorAll('[data-source-path]')].map(e => e.getAttribute('data-source-path')!))]
      const missing: string[] = [], position = /^\/Positions\//.test(root.getAttribute('data-reader-path')!)
      for (const path of sources) {
        const res = await fetch(path); if (!res.ok) throw Error(path + ': ' + res.status)
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html')
        const fragments = [...body.querySelectorAll('[data-source-path]')].filter(e => e.getAttribute('data-source-path') === path)
        const shown = fragments.map(e => norm(e.textContent)).join(' ')
        const guide = fragments.some(e => e.getAttribute('data-reader-article') === 'guide')
        const source = doc.querySelector('article')!
        const selected = guide || !/\/(Top|Bottom|Attacker|Defender)$/.test(root.getAttribute('data-reader-path')!) ? [source] : [...source.querySelectorAll('#safety-considerations')]
        for (const container of selected) for (const leaf of container.querySelectorAll('p,li,th,td')) {
          if (!/^\/(Principles|Learning|Systems)\//.test(root.getAttribute('data-reader-path')!) && leaf.closest('#film-study,#official-preview')) continue
          // A position's How it works is cut once at a sentence end, behind Read more (U101 b), and the template's wikilink
          // inside raw HTML prints as its name, so a paragraph is whole when every sentence of it shows.
          const text = norm(leaf.textContent)
          for (const line of position ? text.replace(/\[\[.*?\|(.*?)]]/, '$1').split(/(?<=[.!?])\s+(?=[A-Z])/) : [text]) if (line && !shown.includes(line)) missing.push(line)
        }
      }
      const cards = [...root.querySelectorAll('[data-reader-body]>.ng-section-card,.ng-reader-game>.ng-section-card')]
      return { sources, missing, types: cards.map(c => c.getAttribute('data-section-type')), count: cards.length,
        ids: [...root.querySelectorAll('[id]')].map(e => e.id), horizontalTabs: root.querySelectorAll('.ng-reader-contents,[data-land-more]').length,
        reference: /\/(Principles|Learning|Systems)\//.test(root.getAttribute('data-reader-path')!),
        hand: (window as any).__neural._optList?.length || 0 }
    })
    expect(proof.sources.length).toBeGreaterThan(0)
    expect(proof.missing, 'all published paragraphs, list entries and table cells remain').toEqual([])
    expect(proof.count).toBeGreaterThan(2)
    expect(new Set(proof.ids).size).toBe(proof.ids.length)
    expect(proof.horizontalTabs).toBe(0)
    // Positions read in the owner's order (2026-11-01): article-order.spec.ts. Everything else keeps this one, except that
    // S1 a (owner, 2026-11-06): a submission's guide leaves this order and goes last; safety-line.spec.ts pins it.
    // WAS: a transition and a submission read this list too, mistakes last. NOW (MORE2, the owner's U269 a, 8 Dec 2026): a technique
    // reads its mistakes third and its related principles after its own (related-principles.spec.ts); a reference page keeps it.
    const main = /^\/Positions\//.test(path) ? ['videos', 'aka', 'confused', 'definition', 'principles', 'options', 'safety', 'mistakes', 'statistics', 'overview', 'prerequisites', 'training']
      : /^\/(Transitions|Submissions)\//.test(path) ? ['videos', 'overview', 'mistakes', 'principles', 'principle-links', 'recognition', 'setup', 'prerequisites', 'options', ...(path.startsWith('/Submissions/') ? [] : ['safety'])]
      : ['videos', 'overview', 'principles', 'recognition', 'setup', 'prerequisites', 'options', 'safety', 'mistakes']
    const actual = proof.types.filter(t => main.includes(t!))
    expect([...new Set(actual)]).toEqual(main.filter(t => proof.types.includes(t)))
    if (proof.types.includes('related')) expect(proof.types.slice(proof.types.indexOf('related'))).toEqual(proof.reference && proof.types.includes('sources') ? ['related', 'sources'] : ['related'])
    if (proof.reference) expect(proof.hand).toBe(0)
    expect(await state(page)).toMatchObject({ paused: true, played: false, misses: 0, deals: 0 })
  })
}

for (const width of [1366, 390]) {
  // STALE CONTRACT (D-338, owner): Videos, Moves, Questions, then the article; no header names
  // Moves or Questions, and Focus/Browse no longer sit above them. Each boundary is still one
  // measured gap, the prose cards keep the six-pixel token, and the hand is never rebuilt.
  // STALE CONTRACT (D-368, layout C): nothing is lifted above Moves any more. Moves lead the flow at the
  // parts' own step after the node band; the current card, when a film exists, sits in the stage beside
  // or above the question, and the Videos section reads with the article.
  test(`${width}px choices precede section cards and preserve the six-pixel token`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    const j = journey(page)
    await j.boot(LOOP)
    await expect(page.locator(READY)).toBeVisible()
    // An untouched hand sorts itself once, when its win chances land, and the article can be ready before that. So the cards are
    // kept once no sort is to come: any other order, or another element, at the end is then a hand that was built again.
    const snapshot = await page.evaluate(() => {
      const a = (window as any).__neural; (window as any).__sectionsHand = a.optionsRef.current;
      (window as any).__sectionsCards = [...a.optionsRef.current.querySelectorAll('.ngchoice-title')]
      return { titles: [...a.optionsRef.current.querySelectorAll('.ngchoice-title')].map(e => e.textContent) }
    })
    const measure = () => page.evaluate(() => {
      // U11 (D-355): where the index shows, a closed section leaves no placeholder; the visible cards keep the token.
      const a = (window as any).__neural, r = a._reader, cards = [...document.querySelectorAll('[data-reader-body] > .ng-section-card')].filter(c => (c as HTMLElement).getClientRects().length)
      const card = a._landEl.getBoundingClientRect(), hand = a.optionsRef.current.getBoundingClientRect(), first = cards[0].getBoundingClientRect(), head = r.head.getBoundingClientRect()
      const choices = [...a.optionsRef.current.querySelectorAll('[data-tech]')].map((c: Element) => c.getBoundingClientRect()).filter((b: DOMRect) => b.width && b.height)
      if (!choices.length) throw Error('No painted Moves cards')
      const ask = a._landEl.querySelector('[data-land-ask-text]').getBoundingClientRect(), css = getComputedStyle(a._landEl)
      const labels = r.gameSections.map((s: any) => s.card.getBoundingClientRect().height)
      return { deck: a._landEl.classList.contains('ng-land-deck'),
        askGap: ask.top - Math.max(...choices.map((b: DOMRect) => b.bottom)), askTop: ask.top, askBottom: ask.bottom, handTop: hand.top, handBottom: hand.bottom,
        token: parseFloat(css.getPropertyValue('--section-gap')), padding: css.padding,
        headGap: hand.top - head.bottom, lifted: !!r.videoCard, cardGap: card.top - hand.bottom, sectionGap: r.articleEl.getBoundingClientRect().top - card.bottom,
        // U104: in columns the stage's two cells head them, and the article starts below the shorter. With no film its cell is
        // empty and ends at the question's top line, so the right column runs up beside the question.
        lanes: new Set(cards.map(c => Math.round(c.getBoundingClientRect().left))).size, cardTop: card.top, cardBottom: card.bottom,
        filmBottom: a._landFilmEl?.getClientRects().length ? a._landFilmEl.getBoundingClientRect().bottom : null, articleTop: r.articleEl.getBoundingClientRect().top,
        headInArticle: r.head.parentElement === r.game && r.head.contains(r.tools) && r.head.hasAttribute('data-bare'),
        sectionHeaders: labels, step: a._landEl.classList.contains('ng-land-deck') ? 16 : a.isMobile() ? 8 : 12,
        backs: 3 * (a._landStackEl?.childElementCount || 0),
        // Owner (2026-11-06): two columns have no rows, so a gap is measured down each column, between neighbours in it.
        gaps: [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().left)))].flatMap(left => {
          const lane = cards.map(c => c.getBoundingClientRect()).filter(r => Math.round(r.left) === left).sort((x, y) => x.top - y.top)
          return lane.slice(1).map((r, i) => r.top - lane[i].bottom)
        }),
        margins: cards.map(c => parseFloat(getComputedStyle(c).marginBottom)),
        overflow: a._readerEl.scrollWidth - a._readerEl.clientWidth }
    })
    const normal = await measure()
    expect(normal.deck).toBe(true)
    expect(normal.lifted, 'nothing is lifted above Moves').toBe(false)
    expect(normal.headInArticle).toBe(true)
    expect(normal.headGap, 'Moves lead the flow at the parts\' step').toBeCloseTo(normal.step, 0)
    expect(normal.sectionHeaders, 'no header names an open Moves or Questions').toEqual([0, 0])
    // v1.435.0: the question is a part of its own after the choices (and after the video where there is one: none here), at the parts' step, at
    // every width. WAS (VIDEO1, VIDEO3): 6px under the choices' cards, on a computer inside the row's own band.
    expect(normal.cardGap, 'the question follows the choices at the parts\' step').toBeCloseTo(16, 0)
    expect(normal.askGap, 'and no painted gap is wider than that step, the row\'s own foot and the 6px token').toBeLessThanOrEqual(16 + 8 + normal.token)
    expect(normal.padding).toBe('0px 0px 0px 3px')
    // The deck's backs peek 3px per remaining card below the face; the token is paid after them.
    // U47 d: a reading arrival's question asks alone, with no backs until Answer for Points (which
    // would start play, so this reading journey cannot take it up); landcard-deck.spec.ts measures
    // the shown deck's backs and its article clearance.
    expect(normal.backs, 'U47 d: the asking question shows no backs').toBe(0)
    // v1.435.0: at every width: the asking line spans both columns (WAS U104: in columns the article followed the stage's shorter cell)
    expect(normal.sectionGap, 'the article follows Questions (and its backs) at the six-pixel token').toBeCloseTo(normal.backs + 6, 0)
    // U12 a (D-355): the article's own ✕ is its top row; the first section follows it directly.
    // v1.253.0 (U114 a): the article's ✕ row this checked the first section against is retired.
    const gapScale = width < 600 ? 3 : 4
    expect(normal.gaps.length).toBeGreaterThan(0)
    expect(normal.gaps.every(g => Math.abs(g - 6 * gapScale) < 1)).toBe(true)
    expect(normal.overflow).toBeLessThanOrEqual(1)
    await page.locator('[data-section-toggle=principles]').scrollIntoViewIfNeeded()
    await j.clickByMouse('[data-section-toggle=principles]')
    await expect(page.locator('[data-section-type=principles]')).toHaveAttribute('data-collapsed', 'true')
    expect((await measure()).gaps.every(g => Math.abs(g - 6 * gapScale) < 1)).toBe(true)
    expect(await page.evaluate(() => (window as any).__sectionsHand === (window as any).__neural.optionsRef.current)).toBe(true)
    expect(await page.evaluate(() => {
      const w = window as any, cards = [...w.__neural.optionsRef.current.querySelectorAll('.ngchoice-title')]
      return { titles: cards.map((e: any) => e.textContent), same: cards.every((e, i) => e === w.__sectionsCards[i]) && cards.length === w.__sectionsCards.length }
    })).toEqual({ titles: snapshot.titles, same: true })
    // v1.251.1: nothing changes this token at runtime, and the sides stay layoutNow's, sorted on the real 24px gap. A side stale for 48px can
    // hold a tile under an earlier float (CSS 2.1 9.5.1 rule 5), so a gap down a column can read more than the token: 87.5 here since Training
    // split, with the page correct. The gap IS each tile's margin, so that is what follows the token. gap-hard-coded and gap-extra-phone
    // prove this can fail, at 1366 and at 390.
    await page.locator(READY).evaluate(e => (e as HTMLElement).style.setProperty('--section-gap', '12px'))
    const poked = await measure()
    expect(poked.margins.every(m => m === 12 * gapScale), `every tile's margin follows the token (${poked.margins})`).toBe(true)
    // One column has no sides to go stale, so there every gap is the token's exactly.
    expect(poked.gaps.every(g => width < 600 ? Math.abs(g - 12 * gapScale) < 1 : g >= 12 * gapScale - 1), `the gaps follow it (${poked.gaps})`).toBe(true)
    expect(await state(page)).toMatchObject({ paused: true, played: false, misses: 0 })
  })
}

/** Is a reward's screen up? It goes by itself, 4.8 s of WALL clock after it came, which can fall between this look and the press on its ✕:
 * the look that finds it stops that timer (as readingOtherHalf in the DSL does). */
const rewardStays = (page: Page) => page.evaluate(() => {
  const el = document.querySelector('[data-reward-close]')
  if (el) clearTimeout((window as any).__neural._challengeRewardTimer)
  return !!el
})

test('optional chrome frame preserves the node band and every flow gap', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1600 })
  const j = journey(page)
  await j.boot(LOOP)
  await expect(page.locator(READY)).toBeVisible()
  await j.advance(500)
  // every figure below is measured on the question's card: one that is not there yet measures 0 px everywhere (a red on CI, 26 Dec 2026)
  await expect.poll(() => page.evaluate(() => (window as any).__neural._landEl?.getBoundingClientRect().height || 0), { message: "premise: the question's card is on the page" }).toBeGreaterThan(0)
  const result = await page.evaluate(() => {
    const a = (window as any).__neural, r = a._reader, head = r.root.querySelector('.ng-reader-head')
    // D-318 keeps the node reservation fixed. Chrome relocates the head out of the flow;
    // only that measured reservation is removed. D-338: the flow reads Videos, Moves,
    // Questions with Book shown (card over hand with it off), so the part gap is measured
    // in flow order and the article follows the lower part.
    r.gameTop = 180
    // a submission's choices that come late hold the line being read for 1.5 s, through every layout (`late`, v1.428.0): on a busy machine
    // this measured inside it, and the 32 px asked for came out as 0 (9 of 100). The hold is over here
    r.late = 0
    const measure = () => {
      // U65 retains an unpainted Videos preference control; only painted tiles have flow gaps.
      const c = a._landEl.getBoundingClientRect(), h = a.optionsRef.current.getBoundingClientRect(), cards = ([...r.root.querySelectorAll('.ng-section-card')] as HTMLElement[]).filter(e => e.getClientRects().length)
      const first = r.videoCard && !r.videoCard.hidden ? r.videoCard : a.optionsRef.current
      return { top: r.root.getBoundingClientRect().top, start: parseFloat(first.style.top), cardTop: c.top,
        cardGap: Math.max(h.top - c.bottom, c.top - h.bottom), articleGap: r.articleEl.getBoundingClientRect().top - Math.max(c.bottom, h.bottom),
        band: r.nodeBand?.height, inlineHead: head.parentElement === r.game ? head.getBoundingClientRect().height + 6 : 0,
        gaps: cards.slice(1).map((e, i) => e.getBoundingClientRect().top - cards[i].getBoundingClientRect().bottom) }
    }
    r.layoutNow()
    const before = measure(), ownTop = Math.max(68, (a.wrapRef.current.querySelector('.ng-logo')?.getBoundingClientRect().bottom || 0) + 12)
    const headBottom = ownTop + 24, offset = 8
    // D-368 (layout C): Moves lead at the parts' step after the band, or after an inline head that is taller.
    const step = a._landEl.classList.contains('ng-land-deck') ? 16 : a.isMobile() ? 8 : 12
    const expectedStart = r.nodeBand.height + Math.max(before.inlineHead, step), headLead = Math.max(before.inlineHead, step) - step
    let sameHead = false
    a.readerChromeFrame = (el: HTMLElement) => { sameHead = el === head; return { headBottom, offset } }
    r.layoutNow(); const hooked = measure()
    const readingEnd = r.root.getBoundingClientRect().bottom, readingReserve = innerHeight - readingEnd - 40
    a.readerChromeFrame = () => ({ headBottom, offset, bottomReserve: readingReserve })
    r.layoutNow(); const readingReserved = { geometry: measure(), end: r.root.getBoundingClientRect().bottom }
    a.readerChromeFrame = () => ({ headBottom, offset })
    // v1.253.0 (U114 a): the Book-off clamp this exercised (against the shelf's top) is retired with the article-away view.
    r.gameTop = 180; delete a.readerChromeFrame
    r.layoutNow()
    const after = measure()
    a.readerChromeFrame = () => null; r.layoutNow(); const nullHook = measure()
    a.readerChromeFrame = () => undefined; r.layoutNow(); const undefinedHook = measure()
    delete a.readerChromeFrame
    return { before, after, nullHook, undefinedHook, ownTop, expectedStart, headLead, headBottom, offset, hooked, readingEnd, readingReserved, sameHead }
  })
  expect(result.before.top).toBeCloseTo(result.ownTop, 2)
  expect(result.before.start).toBeCloseTo(result.expectedStart, 2)
  expect(result.sameHead).toBe(true)
  // One decimal: Chromium lays out in 1/64px, and a card this far down (U90 a's taller band at 1600) lands on a neighbouring unit.
  expect(result.hooked.cardTop - result.before.cardTop).toBeCloseTo(result.headBottom - result.ownTop + result.offset - result.headLead, 1)
  expect(result.hooked.band).toBe(result.before.band)
  expect(result.hooked.start).toBeGreaterThan(result.offset)
  expect(result.hooked.cardGap).toBeCloseTo(result.before.cardGap, 1)
  expect(result.hooked.articleGap).toBeCloseTo(result.before.articleGap, 1)
  for (const [i, gap] of result.hooked.gaps.entries()) expect(gap).toBeCloseTo(result.before.gaps[i], 1)
  expect(result.readingReserved.geometry).toEqual(result.hooked)
  expect(result.readingReserved.end - result.readingEnd).toBeCloseTo(40, 1)
  // Within Chromium's 1/64px layout unit: a card at U90 a's depth rounds to a neighbouring unit on a later pass.
  for (const geometry of [result.after, result.nullHook, result.undefinedHook]) for (const key of Object.keys(result.before) as (keyof typeof result.before)[]) {
    if (key === 'gaps') for (const [i, gap] of result.before.gaps.entries()) expect(geometry.gaps[i]).toBeCloseTo(gap, 1)
    else expect(geometry[key] as number, key).toBeCloseTo(result.before[key] as number, 1)
  }

  await j.boot('/Principles/Frames', { initialState: QUIET })
  await expect(page.locator(READY)).toBeVisible()
  const reference = await page.evaluate(() => {
    const a = (window as any).__neural, r = a._reader, head = r.root.querySelector('.ng-reader-head'), title = head.querySelector('h1')
    const measure = () => ({ top: r.root.getBoundingClientRect().top, headTop: head.getBoundingClientRect().top, title: title.textContent, flow: getComputedStyle(head).position, inside: r.root.contains(title) })
    r.layoutNow(); const before = measure()
    a.readerChromeFrame = () => null; r.layoutNow(); const nil = measure()
    a.readerChromeFrame = () => undefined; r.layoutNow()
    return { before, nil, absent: measure() }
  })
  expect(reference.before).toMatchObject({ flow: 'relative', inside: true })
  expect(reference.nil).toEqual(reference.before)
  expect(reference.absent).toEqual(reference.before)
  await expect(page.locator('.ng-reader-head h1')).toBeVisible()
})

for (const width of [1366, 390]) {
  test(`${width}px chrome keeps the same controls in their approved homes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    const j = journey(page)
    await j.boot(LOOP)
    await expect(page.locator(READY)).toBeVisible()
    const result = await page.evaluate(() => {
      const a = (window as any).__neural, r = a._reader, head = r.head, tools = r.tools
      // D-338 removed Focus and Browse: a game page's head carries no control, and the flow's
      // first part is Videos (or Moves without them).
      const first = r.videoCard && !r.videoCard.hidden ? r.videoCard : a.optionsRef.current
      const measure = () => ({ headInFlow: head.parentElement === r.game, toolsInHead: tools.parentElement === head,
        toolsInFlow: tools.parentElement === r.game, beforeSections: tools.getBoundingClientRect().bottom <= first.getBoundingClientRect().top,
        controls: head.querySelectorAll('button').length, bare: head.hasAttribute('data-bare') })
      r.layoutNow(); const before = measure()
      a.readerChromeFrame = (el: HTMLElement) => { el.style.position = 'fixed'; el.style.top = '12px'; return { headBottom: 80, offset: 8 } }
      r.layoutNow(); const active = measure()
      const same = r.head === head && r.tools === tools
      a.readerChromeFrame = () => null; r.layoutNow()
      return { before, active, restored: measure(), same, position: getComputedStyle(head).position }
    })
    expect(result.before).toMatchObject({ headInFlow: true, toolsInHead: true, beforeSections: true, controls: 0, bare: true })
    expect(result.active).toMatchObject({ headInFlow: false, toolsInHead: width > 640, toolsInFlow: width <= 640, controls: 0 })
    if (width <= 640) expect(result.active.beforeSections).toBe(true)
    expect(result.same).toBe(true)
    expect(result.restored).toEqual(result.before)
    expect(result.position).toBe('absolute')
  })
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1152, height: 900 }, { width: 1151, height: 900 }, { width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 641, height: 844 }, { width: 640, height: 844 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`contents and header targets at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport); await page.emulateMedia({ reducedMotion: 'reduce' })
    const j = journey(page)
    await j.boot(KNEE + '/Attacker', { initialState: QUIET })
    await expect(page.locator(READY)).toBeVisible()
    // Closed pane: 680px article + two (200px TOC + 24px edge + 12px gap) gutters.
    // Hidden on narrow tablets as well as phones; the article never yields width.
    const hasToc = viewport.width >= 1350 && viewport.height > 500 // U97 b (owner, 2026-11-06): a line keeps 45 characters
    const header = page.locator('[data-section-toggle=principles]'), body = page.locator('[data-section-type=principles] .ng-section-body')
    await expect(page.locator('.ng-reader-contents-button')).toHaveCount(0)
    const column = await page.locator('.ng-reader-article').boundingBox()
    expect(column!.x + column!.width / 2).toBeCloseTo(viewport.width / 2, 1)
    expect(column!.width).toBe(Math.min(680, viewport.width - 24))
    // STALE CONTRACT (D-338): one close icon on every width, the section's own ✕; the index only
    // navigates (its eyes are gone). RETIRED with them: "eye changes visibility without navigation".
    // STALE CONTRACT (D-355, U9 b and U11): the index sits on the LEFT, 24px in, and where it shows a closed
    // section leaves NO placeholder in the content: the index row carries it (greyed, its eye) and reopens it.
    // Without the index, the closed section is one compact line, its greyed name and then its eye, no icon.
    await header.scrollIntoViewIfNeeded(); await j.readerLayoutSettled(); await j.clickByMouse('[data-section-toggle=principles]', "the section's ✕")
    await expect(header).toHaveAttribute('aria-expanded', 'false'); await expect(body).toBeHidden()
    expect(await header.getAttribute('aria-controls')).toBe(await body.getAttribute('id'))
    await expect(page.locator('.ng-reader .ng-section-glyph'), 'sections no longer have icons').toHaveCount(0)
    // WAS (U25 a, D-338, D-475, U16B-S1): without the index, the closed section waited in "Hidden sections (1)" at the article's end
    // as a light label (no box, no shadow, no border), one compact 44px line with "Show", at 7:1 contrast, reopened by Space.
    // NOW (U131 b2, HIDESEC2): it leaves nothing; its message stands in its place for five seconds and Undo brings it back (the
    // keyboard path here: focus Undo, Space). The 7:1 claim is carried to the message's sentence. hidden-sections.spec.ts pins the rest.
    const message = page.locator('[data-hidesec-notice=principles]')
    if (!hasToc) {
      await expect(page.locator('.ng-reader-toc')).toBeHidden()
      await expect(header).toBeHidden()
      await expect(page.locator('.ng-reader-hidden'), 'no Hidden sections fold').toBeHidden()
      await expect(message, 'its message stands in its place').toBeVisible()
      await expect(body, 'and its body stays hidden').toBeHidden()
      // The resting message, not its hover: the mouse that closed it is still over it.
      await page.mouse.move(viewport.width - 2, viewport.height - 2)
      const contrast = await message.evaluate(e => {
        const lum = (color: string) => { const c = color.match(/\d+/g)!.slice(0, 3).map(x => { const n = +x / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4 }); return c[0] * .2126 + c[1] * .7152 + c[2] * .0722 }
        const fg = lum(getComputedStyle(e).color), bg = lum(getComputedStyle(e).backgroundColor)
        return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05)
      })
      expect(contrast, 'U16B-S1, carried to the message: its sentence keeps 7:1 contrast').toBeGreaterThanOrEqual(7)
      await message.locator('[data-hidesec-undo]').focus(); await page.keyboard.press('Space')
    } else {
      await expect(page.locator('.ng-reader-toc')).toBeVisible()
      await expect(page.locator('.ng-reader-toc button')).toHaveCount(0)
      const toc = await page.locator('.ng-reader-toc').boundingBox()
      // TOCR1 (owner, 2026-12-17: "move the toc right pls"). WAS (U9 b): left of the column, at the 24px inset from the left edge.
      expect(toc!.x - column!.x - column!.width, 'the index sits right of the column').toBeGreaterThanOrEqual(12)
      expect(viewport.width - toc!.x - toc!.width, 'at the 24px inset from the right edge').toBe(24)
      // WAS (U11): "no placeholder where the index carries it". NOW (U131 b2): its message stands in its place for five seconds here too.
      await expect(message, 'its message stands in its place').toBeVisible()
      await expect(page.locator('[data-toc-type=principles]'), 'the index shows the section closed').toHaveAttribute('data-collapsed', 'true')
      await expect(page.locator('[data-toc-type=principles] .ng-section-eye'), 'with its eye').toBeVisible()
      await page.locator(READY).evaluate(e => { e.scrollTop = 0 })
      await j.pressIndex('principles', 'the index row reopens the closed section')
      await expect(header).toBeFocused()
      await expect(message, 'and its message goes with it').toHaveCount(0)
    }
    await expect(body).toBeVisible(); await expect(header).toHaveAttribute('aria-expanded', 'true')
    const before = await state(page); await j.advance(20000); expect(await state(page)).toEqual(before)
  })
}

// Measure this frame's published label strings/baselines with their actual font,
// and both drawn seats through LY. Never use the camera target or stored n.y.
// GOLD1-R4 (the map reader's D5), mutants on 605a2d744: P1, the position's name exempt from the rule, red at "1152px: the
// position's name goes where the rule says" (written on its usual side where the article paints over it); R1a, the box rule
// again, a NON-KILL here (every reading frame has the article's paint on both sides and every at-rest frame a clear usual
// side, so the two rules agree in these frames): map-names.spec.ts's see-through fixture and lists-picker.spec.ts hold it.
// v1.280.0 (POSNAME): the position's own name is never written under a control, so with the article across the node it is
// not written that frame; `needLabel` false lets the reading frame have none (`labels` empty, `named` false)
const tocCanvasGeometry = (page: Page, needLabel = true) => page.evaluate((needLabel) => {
  const a = (window as any).__neural, n = a.nodes[a.focusIdx], scale = a.W / a.cam.vw
  const pair = a._lastPairLabel, rich = a._lastRichLabel
  const group = pair && pair.focused && [n.idx, n.pi].includes(pair.idx) ? pair : null
  const label = group || (rich && rich.big && rich.idx === n.idx ? rich : null)
  if (!label && needLabel) throw Error('The current node must have a drawn label')
  const ctx = document.createElement('canvas').getContext('2d')!, fam = a._displayFam || "'Space Grotesk'"
  // UXLAB #87: the role line is measured at the font and spacing the frame published (x1.3, 800, letter-spaced on the focus)
  const f = (weight: number, size: number) => `${weight} ${size}px ${fam}, sans-serif`
  const rows = !label ? [] : group ? [[group.main, group.nameY, f(700, group.namePx)], [group.qual, group.qualY, f(600, 11.5)], [group.sub, group.subY, group.subFont, group.subLs]]
    : [[rich.name, rich.nameY, f(700, rich.namePx)], [rich.qual, rich.qualY, f(600, 11.5)], [rich.kicker.toUpperCase(), rich.roleY, rich.roleFont, rich.roleLs]]
  const labels = !label ? [] : rows.filter(([text]) => text).map(([text, y, font, ls]) => {
    ctx.font = font as string; (ctx as any).letterSpacing = ls || '0px'
    const m = ctx.measureText(text as string)
    return { left: label.ox - m.actualBoundingBoxLeft, right: label.ox + m.actualBoundingBoxRight,
      top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent, text }
  })
  const k = Math.max(.4, Math.min(1, a.cam.vw / (a.graphW * .5)))
  const orbs = [n, n.pi >= 0 ? a.nodes[n.pi] : null].filter(Boolean).map(q => {
    const x = a.W / 2 + (q.x - a.cam.cx) * scale, y = a.H / 2 + (a._LY(q) - a.cam.cy) * scale
    // Include the focus rim and the widest triangle/diamond extremity.
    const r = a._nodeHalfW(q, scale, k, a._lodK ?? 1)
    return { left: x - r, right: x + r, top: y - r, bottom: y + r }
  })
  const t = a._reader.contents.getBoundingClientRect()
  const toc = { left: t.left, right: t.right, top: t.top, bottom: t.bottom }
  // WHAT THE FRAME WRITES, not what it laid out (v1.439.0). The label's record says where the name was placed; as the page slides, a name the page comes to lie on is
  // taken away (edge-line.src.js, `told`) and its record stays. So the same frame is drawn once more and its letters are read, each with its strength
  const ink: string[] = [], pen = a.ctx, write = pen.fillText
  pen.fillText = function (s: string, ...at: any[]) { if (this.globalAlpha > 0.02) ink.push(s); return write.call(this, s, ...at) }
  try { a.draw() } finally { pen.fillText = write }
  const written = labels.filter(r => ink.includes(r.text as string))
  const intersections = [...written, ...orbs].filter(r => r.left < toc.right && r.right > toc.left && r.top < toc.bottom && r.bottom > toc.top)
  const bounds = [...labels, ...orbs], mid = a.pairMid(n)
  // THE RULE, as the frame states it (GOLD1-R4, the map reader's D5): the two boxes the position's name tried this frame
  // (`_lastPosCand`) judged by the narrowed rule: inside the map (4 px in) and under no control that PAINTS over the box padded
  // 3 px (`_nameBlocks`, `_hides` with `part`); its usual side, else the mirror, else not written. Whether the frame names
  // the seat is then determinate, not a branch the spec skips
  const c = a._lastPosCand, NB = a._nameBlocks()
  const ok = (b: any) => { const o = { l: b.l - c.pad, r: b.r + c.pad, t: b.t - c.pad, b: b.b + c.pad }
    return b.l >= NB.l + 4 && b.r <= a.W - 4 && b.t >= 4 && b.b <= a.H - 4
      && !NB.blocks.some((q: any) => o.l < q.r && o.r > q.l && o.t < q.b && o.b > q.t && a._hides(q, o, 'name', true)) }
  const rule = !c ? null : { at: c.at, claims: c.claims, ruleAt: ok(c.usual) ? 'usual' : ok(c.mirror) ? 'mirror' : null }
  return { toc, labels, written: written.length, orbs, intersections, map: a._graphInputOn(), reading: !!a._reader.interacting, rule,
    center: (Math.min(...bounds.map(r => r.left)) + Math.max(...bounds.map(r => r.right))) / 2, named: !!label,
    orbCenter: (Math.min(...orbs.map(r => r.left)) + Math.max(...orbs.map(r => r.right))) / 2,
    point: { x: a.W / 2 + (mid.x - a.cam.cx) * scale, y: a.H / 2 + (mid.y - a.cam.cy) * scale },
    // where the app frames this place in this window (place-view.src.js): from its own answer, the open pane's push added here. Not from the camera, nor from
    // `_paneCameraTarget`, which a correction would change on both sides of the claim
    framed: (() => { const v = a._placeView?.(n, a.camTarget)?.at; return v ? { x: a.W / 2 + (mid.x - v.cx) * a.W / v.vw + a._paneLayout().shift - v._paneFraction * a.W, y: a.H / 2 + (mid.y - v.cy) * a.W / v.vw } : null })(),
    firstTop: a._reader.head.getBoundingClientRect().top }
}, needLabel)

// STALE CONTRACT: D-318 U4a replaces the free-gutter correction with centred
// arrival and native occlusion. Restoring that correction must fail this claim.
// CLAIM CHANGED (v1.439.0). Old: the place stands in the middle of the window. New: it stands where the app frames it with its own moves, whole inside
// the window (what is right about a framing: place-view.spec.ts, tests/place_view.test.mjs). A correction on top of it, for a gutter or anything else, is
// still red here; and everything else is asked as before: over the article's first row, its name where the rule says, still while the article crosses it.
// A place may stand beside the index now (from 1350 px on), its name in the index's lane while that is empty: the name gives way as the index comes up, and is
// asked for by what the frame writes. In the middle of the window it never came near.
test('current node stays where it is framed while the native article crosses it at every width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot(LOOP)
  await expect(page.locator(READY)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1152, 900], [1200, 900], [1280, 900], [1366, 900], [1440, 900], [1024, 768], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await page.locator(READY).evaluate(e => { e.scrollTop = 0 })
    await j.advance(3000); await page.evaluate(() => document.body.offsetHeight); await j.advance(3000)
    // Repeated reading can mint White Foundations. Its deliberate phone overlay
    // covers the node band; dismiss it natively before testing article occlusion.
    if (await rewardStays(page)) await j.clickByMouse('[data-reward-close]')
    if (width >= 1350) await expect(page.locator('.ng-reader-toc')).toBeVisible() // U97 b
    else await expect(page.locator('.ng-reader-toc')).toBeHidden()
    const board = await tocCanvasGeometry(page)
    expect(board.map).toBe(true)
    expect(board.framed, width + 'px: the app frames the place').not.toBeNull()
    expect(Math.hypot(board.point.x - board.framed!.x, board.point.y - board.framed!.y), width + 'px: the place stands where it is framed').toBeLessThan(1)
    expect(board.written, width + 'px: at rest every row of its name is written').toBe(board.labels.length)
    expect(Math.min(...board.labels.map(r => r.left), ...board.orbs.map(r => r.left)), width + 'px: whole inside the window').toBeGreaterThanOrEqual(0)
    expect(Math.max(...board.labels.map(r => r.right), ...board.orbs.map(r => r.right)), width + 'px: whole inside the window').toBeLessThanOrEqual(width)
    expect(Math.max(...board.labels.map(r => r.bottom), ...board.orbs.map(r => r.bottom))).toBeLessThan(board.firstTop)
    expect(board.intersections, width + 'px map: ' + JSON.stringify(board)).toEqual([])
    if (width >= 1350) await j.pressIndex('overview')
    else {
      await page.locator('[data-reader-body]').focus()
      await page.keyboard.press('PageDown')
      await page.locator('[data-section-type=overview]').scrollIntoViewIfNeeded()
    }
    await j.advance(3000); await page.evaluate(() => document.body.offsetHeight); await j.advance(3000)
    const reading = await tocCanvasGeometry(page, false)
    expect(reading).toMatchObject({ map: true, reading: true })
    // v1.280.0 (POSNAME): was "the composition (labels and orbs) keeps its centre"; with the article across the node the
    // seat's name is not written where paint hides both its sides, so the orbs keep their centre, and a name written keeps it
    // too. GOLD1-R4 (the map reader's D5): whether it is written is DETERMINATE, the narrowed rule's answer for this frame
    // (was `if (reading.named)`, which passed a name refused with nothing painting over it: PR 417's shard-3 fault)
    expect(board.named, width + 'px: at rest above the article the seat is named').toBe(true)
    expect([board.rule && board.rule.at, board.rule && board.rule.claims], width + 'px: at rest, the position\'s name goes where the rule says (' + JSON.stringify(board.rule) + ')').toEqual([board.rule && board.rule.ruleAt, 0])
    expect(reading.rule, width + 'px: the reading frame tried to place the position\'s name (its two boxes are published)').not.toBeNull()
    expect(reading.rule.claims, width + 'px: the position\'s name claims first (nothing claimed before it)').toBe(0)
    expect([reading.rule.at, reading.named], width + 'px: the position\'s name goes where the rule says (' + JSON.stringify(reading.rule) + ')').toEqual([reading.rule.ruleAt, reading.rule.ruleAt != null])
    expect(Math.abs(reading.orbCenter - board.orbCenter)).toBeLessThan(1)
    if (reading.named) expect(Math.abs(reading.center - board.center)).toBeLessThan(1)
    console.log(`[article-sections] ${width}px reading frame: the position's name ${reading.rule.at || 'not written'} (the rule: ${reading.rule.ruleAt || 'not written'})`)
    expect(Math.abs(reading.point.y - board.point.y)).toBeLessThan(1)
    // NOT CLICKABLE THERE (DASH-R4, review finding 9d): the node seen through a row's gutter is dead to the mouse. The
    // gutter is the reader's grid, so a press there is reading: it pauses the game and, with a mouse, declines an
    // asking question. The orchestrator tells the owner; nothing here asserts the node can be picked in a gutter.
    // CLAIM CHANGED: U65 b (owner, 2026-10-29). Old: a card or a gutter inside a row covers the node.
    // New: the article grid crosses the stationary node; the map may show below a shorter tile.
    // Input there still belongs to reading. A real canvas hit must fail, as must moving the camera.
    expect(await page.evaluate(({ x, y }) => {
      const hit = document.elementFromPoint(x, y)
      return !!hit?.closest('[data-reader-body]')
    }, reading.point), 'the article grid owns the stationary node hit target, including space below a short tile').toBe(true)
    expect(reading.intersections, width + 'px reading: ' + JSON.stringify(reading)).toEqual([])
    const column = await page.locator('.ng-reader-article').boundingBox()
    expect(column!.x).toBe(Math.max(12, (width - 680) / 2))
  }
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 1152, height: 900 }, { width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  // STALE CONTRACT (D-338, owner): no header names Questions or Moves and the index has no eyes.
  // Each closes with its own ✕ and leaves a legible label that names the surface it reopens.
  // CLAIM CHANGED: UXLAB #92, #94, #95 (owner, 2026-12-04), reversing D-338's "role first, one phrase": the index heading reads the
  // NAME first, then its seat in the graph's own word (`seatWord`: Finishing/Escaping on a submission) as a quieter italic, and the
  // origin as a small subtitle line under both; an alias is not shown there.
  // STALE CONTRACT (D-355, U9 b and U11; TOCR1 moved the index to the RIGHT of the column): where it shows, a closed part
  // leaves no label in the content and its index row (closed, with its eye) reopens it. Without the index
  // the compact label keeps its 44px target, its contrast and the surface it names.
  test(`D-338 ${viewport.width}px Questions and Moves close with their own ✕ and the other node half changes role`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const j = journey(page); await j.boot(LOOP)
    await expect(page.locator(READY)).toBeVisible()
    await j.readerLayoutSettled()
    await expect(page.locator('[aria-label="Reading perspectives"]')).toHaveCount(0)
    await expect(page.locator('.ng-reader-toc h2')).toHaveText('Loop Choke Escaping from Half Guard')
    const head = await page.locator('.ng-reader-toc h2').evaluate(h => {
      const em = h.querySelector('em.ng-reader-role')!, small = h.querySelector('small.ng-reader-from')!, cs = (e: Element) => getComputedStyle(e)
      const box = (e: Element) => e.getBoundingClientRect()
      return { name: h.firstChild!.textContent, role: em.textContent, from: small.textContent,
        roleFace: [cs(em).fontStyle, cs(em).fontWeight, cs(em).fontSize, cs(em).fontFamily.split(',')[0], cs(em).color],
        fromFace: [cs(small).display, cs(small).fontWeight, cs(small).fontSize, cs(small).color], nameFace: [cs(h).fontSize, cs(h).fontFamily.split(',')[0]],
        under: box(small).height ? box(small).top >= box(em).bottom - 1 : null }
    })
    expect(head, 'the name leads; the seat is a quieter italic in the graph\'s word; the origin is its own small line').toMatchObject({
      name: 'Loop Choke ', role: 'Escaping', from: 'from Half Guard', nameFace: ['16px', '"Space Grotesk"'],
      roleFace: ['italic', '500', '12.5px', '"Plus Jakarta Sans"', 'rgb(163, 172, 198)'], fromFace: ['block', '500', '10.5px', 'rgb(143, 152, 181)'] })
    if (viewport.width >= 1350) expect(head.under, 'the origin is a line under the name and its seat').toBe(true)
    // U104, U108 a (owner, 2026-11-09, as built): the index reads as the screen does: the moves, the video, the question, the article.
    // v1.253.0 (owner, 2026-11-09): "it's just Video on the index right?"
    expect((await page.locator('.ng-reader-toc-row a').allTextContents()).slice(0, 4)).toEqual(['Moves', 'Video', 'Questions', 'How it works'])   // v1.435.0: the video before the question
    const hasToc = viewport.width >= 1350 // U97 b
    for (const [part, close] of [['card', '[data-land-close]'], ['hand', '[data-hand-close]']]) {
      const label = page.locator(`[data-game-open="${part}"]`)
      await expect(label, 'an open part has no header').toBeHidden()
      expect(await label.evaluate((el, part) => {
        const a = (window as any).__neural
        const body = part === 'card' ? a._landEl : a.optionsRef.current, id = el.getAttribute('aria-controls')!
        return { part, control: id, body: body?.id, connected: !!body?.isConnected, same: document.getElementById(id) === body }
      }, part), 'the label names the actual game surface it reopens').toEqual({ part, control: `reader-${part}-body`, body: `reader-${part}-body`, connected: true, same: true })
      await page.locator(close).scrollIntoViewIfNeeded(); await j.readerLayoutSettled()
      if (part === 'card') await expect(page.locator('[data-landcard]'), 'the open question is a visible card').toBeVisible()
      // Moves sits beside the index's rows: the tray ends 12px short of it (clickByMouse below
      // also proves its ✕ is reachable, which it was not under an index link at 1152px).
      if (hasToc && part === 'hand') {
        const tray = await page.evaluate(() => { const a = (window as any).__neural, t = a.optionsRef.current.getBoundingClientRect(), c = a._reader.articleEl.getBoundingClientRect()
          return { gap: a._reader.contents.getBoundingClientRect().left - t.right, off: (t.left + t.right) / 2 - (c.left + c.right) / 2 } })
        // TOCR1 (2026-12-17): the index stands right of the column, so the tray ENDS 12px short of it. WAS (U9 b): it started 12px
        // past the left index (`t.left - contents.right`), measured from the side the index no longer stands on. MUTANT (reader.js,
        // the index 6px into its clearance) → red here.
        expect(tray.gap, 'the Moves tray ends 12px short of the index').toBeGreaterThanOrEqual(12)
        expect(Math.abs(tray.off), 'the Moves tray is centred on the article column').toBeLessThan(1)
      }
      await j.clickByMouse(close, `the ${part}'s own ✕`)
      // Settle BEFORE measuring the label (v1.247.1, DEPLOYFIX). The ✕ unhides it at the top of the game column,
      // over the map, and reader.layout() moves it on the next frame. That first spot is never painted, so no
      // player can press it, but clickByMouse can measure it: its press then lands on the map and stages the orb
      // there (768px: Diamond Guard Top), and the label reads as dead. Only runners fast enough to beat one frame.
      // Kill: with reader.layout() held until the press's own pointermove, this line is green at all five widths and
      // its removal is red at the label's toBeHidden at the three it reaches. A plain delay cannot force this: the
      // press then lands before the layout too, and hits the label (150ms: 3 of 3 green without this line).
      await j.readerLayoutSettled()
      await expect(label).toHaveAttribute('aria-expanded', 'false')
      if (hasToc) {
        await expect(page.locator(`[data-toc-type="${part}"]`)).toHaveAttribute('data-collapsed', 'true')
        await expect(label, 'no placeholder where the index carries the closed part').toBeHidden()
        expect(await page.evaluate(part => {
          const a = (window as any).__neural
          return part === 'card' ? !a._landEl : getComputedStyle(a.optionsRef.current).visibility === 'hidden'
        }, part)).toBe(true)
        await page.locator(READY).evaluate(e => { e.scrollTop = 0 })
        await j.pressIndex(part, `reopen ${part} from its index row`)
        await expect(label).toBeHidden()
        if (part === 'card') await expect(page.locator('[data-landcard]'), 'the Questions row restores a visible card').toBeVisible()
        continue
      }
      // WAS (D-338): a closed Moves or Questions left its label here (a 44px target, 7:1 contrast), which reopened it.
      // NOW (U131 b2, HIDESEC2): no label is left; its message stands in its place, and its Undo (44px) reopens it.
      const message = page.locator(`[data-hidesec-notice="${part}"]`)
      await expect(label, 'no label left behind').toBeHidden()
      await expect(message, 'its message stands in its place').toBeVisible()
      // U104 (v1.252.0): at 1,024 to 1,349px the article once started at the closed question's old top. The message is raised over
      // the article's body box (the film's cell needs it), so a press cannot tell; the rectangles can: no tile overlaps the message.
      const overlap = await message.evaluate(m => { const b = m.getBoundingClientRect(); return [...document.querySelectorAll('[data-reader-body]>.ng-section-card')]
        .filter(t => t.getClientRects().length).map(t => t.getBoundingClientRect()).reduce((n, r) => n + Math.max(0, Math.min(b.right, r.right) - Math.max(b.left, r.left)) * Math.max(0, Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top)), 0) })
      expect(overlap, 'no article tile overlaps the message (px²)').toBe(0)
      expect((await message.locator('[data-hidesec-undo]').boundingBox())!.height, 'Undo keeps a 44px target').toBeGreaterThanOrEqual(44)
      await page.mouse.move(viewport.width - 2, viewport.height - 2)
      const contrast = await message.evaluate(el => {
        const luminance = (color: string) => {
          const c = color.match(/\d+/g)!.slice(0, 3).map(x => { const n = +x / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4 })
          return c[0] * .2126 + c[1] * .7152 + c[2] * .0722
        }
        const fg = luminance(getComputedStyle(el).color), bg = luminance(getComputedStyle(el).backgroundColor)
        return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05)
      })
      expect(contrast, 'a closed game part leaves a legible message').toBeGreaterThanOrEqual(7)
      expect(await page.evaluate(part => {
        const a = (window as any).__neural
        return part === 'card' ? !a._landEl : getComputedStyle(a.optionsRef.current).visibility === 'hidden'
      }, part)).toBe(true)
      // U104 (v1.252.0): at 1,024 to 1,349px the article once started at the closed question's old top and covered this place
      // (then its label, now its message). Control: u104-label-under-article (tests/artifacts/article_sections_mutants.mjs).
      await j.clickByMouse(`[data-hidesec-notice="${part}"] [data-hidesec-undo]`, `reopen ${part} from its message's Undo`)
      await expect(message).toHaveCount(0)
      await expect(label).toBeHidden()
      // D-336: the restore half shows the card, not only the control's state (D-318's reader gate).
      if (part === 'card') await expect(page.locator('[data-landcard]'), 'Undo restores a visible card').toBeVisible()
    }
    await page.locator(READY).evaluate(e => { e.scrollTop = 0 })
    await j.advance(6000)
    // The fixture can earn White Foundations while toggling the sections. Its
    // temporary reward screen deliberately covers the phone map; close it by
    // mouse, then retain the unchanged orb reachability assertion below.
    if (await rewardStays(page)) await j.clickByMouse('[data-reward-close]')
    const other = await page.evaluate(() => {
      const a = (window as any).__neural, n = a.nodes[a.nodes[a.focusIdx].pi], scale = a.W / a.cam.vw
      const x = a.W / 2 + (n.x - a.cam.cx) * scale, y = a.H / 2 + (a._LY(n) - a.cam.cy) * scale
      return { x, y, canvas: a._onMap(document.elementFromPoint(x, y)) }
    })
    expect(other.canvas, 'the real other half is reachable above the first section').toBe(true)
    await page.mouse.click(other.x, other.y)
    await j.advance(6000)
    await expect(page.locator(READY)).toHaveAttribute('data-reader-path', LOOP.replace('/Defender', '/Attacker'))
    await expect(page.locator('.ng-reader-toc h2')).toHaveText('Loop Choke Finishing from Half Guard')   // UXLAB #92: the graph's word
    expect(await state(page)).toMatchObject({ played: false, misses: 0 })
    expect(await page.evaluate(() => {
      const a = (window as any).__neural;
      return { intent: !!a._readerIntent, paused: a.paused, clock: a._decision?.remaining ?? null };
    }), 'changing the read role retains reading intent and the stopped clock').toEqual({ intent: true, paused: true, clock: null })
  })
}

// A normal cold run exposed this missing ID, but the old sync-only writer can
// pass when its network ordering differs. Deliver the real backfill after the
// reader has published; assert its new shell and unchanged question together.
test('a late question backfill retains the closed label\'s target', async ({ page }) => {
  const j = journey(page)
  await j.boot('/Positions/Mount/Top')
  await expect(page.locator(READY)).toBeVisible()
  expect(await j.landQuestion()).not.toBeNull()
  const proof = await page.evaluate(() => {
    const a = (window as any).__neural, before = a._landEl, question = before.querySelector('[data-land-q]')
    a._landBackfill()
    const eye = document.querySelector('[data-game-open=card]')!, body = document.getElementById(eye.getAttribute('aria-controls')!)
    return { replaced: a._landEl !== before, retired: !before.isConnected, sameQuestion: question === a._landEl.querySelector('[data-land-q]'),
      named: body === a._landEl, id: a._landEl.id, paused: a.paused, played: !!a._played }
  })
  expect(proof).toEqual({ replaced: true, retired: true, sameQuestion: true, named: true, id: 'reader-card-body', paused: true, played: false })
})

for (const theme of ['light', 'dark'] as const) {
  test(`floating contents owns real mouse input and preserves the centred article in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    const j = journey(page)
    // Keep the real map visible: Focus would disable graph input and mask a missing guard.
    await j.boot(KNEE + '/Attacker')
    await expect(page.locator(READY)).toBeVisible()
    await page.evaluate(theme => document.documentElement.setAttribute('saved-theme', theme), theme)
    const surface = await page.evaluate(() => {
      const w = window as any, a = w.__neural, r = a._reader, toc = r.contents, wrap = a.wrapRef.current
      const column = () => { const b = r.articleEl.getBoundingClientRect(); return { left: b.left, width: b.width } }
      const before = column(); toc.hidden = true; const without = column(); toc.hidden = false
      w.__tocInput = { captures: 0, picks: 0, zooms: 0 }
      const capture = wrap.setPointerCapture
      wrap.setPointerCapture = function (id: number) { w.__tocInput.captures++; return capture.call(this, id) }
      for (const key of ['_tapBackground', 'stageRollAt', 'openDossier', 'releaseCamera']) {
        const original = a[key]
        a[key] = function (...args: any[]) { w.__tocInput[key === 'releaseCamera' ? 'zooms' : 'picks']++; return original.apply(this, args) }
      }
      const cs = getComputedStyle(toc), edge = a.accountRef.current.getBoundingClientRect(), box = toc.getBoundingClientRect()
      return { before, without, graphOn: a._graphInputOn(), sibling: toc.parentElement === wrap && !r.root.contains(toc),
        position: cs.position, z: +cs.zIndex, pointer: toc.style.pointerEvents, inset: innerWidth - box.right, controlInset: innerWidth - edge.right,
        surfaces: [toc, ...toc.querySelectorAll('a,button')].map(e => {
          const s = getComputedStyle(e); return { bg: s.backgroundColor, image: s.backgroundImage, border: s.borderTopWidth, shadow: s.boxShadow }
        }), top: box.top }
    })
    expect(surface.graphOn).toBe(true)
    expect(surface.before).toEqual(surface.without)
    expect(surface.before).toEqual({ left: 380, width: 680 })
    expect(surface).toMatchObject({ sibling: true, position: 'fixed', z: 6, pointer: 'auto' })
    // TOCR1 (owner, 2026-12-17): the index sits on the RIGHT, 24px inside the window's right edge. WAS (D-355, U9 b): on the LEFT,
    // at the 24px inset it had on the right (`inset` read its left edge).
    expect(surface.inset).toBe(24)
    for (const s of surface.surfaces) expect(s).toEqual({ bg: 'rgba(0, 0, 0, 0)', image: 'none', border: '0px', shadow: 'none' })
    // STALE CONTRACT (D-338): the index lost its eyes; a section closes with its own ✕ in the
    // column. RETIRED with the eyes: "eye changes visibility" and the label/eye colour match.
    await page.locator('[data-section-toggle=principles]').scrollIntoViewIfNeeded(); await j.readerLayoutSettled()
    await j.clickByMouse('[data-section-toggle=principles]', "the section's ✕ closes it without capturing the canvas")
    await expect(page.locator('[data-section-type=principles]')).toHaveAttribute('data-collapsed', 'true')
    await page.locator(READY).evaluate(e => { e.scrollTop = 0 })
    const contrast = await page.locator('[data-toc-type=principles] a').evaluate(label => {
      const a = (window as any).__neural, cs = getComputedStyle(label)
      const lum = (s: string) => { const c = s.match(/[\d.]+/g)!.slice(0, 3).map(x => { const n = +x / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4 }); return c[0] * .2126 + c[1] * .7152 + c[2] * .0722 }
      const fg = lum(cs.color), backgrounds = [getComputedStyle(a.wrapRef.current).backgroundColor, getComputedStyle(document.querySelector('.ng-section-card')!).backgroundColor, cs.textShadow.match(/rgb\([^)]+\)/)?.[0]]
      return { labelColor: cs.color, shadow: cs.textShadow,
        ratios: backgrounds.map(bg => { const b = lum(bg!); return (Math.max(fg, b) + .05) / (Math.min(fg, b) + .05) }) }
    })
    expect(contrast.shadow).not.toBe('none')
    for (const ratio of contrast.ratios) expect(ratio).toBeGreaterThanOrEqual(7)
    // STALE CONTRACT (D-355, U11): on a desktop a closed section leaves no placeholder, so its index row
    // reopens it and focuses its header; Space on that header still toggles it.
    await j.pressIndex('principles', 'the index row reopens the closed section')
    await expect(page.locator('[data-section-toggle=principles]')).toBeFocused()
    await expect(page.locator('[data-section-type=principles]')).toHaveAttribute('data-collapsed', 'false')
    await j.readerLayoutSettled()   // the index follows the page a frame later
    // WAS "at the top it had at rest" (one place for the whole page). v1.436.10: at rest it stands on the moves' line, and the page gone to the
    // section has taken it up to its place under the search.
    const under = await page.evaluate(() => Math.max(...['.ng-logo', '.ng-search'].map(s => document.querySelector(s)!.getBoundingClientRect().bottom)) + 12)
    expect(surface.top, 'at rest the index stands lower, with the moves').toBeGreaterThan(under + 100)
    expect((await page.locator('.ng-reader-toc').boundingBox())!.y, 'the page gone to the section, it stands under the search').toBe(under)
    await page.keyboard.press('Space')
    await expect(page.locator('[data-section-type=principles]')).toHaveAttribute('data-collapsed', 'true')
    await expect(page.locator('[data-toc-type=principles] a')).toHaveCSS('color', contrast.labelColor)
    const eye = (await page.locator('[data-toc-type=principles] a').boundingBox())!
    await page.mouse.move(eye.x + eye.width / 2, eye.y + eye.height / 2); await page.mouse.wheel(0, 120)
    expect(await page.evaluate(() => (window as any).__tocInput)).toEqual({ captures: 0, picks: 0, zooms: 0 })
    // Positive control: the spies must see an actual canvas gesture.
    const point = await page.evaluate(() => {
      const a = (window as any).__neural
      for (let y = 150; y < innerHeight - 100; y += 50) for (let x = 20; x < 300; x += 50) {
        if (a._onMap(document.elementFromPoint(x, y))) return { x, y }
      }
      throw Error('No exposed canvas for the input positive control')
    })
    await page.mouse.click(point.x, point.y)
    const positive = await page.evaluate(() => (window as any).__tocInput)
    expect(positive.captures).toBeGreaterThan(0); expect(positive.picks).toBeGreaterThan(0)
  })
}

test('section settings carry to another type, reload and the Settings editor', async ({ page }) => {
  const j = journey(page); await j.boot(KNEE + '/Attacker', { initialState: QUIET })
  await expect(page.locator(READY)).toBeVisible()
  await page.locator('[data-section-toggle=principles]').scrollIntoViewIfNeeded(); await j.clickByMouse('[data-section-toggle=principles]')
  await page.evaluate(() => (window as any).__neural._readArticle('/Positions/Mount/Bottom'))
  await expect(page.locator(READY)).toHaveAttribute('data-reader-path', '/Positions/Mount/Bottom')
  await expect(page.locator('[data-section-toggle=principles]')).toHaveAttribute('aria-expanded', 'false')
  await j.boot(new URL(page.url()).pathname, { preserveStorage: true }); await expect(page.locator(READY)).toBeVisible()
  await expect(page.locator('[data-section-toggle=principles]')).toHaveAttribute('aria-expanded', 'false')
  await page.evaluate(() => (window as any).__neural.openSettings('rolling'))
  await page.locator('[data-section-setting=principles]').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-section-setting=principles]')).not.toBeChecked()
  await j.clickByMouse('[data-section-setting=principles]')
  expect(await page.evaluate(() => { const a = (window as any).__neural; return { value: a.settings['readerSection.principles'], stamp: a._settingsAt['readerSection.principles'] } })).toMatchObject({ value: true, stamp: expect.any(Number) })
  await expect(page.locator('[data-section-toggle=principles]')).toHaveAttribute('aria-expanded', 'true')
})


test('independent section preferences merge per key and preserve stale keys', async ({ page }) => {
  const j = journey(page); await j.boot(KNEE + '/Attacker', { initialState: QUIET })
  await expect(page.locator(READY)).toBeVisible()
  await page.locator('[data-section-toggle=principles]').scrollIntoViewIfNeeded()
  await j.clickByMouse('[data-section-toggle=principles]')
  const result = await page.evaluate(() => {
    const a = (window as any).__neural, local = a._progressBlob(), t = local.settingsAt['readerSection.principles']
    const remote = { v: 2, settings: { 'readerSection.principles': true, 'readerSection.options': false, 'readerSection.future-type': false }, settingsAt: { 'readerSection.principles': t - 1, 'readerSection.options': t + 1, 'readerSection.future-type': t + 1 }, updatedAt: t + 1 }
    const merged = a._mergeProgressBlobs(local, remote)
    a._hydrateProgressBlob(merged); a._applyLayers(); a._saveProgress()
    return { principles: a.get('readerSection.principles'), options: a.get('readerSection.options'), future: a.get('readerSection.future-type'), stamp: a._settingsAt['readerSection.principles'], expected: t }
  })
  expect(result).toEqual({ principles: false, options: false, future: false, stamp: result.expected, expected: result.expected })
  await expect(page.locator('[data-section-toggle=principles]')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[data-section-toggle=options]')).toHaveAttribute('aria-expanded', 'false')
  await j.boot(new URL(page.url()).pathname, { preserveStorage: true }); await expect(page.locator(READY)).toBeVisible()
  await expect(page.locator('[data-section-toggle=options]')).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => (window as any).__neural.get('readerSection.future-type'))).toBe(false)
})

// VIDEO2 CI control `drop-reader-anchor-url` in title_ci_mutants.json is killed
// at #legacy-notes at BOTH widths; the camera control remains green.
for (const width of [1440, 390]) test(`${width}px unknown authored sections and cross-section anchors survive regrouping`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  const j = journey(page)
  await j.boot(KNEE + '/Attacker', { initialState: QUIET })
  await expect(page.locator(READY)).toBeVisible()
  const path = '/Learning/Section-Shape-Fixture'
  // VIDEO2 CI: this synthetic page must carry the same head-title contract as
  // every built page. A body-only fixture cannot publish an exact URL/title pair.
  const title = 'Section shape fixture | BJJ Learning | BJJ Graph'
  await page.route('**' + path, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><title>' + title + '</title></head><body><h1>Section shape fixture</h1><article><h2 id="key-principles">Principles</h2><p>First complete authored statement. <a href="#legacy-notes">Read the original notes</a></p><h2 id="legacy-notes">Legacy notes</h2><p>Unmapped content survives in full.</p><h3 id="deep-note">An authored subheading</h3><p>Its detail also survives.</p><h2 id="related">Related</h2><p>A related source.</p><h2 id="sources">Sources</h2><p>A final citation.</p></article></body></html>' }))
  await page.evaluate(path => (window as any).__neural._readArticle(path), path)
  await expect(page.locator(READY)).toHaveAttribute('data-reader-path', path)
  await expect(page.locator(READY)).toHaveAttribute('data-reader-ready', 'true')
  expect(new URL(page.url()).pathname, 'the fixture has its own published URL').toBe(path)
  await expect(page).toHaveTitle(title)
  expect(await page.locator('.ng-section-card').evaluateAll(es => es.map(e => e.getAttribute('data-section-type')))).toEqual(['principles', 'additional', 'related', 'sources'])
  await expect(page.locator('[data-section-type=additional]')).toContainText('Unmapped content survives in full.')
  await expect(page.locator('[data-section-type=additional]')).toContainText('Its detail also survives.')
  const original = await page.locator('[data-reader-body]').textContent()
  const followAnchor = async () => {
    const anchor = page.locator('[data-reader-anchor=legacy-notes]')
    await anchor.scrollIntoViewIfNeeded(); await j.readerLayoutSettled()
    // STALE SPEC (D-482): the approved side-by-side grid wraps this inline link.
    // Its union-box centre is blank paragraph space, not a link fragment. Hit-test
    // the first actual fragment, still rejecting ancestors/overlays; use a real mouse.
    const hit = await anchor.evaluate(el => {
      const rect = el.getClientRects()[0]
      if (!rect || !rect.width || !rect.height) return { x: 0, y: 0, reachable: false }
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2
      const top = document.elementFromPoint(x, y)
      let opacity = 1, visible = true
      for (let parent: Element | null = el; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent)
        opacity *= Number(style.opacity); visible &&= style.visibility === 'visible'
      }
      return { x, y, reachable: visible && opacity >= .99 && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && !!top && (top === el || el.contains(top)) }
    })
    expect(hit.reachable, 'D-482: the authored link text is reachable by mouse').toBe(true)
    await page.mouse.click(hit.x, hit.y)
  }
  await followAnchor()
  expect(await page.evaluate(() => document.activeElement?.closest('[data-section-type]')?.getAttribute('data-section-type'))).toBe('additional')
  const body = page.locator('[data-section-type=additional] .ng-section-body')
  await body.evaluate(e => { (e as HTMLElement).tabIndex = 0; (e as HTMLElement).focus() })
  await page.evaluate(() => { const a = (window as any).__neural; a.set('readerSection.additional', false); a._applyLayers() })
  // WAS (U11 / U25 a): closing moved focus to the index row or the phone's "Hidden sections" summary.
  // NOW (U131 b2): there is no fold, so on a phone focus goes to the reader itself; the index row still takes it at 1440.
  await expect(page.locator(width === 1440 ? '[data-toc-type=additional] a' : '[data-reader]')).toBeFocused()
  await expect(body).toBeHidden()
  expect(await body.evaluate(e => (e as HTMLElement).inert)).toBe(true)
  // REAL BREAK (D-482): the old anchor path measured a closed, hidden control.
  // Both widths must reveal the SAME target and focus its visible anchor destination.
  await body.evaluate(e => { (window as any).__anchorTargetBody = e })
  await followAnchor()
  await expect(page.locator('[data-section-toggle=additional]'), 'D-482: a cross-section anchor reveals its closed target').toHaveAttribute('aria-expanded', 'true')
  await expect(body).toBeVisible()
  expect(await body.evaluate(e => e === (window as any).__anchorTargetBody && !(e as HTMLElement).inert)).toBe(true)
  expect(await page.locator('[data-section-type=additional]').evaluate(card => {
    const el = document.activeElement!
    const box = el.getBoundingClientRect(), root = card.closest('[data-reader]')!.getBoundingClientRect()
    return card.contains(el) && box.width > 0 && box.height > 0 && box.top >= root.top && box.top < root.bottom
  }), 'the anchor destination is inside the reader').toBe(true)
  expect(new URL(page.url()).hash).toBe('#legacy-notes')
  await expect(page).toHaveTitle(title)
  expect(await page.locator('[data-reader-body]').textContent(), 'every authored character returns in source order').toBe(original)
  expect(await state(page)).toMatchObject({ paused: true, played: false, deals: 0, misses: 0 })
})

// D-351: the other mid-game path change. An exchange lands on a new node whose article (and its
// Videos section, which leads the view since D-338) arrives after the landing: the reader holds
// the new landing's card and hand until it renders, so neither is ever shown at one place and
// then moved. Each role page is held 500ms; the hub fetched after it is not, so holds never stack.
test('D-351: an exchange whose article lands late never moves the new card or hand once shown', async ({ page }) => {
  const j = journey(page)
  await j.boot('/')
  await j.land('Mount Top')
  await expect(page.locator(READY)).toBeVisible()
  await j.rig('resolve', [0]); await j.rig('outcome', Array(32).fill(0)); await j.rig('opp-finish', [0.99])
  const held: string[] = []
  await page.route((url) => /^\/(Positions|Transitions|Submissions)\/.*\/(Top|Bottom|Attacker|Defender)$/.test(url.pathname), async (route) => {
    if (route.request().resourceType() === 'fetch') { held.push(new URL(route.request().url()).pathname); await new Promise((r) => setTimeout(r, 500)) }
    await route.continue()
  })
  const start = await page.evaluate(() => {
    const w = window as any, a = w.__neural, out: any[] = (w.__d351 = [])
    const rect = (el: HTMLElement | null) => {
      const box = el?.getBoundingClientRect()
      return el && box!.height && getComputedStyle(el).visibility !== 'hidden' ? Math.round(box!.top * 2) / 2 : null
    }
    const tick = () => {
      const r = a._reader
      out.push({ idx: a._landIdx, ready: r.root.dataset.readerReady, path: r.path, present: !!a._landEl, card: rect(a._landEl), hand: rect(a.optionsRef.current) })
      if (!w.__d351stop) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return a._landIdx
  })
  // A move that leaves Mount for a full position (its own deck, hand and Videos section).
  const opt = await page.evaluate(() => {
    const a = (window as any).__neural, dealt = (a.optionIdxs || []).map((i: number) => a.nodes[i].t)
    return ['Mount to Knee on Belly', 'Mount to 3-4 Mount'].find((t) => dealt.includes(t)) ?? null
  })
  expect(opt, 'the hand deals a move to another position').toBeTruthy()
  await j.pick(opt!)
  // The exchange's execution and flight run on the pumped clock (camera-continuity samples 6s).
  for (let i = 0; i < 40; i++) await j.advance(150)
  await expect.poll(async () => { await j.advance(150); return page.evaluate((s) => { const a = (window as any).__neural, r = a._reader
    return { landed: a._landIdx === a.currentPos && a.currentPos !== s, card: !!a._landEl, ready: r.root.dataset.readerReady, path: r.path } }, start) },
    { timeout: 20_000, intervals: [100], message: 'the exchange landed and its article rendered' }).toMatchObject({ landed: true, card: true, ready: 'true', path: expect.stringMatching(/^\/Positions\/(Knee-on-Belly|Mount\/3-4-Mount)/) })
  // Keep tracing the published landing for a while: a late move would show after publication.
  await expect.poll(() => page.evaluate(() => { const w = window as any; return w.__d351.filter((x: any) => x.idx === w.__neural._landIdx && x.card != null).length }),
    { message: 'the published landing was traced for 30 frames' }).toBeGreaterThan(30)
  const S = await page.evaluate(() => { (window as any).__d351stop = true; return (window as any).__d351 as any[] })
  const landed = S[S.length - 1], mine = S.filter((x) => x.idx === landed.idx)
  const rendered = (x: any) => x.ready === 'true' && x.path === landed.path
  expect(held.length, 'premise: the landing article fetch was held').toBeGreaterThan(0)
  expect(mine.some((x) => x.present && !rendered(x)), 'premise: the new landing existed while its article was loading').toBe(true)
  for (const part of ['card', 'hand'] as const) {
    const tops = mine.map((x) => x[part]).filter((y) => y != null)
    expect(tops.length, `premise: the new ${part} was traced on screen`).toBeGreaterThan(3)
    expect(Math.max(...tops) - Math.min(...tops), `the new ${part} is shown once, at its final place`).toBeLessThan(0.5)
  }
})

// v1.253.0 (U114 a): "D-352: showing the article while its page loads never hides the live hand again" pressed the shelf's Book
// button from the map view; both are retired.

// D-352 N2: D5-S2's clamp and N3's order, each gated. At arrival the reader sits above the question,
// so Home and PageUp never move the view down; and the hand comes before the closed Questions label in
// the reader's DOM, so Tab reads Moves, then Questions.
test('D-352: at arrival Home and PageUp never move the reader down, and Moves precede Questions in the DOM', async ({ page }) => {
  const j = journey(page)
  await j.boot('/')
  await j.land('Mount Top')
  await expect(page.locator(READY)).toBeVisible()
  await j.readerLayoutSettled()
  const order = await page.evaluate(() => {
    const a = (window as any).__neural, r = a._reader, row = a.optionsRef.current, label = r.gameSections.find((s: any) => s.part === 'card').card
    return { adopted: row.parentElement === r.game, before: !!(row.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING) }
  })
  expect(order, 'the hand comes before the Questions label in the reader flow').toEqual({ adopted: true, before: true })
  const top = () => page.evaluate(() => (window as any).__neural._reader.root.scrollTop)
  const top0 = await top()
  for (const key of ['PageUp', 'Home']) {
    await page.keyboard.press(key)
    await j.readerLayoutSettled()
    expect(await top(), `${key} never moves the view down at arrival`).toBeLessThanOrEqual(top0)
  }
  await page.keyboard.press('End')
  await j.readerLayoutSettled()
  expect(await top(), 'premise: the keys reach the reader (End moves it to the question)').toBeGreaterThan(top0)
})

// D-354 (found by H95/H97): REAL BREAK from D-351. The reader holds a reading-view hand pending, and so hidden, until its article
// renders; what starts after the first hand the player can play refuses a hidden hand (_gameValuePlayable), so one that came during the
// hold was refused, and only a later repaint (a deck load, a layer change) could ask again. When the hand published after the last of
// those, it never started: the Win chance itself then, today the belt's drawing (`_afterFirstHand`; the win chances come with the hand, and
// this holds that too). Mount Top's role page is held past the 800ms ceiling, so the asking meets the held
// hand; the claim reads the publication frame itself, before any later refresh could rescue it.
// FROM A PAGE WITHOUT AN OPENING (v1.422.0; it was the front page's first landing): an opening keeps its board out of sight past the
// publication and asks itself the frame it shows, which would hide the very fault this holds.
test('D-354: a hand the reader held has its win chances, and starts what waits for the first hand once it publishes', async ({ page }) => {
  const requested: string[] = []
  page.on('request', request => { if (/\/app\/belt-art\.js(?:\?|$)/.test(request.url())) requested.push(request.url()) })
  const j = journey(page)
  await j.boot('/Principles/Frames')
  await expect(page.locator(READY)).toBeVisible()
  const held: string[] = []
  await page.route(url => url.pathname === '/Positions/Mount/Top', async route => {
    if (route.request().resourceType() === 'fetch') { held.push(route.request().url()); await new Promise(r => setTimeout(r, 1500)) }
    await route.continue()
  })
  await page.evaluate(() => {
    const w = window as any, out: any[] = (w.__d354gv = [])
    const tick = () => {
      const a = w.__neural, row = a?.optionsRef?.current
      if (row?.isConnected) out.push({ pending: row.hasAttribute('data-reader-pending'),
        active: !!(a._firstHandTask || a._firstHandDone), wins: [...row.querySelectorAll('[data-choice-group="you"] [data-choice-win]')].map((e: any) => e.textContent) })
      if (out.length < 900) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const before = requested.length
  await j.rig('ai-skill', [0.5]); await j.rig('max-moves', [0.5])
  await page.evaluate(() => { const a = (window as any).__neural; a.rollFromPosition(a.nodes.findIndex((n: any) => n.ty === 'positions' && n.t === 'Mount Top'), 'top') })
  for (let i = 0; i < 100 && !(await page.evaluate(() => ((window as any).__neural.optionIdxs || []).length > 0)); i++) await j.advance(100)
  expect(await page.evaluate(() => (window as any).__neural._camOpen), 'premise: no opening holds this hand').toBeNull()
  await expect.poll(() => page.evaluate(() => { const t = (window as any).__d354gv as any[]; return t.some(x => x.pending) && !t[t.length - 1].pending }),
    { message: 'premise: the hand was held pending, then published', timeout: 10_000 }).toBe(true)
  const S: any[] = await page.evaluate(() => (window as any).__d354gv)
  const pub = S.findIndex((x, i) => i > 0 && S[i - 1].pending && !x.pending)
  expect(held.length, 'premise: the Mount Top article fetch was held 1.5s').toBeGreaterThan(0)
  expect(before, 'premise: nothing asked for the belt before the held landing').toBe(0)
  expect(S.slice(0, pub).some(x => x.pending && !x.active), 'premise: the held hand had started nothing').toBe(true)
  expect(S[pub].wins.length > 1 && S[pub].wins.every((w: string) => /\d/.test(w)), `the held hand shows with its win chances: ${S[pub].wins}`).toBe(true)
  expect(S[pub].active, 'what waits for the first hand starts in the frame the held hand publishes').toBe(true)
  await expect.poll(() => requested.length, { message: 'and the belt is asked for', timeout: 10_000 }).toBeGreaterThan(0)
})
