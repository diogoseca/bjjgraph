import { journey } from "../dsl"
import { test, expect, type Page } from "@playwright/test"
import { pressStart, rollAtOnce } from "../front-page"

/**
 * THE OPENING COMES ONCE, AND TURNS ABOUT ITS PLACE (v1.422.0, the owner's pick of 23 Dec 2026).
 *
 * The four entrances (the front page and a place's own page, a phone and a computer) in REAL TIME, on the real content: every frame
 * from the first paint is logged in the page (`LOG`), and the log is read afterwards. The claims are about ORDER and PLACE, never
 * about how long a machine takes:
 *   ONCE    the hand, the film and the article, once seen, are seen on every later frame, stand where they first stood, and never
 *           grow fainter
 *   WHOLE   they are first seen together (a slow article comes later, alone, and moves nothing)
 *   WITH IT the hand's own ✕ is seen on no frame without its hand (until v1.425.0 it stood there first, alone)
 *   WORDS   "Loading the complete article…" is on screen in no frame
 *   TURN    from the first frame that names the place to the last, its dot stands within 2% of the screen of where it ends
 *   QUIET   from the pick until the map names the place it writes no other name (v1.424.3: the dealt moves' names in the glide were red only when one of
 *           them had the place's own name)
 *   NAMED   ...every one of those frames names it, and the camera only ever comes closer
 *   STEADY  ...and the name stands beside its dot in one layout: it never jumps (it moves only as its orbs grow)
 *   LIMIT   no wait is without an end (v1.422.0): choices that do not come leave the article and the line that says so on the screen
 *   FOCUS   a section named in the address takes the keyboard's focus with the board, unless the player has pressed something by then
 *   UNSEEN  an answer key does nothing while the board is out of sight: nothing is graded, nothing stored, and the question's clock starts
 *           once it is on the screen (with the board, until v1.435.0 put the question under the video, below the first screen)
 *   SAID    ...and the loading line, not painted, is said to a screen reader while the board is hidden
 *   LINE    the line under "Your moves" calls the win chances unavailable only once their file has failed, and then offers Retry beside it
 *   SOON    it is named with more than half of the zoom still to come (read on the last frame that does not name it yet)
 *   EARLY   the film's file is asked for before the reader is in: a film whose file comes 0.8 s after the board was laid out is left out
 *           until the next landing (D-352 S2), and asked for only once the place was seated it was so in 2 of 24 runs on a busy machine
 *   CALM    under reduced motion the camera stands at its rest on every frame that shows the map
 * and ONCE and WHOLE again with one file late: the article (6 s), the reader (3 s), and the place's question (0.5 s: a card that becomes
 * a deck after the board was laid out moved it 8 px on a phone, 4 px on a computer). A submission's own page, whose choices are one more
 * file, is held to the first test's claims at the foot of this file; and choices that come before the reader has placed anything leave the
 * page at its top (FIRST: 495 px down on a phone and 545 on a computer without it, on every run).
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
type Frame = { t: number; opening: boolean; hush: boolean; hand: Part; close: Part; film: Part; article: Part; words: boolean; cam: { cx: number; cy: number; vw: number; a: number; now: number } | null; said: { a: number; text: string; x: number; y: number }[] }

/** Runs before any script of the page: one entry a frame, what a person sees of each part and what the map's canvas wrote. */
const LOG = () => {
  const w = window as W, L: W[] = (w.__open = []), t0 = performance.now()
  let u = 0.37
  Math.random = () => (u = (u * 9301 + 0.49297) % 1)
  // THE SAME PLACE ON EVERY RUN, by the app's own rig: Back Control, bottom. The stream above gave it until v1.440.0; then the small lights of the
  // resting map drew from it too, as many as the clock had time for. They are gone (v1.440.1), and the place stays named, so that nothing else can move it. (SOON's measure is the old overview's width: where a place is framed widest,
  // Half Guard or Side Control on a computer, it reads 0.49 to 0.53 with the same two thirds of the flight to come.)
  w.__NEURAL_RIG = { "start-pos": [0.029185], role: [0.946454] }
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
    L.push({ t: Math.round(performance.now() - t0), opening: !!a?._camOpen, hush: a?._arriveLabelT != null && a.now < a._arriveLabelT, hand: a?.optionsRef?.current?.querySelector("[data-tech]") ? part(a.optionsRef.current) : null, close: part(a?._handCloseEl), film: part(a?._landFilmEl),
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
  if (path === "/") await pressStart(page)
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
  expect.soft(z.close, "premise: the hand's own ✕ is there at the end").not.toBeNull()
  expect.soft(F.filter((f) => f.close && f.close.o > (f.hand?.o ?? 0) + 0.01).map((f) => [f.t, f.close!.o, f.hand?.o ?? null]).slice(0, 4), "WITH IT: the hand's ✕ stands on no frame without its hand, or stronger than it").toEqual([])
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
    await page.goto(path, { waitUntil: "commit" }); if (path === "/") await pressStart(page)
    await expect.poll(() => first, { message: "one of the two went first", timeout: 30_000 }).not.toBe("")
    expect(first, "the film's file did not wait for the reader").toBe("film")
  })

  test("reduced motion: no flight, and the board comes once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const r = await open(page, path); let F = r.frames.filter((f) => f.cam && f.cam.a > 0.02); const z = F[F.length - 1]
    // (the front page's map stands at rest until the press, front-page-waits.spec.ts: those frames, all alike, and then the cut; none in between)
    if (path === "/") F = F.slice(F.findIndex((f) => f.cam!.vw !== F[0].cam!.vw || f.cam!.cx !== F[0].cam!.cx))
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
    // read as the hand is put in, not by a look every 50 ms: with no frame drawn the board's last resort shows it a second after it was hidden
    // (NG_CAM_OPEN_STALL_MS), 50 to 420 ms after the hand is dealt, and a look that came after it called that "seen too early" (2 of 8 runs)
    new MutationObserver((_, o) => { const h = w.__neural?.optionsRef?.current; if (h?.querySelector("[data-tech]")) { o.disconnect(); w.__dealt = getComputedStyle(h).visibility } }).observe(document, { childList: true, subtree: true })
  })
  await page.goto(PLACE, { waitUntil: "commit" })
  await page.waitForFunction(() => (window as W).__dealt, undefined, { timeout: 30_000, polling: 50 })
  expect(await page.evaluate(() => (window as W).__dealt), "the hand is not to be seen yet").toBe("hidden")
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
  test(`${name}: UNSEEN: an answer key does nothing while the board is out of sight, and counts once the question is on the screen${clocked ? "; the question's clock starts with it" : ""}`, async ({ page }) => {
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
      await page.goto(path, { waitUntil: "commit" }); if (path === "/") await pressStart(page)
      await page.waitForFunction(() => { const a = (window as W).__neural; return a?.wrapRef?.current?.dataset.ngOpen === "faint" && a._landEl && !a._landEl.hasAttribute("data-reader-pending") && a._mc?.answer && a._mc.surface === "land" }, undefined, { timeout: 30_000, polling: "raf" })
      before = await look(); await page.keyboard.press("a")
      if ((await page.evaluate(() => (window as W).__keys))[0] === "faint") break
    }
    expect(await page.evaluate(() => (window as W).__keys), "premise: the key was pressed while the board was out of sight").toEqual(["faint"])
    expect(await look(), "UNSEEN: nothing is graded and nothing is stored").toEqual({ ...before, answered: false, graded: 0 })
    await page.waitForFunction(() => { const a = (window as W).__neural; return !a._camOpen && !a.wrapRef.current.dataset.ngOpen }, undefined, { timeout: 30_000 })
    const shown = await look(); expect([shown.answered, shown.graded], "...nor once the board has come").toEqual([false, 0])
    // the board shows the map, the moves and the video's edge; the question comes on the screen by the player's scroll
    expect((await page.evaluate(() => (window as W).__clock)).filter((c: W) => c.left != null).length, "CLOCK: none before the question is seen").toBe(0)
    await journey(page).scrollTo("[data-land-mc-opt]", { what: "the question" }); await page.waitForTimeout(100)
    const clock = await page.evaluate(() => (window as W).__clock), on = clock.filter((c: W) => c.left != null)
    expect(clock.filter((c: W) => c.board === "faint").length, "premise: frames with the board out of sight").toBeGreaterThan(5)
    expect(on.filter((c: W) => c.board === "faint").length, "CLOCK: frames on which it ran unseen").toBe(0)
    // (the key was the player's first act, which is what the clock waits for beside the board; on a place's own page, read before it is
    // played, no question has a clock: `_engage`)
    if (clocked) expect(on.length && on[0].left > on[0].total - 200, `...and it starts as the question comes on the screen, whole (${JSON.stringify(on[0])})`).toBeTruthy()
    else expect(on.length, "...nor at all on a page that is read").toBe(0)
    await page.keyboard.press("a"); await expect.poll(async () => { const r = await look(); return [r.answered, r.graded, r.stored !== shown.stored] }, { message: "in sight the same key counts, and is stored" }).toEqual([true, 1, true])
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
  test("READ: choices that come while the article is being read move no line of it", async ({ page }) => {   // (v1.428.0)
    let release!: () => void; const held = new Promise<void>((r) => { release = r })
    // on a computer by somebody who has taken a question up: theirs comes open, at the head of one column (v1.435.0: the film, which did it, is over both now)
    if (size.name === "computer") await page.addInitScript(() => sessionStorage.setItem("ng-land-opted-in", "1"))
    await page.route("**/submission-details/*.json*", async (r) => { await held; await r.continue() })
    await page.goto(at + "Attacker", { waitUntil: "commit" })
    await expect(page.getByText("Loading submission choices"), "premise: the board is there without them").toBeVisible({ timeout: 30_000 })
    await page.waitForFunction(() => !(window as W).__neural._camOpen, undefined, { timeout: 15_000 })
    // scrolled as a reader scrolls; then every line on the screen, in both columns on a computer, watched on every frame
    const line = await page.evaluate(async () => {
      const w = window as W, root = w.__neural._reader.root, two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      // v1.435.0: read is an article whose head has come into the upper third of the window (it begins further down the page now)
      root.scrollTop = Math.round(w.__neural._reader.articleEl.getBoundingClientRect().top - (innerWidth < 700 ? -150 : innerHeight / 4)); for (let i = 0; i < 5; i++) await two()
      const at = (e: Element) => { const r = e.getBoundingClientRect(); return [r.top, r.left] }, from = root.getBoundingClientRect().top
      const lines = [...document.querySelectorAll(".ng-reader-article :is(p,li)")].filter((e) => (e as HTMLElement).offsetHeight && at(e)[0] >= from && at(e)[0] < innerHeight).map((e) => [e, at(e)] as const)
      w.__moved = []; const look = () => { w.__moved.push(lines.map(([e, was]) => at(e).map((v, k) => Math.round(v - was[k]))).reduce((a, b) => Math.hypot(...b) > Math.hypot(...a) ? b : a).join()); requestAnimationFrame(look) }; look()
      return { count: lines.length, columns: new Set(lines.map(([, was]) => Math.round(was[1] / 200))).size, was: root.scrollTop }
    })
    expect(line.was, "premise: the article was scrolled").toBeGreaterThan(200)
    expect(line.count, "premise: lines of it are on the screen").toBeGreaterThan(size.name === "computer" ? 5 : 1)
    if (size.name === "computer") expect(line.columns, "premise: in both columns").toBeGreaterThan(1)
    release()
    await expect(page.locator("[data-tech]").first(), "premise: the choices came").toBeAttached({ timeout: 20_000 })
    await page.waitForFunction(() => { const w = window as W, l = w.__moved; return w.__neural._reader.game.querySelector("[data-tech]") && l.length > 40 && new Set(l.slice(-30)).size === 1 }, undefined, { timeout: 20_000 })
    expect(await page.evaluate(() => [...new Set((window as W).__moved as string[])].filter((d) => d.split(",").some((v) => Math.abs(+v) > 1))), "READ: px down and across that a line stood off its place, on any frame").toEqual([])
    expect(await page.evaluate(() => (window as W).__neural._reader.root.scrollTop), "premise: they took room above it").toBeGreaterThan(line.was + 30)
  })
  // ...and who has hardly scrolled is still at the board, waiting for the hand: held there too, the line under it threw the page down by the
  // hand's own height, and the hand came in above the screen (390x691, 20 px: at -186)
  test("SEEN: choices that come after a scroll of a few pixels bring their hand onto the screen", async ({ page }) => {   // (v1.428.0)
    let release!: () => void; const held = new Promise<void>((r) => { release = r })
    await page.route("**/submission-details/*.json*", async (r) => { await held; await r.continue() })
    await page.goto(at + "Attacker", { waitUntil: "commit" })
    await expect(page.getByText("Loading submission choices"), "premise: the board is there without them").toBeVisible({ timeout: 30_000 })
    await page.waitForFunction(() => !(window as W).__neural._camOpen, undefined, { timeout: 15_000 })
    const was = await page.evaluate(async () => {
      const root = (window as W).__neural._reader.root, two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      root.scrollTop = 20; for (let i = 0; i < 5; i++) await two()
      return root.scrollTop
    })
    expect(was, "premise: scrolled by a few pixels").toBe(20)
    await expect(page.getByText("Loading submission choices"), "premise: the line that is waited for is in sight").toBeInViewport({ ratio: 1 })
    release()
    await expect(page.locator("[data-tech]").first(), "premise: the choices came").toBeAttached({ timeout: 20_000 })
    // where the hand stands on every frame, until it has stood still for thirty
    const stood = await page.evaluate(() => new Promise<number[][]>((done) => {
      const w = window as W, L: number[][] = []; const look = () => {
        const c = [...w.__neural._reader.game.querySelectorAll("[data-tech]")].map((e: Element) => e.getBoundingClientRect()).filter((r) => r.height)
        L.push(c.length ? [Math.round(Math.min(...c.map((r) => r.top))), Math.round(w.__neural._reader.root.scrollTop)] : [NaN, NaN])
        if (L.length > 40 && !isNaN(L.at(-1)![0]) && new Set(L.slice(-30).map(String)).size === 1 || L.length > 900) return done(L); requestAnimationFrame(look)
      }; look()
    }))
    const [top, scrolled] = stood.at(-1)!
    expect(top, `SEEN: the hand's first card stands at ${top}, the page scrolled to ${scrolled}`).toBeGreaterThan(0)
    expect(top, "SEEN: ...and not below the screen").toBeLessThan(size.height - 100)
    expect(scrolled, "SEEN: the page stays where the player left it").toBe(20)
  })
  // An article stands at the top of the screen until the reader has placed anything, as one does that has been scrolled up and is being
  // read. Choices that came in that moment held a line of it: the page opened 473 to 545 px down, its hand and question out of sight
  test("FIRST: choices that come before the reader has placed anything leave the page at its top, the hand in sight", async ({ page }) => {   // (v1.430.15)
    await page.addInitScript(() => {
      const w = window as W, real = w.fetch; let give!: () => void; const given = new Promise<void>((r) => { give = r })
      w.fetch = async (...a: W[]) => {
        const url = String(a[0]?.url ?? a[0]), r = await real(...a)
        if (/\/(flashcards|content)\/[0-9a-f]+\.json/.test(url)) await given   // the question and the film: either, there already, takes the article down
        if (!/\/submission-details\/[0-9a-f]+\.json/.test(url)) return r
        const body = await r.json()
        await new Promise<void>((done) => {
          const look = () => { if (w.__neural?._reader && w.__neural._waitingSubmission) { m.disconnect(); done() } }, m = new MutationObserver(look)
          m.observe(document, { childList: true, subtree: true })
        })
        w.__given = w.__neural._reader.root.style.height
        setTimeout(give, 0); return { ok: true, json: async () => body }
      }
    })
    await page.goto(at + "Attacker", { waitUntil: "commit" })
    await page.waitForFunction(() => { const a = (window as W).__neural; return a?._reader?.root.dataset.readerReady === "true" && !a._camOpen && a._reader.game.querySelector("[data-tech]") }, undefined, { timeout: 40_000 })
    expect(await page.evaluate(() => (window as W).__given), "premise: the landing waited, the reader was in, and it had placed nothing").toBe("")
    const [top, scrolled] = await page.evaluate(() => new Promise<number[]>((done) => {
      const w = window as W, L: string[] = [], look = () => {
        const r = w.__neural._reader, y = Math.min(...[...r.game.querySelectorAll("[data-tech]")].map((e: Element) => e.getBoundingClientRect()).filter((b) => b.height).map((b) => b.top))
        L.push([Math.round(y), Math.round(r.root.scrollTop)].join()); if (L.length > 40 && new Set(L.slice(-30)).size === 1 || L.length > 900) return done(L.at(-1)!.split(",").map(Number)); requestAnimationFrame(look)
      }; look()
    }))
    expect(scrolled, "FIRST: px the page has scrolled by itself").toBe(0)
    expect(top, "FIRST: the hand's first card is on the screen").toBeGreaterThan(0)
    expect(top, "FIRST: ...and not below it").toBeLessThan(size.height - 100)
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

/**
 * THE OUTLINE BEFORE THE MAP (v1.425.0). From its first paint until its app can draw, a page shows the outline of its own map, dot for
 * dot where the map will stand (source/quartz/opening.inline.ts; the dots themselves, their frame and their weight:
 * tests/opening_outline.test.mjs). Read off the screen's pixels:
 *   IN PLACE  one frame at a time, from the page without its app or its styles to the map alone: the dots are there on every one, and none takes a step
 *             while the map takes over (its first 12 frames, the late second one among them)
 *   QUIET     no words and no spinner stand in it; a screen reader is told that the graph is loading
 *   LEAVES    whatever fails (the app's script, its data, its start, a frame of its map), no outline is left over the article or the app
 *   CALM      reduced motion: the page's colour alone, and after a second the words (in high contrast too); nothing under the map
 *   BY THE CLOCK  on a slow machine the outline leaves in the same time, not in the same number of frames
 *   PLAIN     a reader without script gets the page as it was
 * RED BEFORE: all but PLAIN on v1.422.0's page, which has no outline; its late second frame brought the map 7 to 14 % closer in one step.
 * MUTANTS: rows `outline-*` of tests/artifacts/neural_app_mutants.mjs, and four by hand in the served prescript.js (named there).
 */
const SHOWN = () => /url\("([^"]+)"\)/.exec(getComputedStyle(document.body).backgroundImage)?.[1]
type Dots = { box: number[]; at: number[][] }
type Cam = { cx: number; cy: number; vw: number }
/** The outline the page shows, from its own file. */
async function outline(page: Page): Promise<Dots> {
  await page.waitForFunction(() => document.body && document.documentElement.dataset.variant === "neural", undefined, { polling: 50 })
  const url = await page.evaluate(SHOWN)
  expect(url, "premise: the page shows an outline").toBeTruthy()
  const svg = await (await page.request.get(url!)).text(); let x = 0, y = 0
  return { box: svg.match(/viewBox="([^"]+)"/)![1].split(" ").map(Number), at: [...svg.matchAll(/[Mm](-?\d+) ?(-?\d+)h0/g)].map((m) => [(x += +m[1]), (y += +m[2])]) }
}
const frameOf = (d: Dots): Cam => ({ cx: d.box[0] + d.box[2] / 2, cy: d.box[1] + d.box[3] / 2, vw: d.box[2] })
/** How far the outline's dots stand out from the ground on the screen as it is, under a camera: the middle one of those in sight. */
async function lit(page: Page, d: Dots, cam: Cam) {
  const cdp = ((page as W).__cdp ??= await page.context().newCDPSession(page))   // (not page.screenshot: it waits for frames the test holds)
  const shot = (await cdp.send("Page.captureScreenshot", { format: "png" })).data
  return page.evaluate(async ({ shot, at, cam }) => {
    const im = new Image(); im.src = "data:image/png;base64," + shot; await im.decode()
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height
    const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(im, 0, 0)
    const px = g.getImageData(0, 0, im.width, im.height).data, r = im.width / innerWidth, light = (x: number, y: number) => { const i = 4 * (y * im.width + x); return (px[i] + px[i + 1] + px[i + 2]) / 3 }
    const mid = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1], ground: number[] = []
    for (let i = 0; i < im.width * im.height; i += 97) ground.push(light(i % im.width, Math.floor(i / im.width)))
    const wrap = (window as any).__neural?.wrapRef?.current, ground0 = (e: Element) => e === wrap || e.tagName === "CANVAS" || ["ng-reader", "ng-reader-ground"].includes(e.className) || e === document.body || e === document.documentElement
    // (what lies over a dot hides it only if it can be seen itself: a board not up yet lies there at opacity 0)
    const seen = (e: Element | null) => { let o = 1; for (; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o > 0.02 }
    const bare = (x: number, y: number) => document.elementsFromPoint(x, y).every((e) => ground0(e) || !seen(e))
    const on = at.map(([x, y]) => [(x - cam.cx) * innerWidth / cam.vw + innerWidth / 2, (y - cam.cy) * innerWidth / cam.vw + innerHeight / 2])
      .filter(([x, y]) => x > 3 && y > 3 && x < innerWidth - 3 && y < innerHeight - 3 && bare(x, y))
      .map(([x, y]) => { let most = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) most = Math.max(most, light(Math.round(x * r) + i, Math.round(y * r) + j)); return most })
    const floor = mid(ground)
    return { n: on.length, on: on.length ? mid(on) - floor : 0, ground: floor }
  }, { shot, at: d.at, cam })
}
/** Every frame a page asks for is kept until `__step(ms)` runs it, `ms` later on its clock: one frame, one look. */
const STEPPED = () => {
  const w = window as W, kept = new Map<number, FrameRequestCallback>(); let id = 0, at = 0, u = 0.37
  Math.random = () => (u = (u * 9301 + 0.49297) % 1)
  w.requestAnimationFrame = (cb: FrameRequestCallback) => (kept.set(++id, cb), id)
  w.cancelAnimationFrame = (n: number) => void kept.delete(n)
  w.__step = (ms: number) => {
    at = at ? at + ms : performance.now(); const run = [...kept.values()]; kept.clear(); run.forEach((cb) => cb(at))
    const a = w.__neural; return { cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw, alpha: a.alpha, drawn: a._frameN || 0, dim: !!a._dims?.on }
  }
}
/** What the app draws of the outline, one entry a frame: a dot's width on the screen and its strength. */
const OUTLINED = () => {
  const w = window as W, P = CanvasRenderingContext2D.prototype as W, real = P.stroke; w.__outlined = []
  P.stroke = function (...a: W[]) { if (this === w.__neural?.ctx && this.lineCap === "round" && this.lineWidth === 18) w.__outlined.push({ px: 18 * this.getTransform().a / devicePixelRatio, a: +/([\d.]+)\)$/.exec(String(this.strokeStyle))![1] }); return real.apply(this, a) }
}
const GRAPH = /\/static\/neural\/(app\/)?graph-data[^/]*\.json/, APP = "**/static/neural/app/neural.js*"
const status = (page: Page) => page.getByRole("status").filter({ hasText: "Loading the graph" })
const gate = async (page: Page, url: string | RegExp) => { let open!: () => void; const held = new Promise<void>((r) => { open = r }); await page.route(url, async (r) => { await held; await r.continue().catch(() => {}) }); return open }

for (const size of SIZES) for (const path of ["/", PLACE]) test.describe(`the outline, ${path === "/" ? "the front page" : "a place's own page"}, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })
  test("IN PLACE: from the first paint to the map alone the dots are there on every frame, and none takes a step", async ({ page }) => {
    await page.addInitScript(STEPPED); if (path === "/") await rollAtOnce(page)   // (the map at rest, which comes otherwise: front-page-waits.spec.ts)
    const sheet = await gate(page, "**/static/neural/app/neural.css*"), app = await gate(page, APP), graph = await gate(page, GRAPH)
    await page.goto(path, { waitUntil: "commit" })
    const d = await outline(page), own = frameOf(d)
    await expect.poll(async () => (await lit(page, d, own)).on, { message: "the dots stand out from the page's colour before the app's script is in", timeout: 20_000 }).toBeGreaterThan(30)
    const first = await lit(page, d, own)
    expect(first.n, "premise: most dots are in sight").toBeGreaterThan(0.8 * d.at.length)
    sheet(); await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.includes("neural.css")), undefined, { polling: 50 })
    const styled = await lit(page, d, own)
    expect(Math.abs(styled.on - first.on) + Math.abs(styled.ground - first.ground), "the app's styles move nothing").toBeLessThan(3)
    app(); await expect(status(page), "premise: the app is there, its graph is not").toBeAttached({ timeout: 30_000 })
    expect(await status(page).evaluate((e) => [+getComputedStyle(e).opacity, e.getAnimations().length]), "QUIET: no words on the screen, and none on their way").toEqual([0, 0])
    const mounted = await lit(page, d, own)
    expect(Math.abs(mounted.on - first.on) + Math.abs(mounted.ground - first.ground), "the app comes without covering them").toBeLessThan(3)
    graph(); await page.waitForFunction(() => (window as W).__neural?._fr, undefined, { timeout: 30_000, polling: 50 })
    // the frame after the first comes late: the graph is read in, the reader asked for (0.33 s measured, here and on a phone's page)
    const looks: (Cam & { alpha: number; dim: boolean; on: number; n: number; ground: number })[] = [], close = 12
    for (const [i, ms] of [0, 340, ...Array(close - 2).fill(1000 / 60), ...Array(24).fill(50)].entries()) {
      const cam = await page.evaluate((ms) => (window as W).__step(ms), ms)
      if (i < close || i % 3 === 2) looks.push({ ...cam, ...(await lit(page, d, cam)) })   // (every frame of the hand-over, then one in three)
    }
    const W = size.width, H = size.height, at = (c: Cam, p: number[]) => [(p[0] - c.cx) * W / c.vw + W / 2, (p[1] - c.cy) * W / c.vw + H / 2]
    const step = looks.slice(1).map((c, i) => Math.max(...d.at.map((p) => { const a = at(looks[i], p), b = at(c, p); return a[0] < 0 || a[0] > W || a[1] < 0 || a[1] > H ? 0 : Math.hypot(a[0] - b[0], a[1] - b[1]) / W })))
    console.log(`outline ${first.on.toFixed()} on ${first.ground.toFixed()}; then (alpha, light, dots in sight, step %): ` + looks.map((l, i) => `${l.alpha.toFixed(2)} ${l.on.toFixed()} ${l.n} ${i ? (100 * step[i - 1]).toFixed(1) : "-"}`).join(" | "))
    expect(looks.at(-1)!.alpha, "premise: followed until the map stands alone").toBe(1)
    const start = Math.max(...d.at.map((p) => { const a = at(own, p), b = at(looks[0], p); return Math.hypot(a[0] - b[0], a[1] - b[1]) }))
    expect(start, "IN PLACE: the map's first frame stands where the outline stood (px)").toBeLessThan(1)
    expect(Math.abs(looks[0].on - mounted.on), `...and as bright (${mounted.on.toFixed()} then ${looks[0].on.toFixed()})`).toBeLessThan(0.15 * mounted.on)
    expect(looks[0].ground, "...on the same colour").toBe(mounted.ground)
    expect(Math.min(...looks.map((l) => l.ground)), "...which no later frame loses (the map's own lines only make it lighter)").toBe(mounted.ground)
    expect.soft(step.slice(0, close - 1).filter((s) => s > 0.015), "IN PLACE: no dot takes a step from one frame to the next (share of the width)").toEqual([])
    // (from 1.15 px a unit on a pair's two orbs part, and the place between them is dark: the map's own look, `kLOD`)
    const wide = looks.filter((l) => W / l.vw < 1.15); expect(wide.length, "premise: most frames show the pairs as one orb").toBeGreaterThan(15)
    // (on the last stretch, a place under it, the rest of the map steps back to a hint: v1.439.0, place-view.spec.ts. Weaker then, and there)
    const least = (l: { dim: boolean }) => (l.dim ? 0.1 : 0.75) * mounted.on
    expect(wide.filter((l) => !l.dim).length, "premise: frames before that").toBeGreaterThan(8)
    expect.soft(wide.filter((l) => l.on < least(l)).map((l) => [l.alpha, l.dim, Math.round(l.on)]), "IN PLACE: no frame without them").toEqual([])
  })
})

// A SLOW MACHINE. The outline leaves by the clock, as the map comes closer, not by the number of frames: at 5 a second it stood for 2.8 s, its
// dots grown to pale discs of 46 px on a phone and 75 on a computer (tests/camera_opening.test.mjs has the same without a browser)
for (const size of SIZES) for (const path of ["/", PLACE]) for (const fps of [10, 5]) test.describe(`${path === "/" ? "the front page" : "a place's own page"}, ${size.name}, ${fps} frames a second`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })
  test("BY THE CLOCK: the outline is gone in 1.5 s, never wider and stronger than on the map's first frame, and none is left when the camera lands", async ({ page }) => {
    await page.addInitScript(STEPPED); await page.addInitScript(OUTLINED); if (path === "/") await rollAtOnce(page)
    await page.goto(path, { waitUntil: "commit" })
    await page.waitForFunction(() => (window as W).__neural?._fr, undefined, { timeout: 30_000, polling: 50 })
    const seen: { t: number; px: number; a: number }[] = [], late: { t: number; px: number; a: number }[] = []; let alpha = 0, landed = 0
    for (let i = 0; i < 12 * fps && (landed < 3 || i < 3 * fps); i++) {
      const f = await page.evaluate((ms) => { const w = window as W, a = w.__neural; w.__outlined.length = 0; const c = w.__step(ms); return { alpha: c.alpha, landed: a.focusIdx >= 0 && (!a._camOpen || !!a._camOpen.landed), drew: w.__outlined[0] } }, i ? 1000 / fps : 0)
      alpha = f.alpha; if (f.landed) landed++
      if (f.drew) { seen.push({ t: i / fps, ...f.drew }); if (f.landed) late.push(seen.at(-1)!) }
      await page.waitForTimeout(1000 / fps)   // each frame lasts as long on the wall too: a landing waits for files, and 12 s of frames can be stepped through in one
    }
    expect(landed, "premise: the camera has landed").toBeGreaterThan(2)
    expect.soft(late, "BY THE CLOCK: nothing of it is left when the camera has landed").toEqual([])
    expect(alpha, "premise: the map has come up").toBe(1)
    expect(seen.length, "premise: the outline was drawn on more than one frame").toBeGreaterThan(3)
    console.log(`${fps}/s (s, px, strength): ` + seen.map((f) => `${f.t.toFixed(1)} ${f.px.toFixed(0)} ${f.a.toFixed(2)}`).join(" | "))
    expect.soft(seen.at(-1)!.t, "BY THE CLOCK: its last frame (s)").toBeLessThan(1.5)
    expect.soft(seen.filter((f) => f.px * f.a > 1.05 * seen[0].px * seen[0].a).map((f) => [f.t, Math.round(f.px), f.a]), "BY THE CLOCK: frames on which its dots weigh more than on the first (s, px, strength)").toEqual([])
  })
})

// WHATEVER FAILS. Each fails in the way named, on a place's own page; the article is the page then, as it was before the outline
for (const [what, url, answer] of [
  ["the app's script does not come", APP, null], ["the app's script is broken", APP, "throw new Error('broken')"],
  ["the graph does not come", GRAPH, null], ["the graph is broken", GRAPH, '{"nodes":7}'],
] as const) test(`LEAVES: ${what}: the article stands, without the outline`, async ({ page }) => {
  let asked = 0, fail!: () => void; const seen = new Promise<void>((r) => { fail = r })
  await page.route(url, async (r) => { asked++; await seen; await (answer == null ? r.abort() : r.fulfill({ contentType: url === APP ? "text/javascript" : "application/json", body: answer })) })
  await page.goto(PLACE, { waitUntil: "commit" })
  await outline(page); fail()
  await expect(page.locator("article").first()).toBeVisible({ timeout: 30_000 })
  expect(asked, "premise: it was asked for").toBeGreaterThan(0)
  expect(await page.evaluate(SHOWN), "no outline under the article").toBeUndefined()
})

test("LEAVES: a map whose frames fail: the app stands on its own colour, not on the outline", async ({ page }) => {
  await page.addInitScript(() => { const w = window as W, P = CanvasRenderingContext2D.prototype as W, real = P.fillRect; P.fillRect = function (...a: W[]) { if (this === w.__neural?.ctx) { w.__failed = (w.__failed || 0) + 1; throw new Error("no frame") } return real.apply(this, a) } })
  await page.goto(PLACE, { waitUntil: "commit" })
  const d = await outline(page)
  await page.waitForFunction(() => (window as W).__failed > 3, undefined, { timeout: 30_000, polling: 50 })
  const left = await lit(page, d, frameOf(d))
  expect(left.n, "premise: the dots' places are in sight").toBeGreaterThan(40)
  expect(left.on, "nothing of the outline").toBeLessThan(3)
})

test("LEAVES: an app that cannot start: the box that says so covers the outline, and Retry brings the app", async ({ page }) => {
  await page.goto(PLACE, { waitUntil: "commit" })
  await page.evaluate(() => localStorage.setItem("bjj-neural-owner:guest:progress", "{broken"))
  await page.goto(PLACE, { waitUntil: "commit" })
  const box = page.locator("#neural-progress-recovery")
  await expect(box).toBeVisible({ timeout: 30_000 })
  const d = await outline(page)
  expect((await lit(page, d, frameOf(d))).n, "none of its dots is in sight beside the box").toBe(0)
  await page.evaluate(() => localStorage.removeItem("bjj-neural-owner:guest:progress"))
  await box.getByRole("button", { name: "Retry" }).click()
  await expect(box).toHaveCount(0)
  await page.waitForFunction(() => (window as W).__neural?._fr?.drawn > 0, undefined, { timeout: 30_000 })
})

test("the outline stands again when the app comes back on the next page", async ({ page }) => {
  await page.goto(PLACE, { waitUntil: "commit" })
  await page.waitForFunction(() => (window as W).__neural?._fr?.drawn > 3 && (window as W).spaNavigate, undefined, { timeout: 30_000 })
  const before = await page.evaluate(SHOWN), graph = await gate(page, GRAPH)
  await page.evaluate(() => { (window as W).__was = (window as W).__neural; void (window as W).spaNavigate(new URL("/Positions/Side-Control", location.href)) })
  await page.waitForFunction(() => (window as W).__neural && (window as W).__neural !== (window as W).__was, undefined, { timeout: 30_000 })
  expect(await page.evaluate(SHOWN)).toBe(before)
  await expect(status(page), "premise: the graph is on its way once more").toBeAttached()
  const d = await outline(page)
  await expect.poll(async () => (await lit(page, d, frameOf(d))).on, "and its dots are in sight").toBeGreaterThan(30)
  graph(); await page.waitForFunction(() => (window as W).__neural?._fr?.drawn > 0, undefined, { timeout: 30_000 })
})

/** The words that say so: nobody is left before a page with nothing to see on it, and a fast one shows none (a spinner turned there until v1.425.0). */
async function words(page: Page) {
  const w = await status(page).evaluate((e) => {
    const A = e.getAnimations({ subtree: true }), at = (ms: number) => { A.forEach((x) => { x.pause(); x.currentTime = ms }); return +getComputedStyle(e).opacity }
    const shown = [0, 900, 1100, 9000].map(at), r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect()
    return { shown, parts: e.childElementCount, middle: [b.left + b.width / 2 - innerWidth / 2, b.top + b.height / 2 - innerHeight / 2].map((v) => Math.abs(Math.round(v))) }
  })
  expect(w.shown, "WORDS: not at once; after a second they stand, at full strength").toEqual([0, 0, 1, 1])
  expect(w.parts, "...nothing turns beside them").toBe(0)
  expect(Math.max(...w.middle), "...in the middle of the screen (px off)").toBeLessThan(3)
}
test("high contrast: the outline is faint dots on white there, so after a second the words say that the graph is loading", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" })
  const graph = await gate(page, GRAPH)
  await page.goto("/", { waitUntil: "commit" })
  await expect(status(page)).toBeAttached({ timeout: 30_000 })
  await words(page); graph()
  await expect(status(page), "...and they are gone with the map").toHaveCount(0, { timeout: 30_000 })
})

test("CALM: reduced motion: the page's colour alone, then, after a second, the words that the graph is loading; no picture under the map", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.addInitScript(STEPPED); await page.addInitScript(OUTLINED)
  const graph = await gate(page, GRAPH)
  await page.goto("/", { waitUntil: "commit" })
  await expect(status(page)).toBeAttached({ timeout: 30_000 })
  expect(await page.evaluate(() => { const s = getComputedStyle(document.body); return [s.backgroundImage, s.backgroundColor] })).toEqual(["none", "rgb(26, 26, 46)"])
  await words(page)
  graph(); await page.waitForFunction(() => (window as W).__neural?._fr, undefined, { timeout: 30_000, polling: 50 })
  for (let i = 0; i < 12; i++) await page.evaluate(() => (window as W).__step(50))
  expect(await page.evaluate(() => (window as W).__outlined.length), "the app draws no outline either").toBe(0)
  await expect(status(page), "...and the words are gone").toHaveCount(0)
})

test.describe("without script", () => {
  test.use({ javaScriptEnabled: false })
  for (const path of ["/", PLACE]) test(`PLAIN: ${path}: the page is its article, on its own colour`, async ({ page }) => {
    await page.goto(path)
    await expect(page.locator("article").first()).toBeVisible()
    expect(await page.content(), "nothing of the outline in the page a crawler reads").not.toContain("static/opening")
  })
})
