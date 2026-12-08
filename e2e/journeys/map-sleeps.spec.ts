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
 * THE CLAIMS, each red under the mutant named (a mutant of the app, removing the one thing the claim is about):
 *  1. ASLEEP AT REST, AND THE SLEEPING MAP IS THE MAP: after the boot no frame is drawn for 1.5 s of real time, and a frame
 *     forced then is, pixel for pixel, the canvas that was left. A mover that forgot to say it moves would differ there: the
 *     general gate for every animation the inventory might have missed, here on the boot's own board.
 *     Mutant M0: `_frameFn` never sleeps (always asks for the next frame) → red at "no frame drawn". M13: the pulses on the
     wall clock (they move between the sleeping frame and the forced one) → red at "the sleeping map is the map". M14: a
     write of the value already there counts as a change (the reader's layout pass rewrites its parts' attributes from its
     own frame, so the map never sleeps on a desktop) → red at the boot's wait for sleep.
 *  2. A WAKE FOR EACH WAKER, each proved by what a player would see, never by the counter alone (the counter only NAMES the
 *     waker that did it, so a waker covered twice still has a mutant that turns it red):
 *       input    a pointer resting on an orb names it (the hover label), drawn at once         M1: no input waker
 *       resize   a resized canvas is drawn again (it is blank until then)                        M2: no wake in `resize()`
 *       shown    the page shown again draws                                                       M3: no `visibilitychange` waker
 *       dom      a DOM change outside the app draws (the map reads the DOM)                       M4: no MutationObserver
 *       timer    a step on the app's own timer (`after`) is drawn                                M5: no wake in `after`'s fire
 *       beat     a gameplay beat (`fx`) from outside a frame is drawn                            M6: no wake in `fx`
 *       flare    a node lit from outside a frame blooms, and the map stays awake while it fades  M7: no wake in `flare`
 *       setting  a setting written is drawn                                                      M8: no wake in `set`
 *       knowledge  knowledge published (the gold outlines) is drawn                              M9: no wake in `_publishKnowledge`
 *       due      the hover label goes half a second after the pointer stopped, with no event     M10: no timer for `_dueT`
 *       camera   a flight started from a timer (`frameNodes`, the lease) is flown                 M15: no wake in `holdCamera`
 *  3. A MOVE PLAYED RUNS TO ITS END (the pulse travels while the camera, held by the tap, does not follow it), then the map
 *     sleeps, and the slept map is again the map.                                                 M11: no `_live("travel")`
 *  4. A LIT NODE FADES OVER ITS 3.2 S, AWAKE THROUGH IT (not frozen at its first frame).            M12: no `_live("flare")`
 *  5. THE CAMERA ARRIVES: after its last visible move (0.05 px) the map sleeps within 40 frames, and the slept frame is the
 *     map; the springs alone approach for ever (~6 s here, ~25 s on a phone at a quarter speed). M16: NG_CAM_REST_PX = 0
 * WHAT IT DOES NOT SEE: the deferred bundle landing ("runtime"), the map's paint ("paint") and a re-ingest ("data") have no
 * journey of their own (each is a one-line wake at its seam, and each also changes the DOM or comes with a beat), nor does a
 * web font landing ("font"); a CSS
 * transition's window ("css") is UNGUARDED here. Nothing a player sees changes in test mode, where the frame comparison of
 * dev's build and this one is (scratch evidence in the PR body, not a gate).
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

  test("a move played runs to its end, then the map sleeps", async ({ page }) => {
    await boot(page)
    const card = page.locator("[data-tech]").first()
    await card.waitFor({ state: "visible", timeout: 30_000 })
    const box = (await card.boundingBox())!
    const beats0 = await page.evaluate(() => (window as any).__neural.beats.length)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    // the move resolves: the next hand is dealt (or the roll ends), which only the travel's arrival sets off
    await expect.poll(() => page.evaluate((n) => (window as any).__neural.beats.slice(n).some((b: any) => b.beat === "options_dealt" || b.beat === "roll_end"), beats0),
      { message: "the move ran to its end on a map that was asleep when it was played", timeout: 30_000 }).toBe(true)
    await asleep(page, 30_000)
    await staysAsleep(page, 1000)
    await fixedPoint(page)
  })
})
