import { test, expect, type Page } from '@playwright/test'
import { journey, collectConsoleErrors } from '../dsl'

// Shared seam: sections owns place(target), videos owns the live host/contents.
// The real published clip row and app's expansion/lifecycle are exercised. Only
// the external YouTube transport is replaced: its iframe plays a real local
// canvas MediaStream. This proves browser move continuity, not YouTube service uptime.
// All nine seam mutants killed (2026-10-16): orchestrator scratch/article-sections/
// verification-{2,3}-mutants. Initial non-kill: identical CSSOM writes produced no
// MutationObserver records. The owned-style call counter below rejects that
// style-churn mutant (53 sets vs 0); both unmodified viewport cases pass.
// FLAKY1 (v1.408.3; one CI run in eight, at 390): the one extra write was the reading index's max-height (603 -> 726px): the map
// player's crowd fade ends 0.2 s after `data-crowd`, the reader had counted the player until then, and nothing laid out again.
// Fixed in the reader (a crowded player leaves the band at once); this case's churn pass now waits for the page to rest.
// Mutants on reader.src.js, each rebuilt and served, both widths x5: style()'s equality guard gone (a write on every layout
// call) red 10 of 10. PARTIAL KILL on FLAKY1's tree (the index on the left), the fix reverted (dev's read): red at 390 in 15 of
// 20 runs, not every run, because when the fade ends before the settle's last layout pass, that pass corrects the band and dev's
// build is green too (without the rest wait, 5 of 20). NON-KILL at 1366: the fix reverted is never red there (0 of 10).
// INTEG3 (v1.408.4, TOCR1's index on the right): NON-KILL at 390 too. The index's column starts at 166px there and the player ends
// at 60, so the read is unreachable (the fix reverted: this case 10 of 10 green, a probe with the late arrival forced 5 of 5). The
// 280px case below pins the read (index-crowd-late, in tests/artifacts/article_sections_mutants.mjs, retargeted to it).
const PATH = '/Transitions/Knee-Slice-Pass/Attacker'
const READY = '[data-reader][data-reader-ready="true"]'
// D-338 retired Focus (its reading* overrides are no longer read). QUIET seeds the same closed
// Questions and Moves and silent Feedback through the game layers; the map stays shown, as
// leaving Focus showed it for the other-half tap.
const QUIET = { v: 2, settings: { landCard: false, landHand: false, landFeedback: false }, settingsAt: {} }
async function installTransport(page: Page) {
  await page.evaluate(() => {
    const w = window as any, a = w.__neural
    w.__mediaEvents = []
    a.ytApiReady = async () => ({ PlayerState: { ENDED: 0 }, Player: class {
      frame: HTMLIFrameElement
      constructor(host: HTMLElement, config: any) {
        this.frame = document.createElement('iframe')
        this.frame.title = 'Local playback fixture'
        this.frame.srcdoc = `<video ${config.playerVars.autoplay ? 'autoplay' : ''} muted playsinline></video><script>
          window.identity = {}; const v = document.querySelector('video'), c = document.createElement('canvas');
          c.width = c.height = 32; v.srcObject = c.captureStream(20);
          setInterval(() => { c.getContext('2d').fillRect(0, 0, 32, 32); }, 50);
        </script>`
        this.frame.style.cssText = 'width:100%;height:100%;border:0;pointer-events:none'
        this.frame.onload = () => config.events.onReady({ target: this })
        host.replaceWith(this.frame)
      }
      video() { return this.frame.contentDocument?.querySelector('video') }
      playVideo() { w.__mediaEvents.push('play'); this.video()?.play().catch(() => {}) }
      pauseVideo() { w.__mediaEvents.push('pause'); this.video()?.pause() }
      getIframe() { return this.frame }
      getCurrentTime() { return this.video()?.currentTime || 0 }
      seekTo() {}
      mute() {}
      unMute() {}
      setVolume() {}
      destroy() { w.__mediaEvents.push('destroy'); this.frame.remove() }
    } })
  })
}
// Review B1: the published Frames article has four videos but no game seat.
// The built corpus currently has no Learning/System embeds; those two cases add
// explicit video fixtures to real articles to cover their seatless media path.
// Only provider transport is stubbed; Play, ownership and teardown are real.
// reference-videos-removed restores unconditional source iframe removal with no
// replacement: the published Frames Play-ID set is empty instead of four (B1).
for (const [path, width, fixture] of [
  ['/Principles/Frames', 1440, false], ['/Principles/Frames', 390, false],
  ['/Learning/Position-Over-Submission', 1440, true], ['/Learning/Position-Over-Submission', 390, true],
  ['/Systems/Danaher-Pin-Escape-Fundamentals-System', 1440, true], ['/Systems/Danaher-Pin-Escape-Fundamentals-System', 390, true],
] as const) for (const native of fixture ? [true, false] : [true]) {
  // The deploy gate (@curated) runs ONE of these, the /Systems/ page at 1440px with native card moves: one quick test per surface (U147 a, v1.263.0).
  // Every case runs in e2e-full's core shards on each PR and each merge to dev; tests/artifacts/deploy_gate.json.
  test(`${path.startsWith('/Systems/') && width === 1440 && native ? '@curated ' : ''}published reference videos remain playable without a seat: ${path} ${width}px${fixture ? ' (video fixture)' : ''} (${native ? 'native card moves' : 'stationary fallback'})`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const j = journey(page)
    await j.boot(path, { keepTutorial: true, initialState: QUIET, beforeNavigate: async () => {
      if (!native) await page.addInitScript(() => Object.defineProperty(Element.prototype, 'moveBefore', { configurable: true, value: undefined }))
      await page.route('**/static/neural/content/*.json', route => route.continue())
      await page.route(/https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//, route => route.fulfill({ contentType: 'text/html', body: '<title>Source transport fixture</title>' }))
      if (fixture) await page.route(url => url.pathname === path, async route => {
        const response = await route.fetch(), html = await response.text()
        expect(html).not.toContain('<iframe')
        const film = '<section id="film-study"><h2>Film Study</h2>' + ['92lqcDuaiOw', 'F0XCE0lFIG8'].map(id =>
          `<div class="film-clip"><p><iframe src="https://www.youtube.com/embed/${id}"></iframe></p><p class="clip-credit"><strong>Reference video fixture ${id}</strong></p></div>`).join('') + '</section>'
        await route.fulfill({ response, body: html.replace('</article>', film + '</article>') })
      })
    } })
    await expect(page.locator(READY)).toBeVisible()
    expect(await page.evaluate(() => typeof (Element.prototype as any).moveBefore === 'function'), 'premise: requested card-move capability').toBe(native)
    const before = await page.evaluate(async path => {
      const a = (window as any).__neural, doc = new DOMParser().parseFromString(await (await fetch(path)).text(), 'text/html')
      const sources = [...doc.querySelectorAll('article iframe')].map(f => new URL(f.getAttribute('src')!).pathname.split('/').pop())
      const clips = [...a._reader.root.querySelectorAll('.ng-clip')].map((c: any) => new URL(c.querySelector('img').src).pathname.split('/')[2])
      return { sources, clips, seat: a._nodeAndRoleForPath(path).idx, owner: a._landFilmEl?.dataset.referenceFilm }
    }, path)
    expect(before.sources).toHaveLength(fixture ? 2 : 4)
    expect(before.clips, 'every published reference video has an in-app Play control').toEqual(before.sources)
    expect(before).toMatchObject({ seat: -1, owner: path })
    await expect(page.locator('[data-reader] iframe')).toHaveCount(0)
    await expect(page.locator('[data-land-film]')).toHaveCount(1)
    const dormant = () => page.evaluate(() => {
      const a = (window as any).__neural
      return { current: a.currentPos, land: a._landIdx, hand: a._optList?.length || 0,
        played: !!a._played, paused: a.paused, clock: a._decision ?? null,
        beats: (a.beats || []).filter((b: any) => ['options_dealt', 'engaged', 'commit', 'land_q_shown', 'short_watched'].includes(b.beat)) }
    })
    const resting = await dormant()
    expect(resting).toMatchObject({ hand: 0, played: false, paused: true, clock: null, beats: [] })
    await installTransport(page)
    await page.evaluate(() => { (window as any).__referenceHost = (window as any).__neural._landFilmEl })
    // VID1 (owner, 15 Nov: "i'd rather show the video only on top of everything, and dim the rest, and start it
    // immediately"): a published reference clip plays in the theater, from the press, with no seat. WAS (v1.230.0 to
    // v1.280.0): it played inside its card in the reader, after the player's own Play (driven through its handle here).
    // On the VID1 build the old loop failed at its first check ('[data-reader] iframe' count 0: the player is in the theater).
    for (const index of [0, 1]) {
      const play = page.locator('[data-land-film] .ng-clip').nth(index)
      await play.scrollIntoViewIfNeeded()
      await play.evaluate(el => el.setAttribute('data-reference-play', ''))
      await j.clickByMouse('[data-reference-play]', 'play the published reference through its media owner')
      await play.evaluate(el => el.removeAttribute('data-reference-play'))
      await expect(page.locator('.ng-video-theater iframe')).toHaveCount(1)
      await expect(page.locator('[data-reader] iframe'), 'the reader hosts no player').toHaveCount(0)
      await expect.poll(() => page.evaluate(() => {
        const f = document.querySelector('.ng-video-theater iframe') as HTMLIFrameElement
        return f?.contentDocument?.querySelector('video')?.currentTime || 0
      }), { message: 'the press plays it, with no second Play' }).toBeGreaterThan(.1)
      expect(await dormant(), 'reference playback cannot borrow a seat or award gameplay').toEqual(resting)
      expect(await page.evaluate(() => (window as any).__referenceHost === (window as any).__neural._landFilmEl)).toBe(true)
      // The Videos ✕ (the one hide path left, D-338) takes no press while the clip plays: the dim owns its point.
      expect(await page.evaluate(() => {
        const t = document.querySelector('[data-section-toggle=videos]')!.getBoundingClientRect()
        const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, t.left + t.width / 2)), Math.min(innerHeight - 1, Math.max(0, t.top + t.height / 2)))
        return !!hit && document.querySelector('.ng-video-theater')!.contains(hit)
      }), 'the Videos ✕ is under the theater while the clip plays').toBe(true)
      await page.locator('.ng-video-theater').evaluate(async d => { await Promise.all(d.getAnimations().map(a => a.finished)) })
      await j.clickByMouse('.ng-video-theater .ngClipX', 'close the reference video')
      await expect(page.locator('.ng-video-theater')).toHaveCount(0)
      expect(await dormant(), 'closing it leaves the page as it was').toEqual(resting)
    }
    expect(await page.evaluate(() => (window as any).__mediaEvents.filter((x: string) => x === 'destroy').length), 'each close destroyed its player').toBe(2)
    // VID1 retires what this block went on to hold for a player INSIDE the reader's host (WAS: D-501's Videos close and
    // reopen around a live player, the Resume press, and, with no moveBefore, the pause-before-append move that rebinds only
    // on Resume): a playing clip now lives in the theater, never in the host the reader closes or moves. Kept: closing and
    // reopening Videos keeps the host and starts nothing. `pauseLandFilm` keeps its own pin below; `resumeFilm` and
    // `_landFilmMoved` now serve no state a press can reach (tests/artifacts/video_theater_mutants.json, retired rows).
    const events = await page.evaluate(() => (window as any).__mediaEvents.length)
    await page.locator('[data-section-toggle=videos]').scrollIntoViewIfNeeded()
    await j.clickByMouse('[data-section-toggle=videos]', 'close a seatless article\'s videos')
    await expect(page.locator('[data-section-type=videos] .ng-section-body')).toBeHidden()
    const indexLink = page.locator('[data-toc-type=videos] [data-section-link]')
    if (await indexLink.isVisible()) {
      await indexLink.scrollIntoViewIfNeeded()
      await j.clickByMouse('[data-toc-type=videos] [data-section-link]', 'reopen Videos through the visible index')
    } else {
      // WAS (U25 a): opened "Hidden sections" and pressed the same Videos control there. NOW (U131 b2): the Video tile holds its
      // message in its place, and its Undo reopens the same section.
      await page.locator('[data-hidesec-notice=videos] [data-hidesec-undo]').scrollIntoViewIfNeeded()
      await j.clickByMouse('[data-hidesec-notice=videos] [data-hidesec-undo]', "reopen the same Videos section from its message's Undo")
    }
    await expect(page.locator('[data-section-toggle=videos]')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('[data-section-type=videos] .ng-section-body')).toBeVisible()
    expect(await page.evaluate(() => (window as any).__referenceHost === (window as any).__neural._landFilmEl), 'Videos keeps its host').toBe(true)
    expect(await page.evaluate(() => (window as any).__mediaEvents.length), 'reopening never autoplays: no player, no play').toBe(events)
    await expect(page.locator('[data-land-film] iframe, [data-reader] iframe, .ng-video-theater, [data-film-resume]')).toHaveCount(0)
    expect(await dormant()).toEqual(resting)
    if (!fixture) {
      const link = page.locator('[data-reader-body] a[href*="/Principles/Distance-Control"]').first()
      await link.scrollIntoViewIfNeeded(); await link.evaluate(el => el.setAttribute('data-reference-next', ''))
      await j.clickByMouse('[data-reference-next]')
      await expect(page.locator(READY)).toHaveAttribute('data-reader-path', '/Principles/Distance-Control')
      expect(await page.evaluate(() => (window as any).__referenceHost.isConnected)).toBe(false)
      await expect(page.locator('[data-land-film]')).toHaveCount(1)
      await expect(page.locator('[data-reader] iframe')).toHaveCount(0)
      expect(await dormant()).toEqual(resting)
    }
  })
}

// VIDEO1 supersedes in-card game playback. A current technique's player is portaled before
// construction; resize never moves its live iframe. The reference cases above keep the rest of
// the contract: Videos closed and reopened around a live player, Resume pressed by mouse and,
// with no moveBefore, the pause-before-append move that rebinds only on Resume.
for (const width of [1366, 390]) for (const native of [true, false]) {
  test(`${width}px theater preserves the player across resize (${native ? 'native move support' : 'no move support'})`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    const j = journey(page)
    await j.boot(PATH, { beforeNavigate: async () => {
      await page.route('**/static/neural/content/*.json', route => route.continue())
      if (!native) await page.addInitScript(() => Object.defineProperty(Element.prototype, 'moveBefore', { configurable: true, value: undefined }))
    } })
    await page.locator('[data-land-film] [data-film-play]').first().scrollIntoViewIfNeeded()
    await installTransport(page)
    await j.clickByMouse('[data-land-film] [data-film-play]', 'Play opens the current technique in theater')
    await expect.poll(() => page.evaluate(() => {
      const frame = document.querySelector('.ng-video-theater iframe') as HTMLIFrameElement
      return frame?.contentDocument?.querySelector('video')?.currentTime || 0
    })).toBeGreaterThan(.1)
    await page.evaluate(() => {
      const w = window as any, a = w.__neural, frame = a._filmTheater.dialog.querySelector('iframe')
      w.__playing = { host: a._landFilmEl, frame, doc: frame.contentDocument, player: a._expandedClip._player, loads: 0 }
      frame.addEventListener('load', () => w.__playing.loads++)
      w.__mediaEvents = []
    })
    for (const size of [{ width: 768, height: 1024 }, { width, height: width === 390 ? 844 : 768 }]) {
      await page.setViewportSize(size); await j.readerLayoutSettled()
      expect(await page.evaluate(() => {
        const w = window as any, a = w.__neural, saved = w.__playing, frame = a._filmTheater.dialog.querySelector('iframe')
        return { host: a._landFilmEl === saved.host, frame: frame === saved.frame, doc: frame.contentDocument === saved.doc,
          player: a._expandedClip._player === saved.player, loads: saved.loads, paused: frame.contentDocument.querySelector('video').paused,
          nested: !!frame.closest('[data-land-q],.ng-landcard'), events: w.__mediaEvents }
      })).toEqual({ host: true, frame: true, doc: true, player: true, loads: 0, paused: false, nested: false, events: [] })
    }
    await j.clickByMouse('.ng-video-theater .ngClipX')
    await expect(page.locator('.ng-video-theater')).toHaveCount(0)
    await expect(page.locator('[data-land-film] [data-film-play]').first()).toBeFocused()
    expect(await page.evaluate(() => (window as any).__mediaEvents)).toEqual(['destroy'])
    expect(await page.evaluate(() => (window as any).__playing.host === (window as any).__neural._landFilmEl)).toBe(true)
    await j.readingOtherHalf()
    expect(await page.evaluate(() => (window as any).__playing.host.isConnected)).toBe(false)
    await expect(page.locator('[data-land-film]')).toHaveCount(1)
  })
}

test('pauseLandFilm pauses every owner player without destroying or collapsing', async ({ page }) => {
  const j = journey(page)
  await j.boot(PATH, { initialState: QUIET, beforeNavigate: async () => {
    await page.route('**/static/neural/content/*.json', route => route.continue())
  } })
  // STALE CONTRACT (D-368, layout C): the game's current card lives in the media home, not the Videos slot.
  await expect(page.locator('[data-land-film] .ng-clip').first()).toBeVisible()
  const proof = await page.evaluate(() => {
    const a = (window as any).__neural
    // PR 305 curated Knee Slice to one clip. This owner-wide pause claim needs
    // two players regardless of today's content; build both through its real owner.
    a._clearLandFilm()
    a._renderLandFilm([{ id: 'yj_6xcl2emA', title: 'First pause fixture' }, { id: 'RvIIpXaPyJM', title: 'Second pause fixture' }])
    const host = a._landFilmEl, cards = [...host.querySelectorAll('.ng-clip')] as any[]
    let pauses = 0, destroys = 0, collapses = 0
    const collapse = a.collapseClip
    a.collapseClip = () => { collapses++ }
    for (const card of cards) card._player = { pauseVideo() { pauses++ }, destroy() { destroys++ } }
    a.pauseLandFilm()
    const result = { count: cards.length, pauses, destroys, collapses, same: host === a._landFilmEl && cards.every(c => host.contains(c)), stopped: cards.every(c => c._mediaPaused) }
    for (const card of cards) { card._player = null; card.querySelector('[data-film-resume]')?.remove() }
    a.collapseClip = collapse
    return result
  })
  expect(proof).toEqual({ count: 2, pauses: 2, destroys: 0, collapses: 0, same: true, stopped: true })
})

test('same-seat hydration retains the host; a role change retires it', async ({ page }) => {
  const j = journey(page)
  await j.boot(PATH, { initialState: QUIET, beforeNavigate: async () => {
      await page.route('**/static/neural/content/*.json', route => route.continue())
      // The hidden source article's external embeds are transport fixtures. The
      // app still owns only its single adopted host; no provider network is needed.
      await page.route(/https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//, route => route.fulfill({ contentType: 'text/html', body: '<title>Source embed fixture</title>' }))
      await page.route('**/i.ytimg.com/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"/>' }))
      // The localhost-only snapshot probe is not implemented by the static harness.
      await page.route('**/__snapshot/ping', route => route.fulfill({ status: 204 }))
    } })
  await expect(page.locator(READY)).toBeVisible()
  // STALE CONTRACT (D-368, layout C): the game's current card lives in the media home, not the Videos slot.
  await expect(page.locator('[data-land-film] .ng-clip').first()).toBeVisible()
  await page.evaluate(() => {
    const w = window as any, a = w.__neural; w.__mediaHost = a._landFilmEl
    a.onContentReady(a.nodes[a._landIdx].t)
    a._renderLandFilm(a._landFilmClips(a.nodes[a._landIdx])); a._reader.sync()
  })
  expect(await page.evaluate(() => (window as any).__mediaHost === (window as any).__neural._landFilmEl)).toBe(true)
  await j.readingOtherHalf() // D-318 U6a: the native paired half replaces the retired switch.
  await expect(page.locator(READY)).toHaveAttribute('data-reader-path', '/Transitions/Knee-Slice-Pass/Defender')
  expect(await page.evaluate(() => (window as any).__mediaHost.isConnected)).toBe(false)
  await expect(page.locator('[data-land-film]')).toHaveCount(1)
  expect(await page.evaluate(() => {
    const a = (window as any).__neural; return { role: a._landFilmEl._ngMediaRole, home: a._landFilmEl.parentElement === a._reader.mediaHome }
  })).toEqual({ role: 'defender', home: true })
})


// STALE CONTRACT (D-338): the article view reads Videos, Moves, Questions, and the film's one home
// there is its Videos section, lifted into the game flow above the hand (no side-by-side normal
// home any more). Kept: one owned host in the shared scrollport, measured one-gap boundaries with
// no extra gap, no fixed overlap, no resize loops. RETIRED with that home: the side-by-side and
// stacked sizes and "until videos lands, the host rect supplies identical geometry".
// STALE CONTRACT (D-368, layout C): nothing is lifted; Moves lead and the current card sits in the game's
// stage, beside the question on a desktop (top-aligned, 60px gap) and above it on a phone (12px gap). The
// kept claims are unchanged; the video cards' A journey pins the stage's sizes. STALE CONTRACT (D-368's
// phone order): U52 b puts the question straight after Moves, and the current card follows its backs.
// #346's review, finding 3 (reproduced before the fix: a 19px jump at 1,024, 1,100 and 1,151px). With Moves closed the asking line
// is not in the Moves band, so the film starts on the question, which opens downward. Control: film-ask-step-without-moves
// (tests/artifacts/article_sections_mutants.mjs).
test('#346 review, finding 3: with Moves closed, taking the question up moves the film nowhere (1100x900)', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 })
  const j = journey(page)
  await j.boot(PATH, { beforeNavigate: async () => { await page.route('**/static/neural/content/*.json', route => route.continue()) } })
  await expect(page.locator('[data-land-film]')).toBeVisible()
  await j.readerLayoutSettled()
  await page.locator('[data-hand-close]').evaluate(e => e.scrollIntoView({ block: 'center' })); await j.readerLayoutSettled()
  await j.clickByMouse('[data-hand-close]', 'close Moves with its own ✕')
  await j.readerLayoutSettled()
  const film = () => page.evaluate(() => (window as any).__neural._landFilmEl.getBoundingClientRect().top)
  expect(await page.evaluate(() => (window as any).__neural._reader.game.dataset.mediaLayout), 'premise: the film is beside the question').toBe('side-by-side')
  const asking = await film()
  await j.openQuestion()
  expect(Math.abs(await film() - asking), 'taking the question up moves the film nowhere, with Moves closed').toBeLessThan(1.5)
})

for (const width of [1366, 390]) {
  test(`${width}px the current card sits in the game's stage without fixed overlap or resize loops`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    // STALE SPEC (deploy 40079406126): keyed pages request PostHog's loader, which
    // the DSL deliberately aborts. Use console-clean's shared classification;
    // every other console error and every pageerror still fails this assertion.
    const consoleErrors = collectConsoleErrors(page)
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 })
    const j = journey(page)
    await j.boot(PATH, { beforeNavigate: async () => {
      await page.route('**/static/neural/content/*.json', route => route.continue())
      // The hidden source article's external embeds are transport fixtures. The
      // app still owns only its single adopted host; no provider network is needed.
      await page.route(/https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//, route => route.fulfill({ contentType: 'text/html', body: '<title>Source embed fixture</title>' }))
      await page.route('**/i.ytimg.com/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"/>' }))
      // The localhost-only snapshot probe is not implemented by the static harness.
      await page.route('**/__snapshot/ping', route => route.fulfill({ status: 204 }))
    } })
    await expect(page.locator('[data-land-film] .ng-clip').first()).toBeVisible()
    await page.evaluate(width => {
      const w = window as any, a = w.__neural; w.__placementHost = a._landFilmEl
      // Explicit future-owner height fixture on today's same host, not a second renderer.
      a._landFilmEl.style.minHeight = (width > 640 ? 241.421875 : 219.9375) + 'px'
      const observer = new ResizeObserver(() => a._reader.layout()); observer.observe(a._landFilmEl)
      a._reader.leaveReading(); a._applyLayers()
    }, width)
    await j.advance(500)
    await j.readerLayoutSettled()
    const geometry = () => page.evaluate(() => {
      const w = window as any, a = w.__neural, r = a._reader, card = a._landEl, row = a.optionsRef.current
      const m = a._landFilmEl.getBoundingClientRect(), c = card.getBoundingClientRect(), h = row.getBoundingClientRect()
      const meet = (p: DOMRect, q: DOMRect) => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top
      return { same: a._landFilmEl === w.__placementHost, hosts: document.querySelectorAll('[data-land-film]').length,
        home: a._landFilmEl.parentElement === r.mediaHome, lifted: !!r.videoCard,
        together: r.mediaHome.parentElement === r.game && card.parentElement === r.game && row.parentElement === r.game,
        // U104: in columns the film starts level with the asking line, which lives in the Moves row's bottom band, so the film's box
        // meets the row's empty band. The claim is that it covers no card and no choice, and that a press on it is its own.
        // Stacked, the film is under the row and the stricter claim, no shared pixel with the row's box at all, still holds (finding 8).
        layout: r.game.getAttribute('data-media-layout'), overlap: meet(m, c) || (r.game.getAttribute('data-media-layout') === 'side-by-side'
          ? [...row.querySelectorAll('[data-tech]')].some((el: Element) => meet(m, el.getBoundingClientRect())) : meet(m, h)),
        filmPressed: [2, 8, 16].every(dy => a._landFilmEl.contains(document.elementFromPoint(m.left + m.width / 2, m.top + dy))),
        media: { x: m.x, w: m.width, h: m.height, top: m.top, bottom: m.bottom }, card: { x: c.x, y: c.y, bottom: c.bottom, right: c.right }, hand: { top: h.top, bottom: h.bottom },
        ask: card.hasAttribute('data-land-ask'), askGap: card.querySelector('[data-land-ask-text]')?.getBoundingClientRect().top - Math.max(...[...row.querySelectorAll('[data-tech]')].map((el: Element) => el.getBoundingClientRect().bottom)),
        gap: card.classList.contains('ng-land-deck') ? 16 : a.isMobile() ? 8 : 12,
        backs: 3 * (a._landStackEl?.childElementCount || 0), position: getComputedStyle(a._landFilmEl).position }
    })
    const g = await geometry()
    // VIDEO3: the collapsed hint belongs inside the desktop choices band; the
    // film follows it. The expanded question retains the original paired layout.
    // U104, U108 a (owner, 2026-11-09): from 1,024px the film is the right column, beside the question, not under it.
    expect(g).toMatchObject({ same: true, hosts: 1, home: true, lifted: false, together: true, overlap: false, filmPressed: true, ask: true, layout: width > 640 ? 'side-by-side' : 'stacked', position: 'relative' })
    expect(g.media.h).toBeGreaterThanOrEqual(width > 640 ? 241.42 : 219.93)
    if (width > 640) {
      expect(g.card.y, 'VIDEO3 the hint lies inside the choices band').toBeGreaterThanOrEqual(g.hand.top)
      expect(g.card.bottom, 'VIDEO3 the hint lies inside the choices band').toBeLessThanOrEqual(g.hand.bottom)
    }
    expect(g.askGap, 'VIDEO1 the ask follows the visible Moves cards at the 6px section token').toBeCloseTo(6, 1)
    if (width <= 640) expect(g.media.top - g.card.bottom - g.backs, 'the current card follows the question (and its backs) at one gap').toBeCloseTo(g.gap, 1)
    // FLAKY1 (v1.408.3): the churn pass runs on a page at REST, once every finite animation in the document has ended. The map
    // player's crowd fade is one: its `visibility` turns hidden 0.2 s after `data-crowd`, and the reader read it in its band. The
    // 0.2 s used to end after this pass on a slow runner only (one CI run in eight, 5 of 20 here), so the claim was a lottery; it
    // is now asked after every such input has landed. The claim itself is unchanged. Bounded: a page that never rests fails here.
    await page.evaluate(async () => {
      const t = performance.now()
      for (;;) {
        const live = document.getAnimations().filter(an => (an.pending || an.playState === 'running') && Number.isFinite(an.effect?.getComputedTiming().endTime as number))
        if (!live.length) break
        if (performance.now() - t > 10_000) throw Error('the page never rests: ' + live.map(an => (an as CSSTransition).transitionProperty || (an as CSSAnimation).animationName).join())
        await new Promise(requestAnimationFrame)
      }
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame)
    })
    const churn = await page.evaluate(async () => {
      const a = (window as any).__neural, reader = a._reader, now = reader.layoutNow
      let calls = 0, writes = 0, sets = 0
      reader.layoutNow = function () { calls++; return now.call(this) }
      const elements = [reader.root, reader.game, reader.mediaHome, reader.articleEl, reader.head,
        reader.dock, reader.contents, a._landEl, a._landStackEl, a._landNavEl, a.optionsRef.current].filter(Boolean) as HTMLElement[]
      // Chromium can suppress MutationObserver records for an identical CSSOM
      // assignment. Count the owned style calls too: the first style-churn mutant
      // survived the observer alone even though layout rewrote every property.
      const styles = new Set(elements.map(el => el.style)), set = CSSStyleDeclaration.prototype.setProperty
      CSSStyleDeclaration.prototype.setProperty = function (this: CSSStyleDeclaration, ...args: Parameters<typeof set>) {
        if (styles.has(this)) sets++
        return set.apply(this, args)
      }
      const observer = new MutationObserver(ms => { writes += ms.length })
      for (const el of elements) {
        observer.observe(el, { attributes: true, attributeFilter: ['style'] })
      }
      try {
        for (let i = 0; i < 20; i++) reader.layout()
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame)
        return { calls, writes, sets }
      } finally {
        observer.disconnect(); reader.layoutNow = now
        CSSStyleDeclaration.prototype.setProperty = set
      }
    })
    expect(churn).toEqual({ calls: 1, writes: 0, sets: 0 })
    await j.clickByMouse('[data-land-ask-go]')
    await j.readerLayoutSettled()
    const expanded = await geometry()
    expect(expanded).toMatchObject({ same: true, hosts: 1, home: true, lifted: false, together: true, overlap: false, ask: false, layout: width > 640 ? 'side-by-side' : 'stacked', position: 'relative' })
    expect(expanded.card.y - expanded.hand.bottom, 'the expanded question follows Moves at one gap').toBeCloseTo(expanded.gap, 1)
    if (width > 640) {
      // v1.253.0 (owner, 2026-11-09): the tease spans the row and the film starts under it, so beside the expanded question it
      // starts one tease line lower (the "moves the film nowhere" claim below is the one that matters).
      expect(expanded.media.top - expanded.card.y, 'the current card starts within one tease line under the expanded question').toBeGreaterThanOrEqual(0)
      expect(expanded.media.top - expanded.card.y, 'the current card starts within one tease line under the expanded question').toBeLessThanOrEqual(30)
      // U104, U108 a (owner, 2026-11-09, replacing the film 60px left of the question): the film is the right column, past the
      // open face's 52px lane for the deck's arrows, and taking the question up moved it nowhere.
      expect(expanded.media.x - expanded.card.right, 'beside it, right of the face and its arrows\' lane').toBeGreaterThanOrEqual(52)
      // Measured 1px in round 1 (1.02 here), against 461 to 494px before U104: within a pixel, never a jump.
      expect(Math.abs(expanded.media.top - g.media.top), 'U104: taking the question up moves the film nowhere').toBeLessThan(1.5)
    } else {
      expect(expanded.media.top - expanded.card.bottom - expanded.backs, 'the current card follows the expanded question and its backs at one gap').toBeCloseTo(expanded.gap, 1)
    }
    for (const size of [{ width: 768, height: 1024 }, { width, height: width === 390 ? 844 : 768 }]) {
      await page.setViewportSize(size); await j.advance(100)
    }
    expect((await geometry()).same).toBe(true)
    const collected = consoleErrors()
    test.info().annotations.push({ type: 'harness-aborted console errors discounted', description: String(collected.harness.length) })
    expect([...errors, ...collected.errors.map(c => `${c.text} [${c.at}]`)]).toEqual([])
  })
}

// INTEG3 (v1.408.4): FLAKY1's read pinned where it can still be reached. With TOCR1's index in the right margin its column is
// W-224 to W-24 (`_paneLayout`: free.left + free.width is the window's width, drawer open or shut), so the map player (x 12-60)
// stands over it only under 284px wide. There the index is hidden but its band is still laid out, and the player's top
// (H-111) is over the legend's (H-52), so he ends the band. 280x653 is a Galaxy Fold's cover screen. Deterministic, not timed:
// the test shows the player itself (`data-crowd` lifted, a forced state), then calls the app's own toggle (`_paintMapYou`), which
// finds the corner still taken, tells him to step aside and asks for the layout. That pass must write the band his fade leaves.
// MUTANT (index-crowd-late, the read reverted): red 10 of 10, at the claim ("118px/412px" where the fade leaves "118px/471px").
// SIDE2 (v1.409.0): the reader's own pass now ends by asking the player (`_paintMapYou`; mutant crowd-reader), so the pass that
// counts the shown player also tells him to step aside, and the pass it asks for runs a frame later: the band the shown player
// ends lives for one pass only. The premise is read straight after a pass run at once (`layoutNow`), before that next frame;
// read two frames after `layout()`, it was already the fade's band. The same order holds on a reader that does not ask.
test('280px the reading index lets a player told to step aside go in the pass his toggle asks for', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 653 })
  const j = journey(page)
  await j.boot(PATH, { beforeNavigate: async () => {
    await page.route('**/static/neural/content/*.json', route => route.continue())
    await page.route(/https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//, route => route.fulfill({ contentType: 'text/html', body: '<title>Source embed fixture</title>' }))
    await page.route('**/i.ytimg.com/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"/>' }))
    await page.route('**/__snapshot/ping', route => route.fulfill({ status: 204 }))
  } })
  await expect(page.locator('[data-land-film] .ng-clip').first()).toBeVisible()
  await page.evaluate(() => { const a = (window as any).__neural; a._reader.leaveReading(); a._applyLayers() })
  await j.advance(500)
  await j.readerLayoutSettled()
  const band = await page.evaluate(async () => {
    const a = (window as any).__neural, reader = a._reader, toc = reader.contents as HTMLElement, you = a.mapYouRef.current as HTMLElement
    const frames = async () => { await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame) }
    // At rest: every finite animation in the document ended (the player's fade among them), as in the churn pass above.
    const rest = async () => {
      const t = performance.now()
      for (;;) {
        const live = document.getAnimations().filter(an => (an.pending || an.playState === 'running') && Number.isFinite(an.effect?.getComputedTiming().endTime as number))
        if (!live.length) break
        if (performance.now() - t > 10_000) throw Error('the page never rests: ' + live.map(an => (an as CSSTransition).transitionProperty || (an as CSSAnimation).animationName).join())
        await new Promise(requestAnimationFrame)
      }
      await frames()
    }
    const read = () => toc.style.top + '/' + toc.style.maxHeight
    await rest()
    const crowded = you.hasAttribute('data-crowd'), lead = parseFloat(toc.style.left), me = you.getBoundingClientRect()
    you.removeAttribute('data-crowd'); await frames()
    const shown = getComputedStyle(you).visibility
    reader.layoutNow(); const b0 = read()
    a._paintMapYou(); await frames()
    const b1 = read(), told = you.hasAttribute('data-crowd')
    await rest(); reader.layout(); await frames()
    return { crowded, lead, you: [Math.round(me.left), Math.round(me.right)], shown, told, b0, b1, b2: read() }
  })
  expect(band.crowded, 'premise: the article takes the corner, so the player is told to step aside').toBe(true)
  expect(band.you[1] > band.lead && band.you[0] < band.lead + 200, `premise: the player stands over the index's column (from ${band.lead}px; the player ${band.you})`).toBe(true)
  expect(band.shown, 'premise: shown again, the player is painted').toBe('visible')
  expect(band.told, 'premise: the app\'s own toggle tells him to step aside').toBe(true)
  expect(band.b0, 'premise: the shown player ends the band').not.toBe(band.b2)
  expect(band.b1, 'the pass his toggle asks for writes the band his fade leaves').toBe(band.b2)
})

// D-368 + D-325 (orchestrator D-370 (2)): once a question is published, nothing may mount above it and move its
// answers. Layout C puts a node's current card above the question on a phone and beside it on a desktop (which moves
// the question sideways), and the film rides the node's content chunk, which can land after the article: H132's
// probe moved a live phone question 520 -> 752 when a 2.6s chunk landed. The hold waits for the chunk inside its
// 800ms ceiling, so the question publishes with its film in place; past the ceiling the parts publish pinned and the
// late film waits for the player's own input (D-352 S2). Control: d370-late-film-unheld (app runner).
for (const [label, delay] of [['400ms', 400], ['2.6s, past the ceiling', 2600]] as const) for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`${width}px a film chunk landing after ${label} never moves the published answers`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => {
      const w = window as any, out: any[] = (w.__lateFilm = [])
      const tick = () => {
        const a = w.__neural, c = a?._landEl, f = a?._landFilmEl
        const live = !!c && c.isConnected && !c.hasAttribute('data-reader-pending') && getComputedStyle(c).visibility === 'visible'
        // U47 d: the published tap target is Answer for Points while the question asks, then the answers.
        const opt = live ? c.querySelector('[data-land-ask-go]') || c.querySelector('[data-land-mc-opt]') : null, b = opt?.getBoundingClientRect()
        if (a) out.push({ answer: b && b.height ? [Math.round(b.left), Math.round(b.top)] : null, card: c || null,
          film: !!f && f.isConnected && !f.hidden && f.getClientRects().length > 0 && getComputedStyle(f).visibility !== 'hidden' })
        if (!w.__lateFilmStop) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    const j = journey(page)
    let held = 0, passed = 0
    await j.boot('/Positions/Mount/Top', { beforeNavigate: async () => {
      await page.route('**/static/neural/content/*.json', async route => {
        held++; const asked = Date.now()
        // Past the ceiling = after the app has published the card without it (`_filmHold.done`), and 2.6 s after the request at least. The
        // ceiling counts from the layout of the card that shows, and an opening builds the card up to five times before its board comes
        // (v1.422.0): on a slow machine 2.6 s from the request were inside it, and the film was rightly in place with the question.
        if (delay > 800) await page.waitForFunction(() => { const F = (window as any).__neural?._filmHold; return F?.done && F.card === (window as any).__neural._landEl }, undefined, { timeout: 30_000 }).catch(() => {})
        await new Promise(r => setTimeout(r, Math.max(delay > 800 ? 300 : 0, asked + delay - Date.now()))); await route.continue(); passed++
      })
    } })
    await expect(page.locator(READY)).toBeVisible()
    await expect.poll(() => held > 0 && passed === held, { message: 'premise: the content chunk was held and let through', timeout: 40_000 }).toBe(true)
    // looked at for 1.5 s from there, and for more than five frames of the open question, however slowly the machine draws them
    const seen = await page.evaluate(() => (window as any).__lateFilm.length)
    await page.waitForTimeout(1500)
    await expect.poll(() => page.evaluate(n => { const w = window as any, card = w.__neural._landEl
      return w.__lateFilm.slice(n).filter((x: any) => x.card === card && x.answer).length }, seen), { message: 'premise: the question was published', timeout: 20_000 }).toBeGreaterThan(5)
    const T = await page.evaluate(() => { const w = window as any, card = w.__neural._landEl
      return w.__lateFilm.filter((x: any) => x.card === card).map((x: any) => ({ answer: x.answer, film: x.film })) })
    expect(held, 'premise: the content chunk was held').toBeGreaterThan(0)
    const live = T.filter((x: any) => x.answer)
    expect(live.length, 'premise: the question was published').toBeGreaterThan(5)
    expect([...new Set(live.map((x: any) => x.answer.join()))], 'the published answers never move (U47 d: Answer for Points while asking)').toHaveLength(1)
    if (delay < 800) {
      expect(live[0].film, 'inside the ceiling the question publishes with its film in place').toBe(true)
      return
    }
    expect(live.some((x: any) => x.film), 'past the ceiling the late film does not mount while the question is live').toBe(false)
    const mc = await j.landQuestion()
    expect(mc, 'premise: a multiple-choice question').not.toBeNull()
    await j.openQuestion() // U47 d: answering is an explicit play action.
    await j.clickByMouse(`[data-land-mc-opt="${mc!.correct}"]`, 'answer the question where it sits')
    await expect.poll(() => page.evaluate(() => { const f = (window as any).__neural._landFilmEl
      return !!f && f.getClientRects().length > 0 && getComputedStyle(f).visibility !== 'hidden' }), 'the late film shows after the player answers').toBe(true)
  })
}
