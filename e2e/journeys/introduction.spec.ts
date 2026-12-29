import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { journey, collectConsoleErrors } from "../dsl"
import { openChoiceVideo } from "../fixtures/video-cards"

/**
 * THE INTRODUCTION IN THE BROWSER (v1.430.0): neural/src/intro.src.js and its three tellings. What is drawn, kept and counted is
 * tests/intro_draw.test.mjs, when it begins tests/intro_core.test.mjs; here is what a newcomer sees and presses, start to end.
 *
 * The group is forced through the rig (`onboarding`, one draw), never by chance, and `__NG_INTRO__` lets the story come in test mode at
 * all: every other journey runs without it. The app's clock is the rails' (`advance`), so a pump in the page drives it while the story
 * waits in real time, as it does for a visitor. Until v1.430.2 the third step was one of the app's questions; now it is a choice of side, and
 * no question is shown (`watch` looks for one in every frame). THE FILM HAS NO LAST SCREEN (v1.435.9): five steps are told, the sixth is the
 * game itself (`endsInGame`). Presses are at measured coordinates and refuse a covered button (`press`).
 * The statistics are an array, the real loader's own queue (path-visit-telemetry.spec.ts says why), so a keyed build reads the same.
 */

type W = any
const U = { today: 0.1, light: 0.3, film: 0.6, map: 0.9 } as const
type Group = keyof typeof U
const TITLE = "#ng-intro [data-words]:not(.ngi-out) h2"
/** what each telling has pressed, by step; "" is anywhere */
const GO: Record<string, Record<string, string>> = {
  film: { 1: "", 2: "", 3: ".ngi-side", 5: ".ngf-go", after: "" },
  light: { 1: ".ngl-hit", 2: ".ngl-hit", 3: ".ngi-side", 5: ".ngl-hit", after: ".ngl-hit", 6: ".ngl-w button" },
  map: { 1: ".ngm-hit", 2: ".ngm-hit", 3: ".ngi-side", 5: ".ngm-hit", after: ".ngm-hit", 6: ".ngm-w button" },
}
/** how often each move is tried from the story's place, in 100: the content's own word */
const MOVES = JSON.parse(readFileSync("content/Positions/Side Control.json", "utf8")), triedOn = (side: string): Record<string, number> => Object.fromEntries(MOVES[side].transitions.map((t: any) => [t.transition, t.attempt_probability.nogi || 0]))
const TRIED = triedOn("top")
const TITLES: Record<string, RegExp[]> = {
  film: [/This is jiu-jitsu/, /You start here, on top/, /Every technique has two sides/, /Your turn/, /Stop in the green/],
  light: [/Jiu-jitsu on one map/, /You are here/, /Every technique has two sides/, /Pick your first move/, /The needle decides/, /This is yours now/],
  map: [/Jiu-jitsu on one map/, /You are here/, /Every technique has two sides/, /Pick your first move/, /The needle decides/, /This is yours now/],
}

/** The app's clock, and what stood on the screen before the story's first words: every place the game was at, and every part of a landing that could be seen. */
const pump = () => {
  const w = window as W, first = (w.__first = { places: [] as string[], seen: [] as string[], words: false, word: "" })
  const cut = (e: Element | null): boolean => !!e && (getComputedStyle(e).clipPath === "inset(0px 0px 100%)" || cut(e.parentElement))
  w.__pump = setInterval(() => {
    const a = w.__neural; if (!a?.nodes?.length || a.__ngDestroyed) return
    a.advance(50); if (first.words ||= !!document.querySelector("#ng-intro [data-words]")) return
    first.word ||= [...document.querySelectorAll("p[role=status]")].map((e) => e.textContent!).find((t) => /^Setting up/.test(t)) || ""
    const at = a.currentPos != null && a.nodes[a.currentPos]?.id; if (at && at !== first.places.at(-1)) first.places.push(at)
    for (const s of ["#reader-hand-body", ".ng-optionrow", ".ng-landcard", ".ng-landfilm", ".ng-reader-article"]) for (const e of document.querySelectorAll(s))
      if (!first.seen.includes(s) && e.childElementCount && e.getBoundingClientRect().height > 1 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true } as any) && !cut(e)) first.seen.push(s)
  }, 50)
}
/** ONE LOOK AT EVERY STEP, taken in the page once its words stand (a caption goes on by itself, so no round trip may come between).
 *  SKIP IS A BUTTON ONE SEES (v1.435.9): light letters in a light edge, round, large enough for a finger, in the corner. Every point of it is its own (`lost`, of `points` looked at),
 *  and it covers nothing one reads, presses or waits for (`on`): the words, the cards, the needle's ring, a name tag, a name the map writes (`names`, this frame's).
 *  A STORY SHOWS ONLY WHAT IT NAMES (`beside`): everything else of the page that has words, a picture or a control of its own, is on the screen and is not held back. The map is two
 *  canvases of its own; the hand is the step's where it is asked for. (The page's list of contents hangs beside the reader, not in it, where the window is wide: it stood in the picture.) */
const inspect = () => {
  const w = window as W
  w.__inspect = (names: any[], allowed: string) => {
    const a = w.__neural, cut = (e: Element | null): boolean => !!e && (getComputedStyle(e).clipPath === "inset(0px 0px 100%)" || cut(e.parentElement)), faint = (e: Element | null): number => (e ? +getComputedStyle(e).opacity * faint(e.parentElement) : 1)
    const every = [...document.body.querySelectorAll<HTMLElement>("*")].filter((e) => !e.closest("#ng-intro") && e !== a.canvas && e !== a._wayG?.canvas && ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || /^(IMG|VIDEO|svg|CANVAS|BUTTON|INPUT)$/.test(e.tagName)))
    const seen = every.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 1 && r.left < innerWidth - 1 && r.bottom > 1 && r.top < innerHeight - 1 && (e as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && faint(e) > 0.05 && !cut(e) && !(allowed && e.closest(allowed)) })
    const beside = seen.map((e) => `${e.tagName}.${String((e as any).className?.baseVal ?? e.className).split(" ")[0] || e.parentElement?.className} "${(e.textContent || "").trim().slice(0, 30)}"`).slice(0, 6)
    const e = document.querySelector<HTMLElement>("#ng-intro .ngi-skip"); if (!e) return { looked: every.length, beside, skip: null, points: 0, names: 0 }
    const b = e.getBoundingClientRect(), s = getComputedStyle(e), light = (c: string) => { const [r, g, u, o = 1] = c.match(/[\d.]+/g)!.map(Number); return (o * (r + g + u)) / 765 }, lost: string[] = [], R = b.height / 2; let points = 0
    for (let x = b.left + 1; x < b.right; x += 4) for (let y = b.top + 1; y < b.bottom; y += 4) {
      if (Math.hypot(Math.max(0, b.left + R - x, x - b.right + R), y - b.top - R) > R - 1) continue   // (outside its round ends)
      points++; const h = document.elementFromPoint(x, y); if (h !== e && lost.length < 4) lost.push(`${Math.round(x)},${Math.round(y)}: ${h?.outerHTML.slice(0, 60)}`)
    }
    const range = (q: Element) => { const r = document.createRange(); r.selectNodeContents(q); return r.getBoundingClientRect() }, box = (what: string, r: DOMRect) => ({ what, l: r.left, r: r.right, t: r.top, b: r.bottom })
    const bar = document.querySelector("#ng-intro .ngf-shut .ngf-top")?.getBoundingClientRect().bottom ?? 0, all = [
      ...[...document.querySelectorAll("#ng-intro [data-words] :is(h2,p,button)")].map((q) => box("words: " + q.textContent, range(q))), ...[...document.querySelectorAll("#ng-intro .ngm-tag span")].map((q) => box("tag: " + q.textContent, q.getBoundingClientRect())),
      ...[...document.querySelectorAll("[data-tech]")].filter((q) => q.getClientRects().length && !cut(q)).map((q) => box("card: " + (q as HTMLElement).dataset.tech, q.getBoundingClientRect())), ...names.filter((n: any) => n.b > bar)]
    if (a._sweep) { const n = a.nodes[a._sweep.idx], z = a.W / a.cam.vw, c = a.canvas.getBoundingClientRect(), x = (n.x - a.cam.cx) * z + a.W / 2 + c.left, y = (a._LY(n) - a.cam.cy) * z + a.H / 2 + c.top, k = 24 * z; all.push({ what: "the needle", l: x - k, r: x + k, t: y - k, b: y + k }) }
    return { looked: every.length, beside, points, names: names.length, skip: { word: e.textContent, kept: a._nameBlocks().blocks.some((q: any) => q.el === e), tall: b.height >= 44, corner: b.top >= 4 && b.top <= 24 && innerWidth - b.right >= 4 && innerWidth - b.right <= 28, edge: parseFloat(s.borderTopWidth) >= 1 && s.borderTopStyle === "solid" && light(s.borderTopColor) > 0.4, round: parseFloat(s.borderTopLeftRadius) >= b.height / 2 - 1, letters: light(s.color) > 0.85 && parseFloat(s.fontSize) >= 15,
      lost, on: all.filter((q) => q.l < b.right && q.r > b.left && q.t < b.bottom && q.b > b.top).map((q) => q.what) } }
  }
}
const SEEN = { word: "Skip", kept: true, tall: true, corner: true, edge: true, round: true, letters: true, lost: [], on: [] }
/** Every frame the page draws while a story stands: where each of its words is, what it says of the move while it happens, and what lies under that. */
const watch = () => {
  const w = window as W, place = new Map<Element, number[]>(), under = new Map<string, number[]>(), log = (w.__watch = { frames: 0, names: 0, titles: [] as string[], lines: [] as string[], off: [] as string[], moved: [] as string[], news: [] as string[], over: [] as string[], ground: [] as string[], way: "", room: 0, away: 0, needle: 0, won: 0, dark: 0, black: [] as string[], marks: 0, asked: [] as string[], place: [] as string[], skip: [] as string[], skips: 0, steps: {} as Record<string, any>, back: [] as number[], last: null as any, aim: null as any }); let stood: any = null; let left: number | null = null
  const small = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!
  const note = (list: string[], text: string) => { if (list.length < 8 && !list.includes(text)) list.push(text) }
  const opacity = (e: Element | null): number => (e ? +getComputedStyle(e).opacity * opacity(e.parentElement) : 1), text = (e: Element) => (e.textContent || "").trim().replace(/\s+/g, " "); w.__title0 = () => { const e = [...document.querySelectorAll("#ng-intro [data-words]:not(.ngi-out) h2")].at(-1); return e ? text(e) : "" }; w.__title = w.__title0
  const cut = (e: Element | null): boolean => !!e && (getComputedStyle(e).clipPath === "inset(0px 0px 100%)" || cut(e.parentElement))
  const box = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }
  const app = () => document.querySelector<HTMLElement>(".ng-evtoast"), news = () => { const e = app(); return e && text(e) && opacity(e) > 0.05 && getComputedStyle(e).clipPath === "none" ? e : null }
  /** The line of what happens, whoever writes it. */
  const line = () => [document.querySelector("#ng-intro .ngi-now"), news()].filter((e): e is HTMLElement => !!e && opacity(e) > 0.3)
  const look = () => {
    requestAnimationFrame(look); const root = document.querySelector("#ng-intro"), a = w.__neural
    // the film's last frame: its words, where the player stands and how far its line has come
    const gold = root?.querySelector(".ngf-line")?.getBoundingClientRect(); if (gold && a?.nodes && w.__title0()) log.last = { title: w.__title0(), at: a.currentPos, line: Math.round(gold.width - innerWidth) }
    // the page given back: where the story's last flight goes (its own hold on the camera, which is gone with it), and where the hand's upper edge stands, frame by frame
    if (root && a?._camHoldTarget) log.aim = { cy: a._camHoldTarget.cy, vw: a._camHoldTarget.vw, at: a.currentPos }; if (root) log.back = []   // (of the last story, where a test plays two)
    if (!root && log.frames && log.back.length < 400) { const h = document.querySelector("#reader-hand-body")?.getBoundingClientRect(); if (h?.height) log.back.push(Math.round(h.top)) }
    if (!root || !a?.nodes) return; log.frames++
    for (const e of root.querySelectorAll("h2,p:not(.ngi-sr),button,.ngm-tag span")) {
      if (!text(e) || opacity(e) < 0.05) continue; const r = box(e), q = e.getBoundingClientRect(), was = place.get(e) || (place.set(e, [q.left, q.width]), [q.left, q.width])
      if (e.tagName === "H2" && log.titles.at(-1) !== text(e)) log.titles.push(text(e))
      // (15: a word comes from 14 px below its place)
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -15 || r.bottom > innerHeight + 15) note(log.off, `${text(e)}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`)
      if (Math.abs(q.left - was[0]) > 1.5 || Math.abs(q.width - was[1]) > 1.5) note(log.moved, text(e))
    }
    // Skip, for as long as it is there: its middle is its own, whatever flies, comes or goes
    const skip = root.querySelector(".ngi-skip"), b = skip?.getBoundingClientRect(); if (skip && b) { log.skips++; const on = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (on !== skip) note(log.skip, `${log.titles.at(-1)}: ${on?.outerHTML.slice(0, 70)}`) }
    // each step once, as it stands: its words at rest for a third of a second, and the map's names of a frame drawn since (at the needle, and under a phone's panel, it writes none)
    const says = w.__title0(), words = root.querySelector("[data-words]:not(.ngi-out)")
    if (!says || stood?.says !== says || words!.getAnimations({ subtree: true }).some((q) => q.playState === "running")) { if (stood?.names) w.__names = null; stood = says ? { says, since: performance.now(), names: false } : null }
    else if (!log.steps[says] && performance.now() - stood.since > 330) {
      if (!stood.names) { stood.names = true; w.__names = []; a.requestFrame("test") }
      else if (w.__names?.length || performance.now() - stood.since > 700) { log.steps[says] = w.__inspect(w.__names, /^(Your turn|Pick your first|(Now )?[Ff]inish it)/.test(says) ? "#reader-hand-body,.ng-optionrow,[data-hand-close]" : ""); w.__names = null }
    }
    // no question of the app's, its answers or its clock; and what the story says, or has read out, never calls a side or a dot a "place"
    // (from this story's own first words on: what stood before a story asked for in Settings fades away under it)
    if ((root as W).__words ||= !!root.querySelector("[data-words] h2")) for (const e of document.querySelectorAll(".ng-landcard,.ng-landstack,[data-land-nav],[data-land-q],[data-land-mc-opt]")) if (e.getClientRects().length && opacity(e) > 0.05 && !cut(e)) note(log.asked, `${log.titles.at(-1)}: ${e.className || e.tagName}`)
    for (const t of [root.textContent!, ...[root, ...root.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")!)]) if (/place/i.test(t)) note(log.place, t.trim().slice(0, 90))
    // `light`: its dark, looked at in cells of about 10 px. While it is up there is a hole in it, or the light itself
    const veil = root.querySelector<HTMLCanvasElement>(".ngl")
    if (veil?.width) {
      const W = Math.round(innerWidth / 10), H = Math.round(innerHeight / 10); small.canvas.width = W; small.canvas.height = H; small.drawImage(veil, 0, 0, W, H)
      const d = small.getImageData(0, 0, W, H).data; let most = 0, least = 255, bright = 0; for (let i = 0; i < d.length; i += 4) { most = Math.max(most, d[i + 3]); least = Math.min(least, d[i + 3]); bright = Math.max(bright, d[i]) }
      if (most > 150) { log.dark++; if (least > most / 2 && bright < 60) note(log.black, `after "${log.titles.at(-1)}": ${[most, least, bright]}`) }
    }
    log.marks = Math.max(log.marks, a._marks?.length || 0)
    const mine = root.querySelector(".ngi-now"), up = news(); if (mine && text(mine) && log.lines.at(-1) !== text(mine)) log.lines.push(text(mine)); if (up) note(log.news, text(up))
    const bar = root.querySelector(".ngf-shut .ngf-low"); if (mine && (box(mine).top < innerHeight / 2 || bar && !bar.getAnimations().length && box(mine).top < bar.getBoundingClientRect().top)) note(log.ground, text(mine))
    // the light of a move on its way: how long at most, by the app's clock, it was off the picture (the camera catches up with it)
    const p = mine && a.pulse && !a.pulse.done ? a.headPos() : null
    if (p) { const s = a.W / a.cam.vw, x = (p.x - a.cam.cx) * s + a.W / 2, y = (p.y - a.cam.cy) * s + a.H / 2 + a.canvas.getBoundingClientRect().top; left = x > 0 && x < innerWidth && y > (root.querySelector(".ngf-shut .ngf-top")?.getBoundingClientRect().bottom ?? 0) && y < box(mine!).top ? null : left ?? a.now; if (left != null) log.away = Math.max(log.away, a.now - left) } else left = null
    // how wide the picture is at the needle, and at its widest while a finish works
    if (a._sweep) log.needle = a.cam.vw; if (mine && / works$/.test(text(mine)) && a.nodes[a.currentPos]?.ty === "submissions") log.won = Math.max(log.won, a.cam.vw)
    // the opponent's way, framed: every orb of it over the line and under what lies at the top
    const c = a._chain; if (c?.opp != null && c.out == null && mine) {
      const s = a.W / a.cam.vw, y0 = a.canvas.getBoundingClientRect().top, top = Math.max(0, root.querySelector(".ngf-shut .ngf-top")?.getBoundingClientRect().bottom ?? 0), low = box(mine).top
      const at = a._chainIdxs().map((i: number) => [(a.nodes[i].x - a.cam.cx) * s + a.W / 2, (a._LY(a.nodes[i]) - a.cam.cy) * s + a.H / 2 + y0]); log.room = Math.min(...at.map((q: number[]) => q[1] - top)); if (log.way !== "seen") log.way = at.every(([x, y]: number[]) => x > 0 && x < innerWidth && y > top && y < low) ? "seen" : JSON.stringify({ at: at.map((q: number[]) => q.map(Math.round)), top: Math.round(top), low: Math.round(low) })
    }
  }
  requestAnimationFrame(look)
  // the names the map writes, as it writes them
  const P = CanvasRenderingContext2D.prototype, was = P.fillText
  P.fillText = function (this: CanvasRenderingContext2D, t: string, x: number, y: number, ...more: any[]) {
    if (w.__names && w.__neural?.canvas === this.canvas && this.globalAlpha > 0.1) { const m = this.measureText(t), k = this.getTransform(), c = this.canvas.getBoundingClientRect(), z = c.width / this.canvas.width; w.__names.push({ what: t, l: (k.a * (x - m.actualBoundingBoxLeft) + k.e) * z + c.left, r: (k.a * (x + m.actualBoundingBoxRight) + k.e) * z + c.left, t: (k.d * (y - m.actualBoundingBoxAscent) + k.f) * z + c.top, b: (k.d * (y + m.actualBoundingBoxDescent) + k.f) * z + c.top }) }
    // (behind the film's lower bar nothing is seen; and a name may pass behind the line's dark ground as the camera flies, 0.4 s at most: none stays there)
    const bar = document.querySelector("#ng-intro .ngf-shut .ngf-low")?.getBoundingClientRect().top ?? 1e9, now = w.__neural?.now
    const e = w.__neural?.canvas === this.canvas && this.globalAlpha > 0.3 && document.querySelector("#ng-intro") ? line() : []
    if (e.length) {
      log.names++; const m = this.measureText(t), k = this.getTransform(), c = this.canvas.getBoundingClientRect(), z = c.width / this.canvas.width
      const l = (k.a * (x - m.actualBoundingBoxLeft) + k.e) * z + c.left, r = (k.a * (x + m.actualBoundingBoxRight) + k.e) * z + c.left, o = (k.d * (y - m.actualBoundingBoxAscent) + k.f) * z + c.top, u = (k.d * (y + m.actualBoundingBoxDescent) + k.f) * z + c.top
      for (const q of e) { const b = box(q); if (l < b.right && r > b.left && o < b.bottom && u > b.top) { const k = `"${text(q)}" on "${t}"`, s = under.get(k); if (o > bar) continue; if (s && now - s[1] < 0.15) s[1] = now; else under.set(k, [now, now]); if (s && s[1] - s[0] > 0.4) note(log.over, k) } }
    }
    return (was as any).call(this, t, x, y, ...more)
  }
}
/** What `watch` saw from the first words to the last. `hit`: where the needle came to rest. */
async function watched(page: Page, g: string, hit: boolean, from = 1, move = "finish") {
  // (it looks once a frame, and frames come seldom on a busy machine: the last title may be on the screen and not in its list yet)
  await expect.poll(() => page.evaluate(() => { const w = window as W; return !document.querySelector("#ng-intro") || w.__watch.titles.at(-1) === w.__title() }), { message: "premise: the last title has been looked at" }).toBe(true)
  const s = await page.evaluate(() => (window as W).__watch); expect(s.frames, "premise: the story was looked at").toBeGreaterThan(100); expect(s.titles.length, "premise: its titles were seen: " + s.titles.join(" | ")).toBeGreaterThanOrEqual((g === "film" ? 7 : 8) - from); expect(s.names, "premise: the map wrote names while a line of what happens stood").toBeGreaterThan(20)
  expect(s.off, "every title and line is on the screen in every frame it takes").toEqual([]); expect(s.moved, "words stand still, whatever the camera does").toEqual([])
  expect(s.over, "what happens is never written over a name on the map, and none comes to rest under it").toEqual([]); expect(s.news, "...nor twice: the app's own line of it is away").toEqual([]); expect(s.ground, "...and stands low, under the picture, in the film on its own bar").toEqual([])
  expect(s.skips, "premise: Skip was looked at").toBeGreaterThan(100); expect(s.skip, "nothing lies over Skip in any frame, a move on its way included").toEqual([])
  for (const [t, is] of Object.entries<any>(s.steps)) {
    expect(is.looked, "premise: the page was looked at").toBeGreaterThan(50); if (g === "light" && !is.skip) continue   // (its last step is the side panel's own)
    expect(is.beside, `nothing of the page that is not the story's is seen at "${t}"`).toEqual([])
    if (is.skip) { expect(is.points, "premise: Skip was looked at point by point").toBeGreaterThan(100); expect(is.skip, `Skip is a button one sees, nothing over it and nothing under it, at "${t}"`).toEqual(SEEN) }
  }
  expect(Object.values<any>(s.steps).filter((q) => q.names).length, "premise: the map's names were looked at").toBeGreaterThan(2)
  expect(Object.values<any>(s.steps).filter((q) => q.skip).length, "premise: every step with a Skip was looked at: " + Object.keys(s.steps).join(" | ")).toBeGreaterThanOrEqual(7 - from)
  expect(s.asked, "no question, answer or clock of one is shown in a story").toEqual([]); expect(s.place, "a side or a dot is never called a place, nor read out as one").toEqual([])
  const caught = s.titles.some((t: string) => /They have you/.test(t)), want = hit ? [/^You go for /, /^Your .+ works$/, ...(move === "finish" ? [] : [/^You are (still )?in /])] : [/^You go for /, /^Your .+ (failed|was countered)$/, /^Opponent goes for /, caught ? /^You are caught in / : /^You are (still )?in /]
  let i = 0; for (const t of s.lines) if (want[i]?.test(t)) i++
  expect(i < want.length ? { said: s.lines, missing: String(want[i]) } : "all", "what the move does is told where the words stand, while it happens").toBe("all")
  expect(s.lines.filter((t: string) => t.split(/\s+/).length > 10 || / from |:/.test(t)), "...one short line at a time").toEqual([])
  expect(s.away, "the picture goes with the move: seconds its light was out of sight").toBeLessThan(0.8)
  if (hit && move === "finish") { expect(s.won, "premise: a finish worked").toBeGreaterThan(0); expect(s.won / s.needle, "a win is shown where it happens: the picture does not swing out and back").toBeLessThan(4) }   // (the last words' own picture is up to 2.5 times the needle's; a swing was 29)
  if (!hit) expect(s.way, "the opponent's way is seen, over that line").toBe("seen")
  if (g === "light") { expect(s.dark, "premise: the dark was looked at").toBeGreaterThan(40); expect(s.black, "something is lit in every frame while the dark is up").toEqual([]) }
  expect(s.marks, "the map's edge has no marks while a story stands").toBe(0)
}
/** What a newcomer saw land before the first words. */
const landed = (page: Page) => page.evaluate(() => { const { places, seen } = (window as W).__first; return { places, seen } })
const ALONE = { places: ["Positions/Side-Control"], seen: [] }

/** After a missed finish, by the draws `outcome` and `opp-finish`: the attack still stands and the opponent escapes from it; it was countered, and the opponent
 *  goes for a finish (the player is caught) or for a place. */
const OPP = { escape: [0.001, 0.999], finish: [0.95, 0], place: [0.95, 0.999] }
/** A newcomer's page: nothing saved, the statistics' queue, the group rigged, and the clock running once the rig is in. */
async function arrive(page: Page, path: string, group: Group | null, opts: Record<string, any> = {}) {
  const j = journey(page)
  const { roll = 0.01, opp, loaded = false, stay = true, ...boot } = opts   // `stay`: the film's last words, which go by themselves after 3.2 s, stand until they are pressed: a slow machine would read them too late.
  // `opp`: what comes after a miss, one of `OPP`
  // `loaded`: the library itself, not its queue: a draw still in the queue of a page that is gone is told by nobody (intro_draw, 6)
  await page.addInitScript(({ loaded, u }) => {
    const w = window as W, q: any = (w.posthog = []); w.__NG_INTRO__ = true; if (u) w.__NEURAL_RIG = { onboarding: [u] }   // before the app starts: the front page asks at once
    q.capture = (...a: any[]) => q.push(["capture", ...a]); q.register = () => {}
    // ...and what it was told outlives the page, as what the library sends does
    if (loaded) q.capture = (...a: any[]) => { sessionStorage.setItem("__told", JSON.stringify([...JSON.parse(sessionStorage.getItem("__told") || "[]"), ["capture", ...a]])); return q.push(["capture", ...a]) }
    if (loaded) Object.assign(q, { __loaded: true, config: {}, set_config: (c: any) => Object.assign(q.config, c) })
  }, { loaded, u: group && U[group] })
  await j.boot(path, { keepTutorial: true, seedRolls: { resolve: [roll, roll], ...(opp && { outcome: Array(6).fill(opp[0]), "opp-finish": [opp[1], opp[1]], "opp-sub-pick": [0, 0], "opp-pick": [0, 0] }) }, ...boot })
  await page.evaluate(pump); await page.evaluate(inspect); await page.evaluate(watch)
  if (stay) await page.evaluate(() => { const w = window as W, real = w.setTimeout; w.__held = 0; w.setTimeout = (f: any, ms: number, ...x: any[]) => real(f, ms === 3200 ? (w.__held++, 6e5) : ms, ...x) })
  return j
}
const sent = (page: Page) => page.evaluate(() => ((window as W).posthog.__loaded ? JSON.parse(sessionStorage.getItem("__told") || "[]") : [...(window as W).posthog]).filter((c: any) => c[0] === "capture" && /^neural_onboarding_/.test(c[1]))
  .map((c: any) => [c[1].slice(18), c[2].step, c[2].side, c[2].why].filter((x) => x != null).join(" ")))
const key = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("bjj_onboarding") || "null"))
const files = (page: Page) => page.evaluate(() => performance.getEntriesByType("resource").map((r) => (r.name.match(/\/app\/(intro[\w-]*)\.js/) || [])[1]).filter(Boolean).sort())

/** A finger or a mouse at the middle of what `sel` shows, once it stands still and nothing lies over it. "" is the middle of the screen. */
async function press(page: Page, sel: string) {
  const at = async () => page.evaluate((s) => {
    if (!s) return { x: innerWidth / 2, y: innerHeight / 2, ok: true }
    const e = [...document.querySelectorAll(s)].find((q) => q.getClientRects().length), r = e?.getBoundingClientRect(); if (!e || !r) return null
    const x = Math.min(innerWidth - 4, Math.max(4, r.left + r.width / 2)), y = r.top + Math.min(r.height / 2, 30), hit = document.elementFromPoint(x, y)
    return { x, y, ok: !!hit && (e === hit || e.contains(hit)), over: hit?.outerHTML.slice(0, 90) }
  }, sel)
  let was: any = null
  await expect(async () => { const p: any = await at(), same = !!was && !!p && Math.hypot(p.x - was.x, p.y - was.y) < 1; was = p; expect(p, sel + " is on the page").toBeTruthy(); expect(p.ok, sel + " is under " + p.over).toBe(true); expect(same, sel + " stands still").toBe(true) }).toPass({ timeout: 30_000, intervals: [120] })
  if (await page.evaluate(() => matchMedia("(pointer:coarse)").matches)) await page.touchscreen.tap(was.x, was.y); else await page.mouse.click(was.x, was.y)
}
const title = (page: Page, re: RegExp) => expect(page.locator(TITLE).last()).toHaveText(re, { timeout: 60_000 })
/** Everything the words' own box holds is on the screen, and the step has been looked at whole (`inspect`). */
const onScreen = (page: Page, step: string) => expect.poll(() => page.evaluate(() => {
  const e = document.querySelector("#ng-intro [data-words]:not(.ngi-out)"); if (!e) return "no words"
  const bad = [...e.querySelectorAll("h2,p,button")].map((x) => x.getBoundingClientRect()).filter((r) => r.width && (r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1))
  return bad.length ? JSON.stringify(bad[0]) : (window as W).__watch.steps[(window as W).__title()] ? "" : "not looked at yet"
}), { message: "the words of step " + step + " are on the screen", timeout: 20_000, intervals: [60, 60, 100, 100, 200] }).toBe("")

/** The place's own dot (the lift the frame draws it with) is on the screen and over the hand's upper edge, where a hand is shown. */
const clear = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, n = a.nodes[a.currentPos], y = a.canvas.getBoundingClientRect().top + a.H / 2 + (a._LY(n) - a.cam.cy) * (a.W / a.cam.vw)
  const tops = [...document.querySelectorAll("#reader-hand-body")].filter((e) => e.getClientRects().length && getComputedStyle(e).clipPath === "none").map((e) => e.getBoundingClientRect().top)
  return y > 0 && y < Math.min(innerHeight, ...tops) - 8 ? "" : JSON.stringify({ y: Math.round(y), hand: tops.map(Math.round) })
})

const CARD = ".ng-opttray [data-tech], [data-tech]"
/** The page a story gives back is laid out before it is seen: from its first frame on no card of the hand jumps. */
async function still(page: Page) {
  await page.waitForTimeout(700); const tops = await page.evaluate(() => (window as W).__watch.back as number[])
  expect(tops.length, "premise: the hand was looked at, frame by frame").toBeGreaterThan(5); expect(Math.max(...tops) - Math.min(...tops), "the cards stand still from the first frame, in px").toBeLessThanOrEqual(2)
}
/** THE FILM ENDS IN THE GAME: from its last words on there is no screen, no word and no press more. The player stands where the roll has led, with cards to play; the line at the
 *  foot is at its end, what is told aloud is told once, and the keys are where they are after a Skip. `press`: the last words pressed away, or left to go by themselves. */
async function endsInGame(page: Page, { press: away = true, won = false, study = false } = {}) {
  const now = () => page.evaluate(() => (window as W).__watch.last); let last = await now()
  if (away) { expect(await page.evaluate(() => (window as W).__held), "premise: the last words stand until they are pressed").toBe(1); expect(last.line, "the gold line at the foot reaches its end").toBe(0); await press(page, GO.film.after) }
  await expect(page.locator("#ng-intro"), "the film ends in the game, with nothing to press away").toHaveCount(0, { timeout: 20_000 }); await givenBack(page); await expect(page.locator(".ngf-bar,.ngf-end")).toHaveCount(0)
  if (!away) { last = await now(); expect(last.line, "the gold line at the foot reaches its end").toBe(0) }
  expect(await page.evaluate(() => (window as W).__watch.titles.at(-1)), "no words come after the last ones").toBe(last.title)
  expect(await page.evaluate(() => document.activeElement === document.body), "the keys are the page's, as after a Skip").toBe(true)
  await expect(page.getByRole("status").filter({ hasText: "The introduction is over. The game is yours." }), "its end is told aloud, in one short line").toHaveCount(1)
  if (!won) {
    expect(await page.evaluate(() => (window as W).__neural.currentPos), "the player stands where the roll has brought them").toBe(last.at); await still(page)
    expect(await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], t = a.rollCamTarget(n, false, n.idx), was = (window as W).__watch.aim, y = (c: any) => ((a._LY(n) - c.cy) * a.W) / c.vw; return { place: was.at === a.currentPos, off: Math.abs(y(t) - y(was)) > 4 ? Math.round(y(t) - y(was)) : 0, nearer: Math.abs(t.vw / was.vw - 1) > 0.03 ? t.vw / was.vw : 1 } }), "the film's last flight goes to where the app itself frames the place").toEqual({ place: true, off: 0, nearer: 1 })
  }
  // (a study's finish is no win: the app keeps its page there, and one press for a new roll in the hand's place)
  if (study) return expect(page.locator("[data-study-new-roll]")).toBeVisible()
  // (a roll that is won is followed by the app's next one: at once, not after its count of seven seconds, whose own word for the win no story shows)
  if (won) expect(await page.evaluate(() => { const a = (window as W).__neural; return { counting: !!a.endZoom, next: a._rollsBegun > 0 } }), "after a win the next roll is under way").toEqual({ counting: false, next: true })
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a._optList?.length > 0 && !a._execution && !a.paused }), { message: "cards are ready, and the clock runs", timeout: 60_000 }).toBe(true)
  await press(page, CARD); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx != null || (window as W).__neural.beats.at(-1)?.beat === "commit"), { message: "and the first card plays" }).toBe(true)
}

/** Whose hand is dealt, and whether it is the content's own for that side. */
const seat = (page: Page) => page.evaluate((lists) => { const a = (window as W).__neural, n = a.nodes[a.currentPos], hand = a._optList.filter((o: any) => !o.threat).map((o: any) => a.nodes[o.idx].t); return { id: n.id.split("/")[1], side: a.playerRole, orb: n.role, cards: hand.length > 3, theirs: hand.filter((t: string) => !lists[a.playerRole].includes(t)) } }, { top: Object.keys(triedOn("top")), bottom: Object.keys(triedOn("bottom")) })
const seated = (side: string) => ({ id: "Side-Control", side, orb: side, cards: true, theirs: [] })

/** The story from step `from` to its end by finger or mouse: the film's is the game, the other two stand at their last words. */
async function play(page: Page, g: string, { from = 1, side = "top", orb = false, roll = 0.01, numbers = "", move = side === "top" ? "finish" : "place", tried = triedOn(side), away = true } = {}) {
  const T = TITLES[g]
  for (const n of [1, 2, 3]) if (from <= n) {
    await title(page, T[n - 1]); await onScreen(page, String(n))
    if (n < 3 && g !== "film") expect(await page.evaluate(() => new Set([...document.querySelectorAll("#ng-intro [data-words]:not(.ngi-out) p")].map((p) => getComputedStyle(p).color)).size), "what to press has a colour of its own").toBe(2)
    if (n < 3) await press(page, GO[g][n])
  }
  if (from <= 3) {
    // two buttons in the app's own words; in `light` and `map` the two orbs as well, each under a press of its own
    const two = await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], c = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } }
      return { sides: [...document.querySelectorAll("#ng-intro .ngi-side")].map((b) => ({ name: b.textContent, ...box(b) })), hits: [...document.querySelectorAll("#ng-intro [aria-hidden].ngl-hit,#ng-intro [aria-hidden].ngm-hit")].map(box), at: [n, a.nodes[n.pi]].sort((p: any) => (p.role === "top" ? -1 : 1)).map((q: any) => [(q.x - a.cam.cx) * s + a.W / 2 + c.left, (a._LY(q) - a.cam.cy) * s + a.H / 2 + c.top]) } })
    expect(two.sides.map((b) => b.name), "the two sides, in the app's own words").toEqual(["Top", "Bottom"]); expect(two.sides.filter((b) => b.h < 44 || b.w < 44), "...each large enough for a finger").toEqual([])
    expect(two.hits.length, "the orbs themselves").toBe(g === "film" ? 0 : 2); two.hits.forEach((h, i) => { expect(Math.min(h.w, h.h), "an orb is large enough for a finger").toBeGreaterThanOrEqual(44); expect(Math.hypot((h.l + h.r) / 2 - two.at[i][0], (h.t + h.b) / 2 - two.at[i][1]), "each press lies on its own orb, the upper on top").toBeLessThan(2) })
    if (two.hits.length) expect(two.hits[0].b, "and neither on the other").toBeLessThanOrEqual(two.hits[1].t + 1)
    // the cards' numbers held back from here on, as on a slow device: "late" for 5 s, "never" until the words of the hand stand, "part" the same but for the first card
    if (numbers) await page.evaluate((how) => {
      const w = window as W, was = new Map<Element, string>(), hold = () => { for (const c of w.__neural._optionCards || []) { if (how === "part" && c.opt === w.__neural._optList.find((q: any) => !q.threat)) continue; const e = c.card.querySelector(".ngodds"); if (e && e.textContent !== "\u2014") { was.set(e, e.textContent); e.textContent = "\u2014" } } }
      hold(); const t = new MutationObserver(hold); t.observe(document.body, { childList: true, characterData: true, subtree: true }); w.__give = () => { t.disconnect(); for (const [e, text] of was) e.textContent = text }; if (how === "late") setTimeout(w.__give, 5000)
    }, numbers)
    const deals = () => page.evaluate(() => (window as W).__neural.beats.filter((b: any) => b.beat === "options_dealt").length), was = await deals()
    await press(page, orb ? `#ng-intro [aria-hidden]${side === "top" ? "" : " ~ [aria-hidden]"}` : `.ngi-side:nth-child(${side === "top" ? 1 : 2})`)
    await title(page, T[3]); expect(await seat(page), "the player stands on the side they picked, with that side's own hand").toEqual(seated(side)); expect(await deals() - was, "who keeps their side keeps their roll; the other side is one roll more").toBe(side === "top" ? 0 : 1)
  }
  await title(page, T[3]); await onScreen(page, "4")
  expect(await page.evaluate(() => { const a = (window as W).__neural, o = a._optList.find((q: any) => !q.threat); return a._optionCards.find((c: any) => c.opt === o).card.querySelector(".ngodds").textContent }), "the number the words speak of is there").toMatch(numbers === "never" ? /^\u2014$/ : /\d/)
  if (g !== "map") await expect.poll(() => clear(page), { message: "the dot stands clear above the hand" }).toBe("")
  const said = expect(page.locator("#ng-intro [data-words]:not(.ngi-out)").last(), "a number is spoken of where there is one, late as it may come, and nowhere else")
  await (numbers === "never" ? said.not : said).toContainText("says how often it works"); if (numbers === "never") await page.evaluate(() => (window as W).__give())
  if (numbers === "part") {
    const all = (ok: RegExp) => page.evaluate((src) => { const t = [...document.querySelectorAll(".ngm-tag b")].map((b) => b.textContent!); return t.length > 2 ? t.filter((x) => !new RegExp(src).test(x)) : ["only " + t.length + " tags"] }, ok.source)
    expect(await all(/^\d+%$/), "premise: some tags have no number yet").not.toEqual([]); expect(await all(/^(\d+%)?$/), "a number that is not worked out yet is not written").toEqual([])
    await page.evaluate(() => (window as W).__give()); await expect.poll(() => all(/^\d+%$/), { message: "...and is written once it is" }).toEqual([])
    // the app gives its sums up on a slow device: a submission's card goes back to a dash (looked at after several of the tags' own readings)
    await page.evaluate(() => { const w = window as W, hold = () => { for (const c of w.__neural._optionCards) c.card.querySelector(".ngodds").textContent = "\u2014" }; hold(); w.__dash = setInterval(hold, 20) })
    await page.waitForTimeout(1500); expect(await all(/^\d+%$/), "a number once written stays, also where its card loses its own").toEqual([])
    await page.evaluate(() => { clearInterval((window as W).__dash); (window as W).__neural.paintChoiceValues() })
  }
  if (g === "map") {
    const { named, best } = await page.evaluate((tried) => { const a = (window as W).__neural, name = (o: any) => a.choiceLabel(o).replace(/^Attack /, ""), share = (o: any) => tried[a.nodes[o.idx].t]
      const all = a._optList.filter((o: any) => !o.threat).map((o: any) => [name(o), share(o)]).sort((p: any, q: any) => q[1] - p[1]), at = new Map(all as [string, number][]), named = [...document.querySelectorAll(".ngm-tag span")].map((s) => [s.firstChild!.textContent!, at.get(s.firstChild!.textContent!)] as [string, number]); (window as W).__named = named.length; return { named, best: all.slice(0, named.length) as [string, number][] } }, tried)
    expect(Object.keys(TRIED).length, "premise: the shares were read").toBeGreaterThan(20); expect(named.length, "there is a choice, of every move people do try where they are few").toBeGreaterThanOrEqual(Math.min(5, Object.values(tried).filter((n) => n >= 3).length)); expect(named.filter((t) => !(t[1] >= 3)), "no name on a move hardly anybody tries, under 3 in 100").toEqual([])
    expect(named.map((t) => t[1]).sort((p, q) => q - p), "the names are those of the moves people try most from here").toEqual(best.map((t) => t[1]))
  }
  if (g === "map") expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".ngm-tag span")].map((s) => { const r = document.createRange(); r.selectNodeContents(s); return [s.textContent, Math.round(s.getBoundingClientRect().width - r.getBoundingClientRect().width)] }).filter((q) => +q[1] < 16)), "every name tag has room for its name and number").toEqual([])
  await expect.poll(() => page.evaluate(() => { const e = [...document.querySelectorAll(".ng-landcard,.ng-landstack,[data-land-nav]")].filter((x) => x.getClientRects().length); return [e.length > 0, e.filter((x) => getComputedStyle(x).clipPath === "none").map((x) => x.className)] }), { message: "nothing of the question's card is under the words" }).toEqual([true, []])
  // `move`: a finish, as the first card of the other two tellings is, or the name on the map that people try most, which leads to a place
  if (g === "map") expect(await page.evaluate((move) => { const a = (window as W).__neural, tags = [...document.querySelectorAll(".ngm-tag")], of = (o: any) => tags.find((t) => t.querySelector("span")!.firstChild!.textContent === a.choiceLabel(o).replace(/^Attack /, ""))
    const o = a._optList.filter((o: any) => of(o) && (a.nodes[o.idx].ty === "submissions") === (move === "finish")).sort((p: any, q: any) => a._way(a.currentPos, q.idx) - a._way(a.currentPos, p.idx))[0]; of(o)?.setAttribute("data-mine", ""); return document.querySelectorAll("[data-mine]").length }, move), "premise: such a move has a name").toBe(1)
  await press(page, g === "map" ? ".ngm-tag[data-mine] span" : ".ng-opttray [data-tech], [data-tech]")
  await expect(page.locator(TITLE).last()).toHaveText(new RegExp(T[4].source + "|[Ff]inish it"), { timeout: 60_000 })
  if (/inish it/.test((await page.locator(TITLE).last().textContent()) || "")) { await press(page, g === "map" ? ".ngm-tag span" : ".ng-opttray [data-tech], [data-tech]"); await title(page, T[4]) }
  await onScreen(page, "5"); await press(page, GO[g][5])
  await title(page, roll < 0.5 ? /It worked|You won/ : /Not this time|They have you/); await onScreen(page, "after")
  if (g === "film" && !away) { await endsInGame(page, { press: false }); return watched(page, g, roll < 0.5, from, move) }   // (they go by themselves: nothing of them is read by a round trip)
  expect(await page.evaluate((sel) => { const a = (window as W).__neural, s = a.submissionNode(a.nodes[a.currentPos]), t = [...document.querySelectorAll(sel)].at(-1)!.textContent; return (!!s && a.playerRole !== s.fromRole) === (t === "They have you") }, TITLE), "that they are caught is said to who is caught, and to nobody else").toBe(true)
  expect(await page.evaluate(() => +getComputedStyle((window as W).__neural.evCenterRef.current).opacity), "the app's own word on the round's end does not lie over the move's name").toBeLessThan(0.05)
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural, l = a._lastPairLabel?.focused ? a._lastPairLabel : a._lastRichLabel?.big ? a._lastRichLabel : null, n = a.nodes[a.currentPos]; return !!l && (l.idx === n.idx || l.idx === n.pi) }), { message: "the place one is in now has its name on the map, whoever has whom" }).toBe(true)
  if (g === "light") expect(await page.evaluate(() => { const a = (window as W).__neural, l = a._lastPairLabel?.focused ? a._lastPairLabel : a._lastRichLabel, c = document.createElement("canvas").getContext("2d")!; c.font = `700 ${l.namePx}px ${a._displayFam}, sans-serif`; return Math.round(document.querySelector(".ngl-hit")!.getBoundingClientRect().right - a.canvas.getBoundingClientRect().left - l.ox - c.measureText(l.main || l.name).width) }), "the whole name of where you are is in the light").toBeGreaterThanOrEqual(8)
  if (g === "film") { await endsInGame(page, { won: roll < 0.5 && move === "finish" }); return watched(page, g, roll < 0.5, from, move) }
  await press(page, GO[g].after); await title(page, T[5]); await onScreen(page, "6"); await watched(page, g, roll < 0.5, from, move)
  if (g === "map") await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], s = a.W / a.cam.vw, x = (n.x - a.cam.cx) * s + a.W / 2, y = (a._LY(n) - a.cam.cy) * s + a.H / 2, w = document.querySelector("#ng-intro [data-words]:not(.ngi-out) h2")!.getBoundingClientRect(); return x > 0 && x < a.W && y > 0 && y < a.H && !(y > w.top && x > w.left && x < w.right) }), { message: "the player's own place is on the last map" }).toBe(true)
  if (g === "map") expect(await page.evaluate(() => new Promise((ok) => { const a = (window as W).__neural, name = a.graphName(a.nodes[a.currentPos]), got = new Set<string>(); a._fitText = function (...q: any[]) { const r = a.constructor.prototype._fitText.apply(this, q); if (q[1] === name) got.add(r); return r }
    const t = setInterval(() => a.requestFrame("test"), 50); setTimeout(() => { clearInterval(t); delete a._fitText; ok([[...got], name]) }, 700) })).then(([got, name]: any) => got.length === 1 && got[0] === name ? "whole" : JSON.stringify([got, name])), "the place's name on the last map is not cut").toBe("whole")
}
/** Nothing of the story is left over the app, its clock runs, and its hand can be seen. */
async function givenBack(page: Page) {
  await expect(page.locator("#ng-intro")).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural, own = ["fx", "tensionSweep", "_tickDecision", "showCenter", "_planNames", "_syncUrl", "setEvent", "_viewRect"].filter((k) => Object.hasOwn(a, k))
    // (the line of marks along the map's edges lays itself over two of them too, for good: whole, or not at all, and never the story's)
    const edge = ["_edge", "draw", "_nameBlocks"].map((k) => Object.hasOwn(a, k)); if (new Set(edge).size > 1 || /data-words|caught/.test(String(a.draw) + a._nameBlocks)) own.push("edge " + edge)
    const cut = [...document.querySelectorAll("#reader-hand-body,.ng-landcard,.ng-reader-article,.ng-logo,.ng-search")].filter((e) => getComputedStyle(e).clipPath !== "none").length
    return { own, cut, paused: !!a.paused, held: a._camHoldTarget ? 1 : 0 }
  })).toEqual({ own: [], cut: 0, paused: false, held: 0 })
}
/** The quiet line on an article: it moves nothing of the page, nothing one can read or press lies under it, and it is on the screen. */
const lineAlone = (page: Page) => page.evaluate(() => {
  const line = document.querySelector<HTMLElement>("[data-intro-offer]")!, root = (window as W).__neural._reader.root as HTMLElement
  const places = () => [...root.querySelectorAll("[data-reader-body]>*,.ng-reader-game>*,h2,h3,p")].filter((e) => !line.contains(e)).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join() })
  const withIt = places(), b = line.getBoundingClientRect(); line.style.display = "none"; const without = places(); line.style.display = ""
  const under = [...document.querySelectorAll("a,button,input,h1,h2,h3,p,summary,li")].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return !line.contains(e) && r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.clipPath === "none" && +s.opacity > 0.05 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top })
  // the map's names keep clear of it from its first frame on, while it still fades in: a map at rest may not draw a second one
  const fade = line.animate([{ opacity: 0 }, { opacity: 0 }], 1000); fade.pause()
  const names = getComputedStyle(line).opacity === "0" && (window as W).__neural._nameBlocks().blocks.some((q: any) => q.el === line); fade.cancel()
  return { names, parts: withIt.length > 3, moved: withIt.filter((r, i) => r !== without[i]).length, under: under.map((e) => e.outerHTML.slice(0, 80)), on: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.height >= 44 }
})
const all = (side = "top") => ["drawn", "step 1", "step 2", "step 3 " + side, "step 4", "step 5", "step 6", "done"]

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  for (const g of ["film", "light", "map"] as const)
    test(`${g}: a newcomer goes from the landing to the end by touch, and gets the app back`, async ({ page }) => {
      const errors = collectConsoleErrors(page)
      await arrive(page, "/", g)
      const region = page.getByRole("region", { name: "Introduction" }); await expect(region).toBeAttached({ timeout: 60_000 })
      await title(page, TITLES[g][0]); expect(await landed(page), "the story's own place is the first thing that lands, and nothing of a landing shows before the first words").toEqual(ALONE)
      expect(new URL(page.url()).pathname, "the address stays the front page's while the story stands").toBe("/")
      const side = g === "film" ? "top" : "bottom"; await play(page, g, { side, orb: g === "light", numbers: g === "map" ? "part" : "late" })
      expect(await page.evaluate(() => (window as W).__neural.practiceToday().done), "no question was answered, and none is counted").toBe(0)
      if (g !== "film") {
        await expect(region.locator("[aria-live=polite]"), "the last words are read out").toContainText("Your belt grows with the questions you get right.", { timeout: 10_000 })
        expect(await page.locator("#ng-intro").textContent(), "...and speak of no count").not.toMatch(/\d+ of|Your answer|Today/); await press(page, GO[g][6]); await givenBack(page)
      }
      await expect.poll(() => page.evaluate(() => Object.hasOwn((window as W).__neural, "_edge")), { message: "the marks along the map's edges come once the story is over" }).toBe(true); await givenBack(page); await expect(page, "...and is the place's own when it is over").toHaveURL(/\/(Positions|Submissions)\//)
      expect(await sent(page)).toEqual(all(side)); expect(await key(page)).toMatchObject({ g, how: "auto", s: 6, d: 1 }); expect(await files(page)).toEqual(["intro", "intro-" + g])
      expect(errors().errors.filter((e: any) => !e.at.endsWith("/__snapshot/ping")), "no error on the way").toEqual([])   // (the snapshot button's question, asked on localhost alone)
    })

  for (const [g, opp] of [["light", "finish"], ["map", "escape"]] as const) test(`${g}: a missed needle is told while it happens`, async ({ page }) => {
    await arrive(page, "/", g, { roll: 0.995, opp: OPP[opp] }); if (g === "light") await page.evaluate(() => { const a = (window as W).__neural, was = a.graphName; a.graphName = function (n: any) { return was.call(a, n) + (n.idx === a.currentPos ? " by its longest name" : "") } }); await play(page, g, { roll: 0.995 })
    expect(await page.evaluate(() => (window as W).__watch.titles.includes("They have you")), "premise: the opponent did what the rig says").toBe(opp === "finish")
  })

  test("map: the move people try most leads to a place, and the story ends there", async ({ page }) => {
    // here only four are tried more than twice in 100, one of them a move that seldom works: those four have a name, and no other
    const often = ["Side Control to Mount", "Kimura from Side Control", "Knee on Belly", "North-South Choke from Side Control"], tried = Object.fromEntries(Object.entries(TRIED).map(([t, n]) => [t, t === often[3] ? 4 : often.includes(t) ? n : Math.min(n, 2)]))   // (4 tried, and under 3 that work: it counts by how often it is tried)
    await arrive(page, "/", "map"); await title(page, TITLES.map[0])
    expect(await page.evaluate((tried) => { const a = (window as W).__neural; let n = 0; for (const k of a.nodes) if (k.t in tried && k.cal?.successRate) { a._edgeW.set(a.currentPos * a.nodes.length + k.idx, (tried[k.t] / 100) * (k.cal.successRate / 100)); n++ } delete a._rulesetMask().plays; return n }, tried), "premise: the map has these shares").toBeGreaterThan(20)
    await play(page, "map", { move: "place", tried }); expect(await page.evaluate(() => (window as W).__named), "their names").toBe(4)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].id }), "where they stand is where the move led").toMatch(/^Positions\/Mount/)
    await press(page, GO.map[6]); await givenBack(page)
  })

  test("the other side and a missed needle: the story says so and goes on", async ({ page }) => {
    // ...for a player who has opened a question in this visit: every later one opens by itself, and has its clock
    await arrive(page, "/", "map", { roll: 0.995, opp: OPP.place }); await page.evaluate(() => (window as W).__neural._landOptIn()); await play(page, "map", { side: "bottom", roll: 0.995, numbers: "never" })
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { folded: a._landAsk, timed: !!a._cwArm || a._decision?.total > 0 } }), "premise: the next place's question stands open, with a clock").toEqual({ folded: false, timed: true })
    await page.evaluate(() => (window as W).__neural.advance(30_000))
    // (its clock is set, or parked until the app's own frames may set it: `_cwArm`)
    expect(await page.evaluate(() => { const a = (window as W).__neural, q = a._landQ, d = a._decision; return { open: !!q && !q.answered && !q.revealed, kept: a._cwArm ? "all" : d?.total > 0 && d.remaining === d.total ? "all" : JSON.stringify(d) } }), "the next place's question, unseen under the last words, keeps all its time").toEqual({ open: true, kept: "all" })
    expect(await page.evaluate(() => (window as W).__neural.beats.map((b: any) => b.beat).filter((b: string) => /^land_q_(expired|answered)$/.test(b))), "no question ran out behind the story, or was answered in it").toEqual([])
    await press(page, GO.map[6]); await givenBack(page); await still(page); expect(await sent(page)).toEqual(all("bottom"))
  })

  // (a roll won is the newcomer's own; a study and a story from Settings are below, at a desk)
  for (const [how, opts, run] of [
    ["a move that worked", {}, { side: "bottom" }],
    ["a move that was countered, the last words left to go by themselves", { roll: 0.995, opp: OPP.place, stay: false }, { side: "bottom", roll: 0.995, away: false }],
    ["caught", { roll: 0.995, opp: OPP.finish }, { roll: 0.995 }],
  ] as const) test(`film: it ends in the game, after ${how}`, async ({ page }) => {
    await arrive(page, "/", "film", opts); await play(page, "film", run)
    expect(await page.evaluate(() => (window as W).__watch.titles.at(-1)), "premise: the roll went as the rig says").toBe(how === "caught" ? "They have you" : "roll" in run ? "Not this time" : "It worked"); expect(await sent(page), "the sixth step and the end are counted as ever").toEqual(all("side" in run ? "bottom" : "top"))
  })

  test("film: left at its last words, the next visit is the game at once", async ({ page }) => {
    await arrive(page, "/", "film", { loaded: true }); for (const n of [1, 2, 3]) { await title(page, TITLES.film[n - 1]); await press(page, n === 3 ? ".ngi-side + .ngi-side" : "") }
    await title(page, TITLES.film[3]); await press(page, CARD); await title(page, TITLES.film[4]); await press(page, GO.film[5]); await title(page, /It worked/); expect(await key(page)).toMatchObject({ s: 5, d: 0 })
    await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump)
    await expect.poll(() => key(page), { timeout: 60_000 }).toMatchObject({ s: 6, d: 1 }); await givenBack(page); expect((await landed(page)).places, "one landing, on the side they picked").toEqual(["Positions/Side-Control/Bottom"]); expect((await sent(page)).slice(-3)).toEqual(["left 6 closed", "step 6", "done"])
    await press(page, CARD); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx != null), { message: "and the first card plays" }).toBe(true)
  })

  // The needle is let go and swings; the first press on Skip ends the story there, and the roll goes on as the player's own.
  for (const g of ["film", "light", "map"] as const) test(`${g}: the first press on Skip ends it, also in the middle of a move`, async ({ page }) => {
    await arrive(page, "/", g); for (const n of [1, 2]) { await title(page, TITLES[g][n - 1]); await press(page, GO[g][n]) }
    await title(page, TITLES[g][2]); await press(page, ".ngi-side + .ngi-side"); await title(page, TITLES[g][3]); await press(page, g === "map" ? ".ngm-tag span" : CARD); await title(page, TITLES[g][4]); await press(page, GO[g][5])
    const at = await page.evaluate(() => { const r = document.querySelector(".ngi-skip")!.getBoundingClientRect(), a = (window as W).__neural; return { x: r.left + r.width / 2, y: r.top + r.height / 2, words: !!document.querySelector("#ng-intro [data-words]:not(.ngi-out) h2"), moving: !!(a._sweep || a._execution || a.pulse) } })
    expect(at.moving, "premise: a move is under way").toBe(true); await page.touchscreen.tap(at.x, at.y); await givenBack(page); expect((await sent(page)).at(-1)).toMatch(/^left [56] skip$/); expect(await key(page)).toMatchObject({ d: 1 })
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a._optList?.length > 0 && !a._execution }), { message: "the move ends where it leads, with cards to play", timeout: 60_000 }).toBe(true)
  })

  test("left in the middle: a reload goes on after the last step passed, and a skip is for good", async ({ page }) => {
    const j = await arrive(page, "/", "light", { loaded: true })
    await title(page, TITLES.light[0]); await press(page, GO.light[1]); await title(page, TITLES.light[1]); await press(page, GO.light[2]); await title(page, TITLES.light[2])
    expect(await key(page)).toMatchObject({ g: "light", s: 2, d: 0 })
    const again = async () => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump) }
    await again(); await title(page, TITLES.light[2]); expect(await files(page)).toEqual(["intro", "intro-light"]); expect(await landed(page), "after a reload too the story's place is the first thing that lands").toEqual(ALONE)
    const told = ["drawn", "step 1", "step 2", "left 3 closed"]; expect(await sent(page), "the page closed in the middle was told").toEqual(told)
    await press(page, ".ngi-side + .ngi-side"); await title(page, TITLES.light[3]); await again(); await title(page, TITLES.light[3]); expect(await seat(page), "the side picked is still theirs").toEqual(seated("bottom")); told.push("step 3 bottom")
    await press(page, ".ngi-skip"); await givenBack(page); expect(await sent(page), "a story is left once").toEqual(told); expect(await key(page)).toMatchObject({ s: 3, d: 1 })
    await again(); await j.advance(6000); await page.waitForTimeout(1500); await expect(page.locator("#ng-intro")).toHaveCount(0); expect(await files(page), "nothing is fetched for it any more").toEqual([])
  })

  test("the day's app as it was: `today` gets no story and no file of one; a player who has played is not drawn", async ({ page }) => {
    await arrive(page, "/", "today"); await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(["drawn"])
    await page.waitForTimeout(1200); await expect(page.locator("#ng-intro")).toHaveCount(0); expect(await files(page)).toEqual(["intro"]); expect(await key(page)).toMatchObject({ g: "today", d: 1 })
    const seat = await page.evaluate(() => (window as W).__neural.currentPos); expect(seat, "the landing it had").toBeGreaterThanOrEqual(0)
    await arrive(page, "/", "film", { initialState: { v: 2, seen: {}, knowledge: { "Mount|Top": { right: 3, seen: 3 } } } })
    await page.waitForTimeout(3000); expect([await sent(page), await key(page), await files(page)]).toEqual([[], null, []])
  })

  test("a story whose file does not come leaves the app alone and is told", async ({ page }) => {
    await arrive(page, "/", "map", { beforeNavigate: (p: Page) => p.route("**/app/intro-map.js*", (r) => r.abort()) })
    await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(["drawn", "left 1 failed"]); await givenBack(page); expect(await key(page)).toMatchObject({ d: 1 })
    await expect.poll(async () => (await landed(page)).places.length, { message: "the app has the landing it always had" }).toBe(1)
  })

  for (const [when, tell, told, place] of [
    ["as it starts", "throw new Error('broken')", ["drawn", "left 1 failed"], null],
    ["in the middle", "return { frame: { l: 0, r: 390, t: 60, b: 400 }, low: 400, async say(n) { if (n === 2) throw new Error('broken') } }", ["drawn", "step 1", "left 2 failed"], ALONE.places],
  ] as const) test(`a story that breaks ${when} is told, and the page is the app's own again, with a place and a hand`, async ({ page }) => {
    await arrive(page, "/", "film", { beforeNavigate: (p: Page) => p.route("**/app/intro-film.js*", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: `export function tell() { ${tell} }` })) })
    await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(told); await givenBack(page); expect(await key(page)).toMatchObject({ d: 1 })
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a.currentPos != null && a._optList?.length > 0 && [...document.querySelectorAll(".ng-opttray [data-tech], [data-tech]")].some((e) => e.getClientRects().length > 0) }), { timeout: 60_000, message: "a place, and a hand to play" }).toBe(true)
    const { places } = await landed(page); expect(places.length, "one landing, no second beginning").toBe(1); if (place) expect(places).toEqual(place)
  })

  test("a phone turned in the middle ends the story quietly; a browser's own bars do not", async ({ page }) => {
    await arrive(page, "/", "map"); await title(page, TITLES.map[0]); await press(page, GO.map[1]); await title(page, TITLES.map[1])
    for (const height of [691, 560]) { await page.setViewportSize({ width: 390, height }); await page.waitForTimeout(400); await expect(page.locator("#ng-intro"), "390 x " + height).toHaveCount(1) }
    await page.setViewportSize({ width: 631, height: 390 }); await givenBack(page); expect(await sent(page)).toEqual(["drawn", "step 1", "left 2 resized"]); expect(await key(page)).toMatchObject({ d: 1 })
  })

  test("a film opened from a card of a story is closed by its X, and Escape closes the film first, the story after", async ({ page }) => {
    await arrive(page, "/", "light"); for (const n of [1, 2]) { await title(page, TITLES.light[n - 1]); await press(page, GO.light[n]) }
    await title(page, TITLES.light[2]); await press(page, ".ngi-side:nth-child(1)"); await title(page, TITLES.light[3])
    const film = page.locator(".ng-video-theater"), move = await page.evaluate(() => { const a = (window as W).__neural; return a._optList.find((o: any) => !o.threat).node.t }), still = async () => page.evaluate(async () => { const d = document.querySelector(".ng-video-theater"); if (d) await Promise.all(d.getAnimations().map((a) => a.finished)) })
    await onScreen(page, "4"); await expect.poll(() => page.evaluate((move) => { const e = document.querySelector(`[data-tech="${move}"] [data-choice-media]`)!, r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + 20, r.top + 20)) }, move), { message: "premise: the hand stands", timeout: 15_000 }).toBe(true)
    await openChoiceVideo(page, move); await still(); await press(page, ".ng-video-theater .ngClipX"); await expect(film, "its X closes it").toHaveCount(0); await title(page, TITLES.light[3])
    await press(page, `[data-tech="${move}"] [data-film-play]`); await expect(film).toHaveCount(1); await still(); await page.keyboard.press("Escape")
    await expect(film, "Escape closes the film").toHaveCount(0); await expect(page.locator("#ng-intro"), "...and the story stays").toHaveCount(1); await page.keyboard.press("Escape"); await givenBack(page)
  })

  test("what was played in the story is no reason to end it, and what was played elsewhere since is", async ({ page }) => {
    await arrive(page, "/", "light", { loaded: true }); await title(page, TITLES.light[0]); for (const n of [1, 2]) { await title(page, TITLES.light[n - 1]); await press(page, GO.light[n]) }
    // (from the bottom the first card leads to a place: an exchange, which is kept)
    await title(page, TITLES.light[2]); await press(page, ".ngi-side + .ngi-side"); await title(page, TITLES.light[3]); await press(page, ".ng-opttray [data-tech], [data-tech]"); await title(page, TITLES.light[4]); await press(page, GO.light[5]); await title(page, /It worked/)
    const cards = () => page.evaluate(() => Object.keys((window as W).__neural.flow || {}).length), open = async (path: string) => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.goto(path); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump) }
    expect(await cards(), "premise: the move is kept as progress").toBeGreaterThan(0)
    await open("/"); expect(await cards(), "premise: ...and there after a reload").toBeGreaterThan(0); await title(page, TITLES.light[5]); expect(await key(page), "the story goes on after its own move").toMatchObject({ s: 5, d: 0 })
    // a move from an article's own hand: a roll of their own
    const told = await sent(page); await open("/Positions/Mount/Top"); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader?.root.dataset.readerReady), { timeout: 60_000 }).toBe("true"); await expect(page.locator("[data-intro-offer]"), "the front page's story has no line on an article").toHaveCount(0)
    const rolled = () => page.evaluate(() => JSON.stringify((window as W).__neural.flow || {})), was = await rolled()
    expect(await page.evaluate(() => { const a = (window as W).__neural, c = a._optionCards.find((c: any) => !c.opt.threat && a.nodes[c.opt.idx].ty === "transitions"); c?.card.setAttribute("data-mine", ""); return !!c }), "premise: a move to another place, not into an attack").toBe(true)
    await page.locator("[data-mine]").scrollIntoViewIfNeeded(); await press(page, "[data-mine]"); await expect.poll(rolled, { timeout: 60_000, message: "premise: an exchange was played" }).not.toBe(was)
    await open("/"); await expect.poll(async () => (await page.evaluate(() => (window as W).__neural.currentPos)) != null, { timeout: 60_000, message: "the app's own opening" }).toBe(true); await page.waitForTimeout(1500)
    await expect(page.locator("#ng-intro"), "no story over a player's game").toHaveCount(0); expect(await key(page)).toMatchObject({ s: 5, d: 1 }); expect((await sent(page)).filter((t: string) => !/^left/.test(t)), "and without a word").toEqual(told.filter((t: string) => !/^left/.test(t)))
  })

  test("an attack and its finish played elsewhere, nothing answered, end a story left in the middle", async ({ page }) => {
    await arrive(page, "/", "light", { loaded: true }); for (const n of [1, 2]) { await title(page, TITLES.light[n - 1]); await press(page, GO.light[n]) }
    await title(page, TITLES.light[2]); const open = async (path: string) => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.goto(path); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump) }
    await open("/Positions/Mount/Top"); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader?.root.dataset.readerReady), { timeout: 60_000 }).toBe("true"); expect(await key(page), "reading ends nothing").toMatchObject({ s: 2, d: 0 }); await expect.poll(() => files(page), { message: "premise: the introduction's file is here" }).toEqual(["intro"])
    const CARD = ".ng-opttray [data-tech], [data-tech]", at = () => page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos]?.ty }), first = await page.evaluate((s) => { const a = (window as W).__neural, t = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length), c = a._optionCards.find((c: any) => c.card === t || c.card.contains(t)); return a.nodes[c.opt.idx].ty }, CARD)
    expect(first, "premise: the first card is an attack").toBe("submissions"); await press(page, CARD); await expect.poll(at, { timeout: 60_000 }).toBe("submissions"); await expect.poll(() => page.evaluate(() => (window as W).__neural._optList?.length), { timeout: 30_000 }).toBeGreaterThan(0); await press(page, CARD)
    await expect.poll(() => page.evaluate(() => { const b = (window as W).__neural.beats.map((b: any) => b.beat); return b.filter((x: string) => x === "commit").length > 1 && b.includes("sweep_land") }), { timeout: 60_000, message: "premise: the attack and its finish are played" }).toBe(true); expect(await page.evaluate(() => { const a = (window as W).__neural; return [Object.keys(a.flow || {}).length, Object.keys(a.srs || {}).length] }), "premise: no exchange and no card is kept of it").toEqual([0, 0])
    await open("/"); await expect.poll(async () => (await page.evaluate(() => (window as W).__neural.currentPos)) != null, { timeout: 60_000, message: "the app's own opening" }).toBe(true); await page.waitForTimeout(1500)
    await expect(page.locator("#ng-intro"), "no story over a player's game").toHaveCount(0); expect(await key(page)).toMatchObject({ s: 2, d: 1 }); expect((await sent(page)).filter((t: string) => !/^left/.test(t)), "and without a word").toEqual(["drawn", "step 1", "step 2"])
  })

  test("a file that is late is waited for to a limit, and then the visit has no story: no second beginning", async ({ page }) => {
    for (const [file, told] of [["intro-map", ["drawn", "left 1 late"]], ["intro", []]] as const) {
      let come = () => {}; const gate = new Promise<void>((ok) => { come = ok })
      await arrive(page, "/", "map", { beforeNavigate: (p: Page) => p.route(`**/app/${file}.js*`, async (r) => { await gate; await r.fallback() }) })
      await expect.poll(async () => (await landed(page)).places.length, { timeout: 60_000, message: file + ": the opening goes on without it" }).toBe(1)
      await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a._camOpen?.boardDone && a._optList?.length > 0 }), { timeout: 60_000 }).toBe(true); const was = await landed(page)
      expect(await page.evaluate(() => [(window as W).__first.word, [...document.querySelectorAll("p[role=status]")].filter((e) => /^Setting up/.test(e.textContent!)).length]), file + ": the wait for a story has a word on the map, and it is gone with the wait").toEqual([file === "intro" ? "" : "Setting up your first roll\u2026", 0])
      expect(await sent(page), file).toEqual(told); come(); await expect.poll(() => files(page)).toContain(file); await page.waitForTimeout(1500)
      await expect(page.locator("#ng-intro"), "nothing begins when it comes after all").toHaveCount(0); expect(await sent(page), file).toEqual(told); expect((await landed(page)).places, "and the game is where it was").toEqual(was.places)
      expect(await key(page)).toEqual(file === "intro" ? null : expect.objectContaining({ d: 1 })); await page.unroute(`**/app/${file}.js*`); await page.evaluate(() => { localStorage.clear(); clearInterval((window as W).__pump) })
    }
  })

  test("an article is not stopped: one quiet line above it, whose press begins the story, and Back is the article again", async ({ page }) => {
    await arrive(page, "/Positions/Mount/Top", "film")
    const line = page.getByRole("button", { name: "Show me how it works" }); await expect(line).toBeVisible({ timeout: 60_000 }); await expect(page.locator("#ng-intro")).toHaveCount(0)
    expect(await lineAlone(page)).toEqual({ names: true, parts: true, moved: 0, under: [], on: true }); expect(await files(page)).toEqual(["intro"]); expect(await key(page)).toMatchObject({ g: "film", how: "asked", b: 0 })
    await line.scrollIntoViewIfNeeded(); await press(page, "[data-intro-offer] button"); await title(page, TITLES.film[0]); await expect(line).toHaveCount(0)
    await press(page, ".ngi-skip"); await givenBack(page); expect(await sent(page)).toEqual(["drawn", "left 1 skip"])
    await page.goBack(); await expect(page).toHaveURL(/\/Positions\/Mount\/Top/)
  })

  // A step while a story stands is the router's (v1.435.8): the story belongs to its app and ends with it, by its own way out. Mutant row back-story.
  test("Back while a story stands: the entry before is there, and nothing of the story", async ({ page }) => {
    await arrive(page, "/Positions/Mount/Top", "film")
    await page.evaluate(() => { const at = location.href; history.replaceState({}, "", "/Principles/Frames"); history.pushState({}, "", at) })   // (an entry before this one, in the same document)
    await expect(page.locator("[data-intro-offer] button")).toBeVisible({ timeout: 60_000 }); await page.locator("[data-intro-offer] button").scrollIntoViewIfNeeded(); await press(page, "[data-intro-offer] button"); await title(page, TITLES.film[0])
    await page.evaluate(() => { (window as W).__neural.__first = true }); await page.goBack(); await expect(page).toHaveURL(/\/Principles\/Frames$/);
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first }), { message: "a new app answers a step out of a story", timeout: 30_000 }).toBe(true); await expect(page.locator("#ng-intro"), "nothing of the story is left").toHaveCount(0)
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toHaveAttribute("data-reader-path", "/Principles/Frames", { timeout: 30_000 })
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { hand: a.optionsRef.current.querySelectorAll("[data-tech]").length, title: document.title === a._pageTitle(location.href), own: Object.prototype.hasOwnProperty.call(a, "_syncUrl") } }), "the app is its own again, on the page").toEqual({ hand: 0, title: true, own: false })
  })

  test("Back while a story stands, onto a page that is slow: the story is over at once, writes no address and keeps what it had", async ({ page }) => {
    await arrive(page, "/Positions/Mount/Top", "film")
    await page.evaluate(() => { const at = location.href; history.replaceState({}, "", "/Principles/Frames"); history.pushState({}, "", at) })
    await expect(page.locator("[data-intro-offer] button")).toBeVisible({ timeout: 60_000 }); await page.locator("[data-intro-offer] button").scrollIntoViewIfNeeded(); await press(page, "[data-intro-offer] button"); await title(page, TITLES.film[0])
    const before = await key(page); let let_ = () => {}; const held = new Promise<void>((ok) => (let_ = ok)); await page.route("**/Principles/Frames", async (r) => { await held; await r.continue().catch(() => {}) })
    await page.evaluate(() => { (window as W).__neural.__first = true }); await page.goBack(); await expect(page, "the entry's address stands").toHaveURL(/\/Principles\/Frames$/); await page.waitForTimeout(1500)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { address: location.pathname, story: !!document.querySelector("#ng-intro"), app: !!a.__first, hand: a.optionsRef.current.querySelectorAll("[data-tech]").length } }), "the story is over, the entry's address stands").toEqual({ address: "/Principles/Frames", story: false, app: true, hand: 0 })
    expect(await key(page), "what it had stored is as it was").toEqual(before); let_()
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first }), { message: "the router's page comes, with its own app", timeout: 30_000 }).toBe(true); await expect(page.locator("#ng-intro")).toHaveCount(0)
  })
})

test.describe("at a desk", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("the keyboard alone: Enter goes on, Tab reaches the other side, the cards keep the app's keys, Esc leaves", async ({ page }) => {
    await arrive(page, "/", "map"); await title(page, TITLES.map[0])
    // over the whole map the two orbs draw as one, and the app's label for that writes the role so close over a large name that the name's shadow lies on it
    expect(await page.evaluate(() => (window as W).__neural._lodK), "premise: the pair draws as one").toBeLessThan(0.5)
    expect(await page.evaluate(() => { const l = (window as W).__neural._lastPairLabel; return l ? Math.round(l.nameY - 0.72 * l.namePx - l.subY) : "no such label" }), "the role stands clear over the name, in px").toBeGreaterThanOrEqual(4)
    for (const n of [0, 1]) { await title(page, TITLES.map[n]); await page.keyboard.press("Enter") }
    await title(page, TITLES.map[2]); await expect(page.locator(".ngi-side:focus"), "Enter keeps the side one stands on").toHaveText("Top")
    await page.keyboard.press("1"); await page.waitForTimeout(400); expect(await page.evaluate(() => (window as W).__neural._execution?.idx ?? null), "a digit plays no card before a side is picked").toBe(null); await title(page, TITLES.map[2])
    await page.keyboard.press("Tab"); await expect(page.locator(".ngi-side:focus")).toHaveText("Bottom"); await page.keyboard.press("Enter")
    await title(page, TITLES.map[3]); expect(await seat(page)).toEqual(seated("bottom")); await expect(page.locator(".ngm-tag").nth(2)).toBeAttached()
    expect(await page.evaluate(() => { const w = document.querySelector("#ng-intro [data-words]:not(.ngi-out)")!, h = document.createRange(); h.selectNodeContents(w.querySelector("h2")!); const t = h.getBoundingClientRect()
      return [...document.querySelectorAll(".ngm-tag")].map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, !(w.compareDocumentPosition(e) & 4) && "under the words' dark ground", r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top && "on the title"].filter(Boolean) }).filter((q) => q.length > 1) }), "every name tag stands clear of the words").toEqual([])
    await expect(page.locator(".ngm-tag:focus"), "the first name tag has the keys: the cards and their digits are away").toHaveCount(1); await page.keyboard.press("Tab"); await expect(page.locator(".ngm-tag:focus")).toHaveCount(1); await page.keyboard.press("Enter"); await expect(page.locator(TITLE).last()).toHaveText(/The needle decides|finish it/, { timeout: 60_000 })
    await page.keyboard.press("Escape"); await givenBack(page); expect((await sent(page)).at(-1)).toMatch(/^left [56] skip$/)
  })

  test("film: the opponent's way keeps clear of its upper bar", async ({ page }) => {
    // the app frames that way in the whole map; the story frames it between its bars (`_viewRect` in intro.src.js). Its highest orb rests 51 px under
    // the bar, and 22 without that (47 and 38 in a window 640 px high); in the other two tellings, which have no bar up there, it changes nothing.
    await arrive(page, "/", "film", { roll: 0.995, opp: OPP.escape }); await play(page, "film", { roll: 0.995, move: "finish" })
    expect(await page.evaluate(() => Math.round((window as W).__watch.room)), "the opponent's way keeps clear of the film's upper bar").toBeGreaterThan(36)
  })

  test("the quiet line takes no room and covers nothing, on a place's page, a System's and a Principle's, and a roll begun ends it", async ({ page }) => {
    for (const path of ["/Systems/10th-Planet-Rubber-Guard-System", "/Principles/Frames", "/Positions/Mount/Top"]) {
      await arrive(page, path, "film"); const line = page.getByRole("button", { name: "Show me how it works" }); await expect(line, path).toBeVisible({ timeout: 60_000 })
      expect(await lineAlone(page), path).toEqual({ names: true, parts: true, moved: 0, under: [], on: true }); if (!path.startsWith("/Pos")) await page.evaluate(() => { localStorage.clear(); clearInterval((window as W).__pump) })
    }
    await press(page, ".ng-opttray [data-tech], [data-tech]"); await expect(page.locator("[data-intro-offer]")).toHaveCount(0); expect(await sent(page), "the roll is the visitor's own").toEqual(["drawn"])
  })

  // (the app's own clock and frame loop, no rails: map-sleeps.spec.ts holds the sleep itself, and meets no introduction)
  test("where no story runs nothing of it keeps the map awake: `today` drawn, and the quiet line standing", async ({ page }) => {
    await page.route("**/*", (r) => { const u = r.request().url(); return /^(http:\/\/(localhost|127\.)|data:|blob:|about:)/.test(u) ? r.continue() : /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.fulfill({ status: 200, contentType: "text/css", body: "" }) : r.abort() })
    for (const [path, g] of [["/", "today"], ["/Positions/Mount/Top", "film"]] as const) {
      await page.addInitScript((u) => { localStorage.clear();   // here, not before leaving the last page: an app saves its progress as it goes
        const w = window as W, q: any = (w.posthog = []); q.capture = (...a: any[]) => q.push(["capture", ...a]); q.register = () => {}; w.__NG_INTRO__ = true; w.__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5], onboarding: [u] } }, U[g])
      await page.goto(path); await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(["drawn"]); expect(await key(page)).toMatchObject({ g }); await expect(page.locator("[data-intro-offer]")).toHaveCount(g === "today" ? 0 : 1)
      expect(await page.evaluate(() => (window as W).__neural.isTest()), "premise: not in test mode").toBe(false)
      // the window opens as map-sleeps' does (`restsFor`): asleep, no wake of its own ahead, and the hand settled: its win chances and films each wake the map as they come
      await page.waitForFunction(() => { const a = (window as W).__neural; return a._zz != null && a._dueT - performance.now() / 1000 > 3.25 && !/\u2026$/.test(document.querySelector("[data-choice-value-status]")?.textContent || "")
        && !(a._choiceMediaQueue || []).length && !a._choiceMediaActive && [...document.querySelectorAll<HTMLImageElement>(".ng-choice-media img")].every((i) => i.complete) }, null, { timeout: 60_000 })
      const fr = () => page.evaluate(() => { const f = (window as W).__neural._fr; return { drawn: f.drawn, woke: { ...f.woke } } }), was = await fr(); await page.waitForTimeout(3000); const is = await fr()
      expect(is.drawn, `${path}: no frame is drawn in three seconds (woke before: ${JSON.stringify(was.woke)}, after: ${JSON.stringify(is.woke)})`).toBe(was.drawn)
    }
  })

  test("with less motion the story is the same, in cuts, and says still arrowheads", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await arrive(page, "/", "light"); await title(page, TITLES.light[0]); await press(page, GO.light[1])
    await title(page, TITLES.light[1]); await expect(page.locator("#ng-intro")).toContainText("Arrows out are your moves"); await press(page, GO.light[2]); await title(page, TITLES.light[2])
    await press(page, "#ng-intro .ngl-hit ~ .ngl-hit"); await title(page, TITLES.light[3]); expect(await seat(page)).toEqual(seated("bottom"))
    const first = await page.evaluate(() => (window as W).__neural._optList.find((o: any) => !o.threat).idx); await page.keyboard.press("1"); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx), { message: "a card keeps its digit while the cards are asked for" }).toBe(first)
    await page.keyboard.press("Escape"); await givenBack(page)
  })

  // (from an article: a roll's clock does not start while somebody reads, so the story has to end the reading itself)
  test("Settings shows it once more to who has met it, from an article too, and counts nothing", async ({ page }) => {
    const j = await arrive(page, "/", "film"); await title(page, TITLES.film[0]); await press(page, ".ngi-skip"); await givenBack(page)
    await page.evaluate(() => (window as W).__neural._readArticle("/Positions/Mount/Top", true, true)); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader.root.dataset.readerReady)).toBe("true")
    expect(await page.evaluate(() => (window as W).__neural._readerIntent), "premise: an article is being read").toBe(true)
    const before = [await sent(page), await key(page)]; await j.openSettings(); await expect.poll(() => page.evaluate(() => Object.hasOwn((window as W).__neural, "_edge")), { message: "premise: the marks along the map's edges are in before this story" }).toBe(true); await page.locator("[data-intro-again]").scrollIntoViewIfNeeded(); await press(page, "[data-intro-again]")
    await title(page, TITLES.film[0]); expect(await page.evaluate(() => (window as W).__neural.deckShown), "the drawer Settings stood in is closed").toBeFalsy(); await play(page, "film"); expect([await sent(page), await key(page)]).toEqual(before)
  })

  test("Settings shows it with the opponent Off too: a finish there is a study's and no win, and the story goes on to its end", async ({ page }) => {
    const j = await arrive(page, "/", "film"); await title(page, TITLES.film[0]); await press(page, ".ngi-skip"); await givenBack(page); await page.evaluate(() => (window as W).__neural.set("difficulty", "off"))
    await j.openSettings(); await page.locator("[data-intro-again]").scrollIntoViewIfNeeded(); await press(page, "[data-intro-again]")
    for (const n of [1, 2, 3]) { await title(page, TITLES.film[n - 1]); await press(page, GO.film[n]) }
    await title(page, TITLES.film[3])
    const CARD = ".ng-opttray [data-tech], [data-tech]", next = page.locator(TITLE).last(); await press(page, CARD); await expect(next).toHaveText(/It worked|[Ff]inish it/, { timeout: 60_000 }); if (/inish it/.test((await next.textContent()) || "")) await press(page, CARD)
    await expect(next).toHaveText(/It worked|Stop in the green/, { timeout: 60_000 }); if (/green/.test((await next.textContent()) || "")) await press(page, GO.film[5])
    await title(page, /It worked/); expect(await page.evaluate(() => (window as W).__neural._lastOutcome), "premise: a study's finish").toBe("study")
    await endsInGame(page, { study: true })
  })

  test("film: from an article's quiet line, with less motion and by the keyboard, it ends in the game, and the keys play it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await arrive(page, "/Positions/Mount/Top", "film"); const line = page.getByRole("button", { name: "Show me how it works" }); await expect(line).toBeVisible({ timeout: 60_000 }); await line.press("Enter")
    for (const n of [0, 1]) { await title(page, TITLES.film[n]); await page.keyboard.press("Enter") }
    await title(page, TITLES.film[2]); await page.keyboard.press("Tab"); await expect(page.locator(".ngi-side:focus")).toHaveText("Bottom"); await page.keyboard.press("Enter"); await title(page, TITLES.film[3]); await page.keyboard.press("1")
    await title(page, TITLES.film[4]); await page.locator(GO.film[5]).press("Enter"); await title(page, /It worked/); await page.keyboard.press("Enter"); await givenBack(page)
    expect(await page.evaluate(() => document.activeElement === document.body), "the keys are the page's, as after a Skip").toBe(true)
    const first = () => page.evaluate(() => { const a = (window as W).__neural; return !a._execution && a._optList?.find((o: any) => !o.threat)?.idx }); await expect.poll(first).toBeTruthy(); const card = await first()
    await page.keyboard.press("1"); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx), { message: "a digit plays its card" }).toBe(card); expect(await sent(page)).toEqual(all("bottom"))
  })
})

// The page's list of contents stands at the right edge from about 1440 px on, and nowhere in the windows above. What each step shows is `inspect`'s, in every run of `play`.
test.describe("in a wide window", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  for (const g of ["film", "light", "map"] as const) test(`${g}: nothing of the page stands in its picture, and Skip stays clear`, async ({ page }) => {
    await arrive(page, "/", g); await play(page, g, { side: "bottom" }); if (g !== "film") { await press(page, GO[g][6]); await givenBack(page) }
    await expect(page.locator(".ng-reader-toc"), "premise: this page has a list of contents, and it is back with the page").toBeVisible()
    expect(await page.evaluate(() => { const r = document.querySelector(".ng-reader-toc a")!.getBoundingClientRect(); return !!document.elementFromPoint(r.left + 8, r.top + 8)?.closest(".ng-reader-toc") }), "...and can be pressed").toBe(true)
  })
})
