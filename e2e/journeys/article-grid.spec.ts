import { test, expect, type Page } from '@playwright/test'
import { journey } from '../dsl'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const READY = '[data-reader][data-reader-ready="true"]'

// Owner frames use the production CSS and layout. Never inject preview styles or camera poses.
async function settledText(page: Page) {
  const j = journey(page)
  await j.hydrateAll()
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('[data-reader] img')]
      .filter(i => i.getClientRects().length).map(i => i.decode().catch(() => null)))
  })
  await expect.poll(async () => {
    await j.advance(100)
    // the state's own Win % (`currentWinView`); the Win/Lose bar's label printed it until WINBAR3 retired the bar
    return page.evaluate(() => String((window as any).__neural.currentWinView().text))
  }, { message: 'the state\'s Win % must be worked out before every owner frame', timeout: 45000 }).toMatch(/\d.*%/)
  let previous = '', stable = 0
  await expect.poll(async () => {
    await j.advance(80); await j.readerLayoutSettled()
    const value = await page.evaluate(() => document.body.innerText)
    stable = value === previous ? stable + 1 : 0; previous = value
    return stable
  }, { message: 'visible text must settle over three consecutive samples', intervals: [200], timeout: 15000 }).toBeGreaterThanOrEqual(3)
}

async function ownerFrame(page: Page, name: string) {
  const out = process.env.LAYOUT3_OWNER_OUT
  if (!out) return
  await settledText(page)
  const styles = await page.locator('[data-reader-body]>.ng-section-card').evaluateAll(cards => cards.map(card => {
    const s = getComputedStyle(card)
    const texts: { text: string, color: string, opacity: number, backgrounds: string[], backgroundImages: string[] }[] = []
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const node = walk.currentNode, parent = node.parentElement!
      if (!node.textContent?.trim() || !parent.getClientRects().length) continue
      const cs = getComputedStyle(parent)
      if (cs.visibility !== 'visible' || cs.display === 'none') continue
      let opacity = 1
      const backgrounds: string[] = [], backgroundImages: string[] = []
      for (let el: Element | null = parent; el; el = el.parentElement) {
        const style = getComputedStyle(el); opacity *= Number(style.opacity)
        if (el !== card && card.contains(el)) { backgrounds.unshift(style.backgroundColor); backgroundImages.push(style.backgroundImage) }
        if (el.matches('[data-reader]')) break
      }
      texts.push({ text: node.textContent.trim(), color: cs.color, opacity, backgrounds, backgroundImages })
    }
    return { type: (card as HTMLElement).dataset.sectionType, background: s.backgroundColor, shadow: s.boxShadow,
      border: s.borderWidth, outline: s.outlineStyle, filter: s.filter, backdrop: s.backdropFilter,
      webkit: s.getPropertyValue('-webkit-backdrop-filter'), webkitSupported: CSS.supports('-webkit-backdrop-filter', 'none'), texts }
  }))
  mkdirSync(out, { recursive: true })
  await page.screenshot({ path: join(out, name + '.png'), animations: 'disabled' })
  writeFileSync(join(out, name + '.json'), JSON.stringify({ name, win: await page.evaluate(() => String((window as any).__neural.currentWinView().text)), styles }, null, 2) + '\n')
}

for (const width of [1440, 390]) test(`article grid ${width}px preserves content, packing and hidden-section controls`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const j = journey(page)
  await j.boot('/Positions/Mount/Top', { beforeNavigate: async () => {
    await page.route('**/static/neural/content/*.json', r => r.continue())
    if (process.env.LAYOUT3_OWNER_OUT) {
      for (const host of ['fonts.googleapis.com', 'fonts.gstatic.com', 'i.ytimg.com']) await page.route(`**/${host}/**`, r => r.continue())
    }
  } })
  await expect(page.locator(READY)).toBeVisible(); await j.readerLayoutSettled()
  const original = await page.locator('[data-reader-body]').textContent()
  // U65 note (owner, 2026-10-29): Videos keeps only its closed control; no open credits tile on game pages.
  const geometry = await page.locator('[data-reader-body]').evaluate(body => [...body.children]
    .filter(card => !card.hasAttribute('data-media-control') && card.getAttribute('data-collapsed') !== 'true').map(card => {
    const b = card.getBoundingClientRect(), s = getComputedStyle(card)
    return { type: (card as HTMLElement).dataset.sectionType, rendered: card.getClientRects().length > 0,
      left: b.left, top: b.top, right: b.right, bottom: b.bottom,
      fill: s.backgroundColor, border: s.borderWidth, shadow: s.boxShadow, filter: s.filter, backdrop: s.backdropFilter,
      webkit: s.getPropertyValue('-webkit-backdrop-filter'), webkitSupported: CSS.supports('-webkit-backdrop-filter', 'none'),
      overflow: card.scrollWidth - card.clientWidth }
  }))
  expect(geometry.length).toBeGreaterThan(4)
  // The Moves row's content box, the box the article's sections share on a phone (U154 e, below).
  const row = await page.evaluate(() => {
    const r = (window as any).__neural.optionsRef.current as HTMLElement | null
    if (!r || !r.getClientRects().length) return null
    const b = r.getBoundingClientRect(), s = getComputedStyle(r)
    return { l: b.left + parseFloat(s.paddingLeft), r: b.right - parseFloat(s.paddingRight) }
  })
  if (width < 600) expect(row, "premise: the Moves row is laid out").not.toBeNull()
  for (const [i, card] of geometry.entries()) {
    expect(card.rendered, card.type + ': every open content section is rendered').toBe(true)
    expect(card.fill).toBe('rgb(20, 27, 43)'); expect(card.border).toBe('0px')
    // The owner's A/B/C choice changes ONE CSS line, never the regression expectation.
    expect(card.shadow).toMatch(/^rgba\(155, 174, 255, 0\.(2|12|06)\) 0px 0px 16px 2px$/)
    expect(card.shadow).toBe(geometry[0].shadow)
    expect(card.filter).toBe('none'); expect(card.backdrop).toBe('none')
    expect(card.webkit, 'missing WebKit support is explicit, never an ignored field').toBe(card.webkitSupported ? 'none' : '')
    expect(card.overflow, card.type + ' has no horizontal overflow').toBeLessThanOrEqual(1)
    // The owner's U154 e (13 Nov 2026, WIDTH4's p5): on a phone (under 600px) every open section shares the Moves row's two edges, 12..378
    // at 390. WAS (to v1.264.5): every section at least 24px inside the screen, 32..358 at 390. From 600px up the rule is unchanged: at
    // least 24px inside the screen (1440: the grid's two lanes). Control: width5-article-grid-gutter-lost (article_sections_mutants.mjs), killed here.
    if (width < 600) expect([card.left - row!.l, card.right - row!.r].map(Math.round), `${card.type} shares the Moves row's two edges (${card.left}..${card.right} / ${row!.l}..${row!.r})`).toEqual([0, 0])
    else { expect(card.left).toBeGreaterThanOrEqual(24); expect(card.right).toBeLessThanOrEqual(width - 24) }
    if (i) expect(card.top).toBeGreaterThanOrEqual(geometry[i - 1].top - 1)
    for (const other of geometry.slice(0, i)) expect(card.left >= other.right - 1 || card.right <= other.left + 1 || card.top >= other.bottom - 1, 'cards never overlap').toBe(true)
  }
  if (width === 390) expect(new Set(geometry.map(c => c.left)).size).toBe(1)
  // Owner (2026-11-06): two columns, not rows; and U104 heads each with its own stage cell, so the lanes rarely share a top.
  // Two lanes is the claim (the never-overlap check above keeps them apart); a shared top was the rows' proxy for it.
  else expect(new Set(geometry.map(c => Math.round(c.left))).size, 'desktop really pairs cards: two lanes').toBe(2)
  // A stable real section identity, not a first/nth fixture that changes when the corpus grows.
  const prerequisites = page.locator('[data-section-type=prerequisites]')
  await prerequisites.evaluate(el => { const root = el.closest('[data-reader]')!; root.scrollTop += el.getBoundingClientRect().top - root.getBoundingClientRect().top - 24 })
  await j.readerLayoutSettled()
  await ownerFrame(page, `grid-stack-${width}`)
  for (const type of ['principles', 'prerequisites', 'mistakes']) {
    const selector = `[data-section-toggle=${type}]`
    await page.locator(selector).scrollIntoViewIfNeeded(); await j.readerLayoutSettled()
    // CLAIM UNCHANGED (U59 c, DASH-R4): the DSL boot pre-completes the White track, so reading mints a patch whose
    // toast sits in the top-right corner over the right lane's top tile, where Mistakes' ✕ now lands at 1440.
    // Let its ordinary 4.8s lifetime end; a separate mouse click can race that expiry.
    await expect(page.locator('[data-reward-close]')).toBeHidden({ timeout: 15000 })
    await j.clickByMouse(selector)
    await expect(page.locator(selector)).toHaveAttribute('aria-expanded', 'false')
    // WAS (U25 a, the owner's frames hidden-collapsed-390 and hidden-expanded-390): at 390 the three waited in "Hidden sections (3)",
    // a 48px summary with no border or shadow and its arrow 6px after its text, opened to reopen each from its label.
    // NOW (U131 b2, HIDESEC2): no fold; each closed section's message stands in its place, and at 390 its Undo reopens it here.
    await expect(page.locator(`[data-hidesec-notice=${type}]`), `${type}: its message stands in its place`).toBeVisible()
    if (width === 390) {
      await j.clickByMouse(`[data-hidesec-notice=${type}] [data-hidesec-undo]`, `${type}'s Undo`)
      await expect(page.locator(selector)).toHaveAttribute('aria-expanded', 'true')
      await expect(page.locator(selector), 'Undo gives focus back to its close').toBeFocused()
    }
  }
  await expect(page.locator('.ng-reader-hidden'), 'no Hidden sections fold').toBeHidden()
  if (width !== 390) for (const type of ['principles', 'prerequisites', 'mistakes']) {
    const selector = `[data-toc-type=${type}] a`
    await page.locator(selector).scrollIntoViewIfNeeded(); await j.readerLayoutSettled(); await j.clickByMouse(selector)
    await expect(page.locator(`[data-section-toggle=${type}]`)).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator(`[data-section-toggle=${type}]`)).toBeFocused()
  }
  expect(await page.locator('[data-reader-body]').textContent(), 'full source text and order return unchanged').toBe(original)
})
