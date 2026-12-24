import { test, expect, type Page } from "@playwright/test"

/**
 * THE OPENING COMES ONCE, AND TURNS ABOUT ITS PLACE (v1.422.0, the owner's pick of 23 Dec 2026).
 *
 * The four entrances (the front page and a place's own page, a phone and a computer) in REAL TIME, on the real content: every frame
 * from the first paint is logged in the page (`LOG`), and the log is read afterwards. The claims are about ORDER and PLACE, never
 * about how long a machine takes:
 *   ONCE    the hand, the film and the article, once seen, are seen on every later frame, stand where they first stood, and never
 *           grow fainter
 *   WHOLE   they are first seen together (a slow article comes later, alone, and moves nothing)
 *   WORDS   "Loading the complete article…" is on screen in no frame
 *   TURN    from the first frame that names the place to the last, its dot stands within 2% of the screen of where it ends
 *   QUIET   from the pick until the map names the place it writes no other name (v1.424.3: the dealt moves' names in the glide were red only when one of
 *           them had the place's own name)
 *   NAMED   ...every one of those frames names it, and the camera only ever comes closer
 *   STEADY  ...and the name stands beside its dot in one layout: it never jumps (it moves only as its orbs grow)
 *   LIMIT   no wait is without an end (v1.422.0): choices that do not come leave the article and the line that says so on the screen
 *   FOCUS   a section named in the address takes the keyboard's focus with the board, unless the player has pressed something by then
 *   UNSEEN  an answer key does nothing while the board is out of sight: nothing is graded, nothing stored, and the question's clock starts
 *           with the board
 *   SAID    ...and the loading line, not painted, is said to a screen reader while the board is hidden
 *   LINE    the line under "Your moves" calls the win chances unavailable only once their file has failed, and then offers Retry beside it
 *   SOON    it is named with more than half of the zoom still to come (read on the last frame that does not name it yet)
 *   EARLY   the film's file is asked for before the reader is in: a film whose file comes 0.8 s after the board was laid out is left out
 *           until the next landing (D-352 S2), and asked for only once the place was seated it was so in 2 of 24 runs on a busy machine
 *   CALM    under reduced motion the camera stands at its rest on every frame that shows the map
 * and ONCE and WHOLE again with one file late: the article (6 s), the reader (3 s), and the place's question (0.5 s: a card that becomes
 * a deck after the board was laid out moved it 8 px on a phone, 4 px on a computer). A submission's own page, whose choices are one more
 * file, is held to the first test's claims at the foot of this file.
 *
 * RED BEFORE: all 16 of the first four tests on v1.417.0's app, the slow question on both place pages, the attacker's page and the
 * hand dealt before the first frame on this change's own drafts. MUTANTS of the served bundle, each red at the claim named here (rows
 * `open-*` of tests/artifacts/neural_app_mutants.mjs): the board let in unplaced (ONCE), its question's file not waited for (ONCE), the
 * glide as long as the zoom (TURN), the moves named in the glide (QUIET), the place named at its end (SOON), the film's file asked late
 * (EARLY), reduced motion ignored (CALM), a submission's second step ending the opening; by hand in
 * reader.js, the loading line drawn (WORDS); by hand in neural.js, a focus taken whoever holds it (FOCUS), and rows too: an answer taken unseen
 * (UNSEEN), the focus not asked for again (FOCUS). LIMIT, FOCUS, SAID, LINE and UNSEEN were red on this change's first heads.
 * NOT HELD HERE: the article not waited for (in this suite it is in before the board is placed) and a failed reader waited for, both red
 * in tests/camera_opening.test.mjs; the label's layout switched in flight (4 to 10 px, inside STEADY's 12, which a busy machine's frames
 * need).
 */

type W = any
const SIZES = [{ name: "phone", width: 390, height: 691, touch: true }, { name: "computer", width: 1440, height: 900, touch: false }] as const
const PLACE = "/Positions/Mount/Top"

type Part = { o: number; x: number; y: number } | null
type Frame = { t: number; opening: boolean; hush: boolean; hand: Part; film: Part; article: Part; words: boolean; cam: { cx: number; cy: number; vw: number; a: number; now: number } | null; said: { a: number; text: string; x: number; y: number }[] }

/** Runs before any script of the page: one entry a frame, what a person sees of each part and what the map's canvas wrote. */
const LOG = () => {
  const w = window as W, L: W[] = (w.__open = []), t0 = performance.now()
  let u = 0.37
  Math.random = () => (u = (u * 9301 + 0.49297) % 1)   // the same place on every run
  const said: W[] = [], P = CanvasRenderingContext2D.prototype as W, orig = P.fillText
  P.fillText = function (t: string, x: number, y: number) { const c = String(this.fillStyle), m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(c); said.push({ text: String(t), a: m ? +m[1] : 1, x, y }); return orig.apply(this, arguments as W) }
  const part = (el: HTMLElement | null | undefined, laid = false) => {
    if (!el || !el.isConnected || !el.offsetHeight || getComputedStyle(el).visibility !== "visible") return null
    let o = 1; for (let q: HTMLElement | null = el; q; q = q.parentElement) o *= parseFloat(getComputedStyle(q).opacity)
    const r = el.getBoundingClientRect()
    return o > 0.02 && (laid || r.top < innerHeight && r.bottom > 0) ? { o: Math.round(o * 1000) / 1000, x: Math.round(r.left * 10) / 10, y: Math.round(r.top * 10) / 10 } : null
  }
  const look = () => {
    const a = w.__neural, art = a?._reader?.articleEl as HTMLElement | undefined, ready = a?._reader?.root?.dataset.readerReady === "true"
    const line = art?.querySelector("[role=status]") as HTMLElement | null
    L.push({ t: Math.round(performance.now() - t0), opening: !!a?._camOpen, hush: a?._arriveLabelT != null && a.now < a._arriveLabelT, hand: a?.optionsRef?.current?.querySelector("[data-tech]") ? part(a.optionsRef.current) : null, film: part(a?._landFilmEl),
      // the article's first part, wherever it is laid: on a phone it starts under the fold
      article: ready ? part([...art!.querySelectorAll("h2,h3,p")].find((e) => (e as HTMLElement).offsetHeight) as HTMLElement, true) : null, words: !!line && !!part(line, true),
      cam: a?.cam && a._fr?.drawn ? { cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw, a: a.alpha, now: a.now } : null, said: said.splice(0) })
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

type Hold = { article?: number; reader?: number; deck?: number; choices?: number }
/** The page opened and logged to its rest: the hand, the film and the article up, and nothing moving for 40 frames. */
async function open(page: Page, path: string, hold: Hold = {}) {
  await page.addInitScript(LOG)
  await page.route((u) => u.hostname !== "localhost", (r) => (r.request().resourceType() === "stylesheet" ? r.fulfill({ contentType: "text/css", body: "" }) : r.abort()))
  const late = (ms: number) => new Promise((r) => setTimeout(r, ms))
  if (hold.reader) await page.route("**/static/neural/app/reader.js*", async (r) => { await late(hold.reader!); await r.continue() })
  if (hold.deck) await page.route(/\/flashcards\/[0-9a-f]+\.json/, async (r) => { await late(hold.deck!); await r.continue() })
  if (hold.choices) await page.route("**/submission-details/*.json*", async (r) => { await late(hold.choices!); await r.continue() })
  if (hold.article) await page.route(/\/(Positions|Transitions|Submissions)\/[^.]*$/, async (r) => { if (r.request().resourceType() !== "document") await late(hold.article!); await r.continue() })
  await page.goto(path, { waitUntil: "commit" })
  await page.waitForFunction(() => {
    const L = (window as W).__open as W[], z = L[L.length - 1], a = (window as W).__neural
    const same = (f: W) => f.cam && f.cam.vw === z.cam.vw && f.cam.cy === z.cam.cy && JSON.stringify([f.hand, f.film, f.article]) === JSON.stringify([z.hand, z.film, z.article])
    return L.length > 80 && z.hand && z.film && z.article && !a._camOpen && L.slice(-40).every(same)
  }, undefined, { timeout: 60_000 })
  return page.evaluate(() => {
    const a = (window as W).__neural, n = a.nodes[a.focusIdx], q = a.pairMid(n)
    return { frames: (window as W).__open as Frame[], W: a.W as number, H: a.H as number, q: { x: q.x as number, y: q.y as number }, name: a.graphName(n) as string, over: a.graphW * 2.3 as number }
  })
}
type Run = Awaited<ReturnType<typeof open>>
const PARTS = ["hand", "film", "article"] as const

/** ONCE, WHOLE and WORDS over one run; `later`: the article may come after the other two. */
function comesOnce(r: Run, later = false) {
  const F = r.frames, z = F[F.length - 1], first: Record<string, number> = {}
  expect(F.length, "premise: frames were logged").toBeGreaterThan(80)
  for (const k of PARTS) {
    const i = (first[k] = F.findIndex((f) => f[k])), seen = F.slice(i)
    expect.soft(i, `premise: the ${k} was not there on the first frame, and came`).toBeGreaterThan(0)
    expect.soft(seen.filter((f) => !f[k]).map((f) => f.t), `ONCE: the ${k}, once seen (at ${F[i].t} ms), is gone on no later frame`).toEqual([])
    expect.soft(seen.filter((f) => f[k] && Math.hypot(f[k]!.x - z[k]!.x, f[k]!.y - z[k]!.y) > 1).map((f) => [f.t, f[k]!.x, f[k]!.y]).slice(0, 4), `ONCE: the ${k} stands where it ends (${z[k]!.x}, ${z[k]!.y}) from its first frame`).toEqual([])
    expect.soft(seen.filter((f, n) => n && f[k] && seen[n - 1][k] && f[k]!.o < seen[n - 1][k]!.o - 0.01).map((f) => f.t), `ONCE: the ${k} never grows fainter`).toEqual([])
  }
  console.log("around the board (ms, hand, film, article): " + F.slice(first.hand - 2, first.hand + 5).map((f) => [f.t, ...PARTS.map((k) => f[k]?.o ?? "-")].join(" ")).join(" | "))
  expect.soft(Math.abs(first.hand - first.film), "WHOLE: the hand and the film are first seen together").toBeLessThanOrEqual(1)
  if (later) expect.soft(first.article, "premise: the article is the late one").toBeGreaterThan(first.hand + 5)
  else expect.soft(Math.abs(first.hand - first.article), "WHOLE: ...and so is the article").toBeLessThanOrEqual(1)
  expect.soft(F.filter((f) => f.words).map((f) => f.t).slice(0, 4), "WORDS: the loading line is on screen in no frame").toEqual([])
  return first
}
/** TURN, NAMED and SOON over one run. */
function turns(r: Run) {
  const F = r.frames.filter((f) => f.cam), z = F[F.length - 1]
  const at = (f: Frame) => ({ x: (r.q.x - f.cam!.cx) * r.W / f.cam!.vw + r.W / 2, y: (r.q.y - f.cam!.cy) * r.W / f.cam!.vw + r.H / 2 }), end = at(z)
  const names = (f: Frame) => f.said.some((s) => s.text === r.name && s.a > 0.05)
  const i = F.findIndex(names)
  expect(i, "premise: the map names the place, and not on its first frame").toBeGreaterThan(0)
  // (read on the app's own moment, not on the name's first visible frame: the name fades in, its neighbours are there at once)
  const hush = F.filter((f) => f.hush)
  expect(hush.length, "premise: the map was drawn between the pick and the moment it names the place").toBeGreaterThan(0)
  expect.soft(hush.flatMap((f) => f.said.map((s) => `${f.t} ${s.text}`)).slice(0, 4), "QUIET: until the map names the place it writes no other name").toEqual([])
  const lit = F.slice(i).filter((f) => f.said.length)   // (a frame the sleeping map did not draw wrote nothing)
  const off = lit.map((f) => ({ t: f.t, x: Math.round(at(f).x - end.x), y: Math.round(at(f).y - end.y) })).filter((d) => Math.abs(d.x) > 0.02 * r.W || Math.abs(d.y) > 0.02 * r.H)
  expect.soft(off.slice(0, 4), `TURN: from its first named frame the dot stands within 2% of where it ends (${Math.round(end.x)}, ${Math.round(end.y)})`).toEqual([])
  expect.soft(lit.filter((f) => !names(f)).map((f) => f.t), "NAMED: every later frame names it").toEqual([])
  expect.soft(lit.filter((f, n) => n && f.cam!.vw > lit[n - 1].cam!.vw * 1.001).map((f) => f.t), "NAMED: the camera only comes closer").toEqual([])
  expect.soft(Math.log(F[i - 1].cam!.vw / z.cam!.vw) / Math.log(r.over / z.cam!.vw), "SOON: named with more than half of the zoom to come").toBeGreaterThan(0.5)
  const place = lit.map((f) => f.said.find((s) => s.text === r.name && s.a > 0.05)!).filter(Boolean)
  const jump = place.map((s, n) => (n ? Math.hypot(s.x - place[n - 1].x, s.y - place[n - 1].y) : 0))
  console.log("around the naming (ms, app clock, width, texts): " + F.slice(Math.max(0, i - 5), i + 3).map((f) => `${f.t} ${f.cam!.now.toFixed(2)} ${Math.round(f.cam!.vw)} ${f.said.length}`).join(" | "))
  console.log(`name from ${place[0].x.toFixed(0)},${place[0].y.toFixed(0)} to ${place.at(-1)!.x.toFixed(0)},${place.at(-1)!.y.toFixed(0)}, largest step ${Math.max(...jump).toFixed(1)}, dot ${Math.round(end.x)},${Math.round(end.y)}`)
  expect.soft(Math.max(...jump), "STEADY: the name never jumps").toBeLessThan(12)
}

for (const size of SIZES) for (const path of ["/", PLACE]) test.describe(`${path === "/" ? "the front page" : "a place's own page"}, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })

  test("the hand, the film and the article come once, whole, at their place, and the zoom turns about the named place", async ({ page }) => {
    const r = await open(page, path)
    comesOnce(r); turns(r)
  })

  test("a slow article: the board comes without it and without words, and the article moves nothing when it lands", async ({ page }) => {
    const r = await open(page, path, { article: 6000 })
    comesOnce(r, true); turns(r)
  })

  test("a slow reader: the hand waits for the one who places it, and comes once", async ({ page }) => {
    const r = await open(page, path, { reader: 3000 })
    comesOnce(r)
  })

  test("a slow question: its file comes after the hand was placed, and the board waits for it", async ({ page }) => {
    const r = await open(page, path, { deck: 500 })   // (inside the board's bound of 0.8 s, with room for a busy machine)
    comesOnce(r)
  })

  test("EARLY: the film's file is asked for before the reader is in", async ({ page }) => {
    let asked!: () => void, first = ""; const film = new Promise<void>((r) => { asked = r })
    await page.addInitScript(LOG)
    page.on("request", (r) => { if (/\/content\/[0-9a-f]+\.json/.test(r.url())) { first ||= "film"; asked() } })
    await page.route(/\/app\/reader\.js/, async (route) => { await Promise.race([film, new Promise((r) => setTimeout(r, 6000))]); first ||= "reader"; await route.continue() })
    await page.goto(path, { waitUntil: "commit" })
    await expect.poll(() => first, { message: "one of the two went first", timeout: 30_000 }).not.toBe("")
    expect(first, "the film's file did not wait for the reader").toBe("film")
  })

  test("reduced motion: no flight, and the board comes once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const r = await open(page, path), F = r.frames.filter((f) => f.cam && f.cam.a > 0.02), z = F[F.length - 1]
    comesOnce(r)
    expect(F.length, "premise: the map was seen").toBeGreaterThan(40)
    expect(F.filter((f) => Math.abs(f.cam!.vw / z.cam!.vw - 1) > 0.001 || Math.hypot(f.cam!.cx - z.cam!.cx, f.cam!.cy - z.cam!.cy) > 0.002 * z.cam!.vw).map((f) => [f.t, Math.round(f.cam!.vw)]).slice(0, 4), "CALM: the camera stands at its rest on every frame that shows the map").toEqual([])
  })
})

test("a place's own page: a hand dealt before the app's first frame is out of sight from the start", async ({ page }) => {
  // every frame is kept back until the reader has seated the place, as on a machine too busy to draw
  await page.addInitScript(() => {
    const w = window as any, real = w.requestAnimationFrame.bind(w), kept: FrameRequestCallback[] = []; let go = false
    w.requestAnimationFrame = (cb: FrameRequestCallback) => (go ? real(cb) : (kept.push(cb), 0))
    w.__letGo = () => { go = true; kept.splice(0).forEach((cb) => real(cb)) }
  })
  await page.goto(PLACE, { waitUntil: "commit" })
  await page.waitForFunction(() => (window as W).__neural?.optionsRef?.current?.querySelector("[data-tech]"), undefined, { timeout: 30_000, polling: 50 })
  expect(await page.evaluate(() => getComputedStyle((window as W).__neural.optionsRef.current).visibility), "the hand is not to be seen yet").toBe("hidden")
  await page.evaluate(() => (window as W).__letGo())
  await expect.poll(() => page.evaluate(() => getComputedStyle((window as W).__neural.optionsRef.current).visibility), { message: "...and comes with its board", timeout: 20_000 }).toBe("visible")
})

test("an address with a section: its heading takes the keyboard's focus when the board comes, and the loading line is said while it is hidden", async ({ page }) => {
  await page.route(/\/Positions\/[^.]*$/, async (r) => { if (r.request().resourceType() !== "document") await new Promise((d) => setTimeout(d, 1200)); await r.continue() })
  await page.goto(PLACE + "#key-offensive-principles", { waitUntil: "commit" })
  // (by role: what a screen reader can reach, so not what is hidden with the board)
  await expect(page.locator("[data-ng-open=faint]").getByRole("status").filter({ hasText: "Loading the complete article" }), "SAID: the line is there for a screen reader while the board is hidden").toHaveCount(1, { timeout: 30_000 })
  await page.waitForFunction(() => { const a = (window as W).__neural; return a?._reader?.root.dataset.readerReady === "true" && !a._camOpen }, undefined, { timeout: 30_000 })
  await expect(page.getByRole("status").filter({ hasText: "Loading the complete article" }), "...and gone once the article is in").toHaveCount(0)
  expect(await page.evaluate(() => { const f = document.activeElement as HTMLElement; return [f.closest(".ng-section-card")?.querySelector("[data-source-id=key-offensive-principles]") != null, f.checkVisibility()] }), "FOCUS: the section named in the address has it").toEqual([true, true])
})

// AN ANSWER TO A QUESTION NOBODY HAS SEEN. In a tab where one question was taken up the next comes open with its hand, so on a reload it lay
// ready behind a board still out of sight, and an A pressed there graded it and stored the miss (this change's own: v1.417.0 held the card back until it showed)
for (const [name, path, clocked] of [["the front page", "/", true], ["a place's own page", PLACE, false]] as const)
  test(`${name}: UNSEEN: an answer key does nothing while the board is out of sight, and counts on the board${clocked ? "; the question's clock starts with it" : ""}`, async ({ page }) => {
    // the article late, so that the board waits its 0.8 s for it
    await page.route(/\/Positions\/[^.]*$/, async (r) => { if (r.request().resourceType() !== "document") await new Promise((d) => setTimeout(d, 2500)); await r.continue().catch(() => {}) })
    await page.addInitScript(() => {
      const w = window as W; sessionStorage.setItem("ng-land-opted-in", "1"); let u = 0.37; Math.random = () => (u = (u * 9301 + 0.49297) % 1)
      const board = () => w.__neural?.wrapRef?.current?.dataset.ngOpen ?? "shown", keys: string[] = (w.__keys = []), clock: W[] = (w.__clock = [])
      addEventListener("keydown", () => keys.push(board()), true)
      const tick = () => { const d = w.__neural?._decision; if (d) clock.push({ board: board(), left: d.remaining, total: d.total }); requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })
    const look = () => page.evaluate(() => { const a = (window as W).__neural; return { answered: !!a._landQ?.answered, graded: a._landResolved || 0, stored: JSON.stringify((({ stage, srs, rec, dayLog }) => ({ stage, srs, rec, dayLog }))(JSON.parse(localStorage.getItem("bjj-neural-owner:guest:progress") || "{}").blob || { stage: {}, srs: {}, rec: {}, dayLog: {} })) } })   // (what a grade writes)
    let before: W = null
    for (let i = 0; i < 4; i++) {   // (a key takes its time to arrive: on a busy machine the board may have come first)
      await page.goto(path, { waitUntil: "commit" })
      await page.waitForFunction(() => { const a = (window as W).__neural; return a?.wrapRef?.current?.dataset.ngOpen === "faint" && a._landEl && !a._landEl.hasAttribute("data-reader-pending") && a._mc?.answer && a._mc.surface === "land" }, undefined, { timeout: 30_000, polling: "raf" })
      before = await look(); await page.keyboard.press("a")
      if ((await page.evaluate(() => (window as W).__keys))[0] === "faint") break
    }
    expect(await page.evaluate(() => (window as W).__keys), "premise: the key was pressed while the board was out of sight").toEqual(["faint"])
    expect(await look(), "UNSEEN: nothing is graded and nothing is stored").toEqual({ ...before, answered: false, graded: 0 })
    await page.waitForFunction(() => { const a = (window as W).__neural; return !a._camOpen && !a.wrapRef.current.dataset.ngOpen }, undefined, { timeout: 30_000 })
    const shown = await look(); expect([shown.answered, shown.graded], "...nor once the board has come").toEqual([false, 0])
    const clock = await page.evaluate(() => (window as W).__clock), on = clock.filter((c: W) => c.left != null)
    expect(clock.filter((c: W) => c.board === "faint").length, "premise: frames with the board out of sight").toBeGreaterThan(5)
    expect(on.filter((c: W) => c.board === "faint").length, "CLOCK: frames on which it ran unseen").toBe(0)
    // (the key was the player's first act, which is what the clock waits for beside the board; on a place's own page, read before it is
    // played, no question has a clock: `_engage`)
    if (clocked) expect(on.length && on[0].left > on[0].total - 200, `...and it starts with the board, whole (${JSON.stringify(on[0])})`).toBeTruthy()
    else expect(on.length, "...nor at all on a page that is read").toBe(0)
    await page.keyboard.press("a"); await expect.poll(async () => { const r = await look(); return [r.answered, r.graded, r.stored !== shown.stored] }, { message: "on the board the same key counts, and is stored" }).toEqual([true, 1, true])
  })

// (the test above holds the article back, so the board is out before it and the heading can be focused as it is read in, asked again or not: green
// without the second ask. With the article in first, the heading was hidden when it was asked for)
test("an address with a section, its article in before the board: its heading takes the keyboard's focus as the board shows", async ({ page }) => {
  await page.addInitScript(() => { const w = window as W; w.__at = []; const tick = () => { const a = w.__neural; if (a?._reader) w.__at.push([a.wrapRef.current.dataset.ngOpen ?? "shown", a._reader.root.dataset.readerReady === "true", document.activeElement === document.body]); requestAnimationFrame(tick) }; requestAnimationFrame(tick) })
  await page.goto(PLACE + "#key-offensive-principles", { waitUntil: "commit" })
  await page.waitForFunction(() => { const a = (window as W).__neural; return a?._reader?.root.dataset.readerReady === "true" && !a._camOpen }, undefined, { timeout: 30_000 })
  const at = await page.evaluate(() => (window as W).__at)
  expect(at.some((f: W) => f[0] === "faint" && f[1] && f[2]), "premise: the article was in while the board was out of sight, and nothing had the focus").toBe(true)
  expect(await page.evaluate(() => { const f = document.activeElement as HTMLElement; return [f.closest(".ng-section-card")?.querySelector("[data-source-id=key-offensive-principles]") != null, f.checkVisibility()] }), "FOCUS: the section named in the address has it").toEqual([true, true])
})

// THE LINE UNDER "YOUR MOVES" is painted with the hand, out of sight. It once said "Win chance unavailable", with no Retry, of a file nobody
// had asked for yet. The file is asked for with the graph now, so by the time the board shows it has come or failed (hand-sorted.spec.ts
// has it come late); what is held here is a file that failed: one text, with Retry, while decks go on landing.
for (const size of SIZES) test.describe(`a place's own page, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })
  test("LINE: the win chances are called unavailable only once they are, and then Retry stands beside it", async ({ page }) => {
    await page.route(/\/app\/hand-odds\.js(?:\?|$)/, (r) => r.abort("failed"))
    await page.addInitScript(() => {
      const L: string[] = ((window as W).__line = []); let n = 0, t0 = 0
      const tick = () => {
        const a = (window as W).__neural, title = document.querySelector('[data-choice-group="you"] > div'), said = title?.querySelector("[data-choice-value-status]"), press = title?.querySelector<HTMLElement>("[data-choice-value-press]")
        if (a?._optionCards?.length && n < 14) { t0 ||= performance.now(); if (performance.now() - t0 > n * 200) { n++; a._residencyChanged() } }   // a deck lands every 0.2 s, for 2.8 s from the deal
        const now = said && press && getComputedStyle(said).visibility === "visible" ? said.textContent + (press.style.display === "none" ? "" : " · " + press.getAttribute("aria-label")) : ""
        if (now && now !== L.at(-1)) L.push(now)
        requestAnimationFrame(tick)
      }; tick()
    })
    await page.goto(PLACE, { waitUntil: "commit" })
    await expect.poll(() => page.evaluate(() => (window as W).__line.at(-1)), { message: "LINE: it ends with Retry", timeout: 20_000 }).toBe("Win chance unavailable · Retry win chances")
    expect(await page.evaluate(() => (window as W).__line), "LINE: every text it has shown").toEqual(["Win chance unavailable · Retry win chances"])
  })
})

// A SUBMISSION'S PAGE HAS ONE FILE MORE, its choices. They are asked for with the page, so that its landing need not wait for them.
// Where they come late the landing goes on once they are in, and that second step is still the page's own arrival (`_ownSeat`,
// enterLand): taken for another's, it ended the opening half way
for (const size of SIZES) test.describe(`a submission's own page, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })
  const at = "/Submissions/Triangle-Choke/from-Triangle-Control/"
  for (const seat of ["Attacker", "Defender"]) test(`${seat}: the hand, the film and the article come once, whole, at their place, and the zoom turns about the named place`, async ({ page }) => {
    const r = await open(page, at + seat)
    comesOnce(r); turns(r)
  })
  test("late choices: the opening goes on until they are in, and the board comes once with them", async ({ page }) => {
    // held 1.5 s: well inside the board's own limit (2.4 s after the reader is in; at 2.5 s a busy machine reached the limit first)
    const r = await open(page, at + "Attacker", { choices: 1500 }), i = r.frames.findIndex((f) => f.hand)
    comesOnce(r)   // (not `turns`: on a computer the name steps 14 px once, as the choices come and the place is seated)
    expect(r.frames[i].opening, "the opening is still on when its hand is first seen").toBe(true)
  })
  test("choices that do not come: the article and the line that says what is missing show all the same, and a key pressed meanwhile keeps the focus; then the hand comes", async ({ page }) => {
    let release!: () => void; const held = new Promise<void>((r) => { release = r })
    await page.route("**/submission-details/*.json*", async (r) => { await held; await r.continue() })
    await page.goto(at + "Attacker#key-attacking-principles", { waitUntil: "commit" })
    await page.waitForFunction(() => (window as W).__neural?._reader?.root.dataset.readerReady === "true", undefined, { timeout: 30_000, polling: 50 })
    expect(await page.evaluate(() => document.querySelector("[data-ng-open]")?.getAttribute("data-ng-open")), "premise: the article is in, and the board still hidden").toBe("faint")
    await page.keyboard.press("Tab")
    const own = await page.evaluateHandle(() => document.activeElement)
    await expect(page.getByText("Loading submission choices"), "LIMIT: the board comes without them").toBeVisible({ timeout: 15_000 })
    await expect(page.locator(".ng-reader article :is(h2,h3,p)").filter({ visible: true }).first()).toBeAttached()
    await page.waitForFunction(() => !(window as W).__neural._camOpen, undefined, { timeout: 15_000 })
    expect(await page.evaluate((e) => document.activeElement === e, own), "FOCUS: not taken from a player who has pressed a key").toBe(true)
    release()
    await expect(page.locator("[data-tech]").first(), "...and the hand is there once they are in").toBeVisible({ timeout: 20_000 })
  })
  test("EARLY: the choices are asked for before the reader is in", async ({ page }) => {
    let asked!: () => void, first = ""; const choices = new Promise<void>((r) => { asked = r })
    page.on("request", (r) => { if (/\/submission-details\/[0-9a-f]+\.json/.test(r.url())) { first ||= "choices"; asked() } })
    await page.route(/\/app\/reader\.js/, async (route) => { await Promise.race([choices, new Promise((r) => setTimeout(r, 6000))]); first ||= "reader"; await route.continue() })
    await page.goto(at + "Attacker", { waitUntil: "commit" })
    await expect.poll(() => first, { message: "one of the two went first", timeout: 30_000 }).not.toBe("")
    expect(first, "the choices did not wait for the reader").toBe("choices")
  })
})
