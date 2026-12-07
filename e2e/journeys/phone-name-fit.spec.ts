import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * U261 a (owner, 2026-12-07): "on a phone the current name is 22.5 px when it fits the screen, else 18 px". The fit is
 * `_labelWidthPx` at 22.5 against the room a phone's framing leaves it (`nameFontPx`: the screen less the orb's margin, the
 * pair's widest orb drawn twice at the roll's zoom, the gap and the edge's 12px). Its rule alone is a unit
 * (tests/neural_type_scale.test.mjs); this is the drawn label, at 390x844 by touch, on the place's page:
 *  - at 390: a short name ("Mount") is drawn at 22.5px (the frame's own published size); so is the corpus's widest POSITION name
 *    ("Reverse De La Riva Guard", the room's near edge), and both end on the screen; a longer one ("Long Step Around Ringworm",
 *    a transition: 312px at 22.5) is drawn at 18px, and ends on the screen;
 *  - at 320: "Mount" still 22.5; "Reverse De La Riva Guard" 18, and on the screen (dual-pair.spec.ts and map-names.spec.ts hold
 *    their 320px claims on the same rule).
 * (Measured on this build, every place's name through `nameFontPx`: 2,578 at 22.5px and 284 at 18 at 390; 2,094 and 768 at 320.)
 * MUTANTS (each red here by name after a clean control): `nameFontPx` 22.5 on a phone whatever the length ("390px: Long Step
 * Around Ringworm is drawn at 18px"); 18 whatever the length, U261 undone ("390px: Mount is drawn at 22.5px").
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
  return { name, px: label.namePx, rule: a.nameFontPx(n), right: label.ox + ctx.measureText(name).actualBoundingBoxRight, W: a.W }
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
