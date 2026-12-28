import { test, expect, type Page } from '@playwright/test'
import { journey } from '../dsl'

// The owner on Side Control Bottom (2026-11-01). His words govern; they are in scratch's brief and, in short, here:
//   "the choices row should always have the same size as the grid ... I kind of like it that it's centered"
//   "what should show up first ... should be the 'Also known as' section, and then 'What is side control bottom?'"
//   "the essential principles ... after the position definition"; decisions and mistakes "very nice"
//   "the statistics, I would push that upwards"; the overview "should be split ... too much content in one single container"
//   U96, U101 b, U102 a (2026-11-06, replacing the numbered tiles): "there should only be one overview, and it shouldn't be called
//   'overview.'" So one tile, "How it works", a short opening, and "Read more" opening the rest in place, one way.
//   "training is not very nice ... push that downwards"; statistics and decisions carry a "beta"-style mark.
//
// REAL CONTENT: dossier chunks route through to the built tree, as in article-dashboard.spec.ts.
//
// Claims and the control that breaks each, in tests/artifacts/article_sections_mutants.mjs:
//   order-position-list      a position reads in the owner's order (the old list on every page)
//   order-reaches-others     a transition keeps the technique order, safety included (the position's list everywhere)
//   relations-not-split      the relations are tiles of their own (the aside stays one block in How it works)
//   definition-in-overview   the definition is its own tile (state-invariants back in How it works)
//   wikilink-printed         no tile prints a wikilink's brackets (the name not resolved)
//   overview-one-wall        a position opens short (no Read more: the whole text shown)
//   read-more-open           a position opens short (the disclosure starts open)
//   overview-loses-text      Read more keeps every word (the later paragraphs dropped)
//   read-more-sentence-lost  Read more keeps every word (the rest of the first paragraph dropped)
//   label-reverted           one tile and one index row named How it works (the old label)
//   label-hub-reverted       a hub's seats and its shared line take the new names (the old labels)
//   read-more-everywhere     Read more is a position's alone (on a transition too)
//   read-more-global-css     a page's own disclosures keep their summaries (the rule not scoped to the class)
//   width-right-edge         the grid keeps the index's 12px clearance (the grid back to the old, wider width)
//   row-keeps-inset          the first card sits on the grid's left edge (the row's 24px inset back)
//   row-full-width           below the index the row shares the grid too (the row back to the window's width)
//   (both retargeted in v1.253.0 after U114 a moved their target, and killed again: #354's review, finding 2)
//   grid-spans-all           no section spans the grid (a tile across all 12 columns)
//   beta-everywhere          only a position's two sections carry Beta (the mark on every options tile)
//   beta-suffix              the same, on a System and on Training (the selector back to id suffixes)
//   relations-label-unscoped a transition keeps its words (the rule not scoped to a position's own tile)
//   relations-label-shown    a position drops them (the rule removed)
//   u99-wheel-declines       the wheel declines nothing (a wheel over the card counts as reading)
//   training-one-tile        each phase of Training is its own tile (the split removed)
//   training-apart           the phases stand together (the round-2 defect: sorted to the end, past Safety)
//   training-numbered        no head is invented (each phase's tile keeps a head, the "Training 2" he rejected on the Overview)
//   training-text-lost       every word of the source stays (a phase's tile loses its text)
//   training-index-rows      one section, one index row (a row per phase)
//   training-flush           a phase's tile has the same padding on every side (its text flush with the top)
//   training-head-padded     a tile with a head starts as it did (the head's tile doubly padded)
//   training-on-positions    a position keeps one Training tile (the split on every page)
//   training-on-principles   a Principle stays whole (the split on anything not a position)
//   hub-first-section-only   a hub opens short on both text sections (the shared one alone, the +70 B version)
//   hub-parts-first          a hub opens short at all (back to the bucket's first part, its role links, which folds nothing)
//   index-from-1152          the index waits for a readable line (back at 1,152)
//   index-never              the index shows at 1,350 (never)
//   band-uncapped            the map stops at the median card's room (half the window, no cap)
//   band-old-144             the map is half the window (the old 144px band)
//   u99-no-scroll            every answer is reached by a real scroll (the reader cannot scroll)
//   u99-fixed-over-answer    nothing is fixed over an answer (a fixed strip along the window's bottom)
//   band-follows-card        nothing moves when a question opens (a band read off the open card)
//   ask-line-centred         the question line starts at the label's left edge (the line centred, as it was)
// pane-layout.spec.ts carries the 768 close (pane-hold-*). The band mutants edit neural.js, so they sit outside that file's
// reader-only runner: the commands and the receipt are in docs/Changelog-Archive.md's v1.251.0 entry.

const READY = '[data-reader][data-reader-ready="true"]'
const SCB = '/Positions/Side-Control/Bottom'

async function boot(page: Page, width: number, height: number, path = SCB) {
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot(path, { beforeNavigate: async () => { await page.route('**/static/neural/content/*.json', r => r.continue()) } })
  await expect(page.locator(READY)).toBeVisible(); await j.readerLayoutSettled()
  return j
}
const tiles = (page: Page) => page.evaluate(() => {
  const r = (window as any).__neural._reader, g = r.body.getBoundingClientRect()
  return { grid: { left: g.left, right: g.right, width: g.width }, toc: [...r.contents.querySelectorAll('[data-toc-type]')].map((e: any) => e.dataset.tocType),
    open: ([...r.body.children] as HTMLElement[]).filter(c => c.getClientRects().length).map(c => { const b = c.getBoundingClientRect(), head = c.querySelector(':scope>h2'), s = head && getComputedStyle(head, '::after')
      return { type: c.dataset.sectionType!, title: c.querySelector('.ng-section-title')?.textContent, text: (c.querySelector('.ng-section-body') as HTMLElement).innerText.replace(/\s+/g, ' ').trim(), width: b.width, beta: s?.content === '"Beta"' } }) }
})

test('a position reads in the owner\'s order, with a tile for each relation and for the definition', async ({ page }) => {
  await boot(page, 1440, 900)
  const d = await tiles(page), kinds = [...new Set(d.open.map(t => t.type))]
  expect(kinds).toEqual(['aka', 'confused', 'definition', 'principles', 'options', 'mistakes', 'statistics', 'overview', 'prerequisites', 'training', 'related'])
  const of = (type: string) => d.open.find(t => t.type === type)!
  expect(of('aka').title).toBe('Also known as')
  expect(of('aka').text, 'the relation is its own small tile').toContain('Side Mount')
  expect(of('aka').text, 'the tile\'s title says it, so the line does not').not.toContain('Also known as')
  expect(of('confused').title).toBe('Often confused with')
  expect(of('confused').text).toContain('Shoulder of Justice')
  expect(of('definition').text.startsWith('What is Side Control (Bottom)?'), 'the question leads the definition').toBe(true)
  expect(of('overview').text, 'the relations left the Overview').not.toContain('Side Mount')
  expect(d.open.map(t => t.text).join(' '), 'no tile prints a wikilink').not.toContain('[[')
  const faint = await page.evaluate(() => {
    const title = document.querySelector('[data-section-type=definition] .ng-section-title') as HTMLElement, q = document.querySelector('[data-section-type=definition] .section-subtitle') as HTMLElement
    return { title: title.textContent, size: parseFloat(getComputedStyle(title).fontSize), opacity: +getComputedStyle(title).opacity, question: parseFloat(getComputedStyle(q).fontSize) }
  })
  expect(faint.title, 'the eyebrow keeps the words').toBe('Position definition')
  expect(faint.opacity, 'the eyebrow is almost unnoticeable').toBeLessThan(.6)
  expect(faint.size, 'the eyebrow is smaller than the question').toBeLessThan(faint.question)
})

// Rewritten from "several short tiles that keep every sentence" by U101 b and U102 a: one section, one name, and the same words.
// Every position role page was swept once at v1.251.0: 266 of 266 equal to the source, 0 with a block that is not a paragraph.
for (const path of [SCB, '/Positions/Rubber-Guard/New-York/Bottom']) {
  test(`${path}: one tile named How it works, a short opening, one index row, and every word of the source`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    const d = await tiles(page), section = d.open.filter(t => t.type === 'overview')
    expect(section.map(t => t.title), 'one section, one name').toEqual(['How it works'])
    const seen = await page.evaluate(async path => {
      const r = (window as any).__neural._reader, t = r.body.querySelector('[data-section-type=overview]'), body = t.querySelector('.ng-section-body'), squeeze = (s: string) => s.replace(/\s+/g, '')
      const source = new DOMParser().parseFromString(await (await fetch(path)).text(), 'text/html').querySelector('#overview')!
      for (const x of source.querySelectorAll('.also-known-as,.often-confused-with,[data-source-id],aside')) x.remove()
      return { rows: [...r.contents.querySelectorAll('[data-toc-type=overview] a')].map((a: any) => a.textContent), read: t.querySelector('summary')?.textContent, open: !!t.querySelector('details[open]'),
        shown: body.innerText.replace(/\s+/g, ' ').trim().length, dom: squeeze(body.textContent).replace('Readmore', '').replace('Howitworks', ''), source: squeeze(source.textContent) }
    }, path)
    expect(seen.rows, 'the index has one row for the section').toEqual(['How it works'])
    expect(seen.read, 'the rest waits behind Read more').toBe('Read more')
    expect(seen.open, 'closed on arrival').toBe(false)
    expect(seen.shown, 'the opening is short').toBeLessThan(700)
    expect(seen.dom.length, 'premise: real text').toBeGreaterThan(600)
    expect(seen.dom, 'every word of the source stays in the DOM, in order').toBe(seen.source)
  })
}

// U103 a (owner, 2026-11-06): a bare hub too, on both text sections, and its role links stay above them. Every position page was swept
// once at v1.251.1 through the app's own reader: 266 role pages with 1 Read more, 133 hubs with 2, and the 8 lowercase-path role pages with 1.
for (const path of ['/Positions/Mount', '/Positions/Side-Control']) {
  test(`U103 a ${path}: a hub opens short on both text sections, and every word of both sources stays`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    const d = await page.evaluate(async path => {
      const t = (window as any).__neural._reader.body.querySelector('[data-section-type=overview]'), squeeze = (s: string) => s.replace(/\s+/g, '')
      const source = async (url: string) => {
        const s = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html').querySelector('#overview')!
        for (const x of s.querySelectorAll('.also-known-as,.often-confused-with,[data-source-id],aside,.role-links')) x.remove()
        return squeeze(s.textContent!)
      }
      const walls = [...t.querySelectorAll('section[data-source-id=overview]')] as HTMLElement[]
      return { links: t.querySelectorAll('.role-links a').length, shown: t.innerText.length, walls: await Promise.all(walls.map(async (w, i) => {
        const more = w.querySelector(':scope>details.ng-rm') as HTMLDetailsElement
        return { read: more?.querySelector('summary')?.textContent, open: more?.open, dom: squeeze(w.textContent!).replace('Readmore', '').replace('Howitworks', ''), source: await source(i ? path + '/Top' : path) }
      })) }
    }, path)
    expect(d.links, 'the role links stay').toBeGreaterThan(1)
    expect(d.walls.map(w => w.read), 'the shared section and the seat\'s each wait behind Read more').toEqual(['Read more', 'Read more'])
    expect(d.walls.map(w => w.open), 'both closed on arrival').toEqual([false, false])
    expect(d.shown, 'the tile opens short: under 1,100 characters, where Mount showed 3,294px of text').toBeLessThan(1100)
    for (const w of d.walls) {
      expect(w.dom.length, 'premise: real text').toBeGreaterThan(600)
      expect(w.dom, 'every word of the source stays in the DOM, in order').toBe(w.source)
    }
  })
}

// U100 a (owner, 2026-11-06): on Transitions and Submissions each bold-led phase of Training is its own tile. Not a word changes, and no
// head is invented: "Training 2" is the "1, 2, or 3 overviews" of his U96 note. Every seat page with the section was swept once at
// v1.251.1 through the app's own reader: 2,598 of 2,598 with one tile a phase, one head, one index row and the source's text, in order.
for (const [path, phases] of [['/Transitions/Knee-Slice-Pass/Attacker', 6], ['/Submissions/Armbar/from-Mount/Attacker', 4]] as const) {
  test(`U100 a ${path}: each phase of Training is its own tile, with every word of the source and no invented head`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    const d = await page.evaluate(async path => {
      const r = (window as any).__neural._reader, squeeze = (s: string) => s.replace(/\s+/g, ''), all = [...r.body.children] as HTMLElement[]
      const cards = all.filter(c => c.dataset.sectionType === 'training'), bodies = cards.map(c => c.querySelector('.ng-section-body') as HTMLElement)
      const source = new DOMParser().parseFromString(await (await fetch(path)).text(), 'text/html').querySelector('section#training-progressions')!
      return { heads: cards.map(c => c.querySelectorAll(':scope>h2').length), titles: cards.flatMap(c => [...c.querySelectorAll('.ng-section-title')].map(x => x.textContent)),
        rows: [...r.contents.querySelectorAll('[data-toc-type=training] a')].map((a: any) => a.textContent), at: cards.map(c => all.indexOf(c)),
        leads: bodies.map(b => b.querySelector('p:not([class])>strong')!.textContent), sourceLeads: [...source.querySelectorAll(':scope>p>strong:first-child')].map(x => x.textContent),
        dom: bodies.map(b => squeeze(b.textContent!)).join(''), source: squeeze(source.textContent!), top: bodies.map(b => parseFloat(getComputedStyle(b).paddingTop)), bottom: parseFloat(getComputedStyle(bodies[0]).paddingBottom) }
    }, path)
    expect(d.heads, 'one head, on the first tile').toEqual([1, ...Array(phases - 1).fill(0)])
    expect(d.titles, 'one name, and no number').toEqual(['Training'])
    expect(d.rows, 'the index has one row for the section').toEqual(['Training'])
    expect(d.leads, 'each tile opens on its own phase, in order').toEqual(d.sourceLeads)
    expect(d.at, 'the phases stand together').toEqual(d.at.map((_, i) => d.at[0] + i))
    expect(d.source.length, 'premise: real text').toBeGreaterThan(800)
    expect(d.dom, 'every word of the source, in order').toBe(d.source)
    expect(d.top[0], 'a tile with a head starts as it did').toBe(0)
    for (const t of d.top.slice(1)) expect(t, 'a phase\'s tile has its padding on top too').toBe(d.bottom)
  })
}

// "Transitions and Submissions only": it measured worse on a position, and a Principle's practice is not phases. Microing has three
// paragraphs there, so the broad split reaches it. No Learning page can show this: 0 of 26 hold a paragraph the split would take.
for (const [path, claim] of [['/Positions/Mount/Top', 'a position'], ['/Principles/Microing', 'a Principle']] as const) {
  test(`U100 a ${claim} keeps its Training whole`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    expect((await tiles(page)).open.filter(t => t.type === 'training').length, 'one tile').toBe(1)
  })
}

// v1.251.4 (#345's review, item 15): How it works said its name once per text section, under its own title, and "For both sides" once a
// part. On a hub that read "How it works" three times: the "1, 2, or 3 overviews" he rejected, under its new name. Swept once through the
// app's own reader on all 4,538 reader pages: before, 1,677 showed it two or three times (the 1,432 hubs, 83 Systems, 26 Learning and 74
// seats); after, 1 on every page, with section order, index rows and words unchanged. hub-heading-injected, provenance-every-part.
for (const [path, said] of [['/Positions/Mount', ['For both sides', 'Top perspective']], ['/Transitions/Knee-Slice-Pass', ['For both sides', 'Attacker perspective']],
  ['/Submissions/Armbar/from-Mount', ['For both sides', 'Attacker perspective']], ['/Systems/10th-Planet-Half-Guard-Bottom-System', []], ['/Learning/Double-Down-on-Strengths', []]] as const) {
  test(`${path}: How it works says its name once, and each page's provenance once`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    const d = await page.evaluate(() => {
      const t = document.querySelector('[data-reader-body]>[data-section-type=overview]')!, vis = (e: Element) => e.getClientRects().length > 0
      return { names: [...t.querySelectorAll('*')].filter(e => vis(e) && !e.children.length && e.textContent!.trim() === 'How it works').length,
        said: [...t.querySelectorAll('.ng-section-provenance')].filter(vis).map(e => e.textContent!.trim()), words: t.textContent!.replace(/\s+/g, '').length }
    })
    expect(d.words, 'premise: real text').toBeGreaterThan(200)
    expect(d.names, 'the name once, on the tile').toBe(1)
    expect(d.said, 'each page named once, in order').toEqual(said)
  })
}

// #overview, typed or shared. No page links to it (0 hrefs in the build), so a URL is the only way in, and the injected heading carried
// the same id. Both arms land on the section, measured on 7 pages at 1440 and 390. anchor-lost.
for (const path of ['/Positions/Mount', '/Positions/Mount/Top']) {
  test(`${path}#overview lands on its section`, async ({ page }) => {
    await boot(page, 1440, 900, path + '#overview')
    await expect.poll(() => page.evaluate(() => (window as any).__neural._reader.root.scrollTop), { message: 'the reader goes to it' }).toBeGreaterThan(500)
    await page.waitForTimeout(400)
    const d = await page.evaluate(() => {
      const r = (window as any).__neural._reader, wall = r.root.querySelector('[data-source-id="overview"]')
      return { tag: wall.tagName, top: wall.getBoundingClientRect().top - r.root.getBoundingClientRect().top, hash: location.hash }
    })
    expect(d.tag, 'the anchor is the section').toBe('SECTION')
    expect(d.hash, 'the URL keeps it').toBe('#overview')
    expect(d.top, 'at the reader\'s top').toBeGreaterThan(-40)
    expect(d.top, 'at the reader\'s top').toBeLessThan(80)
  })
}

// The names a reader sees on a hub. The prose may use the word; a label may not.
for (const [path, seats] of [['/Positions/Mount', ['From the top', 'From the bottom']], ['/Transitions/Knee-Slice-Pass', ['As the attacker', 'As the defender']]] as const) {
  test(`${path}: the seats take their new names, and no label says overview`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    const d = await page.evaluate(() => { const r = (window as any).__neural._reader; return {
      titles: [...r.body.querySelectorAll('.ng-section-title')].map((e: any) => e.textContent),
      rows: [...r.contents.querySelectorAll('.ng-reader-toc-row a')].map((e: any) => e.textContent),
      shared: [...r.body.querySelectorAll('.ng-section-provenance')].map((e: any) => e.textContent) } })
    for (const seat of seats) expect(d.titles, 'the tile').toContain(seat)
    for (const seat of seats) expect(d.rows, 'the index').toContain(seat)
    expect(d.shared, 'the line over the shared text').toContain('For both sides')
    expect([...d.titles, ...d.rows, ...d.shared].filter(t => /overview/i.test(t)), 'no label keeps the word').toEqual([])
  })
}

// The names follow through every place that lists sections, and a saved choice survives them: settings are stored by type.
test('a saved closed section survives the new name, in the index and Settings', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot(SCB, { initialState: { v: 2, settings: { 'readerSection.overview': false }, settingsAt: {} }, beforeNavigate: async () => { await page.route('**/static/neural/content/*.json', r => r.continue()) } })
  await expect(page.locator(READY)).toBeVisible(); await j.readerLayoutSettled()
  expect(await page.locator('[data-section-toggle=overview]').getAttribute('aria-expanded'), 'the saved choice still closes it').toBe('false')
  // WAS (U25 a): at 1024, with no index, "Hidden sections (1)" listed it under its new name. NOW (U131 b2): a saved closed section leaves
  // nothing in the flow (and no message: nothing was pressed here), so the index (1440) and Settings carry its new name.
  await expect(page.locator('.ng-reader-hidden'), 'no Hidden sections fold').toBeHidden()
  await expect(page.locator('[data-section-type=overview]'), 'nothing of it in the flow').toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 }); await j.readerLayoutSettled()
  const row = page.locator('.ng-reader-toc-row[data-toc-type=overview]')
  await expect(row, 'the index carries it under its new name').toHaveText('How it works')
  await expect(row, 'closed').toHaveAttribute('data-collapsed', 'true')
  // The Settings page itself, not the list it reads.
  await page.evaluate(() => (window as any).__neural.openSettings('rolling'))
  await expect(page.locator('[data-section-setting=overview]'), 'Settings shows the saved choice').not.toBeChecked()
  for (const [type, name] of [['overview', 'How it works'], ['top-summary', 'From the top'], ['bottom-summary', 'From the bottom'], ['attacker-summary', 'As the attacker'], ['defender-summary', 'As the defender']])
    expect(await page.locator(`[data-section-setting="${type}"]`).evaluate(e => e.parentElement!.textContent), `Settings names ${type}`).toBe(name)
})

// Learning, Systems and Submission family pages publish their own <details>. Opening one must leave its question in place.
test('a page\'s own disclosures keep their summaries when opened', async ({ page }) => {
  await boot(page, 1440, 900, '/Learning/Asymmetric-Warfare')
  const d = await page.evaluate(() => { const own = [...document.querySelectorAll('[data-reader-body] article details')] as HTMLDetailsElement[]; own.forEach(x => { x.open = true }); return { own: own.length, shown: own.filter(x => x.querySelector('summary')?.getClientRects().length).length } })
  expect(d.own, 'premise: the page publishes its own').toBeGreaterThan(0)
  expect(d.shown, 'every summary stays').toBe(d.own)
})

test('a transition keeps the technique order, not a position\'s, and safety stays where it sorts', async ({ page }) => {
  await boot(page, 1440, 900, '/Transitions/Knee-Slice-Pass/Attacker')
  const d = await tiles(page), kinds = [...new Set(d.open.map(t => t.type))]
  // WAS (title too: "every other page keeps today's order"): ['overview', 'principles', 'setup', 'options', 'safety', 'mistakes',
  // 'outcomes'], "a transition reads as it did". NOW (MORE2, the
  // owner's U269 a, 8 Dec 2026): a technique reads its mistakes third and its related principles after its own
  // (related-principles.spec.ts); what follows them keeps its order, safety included.
  expect(kinds.slice(0, 8), 'a transition reads in the technique order').toEqual(['overview', 'mistakes', 'principles', 'principle-links', 'setup', 'options', 'safety', 'outcomes'])
  const section = d.open.filter(t => t.type === 'overview')
  expect(section.map(t => t.title), 'its section takes the new name too').toEqual(['How it works'])
  expect(await page.locator('[data-section-type=overview] summary').count(), 'and stays whole: Read more is a position\'s').toBe(0)
  expect(d.open.some(t => t.beta), 'its options tile carries no Beta').toBe(false)
})

// U92 a: Statistics and Decisions, on position pages, and nothing else. A suffix selector also lit How it works on all 83 Systems
// (an empty assessment-metrics) and Training on two positions (a *-decision-tree id), so each is here. beta-suffix.
for (const [path, id, marked] of [[SCB, 'decision-tree', ['options', 'statistics']], ['/Positions/Leg-Drag-Control/Top', 'leg-drag-decision-tree', ['options', 'statistics']],
  ['/Systems/10th-Planet-No-Gi-Guard-System', 'assessment-metrics', []]] as const) {
  test(`only a position's Statistics and Decisions carry the Beta mark: ${path}`, async ({ page }) => {
    await boot(page, 1440, 900, path)
    const d = await tiles(page)
    expect(await page.locator(`[data-reader-body] [data-source-id="${id}"]`).count(), `premise: the page carries ${id}`).toBeGreaterThan(0)
    expect(d.open.filter(t => t.beta).map(t => t.type)).toEqual(marked)
  })
}

// The tile's title says "Also known as", so a position drops those words from its own line. A transition's and a submission's relations
// sit in one block with no such title, where the words are the only label. relations-label-unscoped, relations-label-shown.
test('a transition keeps the words Also known as, which only a position\'s own tile can drop', async ({ page }) => {
  await boot(page, 1440, 900, '/Transitions/Half-Guard-to-Leg-Weave/Defender')
  const label = page.locator('[data-reader-body] .also-known-as>em').first()
  await expect(label, 'the words are the label here').toBeVisible()
  await expect(label).toContainText('Also known as')
})

// Measured before this change at 1408: grid 236-1384, row 236-1172, first card 260. Sweep from the brief: 1024 to 1920 by 64.
const widths: number[] = [1349, 1350]
for (let w = 1024; w <= 1920; w += 64) widths.push(w)
widths.sort((a, b) => a - b)
// ONE PAGE FOR THE SWEEP (v1.425.1). Each width was a page load of its own, 49 s in all. A window resized to a width measures what a page
// loaded at it does: all 17 widths, up and down, every figure below and every tile's edge and width, 0 of 68 readings apart. So the page is
// loaded at 1024 (no index) and at 1350 (the first width with one), and resized to the others; that it took the width is a premise here.
// MUTANTS (reader.src.js, run on this form of the test): row-keeps-inset and row-full-width → red at 1024; width-right-edge, and the index 6px
// into its clearance → red at 1350; the same 6px at W === 1600 alone → red at 1600. NON-KILL, named: the reader's own ResizeObserver taken
// out; the app lays the page out on a window's resize by itself.
const LOADED = [1024, 1350]
test('the choices row and the grid share both edges and stay centred, 1024 to 1920', async ({ page }) => {
  test.setTimeout(240000)
  const seen: number[] = []
  let j!: Awaited<ReturnType<typeof boot>>
  for (const width of widths) {
    if (LOADED.includes(width)) j = await boot(page, width, 900)
    else {
      await page.setViewportSize({ width, height: 900 })
      await page.waitForFunction((w) => (window as any).__neural.W === w, width)
      await j.readerLayoutSettled()
    }
    const e = await page.evaluate(() => {
      const a = (window as any).__neural, r = a._reader, g = r.body.getBoundingClientRect(), row = a.optionsRef.current, b = row.getBoundingClientRect(), s = getComputedStyle(row)
      const cards = [...row.querySelectorAll('[data-tech],[data-threat-tech]')].map((c: any) => c.getBoundingClientRect().left)
      return { left: g.left, right: g.right, rowLeft: b.left + parseFloat(s.paddingLeft), rowRight: b.right - parseFloat(s.paddingRight), first: Math.min(...cards), free: a._paneLayout().center,
        index: r.contents.hidden ? null : r.contents.getBoundingClientRect().left, W: a.W }
    })
    expect(e.W, 'premise: the page has the width asked for').toBe(width)
    expect(Math.abs(e.rowLeft - e.left), `left edges at ${width}`).toBeLessThanOrEqual(1)
    expect(Math.abs(e.rowRight - e.right), `right edges at ${width}`).toBeLessThanOrEqual(1)
    expect(Math.abs(e.first - e.left), `the first card sits on the edge at ${width}`).toBeLessThanOrEqual(1)
    expect(Math.abs((e.left + e.right) / 2 - e.free), `centred at ${width}`).toBeLessThanOrEqual(1)
    // Two edges can match and stay centred while the grid runs under the index, so the clearance is its own claim.
    // TOCR1 (owner, 2026-12-17): the index stands in the RIGHT margin, so the grid ends 12px short of its LEFT edge. WAS (U9 b):
    // the left index, the grid starting 12px past its right edge. MUTANT (reader.js, the index 6px into its clearance) → red at 1350.
    if (e.index != null) expect(Math.abs(e.right - (e.index - 12)), `the grid clears the index at ${width}`).toBeLessThanOrEqual(1)
    seen.push(width)
  }
  expect(seen, 'the sweep ran every width').toEqual(widths)
})

// U97 b (owner, 2026-11-06): the index shows only from about 1,350px, where a line stays at 45 characters (1,346 on five real
// pages, real fonts). The harness's fallback fonts cannot measure characters, so the claim here is the widths that carry it:
// a 387px text column at the threshold, and the 902px grid just below it, which is what keeps the seam small.
for (const [width, index, grid] of [[1349, false, 902], [1350, true, 878]] as const) {
  test(`U97 at ${width}px the index is ${index ? 'shown' : 'hidden'} and the grid is ${grid}px`, async ({ page }) => {
    await boot(page, width, 900)
    const e = await page.evaluate(() => {
      const r = (window as any).__neural._reader, tile = r.body.querySelector(':scope>:not([data-media-control])')
      return { index: !r.contents.hidden, grid: r.body.getBoundingClientRect().width, text: tile.querySelector('article').getBoundingClientRect().width }
    })
    expect(e.index, 'the index').toBe(index)
    expect(e.grid, 'the grid').toBeCloseTo(grid, 0)
    expect(e.text, 'a line has its room').toBeGreaterThanOrEqual(386)
  })
}

for (const [width, height] of [[1152, 864], [1440, 900], [1920, 1080]] as const) {
  test(`no section spans the whole grid at ${width}x${height}`, async ({ page }) => {
    await boot(page, width, height)
    const d = await tiles(page)
    expect(d.open.length, 'premise: the article shows').toBeGreaterThan(8)
    for (const t of d.open) expect(t.width, `${t.type} is narrower than the grid`).toBeLessThan(d.grid.width - 24)
  })
}

// U90 a, then U99 b (owner, 2026-11-06): a taller map, 43% at 900px tall, "knowing half of all cards then need a scroll to reach
// their last answer". He overrode the first build's "never hiding", so D-368's no-scroll claim on a desktop is replaced by the
// floor below: every answer of every card can be reached by a real scroll. The map ends at half the window, or NG_LIVE_ANSWER_ROOM
// (514, the median card) above the window's bottom if that is higher, and it reads the window alone.
for (const [width, height, bottom, note] of [[1440, 900, 598, 'the window less the moves and the video\'s edge'], [1152, 864, 562, 'the same'], [1920, 1400, 1098, 'the same']] as const) {
  test(`U90 at ${width}x${height} the map ends at ${bottom}px (${note}), and nothing moves when a question opens`, async ({ page }) => {
    const j = await boot(page, width, height)
    const stage = () => page.evaluate(() => {
      const a = (window as any).__neural, r = a._reader
      return { band: r.nodeBand.bottom, row: Math.round(a.optionsRef.current.getBoundingClientRect().top + r.root.scrollTop), label: a.optionsRef.current.firstElementChild.getBoundingClientRect().left }
    })
    // v1.435.0: the moves are the last thing on the first screen (256px) with the video's name under them (46px): the map has the rest, at every height
    // over 500px. WAS (U90): 43% of the window, 350px at least, half of it at most. The question is under the video: taken up, the page scrolls to
    // it, so the row is read in the page's own coordinates.
    const before = await stage()
    expect(before.band, 'the map\'s bottom').toBe(bottom)
    await j.openQuestion()
    await j.readerLayoutSettled()
    expect(await stage(), 'the map and the Moves row keep their places on the page').toEqual(before)
  })
}

// U99 b's floor. Americana from Side Control holds the longest card measured (589px below the map, real fonts). Each answer of
// each card is walked to by the real wheel, over the card, and must then sit whole inside the reader with nothing over it. The
// premise makes a page that stops needing a scroll fail here instead of passing without the claim.
const answersOf = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, end = a._reader.root.getBoundingClientRect().bottom, top = a._reader.root.getBoundingClientRect().top
  return { end, top, scrollTop: a._reader.root.scrollTop, question: a._landQ?.card?.q, answers: [...a._landEl.querySelectorAll('[data-land-q] button')].filter((e: any) => e.getClientRects().length && e.getBoundingClientRect().width > 150).map((e: any) => {
    const b = e.getBoundingClientRect(), inside = b.top >= top && b.bottom <= end, hit = inside && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
    return { top: b.top, bottom: b.bottom, left: b.left, width: b.width, inside, hit: !!hit && e.contains(hit) }
  }) }
})
// Reaching an answer is worth nothing if the wheel spent the question. The press is real, the beat is what scored it, and nothing
// declined it on the way: a wheel over the card is game input. A played landing, because a URL arrival has reading intent and cannot
// decline at all, so a journey from one passes with the mutant in. 640 tall, because this fixture's card fits at 900. u99-wheel-declines.
// A wheel with the pointer over the ARTICLE does decline a live question, by design (covered-card.spec.ts): the clock stops, the game
// pauses, the answers stay pressable and a later press still scores. Measured at v1.251.0; a free pause, not a loss. UNGUARDED at 900.
test('U99 at 1440x640 the last answer of a live question, reached by the wheel, scores, and the wheel declines nothing', async ({ page }) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 640 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot('/')
  await j.land('Mount Top')
  await j.advance(5000)
  await expect(page.locator(READY)).toBeVisible()
  await j.landQuestion()
  await j.openQuestion()
  await page.evaluate(() => { const a = (window as any).__neural; a._engage('u99-wheel'); a._tryArmClock() })
  await j.readerLayoutSettled()
  expect(await page.evaluate(() => (window as any).__neural._reader.intent), 'premise: a played landing, which can decline').toBeFalsy()
  // v1.435.0: its answers open into view; a player who wheels back up to the moves, over the card, has the last one under the window again
  const opened = await answersOf(page); expect(opened.answers.at(-1)!.inside, 'taken up, the whole card shows').toBe(true)
  await page.mouse.move(opened.answers[0].left + 40, opened.answers[0].top + 4); await page.mouse.wheel(0, opened.answers.at(-1)!.bottom - opened.end - 60); await j.readerLayoutSettled()
  const card = await answersOf(page)
  const last = card.answers.at(-1)!
  expect(last.inside, 'premise: this card\'s last answer starts below the reader\'s end').toBe(false)
  await page.mouse.move(last.left + last.width / 2, Math.min(last.top + 4, card.end - 12))
  await page.mouse.wheel(0, last.bottom - card.end + 12)
  await expect.poll(async () => (await answersOf(page)).answers.at(-1)!.inside, { message: 'the wheel brought it into the reader' }).toBe(true)
  await j.readerLayoutSettled()
  const now = (await answersOf(page)).answers.at(-1)!
  expect((await j.beats()).map(b => b.beat), 'the wheel declined nothing').not.toContain('land_q_declined')
  expect(now.hit, 'nothing is over it').toBe(true)
  await page.mouse.click(now.left + now.width / 2, (now.top + now.bottom) / 2)
  await j.readerLayoutSettled()
  const beats = (await j.beats()).map(b => b.beat)
  expect(beats, 'the press scored').toContain('land_q_answered')
  expect(beats, 'and still nothing declined').not.toContain('land_q_declined')
})

// v1.435.0: taken up or turned to, a card opens whole in the pane, so no answer needs a scroll by itself any more. The scroll this claim is about is
// that of a player who has gone back up for a look at the video or the moves: from there the wheel still brings every answer.
for (const [width, height] of [[1440, 900], [1152, 864]] as const) {
  test(`U99 at ${width}x${height} every answer of every card on the longest deck is reached by a real scroll`, async ({ page }) => {
    test.setTimeout(180000)
    const j = await boot(page, width, height, '/Submissions/Americana/from-Side-Control/Attacker')
    await j.openQuestion()
    await j.readerLayoutSettled()
    const seen = new Set<string>()
    let scrolled = 0
    for (let n = 0; n < 16; n++) {
      const card = await answersOf(page)
      expect(card.answers.length, 'premise: the question shows its answers').toBeGreaterThan(1)
      if (seen.has(card.question)) break
      seen.add(card.question)
      expect(card.answers.filter(a => !a.inside).length, `"${card.question}" opens with every answer on the screen`).toBe(0)
      await page.mouse.move(card.answers[0].left + card.answers[0].width / 2, card.answers[0].top + 4); await page.mouse.wheel(0, -160); await j.readerLayoutSettled()
      for (let i = 0; i < card.answers.length; i++) {
        let now = await answersOf(page)
        for (let tries = 0; !now.answers[i].inside && tries < 6; tries++) {
          const at = now.answers[i]
          await page.mouse.move(at.left + at.width / 2, Math.min(at.top + 4, now.end - 12))
          await page.mouse.wheel(0, at.bottom - now.end + 12)
          await expect.poll(async () => (await answersOf(page)).scrollTop, { message: 'the wheel moves the reader' }).toBeGreaterThan(now.scrollTop)
          await j.readerLayoutSettled()
          now = await answersOf(page); scrolled++
        }
        expect(now.answers[i], `answer ${i + 1} of "${card.question}" sits whole in the reader, with nothing over it`).toMatchObject({ inside: true, hit: true })
      }
      const next = page.locator('[data-land-next]')
      if (!(await next.count()) || !(await next.first().isVisible())) break
      await j.scrollTo('[data-land-next]')
      await j.clickByMouse('[data-land-next]', 'the next card')
      await j.readerLayoutSettled()
    }
    expect(seen.size, 'premise: several cards were walked').toBeGreaterThan(3)
    expect(scrolled, 'premise: some answers needed the scroll this claim is about').toBeGreaterThan(0)
  })
}

// U90 note: "the question below the choices should be left aligned, aligned with the left start of Your choices/moves label".
// Text against text, because the label and the line each sit inside their own box.
for (const [width, height] of [[1440, 900], [1152, 864], [900, 900], [390, 844]] as const) {
  test(`U90 at ${width}x${height} the question line starts at the left edge of the label above the choices`, async ({ page }) => {
    await boot(page, width, height)
    const e = await page.evaluate(() => {
      const a = (window as any).__neural, left = (n: Node) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().left }
      const label = a.optionsRef.current.querySelector('[data-choice-group]').firstChild, ask = a._landEl.querySelector('[data-land-ask-text]')
      return { name: label.firstChild.textContent, label: left(label.firstChild), ask: left(ask.firstChild), below: ask.getBoundingClientRect().top - a.optionsRef.current.querySelector('[data-tech]').getBoundingClientRect().bottom }
    })
    expect(e.name, 'premise: the label above the choices').toBe('Your moves')
    expect(e.below, 'premise: the question sits below the choices').toBeGreaterThan(0)
    expect(Math.abs(e.ask - e.label), `the line starts at the label (${e.ask} vs ${e.label})`).toBeLessThanOrEqual(.5)
  })
}
