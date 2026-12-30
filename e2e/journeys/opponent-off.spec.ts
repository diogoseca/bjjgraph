import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { handShown, journey } from "../dsl";

/**
 * THE OPPONENT'S "OFF" IS A STUDY (OFF1, v1.302.0; the owner's U218 b, 25 Nov 2026: "Two choices: Normal · Off (new)").
 * It used to be a weaker opponent (skill 0: moves still missed and the opponent's turn ran after every miss). With the stored value
 * `difficulty` "off" (the same key and value, nothing migrated), a roll is a study (`_studyRoll`, app.src.jsx):
 *  1. every move the player picks lands at its own success destination, with no dice, and the opponent never takes a turn;
 *     there is no move budget; no Win % anywhere (card, status line, the state's own; the win bar is retired, WINBAR3) and no
 *     threats row; nothing in Last rolls and no challenge progress from the roll, while the hand read still counts;
 *  2. a finish lands, its card stays, the banner says "You finish with X", and the roll ends quietly: no verdict, no
 *     countdown, no restart, one New roll press in the hand's place (a fold claim at 390x631, by touch);
 *  3. a roll staged from the map is a study too (rollFromPosition's latch);
 *  4. a belt test plays the opponent at a sampled skill whatever the setting (it ran at skill 0 under "off" before);
 *  5. Settings' "Opponent" row is two choice cards, Normal (Recommended) and Off, each writing `difficulty` and nothing else.
 * Every miss is RIGGED to happen (`resolve` 0.999, above any move's chance): the Normal control proves the rig bites, so a
 * study that rolled dice would miss here, deterministically (§6.3: rig every draw that could decide the branch).
 * Presses are a real mouse (`clickByMouse`) at 1440x900 and a touch tap at a measured, owned point at 390x631.
 * NOT covered here: the harness serves `{}` for dossiers, so no film strip (the film's Win % row is the app's own branch, read
 * in the report's pictures on a real server); what Normal does draw for draw is the seeded proof in reports/oppoff.md.
 * MUTANTS (OFF1, each alone on a clean tree, against a green control): "commit" dropped from NG_STUDY_UNCOUNTED (a study's
 * move completes "Execute a move") -> "a new guest's first study move" red (OFF1-R2); `tensionSweep`'s study branch removed (a move rolls
 * dice in Off) -> "every move lands" red; rollFromPosition's latch set to false (a staged roll plays the opponent) -> "a roll
 * staged from the map" red; the belt-test exemption removed from that latch (a capstone at skill 0) -> "a belt test" red.
 * OFF5 (14 Dec 2026, the rules OFF1's reader left unpinned; spec only). Each claim has a Normal control in this file, and each named
 * mutant was applied alone to a scratch copy of app.src.jsx (never committed), the bundle rebuilt, against a green baseline:
 *  6. an escape picked in a defender's seat staged from the map lands at its own landing, with no `escape` draw and no tap-out
 *     (`enterDefense`'s pick). The control: the same seat and rig in Normal tap out. MUTANT the study's term removed
 *     (`if (this.rng("escape") < chance)`) -> "the escape landed" red at 1440 and 390;
 *  7. a study's moves write nothing to the weak-spots ledger (`_noteFlow`, whose one caller is `resolve`). The control: one Normal
 *     move writes one row. MUTANTS `_studyLand` calling `_noteFlow(act, true)`, and a study routed through `resolve(opt, true)` ->
 *     both "the ledger is as it was" red. A move is read from a position: `_noteFlow` skips other seats, so the first form of this
 *     test (a submission's entry and finish) let the first mutant SURVIVE;
 *  8. at the moment the Off test reads no Win % anywhere, Normal's cards carry theirs and the state gets its own (1440 and 390). Until
 *     WINBAR3 (v1.415.0) this read the win bar away in Off and shown in Normal; the bar is retired, so test 2 reads the state's own
 *     Win % blank ("—", `currentWinView`, what the film's seat row prints) and this control reads it worked out. MUTANTS (v1.415.0):
 *     a study that publishes the state's Win % -> test 2's "the state's own Win % is blank" red; Normal's state never published
 *     (`currentWinView` blank for a roll) -> "the state gets its Win %" red (both run on v1.415.0 at 1440, winbar3-off-view-published
 *     and winbar3-normal-view-unpublished, each killed at its claim). REMOVED with the bar: test 2's "the win bar is
 *     away", this control's "the win bar is not away" and "and it shows, unless its own 3 s faded it", and the two mutants that
 *     killed them (the bar away in every mode; `_paintWinThermometer` returning). "There is no bar" in Off is winbar-retired.spec.ts's.
 *     ONE SETTLE SIGNAL FOR BOTH MODES (WINBAR-F, v1.416.1; the independent reader of PR #576, finding 6). Test 2 read the state's
 *     Win % once, 200 ms after landing, where this control polls for up to 30 s, so a study that published a number late passed. Off
 *     now waits as long as Normal needs: with the study landed, a Normal page boots, lands on the same place and gets its numbers
 *     (`normalNumbers`, this control's own wait), and only then is Off read, so a solve asked for at its landing has long returned.
 *     (Its mutant, a study that publishes a solve's number seconds later, went with the solver: the hand comes with its numbers.)
 * The drawer's roll count (a closed study is never counted) is tests/study_uncounted.test.mjs's test 4, a unit.
 * NOT PINNED, a finding (reports/escapekey.md, OFF5): a study can earn the coin Tap and Carry On after a lost Normal roll (the
 * engine pays it on the next `roll_staged`, a beat a study counts). No test pins that fault; the fix is the owner's call.
 * THE FOLD AT 390x631, READ BY A RETRYING POLL (PR #532, 15 Dec 2026, the orchestrator's ruling; spec only). Test 1's fold check
 * read the move %'s box once; `paintChoiceValues` replaces that node at every paint, so the read could land on a detached node
 * (null: 8 in 105 locally, 1 in 43 on CI). The poll retries a null read only, and the bound is unchanged. MUTANTS
 * (tests/artifacts/neural_app_mutants.mjs, on the served neural.js, against a green baseline): off-fold-odds-below (the move %
 * 700 px down) -> "the move % is on screen" red, on the one-shot form and on the poll alike; off-fold-odds-unlaid (the move %
 * never laid out) -> the poll's "the move % has a box" red. The fixed test x60 at 390x631: 60 passed.
 */

const CURRICULUM = JSON.parse(readFileSync(resolve(__dirname, "../../source/public/static/neural/curriculum.json"), "utf8"));
const WHITE = CURRICULUM.belts[0];
const OFF = { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } };
const W = (page: Page) => page.evaluate.bind(page);
const OPPONENT_BEATS = ["impact_fail", "opponent_move", "opponent_attack", "defend_start", "caught", "sweep_start"];

/** Press as a player does: the real mouse, or a touch tap at the control's measured centre, which must be its own. */
async function press(page: Page, j: ReturnType<typeof journey>, sel: string, touch: boolean, what: string) {
  await j.openingBoardIn();   // a page's opening keeps its board out of reach until it is whole
  await page.locator(sel).first().scrollIntoViewIfNeeded();
  if (!touch) return j.clickByMouse(sel, what);
  const b = (await page.locator(sel).first().boundingBox())!;
  const vp = page.viewportSize()!;
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  expect(x >= 0 && x <= vp.width && y >= 0 && y <= vp.height, `${what}: its centre is on screen (${x.toFixed(0)}, ${y.toFixed(0)})`).toBe(true);
  const own = await page.evaluate(([px, py, s]) => {
    const e = document.elementFromPoint(px as number, py as number), t = document.querySelector(s as string);
    return !!e && !!t && (e === t || t.contains(e));
  }, [x, y, sel] as [number, number, string]);
  expect(own, `${what}: the control owns its centre`).toBe(true);
  await page.touchscreen.tap(x, y);
}

/** The first dealt move of a kind (a transition, or a submission's entry), by its title, with where its success rows go. */
const dealt = (page: Page, kind: "transitions" | "submissions") => page.evaluate((k) => {
  const a = (window as any).__neural;
  const opt = (a._optList || []).find((o: any) => o.node.ty === k && o.action !== "finish");
  if (!opt) return null;
  const act = a._actOf(opt);
  const to = ((act.cal && act.cal.outcomes) || []).filter((o: any) => o.result === "success" && o.to !== "game-over")
    .map((o: any) => { const r = a.resolveOutcomeTo(o.to); return r.idx >= 0 ? a.siteIdOf(a.nodes[a.canonicalState(r.idx, r.role || a.playerRole)].id) : null; });
  return { t: opt.node.t, to };
}, kind);

/** NORMAL'S NUMBERS ARE IN: every own card carries its Win %, and the state has its own. The one settle signal of rule 3, for the
 *  Normal control and for the Off read alike. (Off has no signal of its own: it asks for no solve, and nothing in the app tells
 *  "not asked yet" from "never asks". Normal's solve took 6.6 s from the landing here.) */
async function normalNumbers(page: Page, j: ReturnType<typeof journey>) {
  const read = () => page.evaluate(() => ({ wins: [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')].map((c) => (c.querySelector("[data-choice-win]")?.textContent || "").trim()),
    view: String((window as any).__neural.currentWinView().text) }));
  await expect.poll(async () => { await j.advance(500); const r = await read(); return r.wins.length > 3 && r.wins.every((x) => /^\d+$/.test(x)); },
    { message: "Normal's cards carry their Win %", timeout: 30000 }).toBe(true);
  await expect.poll(async () => { await j.advance(100); return (await read()).view; }, { message: "the state gets its Win %", timeout: 30000 }).toMatch(/^\d+%$/);
}

const beatsSince = (page: Page, n: number) => page.evaluate((k) => ((window as any).__neural.beats || []).slice(k).map((b: any) => b.beat), n);
const beatCount = (page: Page) => page.evaluate(() => ((window as any).__neural.beats || []).length);

// OFF5: a defender's seat, staged from the map as a player stages one (`stageRollAt`, the map's own entry), in a submission whose
// escapes all land outside a submission. Returns what the seat dealt, read from the app (`_optList`, `choiceLabel`, and the landing
// the pick itself computes, `canonicalState(res, destinationRole)`), never recomputed here.
const SUB = "Loop Choke from Half Guard";
async function defenderSeat(page: Page, j: ReturnType<typeof journey>) {
  await W(page)((t) => {
    const a = (window as any).__neural, i = a.nodes.findIndex((n: any) => n.ty === "submissions" && n.t === t);
    if (i < 0) throw new Error("not on the wire: " + t);
    const fr = String(a.nodes[i].fromRole || "").toLowerCase();
    a.stageRollAt(i, fr === "top" ? "bottom" : "top");
  }, SUB);
  for (let i = 0; i < 12 && !(await W(page)(() => (window as any).__neural._defendSub != null)); i++) await j.advance(1000);
  return W(page)(() => {
    const a = (window as any).__neural, list = a._optList || [];
    const out = list.map((o: any) => ({ o, at: a.canonicalState(o.res, o.destinationRole) })).find((x: any) => !a.submissionNode(a.nodes[x.at]));
    return { study: a._studyRoll, sub: a._defendSub != null ? a.nodes[a._defendSub].t : null, n: list.length,
      escapes: list.length > 0 && list.every((o: any) => o.action === "escape"), label: out ? a.choiceLabel(out.o) : null, landed: out ? out.at : null };
  });
}
// an escape card's own press, by its execute button's name (the four escapes share their card's data-tech, the submission's name).
// The button's label is the name, a period, then the card's figures (painted later), so the name is matched as that prefix.
const escapeSel = (label: string) => `[data-choice-action="escape"] [data-choice-execute][aria-label^="${label.replace(/"/g, '\\"')}."] .ng-choice-title-button`;
async function pressEscape(page: Page, j: ReturnType<typeof journey>, label: string, touch: boolean) {
  await expect(page.locator(escapeSel(label)), `premise: one escape card is named ${label}`).toHaveCount(1);
  // `defenderSeat` stops at the deal, and the page keeps a new hand hidden while the seat's article file comes (0.8 s at most): on a busy
  // machine the press met the map (v1.436.4; with that file 0.7 s late, 4 of 4).
  await handShown(page, "Escape: " + label);
  await press(page, j, escapeSel(label), touch, "Escape: " + label);
}
const flowRead = (page: Page) => page.evaluate(() => { const a = (window as any).__neural; return { ver: a._flowVer || 0, flow: JSON.stringify(a.flow || {}) }; });

for (const [w, h, touch] of [[1440, 900, false], [390, 631, true]] as [number, number, boolean][])
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });

    test(`at ${w}x${h}: Normal control: the rigged miss hands the opponent a turn`, async ({ page }) => {
      const j = journey(page);
      await j.boot("/");
      await j.land("Mount Top");
      const move = (await dealt(page, "transitions"))!;
      expect(move, "a transition is dealt at Mount, top").not.toBeNull();
      await j.rig("resolve", [0.999]);
      const n = await beatCount(page);
      await press(page, j, `[data-tech="${move.t}"] .ng-choice-title-button`, touch, "Choose " + move.t);
      await j.advanceUntil("opponent_move", 16000).catch(() => j.advanceUntil("opponent_attack", 8000));
      const seen = await beatsSince(page, n);
      expect(seen, "the move missed").toContain("impact_fail");
      expect(seen.some((b) => b === "opponent_move" || b === "opponent_attack"), "and the opponent took a turn").toBe(true);
      expect(await W(page)(() => (window as any).__neural._studyRoll), "a Normal roll is not a study").toBe(false);
    });

    test(`at ${w}x${h}: Off: every move lands, the opponent never moves, no Win % or threats, nothing counted, no budget`, async ({ page, browser }) => {
      const j = journey(page);
      await j.boot("/", { initialState: OFF, keepTutorial: true });
      await j.land("Mount Top");
      const s0 = await W(page)(() => { const a = (window as any).__neural; return { study: a._studyRoll, ai: a.aiSkill }; });
      expect(s0, "the stored 'off' plays the new Off: a study, with no opponent skill").toEqual({ study: true, ai: 0 });
      // the hand: its move % and no Win % anywhere (no card's, not the state's own), no threats row, the value line empty
      await expect(page.locator('[data-choice-group="you"] [data-tech]').first(), "a hand is dealt").toBeVisible();
      await expect(page.locator('[data-choice-group="opponent"]'), "no threats row").toHaveCount(0);
      await expect(page.locator("[data-choice-win]"), "no Win % on any card").toHaveCount(0);
      // every card prints a number: a move its own odds, an entry ("Works") its finish's own chance (on Normal that one waits
      // for the solve and reads "—" until then; a study asks no solve)
      const odds = await page.locator('[data-choice-group="you"] .ngodds').allTextContents();
      expect(odds.length, "the hand's cards").toBeGreaterThan(3);
      expect(odds.filter((t) => !/^(\d+|<1|>99)$/.test(t)), "every card keeps its own %").toEqual([]);
      await expect(page.locator("[data-choice-value-status]"), "the value line says nothing").toHaveText("");
      // ...and once Normal's numbers are in, on a page of its own that landed on the same place after this one did: the signal the
      // Normal control below waits on (WAS one read 200 ms after landing, which a number published late passed)
      const beside = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      const other = await beside.newPage(), k = journey(other);
      await k.boot("/");
      await k.land("Mount Top");
      expect(await W(other)(() => (window as any).__neural._studyRoll), "premise: the page beside it plays Normal").toBe(false);
      await normalNumbers(other, k);
      await beside.close();
      await j.advance(500);
      expect(await W(page)(() => String((window as any).__neural.currentWinView().text)), "the state's own Win % is blank (what the film's seat row prints), Normal's being in").toBe("—");
      await expect(page.locator("[data-choice-win]"), "and still no Win % on any card").toHaveCount(0);
      await expect(page.locator("[data-choice-value-status]"), "and still nothing on the value line").toHaveText("");
      // FOLD (390x631): the first card's move % is on screen, under the fold line. READ BY A RETRYING POLL (PR #532, 15 Dec 2026):
      // `paintChoiceValues` rewrites each card's stats by innerHTML (app.src.jsx), so the `.ngodds` label is a new node at every
      // paint, with the same text, and a one-shot `boundingBox()` that resolved the old node measured a detached one: null, and
      // `r.y` threw (shard 3 of 388360ff5; locally 8 in 105 at 390x631, none at 4x CPU, dev's own bundle and the pre-belt one alike).
      // The poll retries a null read only; the first real box is held to the same bound as before. A label that never lays out
      // still fails, at the poll (MUTANTS off-fold-odds-below and off-fold-odds-unlaid, tests/artifacts/neural_app_mutants.mjs).
      if (touch) {
        const odds = page.locator('[data-choice-group="you"] .ngodds').first();
        const seen: { r: { x: number; y: number; width: number; height: number } | null } = { r: null };
        await expect.poll(async () => (seen.r = await odds.boundingBox()) !== null,
          { message: "the move % has a box (a paint replaces its node: a null read is read again)", timeout: 5000 }).toBe(true);
        const r = seen.r!;
        expect(r.y + r.height <= h && r.y >= 0, `the move % is on screen at ${w}x${h} (${r.y.toFixed(0)}..${(r.y + r.height).toFixed(0)})`).toBe(true);
      }
      // a budget of two, then three moves, each rigged to miss: every one lands at one of its own success places
      await W(page)(() => { (window as any).__neural.maxMoves = 2; });
      const start = await beatCount(page);
      for (let i = 0; i < 3; i++) {
        const move = (await dealt(page, "transitions"))!;
        expect(move && move.to.length, `move ${i + 1}: a transition with a success place is dealt`).toBeTruthy();
        await j.rig("resolve", [0.999]);
        await j.rig("outcome", [0.999]);
        const n = await beatCount(page);
        await press(page, j, `[data-tech="${move.t}"] .ng-choice-title-button`, touch, "Choose " + move.t);
        await j.nextHand(20000);
        const seen = await beatsSince(page, n);
        expect(seen.filter((b) => OPPONENT_BEATS.includes(b)), `move ${i + 1} (${move.t}): no dice, no miss, no opponent`).toEqual([]);
        expect(seen, `move ${i + 1}: it lands`).toContain("study_land");
        const at = await W(page)(() => { const a = (window as any).__neural; return a.siteIdOf(a.nodes[a.currentPos].id); });
        expect(move.to, `move ${i + 1}: ${move.t} lands at one of its success places (at ${at})`).toContain(at);
        const left = await W(page)(() => ((window as any).__neural._rig || {}).resolve?.length || 0);
        expect(left, `move ${i + 1}: the rigged dice were never drawn`).toBeGreaterThan(0);
      }
      const seen = await beatsSince(page, start);
      expect(seen, "no budget: three moves on a budget of two, and the roll goes on").not.toContain("roll_end");
      // nothing counted: no Last rolls entry, no roll challenge; the hand read counts as ever
      const counted = await W(page)(() => {
        const a = (window as any).__neural, box = document.createElement("div");
        a.renderRollHistory(box);
        const c = a.challenges || {};
        return { past: (a._pastRolls || []).length, empty: !!box.querySelector("[data-hist-empty]"), commit: !!c["white.commit"]?.done,
          win1: !!c["white.win1"]?.done, read: !!c["white.coach1"]?.done };
      });
      expect(counted, "Last rolls holds nothing; no roll challenge ticked; reading the hand did").toEqual({ past: 0, empty: true, commit: false, win1: false, read: true });
      // OFF1-R1: and the day's rolls do not count the study running now. Until v1.401.0 read off the badge's "Today: … rolls"
      // (`[data-badge-today]`, "· 0 rolls"), which left with the lab's two-tier foot (#10); now off the day's kept count
      // (`rollDays`, the save offer's), which a study never reaches
      const rolls = await W(page)(() => { const a = (window as any).__neural; return (a._rollDays || {})[a._dayKey()] || 0; });
      expect(rolls, "the day's rolls count no study").toBe(0);
    });

    test(`at ${w}x${h}: Off: a finish lands, its card stays, and the roll ends quietly with New roll`, async ({ page }) => {
      const j = journey(page);
      await j.boot("/", { initialState: OFF });
      await j.land("Mount Top");
      const sub = (await dealt(page, "submissions"))!;
      expect(sub, "a submission is dealt at Mount, top").not.toBeNull();
      await j.rig("resolve", [0.999, 0.999]);
      await press(page, j, `[data-tech="${sub.t}"] .ng-choice-title-button`, touch, "Enter " + sub.t);
      await j.nextHand(20000);   // standing in the submission: its one Finish
      const n = await beatCount(page);
      await press(page, j, `[data-choice-action="finish"] .ng-choice-title-button`, touch, "Finish " + sub.t);
      await j.advanceUntil("study_finish", 16000);
      await j.advance(10000);   // a verdict's hold, a countdown and a restart would all have run by now
      const seen = await beatsSince(page, n);
      for (const b of ["roll_end", "finish", "victory_cascade", "ladder_up", "roll_archived", ...OPPONENT_BEATS])
        expect(seen, `no ${b} in a study's finish`).not.toContain(b);
      expect(seen.filter((b) => b === "land" || b === "options_dealt"), "no new roll began").toEqual([]);
      const st = await W(page)(() => { const a = (window as any).__neural; return { out: a._lastOutcome, at: a.nodes[a.focusIdx]?.t, past: (a._pastRolls || []).length }; });
      expect(st, "the study is over, on the submission, filed nowhere").toEqual({ out: "study", at: sub.t, past: 0 });
      expect(await page.evaluate(() => (window as any).__neural.evKickerRef.current?.textContent), "the banner").toBe("You finish with");
      await expect(page.locator(".ng-landcard").first(), "its card stays").toBeVisible();
      const nr = page.locator("[data-study-new-roll]");
      await expect(nr, "one New roll press").toHaveCount(1);
      await expect(nr).toBeVisible();
      expect(await page.evaluate(() => { const x = (window as any).__neural._handCloseEl; return !x || getComputedStyle(x).visibility === "hidden"; }), "no hand ✕ beside it: there is no hand to put away").toBe(true);
      // OFF1-R1: it wears the app's own type (an invalid `font` shorthand fell back to the button default), and putting the
      // hand away never takes it: it is the only way on
      expect(await page.evaluate(() => { const b = document.querySelector("[data-study-new-roll]")!; return [getComputedStyle(b).fontFamily === getComputedStyle(b.parentElement!).fontFamily, getComputedStyle(b).fontWeight]; }), "New roll's type").toEqual([true, "600"]);
      await W(page)(() => (window as any).__neural.setLayer("hand", false, "settings"));
      await j.advance(200);
      await expect(nr, "with the hand put away, New roll stays").toBeVisible();
      await W(page)(() => (window as any).__neural.setLayer("hand", true, "settings"));
      await j.advance(200);
      // FOLD: New roll is wholly on screen and owns its centre, at 390x631 by touch (press() measures both)
      const r = (await nr.boundingBox())!;
      expect(r.y >= 0 && r.y + r.height <= h && r.x >= 0 && r.x + r.width <= w, `New roll is wholly on screen at ${w}x${h}`).toBe(true);
      const m = await beatCount(page);
      await press(page, j, "[data-study-new-roll]", touch, "New roll");
      await j.nextHand(30000);
      const after = await page.evaluate((k) => ((window as any).__neural.beats || []).slice(k), m);
      const closed = after.find((b: any) => b.beat === "roll_discarded");
      expect(closed && closed.study, "New roll closes the study, filed nowhere").toBe(true);
      expect(await W(page)(() => { const a = (window as any).__neural; return [a._studyRoll, (a._pastRolls || []).length]; }), "the next roll is a study too").toEqual([true, 0]);
    });

    test(`at ${w}x${h}: Off: a roll staged from the map is a study too`, async ({ page }) => {
      const j = journey(page);
      await j.boot("/", { initialState: OFF });
      await j.land("Mount Top");
      await W(page)(() => {
        const a = (window as any).__neural, at = a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === "Side Control Top" && n.role === "top");
        a.stageRollAt(at, "top");
      });
      await j.nextHand(20000).catch(() => null);
      const s = await W(page)(() => { const a = (window as any).__neural; return { study: a._studyRoll, ai: a.aiSkill, staged: a.paused }; });
      const move = (await dealt(page, "transitions"))!;
      await j.rig("resolve", [0.999]);
      const n = await beatCount(page);
      await press(page, j, `[data-tech="${move.t}"] .ng-choice-title-button`, touch, "Choose " + move.t);
      await j.nextHand(20000);
      const seen = await beatsSince(page, n);
      expect(seen.filter((b) => OPPONENT_BEATS.includes(b)), `the staged roll's move (${move.t}): no dice, no opponent`).toEqual([]);
      expect(seen).toContain("study_land");
      expect([s.study, s.ai], "a staged roll in Off is a study").toEqual([true, 0]);
    });

    // OFF5 rule 1 (app.src.jsx `enterDefense`'s pick: `if (this._studyRoll || this.rng("escape") < chance)`). The escape is rigged
    // to fail (0.999, above any escape's chance): the Normal control below taps out on it, so a study that drew would tap out here.
    test(`at ${w}x${h}: OFF5: Off: an escape picked in a defender's seat staged from the map lands, with no dice and no tap-out`, async ({ page }) => {
      const j = journey(page);
      await j.boot("/", { initialState: OFF });
      await j.land("Mount Top");
      const s = await defenderSeat(page, j);
      expect({ study: s.study, sub: s.sub, escapes: s.escapes }, "premise: a study, in the submission's defense, its escapes dealt").toEqual({ study: true, sub: SUB, escapes: true });
      expect(s.label, "premise: an escape that lands outside a submission").not.toBeNull();
      await j.rig("escape", [0.999]);
      const n = await beatCount(page);
      await pressEscape(page, j, s.label!, touch);
      await j.nextHand(20000);
      const seen = await beatsSince(page, n);
      expect(seen, "the escape landed").toContain("escape");
      for (const b of ["roll_end", "defeat_drain", "ladder_down", "roll_archived", ...OPPONENT_BEATS]) expect(seen, `no ${b}: no tap-out, no opponent`).not.toContain(b);
      const st = await W(page)(() => { const a = (window as any).__neural; return { at: a.currentPos, study: a._studyRoll, defending: a._defendSub != null, left: ((a._rig || {}).escape || []).length }; });
      expect(st, "on the escape's own landing, still the same study, out of the defense, and the rigged dice never drawn").toEqual({ at: s.landed, study: true, defending: false, left: 1 });
    });
  });

// OFF5 rule 3: the Off test above reads no Win % anywhere at this moment (landed, then `normalNumbers` on a Normal page beside it);
// here Normal, by the same wait and at the same sizes, has a Win % on every own card and the state's own worked out
// (`currentWinView`), so that blank is the study's. (Until WINBAR3 this control read the win bar shown where
// Off had it away, at 1440 only: at 390x631 WINBAR1 had Normal's bar away too, under the phone's column.)
for (const [w, h] of [[1440, 900], [390, 631]] as [number, number][]) {
  test(`OFF5: Normal control: at the moment Off shows no Win %, Normal's cards carry theirs and the state gets its own (${w}x${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    expect(await W(page)(() => (window as any).__neural._studyRoll), "premise: a Normal roll").toBe(false);
    await j.advance(200);
    await normalNumbers(page, j);
  });
}

// OFF5 rule 1's control: the same seat and the same rigged escape in Normal tap out, so the rig bites.
test("OFF5: Normal control: in a defender's seat staged from the map, the rigged escape taps out", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const s = await defenderSeat(page, j);
  expect({ study: s.study, sub: s.sub, escapes: s.escapes }, "premise: a Normal roll, in the submission's defense").toEqual({ study: false, sub: SUB, escapes: true });
  await j.rig("escape", [0.999]);
  const n = await beatCount(page);
  await pressEscape(page, j, s.label!, false);
  await j.advanceUntil("roll_end", 16000);
  const ends = await page.evaluate((k) => ((window as any).__neural.beats || []).slice(k).filter((b: any) => b.beat === "roll_end").map((b: any) => b.outcome), n);
  expect(ends, "tapped: the roll is lost").toEqual(["lose"]);
  expect(await beatsSince(page, n), "no escape").not.toContain("escape");
});

// OFF5 rule 2: nothing reaches the weak-spots ledger in a study. Its one writer is `resolve` (app.src.jsx `_noteFlow`, called from
// `resolve` only); a study's moves and its finish go through `_studyLand` instead, which never calls it. `_noteFlow` itself skips a
// seat that is not a position (a submission's finish writes nothing in either mode), so the claim is read on moves made from a
// position. The control: one Normal move from Mount writes one row.
test("OFF5: Normal control: a move rolled in Normal writes its exchange to the weak-spots ledger", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const move = (await dealt(page, "transitions"))!;
  expect(move, "premise: a transition is dealt at Mount, top").not.toBeNull();
  const f0 = await flowRead(page);
  await j.rig("resolve", [0.001]);
  await j.rig("outcome", [0.001]);
  await press(page, j, `[data-tech="${move.t}"] .ng-choice-title-button`, false, "Choose " + move.t);
  await j.nextHand(20000);
  const f1 = await flowRead(page);
  expect(f1.ver - f0.ver, "one exchange, one ledger write").toBe(1);
  expect(f1.flow, "the ledger changed").not.toBe(f0.flow);
});

test("OFF5: Off: a study's moves write nothing to the weak-spots ledger", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const j = journey(page);
  await j.boot("/", { initialState: OFF });
  await j.land("Mount Top");
  const f0 = await flowRead(page);
  // two moves from a position (the ledger keeps a row per position and move: `_noteFlow` skips any other seat), each rigged to
  // miss, as the Normal control above would write
  const start = await beatCount(page);
  for (let i = 0; i < 2; i++) {
    const move = (await dealt(page, "transitions"))!;
    expect(move, `premise: move ${i + 1}, a transition is dealt`).not.toBeNull();
    expect(await W(page)(() => { const a = (window as any).__neural; return a.nodes[a.currentPos]?.ty; }), `premise: move ${i + 1} is made from a position`).toBe("positions");
    await j.rig("resolve", [0.999]);
    await j.rig("outcome", [0.999]);
    await press(page, j, `[data-tech="${move.t}"] .ng-choice-title-button`, false, "Choose " + move.t);
    await j.nextHand(20000);
  }
  expect(await flowRead(page), "the ledger is as it was").toEqual(f0);
  expect((await beatsSince(page, start)).filter((b) => b === "study_land"), "and both moves were the study's landings").toHaveLength(2);
});

test("Off: a belt test plays the opponent at a sampled skill, whatever the setting", async ({ page }) => {
  const prep: Record<string, number> = {}, units: Record<string, any> = {};
  for (const unit of WHITE.units) { units[`${WHITE.id}/${unit.id}`] = { checkpoint: true, t: 1 }; for (const l of unit.lessons) prep[l.deckKey] = 3; }
  const j = journey(page);
  await j.boot("/", { initialState: { v: 2, prep, rec: { ...prep }, stage: {}, units, belts: { won: {}, held: { id: WHITE.id, t: 1 }, gf: 1 },
    tut: { done: {} }, challenges: {}, badges: {}, coins: {}, days: {}, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 }, updatedAt: 1 } });
  await j.land("Mount Top");
  expect(await W(page)(() => (window as any).__neural._studyRoll), "premise: the ordinary roll is a study").toBe(true);
  await page.evaluate((id) => { (window as any).__neural.settings.challengeSelectedTrack = id; }, WHITE.id);
  await j.openCorridor();
  await page.locator(`.ng-track-card[data-track="${WHITE.id}"]`).click();
  await j.rig("ai-skill", [0.5]);
  await press(page, j, `[data-capstone="${WHITE.id}"] button`, false, "Start the White capstone");
  await expect.poll(() => W(page)(() => !!(window as any).__neural._beltTest), { message: "the capstone runs" }).toBe(true);
  const s = await W(page)(() => { const a = (window as any).__neural; return { study: a._studyRoll, ai: a.aiSkill }; });
  expect(s.study, "a belt test is never a study").toBe(false);
  expect(s.ai, "and its opponent has a sampled skill, never 0").toBeCloseTo(0.06 + 0.5 * 0.14, 6);
});

for (const [w, h, touch] of [[1074, 796, false], [390, 631, true]] as [number, number, boolean][])
  test.describe(`settings ${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    test(`at ${w}x${h}: Settings' Opponent row: two choice cards, each writing difficulty and nothing else`, async ({ page }) => {
      const j = journey(page);
      await j.boot("/");
      await page.evaluate(() => (window as any).__neural.openSettings("rolling"));
      const row = page.locator("[data-settings-opponent]");
      await expect(row, "the row is drawn once").toHaveCount(1);
      await j.settingsAtRest();
      await expect(row.locator("[data-opponent-pick] [data-choice-name]"), "two choices, Normal first").toHaveText(["Normal", "Off"]);
      await expect(row.locator('[data-opponent-pick="normal"] .ng-set-tag'), "Normal is recommended").toHaveText("Recommended");
      await expect(row, "nothing stored: Normal").toHaveAttribute("data-settings-opponent", "normal");
      await expect(row.locator('[data-opponent-pick="normal"]')).toHaveAttribute("aria-checked", "true");
      for (const v of ["off", "normal", "off"]) {
        const before = await W(page)(() => ({ ...((window as any).__neural._settingsAt || {}) }));
        const sel = `[data-opponent-pick="${v}"]`;
        for (let i = 0; i < 30; i++) {
          await j.scrollSettled(sel);
          const r = await page.locator(sel).boundingBox(), p = (await page.locator('[role="tabpanel"]').boundingBox())!;
          if (r && r.y >= p.y && r.y + r.height <= p.y + p.height) break;
          await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
          await page.mouse.wheel(0, r && r.y < p.y ? -160 : 160);
        }
        await press(page, j, sel, touch, `Opponent: ${v}`);
        await expect.poll(() => W(page)(() => (window as any).__neural.get("difficulty", "normal")), { message: `pressed ${v}` }).toBe(v);
        await expect(page.locator("[data-settings-opponent]")).toHaveAttribute("data-settings-opponent", v);
        await expect(page.locator(`[data-opponent-pick="${v}"]`)).toHaveAttribute("aria-checked", "true");
        const after = await W(page)(() => ({ ...((window as any).__neural._settingsAt || {}) }));
        const written = Object.keys(after).filter((k) => after[k] !== before[k]);
        expect(written, `pressed ${v}: only difficulty is written`).toEqual(["difficulty"]);
      }
    });
  });

// OFF1-R2 (the orchestrator's press on b527e314d, 390x631, touch: a NEW guest, Off picked in Settings, a reload, a tap on Kimura
// from Mount; after the tap: engaged, land_q_ignored, commit, land, options_dealt, challenge_completed, tut_step, ...). The
// journeys above start from a seeded state; this one is a guest with nothing stored, through the real press and a reload.
test.describe("new guest 390x631", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true });
  test("a new guest's first study move completes no roll step: what it completes is a study step, named", async ({ page }) => {
    const j = journey(page);
    await j.boot("/Positions/Mount/Top", { keepTutorial: true });
    await page.evaluate(() => (window as any).__neural.openSettings("rolling"));
    await j.settingsAtRest();
    const sel = '[data-opponent-pick="off"]';
    for (let i = 0; i < 30; i++) {
      await j.scrollSettled(sel);
      const r = await page.locator(sel).boundingBox(), p = (await page.locator('[role="tabpanel"]').boundingBox())!;
      if (r && r.y >= p.y && r.y + r.height <= p.y + p.height) break;
      await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
      await page.mouse.wheel(0, r && r.y < p.y ? -160 : 160);
    }
    await press(page, j, sel, true, "Opponent: Off");
    await expect.poll(() => W(page)(() => (window as any).__neural.get("difficulty", "normal"))).toBe("off");
    await j.boot("/Positions/Mount/Top", { preserveStorage: true, keepTutorial: true });   // the reload
    for (let i = 0; i < 40; i++) {
      if (await W(page)(() => { const a = (window as any).__neural; return !!(a._optList || []).find((o: any) => o.node.t === "Kimura from Mount") && !a._execution; })) break;
      await j.advance(500);
    }
    const n = await beatCount(page);
    const before = await W(page)(() => { const a = (window as any).__neural; return { study: a._studyRoll, done: Object.keys(a.challenges || {}).filter((k) => a.challenges[k].done).sort() }; });
    await press(page, j, '[data-tech="Kimura from Mount"] .ng-choice-title-button', true, "Kimura from Mount");
    await j.advanceUntil("options_dealt", 16000);
    await j.advance(1500);
    const after = await page.evaluate((k) => { const a = (window as any).__neural; return { beats: (a.beats || []).slice(k).map((b: any) => ({ beat: b.beat, id: b.id })), done: Object.keys(a.challenges || {}).filter((x) => a.challenges[x].done).sort() }; }, n);
    expect(before.study, "the reloaded roll (a page arrival) is a study").toBe(true);
    // The tap played a move (its `commit` beat fired), and the one challenge it completed is a STUDY step: "Read your hand"
    // (white.coach1, tutorial step coach1), from `options_dealt`, the hand dealt after the move. A page arrival's own hand
    // emits no `options_dealt` (the reader's arrival holds it), which is why a new guest meets this step on the first move.
    const beats = after.beats.map((b: any) => b.beat);
    expect(beats, "the tap played a move").toContain("commit");
    const completed = after.beats.filter((b: any) => b.beat === "challenge_completed").map((b: any) => b.id);
    expect(completed, "the one challenge the first move completed").toEqual(["white.coach1"]);
    const at = beats.indexOf("challenge_completed");
    expect(beats.slice(0, at).filter((b: string) => b !== "tut_step").pop(), "and the beat that completed it").toBe("options_dealt");
    expect(after.beats.filter((b: any) => b.beat === "tut_step").map((b: any) => b.id), "the tutorial step it ticked").toEqual(["coach1"]);
    // no roll step, before the tap or after it
    for (const id of ["white.commit", "white.sweep", "white.win1", "white.defend", "white.escape", "white.roll"])
      expect(after.done, `${id} (a roll step) is not done in a study`).not.toContain(id);
  });
});
