import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * A LANDING'S FILM AFTER A MOVE, in a real browser. A film whose file comes more than 0.8 s after the card is left out until the player
 * acts (D-352 S2): nothing may open over a hand that is already up. Four things made that far more common than a slow line explains:
 *  · the file was asked for at the landing, never on the way there;
 *  · a landing in the SAME place as the last one inherited its pin, so its film was held back with the file long in the browser;
 *  · a pin remembers how tall its film is, so that no taller one opens over the hand. Taken in the film's very first layout it measured the
 *    place before it was unfolded, 0px, and the next pass took the same film away for having grown (seen on a processor 4 times slower);
 *  · the reader tells a film's place by the article on show. Where the landing's own article opened after the 0.8 s (long tasks: the hold at
 *    883 ms, the article at 1,204), the film on the page since 70 ms passed for another place's as the hold began, and stayed out.
 * Which journeys ask, for which file, and which must not, over every dealt move: tests/landing_file_ahead.test.mjs.
 *
 * MUTANTS (by hand, on the served bundle): `enterLand` keeps the last landing's request → "the same place twice"; the opponent's move
 * asks at its landing → "asked for before"; the pin's height measured where the film's place may still be folded → "in its film's first
 * layout". BEFORE AND AFTER: each test is red without its change, at the line that
 * names it.
 * The late article, by hand in reader.js (`syncMedia`, `layoutNow`): the film told by the article on show, or not asked again as the hold
 * begins → "as the hold begins"; told by the landing only while it is held → "when an answer settles it first"; told by either → "the place
 * you left".
 * The film that stands still, by hand in the sources: its place left out of the held parts, or the stylesheet's rule for a held one gone →
 * "before the hand"; the question's line fitted by its observer alone on a phone → "has the line at its one row", at 390x631.
 * The row that waits: drawn as an ordinary empty card (the film 42, 11 and 22px off), or in the line's size without a deck's step above it
 * (4, 8 and 8px) → "in the same place", every "the question late"; its mark left on the card a press opens → "as thin below as above"; the finished line left its two rows on a phone tall enough for them →
 * the same at 390x844; no row kept once nothing is left to ask → "with nothing left to ask".
 */
const HOME = "Mount Top", MOVE = "Gift Wrap"   // it fails and leaves you in Mount; his Trap and Roll fails and does so too

/** Every ask for a file of this kind, with the number of landings there had been when it was sent. (A dealt card asks for its own move's,
 * for the picture on it, before and after a landing: `look` tells the places' files from those.) */
const logAsks = (page: Page) => page.addInitScript(() => {
  const w = window as any, real = window.fetch; w.__asks = []
  window.fetch = function (this: any, ...x: any[]) {
    const url = String(x[0]?.url || x[0])
    if (/neural\/content\//.test(url)) w.__asks.push({ file: url.split("/").pop()!.split("?")[0], lands: (w.__neural?.beats || []).filter((b: any) => b.beat === "land").length })
    return (real as any).apply(this, x)
  } as any
})
const look = (page: Page) => page.evaluate(() => {
  const w = window as any, a = w.__neural, n = a.nodes[a._landIdx], f = a._landFilmEl
  const places = (w.__places ||= new Set(a.nodes.filter((q: any) => q.ty === "positions").flatMap((q: any) => ["Top", "Bottom"].map((r) => a.qhash(a.posFamily(q.t) + "|" + r) + ".json"))))
  return { place: n && a.deckKeyFor(n).key, file: n && a.qhash(a.deckKeyFor(n).key) + ".json", lands: a.beats.filter((b: any) => b.beat === "land").length, pinned: !!a._readerPin, asks: w.__asks.filter((q: any) => places.has(q.file)),
    has: !!n && Object.prototype.hasOwnProperty.call(w.NG_CONTENT?.decks || {}, a.deckKeyFor(n).key), hand: (a.optionIdxs || []).length > 0,
    film: !!f && f.isConnected && !f.hidden && f.getClientRects().length > 0 && getComputedStyle(f).visibility === "visible" }
})
/** The move is played, fails, his answer is drawn, and the next hand is up. */
async function exchange(j: ReturnType<typeof journey>, page: Page, his: number) {
  const before = (await look(page)).lands
  for (const [tag, values] of Object.entries({ resolve: [0.999], outcome: [0, his], "opp-finish": [0.9999], "opp-pick": [0] })) await j.rig(tag, values)
  await j.readerLayoutSettled()
  await j.pick(MOVE)
  for (let i = 0; i < 60; i++) { await j.advance(250); const s = await look(page); if (s.lands > before && s.hand) break }
  const s = await look(page)
  expect(s.lands, "premise: one landing came of the exchange").toBe(before + 1)
  return { ...s, before }
}

const home = async (page: Page, files = { come: true }) => {
  const j = journey(page)
  await logAsks(page)
  await j.boot("/", { beforeNavigate: () => page.route("**/static/neural/content/*.json", (route) => files.come ? route.continue() : undefined) })
  await j.land(HOME)
  await expect.poll(async () => { await j.advance(50); return (await look(page)).film }, { message: "premise: the first landing shows its film" }).toBe(true)
  await j.readerLayoutSettled()
  return j
}
for (const [width, height, touch] of [[1280, 800, false], [390, 631, true]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

  test("the same place twice: the second landing shows its film, whose file is there", async ({ page }) => {
    test.setTimeout(90_000)
    const j = journey(page); let held = 0, passed = 0
    await logAsks(page)
    await j.boot("/", { beforeNavigate: async () => {
      // the first landing's file is late: it comes once the card is up without its film
      await page.route("**/static/neural/content/*.json", async (route) => {
        held++
        await page.waitForFunction(() => { const a = (window as any).__neural; return !!a?._readerPin && a._landEl && a._filmHold?.done && a._filmHold.card === a._landEl }, undefined, { timeout: 40_000 }).catch(() => {})
        await route.continue(); passed++
      })
    } })
    await j.land(HOME)
    await expect.poll(() => held > 0 && passed === held, { message: "premise: the first landing's file was held and let through", timeout: 45_000 }).toBe(true)
    await expect.poll(async () => { const s = await look(page); return [s.place, s.has, s.pinned, s.film] }, { message: "premise: the file is there, and the card that was already up stays as it is" }).toEqual(["Mount|Top", true, true, false])
    const s = await exchange(j, page, 0.5)
    expect([s.place, s.has], "premise: you stand in the same place, its file there").toEqual(["Mount|Top", true])
    await expect.poll(async () => { await j.advance(50); const s = await look(page); return [s.pinned, s.film] }, { message: "the second landing shows its film" }).toEqual([false, true])
  })

  // A card file that comes late draws the landing's card anew around its question. The 0.8 s a card waits for its film were counted for each card drawn, not for the landing: with
  // the moves put away (nothing holds the film back there) the question a player was reading went out of sight again, for 0.8 s with each file.
  for (const moves of ["on the table", "put away"] as const) test(`a question that stands stays on the screen when a card file comes late, its film later still: the moves ${moves}`, async ({ page }) => {
    test.setTimeout(90_000)
    const j = journey(page); let late = false, asked = 0, let_ = () => {}, film_ = () => {}; const file = new Promise<void>((ok) => (let_ = ok)), film = new Promise<void>((ok) => (film_ = ok))
    await j.boot("/Positions/Mount/Top", { beforeNavigate: async () => {
      await page.route("**/static/neural/content/*.json", async (route) => { if (late) await film; await route.continue().catch(() => {}) })
      await page.route("**/static/neural/flashcards/*.json", async (route) => { if (late && ++asked > 1) await file; await route.continue().catch(() => {}) })
    } })
    await j.readerLayoutSettled(); if (moves === "put away") await page.evaluate(() => (window as any).__neural.setLayer("hand", false, "x"))
    late = true; await page.evaluate(() => { void (window as any).__neural._readArticle("/Positions/Side-Control/Top") })
    const card = () => page.evaluate(() => { const w = window as any, a = w.__neural, q = a._landEl; return { place: a.nodes[a._landIdx]?.t, stands: !!q && q.getClientRects().length > 0 && getComputedStyle(q).visibility === "visible", file: a._filmPending(), same: q === w.__card, hidden: w.__hidden } })
    await expect.poll(async () => { await j.advance(100); return card() }, { message: "premise: the card stands, its film's file still to come", timeout: 20_000 }).toMatchObject({ place: "Side Control Top", stands: true, file: true })
    await page.waitForTimeout(300); expect(asked, "premise: a card file is still to come").toBeGreaterThan(1)
    await page.evaluate(() => {
      const w = window as any, a = w.__neural; w.__card = a._landEl; w.__hidden = 0
      const look = () => { const q = a._landEl; if (!q || getComputedStyle(q).visibility !== "visible" || !q.getClientRects().length) w.__hidden++; requestAnimationFrame(() => setTimeout(look)) }; look()
    })
    let_(); await expect.poll(async () => { await j.advance(50); return (await card()).same }, { message: "premise: the late file draws the card anew", timeout: 15_000 }).toBe(false)
    for (let i = 0; i < 15; i++) { await j.advance(100); await page.waitForTimeout(100) }
    expect(await card(), "it was on the screen in every frame").toMatchObject({ stands: true, file: true, hidden: 0 }); film_()
  })

  test("an article that never comes holds the hand back once: the next landings in the same place show it at once, with their film", async ({ page }) => {
    test.setTimeout(90_000)
    const j = journey(page)
    await logAsks(page)
    await j.boot("/", { beforeNavigate: async () => {
      await page.route("**/static/neural/content/*.json", (route) => route.continue())
      await page.route((u) => /^\/(Positions|Transitions|Submissions)\//.test(u.pathname), (route) => route.abort())
    } })
    // how long each landing is asked to wait at the most (`_readerHold`: the ms left, on every layout)
    await page.evaluate(() => {
      const w = window as any, a = w.__neural, hold = a._readerHold; w.__waits = {}
      a._readerHold = function (...x: any[]) { const ms = hold.apply(this, x), n = a.beats.filter((b: any) => b.beat === "land").length; w.__waits[n] = Math.max(w.__waits[n] || 0, Math.round(ms)); return ms }
    })
    const waited = (s: { lands: number }) => page.evaluate((n) => { const a = (window as any).__neural; return { wait: (window as any).__waits[n] as number, article: a._reader.root.dataset.readerReady as string } }, s.lands)
    const handUp = () => expect.poll(async () => { await j.advance(50); return page.evaluate(() => { const h = (window as any).__neural.optionsRef.current; return !!h.querySelector("[data-tech]") && !h.hasAttribute("data-reader-pending") && getComputedStyle(h).visibility }) }, { message: "the hand is up" }).toBe("visible")
    await j.land(HOME); await handUp()
    const first = await waited(await look(page))
    expect(first.article, "premise: the article does not come").not.toBe("true")
    expect(first.wait, "premise: the first landing waits for it").toBeGreaterThan(500)
    for (const nth of ["second", "third"]) {
      const s = await exchange(j, page, 0.5); await handUp()
      expect([s.place, s.has], "premise: you stand in the same place, its film's file there").toEqual(["Mount|Top", true])
      const now = await waited(s)
      expect(now.article, "premise: the article still does not come").not.toBe("true")
      expect(now.wait, `the ${nth} landing there does not wait for it again`).toBe(0)
      await expect.poll(async () => { await j.advance(50); return (await look(page)).film }, { message: `the ${nth} landing shows its film` }).toBe(true)
    }
  })

  test("the file of the place you land in is asked for before you land, and no other place's", async ({ page }) => {
    test.setTimeout(90_000)
    const j = journey(page)
    await logAsks(page)
    await j.boot("/", { beforeNavigate: () => page.route("**/static/neural/content/*.json", (route) => route.continue()) })
    await j.land(HOME)
    await expect.poll(async () => (await look(page)).has, { message: "premise: the first landing has its file" }).toBe(true)
    const known = (await look(page)).asks.length
    expect(known, "premise: the places' files are told from the moves'").toBeGreaterThan(0)
    const s = await exchange(j, page, 0)
    expect(s.place, "premise: his move lands and takes you somewhere else").not.toBe("Mount|Top")
    const asked = s.asks.slice(known)
    expect(asked.map((a: any) => a.file), "one place's file, the one you land in").toEqual([s.file])
    expect(asked[0].lands, "asked for before the landing").toBe(s.before)
    await expect.poll(async () => { await j.advance(50); return (await look(page)).film }, { message: "and its film is shown" }).toBe(true)
  })

  test("a landing held in its film's first layout keeps the film", async ({ page }) => {
    test.setTimeout(90_000)
    const j = journey(page)
    await logAsks(page)
    await j.boot("/", { beforeNavigate: () => page.route("**/static/neural/content/*.json", (route) => route.continue()) })
    await j.land(HOME)
    await expect.poll(async () => { await j.advance(50); const s = await look(page); return [s.film, s.pinned] }, { message: "premise: the landing shows its film, nothing holds it" }).toEqual([true, false])
    // The state a slow processor reaches: the last landing had no film, so its place is folded; the 0.8 s are over in the pass that first lays the film out.
    const seen = await page.evaluate(() => {
      const a = (window as any).__neural, r = a._reader, hold = a._readerHold, out: any[] = []
      const state = () => { const f = a._landFilmEl, b = f.getBoundingClientRect(), up = f.getClientRects().length > 0 && getComputedStyle(f).visibility === "visible"
        return { pinned: !!a._readerPin, up, height: Math.round(b.height), top: Math.round(b.top), hand: Math.round(a.optionsRef.current.getBoundingClientRect().top) } }
      out.push(state())
      r.mediaHome.hidden = true
      a._readerHold = function (x: any, W: number, H: number) { a._readerHold = hold; a._readerPin = { q: a._readerQueued, W, H }; return hold.call(this, x, W, H) }
      for (let i = 0; i < 3; i++) { r.layoutNow(); out.push(state()) }
      return out
    })
    expect(seen[0].height, "premise: the film has its height").toBeGreaterThan(100)
    expect(seen.slice(1).map((s) => s.pinned), "premise: held from the first pass on").toEqual([true, true, true])
    expect(seen.slice(1), "every pass after it shows the same film in the same place").toEqual(Array(3).fill({ ...seen[0], pinned: true }))
  })

  // THE ARTICLE THAT OPENS AFTER THE 0.8 s. `holdArticle` keeps every ask of the landing for its own article back until `opens` (a rebuilt card
  // asks again), so the hold begins over the last place's article on any machine. `other`: the film of the place you left comes in the very
  // moment the hold begins, of the side you had there, as that place's article asks for it. (Mounted any sooner, the card's next rebuild takes
  // it away, and nothing is left to tell. The landing's own file is kept back there, or its film would stand in that one's place.)
  const holdArticle = (page: Page, other = false) => page.evaluate((other) => {
    const w = window as any, a = w.__neural, read = a._readArticle, hold = a._readerHold, left = a._landIdx, side = a.playerRole
    let back = true
    a._readArticle = function (...x: any[]) { if (x[1] !== false || !back) return read.apply(this, x); w.__open = () => { back = false; read.apply(this, x) } }
    if (other) a._readerHold = function (...x: any[]) {
      const q = a._readerQueued
      if (q && !q.pub && a._landIdx !== left && q.at && performance.now() - q.at >= 800) {
        a._readerHold = hold
        const here = a._landIdx, now = a.playerRole
        a._landIdx = left; a.playerRole = side; a._renderLandFilm(a._landFilmClips(a.nodes[left])); a._landIdx = here; a.playerRole = now
        const f = a._landFilmEl; w.__late = { ofThatPlace: f?._ngMediaIdx === left, ofThatSide: f?._ngMediaRole === side, article: a._nodeAndRoleForPath(a._reader.path).role === side }
      }
      return hold.apply(this, x)
    }
  }, other)
  const held = (page: Page) => page.evaluate(() => {
    const a = (window as any).__neural, f = a._landFilmEl, b = f?.getBoundingClientRect(), hit = a._nodeAndRoleForPath(a._reader.path)
    return { pinned: !!a._readerPin, article: hit?.idx === a._landIdx ? "its own" : "another place's", filmOf: !f ? "none" : f._ngMediaIdx === a._landIdx ? "its own" : "another place's",
      film: !!f && !f.hidden && f.getClientRects().length > 0 && getComputedStyle(f).visibility === "visible" && b.height > 100, top: f ? Math.round(b.top) : null, hand: Math.round(a.optionsRef.current.getBoundingClientRect().top) }
  })
  const holds = (page: Page) => expect.poll(async () => { const s = await held(page); return [s.pinned, s.article] }, { message: "premise: the hold begins with the last place's article on show", timeout: 15_000 }).toEqual([true, "another place's"])
  const opens = async (page: Page) => {
    await page.evaluate(() => (window as any).__open())
    await expect.poll(() => page.evaluate(() => { const r = (window as any).__neural._reader; return r.root.dataset.readerReady === "true" && !r.layoutFrame }), { message: "premise: the landing's own article opens" }).toBe(true)
  }

  test("a move's landing whose article opens after the 0.8 s shows its film as the hold begins, and keeps it", async ({ page }) => {
    test.setTimeout(90_000)
    const j = await home(page)
    await holdArticle(page)
    expect((await exchange(j, page, 0)).place, "premise: his move takes you somewhere else").not.toBe("Mount|Top")
    await holds(page)
    const before = await held(page)
    expect([before.filmOf, before.film], "its film is shown over the last place's article").toEqual(["its own", true])
    await opens(page)
    expect(await held(page), "its article opens, and neither the film nor the hand moves").toEqual({ ...before, article: "its own" })
    // as the practice card's "Show article" asks (master-list.src.js): no intent, no landing, the landing's request still standing
    const other = await page.evaluate(() => { const a = (window as any).__neural, p = a._nodeUrlPath(a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === "Side Control Top")); a._readArticle(p, false, false); return p })
    await expect.poll(() => page.evaluate(() => { const r = (window as any).__neural._reader; return [r.root.dataset.readerReady, r.path] }), { message: "premise: another place's article opens beside the board" }).toEqual(["true", other])
    await j.readerLayoutSettled()
    expect((await held(page)).film, "over another place's article the landing's film is folded away").toBe(false)
  })

  test("a roll's start whose article opens after the 0.8 s shows its film, also when an answer settles it first", async ({ page }) => {
    test.setTimeout(90_000)
    const j = await home(page), before = (await look(page)).lands
    await holdArticle(page)
    for (const [tag, value] of Object.entries({ "ai-skill": 0.5, role: 0, "max-moves": 0.5 })) await j.rig(tag, [value])
    await page.evaluate(() => { const a = (window as any).__neural; a.rigStart(a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === "Side Control Top")); a.resetRoll() })
    for (let i = 0; i < 60; i++) { await j.advance(250); const s = await look(page); if (s.lands > before && s.hand) break }
    expect((await look(page)).place, "premise: the new roll starts somewhere else").toBe("Side Control|Top")
    await holds(page)
    expect(await held(page), "its film is shown over the last place's article").toMatchObject({ filmOf: "its own", film: true })
    await page.evaluate(() => (window as any).__neural._readerGraded())
    await expect.poll(async () => (await held(page)).pinned, { message: "premise: an answer settles the landing" }).toBe(false)
    await j.readerLayoutSettled()
    expect(await held(page), "settled, the film stays").toMatchObject({ article: "another place's", filmOf: "its own", film: true })
    await opens(page)
    expect(await held(page), "and its article finds it there").toMatchObject({ article: "its own", filmOf: "its own", film: true })
  })

  // (under the video, and right under the moves as in a live catch and a story: there the film is placed by the line's height)
  for (const under of [false, true]) test(`a question's line just built is cut to its row before the film is placed ${under ? "under it, right under the moves" : "over it"}`, async ({ page }) => {
    test.setTimeout(90_000)
    await home(page); if (under) await page.evaluate(() => { const a = (window as any).__neural; a._fold = () => false; a._reader.layoutNow() })
    const at = await page.evaluate(() => {
      const a = (window as any).__neural, r = a._reader, tx = a._landEl.querySelector("[data-land-ask-text]"), line = tx.parentNode
      const film = () => Math.round(a._landFilmEl.getBoundingClientRect().top), rows = () => Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight))
      tx.dataset.full = tx.textContent = "What keeps your weight where it has to be while your partner bridges, turns to one side, frames against your hips and tries to bring a knee back inside, and which of your points of contact do you give up first"
      line._fitW = undefined
      const built = rows()
      r.layoutNow()
      const placed = { film: film(), rows: rows() }
      a._fitAskLine(line); r.layoutNow()
      return { built, placed, settled: { film: film(), rows: rows() } }
    })
    expect(at.built, "premise: as built the line takes more than one row").toBeGreaterThan(1)
    expect(at.settled.rows, "premise: settled it takes one").toBe(1)
    expect(at.placed, "the pass that places the film has the line at its one row").toEqual(at.settled)
  })

  test("a film of the place you left, coming late, stays out of the landing", async ({ page }) => {
    test.setTimeout(90_000)
    const files = { come: true }, j = await home(page, files)
    files.come = false
    await holdArticle(page, true)
    expect((await exchange(j, page, 0)).place, "premise: his move takes you somewhere else").not.toBe("Mount|Top")
    await holds(page)
    expect(await page.evaluate(() => (window as any).__late), "premise: it is the film that place's article shows").toEqual({ ofThatPlace: true, ofThatSide: true, article: true })
    expect(await held(page), "held over the article of that very place, the film does not show").toMatchObject({ filmOf: "another place's", film: false })
    await opens(page)
    expect(await held(page), "nor when the landing's own article opens").toMatchObject({ filmOf: "another place's", film: false })
  })
})

/** WHAT A LANDING SHOWS STANDS STILL FROM ITS FIRST FRAME, whenever its question comes: every frame from the landing on is looked at, with
 * the article's page and the questions held back. Until v1.435.0 the film stood under the hand and the question on a phone, so it moved with each of
 * their heights (now it is over the question, which has no way to move it, and the claims are kept as they were): shown before them, it went 27px down and 17 up; shown with them, 11px down as the question's words came. The question's
 * file is let go while the hand is still hidden ("in time"), or only once it is seen ("late"): its row then stands there without words, in
 * the size of the line it becomes. */
for (const [width, height, touch] of [[1280, 800, false], [390, 631, true], [390, 844, true]] as const) test.describe(`${width}x${height}, every frame`, () => {
  test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  // (the last one: the page of a live catch and a story, whose question stands between the moves and the film, on a phone; `_fold`, by the app's own switch)
  for (const when of ["in time", "late", "late, with nothing left to ask", ...(touch ? ["late, right under the moves"] : [])]) test(`the film comes with the hand and stands still from its first frame: the question ${when}`, async ({ page }) => {
    test.setTimeout(90_000)
    const j = await home(page)
    let open!: () => void, ask!: () => void
    const article = new Promise<void>((r) => (open = r)), questions = new Promise<void>((r) => (ask = r))
    await page.route((u) => /^\/(Positions|Transitions|Submissions)\//.test(u.pathname), async (route) => { await article; await route.fallback() })
    await page.route("**/flashcards/*.json", async (route) => { await questions; await route.fallback() })
    const under = when.includes("under"); if (under) await page.evaluate(() => { (window as any).__neural._fold = () => false })
    if (when.includes("nothing")) await page.evaluate(() => { const a = (window as any).__neural; a.questionFor = () => null })
    await page.evaluate(() => {
      const w = window as any, a = w.__neural, first = a._landIdx, seen: any[] = (w.__seen = [])
      const shown = (e: any) => !!e && e.isConnected && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility === "visible"
      const tick = () => {
        requestAnimationFrame(tick)
        const f = a._landFilmEl, h = a.optionsRef.current, c = a._landEl, words = c?.querySelector("[data-land-ask-text]")
        if (a._landIdx === first || a._landIdx == null || f?._ngMediaIdx !== a._landIdx || !h.querySelector("[data-tech]")) return
        const box = f.getBoundingClientRect(), row = c && c.getBoundingClientRect()
        seen.push({ there: box.height > 100, film: shown(f) && Math.round(box.top), hand: shown(h), row: shown(c) && Math.round(row.top) + "+" + Math.round(row.height), words: !!words?.textContent.trim(), known: /ready|empty/.test(a.deckStatus(a.deckKeyFor(a.nodes[a._landIdx]).key)) })
      }
      requestAnimationFrame(tick)
    })
    type Frame = { there: boolean; film: number | false; hand: boolean; row: string | false; words: boolean; known: boolean }
    const seen = () => page.evaluate(() => (window as any).__seen as Frame[])
    const until = (what: string, ok: (s: Frame) => boolean, step = 20) => expect.poll(async () => { await j.advance(step); return (await seen()).some(ok) }, { message: what }).toBe(true)
    expect((await exchange(j, page, 0)).place, "premise: his move takes you somewhere else").not.toBe("Mount|Top")
    await until("premise: the film is laid out, the hand is held back and the question is not there yet", (s) => s.there && !s.hand && !s.words)
    if (when === "in time") {
      ask()
      await until("premise: the question comes while the hand is still held back", (s) => !s.hand && s.words)
      await until("the hand comes", (s) => s.hand, 50)
    } else {
      await until("premise: the hand is there and its question is not", (s) => s.hand && !s.words && !s.known, 50)
      ask()
      if (when === "late" || under) await until("the question comes into its row", (s) => s.hand && s.words)
      else await until("premise: its cards are in, and there is nothing to ask", (s) => s.hand && s.known)
    }
    open()
    await j.readerLayoutSettled()
    const all = await seen(), film = all.filter((s) => s.film !== false), rows = all.filter((s) => s.row !== false)
    expect(all.filter((s) => s.film !== false && !s.hand).length, "no frame shows the film before the hand").toBe(0)
    expect(film.length, "the film is shown").toBeGreaterThan(0)
    expect([...new Set(film.map((s) => s.film))], "every frame shows it in the same place").toHaveLength(1)
    expect([...new Set(rows.map((s) => s.row))], "and the question's row in its own, in one size").toHaveLength(1)
    if (when !== "late" && !under) return
    // the words came into a row that already stood, so it is one line on every screen, and its link hangs below its label on every screen
    // (ask-line.spec.ts samples the same edge on a line that was there with the hand, two rows of it on a tall phone)
    const link = await page.evaluate(() => {
      const a = (window as any).__neural, go = document.querySelector("[data-land-ask-go]") as HTMLElement, b = go.getBoundingClientRect(); let looked = 0, taken = 0
      for (const card of a.optionsRef.current.querySelectorAll("[data-tech]")) {
        const c = card.getBoundingClientRect()
        for (let x = c.left + 8; x < c.right - 8; x += 4) for (let y = c.bottom - 12; y < c.bottom; y++) { const at = document.elementFromPoint(x, y); if (at) { looked++; if (go.contains(at)) taken++ } }
      }
      const f = a._landFilmEl.getBoundingClientRect(); return { looked, taken, height: b.height, under: b.top - f.bottom, over: b.bottom - f.top }
    })
    expect(link.looked, "premise: the cards' lower edges were looked at").toBeGreaterThan(0)
    expect(link.taken, "Answer for Points takes no press from the choices").toBe(0)
    expect(link.height, "and keeps its 44px").toBeGreaterThanOrEqual(44)
    if (under) expect(link.over, "and ends above the film").toBeLessThanOrEqual(0.5)
    else expect(link.under, "and starts under the film, whose foot it takes no press from").toBeGreaterThanOrEqual(-0.5)
    // PRESSED, nothing of the row stays on the card: its edge below was 7px, the room the line had kept for its link
    await j.openQuestion()
    const card = () => page.evaluate(() => { const e = (window as any).__neural._landEl, s = getComputedStyle(e); return { asking: e.hasAttribute("data-land-ask"), answers: e.querySelectorAll("[data-land-mc-opt]").length > 1, top: s.borderTopWidth, bottom: s.borderBottomWidth } })
    await expect.poll(async () => { await j.advance(50); const c = await card(); return [c.asking, c.answers] }, { message: "premise: the press opens the question" }).toEqual([false, true])
    const c = await card()
    expect(c.bottom, "the opened card's edge is as thin below as above").toBe(c.top)
  })
})
