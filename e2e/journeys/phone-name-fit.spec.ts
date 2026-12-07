import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * U261 a (owner, 2026-12-07): "on a phone the current name is 22.5 px when it fits the screen, else 18 px". The fit is
 * `_labelWidthPx` at 22.5 against the room a phone's framing leaves it (`nameFontPx`: the screen less the orb's margin, the
 * pair's wider orb at the roll's zoom, its focus mark to its middle and its widest ring past it, the gap and the edge's 12px).
 * Its rule alone is a unit
 * (tests/neural_type_scale.test.mjs); this is the drawn label, at 390x844 by touch, on the place's page:
 *  - at 390: a short name ("Mount") is drawn at 22.5px (the frame's own published size); so is the corpus's widest POSITION name
 *    ("Reverse De La Riva Guard", the room's near edge), and both end on the screen; a longer one ("Long Step Around Ringworm",
 *    a transition: 312px at 22.5) is drawn at 18px, and ends on the screen;
 *  - at 320: "Mount" still 22.5; "Reverse De La Riva Guard" 18, and on the screen (dual-pair.spec.ts and map-names.spec.ts hold
 *    their 320px claims on the same rule).
 * (Measured on this build, every place's name through `nameFontPx`: 2,578 at 22.5px and 284 at 18 at 390; 2,094 and 768 at 320.)
 * MUTANTS (each red here by name after a clean control): `nameFontPx` 22.5 on a phone whatever the length ("390px: Long Step
 * Around Ringworm is drawn at 18px"); 18 whatever the length, U261 undone ("390px: Mount is drawn at 22.5px").
 * U261-R1 (the reader's finding 2), the second test: the first cut counted the orb's focus mark (x1.28) on both sides, but the
 * label starts past the ring the orb wears (`halfW`: x2.4 for a dealt move, which a technique's page deals), so a name the rule
 * passed by under 4px was drawn at 22.5 and cut ("High Guard to Rubber Gu…", where 18 holds it whole). Mutant: the rule's
 * first cut (1.024, its x1.28 twice at the roll's node scale, for 1.712, x4.28) → red at "390px: High Guard to Rubber Guard is
 * drawn at 18px"; with the two named cases taken out, the widest names alone → red at "390px: Russian Lasso to De La R… is drawn
 * whole" (the first cut's widest). Clean, the widest four at 390 are "50-50 Guard to Outside Ashi" and "X-Guard Technical Stand
 * Up", both seats, ending at 369.7 to 375.1 of 378.
 */

type W = any
const MOUNT = "/Positions/Mount/Top", RDLR = "/Positions/De-La-Riva-Guard/Reverse-De-La-Riva-Guard", LONG = "/Transitions/Long-Step-Around-Ringworm"
const CASES: [number, string, number][] = [[390, MOUNT, 22.5], [390, RDLR, 22.5], [390, LONG, 18], [320, MOUNT, 22.5], [320, RDLR, 18]]

const settle = async (page: Page, j: ReturnType<typeof journey>) => {
  await j.advance(6000)
  // the first visit's reward card stands over the band the place is framed in (its name is never written under a control)
  const reward = await page.evaluate(() => { const b = document.querySelector("[data-reward-close]"), r = b?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] as [number, number] : null })
  if (reward) { await page.touchscreen.tap(...reward); await j.advance(600) }
  for (let i = 0; i < 4; i++) { await page.evaluate(() => document.body.getBoundingClientRect().top); await j.advance(400) }
}
/** The current place's drawn name: the frame's published label (the pair's group or the single label) and where it ends. */
const drawn = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, n = a.nodes[a.focusIdx], pair = a._lastPairLabel, rich = a._lastRichLabel
  const group = pair && pair.focused && [n.idx, n.pi].includes(pair.idx) ? pair : null
  const label = group || (rich && rich.big && rich.idx === n.idx ? rich : null)
  if (!label) return null
  const ctx = document.createElement("canvas").getContext("2d")!, fam = a._displayFam || "'Space Grotesk'"
  ctx.font = `700 ${label.namePx}px ${fam}, sans-serif`
  const name = group ? group.main : rich.name
  return { name, full: a.graphName(n), dealt: (a.optionIdxs || []).length > 0, px: label.namePx, rule: a.nameFontPx(n), right: label.ox + ctx.measureText(name).actualBoundingBoxRight, W: a.W }
})

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

test("a phone draws the current name at 22.5px where it fits and at 18px where it would run off (U261 a)", async ({ page }) => {
  const j = journey(page)
  for (const [width, path, px] of CASES) {
    await page.setViewportSize({ width, height: 844 })
    await j.boot(path)
    await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
    await settle(page, j)
    const d = await drawn(page)
    expect(d, `${width}px: premise: the current place's name is drawn (${path})`).not.toBeNull()
    expect([d!.px, d!.rule], `${width}px: ${d!.name} is drawn at ${px}px`).toEqual([px, px])
    expect(d!.right, `${width}px: ${d!.name} ends on the screen`).toBeLessThan(d!.W)
  }
})

// U261-R1: the names most at risk, on their own pages and settled, the hand dealt (its ring is what moved the label): the two the
// reader found cut, and the techniques the rule draws at 22.5 with the widest names (the app's own rule and width, read over the
// whole corpus at this width; no copy of the rule here). Each is drawn at the size the rule gives it, WHOLE (the frame's
// published name is the node's whole name, not `_fitText`'s cut), and ends on the screen.
test("the widest names a phone draws at 22.5px are drawn whole, and the two the reader found cut are whole at 18px (U261-R1)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural?.nodes?.length)
  const widest: string[] = await page.evaluate(() => {
    const a = (window as W).__neural, out: { path: string; w: number }[] = []
    for (const n of a.nodes) {
      if (!n || n.ty === "positions" || !a.rsAllowsIdx(n.idx) || a.nameFontPx(n) !== 22.5) continue
      let path = null; try { path = a._nodeUrlPath(n.idx) } catch (e) {}
      if (path) out.push({ path, w: a._labelWidthPx(n, 22.5) })
    }
    return out.sort((x, y) => y.w - x.w).slice(0, 4).map((x) => x.path)
  })
  expect(widest.length, "premise: techniques the rule draws at 22.5px").toBe(4)
  const cases: [string, number][] = [["/Transitions/High-Guard-to-Rubber-Guard", 18], ["/Transitions/Russian-Lasso-to-De-La-Riva", 18], ...widest.map((p) => [p, 22.5] as [string, number])]
  for (const [path, px] of cases) {
    await j.boot(path)
    await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
    await settle(page, j)
    const d = await drawn(page)
    expect(d, `390px: premise: the current place's name is drawn (${path})`).not.toBeNull()
    expect(d!.dealt, `390px: premise: the hand is dealt, and the label clears its ring (${path})`).toBe(true)
    expect([d!.px, d!.rule], `390px: ${d!.full} is drawn at ${px}px (${path})`).toEqual([px, px])
    expect(d!.name, `390px: ${d!.name} is drawn whole`).toBe(d!.full)
    expect(d!.right, `390px: ${d!.full} ends on the screen`).toBeLessThan(d!.W)
  }
})
