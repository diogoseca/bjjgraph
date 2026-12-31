import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { journey, collectConsoleErrors } from "../dsl"
import { openChoiceVideo } from "../fixtures/video-cards"
import { pressStart } from "../front-page"

/**
 * THE INTRODUCTION IN THE BROWSER (v1.430.0): neural/src/intro.src.js and its one telling, the film (intro-film.src.js), which two groups of the
 * test see: `watch` plays by itself, `pick` lets the player pick the side. What is drawn, kept and counted is tests/intro_draw.test.mjs, when it
 * begins tests/intro_core.test.mjs; here is what a newcomer sees and presses, start to end.
 *
 * The group is forced through the rig (`onboarding`, one draw), never by chance, and `__NG_INTRO__` lets the story come in test mode at
 * all: every other journey runs without it. The app's clock is the rails' (`advance`), so a pump in the page drives it while the story
 * waits in real time, as it does for a visitor. THE STORY ASKS FOR ONE PRESS, the move, and `pick` for one more, the side (v1.436.5): everything
 * else goes by itself, and a press anywhere only makes it go sooner, which is what `press(page, "")` does here to save the time. The waits a slow
 * machine would read too late stand until such a press (`stay`); two journeys leave them alone and look at the clock. No question of the app's is
 * shown (`watch` looks for one in every frame), and there is no last screen (v1.435.9): five steps are told, the sixth is the game itself
 * (`endsInGame`). Presses are at measured coordinates and refuse a covered button (`press`).
 * The statistics are an array, the real loader's own queue (path-visit-telemetry.spec.ts says why), so a keyed build reads the same.
 */

type W = any
const U = { today: 0.1, watch: 0.6, pick: 0.9 } as const
type Group = keyof typeof U
const STORIES = ["watch", "pick"] as const
const TITLE = "#ng-intro [data-words]:not(.ngi-out) h2"
/** the content's own hands at the story's place */
const MOVES = JSON.parse(readFileSync("content/Positions/Side Control.json", "utf8")), movesOf = (side: string): string[] => MOVES[side].transitions.map((t: any) => t.transition)
const TITLES = [/^This is jiu-jitsu$/, /^You start here$/, /^Every technique has two sides$/, /^Your turn$/, /^Every move has a chance of success$/]
const LINES: Record<string, string[]> = {
  watch: ["Dots are positions and moves. Lines connect them.", "Pulses out: your moves. Pulses in: ways to get here.", "Top and bottom can both attack. You start on top."],
  pick: ["Dots are positions and moves. Lines connect them.", "Pulses out: your moves. Pulses in: ways to get here.", "Top or bottom? * yours."],
}
const LAST = "Choose by Win %. It counts what comes after.", GROWS = "Yours grows as you learn."
/** ms: the waits of the film that `stay` holds: the top dot lit, the chance of a move, what came of it */
const HELD = [2450, 4050, 3200]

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
 *  SKIP CAN BE READ AND IS QUIETER THAN NEXT (v1.437.3; from v1.435.9 it had a light edge): light letters, no edge, large enough for a finger, in the corner. Every point of it is its own (`lost`, of `points` looked at),
 *  and it covers nothing one reads, presses or waits for (`on`): the words, the cards, the needle's ring, a dot, a name the map writes (`names`, this frame's).
 *  A LINE IS ONE OR TWO SHORT SENTENCES, ten words at most, and none is broken in its middle (`broken`), nor cut.
 *  A STORY SHOWS ONLY WHAT IT NAMES (`beside`): everything else of the page that has words, a picture or a control of its own, is on the screen and is not held back. The map is two
 *  canvases of its own; the hand is the step's where it is asked for. (The page's list of contents hangs beside the reader, not in it, where the window is wide: it stood in the picture.) */
const inspect = () => {
  const w = window as W
  w.__inspect = (names: any[], allowed: string) => {
    const a = w.__neural, cut = (e: Element | null): boolean => !!e && (getComputedStyle(e).clipPath === "inset(0px 0px 100%)" || cut(e.parentElement)), faint = (e: Element | null): number => (e ? +getComputedStyle(e).opacity * faint(e.parentElement) : 1)
    const every = [...document.body.querySelectorAll<HTMLElement>("*")].filter((e) => !e.closest("#ng-intro") && !a._onMap(e) && e !== a._wayG?.canvas && ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || /^(IMG|VIDEO|svg|CANVAS|BUTTON|INPUT)$/.test(e.tagName)))
    const seen = every.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 1 && r.left < innerWidth - 1 && r.bottom > 1 && r.top < innerHeight - 1 && (e as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && faint(e) > 0.05 && !cut(e) && !(allowed && e.closest(allowed)) })
    const beside = seen.map((e) => `${e.tagName}.${String((e as any).className?.baseVal ?? e.className).split(" ")[0] || e.parentElement?.className} "${(e.textContent || "").trim().slice(0, 30)}"`).slice(0, 6)
    const say = document.querySelector<HTMLElement>("#ng-intro [data-words]:not(.ngi-out) p"), parts = say ? [...say.children] as HTMLElement[] : [], broken = parts.filter((q) => { const k = document.createRange(); k.selectNodeContents(q); const t = [...k.getClientRects()]; return new Set(t.map((z) => Math.round(z.top))).size !== 1 || t[0].left < 0 || t.at(-1)!.right > innerWidth }).map((q) => q.textContent!)
    const line = say ? { text: say.textContent!, broken, whole: parts.map((q) => q.textContent).join(" ") === say.textContent, words: say.textContent!.split(/\s+/).filter((t) => /\w/.test(t)).length } : null
    const e = document.querySelector<HTMLElement>("#ng-intro .ngi-skip"); if (!e) return { looked: every.length, beside, line, skip: null, points: 0, names: 0 }
    const b = e.getBoundingClientRect(), s = getComputedStyle(e), light = (c: string) => { const [r, g, u, o = 1] = c.match(/[\d.]+/g)!.map(Number); return (o * (r + g + u)) / 765 }, lost: string[] = [], R = b.height / 2; let points = 0
    for (let x = b.left + 1; x < b.right; x += 4) for (let y = b.top + 1; y < b.bottom; y += 4) {
      if (Math.hypot(Math.max(0, b.left + R - x, x - b.right + R), y - b.top - R) > R - 1) continue   // (outside its round ends)
      points++; const h = document.elementFromPoint(x, y); if (h !== e && lost.length < 4) lost.push(`${Math.round(x)},${Math.round(y)}: ${h?.outerHTML.slice(0, 60)}`)
    }
    const range = (q: Element) => { const r = document.createRange(); r.selectNodeContents(q); return r.getBoundingClientRect() }, box = (what: string, r: DOMRect) => ({ what, l: r.left, r: r.right, t: r.top, b: r.bottom })
    const bar = document.querySelector("#ng-intro .ngf-shut .ngf-top")?.getBoundingClientRect().bottom ?? 0, all = [
      ...[...document.querySelectorAll("#ng-intro :is([data-words] :is(h2,p,button),[data-marks] p)")].map((q) => box("words: " + q.textContent, range(q))), ...[...document.querySelectorAll("#ng-intro .ngi-dot")].map((q) => box("a dot", q.getBoundingClientRect())),
      ...[...document.querySelectorAll("[data-tech]")].filter((q) => q.getClientRects().length && !cut(q)).map((q) => box("card: " + (q as HTMLElement).dataset.tech, q.getBoundingClientRect())), ...names.filter((n: any) => n.b > bar)]
    if (a._sweep) { const n = a.nodes[a._sweep.idx], z = a.W / a.cam.vw, c = a.canvas.getBoundingClientRect(), x = (n.x - a.cam.cx) * z + a.W / 2 + c.left, y = (a._LY(n) - a.cam.cy) * z + a.H / 2 + c.top, k = 24 * z; all.push({ what: "the needle", l: x - k, r: x + k, t: y - k, b: y + k }) }
    return { looked: every.length, beside, line, points, names: names.length, skip: { word: e.textContent, kept: a._nameBlocks().blocks.some((q: any) => q.el === e), tall: b.height >= 44, corner: b.top >= 4 && b.top <= 24 && innerWidth - b.right >= 4 && innerWidth - b.right <= 28, quiet: !parseFloat(s.borderTopWidth) && light(s.backgroundColor) < 0.05 && +s.fontWeight < +getComputedStyle(document.querySelector("#ng-intro .ngi-next") || e).fontWeight + 1 && light(s.color) < 0.9, letters: light(s.color) > 0.75 && parseFloat(s.fontSize) >= 15,
      lost, on: all.filter((q) => q.l < b.right && q.r > b.left && q.t < b.bottom && q.b > b.top).map((q) => q.what) } }
  }
}
const SEEN = { word: "Skip", kept: true, tall: true, corner: true, quiet: true, letters: true, lost: [], on: [] }
/** Every frame the page draws while a story stands: where each of its words is, what it says of the move while it happens, and what lies under that. */
const watch = () => {
  const w = window as W, place = new Map<Element, number[]>(), under = new Map<string, number[]>(), log = (w.__watch = { frames: 0, names: 0, titles: [] as string[], lines: [] as string[], off: [] as string[], moved: [] as string[], news: [] as string[], over: [] as string[], ground: [] as string[], way: "", ways: {} as Record<string, string>, room: 0, away: 0, awayAt: "", going: false, two: [] as string[], needle: 0, won: 0, marks: 0, asked: [] as string[], never: [] as string[], cards: [] as string[], head: [] as string[], dots: [] as string[], flow: [] as any[], when: {} as Record<string, number>, skip: [] as string[], skips: 0, steps: {} as Record<string, any>, back: [] as number[], hand: null as any, last: null as any, aim: null as any }); let stood: any = null; let left: number | null = null; const HAND = /^(Your turn|They caught you)$/   // where the story shows the cards
  const note = (list: string[], text: string) => { if (list.length < 8 && !list.includes(text)) list.push(text) }
  const opacity = (e: Element | null): number => (e ? +getComputedStyle(e).opacity * opacity(e.parentElement) : 1), text = (e: Element) => (e.textContent || "").trim().replace(/\s+/g, " "); w.__title0 = () => { const e = [...document.querySelectorAll("#ng-intro [data-words]:not(.ngi-out) h2")].at(-1); return e ? text(e) : "" }; w.__title = w.__title0
  const cut = (e: Element | null): boolean => !!e && (getComputedStyle(e).clipPath === "inset(0px 0px 100%)" || cut(e.parentElement))
  const box = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }
  const app = () => document.querySelector<HTMLElement>(".ng-evtoast"), news = () => { const e = app(); return e && text(e) && opacity(e) > 0.05 && getComputedStyle(e).clipPath === "none" ? e : null }
  /** The line of what happens, whoever writes it. */
  const line = () => [document.querySelector("#ng-intro .ngi-now"), news()].filter((e): e is HTMLElement => !!e && opacity(e) > 0.3)
  const look = () => {
    requestAnimationFrame(look); const root = document.querySelector("#ng-intro"), a = w.__neural
    // the film's last frame: its words, where the player stands and how far its marks have come
    const gold = root && [...root.querySelectorAll(".ngf-steps b")].map((e) => e.getBoundingClientRect().width / e.parentElement!.getBoundingClientRect().width); if (gold?.length && a?.nodes && w.__title0()) log.last = { title: w.__title0(), at: a.currentPos, steps: gold.map((v) => (v > 0.95 ? "full" : v > 0 ? "runs" : "empty")).join() }
    // the page given back: where the story's last flight goes (its own hold on the camera, which is gone with it), and where the hand's upper edge stands, frame by frame
    if (root && a?._camHoldTarget) log.aim = { cy: a._camHoldTarget.cy, vw: a._camHoldTarget.vw, at: a.currentPos }; if (root) { log.back = []; log.hand = /caught you/.test(log.titles.at(-1) || "") && w.__title0() ? document.querySelector("#reader-hand-body")!.getBoundingClientRect().top : null }   // (of the last story, where a test plays two)
    if (!root && log.frames && log.back.length < 400) { const h = document.querySelector("#reader-hand-body")?.getBoundingClientRect(); if (h?.height) log.back.push(Math.round(h.top)) }
    if (!root || !a?.nodes) return; log.frames++
    for (const e of root.querySelectorAll("h2,p:not(.ngi-sr),button")) {
      if (!text(e) || opacity(e) < 0.05) continue; const r = box(e), q = e.getBoundingClientRect(), was = place.get(e) || (place.set(e, [q.left, q.width]), [q.left, q.width])
      if (e.tagName === "H2" && log.titles.at(-1) !== text(e)) log.titles.push(text(e))
      // (15: a word comes from 14 px below its place)
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -15 || r.bottom > innerHeight + 15) note(log.off, `${text(e)}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`)
      if (Math.abs(q.left - was[0]) > 1.5 || Math.abs(q.width - was[1]) > 1.5) note(log.moved, text(e))
    }
    // ONE THING IS SAID AT A TIME: words that go are gone before the next begin. How strongly each is seen, in this very frame (the arrows' words belong to those they came with)
    const said = new Map<Element, { o: number; t: string }>(); for (const e of root.querySelectorAll("[data-words],[data-marks]")) {
      const o = Math.max(0, ...[e, ...e.querySelectorAll("*")].filter((q) => [...q.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map(opacity)), k = e.hasAttribute("data-marks") ? e.previousElementSibling! : e, had = said.get(k)
      if (o > 0.05) said.set(k, { o: Math.max(o, had?.o || 0), t: had?.t || text(e).slice(0, 40) })
    }
    if (said.size > 1 && log.two.length < 4) log.two.push([...said.values()].map((q) => `${q.o.toFixed(2)} ${q.t}`).join(" | "))
    // Skip, for as long as it is there: its middle is its own, whatever flies, comes or goes
    const skip = root.querySelector(".ngi-skip"), b = skip?.getBoundingClientRect(); if (skip && b) { log.skips++; const on = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (on !== skip) note(log.skip, `${log.titles.at(-1)}: ${on?.outerHTML.slice(0, 70)}`) }
    // each step once, as it stands: its words at rest for a third of a second, and the map's names of a frame drawn since (at the needle, and under a phone's panel, it writes none)
    const says = w.__title0(), words = root.querySelector("[data-words]:not(.ngi-out)")
    // (transitions left out: a side's button lights up and goes out for as long as it waits)
    if (!says || stood?.says !== says || words!.getAnimations({ subtree: true }).some((q) => q.playState === "running" && !(q instanceof CSSTransition))) { if (stood?.names) w.__names = null; stood = says ? { says, since: performance.now(), names: false } : null }
    else if (!log.steps[says] && performance.now() - stood.since > 330) {
      if (!stood.names) { stood.names = true; w.__names = []; a.requestFrame("test") }
      else if (w.__names?.length || performance.now() - stood.since > 700) { log.steps[says] = w.__inspect(w.__names, HAND.test(says) ? "#reader-hand-body,.ng-optionrow" : ""); w.__names = null }
    }
    // no question of the app's, its answers or its clock; and what the story says, or has read out, never calls a side or a dot a "place", never names the needle, and asks for no press to go on
    // (from this story's own first words on: what stood before a story asked for in Settings fades away under it)
    const seen = (e: Element) => e.getClientRects().length > 0 && opacity(e) > 0.05 && !cut(e) && (e as any).checkVisibility({ checkVisibilityCSS: true }), all = (q: string) => [...document.querySelectorAll(q)].filter(seen), now = log.titles.at(-1) || ""
    if ((root as W).__words ||= !!root.querySelector("[data-words] h2")) {
      for (const e of all(".ng-landcard,.ng-landstack,[data-land-nav],[data-land-q],[data-land-mc-opt]")) note(log.asked, `${now}: ${e.className || e.tagName}`)
      // the cards are there while they are asked for, and never else; the line over them, and its X, not in a story at all
      const cards = all("[data-tech]").filter((e) => { const b = e.getBoundingClientRect(); return b.left < innerWidth - 8 && b.right > 8 }); if (cards.length && !HAND.test(now)) note(log.cards, `${cards.length} after "${now}"`)
      for (const e of all("[data-choice-group]>div:first-child,[data-choice-value-status],[data-hand-close]")) note(log.head, `${now}: ${text(e) || e.tagName}`)
      // the two dots of the place, and which of them has its light on (its own opacity over a half: it comes and goes)
      const dots = [...root.querySelectorAll(".ngi-dot")], lit = dots.map((e, i) => (+getComputedStyle(e.querySelector("i")!).opacity > 0.5 ? ["top", "bottom"][i] : "")).filter(Boolean).join("+"); if (dots.length && log.dots.at(-1) !== lit) log.dots.push(lit)
      // FROM THE SIDE TO THE MOVE, every frame: what is there, what the map says of the place, and where the camera has it
      const l = a._lastPairLabel, n = a.nodes[a.currentPos], m = n && a.pairMid(n), z = a.W / a.cam.vw
      if (a._execution && /Your turn/.test(now)) log.going = true   // the move is on its way: from here the map names what it does
      if (n && /two sides|Your turn/.test(now) && !log.going && log.flow.length < 1500) log.flow.push({ t: Math.round(performance.now()), now, over: !!document.querySelector("[data-tech]:hover"), words: !!w.__title0(), dots: dots.filter(seen).length, cards: cards.length, marks: all("#ng-intro [data-marks]").length, name: l?.focused ? l.main : "", role: l?.focused ? l.sub : "", lit: a._litT, x: (m.x - a.cam.cx) * z + a.W / 2, y: (m.y - a.cam.cy) * z + a.H / 2, z })
      if (w.__title0()) log.when[w.__title0()] ??= performance.now(); if (a._sweep && !a.paused) log.when.runs ??= performance.now()
    }
    for (const t of [root.textContent!, ...[root, ...root.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")!)]) if (/place|needle|swing|\bgreen\b|go on\b|continue/i.test(t)) note(log.never, t.trim().slice(0, 90))
    log.marks = Math.max(log.marks, a._marks?.length || 0)
    const mine = root.querySelector(".ngi-now"), up = news(); if (mine && text(mine) && log.lines.at(-1) !== text(mine)) log.lines.push(text(mine)); if (up) note(log.news, text(up))
    const bar = root.querySelector(".ngf-shut .ngf-low"); if (mine && (box(mine).top < innerHeight / 2 || bar && !bar.getAnimations().length && box(mine).top < bar.getBoundingClientRect().top)) note(log.ground, text(mine))
    // the light of a move on its way: how long at most, by the app's clock, it was off the picture (the camera catches up with it)
    const p = mine && a.pulse && !a.pulse.done ? a.headPos() : null
    if (p) { const s = a.W / a.cam.vw, x = (p.x - a.cam.cx) * s + a.W / 2, y = (p.y - a.cam.cy) * s + a.H / 2 + a.canvas.getBoundingClientRect().top; left = x > 0 && x < innerWidth && y > (root.querySelector(".ngf-shut .ngf-top")?.getBoundingClientRect().bottom ?? 0) && y < box(mine!).top ? null : left ?? a.now; if (left != null && a.now - left > log.away) { log.away = a.now - left; log.awayAt = [log.titles.at(-1), log.lines.at(-1), Math.round(x), Math.round(y), Math.round(s * 100) / 100].join(" | ") } } else left = null
    // how wide the picture is at the needle, and at its widest while a finish works
    if (a._sweep) log.needle = a.cam.vw; if (mine && / works$/.test(text(mine)) && a.nodes[a.currentPos]?.ty === "submissions") log.won = Math.max(log.won, a.cam.vw)
    // the opponent's way: every place it goes through has been over the line and under what lies at the top while it was on its way (the picture is three times the rest at most and pans with
    // the light where they lie further apart, v1.437.3: exchange-camera.spec.ts); and how far under the upper bar the one it leads to stands
    const c = a._chain; if (c?.opp != null && c.out == null && mine) {
      const s = a.W / a.cam.vw, y0 = a.canvas.getBoundingClientRect().top, top = Math.max(0, root.querySelector(".ngf-shut .ngf-top")?.getBoundingClientRect().bottom ?? 0), low = box(mine).top
      const at = (i: number) => [(a.nodes[i].x - a.cam.cx) * s + a.W / 2, (a._LY(a.nodes[i]) - a.cam.cy) * s + a.H / 2 + y0], way = c.legs.filter((L: any) => L.who === "opp").flatMap((L: any) => [L.a, L.b]); log.room = at(way.at(-1))[1] - top
      for (const i of way) { const [x, y] = at(i); if (x > 0 && x < innerWidth && y > top && y < low) log.ways[i] = ""; else log.ways[i] ??= `${a.nodes[i].t}: ${Math.round(x)}, ${Math.round(y)} of ${Math.round(top)} to ${Math.round(low)}` }
      log.way = Object.values(log.ways).filter(Boolean).join(" | ") || "seen"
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
  const s = await page.evaluate(() => (window as W).__watch); expect(s.frames, "premise: the story was looked at").toBeGreaterThan(100); expect(s.titles.length, "premise: its titles were seen: " + s.titles.join(" | ")).toBeGreaterThanOrEqual(7 - from); expect(s.names, "premise: the map wrote names while a line of what happens stood").toBeGreaterThan(20)
  expect(s.off, "every title and line is on the screen in every frame it takes").toEqual([]); expect(s.moved, "words stand still, whatever the camera does").toEqual([])
  expect(s.over, "what happens is never written over a name on the map, and none comes to rest under it").toEqual([]); expect(s.news, "...nor twice: the app's own line of it is away").toEqual([]); expect(s.ground, "...and stands low, under the picture, on the film's own bar").toEqual([])
  expect(s.skips, "premise: Skip was looked at").toBeGreaterThan(100); expect(s.skip, "nothing lies over Skip in any frame, a move on its way included").toEqual([])
  for (const [t, is] of Object.entries<any>(s.steps)) {
    expect(is.looked, "premise: the page was looked at").toBeGreaterThan(50); expect(is.beside, `nothing of the page that is not the story's is seen at "${t}"`).toEqual([])
    if (is.line) { expect(is.line.broken, `no sentence of the line under "${t}" is broken in its middle, or cut`).toEqual([]); expect(is.line.whole, "premise: the line is its sentences").toBe(true); expect(is.line.words, `the line under "${t}" is short: words`).toBeLessThanOrEqual(10) }
    if (is.skip) { expect(is.points, "premise: Skip was looked at point by point").toBeGreaterThan(100); expect(is.skip, `Skip is quiet and can be read, nothing over it and nothing under it, at "${t}"`).toEqual(SEEN) }
  }
  for (const [i, line] of [...LINES[g], LAST, GROWS].entries()) if (i + 1 >= from) expect((s.steps[Object.keys(s.steps).find((t) => TITLES[i].test(t))!]?.line?.text ?? "").replace(/\b(Tap|Click)\b/, "*"), `the line of step ${i + 1}`).toMatch(i === 3 ? new RegExp(`^(${LAST.replace(/\./g, "\\.")})?$`) : new RegExp("^" + line.replace(/[.?*]/g, "\\$&") + "$"))
  expect(Object.values<any>(s.steps).filter((q) => q.names).length, "premise: the map's names were looked at").toBeGreaterThan(2)
  expect(Object.values<any>(s.steps).filter((q) => q.skip).length, "premise: every step with a Skip was looked at: " + Object.keys(s.steps).join(" | ")).toBeGreaterThanOrEqual(7 - from)
  expect(s.asked, "no question, answer or clock of one is shown in a story").toEqual([]); expect(s.never, "a side or a dot is never called a place; the needle is not named, and nothing asks for a press to go on").toEqual([])
  expect(s.cards, "cards are shown while they are asked for, and never else: no hand with the one card of a finish").toEqual([]); expect(s.head, "the line over the cards is not in the story").toEqual([])
  expect(s.two, "the old words are gone before the new ones begin: how strongly both are seen in one frame").toEqual([])
  if (from <= 3) flows(s, g)
  const caught = s.titles.includes("They caught you"), want = hit ? [/^You go for /, /^Your .+ works$/, ...(move === "finish" ? [] : [/^You are (still )?in /])] : [/^You go for /, /^Your .+ (failed|was countered)$/, /^Opponent goes for /, caught ? /^You are caught in / : /^You are (still )?in /]
  let i = 0; for (const t of s.lines) if (want[i]?.test(t)) i++
  expect(i < want.length ? { said: s.lines, missing: String(want[i]) } : "all", "what the move does is told where the words stand, while it happens").toBe("all")
  expect(s.lines.filter((t: string) => t.split(/\s+/).length > 10 || / from |:/.test(t)), "...one short line at a time").toEqual([])
  expect(s.away, "the picture goes with the move: seconds its light was out of sight (" + s.awayAt + ")").toBeLessThan(0.8)
  if (hit && move === "finish") { expect(s.won, "premise: a finish worked").toBeGreaterThan(0); expect(s.won / s.needle, "a win is shown where it happens: the picture does not swing out and back").toBeLessThan(4) }   // (the last words' own picture is up to 2.5 times the needle's; a swing was 29)
  if (!hit) expect(s.way, "the opponent's way is seen, every place of it, over that line").toBe("seen")
  expect(s.marks, "the map's edge has no marks while a story stands").toBe(0)
}
/** THE TWO SIDES, AND THE WAY FROM THERE TO THE MOVE. The dots have their lights in turn: watched, the upper with the first half of the line, the lower with the second, and the
 *  upper stays; to be picked, both, before the press. From the last look at the sides to the move nothing flickers: every part comes at most once and stays, and the camera goes one way. */
function flows(s: any, g: string) {
  const f = s.flow as any[], runs = (k: (q: any) => any, list = f) => list.map(k).filter((v, i, a) => !i || v !== a[i - 1])
  expect(f.length, "premise: the way from the side to the move was looked at, frame by frame").toBeGreaterThan(20)
  const lights = s.dots.filter(Boolean)
  if (g === "watch") expect(s.dots.join(" ").trim().replace(/\s+/g, " "), "the upper dot blinks with the first half of the line, the lower with the second, and then the upper stays lit").toMatch(/^top( top)* bottom( bottom)* top$/)
  else expect([...new Set(lights)].sort(), "both dots blink").toEqual(["bottom", "top"])
  const side = f.at(-1).role, after = f.slice(g === "pick" ? f.findIndex((q) => q.role) : f.findLastIndex((q) => q.words && /two sides/.test(q.now)) + 1);   // (`pick`: from the press on, its words still going: a flash falls there)
  expect(after.length, "premise: ...and after its words").toBeGreaterThan(5)
  const names = f.filter((q) => !q.over)   // (a card under the mouse has its own move named on the map: the app's)
  expect(runs((q) => q.name, names), "the map calls it by one name, in every frame").toEqual(["Side Control"])
  expect(runs((q) => q.role, names), g === "pick" ? "no side is written before it is picked, and then the one picked, once" : "the side one starts on is written from the first").toEqual(g === "pick" ? ["", side] : ["TOP"])
  for (const [what, k] of [["the dots' lights", (q: any) => q.dots > 0], ["the cards", (q: any) => q.cards > 0], ["the arrows", (q: any) => q.marks > 0], ["the words of the move", (q: any) => q.words && /Your turn/.test(q.now)]] as const) expect(runs(k, after).length, what + " come at most once, or go at most once").toBeLessThanOrEqual(2)
  expect(runs((q) => q.cards > 0, after).at(-1), "premise: the cards are there at last").toBe(true); expect(runs((q) => q.lit, after).length, "no flash and no lights of an arrival once the side is picked").toBeLessThanOrEqual(1)
  // the camera: one flight, with no way back (a pixel or two of it is the last of the flight before)
  for (const d of ["x", "y", "z"]) { const v = after.map((q) => q[d]), way = v.slice(1).reduce((n, q, i) => n + Math.abs(q - v[i]), 0), net = Math.abs(v.at(-1)! - v[0]); expect(way - net, `the camera goes one way from the side to the move (${d})`).toBeLessThan(d === "z" ? 0.02 * v[0] : 4) }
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
  const { roll = 0.01, opp, loaded = false, stay = true, ...boot } = opts   // `stay`: the film's longer waits (HELD) stand until they are pressed away: a slow machine would read them too late.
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
  if (stay) await page.evaluate(hold, HELD)
  return j
}
// (the two dots go by the clock, so the last wait of theirs is what is left of its 2450 ms: known by the dot that is lit, whose other waits are 1500 at most. It can be a part of a ms LONGER too:
// a browser cuts the wait before it to whole ms, which then ends early; 24 of 60 on a blank page, by 0.7 at most, so "less than 2450" was a red now and then)
const hold = (held: number[]) => {
  const w = window as W, real = w.setTimeout; w.__held = {}
  const which = (ms: number) => held.find((h) => h === ms || (h === 2450 && ms > 1600 && ms < h + 1 && document.querySelector(".ngi-lit")))
  w.setTimeout = (f: any, ms: number, ...x: any[]) => { const h = which(ms); if (h) w.__held[h] = (w.__held[h] || 0) + 1; return real(f, h ? 6e5 : ms, ...x) }
}
const sent = (page: Page) => page.evaluate(() => ((window as W).posthog.__loaded ? JSON.parse(sessionStorage.getItem("__told") || "[]") : [...(window as W).posthog]).filter((c: any) => c[0] === "capture" && /^neural_onboarding_/.test(c[1]))
  .map((c: any) => [c[1].slice(18), c[2].step, c[2].side, c[2].why].filter((x) => x != null).join(" ")))
const key = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("bjj_onboarding") || "null"))
const files = (page: Page) => page.evaluate(() => performance.getEntriesByType("resource").map((r) => (r.name.match(/\/app\/(intro[\w-]*)\.js/) || [])[1]).filter(Boolean).sort())

/** A finger or a mouse at the middle of what `sel` shows, once it stands still and nothing lies over it. "" is a point of the screen, its middle unless `at`. */
async function press(page: Page, sel: string, spot?: [number, number]) {
  const at = async () => page.evaluate(([s, p]: any) => {
    if (!s) return { x: p?.[0] ?? innerWidth / 2, y: p?.[1] ?? innerHeight / 2, ok: true }
    const e = [...document.querySelectorAll(s)].find((q) => q.getClientRects().length), r = e?.getBoundingClientRect(); if (!e || !r) return null
    const x = Math.min(innerWidth - 4, Math.max(4, r.left + r.width / 2)), y = r.top + Math.min(r.height / 2, 30), hit = document.elementFromPoint(x, y)
    return { x, y, ok: !!hit && (e === hit || e.contains(hit)), over: hit?.outerHTML.slice(0, 90) }
  }, [sel, spot])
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
/** The page a story gives back is laid out before it is seen: from its first frame on no card of the hand jumps, nor from where it stood under the last words, where they were shown. */
async function still(page: Page) {
  await page.waitForTimeout(700); const { back, hand } = await page.evaluate(() => (window as W).__watch), tops = [...(back as number[]), ...(hand == null ? [] : [Math.round(hand)])]
  expect(back.length, "premise: the hand was looked at, frame by frame").toBeGreaterThan(5); expect(Math.max(...tops) - Math.min(...tops), "the cards stand still from the first frame, in px").toBeLessThanOrEqual(2)
}
/** THE FILM ENDS IN THE GAME: from its last words on there is no screen, no word and no press more. The player stands where the roll has led, with cards to play; the line at the
 *  foot is at its end, what is told aloud is told once, and the keys are where they are after a Skip. `press`: the last words pressed away, or left to go by themselves; `out`: who is
 *  caught presses a way out while the words still stand, and it plays. */
async function endsInGame(page: Page, { press: away = true, won = false, study = false, out = false } = {}) {
  const now = () => page.evaluate(() => (window as W).__watch.last); let last = await now(); const caught = last.title === "They caught you"
  if (away) {
    expect(await page.evaluate(() => (window as W).__held[3200]), "premise: the last words stand until they are pressed").toBe(1); expect(last.steps, "five steps are behind them, and the sixth runs, or is full").toMatch(/^(full,){5}(runs|full)$/)
    if (caught) {
      expect(await page.evaluate(() => { const a = (window as W).__neural, e = [...document.querySelectorAll("[data-tech]")].filter((q) => { const r = q.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return r.width && h && q.contains(h) }); return { ways: a._optList.every((o: any) => o.action === "escape"), there: e.length > 0 } }), "who is caught has the ways out before them").toEqual({ ways: true, there: true })
      expect(await page.evaluate(() => (window as W).__watch.steps["They caught you"].line.text), "...and is told so").toBe("Pick your way out.")
    }
    if (out) { const was = await page.evaluate(() => (window as W).__neural._optList.length); expect(was).toBeGreaterThan(0); await press(page, CARD); await expect(page.locator("#ng-intro"), "a way out pressed under the last words ends the story at once").toHaveCount(0, { timeout: 2000 }); expect(await page.evaluate(() => { const a = (window as W).__neural; return { plays: a._execution?.idx != null || a.activeMove?.verb === "Escaping", paused: !!a.paused } }), "...and plays").toEqual({ plays: true, paused: false }); return givenBack(page, [7, 0]) }
    await press(page, "", caught ? [20, 130] : undefined)
  }
  await expect(page.locator("#ng-intro"), "the film ends in the game, with nothing to press away").toHaveCount(0, { timeout: 20_000 }); await givenBack(page); await expect(page, "the address is the place's own as soon as it is over").toHaveURL(/\/(Positions|Submissions)\//); await expect(page.locator(".ngf-bar,.ngf-end")).toHaveCount(0)
  if (!away) { last = await now(); expect(last.steps, "the six marks at the foot are full").toBe(Array(6).fill("full").join()) }
  expect(await page.evaluate(() => (window as W).__watch.titles.at(-1)), "no words come after the last ones").toBe(last.title)
  expect(await page.evaluate(() => document.activeElement === document.body), "the keys are the page's, as after a Skip").toBe(true)
  await expect(page.getByRole("status").filter({ hasText: "The introduction is over. The game is yours." }), "its end is told aloud, in one short line").toHaveCount(1)
  if (!won) {
    expect(await page.evaluate(() => (window as W).__neural.currentPos), "the player stands where the roll has brought them").toBe(last.at); await still(page)
    expect(await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], t = a.rollCamTarget(a.pairMid(n), false, n.idx), was = (window as W).__watch.aim, y = (c: any) => ((a._LY(n) - c.cy) * a.W) / c.vw; return { place: was.at === a.currentPos, off: Math.abs(y(t) - y(was)) > 4 ? Math.round(y(t) - y(was)) : 0, nearer: Math.abs(t.vw / was.vw - 1) > 0.03 ? t.vw / was.vw : 1 } }), "the film's last flight goes to where the app itself frames the place, a catch like any other").toEqual({ place: true, off: 0, nearer: 1 })
    // WHO IS CAUGHT SEES THE CATCH AS IN ANY ROLL: the place, once the picture stands still, is not under the line that says what holds them
    if (caught && !out) {
      const at = () => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], c = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, r = document.querySelector(".ng-evtoast")!, q = r.getBoundingClientRect(), x = Math.round((n.x - a.cam.cx) * s + a.W / 2 + c.left), y = Math.round((a._LY(n) - a.cam.cy) * s + a.H / 2 + c.top); return { x, y, said: / locked in$/.test(r.textContent!.trim()), under: x > q.left - 12 && x < q.right + 12 && y > q.top - 12 && y < q.bottom + 12 } })
      await page.waitForTimeout(1000); let was = await at(); for (let i = 0; i < 20; i++) { await page.waitForTimeout(250); const now = await at(), rest = now.x === was.x && now.y === was.y; was = now; if (rest) break }
      expect({ said: was.said, under: was.under }, `the place one is caught in lies clear of the line that says so (${was.x}, ${was.y})`).toEqual({ said: true, under: false })
    }
  }
  // (a study's finish is no win: the app keeps its page there, and one press for a new roll in the hand's place)
  if (study) return expect(page.locator("[data-study-new-roll]")).toBeVisible()
  // (a roll that is won is followed by the app's next one: at once, not after its count of seven seconds, whose own word for the win no story shows)
  if (won) expect(await page.evaluate(() => { const a = (window as W).__neural; return { counting: !!a.endZoom, next: a._rollsBegun > 0 } }), "after a win the next roll is under way").toEqual({ counting: false, next: true })
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a._optList?.length > 0 && !a._execution && !a.paused }), { message: "cards are ready, and the clock runs", timeout: 60_000 }).toBe(true)
  await press(page, CARD); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx != null || (window as W).__neural.beats.at(-1)?.beat === "commit"), { message: "and the first card plays" }).toBe(true)
}

/** Whose hand is dealt, and whether it is the content's own for that side. */
const seat = (page: Page) => page.evaluate((lists) => { const a = (window as W).__neural, n = a.nodes[a.currentPos], hand = a._optList.filter((o: any) => !o.threat).map((o: any) => a.nodes[o.idx].t); return { id: n.id.split("/")[1], side: a.playerRole, orb: n.role, cards: hand.length > 3, theirs: hand.filter((t: string) => !lists[a.playerRole].includes(t)) } }, { top: movesOf("top"), bottom: movesOf("bottom") })
const seated = (side: string) => ({ id: "Side-Control", side, orb: side, cards: true, theirs: [] })

/** The two dots of the place and what lies over them, the two buttons, and whether anything of it looks chosen (their lights aside, which come and go in turn: introduction-steps.spec.ts). */
const sides = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, n = a.nodes[a.currentPos], c = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } }
  const btns = [...document.querySelectorAll("#ng-intro .ngi-side")], look = (e: Element) => { const own = e as HTMLElement, was = own.className; own.style.transition = "none"; own.classList.remove("ngi-lit"); const q = getComputedStyle(e), is = [q.color, q.backgroundColor, q.borderTopColor, q.borderTopWidth, q.outlineStyle, q.boxShadow, q.opacity].join(" | "); own.className = was; own.style.transition = ""; return is }, two = [n, a.nodes[n.pi]].sort((p: any) => (p.role === "top" ? -1 : 1))
  const at = two.map((q: any) => [(q.x - a.cam.cx) * s + a.W / 2 + c.left, (a._LY(q) - a.cam.cy) * s + a.H / 2 + c.top]), dots = [...document.querySelectorAll("#ng-intro .ngi-dot")]
  // whose a press is at three points of each dot: its middle, and a third of the way to the other and from it
  const own = at.map(([x, y], i) => [0, -0.3, 0.3].map((k) => dots.indexOf(document.elementFromPoint(x, y + k * (at[1][1] - at[0][1]))?.closest(".ngi-dot") as Element) === i))
  return { at, own, sides: btns.map((b) => ({ name: b.textContent, look: look(b), ...box(b) })), dots: dots.map((e) => ({ press: e.tagName === "BUTTON", read: e.getAttribute("aria-hidden") !== "true", tab: (e as HTMLElement).tabIndex >= 0, light: box(e.querySelector("i")!).w, ...box(e) })), held: document.activeElement?.closest(".ngi-side,.ngi-dot")?.textContent ?? "" }
})
/** How large each dot is in the picture itself, whoever draws it, its light out: px from its middle to where the ground begins, on the side away from the other. */
async function sizes(page: Page) {
  const off = (on: boolean) => page.evaluate((on) => { if (on) { const s = document.createElement("style"); s.id = "zz-off"; s.textContent = "#ng-intro .ngi-dot i{visibility:hidden}"; document.head.append(s) } else document.getElementById("zz-off")!.remove() }, on)
  const { at } = await sides(page); await off(true); const png = (await page.screenshot()).toString("base64"); await off(false)
  return page.evaluate(async ({ at, png }) => {
    const im = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob()), c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d")!, k = im.width / innerWidth; x.drawImage(im, 0, 0)
    return at.map(([px, py]: number[], i: number) => { const far: number[] = []; for (let d = -60; d <= 60; d += 10) { const t = ((i ? 90 : -90) + d) * Math.PI / 180; let r = 2; for (; r < 60; r += 0.5) { const p = x.getImageData(Math.round((px + r * Math.cos(t)) * k), Math.round((py + r * Math.sin(t)) * k), 1, 1).data; if (Math.max(p[0], p[1], p[2]) < 110) break } far.push(r) } return far.sort((p, q) => p - q)[6] })
  }, { at, png })
}
/** The two arrows at the first card's numbers: where their points are, and what they say. */
const arrows = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, card = a._optionCards.find((c: any) => c.opt === a._optList.find((q: any) => !q.threat)).card as HTMLElement, range = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }, k = card.getBoundingClientRect()
  const first = [...document.querySelectorAll("[data-choice-group=you] [data-tech]")].map((e) => e.getBoundingClientRect()).sort((p, q) => p.left - q.left)[0], words = [...document.querySelectorAll("#ng-intro [data-words]:not(.ngi-out) :is(h2,p)")].map(range)
  const marks = [...document.querySelectorAll("#ng-intro [data-marks]")].flatMap((m) => [...m.querySelectorAll("p")].map((p) => { const t = range(p), v = m.querySelectorAll("svg")[[...m.querySelectorAll("p")].indexOf(p)].getBoundingClientRect(); return { says: p.textContent, tip: [v.left + v.width / 2, v.top], t: { l: t.left, r: t.right, t: t.top, b: t.bottom }, foot: v.bottom } }))
  const nums = [".ngodds", "[data-choice-win]"].map((s) => range(card.querySelector(s)!)), on = (p: any, q: any) => p.l < q.r && p.r > q.l && p.t < q.b && p.b > q.t, B = words.map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom }))
  return { first: Math.abs(first.left - k.left) < 1, says: marks.map((m) => m.says), tips: marks.map((m, i) => (Math.abs(m.tip[0] - (nums[i].left + nums[i].right) / 2) < 2 && m.tip[1] >= nums[i].bottom - 6 && m.tip[1] < nums[i].bottom + 8 ? "at its number" : JSON.stringify([m.tip, nums[i]]))),
    bad: marks.flatMap((m, i) => [m.t.t < k.bottom && "on a card", m.foot > m.t.t + 1 && "its line runs through its words", (m.t.l < 0 || m.t.r > innerWidth || m.t.b > innerHeight) && "off the screen", B.some((b) => on(m.t, b)) && "on the words", marks.some((q, j) => j !== i && on(m.t, q.t)) && "on the other"].filter(Boolean)) }
})
const POINTS = { first: true, says: ["How often this move works", "How often you win the whole roll"], tips: ["at its number", "at its number"], bad: [] }

/** THE NUMBERS THE WORDS SPEAK OF CAN BE READ: each as the screen shows it, and once more with the story away. `worst`: how far the two pictures of one are apart, 0 to 255, on the
 *  average of its points (untouched: under 1; with the edge of the words' dark ground on it: 10 and more). The app's clock stands from here on. */
async function readable(page: Page) {
  const at = await page.evaluate(() => {
    const w = window as W; clearInterval(w.__pump); const range = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }, box = (r: DOMRect) => [r.left, r.top, r.right, r.bottom], on = (r: DOMRect) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
    const nums = [...document.querySelectorAll("[data-choice-group=you] [data-tech]")].flatMap((c) => [...c.querySelectorAll(".ngodds,[data-choice-win]")]).filter((e) => /\d/.test(e.textContent!)).map(range).filter((r) => r.left >= 0 && r.right <= innerWidth), words = [...document.querySelectorAll("#ng-intro [data-words]:not(.ngi-out) :is(h2,p)")]
    return { nums: nums.map(box), cut: nums.filter((r) => !on(r)).length, words: words.map((e) => e.textContent), off: words.map(range).filter((r) => !on(r)).length }
  })
  const shot = async () => (await page.screenshot()).toString("base64"), withIt = await shot(); await page.evaluate(() => { document.getElementById("ng-intro")!.style.visibility = "hidden" }); const without = await shot()
  const apart = await page.evaluate(async ({ nums, two }) => {
    const [p, q] = await Promise.all(two.map(async (png) => { const im = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob()), c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d")!; x.drawImage(im, 0, 0); return { x, k: im.width / innerWidth } }))
    return nums.map(([l, t, r, b]) => { const of = ({ x, k }: any) => x.getImageData(l * k, t * k, Math.max(1, (r - l) * k), Math.max(1, (b - t) * k)).data, m = of(p), n = of(q); let d = 0; for (let i = 0; i < m.length; i++) d += Math.abs(m[i] - n[i]); return d / (m.length * 0.75) })
  }, { nums: at.nums, two: [withIt, without] })
  return { numbers: at.nums.length, cut: at.cut, off: at.off, words: at.words, worst: Math.round(Math.max(...apart) * 10) / 10 }
}

/** The story from step `from` to the game, by finger or mouse. `away`: the waits that stand (`stay`) are pressed away; without it nothing is pressed but the move, and in `pick` the side. */
async function play(page: Page, g: string, { from = 1, side = "top", dot = false, roll = 0.01, numbers = "", move = side === "top" ? "finish" : "place", away = true, out = false } = {}) {
  const on = async (name: string) => { await onScreen(page, name); if (away) await press(page, "") }
  for (const n of [1, 2]) if (from <= n) { await title(page, TITLES[n - 1]); if (away) await on(String(n)) }
  if (from <= 3) {
    await title(page, TITLES[2])
    // the cards' numbers held back from here on, as on a slow device: "late" until 3 s after the sides, "never" until the words of the hand stand
    if (numbers) await page.evaluate(() => {
      const w = window as W, was = new Map<Element, string>(), hold = () => { for (const c of w.__neural._optionCards || []) for (const e of c.card.querySelectorAll(".ngodds,[data-choice-win]")) if (e.textContent !== "\u2014") { was.set(e, e.textContent); e.textContent = "\u2014" } }
      hold(); const t = new MutationObserver(hold); t.observe(document.body, { childList: true, characterData: true, subtree: true }); w.__give = () => { t.disconnect(); for (const [e, text] of was) e.textContent = text }
    })
    const deals = () => page.evaluate(() => (window as W).__neural.beats.filter((b: any) => b.beat === "options_dealt").length), was = await deals()
    if (g === "watch") {
      if (away) { await expect.poll(() => page.evaluate(() => (window as W).__held[2450] || 0), { message: "premise: the upper dot stays lit until it is pressed on", timeout: 20_000 }).toBe(1); const two = await sides(page); expect([two.sides.length, two.dots.map((d) => d.press)], "watched: nothing to pick, no button").toEqual([0, [false, false]]); await on("3") }
    } else {
      await onScreen(page, "3"); const two = await sides(page)
      expect(two.sides.map((b) => b.name), "the two sides, in the app's own words").toEqual(["Top", "Bottom"]); expect(two.sides.filter((b) => b.h < 44 || b.w < 44), "...each large enough for a finger").toEqual([])
      expect(two.dots.length, "the dots themselves").toBe(2); two.dots.forEach((h, i) => { expect(h.press, "a dot takes the press").toBe(true); expect([h.read, h.tab], "what is read out, and reached by Tab, is the buttons").toEqual([false, false]); expect(Math.min(h.w, h.h), "a dot is large enough for a finger").toBeGreaterThanOrEqual(44); expect(Math.hypot((h.l + h.r) / 2 - two.at[i][0], (h.t + h.b) / 2 - two.at[i][1]), "each press lies on its own dot, the upper on top").toBeLessThan(2) })
      expect(two.own, "a press on a dot is that dot's, unseen as the other's light may lie there").toEqual([[true, true, true], [true, true, true]])
      expect(two.dots[0].b, "and neither on the other").toBeLessThanOrEqual(two.dots[1].t + 1)
      // NOTHING LOOKS CHOSEN BEFOREHAND: no button has the keys, the two look the same, the two dots are of one size, and the map draws neither as the one stood on
      expect(two.held, "no side has the keys").toBe(""); expect(two.sides[0].look, "the two buttons look the same").toBe(two.sides[1].look); expect(two.dots[0].light, "their lights are of one size").toBe(two.dots[1].light)
      const large = await sizes(page); expect(Math.min(...large), "premise: the dots are in the picture").toBeGreaterThan(6); expect(Math.abs(large[0] - large[1]), "neither dot is drawn as the one stood on, larger or in a glow: " + large).toBeLessThan(2)
      await expect.poll(() => page.evaluate(() => { const d = (window as W).__watch.dots; return ["top", "bottom"].every((q) => d.filter((x: string) => x === q).length > 1) }), { message: "both dots blink, in turn, for as long as nothing is picked", timeout: 15_000 }).toBe(true)
      await press(page, dot ? `.ngi-dot${side === "top" ? "" : " ~ .ngi-dot"}` : `.ngi-side:nth-child(${side === "top" ? 1 : 2})`)
    }
    if (numbers === "late") await page.evaluate(() => { setTimeout((window as W).__give, 3000) })
    await title(page, TITLES[3]); expect(await seat(page), "the player stands on the side they picked, or are told they start on, with that side's own hand").toEqual(seated(side)); expect(await deals() - was, "who keeps their side keeps their roll; the other side is one roll more").toBe(side === "top" ? 0 : 1)
  }
  await title(page, TITLES[3]); await onScreen(page, "4")
  expect(await page.evaluate(() => { const a = (window as W).__neural, o = a._optList.find((q: any) => !q.threat); return a._optionCards.find((c: any) => c.opt === o).card.querySelector(".ngodds").textContent }), "the number the words speak of is there").toMatch(numbers === "never" ? /^\u2014$/ : /\d/)
  await expect.poll(() => clear(page), { message: "the dot stands clear above the hand" }).toBe("")
  if (numbers === "never") { await expect(page.locator("#ng-intro [data-words]:not(.ngi-out)").last(), "a number is spoken of where there is one, late as it may come, and nowhere else").not.toContainText("%"); await expect(page.locator("#ng-intro [data-marks]"), "...and none is pointed at").toHaveCount(0); await page.evaluate(() => (window as W).__give()) }
  else await expect.poll(() => arrows(page), { message: "two arrows, each at its own number of the first card", timeout: 20_000 }).toEqual(POINTS)   // (the second number has a worker of its own, and may come after the words: `lateWinChance`)
  await expect.poll(() => page.evaluate(() => { const e = [...document.querySelectorAll(".ng-landcard,.ng-landstack,[data-land-nav]")].filter((x) => x.getClientRects().length); return [e.length > 0, e.filter((x) => getComputedStyle(x).clipPath === "none").map((x) => x.className)] }), { message: "nothing of the question's card is under the words" }).toEqual([true, []])
  // THE ONE PRESS: the first card. Everything after it goes by itself, an attack's finish too
  await press(page, CARD); await title(page, TITLES[4])
  if (away) { await onScreen(page, "5"); expect(await page.locator("#ng-intro button").evaluateAll((b) => b.map((q) => q.textContent)), "nothing to press but Skip and Next").toEqual(["Skip", "Next"]); expect(await page.evaluate(() => { const a = (window as W).__neural; return !!a._sweep && a.paused }), "premise: the chance is drawn, and stands").toBe(true); await press(page, "") }
  await title(page, roll < 0.5 ? /^(It worked|They tapped\. You won)$/ : /^(Not this time|They caught you)$/)
  if (!away) { await endsInGame(page, { press: false, won: roll < 0.5 && move === "finish" }); return watched(page, g, roll < 0.5, from, move) }   // (they go by themselves: nothing of them is read by a round trip)
  await onScreen(page, "after")
  expect(await page.evaluate((sel) => { const a = (window as W).__neural, s = a.submissionNode(a.nodes[a.currentPos]), t = [...document.querySelectorAll(sel)].at(-1)!.textContent; return (!!s && a.playerRole !== s.fromRole) === (t === "They caught you") }, TITLE), "that they are caught is said to who is caught, and to nobody else").toBe(true)
  const { said, stayed } = await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos]; return { said: [...document.querySelectorAll("#ng-intro [data-words]:not(.ngi-out) p")].at(-1)?.textContent || "", stayed: n.ty === "positions" && n.posId === "side-control" } })
  if (/^You are /.test(said)) expect(/ still in /.test(said), `"${said}": still is said where they have not left the place, and nowhere else`).toBe(stayed)
  expect(await page.evaluate(() => +getComputedStyle((window as W).__neural.evCenterRef.current).opacity), "the app's own word on the round's end does not lie over the move's name").toBeLessThan(0.05)
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural, l = a._lastPairLabel?.focused ? a._lastPairLabel : a._lastRichLabel?.big ? a._lastRichLabel : null, n = a.nodes[a.currentPos]; return !!l && (l.idx === n.idx || l.idx === n.pi) }), { message: "the place one is in now has its name on the map, whoever has whom" }).toBe(true)
  await endsInGame(page, { won: roll < 0.5 && move === "finish", out }); return watched(page, g, roll < 0.5, from, move)
}
/** Nothing of the story is left over the app, its clock runs, and its hand can be seen. No hold on the camera either, also for who is caught: the app has none of its own there since v1.438.4. */
async function givenBack(page: Page) {
  await expect(page.locator("#ng-intro")).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural, own = ["fx", "tensionSweep", "_tickDecision", "showCenter", "_syncUrl", "setEvent", "_viewRect", "startExecution", "flare", "startLandRipple", "seatWord", "_fold", "get"].filter((k) => Object.hasOwn(a, k))
    // (the line of marks along the map's edges lays itself over four of them too, for good (`_planNames` since v1.437.1): whole, or not at all, and never the story's)
    const edge = ["_edge", "draw", "_nameBlocks", "_updateHover", "_planNames"].map((k) => Object.hasOwn(a, k)); if (new Set(edge).size > 1 || /data-words|caught|\|intro/.test(String(a.draw) + a._nameBlocks + a._planNames) || a._updateHover.length < 1) own.push("edge " + edge)
    // (and the framing of a place over two that the story lays itself over: both, whole and with nothing of the story, or neither)
    const place = ["_placeView", "_planNames", "draw"].map((k) => Object.hasOwn(a, k)); if (place[0] !== place[1] || place[0] && !place[2] || /this\.n|\|intro/.test(String(a._planNames))) own.push("place " + place)
    const cut = [...document.querySelectorAll("#reader-hand-body,.ng-landcard,.ng-reader-article,.ng-logo,.ng-search")].filter((e) => getComputedStyle(e).clipPath !== "none").length
    return { own, cut, sheets: [...document.querySelectorAll("style")].filter((e) => !e.textContent).length, paused: !!a.paused, held: a._camHoldTarget ? a._camHoldSecs : 0 }
  }), { message: "nothing of the story is left, and no hold on the camera" }).toEqual({ own: [], cut: 0, sheets: 0, paused: false, held: 0 })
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
/** From the top the first card is an attack: here the hand is dealt with a move to another place first, by the app's own ranking of what is left. */
const placeFirst = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, was = a.optionsFor; a.optionsFor = function (...x: any[]) { const all = was.apply(a, x), to = all.filter((o: any) => a.nodes[o.idx].ty === "transitions"); return document.querySelector("#ng-intro") && to.length > 3 ? to : all } })
const all = (side = "top") => ["drawn", "step 1", "step 2", "step 3 " + side, "step 4", "step 5", "step 6", "done"]

/** THE TWO NUMBERS OF A CARD DO NOT COME TOGETHER: the win chance is worked out by a worker of its own, and on a slow device it comes after the words that send the player to it.
 *  Held back here from the sides on. `__give` hands it over the way the app writes it: the card's numbers anew, as a whole (on a card the hand has given up too). */
function lateWinChance(g: (typeof STORIES)[number], at: string) {
  const without = async (page: Page) => {
    await arrive(page, "/", g); for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") }
    await title(page, TITLES[2]); await page.evaluate(() => {
      const w = window as W, was = new Map<Element, string>(), keep = () => { for (const e of document.querySelectorAll("[data-choice-win]")) if (e.textContent !== "\u2014") { was.set(e, e.textContent!); e.textContent = "\u2014" } }
      keep(); const t = new MutationObserver(keep); t.observe(document.body, { childList: true, characterData: true, subtree: true })
      w.__give = () => { t.disconnect(); let n = 0; for (const [e, text] of was) { const all = e.closest("[data-choice-value]"); e.textContent = text; if (all) { n++; all.innerHTML = String(all.innerHTML) } } return n }
    }); await press(page, g === "pick" ? ".ngi-side:nth-child(1)" : "")
    await title(page, TITLES[3]); expect((await arrows(page)).says, "premise: the words stand, and one number is there").toEqual(POINTS.says.slice(0, 1))
    await page.waitForTimeout(1500)
  }
  test(`${g}, ${at}: a win chance that comes after the words has its arrow as soon as it is there, and nothing else moves`, async ({ page }) => {
    await without(page)
    const look = await page.evaluate(async () => {
      const all = [...document.querySelectorAll("#ng-intro [data-words], #ng-intro [data-words] *, #ng-intro .ngi-skip, #ng-intro [data-marks] :is(svg,p), [data-tech]")].filter((e) => e.getClientRects().length)
      const boxes = () => all.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 100) / 100).join() }), was = boxes(), moved = new Set<string>()
      const given = (window as W).__give(); let frames = 0; for (const end = performance.now() + 900; performance.now() < end; frames++) { await new Promise(requestAnimationFrame); boxes().forEach((b, i) => { if (b !== was[i]) moved.add(all[i].outerHTML.slice(0, 80) + " " + was[i] + " > " + b) }) }
      return { given, frames, looked: all.length, moved: [...moved] }
    })
    expect(look.given, "premise: the other was held back, on every card of the hand").toBeGreaterThan(1); expect(look.looked, "premise: words, Skip, the first arrow and the cards").toBeGreaterThan(7); expect(look.frames, "premise: looked at while it came").toBeGreaterThan(5)
    await expect.poll(() => arrows(page), { message: "two arrows, each at its own number" }).toEqual(POINTS); expect(look.moved, "nothing else has moved").toEqual([])
    // the app wrote the numbers anew: both arrows still go with the row
    expect(await page.evaluate(() => { let e = document.querySelector("[data-choice-group=you] [data-tech]")!.parentElement; while (e && e.scrollWidth <= e.clientWidth + 1) e = e.parentElement; const was = e!.scrollLeft; e!.scrollLeft = was + 40; return e!.scrollLeft - was }), "premise: the row was moved").toBeGreaterThan(20)
    await expect.poll(async () => (await arrows(page)).tips, { message: "each still at its number" }).toEqual(POINTS.tips)
  })
  test(`${g}, ${at}: a move picked without a win chance goes on, and no arrow comes after it`, async ({ page }) => {
    await without(page)
    await page.evaluate(() => {
      const w = window as W; w.__late = []; new MutationObserver(() => { const p = [...document.querySelectorAll("#ng-intro [data-marks] p")].map((e) => e.textContent); if (p.length > 1) w.__late.push(p.join()) }).observe(document.body, { childList: true, subtree: true })
      addEventListener("click", () => setTimeout(() => { w.__given = w.__give() }), { capture: true, once: true })   // the number comes in the very moment after the press
    })
    await press(page, CARD); await title(page, TITLES[4])
    expect(await page.evaluate(() => (window as W).__given), "premise: the number was handed over, on a card the hand had").toBeGreaterThan(0); expect(await page.evaluate(() => (window as W).__late), "no arrow after the pick").toEqual([])
  })
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  for (const g of STORIES) lateWinChance(g, "390x631")
  for (const g of STORIES)
    test(`${g}: a newcomer goes from the landing to the game by touch, and gets the app back`, async ({ page }) => {
      const errors = collectConsoleErrors(page)
      await arrive(page, "/", g)
      const region = page.getByRole("region", { name: "Introduction" }); await expect(region).toBeAttached({ timeout: 60_000 })
      await title(page, TITLES[0]); expect(await landed(page), "the story's own place is the first thing that lands, and nothing of a landing shows before the first words").toEqual(ALONE)
      expect(new URL(page.url()).pathname, "the address stays the front page's while the story stands").toBe("/")
      await onScreen(page, "1"); expect(await clear(page), "the place it begins at is in the first picture").toBe("")
      const side = g === "watch" ? "top" : "bottom"; await play(page, g, { side, dot: g === "pick", numbers: "late" })
      expect(await page.evaluate(() => (window as W).__neural.practiceToday().done), "no question was answered, and none is counted").toBe(0)
      await expect.poll(() => page.evaluate(() => Object.hasOwn((window as W).__neural, "_edge")), { message: "the marks along the map's edges come once the story is over" }).toBe(true); await expect(page, "...and is the place's own when it is over").toHaveURL(/\/(Positions|Submissions)\//)
      expect(await sent(page)).toEqual(all(side)); expect(await key(page)).toMatchObject({ g, how: "auto", s: 6, d: 1 }); expect(await files(page), "one file tells it, in both groups").toEqual(["intro", "intro-film"])
      expect(errors().errors.filter((e: any) => !e.at.endsWith("/__snapshot/ping")), "no error on the way").toEqual([])   // (the snapshot button's question, asked on localhost alone)
    })

  // NOTHING IS PRESSED HERE BUT WHAT THE STORY ASKS FOR: the move, and in `pick` the side. The taps are counted where they arrive.
  for (const [g, presses, opts, run] of [["watch", 1, {}, {}], ["pick", 2, { roll: 0.995, opp: OPP.place }, { side: "bottom", roll: 0.995 }]] as const) test(`${g}: it asks for ${presses === 1 ? "one press" : "two presses"} in all, and goes by itself`, async ({ page }) => {
    await arrive(page, "/", g, { ...opts, stay: false }); await page.evaluate(() => { const w = window as W; w.__taps = 0; addEventListener("click", () => { if (document.querySelector("#ng-intro")) w.__taps++ }, true) })
    await play(page, g, { ...run, away: false }); const { taps, when } = await page.evaluate(() => ({ taps: (window as W).__taps, when: (window as W).__watch.when }))
    expect(taps, "presses").toBe(presses); const chance = (when.runs - when["Every move has a chance of success"]) / 1000; expect(chance, "the chance of a move stands about four seconds, and then it runs").toBeGreaterThan(3.7); expect(chance).toBeLessThan(9)
    expect(await sent(page), "the sixth step and the end are counted as ever").toEqual(all("side" in run ? "bottom" : "top"))
  })

  test("the other side and a move that is countered: the story says so and goes on, and a number that never comes is not spoken of", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })   // the longest name of a place fits a line of 390 px, to the pixel, and none of 360
    // ...for a player who has opened a question in this visit: every later one opens by itself, and has its clock
    await arrive(page, "/", "pick", { roll: 0.995, opp: OPP.place }); await page.evaluate(() => (window as W).__neural._landOptIn())
    // (the longest names the map has: no line of the story is cut or broken by one)
    await page.evaluate(() => { const a = (window as W).__neural, was = a.posFamily, long = a.nodes.filter((n: any) => n.ty === "positions").map((n: any) => a.posFamily(n.t)).sort((p: string, q: string) => q.length - p.length)[0]; (window as W).__long = long; a.posFamily = function (t: string) { return document.querySelector("#ng-intro") && !/^Side Control/.test(t) ? long : was.call(a, t) } })
    await page.evaluate(() => { const a = (window as W).__neural, was = a.setPaused; (window as W).__kept = null; a.setPaused = function (p: boolean) { const r = was.call(a, p); if (p && /^You are/.test(document.querySelector("#ng-intro .ngi-now")?.textContent || "") && !(window as W).__kept) { const q = a._landQ; a.advance(30_000); const d = a._decision; (window as W).__kept = { folded: a._landAsk, open: !!q && !q.answered && !q.revealed, kept: a._cwArm || (d?.total > 0 && d.remaining === d.total) ? "all" : JSON.stringify(d) } } return r } })
    await play(page, "pick", { side: "bottom", dot: true, roll: 0.995, numbers: "never" })
    expect(await page.evaluate(() => (window as W).__watch.steps["Not this time"].line.text), "premise: the longest name was written").toContain(await page.evaluate(() => (window as W).__long))
    // (its clock is set, or parked until the app's own frames may set it: `_cwArm`)
    expect(await page.evaluate(() => (window as W).__kept), "the next place's question, unseen under the last words, keeps all its time").toEqual({ folded: false, open: true, kept: "all" })
    expect(await page.evaluate(() => (window as W).__neural.beats.map((b: any) => b.beat).filter((b: string) => /^land_q_(expired|answered)$/.test(b))), "no question ran out behind the story, or was answered in it").toEqual([])
    expect(await sent(page)).toEqual(all("bottom"))
  })

  // (a roll won, and a move that was countered, are above; a study and a story from Settings are below, at a desk)
  for (const [how, g, opts, run, last] of [
    ["a move that worked", "watch", {}, { move: "place" }, "It worked"],
    ["the move, and the opponent escaped from it", "pick", { roll: 0.995, opp: OPP.escape }, { roll: 0.995, dot: true }, "Not this time"],
    // (the finish fails, and so does what they try next: everybody is where they were)
    ["a miss on both sides, still in the same place", "watch", { seedRolls: { resolve: [0.995, 0.995], outcome: [0.001, 0.72, 0.72, 0.72], "opp-finish": [0.999, 0.999], "opp-pick": [0, 0] } }, { roll: 0.995 }, "Not this time"],
    ["caught, the words left standing", "watch", { roll: 0.995, opp: OPP.finish }, { roll: 0.995 }, "They caught you"],
    ["caught, and a way out pressed at once", "pick", { roll: 0.995, opp: OPP.finish }, { roll: 0.995, out: true }, "They caught you"],
  ] as const) test(`${g}: it ends in the game, after ${how}`, async ({ page }) => {
    await arrive(page, "/", g, opts); if ("move" in run) await placeFirst(page); await play(page, g, run)
    expect(await page.evaluate(() => (window as W).__watch.titles.at(-1)), "premise: the roll went as the rig says").toBe(last); if (/still/.test(how)) expect(await page.evaluate(() => (window as W).__watch.steps["Not this time"].line.text), "premise: they have not left it").toContain("Side Control"); expect(await sent(page), "the sixth step and the end are counted as ever").toEqual(all())
  })

  test("a press on the film's own bar goes on as one anywhere else does", async ({ page }) => {
    await arrive(page, "/", "watch"); await title(page, TITLES[0]); await onScreen(page, "1"); await press(page, "", [195, 600]); await title(page, TITLES[1])
    // (the watcher writes when a title came in its next frame, and the title stands in the page before that: read at once, the time was not a number)
    const when = () => page.evaluate(() => { const w = (window as W).__watch.when; return ["This is jiu-jitsu", "You start here"].map((t) => (w[t] ?? null) as number | null) })
    await expect.poll(async () => (await when()).every((t) => t != null), { message: "premise: the watcher has seen both titles come" }).toBe(true)
    const [one, two] = await when(); expect(two! - one!, "sooner than by itself, in ms").toBeLessThan(4000)
  })

  test("left at its last words, the next visit is the game at once", async ({ page }) => {
    await arrive(page, "/", "pick", { loaded: true }); for (const n of [1, 2, 3]) { await title(page, TITLES[n - 1]); await press(page, n === 3 ? ".ngi-side + .ngi-side" : "") }
    await title(page, TITLES[3]); await press(page, CARD); await title(page, TITLES[4]); await press(page, ""); await title(page, /It worked/); expect(await key(page)).toMatchObject({ s: 5, d: 0 })
    await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump)
    await expect.poll(() => key(page), { timeout: 60_000 }).toMatchObject({ s: 6, d: 1 }); await givenBack(page); expect((await landed(page)).places, "one landing, on the side they picked").toEqual(["Positions/Side-Control/Bottom"]); expect((await sent(page)).slice(-3)).toEqual(["left 6 closed", "step 6", "done"])
    await press(page, CARD); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx != null), { message: "and the first card plays" }).toBe(true)
  })

  // The move runs; the first press on Skip ends the story there, and the roll goes on as the player's own.
  for (const g of STORIES) test(`${g}: the first press on Skip ends it, also in the middle of a move`, async ({ page }) => {
    await arrive(page, "/", g); for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") }
    await title(page, TITLES[2]); await press(page, g === "pick" ? ".ngi-side + .ngi-side" : ""); await title(page, TITLES[3]); await press(page, CARD); await title(page, TITLES[4]); await press(page, "")
    const at = await page.evaluate(() => { const r = document.querySelector(".ngi-skip")!.getBoundingClientRect(), a = (window as W).__neural; return { x: r.left + r.width / 2, y: r.top + r.height / 2, words: !!document.querySelector("#ng-intro [data-words]:not(.ngi-out) h2"), moving: !!(a._sweep || a._execution || a.pulse) } })
    expect(at.moving, "premise: a move is under way").toBe(true); await page.touchscreen.tap(at.x, at.y); await givenBack(page); expect((await sent(page)).at(-1)).toMatch(/^left [56] skip$/); expect(await key(page)).toMatchObject({ d: 1 })
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a._optList?.length > 0 && !a._execution }), { message: "the move ends where it leads, with cards to play", timeout: 60_000 }).toBe(true)
  })

  test("left in the middle: a reload goes on after the last step passed, and a skip is for good", async ({ page }) => {
    const j = await arrive(page, "/", "pick", { loaded: true })
    for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") } await title(page, TITLES[2])
    expect(await key(page)).toMatchObject({ g: "pick", s: 2, d: 0 })
    const again = async () => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump); await page.evaluate(inspect); await page.evaluate(watch) }
    await again(); await title(page, TITLES[2]); expect(await files(page)).toEqual(["intro", "intro-film"]); expect(await landed(page), "after a reload too the story's place is the first thing that lands").toEqual(ALONE)
    const told = ["drawn", "step 1", "step 2", "left 3 closed"]; expect(await sent(page), "the page closed in the middle was told").toEqual(told)
    await press(page, ".ngi-side + .ngi-side"); await title(page, TITLES[3]); await again(); await title(page, TITLES[3]); expect(await seat(page), "the side picked is still theirs").toEqual(seated("bottom")); told.push("step 3 bottom")
    await press(page, ".ngi-skip"); await givenBack(page); await still(page); expect(await sent(page), "a story is left once").toEqual(told); expect(await key(page)).toMatchObject({ s: 3, d: 1 })
    await again(); await j.advance(6000); await page.waitForTimeout(1500); await expect(page.locator("#ng-intro")).toHaveCount(0); expect(await files(page), "nothing is fetched for it any more").toEqual([])
  })

  test("the day's app as it was: `today` gets no story and no file of one; a player who has played is not drawn", async ({ page }) => {
    await arrive(page, "/", "today"); await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(["drawn"])
    await page.waitForTimeout(1200); await expect(page.locator("#ng-intro")).toHaveCount(0); expect(await files(page)).toEqual(["intro"]); expect(await key(page)).toMatchObject({ g: "today", d: 1 })
    const seat = await page.evaluate(() => (window as W).__neural.currentPos); expect(seat, "the landing it had").toBeGreaterThanOrEqual(0)
    await arrive(page, "/", "watch", { initialState: { v: 2, seen: {}, knowledge: { "Mount|Top": { right: 3, seen: 3 } } } })
    await page.waitForTimeout(3000); expect([await sent(page), await key(page), await files(page)]).toEqual([[], null, []])
  })

  // THREE TELLINGS HAVE LEFT THE TEST (v1.436.5), and a device can still hold one of their names, in the middle of it or just drawn. tests/intro_draw.test.mjs has every state of the key
  test("a device that holds `light`, `film` or `map` is over: the app opens as always, nothing is told, and an old link shows nothing", async ({ page }) => {
    await arrive(page, "/", "today"); await expect.poll(() => key(page), { timeout: 60_000 }).toMatchObject({ g: "today" }); const p = (await key(page)).p, G = "bjj-neural-owner:guest:progress"
    const visit = async (path: string, put: string | null) => { await page.evaluate((put) => { const w = window as W; clearInterval(w.__pump); if (put) localStorage.setItem("bjj_onboarding", put); sessionStorage.setItem("__ng_keep", "1") }, put); await page.goto(path); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump) }
    // (what the app itself writes as it opens is left out: the place it has seen, and its two first hints)
    const played = () => page.evaluate((G) => { const { tut, challenges, explored, updatedAt, ...rest } = JSON.parse(localStorage.getItem(G)!).blob; return rest }, G)
    for (const [g, state] of [["light", { s: 0, r: 0 }], ["film", { s: 3, r: 1, b: 2 }], ["map", { s: 6, r: 1 }]] as const) {
      const was = { g, how: "auto", s: 0, b: 1, r: 1, c: 2, l: 0, d: 0, p, ...state }; await visit("/", JSON.stringify(was)); const saved = await played()
      await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a.currentPos != null && a._optList?.length > 0 && !!a._camOpen?.boardDone }), { timeout: 60_000, message: g + ": the app opens as it always does, with cards to play" }).toBe(true); await page.waitForTimeout(800)
      await expect(page.locator("#ng-intro"), g + ": no story").toHaveCount(0); expect(await sent(page), g + ": nothing is told, no `left` and no `done`").toEqual([]); expect(await key(page), g + ": its key says it is over, and is else as it was").toEqual({ ...was, d: 1 }); expect(await played(), g + ": what they have played is as it was").toEqual(saved)
      expect((await files(page)).filter((f: any) => f !== "intro"), g + ": no telling is fetched").toEqual([]); expect(await page.evaluate(() => (window as W).__first.word), g + ": and the opening waited for none").toBe("")
      await visit("/", null); await page.waitForTimeout(1200); expect(await files(page), g + ": the next visit fetches nothing for it").toEqual([])
      await visit("/?onboarding=" + g, null); await expect.poll(() => page.evaluate(() => (window as W).__neural.currentPos != null), { timeout: 60_000 }).toBe(true); await page.waitForTimeout(800); await expect(page.locator("#ng-intro"), g + ": an old link shows no story").toHaveCount(0); expect(await sent(page)).toEqual([])
    }
  })

  test("a story whose file does not come leaves the app alone and is told", async ({ page }) => {
    await arrive(page, "/", "pick", { beforeNavigate: (p: Page) => p.route("**/app/intro-film.js*", (r) => r.abort()) })
    await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(["drawn", "left 1 failed"]); await givenBack(page); expect(await key(page)).toMatchObject({ d: 1 })
    await expect.poll(async () => (await landed(page)).places.length, { message: "the app has the landing it always had" }).toBe(1)
  })

  for (const [when, tell, told, place] of [
    ["as it starts", "throw new Error('broken')", ["drawn", "left 1 failed"], null],
    ["in the middle", "return { frame: { l: 0, r: 390, t: 60, b: 400 }, low: 400, async say(n) { if (n === 2) throw new Error('broken') } }", ["drawn", "step 1", "left 2 failed"], ALONE.places],
  ] as const) test(`a story that breaks ${when} is told, and the page is the app's own again, with a place and a hand`, async ({ page }) => {
    await arrive(page, "/", "watch", { beforeNavigate: (p: Page) => p.route("**/app/intro-film.js*", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: `export function tell() { ${tell} }` })) })
    await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(told); await givenBack(page); expect(await key(page)).toMatchObject({ d: 1 })
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a.currentPos != null && a._optList?.length > 0 && [...document.querySelectorAll(".ng-opttray [data-tech], [data-tech]")].some((e) => e.getClientRects().length > 0) }), { timeout: 60_000, message: "a place, and a hand to play" }).toBe(true)
    const { places } = await landed(page); expect(places.length, "one landing, no second beginning").toBe(1); if (place) expect(places).toEqual(place)
  })

  // A LOW WINDOW, upright (an old phone, the browser's bars) and held sideways: what a step asks for is on the screen, and the words lie on none of the numbers they speak of.
  // `line`: the line under "Your turn" has room there too. (Under 378 px the app's own cards end below the window, in every roll: the sides are looked at there, and no number.)
  for (const [width, height, line] of [[320, 568, false], [375, 553, false], [360, 560, false], [390, 580, true], [390, 600, true], [390, 400, false], [844, 390, true], [932, 430, false], [568, 320, null], [320, 320, null]] as const) test(`in a window of ${width} x ${height} both sides can be pressed${line == null ? "" : ", and the numbers read under the words"}`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await arrive(page, "/", "pick"); for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") }
    await title(page, TITLES[2]); await onScreen(page, "3"); const two = await sides(page); expect(two.sides.map((b) => [b.name, b.h >= 44 && b.w >= 44 && b.t >= 0 && b.b <= height && b.l >= 0 && b.r <= width]), "both buttons whole on the screen, large enough for a finger").toEqual([["Top", true], ["Bottom", true]])
    expect(two.dots.filter((d) => two.sides.some((b) => d.b > b.t && d.t < b.b && d.r > b.l && d.l < b.r)).length, "...and on no dot").toBe(0); await press(page, ".ngi-side:nth-child(2)"); await title(page, TITLES[3]); expect(await seat(page)).toEqual(seated("bottom")); if (line == null) return
    await onScreen(page, "4"); const { worst, numbers, ...is } = await readable(page); expect(numbers, "premise: numbers were looked at").toBeGreaterThan(1); expect(worst, "no number lies under the words").toBeLessThan(2); expect(is, "words and numbers are on the screen").toEqual({ cut: 0, off: 0, words: ["Your turn", ...(line ? [LAST] : [])] })
  })

  // WHO HAS PUT THEIR MOVES AWAY sees them for as long as a story stands, for it asks for one; their setting is never written, and at every end the moves are away again
  test("moves put away are there for the story, and away again at every end of it: Skip, its last words, a page loaded again, an app that goes", async ({ page }) => {
    const errors = collectConsoleErrors(page), j = await arrive(page, "/", "watch"); await title(page, TITLES[0]); await press(page, ".ngi-skip"); await givenBack(page); await press(page, "[data-hand-close]")
    const kept = () => page.evaluate(() => { const a = (window as W).__neural, b = JSON.parse(localStorage.getItem("bjj-neural-owner:guest:progress")!).blob; return [a.settings.landHand, a._settingsAt.landHand, b.settings.landHand, b.settingsAt.landHand] }), hand = () => page.evaluate(() => (window as W).__hand())
    // (looked at in every frame of a story, too: `early`, a card seen before "Your turn")
    const look = () => page.evaluate(() => {
      const w = window as W, cut = (e: Element | null): boolean => !!e && (getComputedStyle(e).clipPath === "inset(0px 0px 100%)" || cut(e.parentElement)); w.__early = []; w.__frames = 0
      w.__hand = () => [...document.querySelectorAll("[data-tech]")].some((e) => { const r = e.getBoundingClientRect(); return r.height > 20 && r.top < innerHeight && r.bottom > 0 && (e as any).checkVisibility({ checkVisibilityCSS: true }) && !cut(e) })
      const each = () => { const t = [...document.querySelectorAll("#ng-intro [data-words] h2")].map((e) => e.textContent); if (document.querySelector("#ng-intro") && !t.includes("Your turn")) { w.__frames++; if (w.__hand()) w.__early.push(t.at(-1) || "before the first words") } requestAnimationFrame(each) }; each()
    }); await look()
    await expect.poll(async () => (await kept())[2], { message: "premise: the moves are put away, and that is kept" }).toBe(false); await expect(page.locator(".ng-hidesec-notice"), "premise: its message has gone (a press on its place, as it goes, is the reader's)").toHaveCount(0, { timeout: 15_000 }); const was = await kept(); await expect.poll(hand).toBe(false)
    const again = async () => { await page.evaluate(() => { const w = window as W; w.__early = []; w.__frames = 0 }); await j.openSettings(); await page.locator("[data-intro-again]").scrollIntoViewIfNeeded(); await press(page, "[data-intro-again]"); for (const n of [1, 2, 3]) { await title(page, TITLES[n - 1]); await press(page, "") } await title(page, TITLES[3]); const { early, frames } = await page.evaluate(() => ({ early: (window as W).__early.slice(0, 4), frames: (window as W).__frames })); expect(frames, "premise: it was looked at").toBeGreaterThan(20); expect(early, "no card is seen before the story asks for one").toEqual([])
      await onScreen(page, "4"); await expect.poll(hand, { message: "the cards are there where the story asks for one" }).toBe(true); expect(await kept(), "...and the player's own setting is not touched").toEqual(was) }
    const away = async (how: string) => { await expect.poll(hand, { message: "the moves are away again after " + how }).toBe(false); await page.waitForTimeout(500); expect(await hand(), "...and stay away").toBe(false); expect(await kept(), how + ": the setting is as it was").toEqual(was) }
    await again(); await expect.poll(() => arrows(page), { message: "the arrows have their numbers", timeout: 20_000 }).toEqual(POINTS); await press(page, ".ngi-skip"); await givenBack(page); await away("Skip")
    await again(); await press(page, CARD); await title(page, TITLES[4]); await press(page, ""); await title(page, /^(It worked|They tapped\. You won)$/); await press(page, ""); await givenBack(page); await away("the last words")
    await again(); await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump); await look(); await expect.poll(() => page.evaluate(() => (window as W).__neural.currentPos != null), { timeout: 60_000 }).toBe(true); await away("a page loaded again")
    await page.evaluate(inspect); await page.evaluate(watch); await again(); const gone = await page.evaluate(() => { const w = window as W, a = w.__neural; clearInterval(w.__pump); a.componentWillUnmount(); return [document.querySelectorAll("#ng-intro").length, a.get("landHand", true), Object.hasOwn(a, "get")] }); expect(gone, "an app that goes, as at a sign-in, takes the story with it, and keeps the setting").toEqual([0, false, false])
    expect(errors().errors.filter((e: any) => !e.at.endsWith("/__snapshot/ping")), "no error on the way").toEqual([])
  })

  test("a phone turned in the middle ends the story quietly; a browser's own bars do not", async ({ page }) => {
    await arrive(page, "/", "pick"); for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") } await title(page, TITLES[2])
    for (const height of [691, 560]) { await page.setViewportSize({ width: 390, height }); await page.waitForTimeout(400); await expect(page.locator("#ng-intro"), "390 x " + height).toHaveCount(1) }
    await page.setViewportSize({ width: 631, height: 390 }); await givenBack(page); expect(await sent(page)).toEqual(["drawn", "step 1", "step 2", "left 3 resized"]); expect(await key(page)).toMatchObject({ d: 1 })
  })

  test("a film opened from a card of a story is closed by its X, and Escape closes the film first, the story after", async ({ page }) => {
    await arrive(page, "/", "watch"); for (const n of [1, 2, 3]) { await title(page, TITLES[n - 1]); await press(page, "") } await title(page, TITLES[3])
    const film = page.locator(".ng-video-theater"), move = await page.evaluate(() => { const a = (window as W).__neural; return a._optList.find((o: any) => !o.threat).node.t }), still = async () => page.evaluate(async () => { const d = document.querySelector(".ng-video-theater"); if (d) await Promise.all(d.getAnimations().map((a) => a.finished)) })
    await onScreen(page, "4"); await expect.poll(() => page.evaluate((move) => { const e = document.querySelector(`[data-tech="${move}"] [data-choice-media]`)!, r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + 20, r.top + 20)) }, move), { message: "premise: the hand stands", timeout: 15_000 }).toBe(true)
    await openChoiceVideo(page, move); await still(); await press(page, ".ng-video-theater .ngClipX"); await expect(film, "its X closes it").toHaveCount(0); await title(page, TITLES[3])
    await press(page, `[data-tech="${move}"] [data-film-play]`); await expect(film).toHaveCount(1); await still(); await page.keyboard.press("Escape")
    await expect(film, "Escape closes the film").toHaveCount(0); await expect(page.locator("#ng-intro"), "...and the story stays").toHaveCount(1); await page.keyboard.press("Escape"); await givenBack(page)
  })

  test("what was played in the story is no reason to end it, and what was played elsewhere since is", async ({ page }) => {
    await arrive(page, "/", "pick", { loaded: true }); for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") }
    // (from the bottom the first card leads to a place: an exchange, which is kept)
    await title(page, TITLES[2]); await press(page, ".ngi-side + .ngi-side"); await title(page, TITLES[3]); await press(page, CARD); await title(page, TITLES[4]); await press(page, ""); await title(page, /It worked/)
    const cards = () => page.evaluate(() => Object.keys((window as W).__neural.flow || {}).length), open = async (path: string) => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.goto(path); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump) }
    expect(await cards(), "premise: the move is kept as progress").toBeGreaterThan(0)
    await open("/"); expect(await cards(), "premise: ...and there after a reload").toBeGreaterThan(0); await expect.poll(() => key(page), { message: "the story goes on after its own move, to its end: the sixth step is the game", timeout: 60_000 }).toMatchObject({ s: 6, d: 1 }); expect(await sent(page)).toContain("done")
    await page.evaluate(() => { const k = JSON.parse(localStorage.getItem("bjj_onboarding")!); localStorage.setItem("bjj_onboarding", JSON.stringify({ ...k, s: 5, d: 0 })) })   // (the same device, left once more at its last words)
    // a move from an article's own hand: a roll of their own
    const told = await sent(page); await open("/Positions/Mount/Top"); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader?.root.dataset.readerReady), { timeout: 60_000 }).toBe("true"); await expect(page.locator("[data-intro-offer]"), "the front page's story has no line on an article").toHaveCount(0)
    const rolled = () => page.evaluate(() => JSON.stringify((window as W).__neural.flow || {})), was = await rolled()
    expect(await page.evaluate(() => { const a = (window as W).__neural, c = a._optionCards.find((c: any) => !c.opt.threat && a.nodes[c.opt.idx].ty === "transitions"); c?.card.setAttribute("data-mine", ""); return !!c }), "premise: a move to another place, not into an attack").toBe(true)
    await page.locator("[data-mine]").scrollIntoViewIfNeeded(); await press(page, "[data-mine]"); await expect.poll(rolled, { timeout: 60_000, message: "premise: an exchange was played" }).not.toBe(was)
    await open("/"); await expect.poll(async () => (await page.evaluate(() => (window as W).__neural.currentPos)) != null, { timeout: 60_000, message: "the app's own opening" }).toBe(true); await page.waitForTimeout(1500)
    await expect(page.locator("#ng-intro"), "no story over a player's game").toHaveCount(0); expect(await key(page)).toMatchObject({ s: 5, d: 1 }); expect((await sent(page)).filter((t: string) => !/^left/.test(t)), "and without a word").toEqual(told.filter((t: string) => !/^left/.test(t)))
  })

  test("an attack and its finish played elsewhere, nothing answered, end a story left in the middle", async ({ page }) => {
    await arrive(page, "/", "pick", { loaded: true }); for (const n of [1, 2]) { await title(page, TITLES[n - 1]); await press(page, "") }
    await title(page, TITLES[2]); const open = async (path: string) => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.goto(path); await page.waitForFunction(() => (window as W).__neural?.nodes?.length); await page.evaluate(pump) }
    await open("/Positions/Mount/Top"); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader?.root.dataset.readerReady), { timeout: 60_000 }).toBe("true"); expect(await key(page), "reading ends nothing").toMatchObject({ s: 2, d: 0 }); await expect.poll(() => files(page), { message: "premise: the introduction's file is here" }).toEqual(["intro"])
    const at = () => page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos]?.ty }), first = await page.evaluate((s) => { const a = (window as W).__neural, t = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length), c = a._optionCards.find((c: any) => c.card === t || c.card.contains(t)); return a.nodes[c.opt.idx].ty }, CARD)
    expect(first, "premise: the first card is an attack").toBe("submissions"); await press(page, CARD); await expect.poll(at, { timeout: 60_000 }).toBe("submissions"); await expect.poll(() => page.evaluate(() => (window as W).__neural._optList?.length), { timeout: 30_000 }).toBeGreaterThan(0); await press(page, CARD)
    await expect.poll(() => page.evaluate(() => { const b = (window as W).__neural.beats.map((b: any) => b.beat); return b.filter((x: string) => x === "commit").length > 1 && b.includes("sweep_land") }), { timeout: 60_000, message: "premise: the attack and its finish are played" }).toBe(true); expect(await page.evaluate(() => { const a = (window as W).__neural; return [Object.keys(a.flow || {}).length, Object.keys(a.srs || {}).length] }), "premise: no exchange and no card is kept of it").toEqual([0, 0])
    await open("/"); await expect.poll(async () => (await page.evaluate(() => (window as W).__neural.currentPos)) != null, { timeout: 60_000, message: "the app's own opening" }).toBe(true); await page.waitForTimeout(1500)
    await expect(page.locator("#ng-intro"), "no story over a player's game").toHaveCount(0); expect(await key(page)).toMatchObject({ s: 2, d: 1 }); expect((await sent(page)).filter((t: string) => !/^left/.test(t)), "and without a word").toEqual(["drawn", "step 1", "step 2"])
  })

  test("a file that is late is waited for to a limit, and then the visit has no story: no second beginning", async ({ page }) => {
    for (const [file, told] of [["intro-film", ["drawn", "left 1 late"]], ["intro", []]] as const) {
      let come = () => {}; const gate = new Promise<void>((ok) => { come = ok })
      await arrive(page, "/", "pick", { beforeNavigate: (p: Page) => p.route(`**/app/${file}.js*`, async (r) => { await gate; await r.fallback() }) })
      await expect.poll(async () => (await landed(page)).places.length, { timeout: 60_000, message: file + ": the opening goes on without it" }).toBe(1)
      await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a._camOpen?.boardDone && a._optList?.length > 0 }), { timeout: 60_000 }).toBe(true); const was = await landed(page)
      expect(await page.evaluate(() => [(window as W).__first.word, [...document.querySelectorAll("p[role=status]")].filter((e) => /^Setting up/.test(e.textContent!)).length]), file + ": the wait for a story has a word on the map, and it is gone with the wait").toEqual([file === "intro" ? "" : "Setting up your first roll\u2026", 0])
      expect(await sent(page), file).toEqual(told); come(); await expect.poll(() => files(page)).toContain(file); await page.waitForTimeout(1500)
      await expect(page.locator("#ng-intro"), "nothing begins when it comes after all").toHaveCount(0); expect(await sent(page), file).toEqual(told); expect((await landed(page)).places, "and the game is where it was").toEqual(was.places)
      expect(await key(page)).toEqual(file === "intro" ? null : expect.objectContaining({ d: 1 })); await page.unroute(`**/app/${file}.js*`); await page.evaluate(() => { localStorage.clear(); clearInterval((window as W).__pump) })
    }
  })

  test("an article is not stopped: one quiet line above it, whose press begins the story, and Back is the article again", async ({ page }) => {
    await arrive(page, "/Positions/Mount/Top", "watch")
    const line = page.getByRole("button", { name: "Show me how it works" }); await expect(line).toBeVisible({ timeout: 60_000 }); await expect(page.locator("#ng-intro")).toHaveCount(0)
    expect(await lineAlone(page)).toEqual({ names: true, parts: true, moved: 0, under: [], on: true }); expect(await files(page)).toEqual(["intro"]); expect(await key(page)).toMatchObject({ g: "watch", how: "asked", b: 0 })
    await line.scrollIntoViewIfNeeded(); await press(page, "[data-intro-offer] button"); await title(page, TITLES[0]); await expect(line).toHaveCount(0)
    await press(page, ".ngi-skip"); await givenBack(page); expect(await sent(page)).toEqual(["drawn", "left 1 skip"])
    await page.goBack(); await expect(page).toHaveURL(/\/Positions\/Mount\/Top/)
  })

  // A step while a story stands is the router's (v1.435.8): the story belongs to its app and ends with it, by its own way out. Mutant row back-story.
  test("Back while a story stands: the entry before is there, and nothing of the story", async ({ page }) => {
    await arrive(page, "/Positions/Mount/Top", "watch")
    await page.evaluate(() => { const at = location.href; history.replaceState({}, "", "/Principles/Frames"); history.pushState({}, "", at) })   // (an entry before this one, in the same document)
    await expect(page.locator("[data-intro-offer] button")).toBeVisible({ timeout: 60_000 }); await page.locator("[data-intro-offer] button").scrollIntoViewIfNeeded(); await press(page, "[data-intro-offer] button"); await title(page, TITLES[0])
    await page.evaluate(() => { (window as W).__neural.__first = true }); await page.goBack(); await expect(page).toHaveURL(/\/Principles\/Frames$/);
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first }), { message: "a new app answers a step out of a story", timeout: 30_000 }).toBe(true); await expect(page.locator("#ng-intro"), "nothing of the story is left").toHaveCount(0)
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toHaveAttribute("data-reader-path", "/Principles/Frames", { timeout: 30_000 })
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { hand: a.optionsRef.current.querySelectorAll("[data-tech]").length, title: document.title === a._pageTitle(location.href), own: Object.prototype.hasOwnProperty.call(a, "_syncUrl") } }), "the app is its own again, on the page").toEqual({ hand: 0, title: true, own: false })
  })

  test("Back while a story stands, onto a page that is slow: the story is over at once, writes no address and keeps what it had", async ({ page }) => {
    await arrive(page, "/Positions/Mount/Top", "watch")
    await page.evaluate(() => { const at = location.href; history.replaceState({}, "", "/Principles/Frames"); history.pushState({}, "", at) })
    await expect(page.locator("[data-intro-offer] button")).toBeVisible({ timeout: 60_000 }); await page.locator("[data-intro-offer] button").scrollIntoViewIfNeeded(); await press(page, "[data-intro-offer] button"); await title(page, TITLES[0])
    const before = await key(page); let let_ = () => {}; const held = new Promise<void>((ok) => (let_ = ok)); await page.route("**/Principles/Frames", async (r) => { await held; await r.continue().catch(() => {}) })
    await page.evaluate(() => { (window as W).__neural.__first = true }); await page.goBack(); await expect(page, "the entry's address stands").toHaveURL(/\/Principles\/Frames$/); await page.waitForTimeout(1500)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { address: location.pathname, story: !!document.querySelector("#ng-intro"), app: !!a.__first, hand: a.optionsRef.current.querySelectorAll("[data-tech]").length } }), "the story is over, the entry's address stands").toEqual({ address: "/Principles/Frames", story: false, app: true, hand: 0 })
    expect(await key(page), "what it had stored is as it was").toEqual(before); let_()
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first }), { message: "the router's page comes, with its own app", timeout: 30_000 }).toBe(true); await expect(page.locator("#ng-intro")).toHaveCount(0)
  })
})

test.describe("at a desk", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("the keyboard alone: Enter goes on, no side has the keys before it is asked for, Tab reaches both, the cards keep the app's keys, Esc leaves", async ({ page }) => {
    await arrive(page, "/", "pick"); await title(page, TITLES[0])
    // over the whole map the two orbs draw as one, and the app's label for that writes the role so close over a large name that the name's shadow lies on it
    expect(await page.evaluate(() => (window as W).__neural._lodK), "premise: the pair draws as one").toBeLessThan(0.5)
    expect(await page.evaluate(() => { const l = (window as W).__neural._lastPairLabel; return l ? Math.round(l.nameY - 0.72 * l.namePx - l.subY) : -99 /* no such label */ }), "the side stands clear over the name, in px").toBeGreaterThanOrEqual(4)
    for (const n of [0, 1]) { await title(page, TITLES[n]); await page.keyboard.press("Enter") }
    await title(page, TITLES[2]); await onScreen(page, "3"); await expect(page.locator(".ngi-side:focus"), "no side has the keys beforehand").toHaveCount(0)
    for (const k of ["Enter", "1"]) await page.keyboard.press(k); await page.waitForTimeout(400); expect(await page.evaluate(() => (window as W).__neural._execution?.idx ?? null), "a digit plays no card before a side is picked").toBe(null); await title(page, TITLES[2])
    await page.keyboard.press("Tab"); await expect(page.locator(".ngi-side:focus")).toHaveText("Top"); await page.keyboard.press("Tab"); await expect(page.locator(".ngi-side:focus")).toHaveText("Bottom"); await page.keyboard.press("Enter")
    await title(page, TITLES[3]); expect(await seat(page)).toEqual(seated("bottom")); await page.keyboard.press("1"); await title(page, TITLES[4])
    await page.keyboard.press("Escape"); await givenBack(page); expect((await sent(page)).at(-1)).toMatch(/^left [56] skip$/)
  })

  test("the opponent's way keeps clear of its upper bar", async ({ page }) => {
    // the app frames that way in the whole map; the story frames it between its bars (`_viewRect` in intro.src.js). Its highest orb rests 51 px under
    // the bar, and 22 without that (47 and 38 in a window 640 px high).
    await arrive(page, "/", "watch", { roll: 0.995, opp: OPP.escape }); await play(page, "watch", { roll: 0.995, move: "finish" })
    expect(await page.evaluate(() => Math.round((window as W).__watch.room)), "the opponent's way keeps clear of the film's upper bar").toBeGreaterThan(36)
  })

  test("the quiet line takes no room and covers nothing, on a place's page, a System's and a Principle's, and a roll begun ends it", async ({ page }) => {
    for (const path of ["/Systems/10th-Planet-Rubber-Guard-System", "/Principles/Frames", "/Positions/Mount/Top"]) {
      await arrive(page, path, "watch"); const line = page.getByRole("button", { name: "Show me how it works" }); await expect(line, path).toBeVisible({ timeout: 60_000 })
      expect(await lineAlone(page), path).toEqual({ names: true, parts: true, moved: 0, under: [], on: true }); if (!path.startsWith("/Pos")) await page.evaluate(() => { localStorage.clear(); clearInterval((window as W).__pump) })
    }
    await press(page, ".ng-opttray [data-tech], [data-tech]"); await expect(page.locator("[data-intro-offer]")).toHaveCount(0); expect(await sent(page), "the roll is the visitor's own").toEqual(["drawn"])
  })

  // (the app's own clock and frame loop, no rails: map-sleeps.spec.ts holds the sleep itself, and meets no introduction)
  test("where no story runs nothing of it keeps the map awake: `today` drawn, and the quiet line standing", async ({ page }) => {
    await page.route("**/*", (r) => { const u = r.request().url(); return /^(http:\/\/(localhost|127\.)|data:|blob:|about:)/.test(u) ? r.continue() : /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.fulfill({ status: 200, contentType: "text/css", body: "" }) : r.abort() })
    for (const [path, g] of [["/", "today"], ["/Positions/Mount/Top", "watch"]] as const) {
      await page.addInitScript((u) => { localStorage.clear();   // here, not before leaving the last page: an app saves its progress as it goes
        const w = window as W, q: any = (w.posthog = []); q.capture = (...a: any[]) => q.push(["capture", ...a]); q.register = () => {}; w.__NG_INTRO__ = true; w.__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5], onboarding: [u] } }, U[g])
      await page.goto(path); await expect.poll(() => sent(page), { timeout: 60_000 }).toEqual(["drawn"]); if (g === "today") await pressStart(page); expect(await key(page)).toMatchObject({ g }); await expect(page.locator("[data-intro-offer]")).toHaveCount(g === "today" ? 0 : 1)
      expect(await page.evaluate(() => (window as W).__neural.isTest()), "premise: not in test mode").toBe(false)
      // the window opens as map-sleeps' does (`restsFor`): asleep, no wake of its own ahead, and the hand settled: its win chances and films each wake the map as they come
      await page.waitForFunction(() => { const a = (window as W).__neural; return a._zz != null && a._dueT - performance.now() / 1000 > 3.25 && !/\u2026$/.test(document.querySelector("[data-choice-value-status]")?.textContent || "")
        && !(a._choiceMediaQueue || []).length && !a._choiceMediaActive && [...document.querySelectorAll<HTMLImageElement>(".ng-choice-media img")].every((i) => i.complete) }, null, { timeout: 60_000 })
      const fr = () => page.evaluate(() => { const f = (window as W).__neural._fr; return { drawn: f.drawn, woke: { ...f.woke } } }), was = await fr(); await page.waitForTimeout(3000); const is = await fr()
      expect(is.drawn, `${path}: no frame is drawn in three seconds (woke before: ${JSON.stringify(was.woke)}, after: ${JSON.stringify(is.woke)})`).toBe(was.drawn)
    }
  })

  test("with less motion the story is the same, in cuts: still arrowheads, and a ring at the dots where they would blink", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); const ring = () => page.evaluate(() => [...document.querySelectorAll("#ng-intro .ngi-dot i")].map((e) => { const s = getComputedStyle(e); return [parseFloat(s.borderTopWidth) >= 2 && s.borderTopStyle === "solid", e.getAnimations().length, +s.opacity > 0.5].join() }))
    for (const g of STORIES) {
      await arrive(page, "/", g); await title(page, TITLES[0]); await press(page, "")
      await title(page, TITLES[1]); await expect(page.locator("#ng-intro")).toContainText("Arrows out: your moves. Arrows in: ways to get here."); await press(page, ""); await title(page, TITLES[2]); await onScreen(page, "3")
      if (g === "pick") { await expect.poll(ring, { message: "a still ring at both" }).toEqual(["true,0,true", "true,0,true"]); await press(page, ".ngi-dot ~ .ngi-dot") }
      else { await expect.poll(() => page.evaluate(() => (window as W).__watch.dots.filter(Boolean)), { message: "the ring goes from the upper to the lower and back, with the words", timeout: 15_000 }).toEqual(["top", "bottom", "top"]); await expect.poll(ring).toEqual(["true,0,true", "true,0,false"]); await press(page, "") }
      await title(page, TITLES[3]); expect(await seat(page)).toEqual(seated(g === "pick" ? "bottom" : "top"))
      const first = await page.evaluate(() => (window as W).__neural._optList.find((o: any) => !o.threat).idx); await page.keyboard.press("1"); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx), { message: "a card keeps its digit while the cards are asked for" }).toBe(first)
      await page.keyboard.press("Escape"); await givenBack(page); await page.evaluate(() => { localStorage.clear(); clearInterval((window as W).__pump) })
    }
  })

  // (from an article: a roll's clock does not start while somebody reads, so the story has to end the reading itself)
  test("Settings shows it once more to who has met it, from an article too, and counts nothing", async ({ page }) => {
    const j = await arrive(page, "/", "watch"); await title(page, TITLES[0]); await press(page, ".ngi-skip"); await givenBack(page)
    await page.evaluate(() => (window as W).__neural._readArticle("/Positions/Mount/Top", true, true)); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader.root.dataset.readerReady)).toBe("true")
    expect(await page.evaluate(() => (window as W).__neural._readerIntent), "premise: an article is being read").toBe(true)
    const before = [await sent(page), await key(page)]; await j.openSettings(); await expect.poll(() => page.evaluate(() => Object.hasOwn((window as W).__neural, "_edge")), { message: "premise: the marks along the map's edges are in before this story" }).toBe(true); await page.locator("[data-intro-again]").scrollIntoViewIfNeeded(); await press(page, "[data-intro-again]")
    await title(page, TITLES[0]); expect(await page.evaluate(() => (window as W).__neural.deckShown), "the drawer Settings stood in is closed").toBeFalsy(); await play(page, "watch"); expect([await sent(page), await key(page)]).toEqual(before)
  })

  test("Settings shows it with the opponent Off too: a finish there is a study's and no win, and the story goes on to its end", async ({ page }) => {
    const j = await arrive(page, "/", "watch"); await title(page, TITLES[0]); await press(page, ".ngi-skip"); await givenBack(page); await page.evaluate(() => (window as W).__neural.set("difficulty", "off"))
    await j.openSettings(); await page.locator("[data-intro-again]").scrollIntoViewIfNeeded(); await press(page, "[data-intro-again]")
    for (const n of [1, 2, 3]) { await title(page, TITLES[n - 1]); await press(page, "") }
    await title(page, TITLES[3]); const next = page.locator(TITLE).last(); await press(page, CARD); await expect(next).toHaveText(/It worked|Every move has/, { timeout: 60_000 }); if (/Every/.test((await next.textContent()) || "")) await press(page, "")
    await title(page, /It worked/); expect(await page.evaluate(() => (window as W).__neural._lastOutcome), "premise: a study's finish").toBe("study"); expect(await page.evaluate(() => (window as W).__neural.nodes[(window as W).__neural.currentPos].posId), "premise: a submission shares its number with the place it is from").toBe("side-control")
    expect(await page.locator("#ng-intro [data-words]:not(.ngi-out) p").last().textContent(), "who has just arrived in a submission is not still there").toMatch(/^You are in .+ now\.$/)
    await endsInGame(page, { study: true })
  })

  test("from an article's quiet line, with less motion and by the keyboard, it ends in the game, and the keys play it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await arrive(page, "/Positions/Mount/Top", "pick"); const line = page.getByRole("button", { name: "Show me how it works" }); await expect(line).toBeVisible({ timeout: 60_000 }); await line.press("Enter")
    for (const n of [0, 1]) { await title(page, TITLES[n]); await page.keyboard.press("Enter") }
    await title(page, TITLES[2]); for (const _ of [1, 2]) await page.keyboard.press("Tab"); await expect(page.locator(".ngi-side:focus")).toHaveText("Bottom"); await page.keyboard.press("Enter"); await title(page, TITLES[3]); await page.keyboard.press("1")
    await title(page, TITLES[4]); await page.keyboard.press("Enter"); await title(page, /It worked/); await page.keyboard.press("Enter"); await givenBack(page)
    expect(await page.evaluate(() => document.activeElement === document.body), "the keys are the page's, as after a Skip").toBe(true)
    const first = () => page.evaluate(() => { const a = (window as W).__neural; return !a._execution && a._optList?.find((o: any) => !o.threat)?.idx }); await expect.poll(first).toBeTruthy(); const card = await first()
    await page.keyboard.press("1"); await expect.poll(() => page.evaluate(() => (window as W).__neural._execution?.idx), { message: "a digit plays its card" }).toBe(card); expect(await sent(page)).toEqual(all("bottom"))
  })
})

// The page's list of contents stands at the right edge from about 1440 px on, and nowhere in the windows above. What each step shows is `inspect`'s, in every run of `play`.
test.describe("in a wide window", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  for (const g of STORIES) test(`${g}: nothing of the page stands in its picture, and Skip stays clear`, async ({ page }) => {
    await arrive(page, "/", g); if (g === "watch") await placeFirst(page); await play(page, g, { side: g === "pick" ? "bottom" : "top", move: "place" })
    await expect(page.locator(".ng-reader-toc"), "premise: this page has a list of contents, and it is back with the page").toBeVisible()
    expect(await page.evaluate(() => { const r = document.querySelector(".ng-reader-toc a")!.getBoundingClientRect(); return !!document.elementFromPoint(r.left + 8, r.top + 8)?.closest(".ng-reader-toc") }), "...and can be pressed").toBe(true)
  })
  for (const g of STORIES) lateWinChance(g, "1440x900")
})
