import { expect, test, type Page } from "@playwright/test"

/**
 * THE MAP SLEEPS WHEN IT IS STILL (SLEEP1, v1.388.0). The owner, 7 Dec: "when nothing is moving yeah, the map should stop
 * redrawing itself". Until v1.387 the app drew the whole map on every animation frame for as long as the page was open; on a
 * phone profile (CPU 4x) a frame is 0.1 to 0.4 s, so the page was always busy and a tap at rest waited for the frame in
 * progress. The loop now sleeps when nothing needs a frame and wakes on anything that does (`startLoop`, `requestFrame`,
 * `_live`, `_before` in neural/src/app.src.jsx; its header is THE INVENTORY).
 *
 * HOW THESE RUN: WITHOUT TEST MODE. In test mode no loop runs at all (the pump, `advance()`, draws on demand), so nothing could
 * sleep there; every other journey is untouched by this change for the same reason. Here the app boots as in production, the
 * first roll's draws pinned through the production pre-boot rig (`__NEURAL_RIG`, as payload-first-hand.spec.ts), the network
 * hermetic, and time is REAL. The debug counter is `__neural._fr` ({ drawn, slept, woke: { why: n }, why }); `_zz` is set
 * exactly while the loop sleeps.
 *
 * THE CLAIMS, each red under the mutant named (a mutant of the app removing the one thing the claim is about), and WHERE it
 * goes red, as measured on 8 Dec (scratch/shared/sleep/mutants.py, every mutant's own run):
 *  1. ASLEEP AT REST, AND THE SLEEPING MAP IS THE MAP: after the boot no frame is drawn for 1.5 s of real time, and a frame
 *     forced then is, pixel for pixel, the canvas that was left. A mover that forgot to say it moves would differ there: the
 *     general gate for every animation the inventory might have missed, here on the boot's own board.
 *       M0   `_frameFn` never sleeps                                          red at the boot's wait for sleep
 *       M13  the pulses on the wall clock (they move between the slept frame and the forced one)
 *                                                                             red at "the sleeping map is the map"
 *       M14  a write of the value already there counts as a change (the reader's layout pass rewrites its parts' attributes
 *            from its own frame)                                              red at "a frame was drawn at rest" (23 dom wakes)
 *  2. A WAKE FOR EACH WAKER (`wakesBy`): the act, outside any frame; then a frame is drawn; the waker the counter names is the
 *     one under test; and what the act changed is on the canvas. Where the act ALSO wakes the map another way in this harness
 *     (a beat, a DOM change), the picture arrives anyway and the kill is the COUNTER's: those are marked, so nobody reads them
 *     as proved by what a player sees.
 *       input      a pointer resting on an orb is named                       M1   red at the counter (a beat woke it too)
 *       resize     a resized canvas is drawn again (blank until then)         M2   red at the counter (so did a DOM change)
 *       shown      the page shown again draws                                 M3   red: no frame is drawn
 *       dom        a DOM change outside the app draws                         M4   red: no frame is drawn
 *       timer      a step on the app's own timer (`after`) is drawn           M5   red: no frame is drawn
 *       beat       a gameplay beat (`fx`) from outside a frame is drawn       M6   red: no frame is drawn
 *       flare      a node lit from outside a frame blooms                     M7   red: no frame is drawn
 *       setting    a setting written is drawn                                 M8   red: no frame is drawn
 *       knowledge  knowledge published (the gold outlines) is drawn           M9   red at the counter (a DOM change woke it too)
 *       due        the hover label goes 0.5 s after the pointer stopped       M10  red: the name stays
 *       camera     a flight started from a timer (`frameNodes`) is flown      M15  red: no frame is drawn
 *  3. A PULSE TRAVELS TO ITS END, NEVER FROZEN MID-FLIGHT: one leg sent from a plain timer (so only `startTravel`'s own
 *     wake sets it off), the camera held, nothing else moving; sampled every 10 ms, a pulse in flight on a sleeping map is
 *     frozen where it was drawn.
 *       M11  no `_live("travel")`                         red at "a pulse in flight on a sleeping map", 3 runs of 3
 *       M17  no wake in `startTravel`                     red at "a pulse in flight on a sleeping map", 3 runs of 3
 *     A MOVE PLAYED runs to its end under the same sampler, then the map sleeps and the slept map is the map. It is NOT
 *     M11's gate: in a real move the cards' transitions, the flares and the camera's follow cover most of the flight, and
 *     it caught M11 in 2 mutant runs of 5 (the rest flew covered, or froze and were revived by the next wake).
 *  4. A LIT NODE FADES OVER ITS 3.2 S, AWAKE THROUGH IT.   M12 no `_live("flare")`: red at "awake while the light fades"
 *  5. THE CAMERA ARRIVES: after its last visible move (0.05 px) the map sleeps within 40 frames, and the slept frame is the
 *     map; the springs alone approach for ever (~6 s here, ~25 s on a phone at a quarter speed).
 *       M16  NG_CAM_REST_PX = 0                     red at the boot's wait for sleep (the boot's own flight never arrives)
 * WHAT IT DOES NOT SEE: the deferred bundle landing ("runtime"), the map's paint ("paint"), a re-ingest ("data") and a web
 * font landing ("font") have no journey of their own (each is a one-line wake at its seam, and each also changes the DOM or
 * comes with a beat); a CSS transition's window ("css") is UNGUARDED here. Test mode, where every other journey runs, has no
 * loop: the frame comparison of dev's build and this one there is scratch evidence in the PR body, not a gate.
 */

const RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] }

async function boot(page: Page) {
  await page.addInitScript((rig) => { (window as any).__NEURAL_RIG = rig }, RIG)
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  await page.goto("/", { waitUntil: "commit" })
  await page.waitForFunction(() => {
    const a = (window as any).__neural
    return !!(a && a._fr && a.nodes && a.nodes.length > 1000 && a.introDone)
  }, null, { timeout: 120_000 })
  await asleep(page)
}

type Stats = { drawn: number; slept: number; asleep: boolean; why: string | null; woke: Record<string, number> }
const stats = (page: Page): Promise<Stats> => page.evaluate(() => {
  const a = (window as any).__neural, f = a._fr
  return { drawn: f.drawn, slept: f.slept, asleep: a._zz != null, why: f.why, woke: { ...f.woke } }
})
const asleep = (page: Page, timeout = 30_000) =>
  page.waitForFunction(() => (window as any).__neural?._zz != null, null, { timeout })

/** the canvas, read back: an FNV hash of every pixel (what the player sees, not what the app believes it drew) */
const pixels = (page: Page): Promise<number> => page.evaluate(() => {
  const c = (window as any).__neural.canvas, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data
  let h = 0x811c9dc5
  for (let i = 0; i < d.length; i++) { h ^= d[i]; h = Math.imul(h, 16777619) }
  return h >>> 0
})

/** asleep for `ms` of real time: not one frame drawn, still asleep at the end */
async function staysAsleep(page: Page, ms = 1500) {
  await asleep(page)
  const s0 = await stats(page)
  await page.waitForTimeout(ms)
  const s1 = await stats(page)
  expect(s1.drawn, `a frame was drawn at rest (why: ${s1.why}, woke: ${JSON.stringify(s1.woke)})`).toBe(s0.drawn)
  expect(s1.asleep).toBe(true)
}

/** THE SLEEPING MAP IS THE MAP: a frame forced while asleep draws exactly the canvas that was left */
async function fixedPoint(page: Page) {
  await asleep(page)
  const before = await pixels(page), d0 = (await stats(page)).drawn
  await page.evaluate(() => (window as any).__neural.requestFrame("probe"))
  await page.waitForFunction((d) => (window as any).__neural._fr.drawn > d, d0)
  await asleep(page)
  expect(await pixels(page), "a frame drawn later differs from the map that slept: a mover did not keep it awake").toBe(before)
}

/** orbs drawn on the open map, as early-presses.spec.ts finds them: the frame's own published `_LY`, the point hit-tested as
 *  the canvas, never the seat's pair or a dealt move. Which of them the map NAMES under a pointer is the map's to say (`_hover`). */
const openOrbs = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, k = a.W / a.cam.vw, out: { idx: number; x: number; y: number }[] = []
  const cur = a.nodes[a.currentPos], deal = new Set(a.optionIdxs || [])
  for (const n of a.nodes) {
    if (!a.rsAllowsIdx(n.idx) || n.idx === a.currentPos || n.idx === a.focusIdx || deal.has(n.idx)) continue
    if (cur && (n.pi === cur.pi || n.pairId === cur.id || n.id === cur.pairId)) continue
    const x = a.W / 2 + (n.x - a.cam.cx) * k, y = a.H / 2 + (a._LY(n) - a.cam.cy) * k
    if (x < 40 || y < 40 || x > innerWidth - 40 || y > innerHeight - 40) continue
    if (document.elementFromPoint(x, y) === a.canvasRef.current) out.push({ idx: n.idx, x, y })
    if (out.length >= 12) break
  }
  return out
})
const openOrb = async (page: Page) => (await openOrbs(page))[0] || null

/** asleep; then `act` (outside any frame); then a frame is drawn and the named waker is the one that woke the map */
async function wakesBy(page: Page, why: string, act: () => Promise<unknown>) {
  await asleep(page)
  const s0 = await stats(page)
  await act()
  await page.waitForFunction((d) => (window as any).__neural._fr.drawn > d, s0.drawn, { timeout: 5_000 })
  const s1 = await stats(page)
  expect(s1.woke[why] || 0, `woken by ${JSON.stringify(s1.woke)}, not "${why}"`).toBe((s0.woke[why] || 0) + 1)
}

/** a place lit as "suggested" (its ring), written straight into the app's state: no waker of its own, so only the waker
 *  under test can get it drawn */
const ringOn = (idx: number) => { const a = (window as any).__neural; a._sessionNodes = [idx] }

test.describe("the map sleeps when it is still (SLEEP1)", () => {
  test("asleep at rest, and the sleeping map is the map", async ({ page }) => {
    await boot(page)
    await staysAsleep(page, 1500)
    await fixedPoint(page)
  })

  /** a pointer brought to rest on an orb the map names (`_hover`); the label the frame drew for it, or null */
  const hovered = (page: Page) => page.evaluate(() => { const a = (window as any).__neural; return a._hover && a._hover.idx >= 0 ? a._hover.idx : null })
  /** the orb is named by what the frame drew: the hover label, or its pair's group (a pair member is named by its pair's
   *  label, as map-names.spec.ts reads it) */
  const named = (page: Page, idx: number) => page.evaluate((idx) => {
    const a = (window as any).__neural, n = a.nodes[idx], h = a._lastHoverLabel, p = a._lastPairLabel
    return !!((h && (h.idx === idx || h.idx === n.pi)) || (p && (p.idx === idx || p.idx === n.pi)))
  }, idx)
  async function restOnOrb(page: Page, wake = false) {
    for (const o of await openOrbs(page)) {
      if (wake) await wakesBy(page, "input", () => page.mouse.move(o.x, o.y))
      else await page.mouse.move(o.x, o.y)
      const h = await hovered(page)
      if (h != null) return h
    }
    throw new Error("premise: the map names no orb under any of the drawn places")
  }

  test("input: a pointer resting on an orb is named at once", async ({ page }) => {
    await boot(page)
    const h = await restOnOrb(page, true)
    await expect.poll(() => named(page, h), { message: "the orb under the pointer is named", timeout: 2_000 }).toBe(true)
  })

  test("due: the pointer's label goes half a second after it stopped, with no event", async ({ page }) => {
    await boot(page)
    const h = await restOnOrb(page)
    await expect.poll(() => named(page, h), { timeout: 2_000 }).toBe(true)
    const due0 = (await stats(page)).woke.due || 0
    // the pointer stays: no event from here on, and the label's half second ends on the map's own timer
    await expect.poll(() => named(page, h), { message: "the name goes, drawn by a frame nothing but its deadline asked for", timeout: 3_000 }).toBe(false)
    expect((await stats(page)).woke.due || 0).toBeGreaterThan(due0)
    await staysAsleep(page, 1000)
  })

  test("resize: a resized canvas is drawn again", async ({ page }) => {
    await boot(page)
    const w0 = await page.evaluate(() => (window as any).__neural.canvas.width)
    await wakesBy(page, "resize", () => page.setViewportSize({ width: 1200, height: 800 }))
    await asleep(page)
    const px = await page.evaluate(() => { const a = (window as any).__neural, c = a.canvas; return { w: c.width, want: a.W * a.dpr, centre: Array.from(c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data) } })
    expect(px.w, "premise: the canvas was given a new size").not.toBe(w0)
    expect(px.w).toBe(px.want)
    expect(px.centre[3], "the centre pixel is painted (a canvas given a new size is transparent until a frame draws it)").toBe(255)
    await fixedPoint(page)
  })

  test("shown: the page shown again draws", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    await wakesBy(page, "shown", () => page.evaluate((i) => { ((window as any).__neural._sessionNodes = [i]); document.dispatchEvent(new Event("visibilitychange")) }, o!.idx))
  })

  test("dom: a change to the page outside the app draws", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    const p0 = await pixels(page)
    await wakesBy(page, "dom", () => page.evaluate((i) => { ((window as any).__neural._sessionNodes = [i]); const d = document.createElement("div"); d.id = "sleep-probe"; document.body.appendChild(d) }, o!.idx))
    await asleep(page)
    expect(await pixels(page), "the ring the DOM change woke the map for is drawn").not.toBe(p0)
  })

  for (const [why, call] of [
    ["timer", (i: number) => { const a = (window as any).__neural; a.after(0.2, () => { a._sessionNodes = [i] }, true) }],
    ["beat", (i: number) => { setTimeout(() => { const a = (window as any).__neural; a._sessionNodes = [i]; a.fx("sleep_probe", {}) }, 50) }],
    ["setting", (i: number) => { setTimeout(() => { const a = (window as any).__neural; a._sessionNodes = [i]; a.set("sleepProbe", 1) }, 50) }],
    ["knowledge", (i: number) => { setTimeout(() => { const a = (window as any).__neural; a._sessionNodes = [i]; a._publishKnowledge("sleep-probe") }, 50) }],
  ] as const) {
    test(`${why}: a change that comes with it is drawn`, async ({ page }) => {
      await boot(page)
      const o = await openOrb(page)
      const p0 = await pixels(page)
      await wakesBy(page, why, () => page.evaluate(call, o!.idx))
      await asleep(page)
      expect(await pixels(page), `the ring set with the ${why} is drawn`).not.toBe(p0)
      await fixedPoint(page)
    })
  }

  test("flare: a node lit from outside a frame blooms, and fades over its 3.2 s awake", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    await wakesBy(page, "flare", () => page.evaluate((i) => { setTimeout(() => (window as any).__neural.flare(i), 50) }, o!.idx))
    const d1 = (await stats(page)).drawn
    await page.waitForTimeout(1500)
    const s2 = await stats(page)
    expect(s2.asleep, "awake while the light fades").toBe(false)
    expect(s2.drawn - d1, "frames drawn through the fade").toBeGreaterThan(10)
    await asleep(page, 10_000)
    await fixedPoint(page)
  })

  test("camera: a flight started outside any frame runs to its end, and its last fraction of a pixel keeps no frame going", async ({ page }) => {
    await boot(page)
    // every frame's camera move, in screen px, read from what the frame left (`cam`), not from the springs
    await page.evaluate(() => {
      const a = (window as any).__neural, ff = a._frameFn; let p: number[] | null = null
      a.__camMoves = []
      a._frameFn = (ms: number) => {
        ff(ms)
        const c = [a.cam.cx, a.cam.cy, a.cam.vw]
        if (p) a.__camMoves.push((Math.abs(c[0] - p[0]) + Math.abs(c[1] - p[1])) * a.W / c[2] + Math.abs(Math.log(c[2] / p[2])) * a.W)
        p = c
      }
    })
    // three far places framed from a timer, as a fetch's answer would (`frameNodes` takes the camera's lease)
    await wakesBy(page, "camera", () => page.evaluate(() => {
      setTimeout(() => { const a = (window as any).__neural, far = a.nodes.filter((n: any) => a.rsAllowsIdx(n.idx)).slice(-3).map((n: any) => n.idx); a.frameNodes(far) }, 50)
    }))
    await asleep(page, 20_000)
    const moves: number[] = await page.evaluate(() => (window as any).__neural.__camMoves)
    expect(moves.reduce((s, m) => s + m, 0), "premise: the camera flew").toBeGreaterThan(50)
    // the last frame that moved the camera by a twentieth of a pixel or more: after it, the map sleeps within a few frames
    // (the springs reach NG_CAM_REST_PX, then NG_SLEEP_CALM calm frames), where an exact spring left alone runs for hundreds
    let last = -1
    moves.forEach((m, i) => { if (m >= 0.05) last = i })
    expect(moves.length - 1 - last, `frames drawn after the camera's last visible move (moves: ${moves.slice(last, last + 6).map((m) => m.toFixed(4)).join(" ")} ...)`).toBeLessThan(40)
    await fixedPoint(page)
  })

  test("travel: a pulse sent from outside any frame travels to its end, never frozen mid-flight", async ({ page }) => {
    await boot(page)
    // nothing else moves: the camera held where it is (a lease, so it does not follow the pulse's head), the boot's light long
    // faded (the map slept), no card in motion. Past the edge's 0.38 s tension only the travel can keep the map awake.
    await page.evaluate(() => (window as any).__neural.holdCamera(120))
    await asleep(page)
    const leg = await page.evaluate(() => {
      const a = (window as any).__neural, from = a.nodes[a.currentPos]
      // one leg of 2 to 4 s (`updateTravel`: its length / 175 at signal speed 1, never under 0.6 s)
      const far = (n: any) => Math.hypot(n.x - from.x, n.y - from.y)
      const to = a.nodes.find((n: any) => a.rsAllowsIdx(n.idx) && far(n) > 350 && far(n) < 700)
      return to ? { from: from.idx, to: to.idx } : null
    })
    expect(leg, "premise: a place 350 to 700 away").not.toBeNull()
    await page.evaluate(({ from, to }) => {
      const a = (window as any).__neural, out: any[] = (a.__frozen = [])
      a.__flight = 0; a.__arrived = false
      a.__probe = setInterval(() => {
        const p = a.pulse
        if (!p || p.done || a.paused) return
        a.__flight++
        if (a._zz != null && out.length < 5) out.push({ seg: p.seg, t: +p.t.toFixed(3), woke: { ...a._fr.woke } })
      }, 10)
      // a plain timer, not the app's `after` (which wakes the map itself): only `startTravel`'s own wake can set it off
      setTimeout(() => a.startTravel([from, to], () => { a.__arrived = true }), 50)
    }, leg!)
    // until it arrives or is seen frozen (a frozen pulse may never arrive: the freeze is the claim, so it is asserted first)
    await expect.poll(() => page.evaluate(() => { const a = (window as any).__neural; return a.__arrived || a.__frozen.length > 0 }), { timeout: 15_000 }).toBe(true)
    const flight = await page.evaluate(() => { const a = (window as any).__neural; clearInterval(a.__probe); return { samples: a.__flight, frozen: a.__frozen, arrived: a.__arrived } })
    expect(flight.frozen, "a pulse in flight on a sleeping map (frozen where it was drawn)").toEqual([])
    expect(flight.arrived, "the pulse arrived").toBe(true)
    expect(flight.samples, "premise: the pulse was seen in flight for over a second").toBeGreaterThan(100)
    await asleep(page, 10_000)
    await fixedPoint(page)
  })

  test("a move played runs to its end, then the map sleeps", async ({ page }) => {
    await boot(page)
    const card = page.locator("[data-tech]").first()
    await card.waitFor({ state: "visible", timeout: 30_000 })
    const box = (await card.boundingBox())!
    const beats0 = await page.evaluate(() => (window as any).__neural.beats.length)
    // THE PULSE NEVER STANDS STILL MID-FLIGHT: sampled every 10 ms from the press, a pulse in flight (`pulse`, not `done`, the
    // game not held) on a map that is asleep is a pulse frozen where it was drawn. Waiting for the move to end cannot see that:
    // a frozen pulse is revived by whatever wakes the map next (a deadline, a beat), and the move still ends: the end-only
    // version of this test killed M11 in one mutant run of two.
    await page.evaluate(() => {
      const a = (window as any).__neural, out: any[] = (a.__frozen = [])
      a.__flight = 0
      a.__probe = setInterval(() => {
        const p = a.pulse
        if (!p || p.done || a.paused) return
        a.__flight++
        if (a._zz != null && out.length < 5) out.push({ seg: p.seg, t: +p.t.toFixed(3), lastWhy: a._fr.why, woke: { ...a._fr.woke } })
      }, 10)
    })
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    // the move resolves: the next hand is dealt (or the roll ends), which only the travel's arrival sets off
    await expect.poll(() => page.evaluate((n) => (window as any).__neural.beats.slice(n).some((b: any) => b.beat === "options_dealt" || b.beat === "roll_end"), beats0),
      { message: "the move ran to its end on a map that was asleep when it was played", timeout: 30_000 }).toBe(true)
    const flight = await page.evaluate(() => { const a = (window as any).__neural; clearInterval(a.__probe); return { samples: a.__flight, frozen: a.__frozen } })
    expect(flight.samples, "premise: a pulse was seen in flight").toBeGreaterThan(20)
    expect(flight.frozen, "a pulse in flight on a sleeping map (frozen where it was drawn)").toEqual([])
    await asleep(page, 30_000)
    await staysAsleep(page, 1000)
    await fixedPoint(page)
  })
})
