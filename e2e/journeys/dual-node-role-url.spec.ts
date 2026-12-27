import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

// VIDEO1: graph identity and a position's role URL are different. The Top
// member retains the hub id/ordinal; selecting it must nevertheless open /Top.
// The dossier fixture is empty in the DSL; these claims concern navigation, not
// video availability. Real role articles and the actual canvas are served.
// Killed: position-top-url-is-hub (remove the Top suffix in _nodeUrlPath), by
// the Half Guard map-click and keyboard URL assertions. Fresh reader arrivals
// alone do NOT kill it: the reader already had a local role-suffix workaround.
//
// ESC2 (v1.359.0; the owner, 4 Dec 2026: "if I click the graph, it exits it with no trace", the orchestrator's ruling a):
// DURING A LIVE ROLL a press on the map leaves the roll, a node included, and the other half of the place you stand on is
// a node: at the roll's zoom the two halves sit under the pointer, as the node you stand on does. So the map-play test is
// now the two-press road: the first press on the other half leaves for the bare map (the address "/"), the second, on that
// half there, reads its seat; the held board it stages then switches back in one press. A board HELD before its first move
// (an arrival: the second test) is reading, not a roll, and keeps the one-press switch (D-318 U6a). Until ESC2 the first
// press switched seats (`stageRollAt`, turned into `_readArticle` of the other role by the reader's U6a wrapper); the PR
// body and the archive name that loss: during a live roll, switching the read seat takes two presses.
// SINCE v1.430.2 THAT LOSS IS ONLY A PLAYED ROLL'S (`_otherSide`, other-side-press.spec.ts): in a rolled first place nobody has played
// from, the owner's own press on the other half read as leaving, where a page opened by its address switched. So the map-play test's first
// press now reads the other half in one, as in the second test, and the road over the bare map is taken from there (Esc, then the half).
// Killed by the map-play test: the ESC2 node rule removed (dev's routing), red at all four "the first press left the roll for
// the bare map", receiving "/Positions/<slug>/Bottom": dev's one-press switch. position-top-url-is-hub, re-run against the
// rewrite: red at Half Guard's map-play test (its last read, "/Positions/Half-Guard" for ".../Top") and its keyboard test,
// green at "in both directions", as above.
const positions = ["Half-Guard", "Side-Control", "Mount", "Closed-Guard"]
const ready = '[data-reader-ready="true"]'
type J = ReturnType<typeof journey>

async function role(page: Page, slug: string, side: string) {
  await expect.poll(() => new URL(page.url()).pathname).toBe(`/Positions/${slug}/${side}`)
  await expect.poll(() => page.evaluate(() => {
    const a = (window as any).__neural, n = a.nodes[a.focusIdx]
    return { id: n?.id, role: n?.role, seat: a.playerRole }
  })).toEqual({ id: `Positions/${slug}${side === "Bottom" ? "/Bottom" : ""}`, role: side.toLowerCase(), seat: side.toLowerCase() })
}

/** A press on node `idx` where the app's own picker gives it at its drawn point and the canvas owns that point. The bare
 *  map is framed whole (the pull-back), where a pair's two halves can sit within a few pixels of each other, so until the
 *  picker gives this half the wheel zooms the camera in at it (on the bare map a wheel only moves the camera). */
async function pressNode(page: Page, j: J, idx: number) {
  for (let i = 0; i < 10; i++) {
    const p = await page.evaluate((k) => {
      const a = (window as any).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, n = a.nodes[k], was = a._hover
      const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s
      try {
        a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
        return { x, y, ok: a._hover?.idx === k && document.elementFromPoint(x, y) === a.canvas }
      } finally { a._hover = was }
    }, idx)
    if (p.ok) { await page.mouse.click(p.x, p.y); return }
    await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, -400); await j.advance(300)
  }
  throw new Error(`node ${idx} never became pressable where it is drawn`)
}

for (const slug of positions) {
  test(`VIDEO1 ${slug}: during map play a pair click reads the other role URL at once, and so does the bare map`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land(slug.replaceAll("-", " ") + " Top")
    await expect(page.locator(ready)).toBeVisible()
    const live = await page.evaluate(() => {
      const a = (window as any).__neural, n = a.nodes[a.currentPos]
      return { roam: !!a._roam, held: !!(a.paused && !a._played), hand: (a.optionIdxs || []).length > 0, seat: n?.id, other: n?.pi }
    })
    expect({ roam: live.roam, held: live.held, hand: live.hand, seat: live.seat }, "premise: a live roll, standing on the place's Top")
      .toEqual({ roam: false, held: false, hand: true, seat: `Positions/${slug}` })
    // nothing was played yet: one press on the other half (Bottom) reads it, and one goes back
    await j.readingOtherHalf()
    await role(page, slug, "Bottom")
    await expect(page.locator(ready)).toBeVisible()
    await j.readingOtherHalf()
    await role(page, slug, "Top")
    await expect(page.locator(ready)).toBeVisible()
    // Esc, and the same half on the bare map: it reads that seat, with its role URL
    await page.keyboard.press("Escape")
    await expect.poll(() => new URL(page.url()).pathname, { message: "Esc closes the page for the bare map" }).toBe("/")
    expect(await page.evaluate(() => { const a = (window as any).__neural; return { roam: !!a._roam, focus: a.focusIdx } }), "the bare map")
      .toEqual({ roam: true, focus: -1 })
    await pressNode(page, j, live.other)
    await role(page, slug, "Bottom")
    await expect(page.locator(ready)).toBeVisible()
    console.log(`VIDEO1 ${slug}: 2 native role clicks in map play and one on the bare map asserted`)
  })

  test(`VIDEO1 ${slug}: native pair clicks keep the role URL in both directions`, async ({ page }) => {
    const j = journey(page)
    await j.boot(`/Positions/${slug}/Bottom`)
    await expect(page.locator(ready)).toBeVisible()
    await role(page, slug, "Bottom")
    for (const side of ["Top", "Bottom"]) {
      await j.readingOtherHalf()
      await role(page, slug, side)
      await expect(page.locator(ready)).toBeVisible()
    }
    console.log(`VIDEO1 ${slug}: 2 native role clicks asserted`)
  })

  test(`VIDEO1 ${slug}: keyboard search activation selects the Top role URL`, async ({ page }) => {
    const j = journey(page)
    await j.boot(`/Positions/${slug}/Bottom`)
    await expect(page.locator(ready)).toBeVisible()
    await page.keyboard.press("/")
    const search = page.locator('.ng-explorer-search input')
    await expect(search).toBeFocused()
    await search.fill(slug.replaceAll("-", " "))
    const result = page.locator(`.ng-learning-list>div:has([data-list-add="Positions/${slug}"])>button:first-child`)
    await expect(result).toHaveCount(1)
    await result.focus()
    await page.keyboard.press("Enter")
    await role(page, slug, "Top")
    console.log(`VIDEO1 ${slug}: 1 native keyboard activation asserted`)
  })
}
