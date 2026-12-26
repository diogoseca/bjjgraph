/**
 * WHAT YOU CAN PLAY FROM HERE IS WHAT IS LIT (v1.427.1, `_plays`, app.src.jsx), as a player meets it: the cards on the page beside the
 * lines the map strokes in the same moment. The worst place of the graph before it: Triangle Escape Position, bottom, five moves
 * listed and one card. All five lines were lit, and the card's was the faintest of them. Half Guard, top, beside it: a full hand, so
 * that a map with everything dark does not pass for one that lights what is dealt.
 * Every half and both rulesets, and the shares: tests/lit_moves.test.mjs (its header has the source's mutants). Which way the lights
 * run on these lines: map-lights.spec.ts. Mutant row of the built app, in tests/artifacts/neural_app_mutants.mjs:
 *   lit-the-whole-list    every listed move lit, dealt or not (as before)   → "the lines lit and the cards"
 */
import { test, expect } from "@playwright/test"
import { journey } from "../dsl"

type W = any
const PLACES = [["Triangle Escape Position", "bottom", "/Positions/Triangle-Escape-Position/Bottom", 1], ["Half Guard", "top", "/Positions/Half-Guard/Top", 15]] as const

for (const [width, height] of [[390, 631], [1440, 900]] as const) for (const [title, side, path, least] of PLACES)
  test(`${width}x${height} ${title}, ${side}: the lines lit are the cards in the hand, and the brightest leads to one`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const j = journey(page)
    await j.boot(path)
    await expect.poll(() => page.locator('[data-choice-group="you"] [data-tech]').count(), { message: "premise: the hand is on the page" }).toBeGreaterThanOrEqual(least)
    // the map at rest: before its opening is over it draws no lines yet, and none at all would pass for "none too many"
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => { const a = (window as W).__neural, c = a.cam, k = [c.cx, c.cy, c.vw].map((v) => Math.round(v * 100)).join(); const same = a.__k === k; a.__k = k; return !!a.introDone && a.focusIdx >= 0 && same }) },
      { message: "premise: the opening is over and the camera rests", timeout: 60_000 }).toBe(true)
    const seen = await page.evaluate(() => {
      const a = (window as W).__neural, c = a.ctx, make = c.createLinearGradient, ends: { x: number; y: number; s: number }[] = []
      // the strokes of one frame: where each gradient line ends, and its strongest stop
      c.createLinearGradient = function (...q: number[]) { const g = make.apply(this, q), add = g.addColorStop, e = { x: q[2], y: q[3], s: 0 }; ends.push(e)
        g.addColorStop = function (at: number, col: string) { e.s = Math.max(e.s, +(/,\s*([\d.e-]+)\)$/.exec(col)?.[1] ?? 1)); return add.call(this, at, col) }; return g }
      try { a.draw() } finally { delete c.createLinearGradient }
      // (a dot out of sight stands on the edge of the map, `_pins`: its line ends there, and a number's one line is the line of every move it stands for.
      // A number of other ways, `other`, has a strength of its own, so that its line is seen: it is no move of yours lit, and never the brightest)
      const lines = a.adj[a.focusIdx].map((i: number) => a.nodes[i]).map((n: W) => { const m = a._pins?.get(n.idx), x = m ? m.wx : n.x, y = m ? m.wy : a._LY(n); return { t: n.t as string, other: !!m?.of[1] && !m.out, s: ends.find((e) => Math.abs(e.x - x) < 1e-6 && Math.abs(e.y - y) < 1e-6)?.s ?? 0 } }).filter((l: W) => l.s > 0)
      const faint = Math.min(...lines.map((l: W) => l.s))
      const here = a.nodes[a.focusIdx]
      return { at: [here.t, here.role] as string[], all: lines.length as number, lit: lines.filter((l: W) => !l.other && l.s > faint * 1.02).sort((p: W, q: W) => q.s - p.s) as { t: string; s: number }[], top: lines.reduce((p: W, q: W) => (q.s > p.s ? q : p)).t as string,
        cards: [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')].map((e) => e.getAttribute("data-tech")!) }
    })
    expect([seen.at[0].replace(/ (Top|Bottom)$/, ""), seen.at[1]], "premise: the place whose page it is").toEqual([title, side])
    expect(seen.all, "premise: the place's other connections are drawn too").toBeGreaterThan(seen.lit.length)
    expect(seen.lit.map((l) => l.t).sort(), "the lines lit and the cards in the hand are the same moves").toEqual([...seen.cards].sort())
    expect(seen.cards, "the brightest line of all leads to a card").toContain(seen.top)
  })
