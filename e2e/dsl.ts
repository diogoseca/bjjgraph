import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { recordHarnessAbort } from "./harness-console.mjs";
export { collectConsoleErrors } from "./harness-console.mjs";

declare global { interface Window { __ngGuestProgressRaw: () => string | null; __ngSeedError?: string } }


// Big data payloads served from a per-worker buffer: on a saturated CI box, `npx serve`
// streaming 13.5MB per fresh browser context can stall a boot past any reasonable budget.
// Fulfilling from memory makes every boot deterministic (locally it's a no-op speedup).
const PAYLOADS: Record<string, Buffer> = {};
const payload = (rel: string) => {
  if (!PAYLOADS[rel])
    PAYLOADS[rel] = readFileSync(
      resolve(__dirname, "../source/public/static/neural", rel),
    );
  return PAYLOADS[rel];
};

/**
 * Journey DSL — Playwright plays AS the user through the Neural Graph app.
 *
 * Contract with the app's TEST RAILS (implemented in neural/src/app.src.jsx, P0):
 *   window.__neural.rig(tag, values[])  — queue deterministic values for a tagged RNG site;
 *                                         every Math.random in the app is `this.rng(tag)`.
 *   window.__neural.testMode(true)      — stop the free-running rAF loop; frames advance only
 *                                         via advance().
 *   window.__neural.advance(ms)         — the frame pump: steps timers (after()), travel,
 *                                         camera, halo smoothing and draw in fixed 16.6ms ticks.
 *   window.__neural.beats               — array of fx beat events ({t, beat, ...props}) emitted
 *                                         by the fx() facade: land, options_dealt, bonus_pumped,
 *                                         commit, impact_success, impact_fail, defend_start,
 *                                         escape, finish, roll_end.
 *
 * Journeys click REAL UI surfaces (option cards, drill buttons) — internal methods are used
 * only where canvas hit-testing has no DOM (documented per call).
 */

type W = Window & { __neural?: any; NG_CONTENT?: any };

/**
 * ── LATE PAYLOADS ── how a spec says "this file does not arrive yet".
 *
 * The whole cold-start journey is about a SKEW: on a Fast-4G load of the real build the first
 * playable hand is dealt at 7.0s and the comprehension payloads land at 25.3s / 27.0s
 * (tests/artifacts/coldstart/probe-throttled-timeline.json). Every spec here served those payloads
 * from an in-memory buffer, instantly — so the 18-second window that IS the subject was invisible
 * to the harness, and two rounds of green tests said nothing about it. A test that cannot express
 * the defect cannot defend the fix.
 *
 *   afterSim  release once N SIMULATED seconds have been pumped through advance() SINCE THIS BOOT.
 *             This is the honest unit: in test mode the roll loop runs on the advance() pump, so a
 *             payload arrival is a statement about sim time and stays deterministic on any machine.
 *             MIND THE ORIGIN — it is boot, the same origin the measured timeline uses, NOT the first
 *             hand. On Fast-4G the hand is dealt at ~7.0s and the decks land at 25.3s, so the
 *             18-second skew between them is `afterSim: 25`; `afterSim: 18` would model ~11s of it.
 *   afterMs   release N real milliseconds after the request. For things measured on the wall clock
 *             (CSS entry animations, `setTimeout` retries) rather than the roll loop.
 *   never     never release: the request stays open for the whole test, exactly like a stalled
 *             connection. NOT the same as a 404 — an aborted fetch takes the app's `.catch()`
 *             branch, which is a different (and much better tested) story than silence.
 *
 * The rule is armed BEFORE the navigation that requests the payload, so it covers the very first
 * boot; `releasePayload(pattern)` lands the held ones it NAMES early (and only those — a bare
 * `releasePayload()` means everything). Rules belong to the boot that declared them: boot() clears
 * the table, so a `never` in one boot cannot silently govern the next.
 */
export type PayloadRule = {
  afterSim?: number;
  afterMs?: number;
  never?: boolean;
};

type PayloadEvent = {
  /** the rule's own pattern, so a timeline row names what the spec asked for */
  pattern: string;
  url: string;
  rule: PayloadRule;
  /** sim ms pumped / real ms elapsed since boot when the app ASKED for it */
  requestedAtSim: number;
  requestedAtMs: number;
  /** ...and when the harness let it through (null = still held when the test ended) */
  releasedAtSim: number | null;
  releasedAtMs: number | null;
};

/** "flashcards/_index.json", "**\/decks/*.json", "curriculum" — a glob over the request URL. A bare
 *  filename matches anywhere in the URL, so specs need not spell out the origin. */
const globToRe = (pattern: string) => {
  const esc = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  // `**` spans path separators, `*` does not — expanded via a sentinel so the `[^/]*` produced by
  // the single-star pass is never re-scanned by the double-star one.
  const body = esc
    .replace(/\*\*/g, "\u0001")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0001/g, ".*");
  return new RegExp(pattern.includes("*") ? `^.*${body}$` : body);
};

/** Harness state that belongs to the PAGE, not to a `journey(page)` wrapper. Several specs build two
 *  or more wrappers over the same page (golden-path's determinism replay, the Challenge journeys) and
 *  the routes are registered once per page — so a rule armed through one wrapper must be visible to
 *  the handler and to every other wrapper, and `simMs` must be ONE clock however many wrappers pump
 *  it. `bootSeq` moved here for the same class of bug: two wrappers each counting from zero mint the
 *  SAME boot nonce, and with an `initialState` hash that makes the second boot a same-document
 *  navigation — no reload, no storage wipe, silently. */
type PageState = {
  bootSeq: number;
  /** simulated ms pumped through advance() since the last boot — the clock afterSim is measured on */
  simMs: number;
  wallT0: number;
  rules: Array<{ pattern: string; re: RegExp; rule: PayloadRule }>;
  log: PayloadEvent[];
  /** every held request's escape hatch (true = serve it now, false = the test is over), REMEMBERING
   *  which rule armed it and which URL it is holding — `releasePayload(pattern)` must land only the
   *  payloads it names, and a gate that has forgotten its own identity cannot be selected. */
  gates: Set<{
    pattern: string;
    url: string;
    done: (serve: boolean) => void;
  }>;
  disposed: boolean;
  noCurriculum: boolean;
  /** page-initiated, cross-document navigations seen by the tripwire (see `watchNavigations`) */
  navs: NavEvent[];
  /** navigations a journey declared it causes on purpose (`allowNavigation`) */
  navAllow: Array<{ re: RegExp; why: string }>;
  /** the last one-trip hydrateAll(): decks asked for, files planned, carried in the trip and left to a payload rule; then, by
   *  file name, those answered in the page, and what the answer met: cold, already in flight, or landed since the plan */
  lastDeckTrip: { keys: number; files: number; carried: number; ruled: number; served: string[]; cold: string[]; inflight: string[]; landed: string[] } | null;
};

/** One navigation the PAGE started (never the harness's own goto/reload), as the page saw it. */
type NavEvent = { url: string; type: string; userInitiated: boolean; source: string | null; stack: string; allowed: string | null };

/**
 * A PERSON'S PRESS ON MASTER THE GAME'S BAR (F6, v1.416.2): once the bar takes one. For 400 ms after a redraw that changed what stands
 * in it no control of it acts, pointer or key (`_barTakes`, app.src.jsx), so a script that presses Show and › back to back, as no
 * reader does, would have its second press dropped, on a fast runner only. Returns at once with no bar, or no hold. What a press
 * INSIDE the hold does is card-faults.spec.ts's (F6) and practice-reader-fixes.spec.ts's (H1, R1), which press without this.
 */
export const barTakes = (page: Page) =>
  page.waitForFunction(() => { const a = (window as any).__neural; return !a || !a._barTakes || (a._barTakes(a._session) && !(a._held && a._held(a.drillListRef.current))); });

/** Master the game's list through the app's one seam for it, `_masterList` (no button since v1.400.0, the owner's lab #43):
 *  what the app's own doors call (a corridor door, a place the list does not hold, the last ask graded, the goal met). No press
 *  of the open card leads to it (U280 d, the owner, 10 Dec 2026: route 4's title left). Exported for the journeys whose own
 *  press helpers met ≡ before a target on the list. */
export async function masterListSeam(page: Page) {
  await page.evaluate(() => { const a = (window as W).__neural; if (a._session && !a._session.list) a._masterList(a._session) })
}

/** FOLD THE PRACTICE CARD (v1.400.0, the owner's lab #38 and #65): a press on the sidebar's head, which is dimmed behind the
 *  card on purpose (opacity .14: "a press on it still folds the card, as on any dimmed part"), so the journeys' presses that
 *  refuse a faint control are not used for it. Pressed at the head's measured centre, which must be the head under the point;
 *  `touch`: a tap there. Returns once the card is folded (before v1.400.0 this was "‹ Master the game", the brand's Back). */
export async function foldPractice(page: Page, touch = false) {
  const at = await page.evaluate(() => {
    const el = document.querySelector(".ng-drill[data-practice-page] .ng-drawer-brand") as HTMLElement | null
    if (!el) return null
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return { x, y, ok: !!top && el.contains(top) }
  })
  expect(at, "the practice card is open, the sidebar's head on screen behind it").not.toBeNull()
  expect(at!.ok, "the point under the press is the dimmed head").toBe(true)
  if (touch) await page.touchscreen.tap(at!.x, at!.y)
  else await page.mouse.click(at!.x, at!.y)
  await expect(page.locator(".ng-drill[data-practice-page]"), "the press folds the card").toHaveCount(0)
}

/** THE NEXT (OR PREVIOUS) TECHNIQUE IN MASTER THE GAME, BY KEY (v1.400.0, the owner's lab #61: only ← → change the card, so
 *  ↓ ↑ no longer jump a technique, L1-R0's keys): → (or ←) pressed until the session's open technique changes, the way a
 *  player walks a deck's cards into the next deck's (`_masterStep`), at most `max` presses. Returns the new index. */
export async function stepTechnique(page: Page, dir: 1 | -1 = 1, max = 16) {
  const idx = () => page.evaluate(() => (window as W).__neural._session.idx as number)
  const from = await idx()
  for (let n = 0; n < max && (await idx()) === from; n++) {
    await page.keyboard.press(dir > 0 ? "ArrowRight" : "ArrowLeft")
    await page.waitForTimeout(80)
  }
  const to = await idx()
  expect(to, `${dir > 0 ? "→" : "←"} reaches the ${dir > 0 ? "next" : "previous"} technique`).not.toBe(from)
  return to
}

/** A SETTINGS GROUP'S GLIDE MUST HAVE BEGUN BEFORE "STILL" CAN MEAN "AT REST" (NOTIF284, 16 Dec 2026). A press on a group glides the
 *  panel there with one smooth `scrollTo` (settings-ui.src.js `jump`), and the glide's FIRST movement comes 98-134 ms after the press
 *  (measured: three 42 ms frames, 1440x900, CPU throttle 1 and 6, 8 runs). A 150 ms stillness window is satisfied by a glide that
 *  has not started yet, so 16-52 ms of slack was all that stood between it and a false "at rest"; on a runner at half speed
 *  (e2e-full shard 3, 39.2 min against ~20) the window passed first, and notifications-tab.spec.ts:284 measured On with the panel
 *  unmoved: "centre (995,4015) is OUTSIDE the 1440x900 viewport", 4015 being exactly where On sits at scrollTop 0. Not the app: its
 *  glide starts and arrives (8 of 8), one panel element throughout, no redraw.
 *  THE WAIT: while the app still holds a press (`_settingsHold`, which `jump` sets with the target `y` and a 900 ms lifetime), wait
 *  until it has arrived (the spy's mark, or the panel within 2 px of `y`) or its own 900 ms have lapsed (a glide the player's wheel
 *  interrupted; a hold left over from an earlier opening, which must never stall a later wait). No hold, nothing pending: an opening
 *  (`openSettings(id)` sets scrollTop directly), a redraw, a wheel. Callers then wait for stillness as before; this only makes sure
 *  the stillness they see is the glide's end and not its start.
 *  ITS BLIND SPOTS, stated: a glide that starts more than 900 ms after its press still reads as at rest (the bound is the app's own
 *  promise); a page that installs Playwright's clock and pauses it lapses no hold (none of the callers does). It reads an app
 *  internal on purpose, and a rename of `_settingsHold` would quietly bring the 150 ms rule back: notifications-tab.spec.ts's
 *  NOTIF284 test (a glide made to start 300 ms late) is red under that rename and under this wait removed (its header names them).
 *  Used by `settingsAtRest()` below and by settings-tabs.spec.ts's own `settled()`. */
export async function settingsGlideDone(page: Page) {
  try {
    await page.waitForFunction(() => {
      const a = (window as any).__neural, h = a && a._settingsHold;
      if (!h || h.arrived || Date.now() >= h.until) return true;
      const p = a.modalCardRef && a.modalCardRef.current && a.modalCardRef.current.querySelector('[role="tabpanel"]');
      return !p || Math.abs(p.scrollTop - h.y) <= 2;
    }, null, { timeout: 5_000 });
  } catch (e) {
    const h = await page.evaluate(() => JSON.stringify((window as any).__neural?._settingsHold ?? null)).catch(() => "unreadable");
    throw new Error(`a Settings group press neither arrived nor lapsed in 5 s (the hold: ${h}): ${(e as Error).message.split("\n")[0]}`);
  }
}

/** A SLOW RUNNER'S LATE GLIDE, MADE CERTAIN (NOTIF284): pass as (or inside) `boot`'s `beforeNavigate`. The Settings panel's next
 *  smooth `scrollTo` is held back by `window.__lateGlideMs` (a test arms it just before its press; one glide, then it disarms), and
 *  each glide held is counted in `window.__lateGlides`, so a test asserts it held one and cannot pass on a build where nothing was
 *  held (the panel renamed, the glide no longer a `scrollTo`). Only `#ng-stab-panel` is touched; every other scroll is the browser's. */
export async function lateSettingsGlide(page: Page) {
  await page.addInitScript(() => {
    const w = window as any, own = Element.prototype.scrollTo;
    w.__lateGlides = 0;
    Element.prototype.scrollTo = function (this: Element, ...args: any[]) {
      const ms = w.__lateGlideMs;
      if (ms && (this as HTMLElement).id === "ng-stab-panel") {
        w.__lateGlideMs = 0; w.__lateGlides++;
        setTimeout(() => own.apply(this, args as any), ms);
        return;
      }
      return own.apply(this, args as any);
    } as typeof Element.prototype.scrollTo;
  });
}

/** This hand's own win chances are on the table and none are on their way (`_handNumbers`, hand-odds.src.js). Most hands are dealt with
 *  them; an answer, a deck that lands or a jump to another place works them out again under the hand. */
export const handNumbersIn = (page: Page, message = "this hand's win chances are in") => expect.poll(() => page.evaluate(() => {
  const a = (window as W).__neural;
  return !!(a?._handNumbers?.() && !a._odds.busy() && !a._choiceValueQueued && !a._residencyHold && !a._execution);
}), { timeout: 60_000, message }).toBe(true);

/**
 * THE HAND IS DEALT, AND SHOWN. For up to 800 ms after a landing the cards are in the row with all they carry (a win chance,
 * "Suggested", "Hover to reveal") while the row is still held hidden (`data-reader-pending`): a hover or a press made then meets the
 * map, not a card. So a test that waits for something the hand CARRIES waits for this as well before it hovers or presses. By the hand,
 * not by a time, and on three frames in a row: between the deal and the layout that begins the hold the cards stand without its mark
 * for less than a frame, and a wait that read that instant pressed inside the hold (3 of 3).
 */
export const handShown = (page: Page, what: string) => expect.poll(() => page.evaluate(async () => {
  for (let n = 0; n < 3; n++) {
    await new Promise(requestAnimationFrame);
    const r = (window as W).__neural.optionsRef.current as HTMLElement | null;
    if (!r?.querySelector("[data-tech]") || r.hasAttribute("data-reader-pending")) return false;
  }
  return true;
}), { message: `${what}: the hand is dealt and shown`, timeout: 15_000, intervals: [20] }).toBe(true);

/** Where the ✕ of the reward notice on screen stands (its centre), or null with none up. THE LOOK HOLDS THE NOTICE: it leaves by itself
 *  4.8 s of WALL clock after it came (challenge-feedback.src.js), whatever the pumped clock says, so on a busy machine it could go between a
 *  test's look and its press, and the press then found nothing there (26 places in 19 specs until v1.424.3). The look stops that timer in the
 *  same turn. Whoever asks presses the ✕: `Journey.dismissReward`, or the spec's own press. harness-reward.spec.ts holds this;
 *  tests/reward_look.test.mjs refuses a look that does not come here. */
export const heldReward = (page: Page) => page.evaluate((): [number, number] | null => {
  const el = document.querySelector("[data-reward-close]"), r = el?.getBoundingClientRect();
  if (!el || !r || !r.width || !r.height || getComputedStyle(el).visibility !== "visible") return null;
  clearTimeout((window as W).__neural._challengeRewardTimer);
  return [r.left + r.width / 2, r.top + r.height / 2];
});

export class Journey {
  /** the press whose next hand `nextHand` has given out, by its time on the app's clock */
  private handOf: number | null = null;
  /** `opts.answerMode`: the answer mode a FILE of journeys was written under (v1.282.0, see `answerMode` below), written
   *  after every boot that reaches a ready app, the way the Settings row writes it. */
  constructor(private page: Page, private opts: { answerMode?: "auto" | "classic" | "mc" } = {}) {}
  private get st(): PageState {
    const p = this.page as any;
    return (p.__ngState =
      p.__ngState ||
      ({
        bootSeq: 0,
        simMs: 0,
        wallT0: Date.now(),
        rules: [],
        log: [],
        gates: new Set(),
        disposed: false,
        noCurriculum: false,
        navs: [],
        navAllow: [],
        lastDeckTrip: null,
      } as PageState));
  }

  /** Boot the app fresh on a route with the deterministic rails engaged.
   *  preserveStorage skips the localStorage wipe for THIS boot — for persistence journeys
   *  (ladder, coach) that assert state SURVIVES a reload. Implemented via a one-shot
   *  sessionStorage flag because addInitScript registrations accumulate across boots. */
  async boot(
    path = "/",
    opts: {
      seedRolls?: Record<string, number[]>;
      preserveStorage?: boolean;
      /** Test-only route setup after default handlers, immediately before this navigation. */
      beforeNavigate?: (page: Page) => Promise<void>;
      /** Valid synthetic guest-owned progress blob, applied post-wipe pre-app-read (hash-carried). Corrupt raw bytes require an explicit seed. */
      initialState?: Record<string, unknown>;
      /** force the curriculum fetch to 404 (fallback-path journeys) */
      noCurriculum?: boolean;
      /** payloads that land LATE (or never) on THIS boot — see PayloadRule. Armed before the
       *  navigation, so it covers the app's own first fetch of each file. Declaring flashcards.json
       *  late also relaxes the readiness gate below, which would otherwise wait for the very decks
       *  the spec is holding back. */
      payloads?: Record<string, PayloadRule>;
      /** keep the 20 White Challenge compatibility objectives incomplete */
      keepTutorial?: boolean;
      /** stop waiting as soon as the app instance exists, instead of waiting for a full graph
       *  ingest. For journeys about the PRE-PAINT window (a visitor who leaves while the loader
       *  is still up) — the readiness gate is downstream of everything such a test observes. */
      unready?: boolean;
      /** boot the PRE-SPLIT graph: one hub node per site, no derived pair. This replaced
       *  `?dual=legacy` in v1.158.1, when that query param was deleted — the app now reads no
       *  parameter that can change the render, and `window.__NEURAL_NO_PAIRS__` is reachable only
       *  from here. It exists for ONE caller, `dual-consumers.spec.ts`, which needs the same build
       *  booted twice to diff the pre-split graph against the paired one; that differential is the
       *  oracle for the `cal.ev` index-remap trap (CLAUDE.md 6.6). The flag is re-registered on
       *  EVERY boot, true or false, and Playwright runs init scripts in registration order, so the
       *  latest boot's value wins and a `noPairs` boot can never leak into the next one. */
      noPairs?: boolean;
      /** the belt lessons' own file is left to the app, which asks for it when Master the game first opens (late-panels.spec.ts) */
      lateLessons?: boolean;
    } = {},
  ) {
    // A SLOWER CPU, ON REQUEST (OPENFIX2): NG_CPU_THROTTLE=4 slows this page's CPU 4x through CDP, the stress the v1.306.1
    // stability proofs ran under (5 repeats each, zero reds). Off unless set; Chromium only; once per page.
    if (process.env.NG_CPU_THROTTLE && !(this.page as any).__ngThrottle) {
      (this.page as any).__ngThrottle = true;
      const cdp = await this.page.context().newCDPSession(this.page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.NG_CPU_THROTTLE) });
    }
    if (!(this.page as any).__ngInit) {
      (this.page as any).__ngInit = true;
      await this.page.addInitScript(() => {
        try {
          const keep = sessionStorage.getItem("__ng_keep");
          sessionStorage.removeItem("__ng_keep");
          if (!keep) {
            localStorage.clear();
            sessionStorage.clear();
          }
        } catch {}
        // engage test mode BEFORE the bundle boots: the app checks this flag at construction
        (window as any).__NEURAL_TEST__ = true;
        // record every WebGL context at creation — boot()'s pre-navigation sweep loses them
        // (probing canvases with getContext would CREATE contexts, paying the very SwiftShader
        // init/teardown cost the sweep exists to avoid)
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        (HTMLCanvasElement.prototype as any).getContext = function (
          ...args: any[]
        ) {
          const ctx = (origGetContext as any).apply(this, args);
          if (ctx && /webgl/i.test(String(args[0]))) {
            ((window as any).__glCtxs = (window as any).__glCtxs || []).push(
              ctx,
            );
          }
          return ctx;
        };
      });
      // initialState seeding: the blob rides the navigation's own hash, so it lands AFTER the
      // wipe above and BEFORE any page script, and a later boot can never replay a stale seed
      // (addInitScript args are frozen at registration — a mutable-holder design would leak).
      await this.page.addInitScript(() => {
        // Fixture reader only: no production fallback, migration or import shortcut.
        window.__ngGuestProgressRaw = () => {
          const raw = localStorage.getItem("bjj-neural-owner:guest:progress");
          if (raw === null) return null;
          const envelope = JSON.parse(raw);
          if (envelope?.format !== "bjj-progress-owner-v1" || envelope?.owner?.kind !== "guest" || "id" in envelope.owner || ![1, 2].includes(envelope?.blob?.v))
            throw new Error("Invalid owned guest fixture");
          return JSON.stringify(envelope.blob);
        };
        try {
          const m = location.hash.match(/ngseed=([^&]+)/);
          if (m) {
            // NOTE: the hash is left in place — history.replaceState here can wake the
            // Quartz SPA router mid-boot and remount a fresh (pre-ingest) app instance
            localStorage.setItem(
              "bjj-neural-owner:guest:progress",
              JSON.stringify({ format: "bjj-progress-owner-v1", owner: { kind: "guest" }, blob: JSON.parse(decodeURIComponent(m[1])), savedAt: 0 }),
            );
          }
        } catch (error) {
          window.__ngSeedError = String(error);
        }
      });
    }
    if (opts.preserveStorage) {
      await this.page
        .evaluate(() => sessionStorage.setItem("__ng_keep", "1"))
        .catch(() => {});
    }
    // Rules belong to THIS boot, as PayloadRule says: a `never` declared for one boot must not
    // silently govern the next (afterSim/afterMs are already re-based per boot below — the table was
    // the one piece of the declaration that outlived it). Any request still held from the previous
    // boot is released here too, so nothing is left waiting on a rule that no longer exists.
    if (this.st.rules.length) this.releasePayload();
    if (opts.payloads)
      for (const [pattern, rule] of Object.entries(opts.payloads))
        this.delayPayload(pattern, rule);
    if (opts.noCurriculum) this.st.noCurriculum = true; // latches, as the old second route did
    // unique URL per boot: a hash-only (or identical-URL) goto is a SAME-DOCUMENT navigation —
    // no reload, no init scripts, no wipe/seed. The nonce forces a real navigation every time.
    const hashAt = path.indexOf("#");
    const fragment = hashAt < 0 ? "" : path.slice(hashAt);
    if (hashAt >= 0) path = path.slice(0, hashAt);
    path += (path.includes("?") ? "&" : "?") + "ngb=" + ++this.st.bootSeq;
    if (opts.initialState) {
      path += `#ngseed=${encodeURIComponent(JSON.stringify(opts.initialState))}`;
    } else path += fragment;
    // journeys don't need the 20MB dossier payload — abort it (the app is absence-guarded).
    // Register ONCE per page: duplicate handlers + a prior boot's in-flight aborts can cancel
    // the next navigation (net::ERR_ABORTED on the second boot of a determinism replay).
    if (!(this.page as any).__ngRouted) {
      // HERMETIC: journeys never leave the local fixture server. The CI build (unlike the
      // local one) bakes PostHog/Supabase config + a Google-Fonts @import into pages; one
      // hanging external request on a loaded runner stalls boot past any budget. Registered
      // FIRST so the specific handlers below take precedence (Playwright matches last-first).
      await this.page.route("**/*", (r) => {
        const u = r.request().url();
        if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u))
          return r.continue();
        // Fonts must FULFILL (empty CSS), never abort: aborting the neural.css @import fires
        // the <link>'s error event, prescript.js removes the WHOLE stylesheet, and the
        // unstyled .ng-landcard then flows over the explorer's first rows — clicks on
        // [data-lesson] rows time out on an interception no real user ever sees.
        if (/fonts\.(googleapis|gstatic)\.com/.test(u))
          return r.fulfill({ status: 200, contentType: "text/css", body: "" });
        recordHarnessAbort(this.page, u);
        return r.abort();
      });
      // Per-node dossier chunks (v1.80.4, replacing the aborted 21MB technique-content.js):
      // journeys run WITHOUT authored dossier content, exactly as they did when the monolith was
      // aborted — an empty map makes the app negative-cache that node and render its fallbacks.
      // A journey that wants real dossier content routes this itself.
      await this.page.route("**/static/neural/content/*.json", (r) =>
        r.fulfill({ body: "{}", contentType: "application/json" }),
      );
      // Deck manifest + per-deck chunks, from the same per-worker buffers as graph-data. This is
      // the app's REAL on-demand residency path, not a monolith stand-in, so journeys exercise
      // what ships: a deck exists as a stub first and its cards arrive after a fetch.
      await this.page.route("**/flashcards/_index.json", (r) =>
        r.fulfill({
          body: payload("flashcards/_index.json"),
          contentType: "application/json",
        }),
      );
      await this.page.route("**/flashcards/*.json", (r) => {
        const name = new URL(r.request().url()).pathname.split("/").pop()!;
        try {
          r.fulfill({ body: payload("flashcards/" + name), contentType: "application/json" });
        } catch {
          r.fulfill({ status: 404, contentType: "application/json", body: "" });
        }
      });
      // two files of one last name (v1.438.1): the app's lean copy in app/, and the full one. Each is served as itself: the full one
      // given at the lean one's address would play every journey on a file no visitor gets.
      await this.page.route("**/graph-data.json", (r) =>
        r.fulfill({
          body: payload(new URL(r.request().url()).pathname.endsWith("/app/graph-data.json") ? "app/graph-data.json" : "graph-data.json"),
          contentType: "application/json",
        }),
      );
      // hermetic curriculum: the emitted file when present (Phase 1+), a clean 404 before —
      // never aborted by the catch-all, never streamed off-box. `noCurriculum` is a FLAG read here
      // rather than a second route: a route registered later would sit ABOVE the delay layer below
      // (Playwright matches last-first) and a curriculum-late journey would silently lose its delay.
      await this.page.route("**/curriculum.json", (r) => {
        if (this.st.noCurriculum)
          return r.fulfill({
            status: 404,
            contentType: "application/json",
            body: "",
          });
        try {
          r.fulfill({
            body: payload("curriculum.json"),
            contentType: "application/json",
          });
        } catch {
          r.fulfill({ status: 404, contentType: "application/json", body: "" });
        }
      });
      // ── THE DELAY LAYER ── registered LAST, so it sees every request first (Playwright matches
      // last-first) and `fallback()`s to whichever handler above would have served it. That
      // separation is the point: WHEN a payload lands is orthogonal to WHAT its body is, so the
      // same rule works for flashcards.json, graph-data.json, curriculum.json and any
      // not-yet-existing per-deck chunk served straight off the fixture server. It also removes the
      // reason coldstart-spine needed a throwaway boot: the rules live in a table this handler
      // reads at request time, so a spec can arm one before its FIRST navigation.
      await this.page.route("**/*", async (r) => {
        const url = r.request().url();
        const hit = this.ruleFor(url);
        if (!hit) return r.fallback();
        const ev: PayloadEvent = {
          pattern: hit.pattern,
          url,
          rule: hit.rule,
          requestedAtSim: this.st.simMs,
          requestedAtMs: Date.now() - this.st.wallT0,
          releasedAtSim: null,
          releasedAtMs: null,
        };
        this.st.log.push(ev);
        if (!(await this.holdFor(hit.rule, hit.pattern, url))) {
          // still held when the page went away: leave the request as it is (a stalled connection
          // never answers). abort() would hand the app its `.catch()` branch, a different story.
          return;
        }
        ev.releasedAtSim = this.st.simMs;
        ev.releasedAtMs = Date.now() - this.st.wallT0;
        try {
          return await r.fallback();
        } catch {
          return; // the page navigated away while this was held — nothing to serve it to
        }
      });
      this.page.on("close", () => this.dispose());
      (this.page as any).__ngRouted = true;
    }
    // ── GL teardown pre-pay ── headless Chromium (SwiftShader) defers a navigation's COMMIT
    // while it destroys the OLD page's WebGL context: 8-75s on this suite, scaling with how
    // much was drawn (worst right after a victory). Every CDP signal (goto resolution,
    // frameNavigated, evaluate against the new context) waits on it together — the entire
    // "second boot stalls / boot readiness timeout" flake class. Losing the context first
    // makes the commit instant (measured 0.02s). graph.inline also skips Pixi entirely under
    // __NEURAL_TEST__; this sweep is the belt for any page that still created a context.
    await this.page
      .evaluate(() => {
        for (const gl of ((window as any).__glCtxs ||
          []) as WebGLRenderingContext[]) {
          try {
            gl.getExtension("WEBGL_lose_context")?.loseContext();
          } catch {}
        }
        (window as any).__glCtxs = [];
      })
      .catch(() => {});
    // afterSim/afterMs are measured from THIS boot, so a second boot's late payload is late by the
    // same amount again rather than arriving instantly on the previous boot's accumulated clock.
    this.st.simMs = 0;
    this.st.wallT0 = Date.now();
    // Re-registered every boot so the LAST registration wins (see `noPairs` above): passing the
    // value rather than only registering when true is what stops it leaking into a later boot.
    await this.page.addInitScript((v) => {
      (window as any).__NEURAL_NO_PAIRS__ = v;
    }, !!opts.noPairs);
    if (opts.beforeNavigate) await opts.beforeNavigate(this.page);
    await this.watchNavigations();
    try {
      await this.page.goto(path, { waitUntil: "commit" });
    } catch {
      await this.page.goto(path, { waitUntil: "commit" }); // one retry: teardown races are transient
    }
    // AN ALIAS PAGE REDIRECTS ITSELF (the reader of PR #460, its O2): Quartz's lowercase `/game-over` is a stub whose
    // <meta http-equiv=refresh> navigates on to `/Game-Over` right after commit, so this first read could land in the
    // document being left ("Execution context was destroyed": 1 of 6 boots on dev, 2 of 6 on #460). Read it again in the
    // document the redirect lands on (pinned by rails-infra.spec.ts, "boot onto an alias page…").
    let seedError: unknown = null;
    for (let attempt = 0; ; attempt++) {
      try { seedError = await this.page.evaluate(() => window.__ngSeedError || null); break; }
      catch (e) {
        if (attempt >= 4 || !/Execution context was destroyed|navigation/i.test(String(e))) throw e;
        await this.page.waitForLoadState("domcontentloaded").catch(() => {});
      }
    }
    expect(seedError, "ngseed fixture must contain valid JSON; seed raw owned corruption explicitly").toBeNull();
    if (opts.unready) {
      // the app instance and its constructor-time rails exist; the graph does not. Nothing below
      // (readiness wait, objective completion, seedRolls) can run without an ingest, so return.
      await this.page.waitForFunction(
        () => !!(window as W).__neural,
        undefined,
        {
          timeout: 60_000,
        },
      );
      return this;
    }
    // A spec that holds flashcards.json back cannot ALSO be made to wait for it: the app's own boot
    // does not (the fetch is fire-and-forget, app_ready fires right after the graph ingest), and the
    // whole point of the delay is to play the first hand without decks, exactly as a 4G visitor does.
    const needDecks = !this.delayedNow("flashcards/_index.json");
    // The hand's win chances come from a file of their own, and a landing waits for it in REAL time (`_waitForOdds`), which a pumped
    // clock knows nothing of: so it is in (or has failed) before a journey starts. Unless the spec holds it back.
    const needOdds = !this.delayedNow("app/hand-odds.js");
    const ready = ([want, odds]: boolean[]) => {
      const a = (window as W).__neural;
      return !!(
        a &&
        a.nodes &&
        a.nodes.length &&
        typeof a.advance === "function" &&
        (!want || (a.flashcards && a.flashcards.decks)) &&
        (!odds || a._oddsLate || (a._odds && /^(verified|unavailable)$/.test(a._gameValueGraph?.status)))
      );
    };
    const snapshot = async () =>
      Promise.race([
        this.page.evaluate(() => ({
          readyState: document.readyState,
          hasNeural: !!(window as any).__neural,
          nodes: (window as any).__neural?.nodes?.length ?? null,
          hasFlashcards: !!(window as any).__neural?.flashcards,
          odds: (window as any).__neural?._oddsLate ? "late" : !!(window as any).__neural?._odds,
          hasDecks: !!(window as any).__neural?.flashcards?.decks, // every predicate clause, so a stall names its blocker exactly
          advanceType: typeof (window as any).__neural?.advance,
          pending: performance
            .getEntriesByType("resource")
            .filter((r: any) => !r.responseEnd)
            .map((r: any) => r.name)
            .slice(0, 10),
        })),
        new Promise((res) => setTimeout(() => res("diag-evaluate-hung"), 5000)),
      ]).catch((x) => String(x));
    try {
      await this.page.waitForFunction(ready, [needDecks, needOdds], {
        timeout: 120_000,
      });
    } catch {
      // BOOT-SCOPED RETRY: a readiness timeout is INFRA (CPU starvation on a contended 2-core
      // CI runner — the page load itself stalls: readyState "interactive", nothing pending,
      // app never ingests), never a gameplay regression. Reload ONCE and wait again — this
      // retries the BOOT only, so retries=0 still catches real assertion bugs. preserveStorage
      // is honored by re-arming __ng_keep before the reload (the first navigation consumed it).
      const diag1 = await snapshot();
      try {
        if (opts.preserveStorage) {
          await this.page
            .evaluate(() => sessionStorage.setItem("__ng_keep", "1"))
            .catch(() => {});
        }
        await this.page.reload({ waitUntil: "commit" });
        await this.page.waitForFunction(ready, [needDecks, needOdds], {
          timeout: 120_000,
        });
      } catch {
        // still stuck after a reload — this is no longer plausibly a transient flake; fail
        // for real, carrying BOTH snapshots so the log shows whether the reload changed anything
        const diag2 = await snapshot();
        throw new Error(
          `boot readiness timeout (after 1 reload); before=${JSON.stringify(diag1)} after=${JSON.stringify(diag2)}`,
        );
      }
    }
    // THE BELT LESSONS' DRAWING IS A LATER FILE (v1.429.0, corridor.js), and some sixty journeys read the lessons in the turn that opens
    // them. It is in before a journey starts, as on a player's second visit; what a player sees while it is on its way is
    // late-panels.spec.ts's, which asks for that (`lateLessons`).
    if (!opts.lateLessons) await this.page.evaluate(() => (window as W).__neural._ensureCorridor?.());
    // ── LET THE DEFERRED CURRICULUM LAND BEFORE WE PLANT ANY EVIDENCE ──────────────────────
    // `ready()` above waits for graph + flashcards, but NOT for curriculum.json, which the app
    // fetches in the background and finishes with `_onCurriculum() -> _refreshChallengeEvidence()`
    // — a challenge-evidence pass that CALLS `_saveProgress()` whenever it finds durable change
    // (app.src.jsx: `if (!durableChanged) return; … this._saveProgress()`).
    //
    // If that pass lands AFTER the tutorial step below, it sees 20 completed White objectives
    // and a freshly minted badge, so it saves — silently overwriting whatever the spec seeded
    // into localStorage, on nothing but a machine-speed race. Measured (v1.81.2): with
    // curriculum.json delayed 2s, `_refreshChallengeEvidence -> noteChallenges -> _saveProgress`
    // wrote a 1,654-byte valid blob over a seeded corrupt one; undelayed, no write happened at
    // all. That is the whole mechanism behind
    // `corrupt-blob-settings-persist-cleanly-after-heal` passing alone and failing at spec #7
    // of a 112-spec run — order-dependent on TIME, not on state.
    //
    // Waiting here (before the tutorial step, so the fast ordering every spec was validated
    // under becomes the ONLY ordering) means boot() leaves no in-flight progress write behind.
    // Bounded and swallowed: the `noCurriculum` journeys 404 on purpose and a missing payload
    // must never hang a boot.
    // A FILE THIS BOOT FORBIDS IS NOT WAITED FOR (v1.424.7): under a `never` rule it cannot land, so the wait ran to its limit, 15 s
    // in each of the nine tests that hold curriculum.json back, 135 s of every full run. What the wait is for holds without it: a
    // request that is never answered starts no pass. A file that is only late (`afterSim`, `afterMs`) is waited for as before.
    // Pinned by harness-contract.spec.ts ("a boot does not wait for the file it forbids").
    if (!opts.noCurriculum && !this.ruleFor("http://localhost/static/neural/curriculum.json")?.rule.never) {
      await this.page
        .waitForFunction(() => !!(window as W).__neural?.curriculum, undefined, {
          timeout: 15_000,
        })
        .catch(() => {});
    }
    // Most gameplay journeys are not about foundational Challenge progression, so they begin
    // with the 20 White compatibility objectives complete unless a test explicitly opts in.
    if (!opts.keepTutorial) {
      await this.page
        .evaluate(() => {
          const a = (window as W).__neural;
          if (!a || !a.TUTORIAL) return;
          a.tut = { done: {} };
          for (const s of a.TUTORIAL) a.tut.done[s.id] = 1;
          a._syncWhiteChallengeCompatibility(Date.now());
        })
        .catch(() => {});
    }
    if (opts.seedRolls) {
      for (const [tag, values] of Object.entries(opts.seedRolls))
        await this.rig(tag, values);
    }
    if (this.opts.answerMode) await this.answerMode(this.opts.answerMode);
    return this;
  }

  /**
   * DECK RESIDENCY (v1.80.4). The app boots from a manifest of deck STUBS and fetches a deck's
   * cards on demand, so `flashcards.decks[key].cards` is absent until something asks for that
   * deck. The app asks for what it needs (the state it lands on, each dealt option, a study
   * surface, a checkpoint's unit) — but a journey that reaches into an ARBITRARY deck must say
   * so, which is what these are for. They drive the real fill seam (`hydrateDeck`), so nothing
   * here fakes residency; they only decide WHEN.
   */
  async hydrate(keys: string[]) {
    await this.page.evaluate(
      (ks) => (window as W).__neural.hydrateDecks(ks as string[]),
      keys as unknown as string[],
    );
    return this;
  }
  /**
   * Full residency, for journeys whose subject is not residency (a deck scan, a corpus pick).
   *
   * ONE TRIP (v1.262.4, GATE2). This used to be `hydrate(every key)`: 2,862 one-deck fetches, each
   * crossing the browser's network stack and the routes above, at 10.2 s a call on the dev box
   * (12.8-16.6 s in a scratch probe; about 6 s on a CI runner). 26 @curated tests call it, so it was
   * about 2.6 of the deploy gate's 36.7 minutes (reports/gatetime.md, measured on deploy-dev run
   * 43165143504). Now the chunks travel in ONE evaluate, from the same per-worker buffers the deck
   * route serves, and an in-page `fetch` answers the app's own request for each file from them.
   *
   * WHAT STILL RUNS, unchanged: `a.hydrateDecks(keys)` → `hydrateDeck` for every key: its own file
   * name (`d.file || qhash(key) + ".json"` under `_dataBase()`, read back from the app below, never
   * re-derived here), its `fetch`, `r.json()`, the fill in place, `_pruneStaleGrades` and
   * `_onDeckHydrated`. Pinned by harness-deck-trip.spec.ts: every deck's cards hash the same both ways,
   * `_onDeckHydrated` runs once per filled deck, and no deck the trip fetches reaches the route.
   * WHAT NO LONGER HAPPENS for these calls: the chunks of the decks the trip itself fetches never cross
   * the network stack or this harness's routes. A deck the app was ALREADY fetching on its own (a dealt
   * option's prefetch) is joined by hydrateDeck, not asked again, so it still travels the wire as
   * before: 10 beside 2,851 answered in the page on the first run. The normal path is still every boot's own landing deck and every deck the app
   * asks for by itself; url-arrival.spec.ts's held-deck case proves such a fetch crosses
   * the delay layer, and harness-deck-trip.spec.ts's `via: "route"` control proves it reaches the route.
   * LEFT ON THE ROUTE, so nothing changes for them: a chunk under an armed payload rule (it keeps its
   * timing) and a chunk the buffers do not hold (the route's 404). A spec that routes deck chunks
   * ITSELF must pass `{ via: "route" }`: an in-page fetch never reaches its handler. None does today
   * (checked: every caller of hydrateAll in e2e/, 2026-11-12).
   */
  async hydrateAll(opts: { via?: "trip" | "route" } = {}) {
    const plan = await this.page.evaluate(() => {
      const a = (window as W).__neural;
      const decks = ((a.flashcards || {}).decks || {}) as Record<string, any>;
      const keys = Object.keys(decks);
      const files = keys
        .filter((k) => !a._cardsOf(decks[k]))
        .map((k) => decks[k].file || a.qhash(k) + ".json");
      return {
        keys,
        files: [...new Set(files)] as string[],
        base: new URL(a._dataBase() + "flashcards/", location.href).href,
      };
    });
    if (opts.via === "route") {
      this.st.lastDeckTrip = null;
      return this.hydrate(plan.keys);
    }
    const bodies: Record<string, string> = {};
    let ruled = 0;
    for (const f of plan.files) {
      if (this.ruleFor(plan.base + f)) { ruled++; continue; }
      try {
        bodies[f] = payload("flashcards/" + f).toString("utf8");
      } catch {} // not in the buffers: the route answers it (404), exactly as before
    }
    const trip = await this.page.evaluate(
      async ({ keys, base, bodies }) => {
        const a = (window as W).__neural, real = window.fetch;
        const decks = a.flashcards.decks, waits = a._deckWaits || {};
        const fileOf = (k: string) => decks[k].file || a.qhash(k) + ".json";
        // The app keeps fetching on its own (a dealt option's deck, the landing's prefetch), so decks the
        // plan saw as cold can be in flight, or landed, by now. hydrateDeck joins an in-flight fetch
        // instead of asking again, so only the COLD ones below can reach the answer; the split is
        // returned so harness-deck-trip.spec.ts can account for every file.
        const cold = new Set<string>(), inflight = new Set<string>(), landed = new Set<string>();
        for (const k of keys) {
          if (a._cardsOf(decks[k])) { if (Object.prototype.hasOwnProperty.call(bodies, fileOf(k))) landed.add(fileOf(k)); }
          else if (waits[k]) inflight.add(fileOf(k));
          else cold.add(fileOf(k));
        }
        const hits: string[] = [];
        window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
          const url = new URL(input instanceof Request ? input.url : String(input), location.href).href;
          const file = url.startsWith(base) ? url.slice(base.length) : "";
          if (file && Object.prototype.hasOwnProperty.call(bodies, file)) {
            hits.push(file);
            return Promise.resolve(
              new Response(bodies[file], { status: 200, headers: { "content-type": "application/json" } }),
            );
          }
          return real.call(window, input, init);
        } as typeof fetch;
        try {
          await a.hydrateDecks(keys);
        } finally {
          window.fetch = real;
        }
        return { served: hits, cold: [...cold], inflight: [...inflight], landed: [...landed] };
      },
      { keys: plan.keys, base: plan.base, bodies },
    );
    this.st.lastDeckTrip = {
      keys: plan.keys.length, files: plan.files.length, carried: Object.keys(bodies).length, ruled,
      served: trip.served, cold: trip.cold, inflight: trip.inflight, landed: trip.landed,
    };
    return this;
  }
  /** What the last one-trip `hydrateAll()` on this page did (null after a `via: "route"` call or none). */
  get lastDeckTrip() {
    return this.st.lastDeckTrip;
  }
  /**
   * Wait until the LANDING QUESTION HAS STOPPED MOVING — mounted, or definitively not coming.
   *
   * Since the payload was chunked (v1.80.4) the landing card paints identity + film immediately
   * and docks its question one fetch later (the deck chunk, then its distractor pool). A spec
   * that reads `__neural._mc` / `[data-land-q]` the instant a hand exists is racing the network,
   * and the race is SILENT: it reads null and goes on to assert something else.
   *
   * The app publishes the signal — `landSettled()` chases the whole chain (v1.80.5) — so the wait
   * lives HERE, in the choke points every journey already goes through (`land`, `nextHand`),
   * instead of being sprinkled through 140 spec files. This replaced a 20s `waitForFunction` poll
   * for `_mc`, which could not tell "not here yet" from "this state asks nothing" and so paid the
   * full timeout on every proven deck.
   */
  async landSettled() {
    // D-352 N6: the app now says whether the landing published. A stall the hold owns (reader up,
    // the article shown, not a reference page) fails the journey by name instead of passing silently.
    // SOFT, so the journey still reaches its own claim: a hard throw here preempted three controls'
    // claim-level kills (landing-never-published-picker, -no-decks, -list-item, H78).
    const stalled = await this.page.evaluate(async () => {
      const a = (window as W).__neural;
      if (!a || typeof a.landSettled !== "function") return null;
      const published = await a.landSettled();
      const r = a._reader;
      // v1.253.0 (U114 a): the article is always shown, so readerBook is no longer asked.
      return published === false && !!r && !r.root.hasAttribute("data-reference") ? a._landIdx : null;
    });
    await this.openingBoardIn();
    expect.soft(stalled, `landSettled: landing ${stalled} is still unpublished 1.5s after its question settled (land_publish_stalled)`).toBeNull();
    return this;
  }

  /** A FIRST OPENING'S board stays out of sight and out of reach until it is whole (`_openingBoard`, v1.422.0), and only frames bring it
   * in. A page draws them by itself; here the clock stands between two pumps, so once the reader is there, frames are pumped, one a real
   * frame, until that board has come: whole, or at its own limits (an article that is held: 0.8 s). No opening, or no reader: nothing to
   * do. Every press by mouse waits here (`clickByMouse`): during an opening it would reach the map, as a player's would. */
  async openingBoardIn() {
    await this.page.evaluate(async () => {
      const a = (window as W).__neural, r = a?._reader;
      const coming = () => { const op = a?._camOpen; return !!op && !op.restart && !op.boardDone && !!r; };
      for (let n = 0; n < 300 && coming(); n++) { a.advance(1000 / 60); await new Promise(requestAnimationFrame); }
      if (coming()) throw Error("The opening's board never came: " + JSON.stringify({ E: a._camOpen.E, still: a._camOpen.still, mounted: a._camOpen.mounted }));
    });
  }

  /** A LANDING'S HAND, and the question that comes with it, take no click whose press began in their first 0.4 s (`_handNew`, v1.433.0).
   * That is the page's real clock, which a pumped journey outruns: whoever presses by mouse waits here (`clickByMouse`, `nextHand`). A
   * spec that presses by itself calls it first. Keys never wait. */
  async handTakesPress() {
    const ms = await this.page.evaluate(() => (window as W).__neural?._handNew - performance.now());
    if (ms > 0) await this.page.waitForTimeout(Math.min(ms, 400) + 5);
  }

  /** Observe native reader layout and finite entry/resize animations settling.
   * No elapsed-time readiness guess, camera pumping, or geometry assertion here, with one exception: a first opening's board is
   * waited for (`openingBoardIn`), so a spec that looks at the opening itself must not call this in the middle of it.
   * Two matching publications let ResizeObserver enqueue its coalesced frame. */
  async readerLayoutSettled() {
    await this.openingBoardIn();
    await this.page.evaluate(async () => {
      const a = (window as W).__neural, r = a._reader;
      if (!r) throw Error("Reader must be ready before waiting for layout");
      let previous = "";
      for (;;) {
        await new Promise(requestAnimationFrame);
        const elements = [r.root, r.game, r.articleEl, r.mediaHome, a._landEl, a._landFilmEl, a.optionsRef.current].filter(Boolean);
        const geometry = JSON.stringify(elements.map((el: HTMLElement) => el.getBoundingClientRect().toJSON()));
        const animating = elements.some((el: HTMLElement) => el.getAnimations({ subtree: true }).some(animation =>
          (animation.pending || animation.playState === "running") && Number.isFinite(animation.effect?.getComputedTiming().endTime)));
        // MORE2 (v1.393.0): a technique article is drawn without waiting for the concepts index, and its Related principles arrive
        // when the index does (reader.src.js: the late section); until then the layout is not the page's own. A spec that HOLDS
        // concepts.json on a technique page must not call this while it holds it (related-principles.spec.ts, test 6, does not).
        const owed = !!r.linksOwed;
        if (!r.layoutFrame && !r.laying && !owed && !animating && geometry === previous) return;
        previous = !r.layoutFrame && !r.laying && !owed && !animating ? geometry : "";
      }
    });
    return this;
  }

  /** SETTINGS AT REST (SET1, v1.295.3). Settings is one page of groups: a press on a group GLIDES the panel to it, and the card
   *  itself enters with a 0.28 s fade that starts it 8 px low. A control measured before both have stopped is measured where no
   *  frame will leave it (the panel read a button at y=3,254 on a 900 px screen). This waits, as a player does, until the card's
   *  entrance has finished, a group press's glide has arrived or lapsed (`settingsGlideDone`, NOTIF284: a glide that had not
   *  started yet once passed the stillness window below), and the panel's scroll has held still for 150 ms. Settings must be
   *  open: an absent panel is an error. */
  async settingsAtRest() {
    await this.page.waitForFunction(() => {
      const c = (window as any).__neural?.modalCardRef?.current as HTMLElement | undefined;
      return !!c && !!c.querySelector('[role="tabpanel"]') && c.getAnimations().every((a) => a.playState === "finished");
    }, null, { timeout: 10_000 });
    await settingsGlideDone(this.page);
    await this.page.evaluate(() => new Promise<void>((res, rej) => {
      const p = (window as any).__neural.modalCardRef.current.querySelector('[role="tabpanel"]') as HTMLElement;
      const t0 = performance.now();
      let y = p.scrollTop, since = t0;
      const tick = () => {
        const now = performance.now();
        if (p.scrollTop !== y) { y = p.scrollTop; since = now; }
        if (now - since >= 150) return res();
        if (now - t0 > 5000) return rej(new Error("the Settings panel never held still"));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    return this;
  }
  /** A WHEEL'S SCROLL CAN STILL BE MOVING WHEN A FIXED WAIT ENDS (FLAKE1, v1.270.1): mastery-gold.spec.ts:282 wheeled 800 px in
   *  Settings, waited 150 ms and pressed at a measured point, and once in 247 the press measured the row before the scroll had
   *  moved it, over the modal's foot. Shortening that wait to 0 failed it 10 of 10 on the unchanged app. Press only once the
   *  target holds still: the same rect AND the same own scrollTop on three animation frames in a row (the way
   *  `readerLayoutSettled` waits for a layout), so a row inside the scroller and the scroller itself both work as targets.
   *  A target that is absent or never holds still within ~10 s is an error, never a silent pass. */
  async scrollSettled(selector: string) {
    await this.page.evaluate(async (sel) => {
      let previous = "", still = 0;
      for (let n = 0; n < 600; n++) {
        await new Promise(requestAnimationFrame);
        const el = document.querySelector(sel);
        const now = el ? JSON.stringify([el.getBoundingClientRect().toJSON(), el.scrollTop]) : "";
        still = now && now === previous ? still + 1 : 0;
        previous = now;
        if (still >= 2) return;
      }
      throw Error("scrollSettled: " + sel + " never held still");
    }, selector);
    return this;
  }

  /** The live LANDING question's MC truth, once its block has settled (see landSettled).
   *  Returns null if this state asks nothing (a fully proven deck legitimately does). */
  async landQuestion(): Promise<{ correct: number; n: number } | null> {
    await this.landSettled();
    return this.page.evaluate(() => {
      const m = (window as W).__neural._mc;
      return m && m.surface === "land" ? { correct: m.correct, n: m.n } : null;
    });
  }

  /** Put the reward notice on screen away by its ✕, as a player does; false with none up (`heldReward`: the look keeps it there). */
  async dismissReward(what = "dismiss the earned reward"): Promise<boolean> {
    if (!(await heldReward(this.page))) {
      // THE HARNESS VISITOR'S PATCH, NOT YET ANNOUNCED (v1.429.0): boot() marks White complete behind the app's back, and the app
      // announces the patch at whatever comes next, which on a phone puts its card over the map minutes into a journey (the round's
      // verdict, a star about to be pressed). Whoever asks here wants it out of the way: a snapshot takes it in and announces nothing.
      // A player's patch comes with the event that earns it and never waits like this.
      await this.page.evaluate(() => { (window as W).__neural?._refreshChallengeEvidence?.(); });
      return false;
    }
    await this.clickByMouse("[data-reward-close]", what);
    return true;
  }

  /** D-318 U6a: change the read role through the actual other canvas half.
   * The map is always shown with the article (D-338 retired Focus, which hid it); do not
   * call the navigation or seating methods. Return after the native click so callers can
   * hold the requested HTML. */
  async readingOtherHalf() {
    await this.page.locator('[data-reader]').evaluate(e => { e.scrollTop = 0; });
    await this.readerLayoutSettled();
    await this.advance(6000); // drive the existing flight to the visible pair
    // A newly minted reward is a deliberate screen above the map. Dismiss it
    // through its real control before asking the map to own the next click.
    await this.dismissReward('dismiss the earned reward before changing role');
    // The node being READ owns the other half (D-318 U6a). A paused arrival, such as a
    // shared-list read through openDossier, never lands, so focusIdx stays -1 while the read
    // node's pair is drawn. Resolve the read member from the reader's own path, and wherever a
    // node is focused require the two to agree.
    const point = await this.page.evaluate(() => {
      const a = (window as W).__neural;
      const read = a._idIndex.get(a._reader.path.replace(/^\//, '').replace(/\/(Attacker|Top)$/, ''));
      const n = read == null ? null : a.nodes[a.nodes[read].pi], scale = a.W / a.cam.vw;
      if (!n) return { read, agree: false, canvas: false, x: 0, y: 0 };
      const x = a.W / 2 + (n.x - a.cam.cx) * scale, y = a.H / 2 + (a._LY(n) - a.cam.cy) * scale;
      return { read, agree: a.focusIdx < 0 || a.focusIdx === read, x, y, canvas: a._onMap(document.elementFromPoint(x, y)) };
    });
    expect(point.read ?? null, 'the reader path names a drawn pair member').not.toBeNull();
    expect(point.agree, 'a focused node is the node being read').toBe(true);
    expect(point.canvas, 'the other read role must be a reachable drawn canvas half').toBe(true);
    await this.page.mouse.click(point.x, point.y);
    return this;
  }

  /** Fixture setup for economy assertions: open the existing sidebar study surface.
   * There is no longer a Practice action on a choice (owner, 2026-10-15). This helper
   * claims no public entry path; all grades below use the visible study controls. */
  async studyChoice(title: string) {
    const key = await this.page.evaluate((name) => {
      const a = (window as W).__neural;
      const opt = a._optList.find((o: any) => o.node.t === name);
      if (!opt) throw new Error(`No dealt choice: ${name}`);
      return a.deckKeyFor(opt.node).key as string;
    }, title);
    await this.hydrate([key]);
    await this.page.evaluate((key) => {
      const a = (window as W).__neural;
      a.set("mcMode", "classic");
      a.openStudy(key);
      a.drillFootRef.current.dataset.studyFoot = "1";
    }, key);
    await expect(this.page.locator('.ng-drill[data-pane-study] [data-reveal]')).toBeVisible();
    expect(await this.page.evaluate(() => (window as W).__neural._deckInfo.key)).toBe(key);
    return this;
  }

  /** Grade one real sidebar recall card, through its pinned Reveal / Got it buttons. */
  async studyGrade() {
    await this.clickByMouse('.ng-drill [data-study-foot] [data-reveal]', 'Reveal the study answer');
    const got = '.ng-drill [data-study-foot] > div:first-child > button:nth-child(2)';
    await expect(this.page.locator(got)).toHaveText('Got it');
    await this.clickByMouse(got, 'Grade the study answer');
    return this;
  }

  /** Wait for every in-flight deck/pool fetch to settle (hydration is real async). */
  async decksSettled() {
    await this.page.evaluate(async () => {
      const a = (window as W).__neural;
      for (let i = 0; i < 8; i++) await Promise.all(Object.values(a._deckWaits || {}));
    });
    return this;
  }

  /** THE ANSWER MODE A JOURNEY WAS WRITTEN UNDER (v1.282.0). Nothing stored is Auto since then (multiple choice until a
   *  card is at stage 2, front and back from there, in Master the game and a roll's question); until then it was
   *  "classic" (front and back in the sidebar, multiple choice in a roll). A journey whose subject is NOT the format but
   *  whose steps press Reveal / Got it, or answer a roll's question as multiple choice on a proven card, states the mode it
   *  was written under here, the way a player does: the Settings row's own writer (`set`). Never a way to loosen an
   *  assertion: the format journeys (answer-mode.spec.ts, landcard-modes 5c) leave it at the default or press it. */
  async answerMode(mode: "auto" | "classic" | "mc") {
    await this.page.evaluate((m) => (window as W).__neural.set("mcMode", m), mode);
    return this;
  }

  /** Queue deterministic values for a tagged RNG site. */
  async rig(tag: string, values: number[]) {
    await this.page.evaluate(
      ([t, v]) => (window as W).__neural.rig(t as string, v as number[]),
      [tag, values] as const,
    );
    return this;
  }

  /**
   * THE PLAYER KNOWS THE MOVES TODAY'S PLAN WOULD ASK (L2, v1.292.0). Master the game asks a position's MOVES before its
   * cards, as a cloze, in every answer mode but "Multiple choice" (`_asksMoves`): up to six due ones a visit, and up to two
   * new ones where none is due, so a player whose record holds an answer meets a cloze at each place the plan visits (a
   * record with no answer at all gets the older order and cards only, until its first answer). A journey whose subject
   * is the CARDS runs a player who knows those moves (a Yes on each, not due): no cloze stands before a card and nothing of
   * it counts toward the day. Call it after boot and BEFORE Master the game opens. It loads the planner as the page does,
   * marks every move dealt at every place the map can stand at (`_practiceSeatsAt.mseats`), and reads the plan the app itself
   * builds (`planSummary`) to prove it asks none. Until v1.340.0 it marked only the places the plan asked moves at, round
   * after round (16 at most); under THE VALUE ORDER (BLEND1) a move is worth five answers on its deck, so the plan keeps
   * going to the next place with a move left and that walk ends only when every place's moves are known: the same end
   * state, reached in one step. Returns how many moves it marked. A journey about the moves (master-cloze.spec.ts) does not call it; and a journey that calls it
   * says nothing about a new player's first day, where the cloze comes first. A planner that does not land (a journey
   * that holds or fails its chunk on purpose) marks nothing and returns -1: such a journey does not call this at all.
   */
  async knowsPlanMoves(): Promise<number> {
    return this.page.evaluate(async () => {
      const a = (window as any).__neural, day = a._epochDay();
      const landed = await Promise.race([a._ensureGameplanRuntime(), new Promise((r) => setTimeout(() => r(false), 8_000))]);
      if (!landed || !a._gameplanRuntime) return -1;
      let marked = 0;
      for (let round = 0; round < 2; round++) {
        const plan = a.planSummary(), asked = (plan && plan.moves) || [];
        if (!asked.length) return marked;
        const game = a._ratingGame(a._giMode === "nogi" ? "nogi" : "gi"), at = a._practiceSeatsAt.mseats;
        a.moves = a.moves || {};
        for (const [st, hand] of game.seats) {
          if (!at[st]) continue;   // a place the map cannot stand at is never asked (practice-queue's `movesUnseated`)
          for (const [mv, w] of hand) {
            if (typeof w !== "number") continue;
            const row = (a.moves[st] = a.moves[st] || {}), r = row[mv];
            if (Array.isArray(r) && r[3] === 1 && r[0] > day) continue;
            row[mv] = [day + 30, 30, day - 1, 1]; marked++;
          }
        }
        a._movesRev = (a._movesRev || 0) + 1;
      }
      throw new Error("knowsPlanMoves: the plan still asks moves with every seated move known");
    });
  }
  /** Pump simulated time through the app in fixed ticks. */
  async advance(ms: number) {
    await this.page.evaluate((m) => (window as W).__neural.advance(m), ms);
    this.st.simMs += ms; // the clock a late payload's afterSim is measured against
    return this;
  }

  // ─────────────────────────── LATE PAYLOADS (see PayloadRule) ───────────────────────────

  /** Declare that a payload lands late, or never. Safe to call before the first boot(); the last
   *  matching rule wins, so a later call overrides an earlier one for the same URL. */
  delayPayload(pattern: string, rule: PayloadRule) {
    this.st.rules.push({ pattern, re: globToRe(pattern), rule });
    return this;
  }

  /** Land a held payload NOW, whatever its rule said — "the connection finally came back".
   *
   *  SCOPED TO THE PATTERN. The pattern is matched against each held request's URL and against the
   *  rule pattern that armed it, so `releasePayload("flashcards.json")` lands the decks and leaves
   *  every other held payload exactly where it was. (It used to resolve EVERY gate: two payloads
   *  held, one released, both landed — which silently voided any claim about the ORDER of two late
   *  payloads, including the per-deck-chunk rules the chunking work needs.) A bare
   *  `releasePayload()` still means everything, which is what teardown uses. */
  releasePayload(pattern?: string) {
    const re = pattern ? globToRe(pattern) : null;
    // a gate is named either by its live URL ("flashcards.json" matches the request) or by the rule
    // pattern that armed it (so a spec can release exactly what it declared, however it spelled it)
    const named = (g: { pattern: string; url: string }) =>
      !re || re.test(g.url) || re.test(g.pattern);
    if (re) this.st.rules = this.st.rules.filter((r) => !re.test(r.pattern));
    else this.st.rules = [];
    for (const g of Array.from(this.st.gates)) if (named(g)) g.done(true); // this one falls through and is served
    return this;
  }

  /** What the harness actually did, per request: when the app asked and when it was let through,
   *  in BOTH clocks. This is the evidence a cold-start claim rests on — assert on it. */
  payloadTimeline(): PayloadEvent[] {
    return this.st.log.map((e) => ({ ...e }));
  }

  /** Simulated ms pumped since this boot. */
  simElapsed() {
    return this.st.simMs;
  }

  private ruleFor(url: string) {
    for (let i = this.st.rules.length - 1; i >= 0; i--)
      if (this.st.rules[i].re.test(url)) return this.st.rules[i];
    return null;
  }

  /** Is this payload under a rule that has NOT been satisfied yet? Used to relax boot()'s
   *  readiness gate — a spec cannot hold flashcards.json back and also be made to wait for it. */
  private delayedNow(name: string) {
    const hit = this.ruleFor(`http://localhost/static/neural/${name}`);
    if (!hit) return false;
    if (hit.rule.never) return true;
    if (hit.rule.afterMs != null) return hit.rule.afterMs > 0;
    return (hit.rule.afterSim || 0) * 1000 > this.st.simMs;
  }

  /** Resolve true when the rule says "land it now", false if the test ended first. Polling in real
   *  time is what lets the spec's own advance() calls (which run on the SAME event loop) move the
   *  simulated clock while a request sits held. */
  private holdFor(
    rule: PayloadRule,
    pattern: string,
    url: string,
  ): Promise<boolean> {
    if (this.st.disposed) return Promise.resolve(false);
    return new Promise<boolean>((res) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const gate = {
        pattern,
        url,
        // `gate` is referenced from its own method: the closure only runs when the gate is resolved,
        // long after the object exists, and holding the reference is what lets it de-register itself.
        done: (v: boolean) => {
          if (timer) clearTimeout(timer);
          this.st.gates.delete(gate);
          res(v);
        },
      };
      const done = gate.done;
      this.st.gates.add(gate);
      if (rule.never) return; // only releasePayload() or the page closing ends this one
      const started = Date.now();
      const need = (rule.afterSim || 0) * 1000;
      const poll = () => {
        if (this.st.disposed) return done(false);
        if (rule.afterMs != null) {
          if (Date.now() - started >= rule.afterMs) return done(true);
        } else if (this.st.simMs >= need) return done(true);
        timer = setTimeout(poll, 15);
      };
      poll();
    });
  }

  private dispose() {
    this.st.disposed = true;
    for (const g of Array.from(this.st.gates)) g.done(false);
    this.st.gates.clear();
  }

  /** Click at MEASURED COORDINATES, like a mouse. `locator.click()` scroll-into-views first, so it
   *  passes on a control that is off-screen where the user sits — and on a canvas app whose fixed
   *  overlays must each re-enable `pointer-events`, it also retries through interception. Both
   *  turned "proven clickable by mouse" into a claim the assertion did not make. This one refuses to
   *  scroll, and names the element that is actually under the cursor when something else is. */
  /**
   * The element's laid-out box, waited for rather than snatched.
   *
   * `locator.boundingBox()` returns NULL for an element that is present but not yet laid out, or
   * that was replaced between resolving the locator and measuring it — and the pane re-renders on
   * deck hydration, which lands later on a slow CI box than on a dev machine. Read straight into
   * `const box = (await x.boundingBox())!`, that null becomes
   * `TypeError: Cannot read properties of null (reading 'width')`, which reads like a broken
   * selector and is really a race. It cost a red curated gate on v1.158.2 that passed on a re-run
   * of the identical job, with byte-identical app and content.
   *
   * `retries: 0` is deliberate here (see playwright.config.ts) — "a retry hides a rails bug" — so
   * the answer is not to re-run the test, it is to stop reading a box before there is one. This
   * waits for the element to be visible and to report a real box, then measures once.
   *
   * It does NOT weaken anything: an element that never lays out still fails, by timeout, naming
   * itself. Assert on the returned box exactly as before.
   */
  async boxOf(selector: string, what?: string) {
    const label = what || selector;
    const loc = this.page.locator(selector);
    await expect(loc, `${label}: never became visible, so it has no box to measure`).toBeVisible();
    let box = await loc.boundingBox();
    if (!box) {
      // visible but not yet measurable (a re-render landed between the two calls) — one settle
      await this.page.waitForTimeout(50);
      box = await loc.boundingBox();
    }
    if (!box) {
      throw new Error(
        `${label}: visible but reported no bounding box twice. Either an ancestor has zero size, ` +
        `or the element is being replaced faster than it can be measured.`,
      );
    }
    return box;
  }

  /**
   * THE FOOT OF THE SIDEBAR (SIDE2, v1.409.0; the owner, 17 Dec 2026: "settings make no sense, it should go straight to
   * settings, and the terms, privacy, stars, and feedback should be a final line under the user card"). The account menu is
   * gone: the cog opens Settings on General, the badge opens it on Account, and the last line under the card carries
   * Feedback, Terms, Privacy and GitHub (e2e/journeys/sidebar-foot.spec.ts). A shut drawer is opened first, by its icon, the
   * way a player does it; on a view without the badge (Master the game, a deck) by the brand, the way back to the list,
   * since the drawer icon sits under it then.
   */
  async openFoot() {
    if (await this.page.locator(".ngAcctChip").isVisible()) return;
    if (await this.page.evaluate(() => !!(window as W).__neural.deckShown)) await this.clickByMouse(".ng-drawer-brand", "back to the drawer's list");
    else await this.clickByMouse(".ng-logo", "the drawer icon");
  }
  /** Settings from the foot, by mouse: the cog (General), or the badge for "account" */
  async openSettings(group?: "account", what?: string) {
    await this.openFoot();
    if (group === "account") await this.clickByMouse(".ngAcctChip", what || "the badge");
    else await this.clickByMouse(".ng-you-cog", what || "the cog");
  }
  /** Settings' Account group from the badge, at rest (its controls take a press where they stand), by mouse */
  async openAccount(what?: string) {
    await this.openSettings("account", what);
    await expect(this.page.locator('[data-settings-group="account"]'), "Settings' Account group is drawn").toBeVisible();
    await this.settingsAtRest();
  }
  /** sign out as a player does since v1.409.0 (SIDE2): the badge, Settings' Account, its Sign out (the badge's menu until then) */
  async signOut(what = "Sign out") {
    await this.openAccount();
    await this.clickByMouse('[data-settings-group="account"] [data-account="signout"]', what);
  }
  /** an item of the last line under the card, by mouse: Feedback, Terms, Privacy or Contact */
  async pressLast(item: "feedback" | "terms" | "privacy" | "contact", what?: string) {
    await this.openFoot();
    await this.clickByMouse(`[data-last="${item}"]`, what || item);
  }
  /**
   * A MENU UP BESIDE THE OPEN DRAWER, for a claim about the press that closes one: "a press that closes a menu does only that"
   * (`_pressAway`, read as `spent` in `attachInput`). The badge's menu played this part until v1.409.0 (SIDE2); the list picker
   * is the one menu left that marks its outside press, so it opens here for the place stood on, anchored on the badge at the
   * drawer's foot: it stands over the drawer, never over the map the claim presses. Its real openers (the seat's star, an item's
   * "Move to…") are pinned by seat-star.spec.ts and lists-move.spec.ts.
   */
  async openListMenu() {
    await this.page.evaluate(() => {
      const a = (window as W).__neural
      a.openListPicker((a.nodes[a.currentPos] || a.nodes[0]).id, "spec", document.querySelector(".ngAcctChip"))
    })
    await expect(this.page.locator("[data-list-picker]"), "premise: a list menu is up").toHaveCount(1)
  }

  /**
   * THE OPEN PLAN SETTLED (PLAN2 round 2, PR #523's reader, M1). A session opened while the value was still pricing (lazy, after
   * the frame: a brand-new player's first 0.4 s, or any open right after a new answer or a known move) waits under its empty frame
   * for the first price (3 s at most), and when the rest lands a session the player has not touched (no card answered, shown or
   * skipped) takes the whole priced plan behind the card it shows (app.src.jsx `_practiceValueLanded`, v1.424.4): the list's rows
   * change, and the open card is drawn again, the same card, under a journey that acts in that window. More new cards' price lands the same way, once
   * its button is first in view (`_practiceMoreLanded`), and redraws the rows. `startMaster` and `masterList` ask this first,
   * and a journey that acts on the page some other way right after opening asks it itself. Settled: no warm-up in flight (the
   * value's or More's), and the plan needs no value, or its value is in, or the session keeps its plan (touched, or not on
   * screen); then the landing's own task has run.
   * Never a claim: e2e/journeys/plan-start-standing.spec.ts pins the swap itself.
   */
  async planSettled() {
    await expect.poll(() => this.page.evaluate(() => {
      const a = (window as W).__neural, s = a && a._session, v = s && s.plan && s.plan.value, rt = a && a._gameplanRuntime
      const idle = !rt || !rt.ngPracticeCounts || !rt.ngPracticeCounts().pending   // no runtime yet: nothing can be warming
      if (!v || !a._priceDue(s.plan)) return idle && !(s && s.morePending)
      return idle && !!rt && (a._practiceTouched(s) || !a._sessionInline())
    }), { timeout: 90_000, message: "the open plan is settled (no warm-up in flight; its value in, none needed, or kept by a touched session)" }).toBe(true)
    await this.page.evaluate(() => new Promise((r) => setTimeout(() => requestAnimationFrame(() => setTimeout(r, 0)), 0)))
    return this
  }

  /**
   * MASTER THE GAME'S FIRST CARD. Since PUX1 the page opens ON its first card by itself, once the plan is in (master-list.src.js,
   * `ngMasterPaint`: the card its button would open); before that, or with the list shown (≡, a corridor door), its button
   * ("Start/Continue today's session", L1, v1.290.0) opens it. Journeys that open Practice and then answer its first card call
   * this once the page is open: a card already open is taken as it is, else the button is pressed by mouse (`touch`: tapped
   * at its measured centre). Retried whole, since the card can open by itself between a look and a press. Returns with a card open.
   */
  async startMaster(touch = false) {
    await this.planSettled()   // PLAN2 round 2: the open plan settled first (a card the page opened can still be redrawn)
    const sel = "[data-master-start]", dock = "[data-master-dock]"
    await expect(async () => {
      if (await this.page.locator(dock).isVisible()) return
      await expect(this.page.locator(sel), "Master the game's button").toBeVisible({ timeout: 2_000 })
      await expect(this.page.locator(sel), "the button is ready").toBeEnabled({ timeout: 2_000 })
      if (await this.page.locator(dock).isVisible()) return
      // the list in the card is shorter than the drawer (v1.400.0, the owner's lab #38): the button may be a scroll away, up
      await this.page.locator(sel).scrollIntoViewIfNeeded()
      if (touch) {
        const b = await this.page.locator(sel).boundingBox()
        await this.page.touchscreen.tap(b!.x + b!.width / 2, b!.y + b!.height / 2)
      } else await this.clickByMouse(sel, "Master the game's button")
      await expect(this.page.locator(dock), "the press opens a card: the navigation shows").toBeVisible({ timeout: 5_000 })
    }, "Master the game shows a card, open by itself or by its button").toPass({ timeout: 30_000 })
    return this
  }

  /** MASTER THE GAME'S LIST (PUX1): the page opens on a card, and its list (the places' rows, Belt lessons, More new cards,
   *  Session details) waits behind it. SINCE v1.400.0 THE CARD HAS NO LIST BUTTON (the owner's lab #43 took PUX1's ≡ away):
   *  the list shows where one of the app's own doors asks for it (a corridor door, a place the list does not hold, the day's
   *  goal met, the last ask graded), all through `_masterList`; no press of the card leads to it (U280 d). A journey that pins the
   *  list's own rows reaches it through that same seam while a card shows (`masterListSeam`); a list already shown is taken. */
  async masterList() {
    await this.planSettled()   // PLAN2 round 2: the open plan settled first (its rows can still be redrawn)
    await expect(async () => {
      if (await this.page.locator("[data-master-dock]").isVisible()) await masterListSeam(this.page)
      await expect(this.page.locator("[data-master-belts]"), "the list shows (Belt lessons on screen)").toBeVisible({ timeout: 2_000 })
    }, "Master the game's list shown").toPass({ timeout: 30_000 })
    return this
  }

  /**
   * THE CORRIDOR'S ONE DOOR (v1.287.0, SET1 slice B). The Path row left the drawer (owner, 15 Nov), and its corridor (belts,
   * units, lessons, checkpoints, capstones, objectives, the rewards shelf) is reached through Master the game, by its row,
   * the way a player opens it: the drawer icon if the drawer is shut, then the row. Returns once the corridor is drawn and
   * the curriculum is in (a corridor drawn before it carries no belts). Already on Master the game: nothing is pressed.
   * Journeys that opened the Path by `openPane("challenges")` / `setViewMode("challenges")` / its row come through here.
   * `allBelts` (the default): Master the game's corridor starts at the belt you wear, with the earlier ones one press away
   * ("Show earlier belts", pressed here by mouse), where the Path drew all five; the earlier belts then sit BELOW the worn
   * one's. A journey about Master the game's own first screen passes `{ allBelts: false }`; one whose curriculum never
   * arrives (a 404) passes `{ curriculum: false }` (the corridor still draws, and names the outage).
   */
  async openCorridor(opts: { allBelts?: boolean; curriculum?: boolean; what?: string } = {}) {
    const what = opts.what || "Master the game"
    if (opts.curriculum !== false) await this.page.waitForFunction(() => !!(window as W).__neural?.curriculum, null, { timeout: 30_000 })
    const onIt = await this.page.evaluate(() => { const a = (window as W).__neural; return !!(a.deckShown && a._practiceInDrawer()) })
    if (!onIt) {
      if (!(await this.page.locator('[data-explore-stats] [data-b="due"]').isVisible())) {
        // shut: the drawer icon; shown on something else (Last rolls, a deck, a checkpoint): the brand, the way back to the list
        if (await this.page.evaluate(() => !!(window as W).__neural.deckShown)) await this.clickByMouse(".ng-drawer-brand", "back to the drawer's list")
        else await this.clickByMouse(".ng-logo", "the drawer icon")
      }
      await this.page.locator('[data-explore-stats] [data-b="due"]').scrollIntoViewIfNeeded()
      await this.clickByMouse('[data-explore-stats] [data-b="due"]', what)
    }
    await expect(this.page.locator("[data-practice-page] .ng-corridor"), "the corridor is drawn in Master the game").toHaveCount(1, { timeout: 30_000 })
    // L1 (v1.290.0): the shelf sits folded under Master the game's "Belt lessons" row, the list's last; its row unfolds it,
    // pressed here by mouse the way a player does (a corridor door, `openCorridor`, opens it unfolded: nothing is pressed)
    // A ROW A REDRAW CAN REPLACE (LEAK1-R3): the press that opened Master the game draws its list, and the press's own
    // deferred step (`_afterPress` → `_practiceAppend` → `renderSession`) draws it again 70 to 360 ms later, a new Belt lessons
    // row in the old one's place. A count then an act on the same locator met the old row detached once in some 500 CI runs
    // ("locator.scrollIntoViewIfNeeded: Element is not attached to the DOM"). Each step now looks the row up fresh and is
    // taken again, whole, if a redraw replaced it under the act; the claim is kept: exactly one row expanded at the end.
    // PUX1: the page opens on its first card once the plan is in, and the list (Belt lessons with it) waits behind ≡; the card
    // can open by itself at any moment until the shelf is unfolded (an unfolded shelf is the player's choice, and no card opens
    // over it), so ≡ and the unfold are ONE retried step
    await expect(async () => {
      if (await this.page.locator("[data-master-dock]").isVisible()) await masterListSeam(this.page)   // (no ≡ since v1.400.0: `masterList`)
      const folded = this.page.locator('[data-master-belts][aria-expanded="false"]')
      if (await folded.count()) {
        await folded.first().scrollIntoViewIfNeeded({ timeout: 2_000 })
        await this.clickByMouse('[data-master-belts][aria-expanded="false"]', "Belt lessons")
      }
      await expect(this.page.locator('[data-master-belts][aria-expanded="true"]'), "Belt lessons: exactly one expanded").toHaveCount(1, { timeout: 2_000 })
      await expect(this.page.locator("[data-master-belts]"), "Belt lessons on screen: the list, not a card").toBeVisible({ timeout: 2_000 })
    }, "Belt lessons: unfolded on Master the game's list, whatever redraws it").toPass({ timeout: 30_000 })
    if (opts.allBelts !== false) await this.unfold('[data-earlier-belts]', "Show earlier belts")
    return this
  }

  /** a folded row (`[aria-expanded="false"]`) pressed open by mouse, if it is folded: looked up fresh, and pressed again, whole,
   *  when a redraw replaced it under the act (LEAK1-R3); the claim kept: exactly one `sel` expanded at the end, or none there */
  async unfold(sel: string, what: string) {
    await expect(async () => {
      const folded = this.page.locator(`${sel}[aria-expanded="false"]`)
      if (await folded.count()) {
        await folded.first().scrollIntoViewIfNeeded({ timeout: 2_000 })
        await this.clickByMouse(`${sel}[aria-expanded="false"]`, what)
        await expect(this.page.locator(`${sel}[aria-expanded="true"]`), `${what}: exactly one expanded`).toHaveCount(1, { timeout: 2_000 })
      }
    }, `${what}: unfolded, whatever redraws the list`).toPass({ timeout: 30_000 })
  }

  /** U104 (v1.252.0): at 1440x900 an opened question can end below the reader's scrollport, so its last answer needs a scroll
   *  (U90's ruling: "half of all cards need a scroll for their last answer"). A journey that presses a drawn answer brings it up
   *  the way a player does, a wheel over the question, which is game input and never reading intent, then presses it by mouse. */
  async pressAnswer(selector: string, what?: string) {
    const below = await this.page.evaluate(sel => {
      const root = (window as W).__neural._reader?.root as HTMLElement | undefined
      if (!root) return 0
      return Math.ceil(document.querySelector(sel)!.getBoundingClientRect().bottom - Math.min(root.getBoundingClientRect().bottom, innerHeight) + 8)
    }, selector)
    if (below > 0) {
      const at = await this.page.evaluate(() => { const b = (window as W).__neural._landEl.getBoundingClientRect(); return [b.left + b.width / 2, b.top + 20] })
      await this.page.mouse.move(at[0], at[1]); await this.page.mouse.wheel(0, below); await this.readerLayoutSettled()
    }
    return this.clickByMouse(selector, what)
  }

  /** BRING ONE THING OF THE PAGE ONTO THE SCREEN THE WAY A PLAYER DOES (v1.435.0: the film and the question lie under the moves, so on most
   *  windows both start below the first screen). By mouse the wheel, by touch a finger that drags the page up, both from a point of the reading
   *  column that is on the screen (its cards, its question, its text; over the bare map a wheel zooms). Never `scrollIntoView`, which moves the page
   *  without the page hearing of it. It stops as soon as the target stands whole on the screen, or its head does where it is taller, and does not wait
   *  for anything to slide back: a press after it lands on what a player would press. Fails when the page cannot be scrolled that far. */
  async scrollTo(selector: string, { touch = false, what = selector, air = 12 } = {}) {
    const where = () => this.page.evaluate(([sel, air]) => {
      const a = (window as W).__neural, el = document.querySelector(sel as string) as HTMLElement | null, r = el?.getBoundingClientRect()
      if (!r || r.width < 1 || r.height < 1) return null
      const low = innerHeight - (air as number), room = innerHeight * .6, down = Math.ceil(Math.min(r.bottom, r.top + room) - low)
      // below the screen, or over it (scrolled past): then it stands clear of the search button at the map's top left, where the page can go back so far
      const by = down > 0 ? down : Math.max(-(a._reader?.root?.scrollTop ?? 0), Math.min(0, Math.floor(r.top - 124)))
      // from where: the lowest point of the column that the reader owns, so the finger has the way up before it
      const hosts = [a.optionsRef?.current, a._landEl, a._landFilmEl, a._reader?.articleEl].filter((e: Element | null) => e?.isConnected)
      let from: { x: number; y: number } | null = null
      for (let i = 0, y = 0; (y = by < 0 ? 60 + 14 * i : innerHeight - 24 - 14 * i) > 50 && y < innerHeight - 20 && !from; i++) for (const fx of [.5, .4, .6, .25, .75]) {
        const e = document.elementFromPoint(innerWidth * fx, y)
        if (e && hosts.some((h: Element) => h.contains(e)) && !e.closest("iframe")) { from = { x: innerWidth * fx, y }; break }
      }
      return { by, from, high: innerHeight, top: a._reader?.root?.scrollTop ?? 0 }
    }, [selector, air] as const)
    for (let i = 0, last = -1; ; i++) {
      const at = await where()
      expect(at, `${what}: on the page`).not.toBeNull()
      if (!at!.by) return this
      expect(at!.from, `${what}: a point of the reading column to scroll from`).not.toBeNull()
      expect(i < 14 && at!.top !== last, `${what}: the page scrolls until it stands on the screen (${at!.by} px to go)`).toBe(true); last = at!.top
      const { x, y } = at!.from!
      if (touch) {
        const c = await this.page.context().newCDPSession(this.page), up = at!.by > 0 ? Math.min(at!.by + 16, y - 60) : Math.max(at!.by - 16, y - at!.high + 30), n = 8   // the first px are the browser's to tell a drag from a press
        await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
        for (let k = 1; k <= n; k++) await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - up * k / n }] })
        await this.page.waitForTimeout(120)   // held still: no throw
        await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - up }] })
        await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await c.detach()
      } else { await this.page.mouse.move(x, y); await this.page.mouse.wheel(0, Math.max(-480, Math.min(at!.by, 480))) }
      // the browser scrolls a frame or more after the event: the page is read again once it has moved (or half a second on: then it cannot)
      await this.page.waitForFunction((top) => (window as W).__neural._reader.root.scrollTop !== top, at!.top, { timeout: 500 }).catch(() => {})
      await this.readerLayoutSettled()
    }
  }

  /** Down to the article's first open tile, by the wheel or a finger (v1.435.0: the article begins under the first screen). */
  async toArticle({ touch = false } = {}) {
    await expect(this.page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    const type = await this.page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-reader-body] > .ng-section-card")].find((e) => e.getBoundingClientRect().height > 48)?.dataset.sectionType)
    return this.scrollTo(`[data-reader-body] > [data-section-type="${type}"]`, { touch, air: 90, what: "the article" })
  }

  /** A press on an entry of the reading index (`data-toc-type`). The index goes up and down with the page (v1.436.10), so the page is let
   *  come to rest first: an entry measured in the frame of a scroll stands elsewhere in the next, and the press lands on the map, which
   *  closes the page. At rest the index stands low and its later entries wait inside its own list: a wheel over it brings the entry up,
   *  as a reader does, and the page behind it must not move. */
  async pressIndex(type: string, what?: string) {
    const label = what || `the index's ${type}`
    await this.readerLayoutSettled()
    const seen = () => this.page.evaluate((t) => {
      const w = window as W, c = w.__neural._readerTocEl, e = c.querySelector(`[data-toc-type="${t}"] a`), b = c.getBoundingClientRect(), r = e.getBoundingClientRect(), air = Math.min(40, b.height / 4)
      return { by: r.bottom > b.bottom - air ? Math.min(Math.ceil(r.bottom - b.bottom + air), Math.max(0, c.scrollHeight - c.clientHeight - c.scrollTop)) : r.top < b.top + air ? -Math.min(Math.ceil(b.top + air - r.top), c.scrollTop) : 0,
        x: b.left + b.width / 2, y: b.top + b.height / 2, list: c.scrollTop, page: w.__neural._reader.root.scrollTop }
    }, type)
    const at = await seen()
    if (Math.abs(at.by) >= 1) {
      await this.page.mouse.move(at.x, at.y); await this.page.mouse.wheel(0, at.by)
      await expect.poll(async () => Math.abs((await seen()).by), { message: `${label}: the wheel over the index brings the entry into its window` }).toBeLessThan(1)
      expect((await seen()).page, `${label}: the page behind the index stays where it was`).toBe(at.page)
    }
    return this.clickByMouse(`[data-toc-type="${type}"] a`, label)
  }

  async clickByMouse(selector: string, what?: string) {
    const label = what || selector;
    if (/data-master-bar|data-mini-|data-cz-/.test(selector)) await barTakes(this.page);
    await this.openingBoardIn();
    await this.handTakesPress();
    const hit = await this.page.evaluate((sel) => {
      const out = { ok: false, x: 0, y: 0, why: "" };
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) {
        out.why = "no element matches";
        return out;
      }
      const r = el.getBoundingClientRect();
      out.x = r.left + r.width / 2;
      out.y = r.top + r.height / 2;
      const vw = window.innerWidth,
        vh = window.innerHeight;
      if (r.width < 1 || r.height < 1) {
        out.why = `zero-sized box ${JSON.stringify(r)}`;
        return out;
      }
      // NO SCROLLING. `locator.click()` scrolls the element into view before clicking, which is
      // exactly how "clickable by mouse" got claimed for a control sitting below the fold.
      if (out.x < 0 || out.y < 0 || out.x > vw || out.y > vh) {
        out.why = `centre (${Math.round(out.x)},${Math.round(out.y)}) is OUTSIDE the ${vw}x${vh} viewport — a real mouse cannot reach it without scrolling`;
        return out;
      }
      const top = document.elementFromPoint(out.x, out.y) as HTMLElement | null;
      // The target itself, or a DESCENDANT of it (the point is inside the target — a child label,
      // an icon span — so the click lands in the target and bubbles to it). Nothing else counts.
      //
      // `top.contains(el)` used to be accepted too, and it is the exact interception this helper
      // exists to catch: an ANCESTOR overlay owning the point means the click is delivered to the
      // overlay, the target never sees it, and (commonest shape of all) a `pointer-events:none`
      // control inside a `pointer-events:auto` panel passed as "reachable by mouse".
      out.ok = !!top && (top === el || el.contains(top));
      if (!out.ok) {
        const who = top
          ? `<${top.tagName.toLowerCase()}${top.id ? " id=" + JSON.stringify(top.id) : ""}${top.className ? " class=" + JSON.stringify(String(top.className)) : ""}>`
          : "nothing";
        out.why =
          `elementFromPoint(${Math.round(out.x)},${Math.round(out.y)}) is ${who} — ` +
          (top && top.contains(el)
            ? "an ANCESTOR of the target that owns the point, so the click is captured by IT and the target never sees it"
            : "the click would land on THAT");
      }
      return out;
    }, selector);
    expect(
      hit.ok,
      `${label} is reachable by mouse where it sits: ${hit.why}`,
    ).toBe(true);
    await this.page.mouse.click(hit.x, hit.y);
    return this;
  }

  /** The reader gives a landing's article (and its film) 0.8 s of WALL clock from the first layout, then shows the hand without it
   * (`_readerHold`: published "pinned", another layout, no late film). That limit is for a slow connection. `land()` pumps whole seconds of
   * the map, and each pump keeps the page's one thread for up to 0.8 s, in which no article can come in. Until v1.422.0 the reader arrived
   * after the pumps; the opening asks for it with the first of them, so the limit ran out on the harness's own work, on a busy machine in
   * half of the landings. So here the limit counts the time the page was FREE: of the time between two looks (every 10 ms), 20 ms at most.
   * An article held back still runs out of it; one that a spec's payload rule makes late by a second or two would not, on a busy page, so
   * `land()` leaves such a spec the page's own limit (hidden-sections D2, card-close-gap HIDESEC2). */
  async holdCountsFreeTime() {
    await this.page.evaluate(() => {
      const a = (window as W).__neural, ask = a._readerHold;
      if (a.__freeTime) return;
      a.__freeTime = true;
      let last = performance.now();
      const look = () => {
        const now = performance.now(), taken = Math.max(0, now - last - 20), q = a._readerQueued, F = a._filmHold;
        last = now;
        if (q?.at && !q.pub) q.at = Math.min(now, q.at + taken);
        if (F && !F.done) F.at = Math.min(now, F.at + taken);
      };
      setInterval(look, 10);
      a._readerHold = function (...x: any[]) { look(); return ask.apply(this, x); };   // a timer that fires first after a pump asks here
    });
  }

  /** Land the roll at a named position (rigged start), completing the intro.
   *  (v1.104.0: the first-roll coach is deleted, so there is nothing to dismiss here.) */
  async land(position: string, opts: { keepCoach?: boolean } = {}) {   // keepCoach: accepted-and-ignored since v1.104.0
    // rig the intro roll's ambient draws too — ai-skill/role/max-moves must not flake across runs
    await this.rig("ai-skill", [0.5]);
    await this.rig("role", [0]);
    await this.rig("max-moves", [0.5]);
    await this.page.evaluate((pos) => {
      const a = (window as W).__neural;
      const idx = a.nodes.findIndex(
        (n: any) => n.ty === "positions" && n.t === pos,
      );
      if (idx < 0) throw new Error(`position not found: ${pos}`);
      a.rigStart(idx); // test rail: next startRoll begins here (deterministic role=top)
    }, position);
    // a spec that declares its own delay for the article or the film rules that time itself: the page's own limit stands
    if (!this.st.rules.some((r) => /Positions|Transitions|Submissions|neural\/content/.test(r.pattern))) await this.holdCountsFreeTime();
    // the opening (3.7 s to rest since OPEN1; was the intro's 3.2 s + the staged arrival's 6.2 s) + landing + options
    // dealt — pump until the hand exists. It returns on the GAME clock: the reader (a deferred module, wall clock) may still
    // be laying out what it adopted, so a press right after this waits for `readerLayoutSettled()` (CLAUDE.md 6.3)
    for (let i = 0; i < 16; i++) {
      await this.advance(1000);
      const ready = await this.page.evaluate(() => {
        const a = (window as W).__neural;
        // Cards mount at the reveal now, before the label hand-off finishes. A journey
        // that asks to land must reach the visible node, not stop on the intro overlay.
        return (a.optionIdxs || []).length > 0 && a._arriveGlideUntil == null;
      });
      if (ready) break;
    }
    // settle before returning: from here on, the
    // landing question either exists or this state does not ask one
    await this.landQuestion();
    // v1.137.0: the question clock waits for the player's first REAL interaction — a journey
    // that lands is simulating a playing user, so it engages the way one would (the corner is
    // dead space: no node, no overlay, no game effect beyond the latch).
    await this.engage();
    return this;
  }

  /** U47 d: take the landing's question up with "Answer for Points", which shows its card.
   * Call before answering/timing a question, never from land(), engage(), or
   * clickByMouse(): a normal arrival asks with the question alone. A no-op once this
   * landing's card is shown (paging and backfill keep it shown). */
  async openQuestion() {
    await this.landSettled();
    const go = this.page.locator("[data-land-ask-go]");
    if (!await go.count()) {
      const asking = await this.page.evaluate(() => {
        const a = (window as W).__neural;
        return !!a?._landQ && !!a._landAsk;
      });
      expect(asking, "a landing that is still asking must expose Answer for Points").toBe(false);
      return this;
    }
    await expect(go).toBeVisible();
    await go.scrollIntoViewIfNeeded();
    await this.readerLayoutSettled();
    await this.clickByMouse("[data-land-ask-go]", "Answer for Points");
    await expect(go).toHaveCount(0);
    await this.readerLayoutSettled();
    await this.tapGuardSettled();
    return this;
  }

  /** U47 d review: for NG_LAND_TAP_GUARD_MS after a take-up, clicks on land/panic answers are
   * ignored (a double tap on Answer for Points must not answer). A journey that takes the question
   * up and then answers by pointer waits it out, as a player's deliberate second tap would. */
  async tapGuardSettled() {
    await this.page.waitForFunction(() => {
      const a = (window as W).__neural;
      return !a?._landTapGuard || !a._landTapGuard("land");
    }, undefined, { timeout: 5_000 });
    return this;
  }

  /** The first real interaction, minimally: a mouse move the document-level latch can see.
   *  Journeys about the PRE-engagement state must simply not call land()/engage(). */
  async engage() {
    await this.page.mouse.move(4, 4);
    await this.page.mouse.move(6, 6); // two moves: the first can be swallowed as position-init
    await this.advance(120);
    return this;
  }

  /** After a resolve, pump until the NEXT hand of options is dealt (a fresh options_dealt
   *  beat + a live tray) — travel legs and opponent turns make fixed advances flaky.
   *  THE NEXT HAND IS THE ONE AFTER THE LAST PRESS (v1.433.0): a move that lands deals it with its verdict, so a journey that waited for
   *  the verdict first finds it there already. Each press's hand is given out once; without a new press this waits for a new deal, as ever. */
  async nextHand(capMs = 20000) {
    const beats = (await this.beats()) as Array<{ beat: string; t: number }>;
    const press = beats.map((b) => b.beat).lastIndexOf("commit");
    const fresh = press >= 0 && beats[press].t !== this.handOf;
    if (fresh) this.handOf = beats[press].t;
    const dealt0 = (fresh ? beats.slice(0, press) : beats).filter(
      (b) => b.beat === "options_dealt",
    ).length;
    let spent = 0;
    while (spent < capMs) {
      await this.advance(500);
      spent += 500;
      const dealt = (await this.beats()).filter(
        (b) => b.beat === "options_dealt",
      ).length;
      const n = await this.page.evaluate(
        () => (((window as W).__neural || {}).optionIdxs || []).length,
      );
      if (dealt > dealt0 && n > 0) {
        const q = await this.landQuestion();
        await this.handTakesPress();
        return q;
      }
    }
    throw new Error(`next hand not dealt within ${capMs}ms of sim time`);
  }

  /**
   * Pump `stepMs` at a time until `beat` has been emitted since boot, at most `capMs` of sim time: for
   * sequences whose exact duration varies (travel legs, opponent turns) but whose expiry would fire under
   * one long advance.
   *
   * THE CHECK IS ASKED IN THE PAGE (v1.262.7, GATE3). It used to be `(await this.beats()).some(...)`,
   * which copies the whole beat log (up to 4,000 entries, `fx()` trims at 4,000) back to Node on EVERY
   * step: 31 ms a call against 4.3 ms for an empty evaluate on the dev box, 1,777 calls and 54.9 s in
   * GATE1's 138-test sample of the deploy gate (reports/gatetime.md, c2). `sawBeat()` runs the same
   * predicate where the log lives and returns one boolean.
   * DELIBERATELY STILL TWO ROUND TRIPS PER STEP (advance, then the check), as before: folding the
   * check into advance()'s evaluate would read the log in the same task as the pump, so a beat that
   * lands in a microtask or a network callback between the two would be seen one step LATER, and the
   * journey would stop 400 ms further on. Same steps, same order, same predicate; only the copy is gone.
   * Measured in an A/B on the same tree: the check fell from 26.6-51.5 ms a call to 17.4-25.7 ms.
   * Pinned by harness-advance-until.spec.ts: it returns right after the step that brought the beat; it
   * throws at the cap having pumped exactly the cap; it reads the log since boot, after one step.
   */
  async advanceUntil(beat: string, capMs = 16000, stepMs = 400) {
    let spent = 0;
    while (spent < capMs) {
      await this.advance(stepMs);
      spent += stepMs;
      if (await this.sawBeat(beat)) return this;
    }
    throw new Error(`beat "${beat}" not seen within ${capMs}ms of sim time`);
  }

  /** Has `beat` been emitted since boot? Asked in the page, so the beat log never crosses to Node. */
  async sawBeat(beat: string): Promise<boolean> {
    return this.page.evaluate(
      (b) => ((window as W).__neural.beats || []).some((x: { beat: string }) => x.beat === b),
      beat,
    );
  }

  /** The visible option cards (bottom tray), by title. */
  async optionTitles(): Promise<string[]> {
    return this.page.evaluate(() => {
      const a = (window as W).__neural;
      return (a.optionIdxs || [])
        .map((o: any) => a.nodes[typeof o === "number" ? o : o.idx]?.t)
        .filter(Boolean);
    });
  }

  /** Commit an own option through its title, clear of the separate play circle. */
  async pick(technique: string) {
    const card = this.page.locator(`[data-tech="${technique}"]`).first();
    await expect(card, `option card for "${technique}" visible`).toBeVisible();
    await card.locator(".ng-choice-title-button").scrollIntoViewIfNeeded();
    await this.clickByMouse(`[data-tech="${technique}"] .ng-choice-title-button`, "Choose " + technique);
    return this;
  }

  /** D-318 retires Read. Research/economy fixtures use an approved video via the
   * real dossier fetch and a real play-circle click, then close it by its ✕. VID1: the
   * press opens the theater and the video plays at once (WAS: closed without playback). */
  async watchChoice(technique: string) {
    const { openChoiceVideo } = await import("./fixtures/video-cards");
    await openChoiceVideo(this.page, technique);
    await this.clickByMouse(".ng-video-theater .ngClipX", "Close the video");
    await expect(this.page.locator(".ng-video-theater")).toHaveCount(0);
    return this;
  }

  /** Read the currently displayed success % for a technique's option card. */
  async displayedOdds(technique: string): Promise<number> {
    // A dealt card plays its listing's own table: the card prints moveChance(opt.node), and tensionSweep
    // and resolve play `_actOf(opt)`, the same node. The canonical node can carry a different rate, so a
    // dealt move reads the node its exchange is played with, and only a move not in the tray reads the
    // canonical one. Until v1.250.2 this always read canonical, which stayed hidden while no listing at a
    // spec's landing differed: H11's S-Mount Transition at Mount/Top is 54 on its table and 58 canonically,
    // so veteran-odds-clamp printed 56 against a helper's 60. The helper was wrong, not the card.
    return this.page.evaluate((t) => {
      const a = (window as W).__neural;
      const dealt = (a._optionCards || []).find((oc: any) => !oc.opt.threat && oc.opt.node?.t === t);
      const idx = a.nodes.findIndex((n: any) => n.t === t);
      return Math.round(a.moveChance(dealt ? a._actOf(dealt.opt) : a.nodes[idx]) * 100);
    }, technique);
  }

  /** Drill n cards via the same choke points the UI uses — the CURRENT position's deck by
   *  default, or an explicit deckKey (lesson drilling in Challenge journeys). */
  async drill(n: number, deckKey?: string) {
    // v1.80.4: a deck's cards arrive on demand, and drilling IS a study action — so ask for the
    // deck before grading it rather than requiring every caller to remember.
    await this.page.evaluate((dk) => {
      const a = (window as W).__neural;
      const key = (dk as string) || a.deckKeyFor(a.nodes[a.currentPos]).key;
      return a.hydrateDeck(key);
    }, deckKey ?? null);
    for (let i = 0; i < n; i++) {
      await this.page.evaluate(
        ([idx, dk]) => {
          const a = (window as W).__neural;
          const key = (dk as string) || a.deckKeyFor(a.nodes[a.currentPos]).key;
          const deck = a.flashcards?.decks?.[key];
          const cards = a._cardsOf(deck);
          if (!cards || !cards.length) throw new Error(`no deck for ${key}`);
          const card = cards[Math.min(idx as number, cards.length - 1)];
          if (!card) throw new Error(`no card ${idx} in ${key}`);
          // drill rail: grade the card correct through the same choke the UI uses
          a.prep[key] = (a.prep[key] || 0) + 1;
          a.noteCardDone(card, key);
          a.refreshOptionOdds();
        },
        [i, deckKey ?? null] as const,
      );
    }
    return this;
  }

  /** Beat events emitted since boot. */
  async beats(): Promise<Array<{ beat: string }>> {
    return this.page.evaluate(() =>
      ((window as W).__neural.beats || []).slice(),
    );
  }

  /** Sound voices logged since boot (test mode: the synth logs instead of playing). */
  async soundLog(): Promise<
    Array<{ beat: string; patch: string; volume: number }>
  > {
    return this.page.evaluate(() =>
      (((window as W).__neural || {}).sound?.soundLog || []).slice(),
    );
  }

  async expectBeat(beat: string) {
    const bs = await this.beats();
    expect(
      bs.map((b) => b.beat),
      `beat "${beat}" emitted`,
    ).toContain(beat);
    return this;
  }

  /** The visited-position trail of the current roll. */
  async rollTrail(): Promise<string[]> {
    return this.page.evaluate(() => {
      const a = (window as W).__neural;
      return (a.rollLog || []).map((h: any) => h.name + "/" + h.role);
    });
  }

  async currentPosition(): Promise<string> {
    return this.page.evaluate(() => {
      const a = (window as W).__neural;
      return a.nodes[a.currentPos]?.t || "";
    });
  }

  /** Outcome of the most recently ENDED roll — read from the durable beat stream (the live
   *  _lastOutcome field is cleared the moment the next roll auto-starts). */
  async lastOutcome(): Promise<string> {
    return this.page.evaluate(() => {
      const beats = ((window as W).__neural.beats || []).filter(
        (b: any) => b.beat === "roll_end",
      );
      return beats.length ? beats[beats.length - 1].outcome || "" : "";
    });
  }

  async keyframe(name: string) {
    // Gallery keyframes are for the owner's LOCAL review — CI never keeps them, and a
    // full-page screenshot of the software-WebGL canvas wedges the shared browser's raster
    // pipeline long enough to starve the NEXT test's boot on a 2-core runner (every CI boot
    // timeout across three runs followed a keyframe; screenshot-free tests never stalled).
    if (process.env.CI) return this;
    await this.page.screenshot({ path: `e2e/gallery/${name}.png` });
    return this;
  }

  /**
   * NAVIGATION TRIPWIRE (FGNAV1, 2026-10-01). A deploy's curated gate once failed with "Execution
   * context was destroyed, most likely because of a navigation" in game-knowledge.spec.ts, and its
   * screenshot showed the page had RE-BOOTED under the test (a fresh roll over the persisted pane).
   * 56 keyed local runs never reproduced it, so the harness now names any such navigation itself.
   *
   * WHAT COUNTS: a cross-document navigation the PAGE starts: `location.assign/replace/reload`, an
   * anchor click the Quartz SPA router falls back to, a form, a refresh. The harness's own
   * `goto`/`reload` are browser-initiated and never fire it; `pushState`/`replaceState` are
   * same-document and are filtered out. HOW: the Navigation API's `navigate` event fires
   * SYNCHRONOUSLY inside the call that started the navigation, so `new Error().stack` there IS the
   * initiator's stack. An exposed binding hands it to the test process at once.
   *
   * WHAT IT DOES: logs it to the CI output (so the evidence survives even when the test dies first
   * on a destroyed context), records it on the page state, and raises a SOFT assertion, so an
   * undeclared navigation fails the journey at the end with its URL, type and stack. A journey that
   * navigates on purpose declares it with `allowNavigation`. Absence of the API (another browser)
   * skips the tripwire loudly once, never silently.
   */
  private async watchNavigations() {
    const page = this.page as any;
    if (page.__ngNavWatch) return;
    page.__ngNavWatch = true;
    const st = this.st;
    await this.page.exposeBinding("__ngNavReport", (_src: any, data: any) => {
      const nav: NavEvent = { url: String(data && data.url), type: String(data && data.type), userInitiated: !!(data && data.userInitiated),
        source: data && data.source ? String(data.source) : null, stack: String((data && data.stack) || ""), allowed: null };
      const hit = st.navAllow.find((a) => a.re.test(nav.url));
      nav.allowed = hit ? hit.why : null;
      st.navs.push(nav);
      if (hit) return;
      const text = `[dsl] UNDECLARED page-initiated navigation (${nav.type}${nav.userInitiated ? ", user-initiated" : ""}) to ${nav.url}` +
        (nav.source ? `\n  source: ${nav.source}` : "") + `\n  stack:\n${nav.stack}`;
      console.error(text);
      try { expect.soft(nav.url, text + "\n(declare it with j.allowNavigation(pattern, why) if the journey means it)").toBe("no page-initiated navigation"); }
      catch { /* outside a running test (teardown): the console line above is the record */ }
    });
    await this.page.addInitScript(() => {
      const nav = (window as any).navigation;
      if (!nav || typeof nav.addEventListener !== "function") { console.warn("[dsl] navigation tripwire unavailable: no Navigation API"); return; }
      nav.addEventListener("navigate", (e: any) => {
        if (!e || !e.destination || e.destination.sameDocument) return;
        const el = e.sourceElement;
        const source = el ? (el.tagName || "") + (el.getAttribute && el.getAttribute("href") ? " href=" + el.getAttribute("href") : "") : null;
        try { (window as any).__ngNavReport({ url: e.destination.url, type: e.navigationType, userInitiated: !!e.userInitiated, source, stack: new Error("navigate").stack }); }
        catch { /* the binding is per page; a missing one must not break the app */ }
      });
    });
  }

  /** Declare that this journey makes the page navigate on purpose (URL matched by `pattern`), with
   *  the reason. Undeclared page-initiated navigations fail the journey (see `watchNavigations`). */
  allowNavigation(pattern: RegExp | string, why: string) {
    this.st.navAllow.push({ re: typeof pattern === "string" ? new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : pattern, why });
    return this;
  }

  /** The page-initiated navigations seen so far on this page (declared ones included). */
  navigations(): NavEvent[] { return this.st.navs.slice(); }
}

export const journey = (page: Page, opts: { answerMode?: "auto" | "classic" | "mc" } = {}) => new Journey(page, opts);

/**
 * TWO STORED RECORDS, COMPARED BY VALUE (ORDER1, v1.294.0).
 *
 * Three journeys compared two records field by field with `JSON.stringify(x[k]) !== JSON.stringify(y[k])`, which reads the
 * ORDER a field's keys were written in. One went red on dev's own full run (a6b9160c1, option-reach.spec.ts: "belts"): the
 * boot writes two marks into `belts`, the grandfather's (`gf`, when the deck manifest is in) and the held level's seed
 * (`lvl`, at the first belt sync, manifest or not), so which lands first is a race between that manifest and the first
 * sync, and two visits with equal records held `{won, lvl, gf}` and `{won, gf, lvl}` (the orchestrator, on the preview:
 * 2 visits of 6 one way, 4 the other). The order of a record's keys means nothing to the app, the merge or the cloud.
 *  · `canonical` writes a value with its keys in order at every depth. ARRAYS KEEP THEIR ORDER: it means something.
 *  · `recordDiff` names every field that differs WITH BOTH VALUES, so a red proves itself from the log (the first one
 *    printed the field's name and nothing else). [] when the two are the same record.
 */
export const canonical = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x)) ?? "undefined";
export const recordDiff = (x: Record<string, unknown>, y: Record<string, unknown>): string[] => {
  const cut = (t: string) => (t.length > 600 ? t.slice(0, 600) + "… (" + t.length + " characters)" : t);
  return Object.keys({ ...x, ...y }).sort().filter((k) => canonical(x[k]) !== canonical(y[k])).map((k) => `${k}: ${cut(canonical(x[k]))} != ${cut(canonical(y[k]))}`);
};
