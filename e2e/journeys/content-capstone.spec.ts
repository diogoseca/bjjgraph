import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { journey } from "../dsl";

const CURRICULUM = JSON.parse(
  readFileSync(
    resolve(__dirname, "../../source/public/static/neural/curriculum.json"),
    "utf8",
  ),
);
const WHITE = CURRICULUM.belts[0];
const BLUE = CURRICULUM.belts[1];

function capstoneReadyBlob(track = WHITE) {
  const prep: Record<string, number> = {};
  const units: Record<string, any> = {};
  for (const unit of track.units) {
    units[`${track.id}/${unit.id}`] = { checkpoint: true, t: 1 };
    for (const lesson of unit.lessons) prep[lesson.deckKey] = 3;
  }
  return {
    v: 2,
    prep,
    rec: { ...prep },
    stage: {},
    units,
    belts: { won: {}, held: { id: track.id, t: 1 }, gf: 1 },
    tut: { done: {} },
    challenges: {},
    badges: {},
    coins: {},
    days: {},
    settings: {},
    settingsAt: {},
    updatedAt: 1,
  };
}

async function openTrack(page: any, trackId = WHITE.id) {
  await page.evaluate((id) => { (window as any).__neural.settings.challengeSelectedTrack = id; }, trackId);
  await journey(page).openCorridor(); // v1.287.0: the Path row left the drawer; its corridor is Master the game's, opened by its row (the DSL's one door)
  await page.locator(`.ng-track-card[data-track="${trackId}"]`).click();
}

async function awaitCapstoneHand(j: any) {
  // Arrival can now deal synchronously during the start click. Require a hand emitted
  // AFTER this capstone started; waiting for another deal would stall a ready board.
  const ready = await j.page.evaluate(() => {
    const a = (window as any).__neural;
    const start = a.beats.findLastIndex((b: any) => b.beat === "belt_test_start");
    return !!a._beltTest && start >= 0 && a.optionIdxs.length > 0 &&
      a.beats.slice(start + 1).some((b: any) => b.beat === "options_dealt");
  });
  if (ready) return j.landQuestion();
  await j.nextHand(30000);
}

async function playToTap(j: any, page: any, maxMoves = 8): Promise<boolean> {
  for (let move = 0; move < maxMoves; move += 1) {
    const submission = await page.evaluate(() => {
      const app = (window as any).__neural;
      const options = (app.optionIdxs || [])
        .map((index: number) => app.nodes[index])
        .filter((node: any) => node.ty === "submissions");
      return options.length ? options[0].t : null;
    });
    await j.rig("resolve", [0.01]);
    await j.rig("outcome", [0.01]);
    if (submission) {
      await j.pick(submission); // establish the submission state
      await j.advance(3000);
      // (a finish further off on the map is reached later: Suloev Stretch from Half Guard after more than these three seconds)
      const there = () => page.evaluate((t: string) => { const a = (window as any).__neural; return (a.optionIdxs || []).some((i: number) => a.nodes[i].t === t) }, submission);
      for (let i = 0; i < 40 && !(await there()); i += 1) await j.advance(500);
      await j.pick(submission); // its one Finish action completes the exchange
      await j.advanceUntil("roll_end", 20000);
      return true;
    }
    const transition = await page.evaluate(() => {
      const app = (window as any).__neural;
      let fallback = null;
      for (const index of app.optionIdxs || []) {
        const node = app.nodes[index];
        if (node.ty !== "transitions") continue;
        fallback ||= node.t;
        const result = app.resultPos(index, app.currentPos);
        if (
          result >= 0 &&
          app.adj[result].some(
            (candidate: number) => app.nodes[candidate].ty === "submissions",
          )
        ) {
          return node.t;
        }
      }
      return fallback;
    });
    if (!transition) return false;
    await j.pick(transition);
    await j.nextHand(30000);
  }
  return false;
}

test.describe("Content capstones", () => {
  test("capstones require their own checkpoint evidence, never a previous track", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    await openTrack(page);
    await expect(
      page.locator(`[data-capstone="${WHITE.id}"] button`),
    ).toBeDisabled();

    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await expect(
      page.locator(`[data-capstone="${WHITE.id}"] button`),
    ).toBeEnabled();

    await page.locator(`.ng-track-card[data-track="${BLUE.id}"]`).click();
    await expect(
      page.locator(`[data-capstone="${BLUE.id}"] button`),
    ).toBeDisabled();
    await expect(page.locator(".ng-challenge-lesson").first()).toBeEnabled();
  });

  test("starting a capstone uses its authored position, move budget, and vocabulary", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advanceUntil("belt_test_start", 20000);

    const state = await page.evaluate(() => {
      const app = (window as any).__neural;
      return {
        track: app._beltTest?.beltId ?? null,
        maxMoves: app.maxMoves,
        // the SITE: a seated capstone stands on the authored site's member for its role (v1.215.6)
        positionId: app.siteIdOf(app.nodes[app.currentPos]?.id),
        names: (app._beltTest?.names || []).length,
      };
    });
    expect(state.track).toBe(WHITE.id);
    expect(state.positionId).toBe(WHITE.test.startNodeId);
    expect(state.maxMoves).toBe(WHITE.test.maxMoves);
    expect(state.names).toBeGreaterThanOrEqual(5);
  });

  test("every capstone deals the hand of the seat it gives the player", async ({ page }) => {
    // THE SEAT AND THE HAND AGREE (v1.215.6, gen triage). Since v1.180.1 rollFromPosition deals
    // synchronously, and startBeltTest set `playerRole` from `startDeckKey` only AFTER it: the
    // White capstone (Mount|Bottom, "Survive and Reverse") seated the player bottom on 16 TOP
    // moves. Pinned as the invariant, for all five belts through the real button: the seat is the
    // authored role, the seated node is that role's member of the authored site, and every dealt
    // card is authored for that seat (`fromRole`) — a non-empty hand, so it can never pass vacuous.
    const ready: any = capstoneReadyBlob(CURRICULUM.belts[0]);
    for (const b of CURRICULUM.belts.slice(1)) {
      const more: any = capstoneReadyBlob(b);
      Object.assign(ready.prep, more.prep);
      Object.assign(ready.rec, more.rec);
      Object.assign(ready.units, more.units);
    }
    const j = journey(page);
    await j.boot("/", { initialState: ready });
    await j.land("Mount Top");
    const seen: string[] = [];
    for (const belt of CURRICULUM.belts) {
      const want = String(belt.test.startDeckKey.split("|")[1]).toLowerCase();
      await openTrack(page, belt.id);
      await page.locator(`[data-capstone="${belt.id}"] button`).click();
      await awaitCapstoneHand(j);
      const s = await page.evaluate(() => {
        const a = (window as any).__neural;
        const node = a.nodes[a.currentPos];
        const dealt = (a.optionIdxs || []).map((i: number) => a.nodes[i]);
        return {
          test: a._beltTest?.beltId ?? null,
          role: a.playerRole,
          site: a.siteIdOf(node.id),
          nodeRole: node.role,
          n: dealt.length,
          wrong: dealt.filter((n: any) => n.fromRole !== a.playerRole).map((n: any) => `${n.t} <${n.fromRole}>`),
        };
      });
      expect(s.test, `${belt.id}: its capstone is running`).toBe(belt.id);
      expect(s.role, `${belt.id}: seated as the authored ${belt.test.startDeckKey}`).toBe(want);
      expect(s.site, `${belt.id}: on the authored site`).toBe(belt.test.startNodeId);
      expect(s.nodeRole, `${belt.id}: on that site's ${want} member`).toBe(want);
      expect(s.n, `${belt.id}: a hand was dealt`).toBeGreaterThan(0);
      expect(s.wrong, `${belt.id}: every dealt card is authored for the ${want} seat`).toEqual([]);
      seen.push(belt.id);
      await page.evaluate(() => (window as any).__neural.resetRoll());
    }
    expect(seen.length, "all five capstones were started").toBe(CURRICULUM.belts.length);
  });

  test("resetting an active capstone cancels without recording a failed attempt", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advanceUntil("belt_test_start", 20000);
    expect(
      await page.evaluate(() => !!(window as any).__neural._beltTest),
    ).toBe(true);

    await page.evaluate(() => (window as any).__neural.resetRoll());
    await j.advance(3000);
    const state = await page.evaluate(() => {
      const app = (window as any).__neural;
      return {
        capstone: app._beltTest ?? null,
        attempts: app.belts?.attempts?.white ?? 0,
      };
    });
    expect(state.capstone).toBeNull();
    expect(state.attempts).toBe(0);
    expect((await j.beats()).map((beat: any) => beat.beat)).not.toContain(
      "belt_test_lost",
    );
  });

  // `waits`: the hand's win chances are not worked out yet, as on a slow phone (on the tests' clock they always are), and its landing runs twice
  for (const waits of [false, true]) test(`a capstone's move that lands: its next cards come with the verdict (v1.433.0), and the line is the move's${waits ? ", also when they wait for their win chances" : ""}`, async ({ page }) => {
    const j = journey(page);
    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advanceUntil("belt_test_start", 20000);
    await awaitCapstoneHand(j);
    const move = await page.evaluate(() => (window as any).__neural._optList.find((o: any) => !o.threat && o.node.ty === "transitions").node.t);
    await j.rig("resolve", [0]); await j.rig("outcome", Array(9).fill(0));
    if (waits) await page.evaluate(() => { const w = window as any, o = w.__neural._odds, { ready, finish } = o; o.ready = o.finish = () => false; w.__sum = () => { Object.assign(o, { ready, finish }); w.__neural._oddsLanding() } });
    await j.pick(move);
    const read = () => page.evaluate(() => {
      const a = (window as any).__neural, line = a.evRef.current, at = (b: string) => a.beats.filter((x: any) => x.beat === b).pop()?.t ?? null;
      return { live: !!a._beltTest, moves: a.moveCount, now: a.now, verdict: at("sweep_land"), hand: a.optionIdxs.length > 0 && !a._execution, line: line.style.opacity === "0" ? "" : line.textContent };
    });
    let s = await read();
    if (waits) {
      for (let i = 0; i < 300 && s.moves < 1; i += 1) { await j.advance(40); s = await read(); }
      await j.advance(400); s = await read();
      expect([s.moves, await page.evaluate(() => !!(window as any).__neural._oddsLanding)], "premise: the move landed, and its hand waits").toEqual([1, true]);
      await page.evaluate(() => (window as any).__sum()); s = await read();
    }
    for (let i = 0; i < 300 && !(s.moves === 1 && s.hand); i += 1) { await j.advance(40); await page.waitForTimeout(8); s = await read(); }
    expect([s.live, s.moves, s.hand], "premise: the capstone goes on, one move landed, its hand dealt").toEqual([true, 1, true]);
    expect(s.now - s.verdict, "s from the verdict to the next hand").toBeLessThan(waits ? 0.7 : 0.2);
    expect(s.line, "what the move did is said, not how many are left").toContain("Transition lands");
  });

  test("the capstone opponent only submits with the selected track vocabulary", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advanceUntil("belt_test_start", 20000);
    await awaitCapstoneHand(j);

    // Exercise the opponent chooser from a state with both permitted and excluded
    // finishes. Two arbitrary transitions can leave the opponent with no submission
    // at all, so that route never established this test's vocabulary premise.
    await j.rig("opp-finish", [0]);
    await j.rig("opp-sub-pick", [0]);
    await page.evaluate(() => {
      const a = (window as any).__neural;
      const pool = new Set(a._beltTest.names);
      const allowed = (n: any) => pool.has(a.splitName(n.t).main.toLowerCase());
      const state = a.nodes.find((n: any) => {
        if (n.ty !== "positions" || !a.rsAllows(n)) return false;
        const subs = a.optionsFor(n.idx, n.role === "top" ? "bottom" : "top")
          .map((o: any) => a.nodes[o.idx]).filter((t: any) => t.ty === "submissions");
        return subs.length > 1 && !allowed(subs[0]) && subs.some(allowed);
      });
      if (!state) throw new Error("No opponent fixture with excluded-first and allowed finishes");
      a.currentPos = state.idx;
      a.playerRole = state.role;
      a.opponentDefend();
    });

    const attacks = (await j.beats()).filter(
      (beat: any) => beat.beat === "opponent_attack",
    );
    expect(attacks.length).toBeGreaterThanOrEqual(1);
    const pool = await page.evaluate(() =>
      Array.from((window as any).__neural._beltTest?.names || []),
    );
    for (const attack of attacks as any[]) {
      const base = attack.technique.split(" from ")[0].trim().toLowerCase();
      expect(pool).toContain(base);
    }
  });

  test("clearing a capstone records proof without unlocking or closing content", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await expect(page.locator(".ng-belt-section")).toHaveCount(5);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advanceUntil("belt_test_start", 20000);
    await awaitCapstoneHand(j);
    expect(await playToTap(j, page)).toBe(true);

    const beats = (await j.beats()).map((beat: any) => beat.beat);
    expect(beats.indexOf("belt_test_won")).toBeGreaterThanOrEqual(0);
    expect(beats.indexOf("belt_test_won")).toBeLessThan(
      beats.indexOf("roll_end"),
    );
    expect(beats).not.toContain("belt_unlocked");
    expect(
      await page.evaluate(() => !!(window as any).__neural.belts?.won?.white),
    ).toBe(true);

    await j.boot("/", { preserveStorage: true });
    await j.land("Mount Top");
    await openTrack(page);
    await expect(
      page.locator(`[data-capstone="${WHITE.id}"] button`),
    ).toHaveText("Capstone cleared");
    await expect(page.locator(".ng-belt-section")).toHaveCount(5);
    await page.locator(`.ng-track-card[data-track="${BLUE.id}"]`).click();
    await expect(page.locator(".ng-challenge-lesson").first()).toBeEnabled();
  });

  test("the move-limit verdict uses dominance and leaves a failed capstone retryable", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/", { initialState: capstoneReadyBlob() });
    await j.land("Mount Top");
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advanceUntil("belt_test_start", 20000);
    await awaitCapstoneHand(j);
    await page.evaluate(() => {
      const app = (window as any).__neural;
      app.maxMoves = 1;
      app._beltTest.maxMoves = 1;
    });
    const transition = await page.evaluate(() => {
      const app = (window as any).__neural;
      for (const index of app.optionIdxs || []) {
        if (app.nodes[index].ty === "transitions") return app.nodes[index].t;
      }
      return null;
    });
    expect(transition).toBeTruthy();
    await j.rig("resolve", [0.01]);
    await j.rig("outcome", [0.01]);
    await j.pick(transition as string);
    await j.advanceUntil("roll_end", 30000);

    const verdict = await page.evaluate(() => {
      const app = (window as any).__neural;
      const won = app.beats
        .filter((beat: any) => beat.beat === "belt_test_won")
        .pop();
      const lost = app.beats
        .filter((beat: any) => beat.beat === "belt_test_lost")
        .pop();
      return {
        won: won || null,
        lost: lost || null,
        attempts: app.belts?.attempts?.white || 0,
      };
    });
    if (verdict.won) {
      expect(verdict.won.byPoints).toBe(true);
      expect(verdict.won.dominance).toBeGreaterThanOrEqual(
        WHITE.test.pointsWinDominance,
      );
    } else {
      expect(verdict.lost).toBeTruthy();
      expect(verdict.lost.dominance).toBeLessThan(
        WHITE.test.pointsWinDominance,
      );
      expect(verdict.attempts).toBe(1);
      await openTrack(page);
      await expect(
        page.locator(`[data-capstone="${WHITE.id}"] button`),
      ).toBeEnabled();
      await expect(
        page.locator(`[data-capstone="${WHITE.id}"] button`),
      ).toHaveText("Start capstone");
    }
  });
});


// ── CAP1: A CAPSTONE LIVES ONLY IN THE ROLL IT STARTS (the reader of PR #508's F8; the orchestrator's CAP1 brief) ──────────
// Until CAP1 `_beltTest` outlived every end but its own verdict: Esc (or a press on the map) left the roll, and the next roll
// anywhere ran as the capstone, with the ordinary budget, and its end burned an attempt (`belts.attempts`) or won the belt
// (`belts.won`). Now a capstone is cancelled cleanly by the close (`_bareMap`) and by any roll `startBeltTest` did not start
// (`rollFromPosition`), AFTER the ruleset refusal (a refused seat keeps the board, a live capstone included); a refused
// capstone start stops. STORED PROGRESS ONLY ADDS: every test seeds saved progress (two earlier White attempts) and reads the
// SAVED blob's `belts.attempts` and `belts.won` at the end against what they held when the capstone started; the change only
// stops wrong writes. The checks before the stored one are soft, so a mutant that keeps the capstone shows its write too.
// RED-PROOF at the foot.
const SAVED_ATTEMPTS = { white: 2 };
function savedBlob() {
  const b: any = capstoneReadyBlob();
  b.belts.attempts = { ...SAVED_ATTEMPTS };
  return b;
}
/** The two capstone results, `belts.attempts` and `belts.won`: in the saved blob (written first, as the app writes it) and
 *  in the app. Only these two: an ordinary roll may write the belts' other fields, and that is not this claim. */
const beltsOf = (page: any) => page.evaluate(() => {
  const a = (window as any).__neural;
  a._flushSave();
  const raw = localStorage.getItem("bjj-neural-owner:guest:progress");
  const blob = raw ? JSON.parse(raw).blob : null;
  const two = (b: any) => (b ? { attempts: b.attempts ?? null, won: b.won ?? null } : null);
  return { memory: JSON.parse(JSON.stringify(two(a.belts))), disk: two(blob && blob.belts) };
});
const capstoneOf = (page: any) => page.evaluate(() => {
  const a = (window as any).__neural;
  return { live: !!a._beltTest, max: a.maxMoves, roam: !!a._roam, here: a.nodes[a.currentPos]?.id ?? null };
});
const beatsFrom = (page: any, n: number) =>
  page.evaluate((k: number) => (window as any).__neural.beats.slice(k).map((b: any) => b.beat), n);

/** The White capstone started from its row, its hand dealt; the beat count and the saved belts at that moment. */
async function startWhite(page: any, j: any, before?: (page: any) => Promise<void>) {
  await j.boot("/", { initialState: savedBlob() });
  if (before) await before(page);
  await j.land("Mount Top");
  await openTrack(page);
  await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
  await j.advanceUntil("belt_test_start", 20000);
  await awaitCapstoneHand(j);
  const c = await capstoneOf(page);
  expect({ live: c.live, max: c.max }, "premise: the capstone is live, on its own budget").toEqual({ live: true, max: WHITE.test.maxMoves });
  const saved = await beltsOf(page);
  expect(saved.disk?.attempts, "premise: the saved attempts, as seeded").toEqual(SAVED_ATTEMPTS);
  expect(saved.disk?.won?.[WHITE.id], "premise: the White capstone is not won").toBeUndefined();
  return { b0: await page.evaluate(() => (window as any).__neural.beats.length), saved };
}

/** Esc during the capstone: the roll leaves for the bare map, and the capstone is cancelled with it at once. */
async function escape(page: any, j: any) {
  await page.keyboard.press("Escape");
  await j.advance(100);
  const c = await capstoneOf(page);
  // soft, here and in `ordinaryRollWritesNothing`: a capstone that survives is the fault, and the write it makes at the
  // next roll's end is the harm; with these soft, a mutant that keeps it alive shows both (RED-PROOF)
  expect.soft({ roam: c.roam, live: c.live }, "+0.1 s: the roll left for the bare map, the capstone cancelled with it").toEqual({ roam: true, live: false });
}

/** A press on node `idx` where the app's own picker gives it at its drawn point and the canvas owns that point; the wheel
 *  zooms the camera in at it until it does (the bare map is framed whole). */
async function pressNode(page: any, j: any, idx: number) {
  for (let i = 0; i < 10; i++) {
    const p = await page.evaluate((k: number) => {
      const a = (window as any).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, n = a.nodes[k], was = a._hover;
      const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s;
      try {
        a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y });
        return { x, y, ok: a._hover?.idx === k && document.elementFromPoint(x, y) === a.canvas };
      } finally { a._hover = was; }
    }, idx);
    if (p.ok) { await page.mouse.click(p.x, p.y); return; }
    await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, -400); await j.advance(300);
  }
  throw new Error(`node ${idx} never became pressable where it is drawn`);
}
/** A place other than the one stood on (either half), pressable where it is drawn: the app's own picker gives it at its
 *  drawn point and the canvas owns that point (beside an open drawer, not under it or the board). At a roll's close zoom
 *  the few places in view can all be covered, so the wheel zooms the map out, over a point the canvas owns, until one is not. */
async function pressablePlace(page: any, j: any) {
  for (let i = 0; i < 8; i++) {
    const r = await page.evaluate(() => {
      const a = (window as any).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, was = a._hover;
      const here = a.nodes[a.currentPos], skip = new Set([a.currentPos, here?.pi]);
      const owns = (x: number, y: number) => document.elementFromPoint(x, y) === a.canvas;
      try {
        for (const n of a.nodes) {
          if (n.ty !== "positions" || skip.has(n.idx) || !a.rsAllows(n)) continue;
          const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s;
          if (x < rect.left + 20 || x > rect.right - 20 || y < rect.top + 20 || y > rect.bottom - 20) continue;
          a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y });
          if (a._hover?.idx === n.idx && owns(x, y)) return { idx: n.idx as number };
        }
      } finally { a._hover = was; }
      for (let gy = 0.15; gy < 0.9; gy += 0.1) for (let gx = 0.95; gx > 0.05; gx -= 0.05) {
        const x = rect.left + rect.width * gx, y = rect.top + rect.height * gy;
        if (owns(x, y)) return { idx: -1, x, y };
      }
      return { idx: -1 };
    });
    if (r.idx >= 0) return r.idx;
    if (r.x == null) break;
    await page.mouse.move(r.x, r.y); await page.mouse.wheel(0, 600); await j.advance(300);
  }
  return -1;
}
/** `j.advanceUntil` asks whether a beat was EVER emitted: after an earlier roll's end, "roll_end" is true at once. This waits
 *  for one emitted after the beat count `from`. */
async function advanceUntilAfter(page: any, j: any, beat: string, from: number, capMs = 30000) {
  for (let spent = 0; spent < capMs; spent += 400) {
    if ((await beatsFrom(page, from)).includes(beat)) return;
    await j.advance(400);
  }
  throw new Error(`beat "${beat}" not emitted after #${from} within ${capMs} ms of sim time`);
}
/** A place's node by its hub id (`startBeltTest`'s own lookup), or its role member when `role` is given (`_seatMember`). */
const idOf = (page: any, id: string, role?: string) => page.evaluate(([x, r]: [string, string?]) => {
  const a = (window as any).__neural, k = a._idIndex.get(x);
  if (k == null) throw new Error(`no node ${x}`);
  return r ? a._seatMember(k, r) : k;
}, [id, role]);

/** The roll that follows is an ordinary one, and its end writes nothing to the belts. */
async function ordinaryRollWritesNothing(page: any, j: any, b0: number, saved: any, end: [string, string?], what: string) {
  await j.advance(1500);
  const c = await capstoneOf(page);
  expect.soft({ live: c.live, roam: c.roam }, `${what}: a roll, not the capstone`).toEqual({ live: false, roam: false });
  expect.soft(c.max, `${what}: the ordinary budget, not the capstone's ${WHITE.test.maxMoves}`).not.toBe(WHITE.test.maxMoves);
  await page.evaluate(([kind, name]: [string, string?]) => (window as any).__neural.endRound(kind, name), end);
  await j.advance(500);
  expect.soft((await beatsFrom(page, b0)).filter((b: string) => b.startsWith("belt_test")), `${what}: no capstone beat after the start`).toEqual([]);
  expect(await beltsOf(page), `${what}: the saved belts as they were (attempts ${JSON.stringify(SAVED_ATTEMPTS)}, no belt won)`).toEqual(saved);
}

test.describe("CAP1: a capstone lives only in the roll it starts", () => {
  test("Esc during the capstone, then a roll at another place: no attempt, no belt, the saved progress untouched", async ({ page }) => {
    const j = journey(page);
    const { b0, saved } = await startWhite(page, j);
    await escape(page, j);
    await pressNode(page, j, await idOf(page, "Positions/Side-Control"));
    await ordinaryRollWritesNothing(page, j, b0, saved, ["lose", "Armbar"], "a roll at Side Control, lost");
  });

  test("Esc during the capstone, then a roll at the capstone's own place: no attempt, no belt", async ({ page }) => {
    const j = journey(page);
    const { b0, saved } = await startWhite(page, j);
    await escape(page, j);
    await pressNode(page, j, await idOf(page, "Positions/Mount", "bottom"));
    await ordinaryRollWritesNothing(page, j, b0, saved, ["reset"], "a roll at Mount Bottom, ended on the move limit");
  });

  test("Esc during the capstone, then Master the game, then a place: the row offers the capstone again, the roll writes nothing", async ({ page }) => {
    const j = journey(page);
    const { b0, saved } = await startWhite(page, j);
    await escape(page, j);
    await openTrack(page);
    await expect(page.locator(`[data-capstone="${WHITE.id}"] button`), "the capstone can be started again").toHaveText("Start capstone");
    await expect(page.locator(`[data-capstone="${WHITE.id}"] button`)).toBeEnabled();
    await page.keyboard.press("Escape");   // the drawer shut
    await j.advance(300);
    expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "premise: the drawer shut").toBe(false);
    await pressNode(page, j, await idOf(page, "Positions/Side-Control"));
    await ordinaryRollWritesNothing(page, j, b0, saved, ["win", "Armbar"], "a roll at Side Control, won");
  });

  test("a place pressed beside the open drawer during the capstone only closes the drawer: the capstone goes on", async ({ page }) => {
    // PR #513's M2 (the orchestrator's ruling, 7 Dec 2026): during a live roll "the first press on the map, bare OR on a place,
    // only closes the drawer: it starts no new roll and throws nothing away". A capstone is a live roll: this press used to stage
    // the place (ESC2's F4 pane law) and cancel the capstone; it now closes the drawer, and the capstone, its place and its budget
    // stay. `rollFromPosition`'s own clear (C1 at the foot) is pinned by the next test's road.
    const j = journey(page);
    await startWhite(page, j);
    await j.clickByMouse(".ng-logo", "open the drawer");
    await j.advance(300);
    expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "premise: the drawer open beside the map").toBe(true);
    const place = await pressablePlace(page, j);
    expect(place, "premise: a place drawn beside the drawer").toBeGreaterThanOrEqual(0);
    const c0 = await capstoneOf(page);
    expect(c0.live, "premise: the capstone still live").toBe(true);
    await pressNode(page, j, place);
    await j.advance(300);
    expect(await page.evaluate(() => !!(window as any).__neural.deckShown), "the press closes the drawer").toBe(false);
    expect(await capstoneOf(page), "and does nothing else: the capstone live, on its place, with its budget").toEqual(c0);
  });

  test("a technique's roll started from the drawer's Explore during the capstone is an ordinary roll: the capstone cancelled, nothing written", async ({ page }) => {
    // the drawer's Explore, a technique's ▶ and its sheet's Start roll (`playFrom`, straight to `rollFromPosition`): no close
    // (`_bareMap`) and no reference teardown on the way, so `rollFromPosition`'s own clear is what cancels the capstone (C1)
    const j = journey(page);
    const { b0, saved } = await startWhite(page, j);
    await j.clickByMouse(".ng-logo", "open the drawer");
    await page.evaluate(() => (window as any).__neural.openPane("explore"));
    await j.advance(300);
    const head = page.locator("[data-explore-section]", { hasText: /^Transitions/ }).first();
    let hb = await head.boundingBox();
    for (let k = 0; k < 30 && !hb; k++) { await j.advance(100); hb = await head.boundingBox(); }   // the section drawn
    expect(hb, "premise: Explore's Transitions section").not.toBeNull();
    await page.mouse.click(hb!.x + 20, hb!.y + hb!.height / 2);
    await j.advance(300);
    const row = page.locator("[data-play-from]").first();
    await row.scrollIntoViewIfNeeded();
    const id = await row.getAttribute("data-play-from");
    await j.clickByMouse(`[data-play-from="${id}"]`, "a technique's ▶ in Explore");
    await j.advance(100);
    expect((await capstoneOf(page)).live, "premise: the capstone still live as the sheet asks").toBe(true);
    await j.clickByMouse(".ng-cf-yes", "the sheet's Start roll");
    await ordinaryRollWritesNothing(page, j, b0, saved, ["lose", "Armbar"], "a technique's roll from Explore, lost");
  });

  test("a stage the ruleset refuses during the capstone keeps the capstone: its own end still writes", async ({ page }) => {
    const j = journey(page);
    const { b0 } = await startWhite(page, j, (p) => p.evaluate(() => (window as any).__neural.setGiMode("nogi")));
    const before = await capstoneOf(page);
    // a seat the no-gi ruleset bars, asked for while the capstone runs: the funnel's refusal (a list row's ▶, a row's Roll
    // from here or a Back/Forward pop reach it the same way)
    const refused = await page.evaluate(() => {
      const a = (window as any).__neural;
      return a.rollFromPosition(a._seatMember(a._idIndex.get("Positions/Spider-Guard"), "bottom"), undefined, "bottom");
    });
    expect(refused, "premise: the seat is refused").toBe(false);
    const after = await capstoneOf(page);
    expect(after, "the board keeps its roll, and the capstone with it").toEqual(before);
    await page.evaluate(() => (window as any).__neural.endRound("lose", "Armbar"));
    await j.advance(500);
    expect((await beatsFrom(page, b0)).filter((b: string) => b.startsWith("belt_test")), "the capstone's own verdict").toEqual(["belt_test_lost"]);
    expect((await beltsOf(page)).disk?.attempts, "its end writes its attempt, as before").toEqual({ white: SAVED_ATTEMPTS.white + 1 });
  });

  test("a capstone start the ruleset refuses stops: the roll on the board stays an ordinary one", async ({ page }) => {
    const j = journey(page);
    await j.boot("/", { initialState: savedBlob() });
    await page.evaluate(() => (window as any).__neural.setGiMode("nogi"));
    await j.land("Mount Top");
    // THE FIXTURE IS AUTHORED: no capstone starts on a seat a ruleset bars today (tests/artifacts/ruleset_availability.json),
    // so the White capstone's start is moved, in the loaded curriculum, to a no-gi-barred place
    await page.evaluate(() => {
      const t = (window as any).__neural.curriculum.belts[0].test;
      t.startNodeId = "Positions/Spider-Guard"; t.startDeckKey = "Spider Guard|Bottom";
    });
    const before = await capstoneOf(page);
    const saved = await beltsOf(page);
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advance(300);
    const after = await capstoneOf(page);
    expect(after, "the refused start leaves no capstone, the roll and its budget as they were").toEqual(before);
    expect(await page.evaluate(() => (window as any).__neural.evTextRef.current?.textContent || ""), "the refusal is said").toMatch(/gi-only/);
    const centre = await page.evaluate(() => {
      const a = (window as any).__neural;
      return { op: a.evCenterRef.current?.style.opacity ?? null, text: a.evcTextRef.current?.textContent || "" };
    });
    expect(centre.op === "0" || !/capstone/i.test(centre.text), `the centre does not go on announcing a capstone (${JSON.stringify(centre)})`).toBe(true);
    await page.evaluate(() => (window as any).__neural.endRound("lose", "Armbar"));
    await j.advance(500);
    expect(await beltsOf(page), "that roll's end writes nothing to the belts").toEqual(saved);
  });

  test("after Esc the capstone starts again from its row, and its ends write as before: a loss, then a win played to a tap", async ({ page }) => {
    const j = journey(page);
    const { b0, saved } = await startWhite(page, j);
    await escape(page, j);
    const again = async (what: string) => {
      await openTrack(page);
      await expect(page.locator(`[data-capstone="${WHITE.id}"] button`), `${what}: the row offers the capstone`).toHaveText("Start capstone");
      const mark = await page.evaluate(() => (window as any).__neural.beats.length);
      await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
      await advanceUntilAfter(page, j, "belt_test_start", mark, 20000);
      await awaitCapstoneHand(j);
      expect(await capstoneOf(page).then((c: any) => ({ live: c.live, max: c.max })), `${what}: the capstone, on its own budget`).toEqual({ live: true, max: WHITE.test.maxMoves });
    };
    await again("after Esc");
    await page.evaluate(() => (window as any).__neural.endRound("lose", "Armbar"));   // its verdict, as a tap on the player ends it
    await j.advance(3000);
    let disk = (await beltsOf(page)).disk;
    expect(disk?.attempts, "the loss writes its attempt").toEqual({ white: SAVED_ATTEMPTS.white + 1 });
    expect(disk?.won?.[WHITE.id], "and no belt").toBeUndefined();
    await again("after the loss");
    const mark = await page.evaluate(() => (window as any).__neural.beats.length);
    expect(await playToTap(j, page), "played to a tap").toBe(true);
    await advanceUntilAfter(page, j, "roll_end", mark);   // playToTap's own wait saw the loss's roll_end
    expect((await beatsFrom(page, b0)).filter((b: string) => b.startsWith("belt_test")), "two more starts, a loss and a win, nothing for the left one")
      .toEqual(["belt_test_start", "belt_test_lost", "belt_test_start", "belt_test_won"]);
    disk = (await beltsOf(page)).disk;
    expect(disk?.attempts, "the attempts as the loss left them").toEqual({ white: SAVED_ATTEMPTS.white + 1 });
    expect(disk?.won?.[WHITE.id]?.byPoints, "the belt won, by a tap").toBe(false);
    expect(Object.keys(disk.won || {}), "no other belt won").toEqual([WHITE.id]);
  });

  test("a capstone start the ruleset refuses while another capstone is live gives that one back: it plays on, and its end writes", async ({ page }) => {
    // the reader of PR #509's Low 1: `startBeltTest` had already replaced the live capstone when the refusal came, and set it
    // to null, so the board's roll went on as an ordinary one on the capstone's 14 moves. A refused seat keeps the roll the
    // board has, a live capstone included (`rollFromPosition`)
    const j = journey(page);
    const { b0 } = await startWhite(page, j, (p) => p.evaluate(() => (window as any).__neural.setGiMode("nogi")));
    const before = await capstoneOf(page);
    await page.evaluate(() => {
      const a = (window as any).__neural;
      (window as any).__capstoneA = a._beltTest;
      const t = a.curriculum.belts[0].test;   // the authored fixture of the refused-start test: a no-gi-barred start
      t.startNodeId = "Positions/Spider-Guard"; t.startDeckKey = "Spider Guard|Bottom";
    });
    await openTrack(page);
    await page.locator(`[data-capstone="${WHITE.id}"] button`).click();
    await j.advance(300);
    expect(await page.evaluate(() => (window as any).__neural.evTextRef.current?.textContent || ""), "premise: the refusal is said").toMatch(/gi-only/);
    expect.soft(await capstoneOf(page), "the board's roll as it was: the capstone live, its 14 moves").toEqual(before);
    expect.soft(await page.evaluate(() => (window as any).__neural._beltTest === (window as any).__capstoneA), "the very capstone that was live").toBe(true);
    await page.evaluate(() => (window as any).__neural.endRound("lose", "Armbar"));
    await j.advance(500);
    expect((await beatsFrom(page, b0)).filter((b: string) => b.startsWith("belt_test")), "the refused start's own beat (Low 2, known), then the live one's verdict")
      .toEqual(["belt_test_start", "belt_test_lost"]);
    expect((await beltsOf(page)).disk?.attempts, "its end writes its attempt").toEqual({ white: SAVED_ATTEMPTS.white + 1 });
  });

  test("a throw in the capstone's own start cancels it: the half-started roll is an ordinary one and its end writes nothing", async ({ page }) => {
    // the reader of PR #509's Info 4 (older than CAP1): `_beltStarting` was reset by its `finally`, but `_beltTest` stayed on a
    // roll begun on the ordinary budget, and that roll's end wrote. The throw is made AFTER the roll is staged, in the
    // capstone's own `rollFromPosition` (the latest point a throw can come from it)
    const j = journey(page);
    await j.boot("/", { initialState: savedBlob() });
    await j.land("Mount Top");
    await page.waitForFunction(() => !!(window as any).__neural?.curriculum, null, { timeout: 30_000 });
    const b0 = await page.evaluate(() => (window as any).__neural.beats.length);
    const saved = await beltsOf(page);
    const threw = await page.evaluate(() => {
      const a = (window as any).__neural, orig = a.rollFromPosition;
      a.rollFromPosition = function (...x: any[]) { const r = orig.apply(this, x); if (this._beltStarting) throw new Error("FLAKE1 test throw"); return r; };
      try { a.startBeltTest("white"); return null; } catch (e: any) { return String(e && e.message); } finally { a.rollFromPosition = orig; }
    });
    expect(threw, "premise: the start threw, from its own roll").toBe("FLAKE1 test throw");
    const c = await page.evaluate(() => { const a = (window as any).__neural; return { live: !!a._beltTest, starting: !!a._beltStarting, max: a.maxMoves }; });
    expect.soft(c, "no capstone, the flag down, the ordinary budget").toEqual({ live: false, starting: false, max: c.max });
    expect.soft(c.max, "the ordinary budget").not.toBe(WHITE.test.maxMoves);
    await page.evaluate(() => (window as any).__neural.endRound("lose", "Armbar"));
    await j.advance(500);
    expect.soft((await beatsFrom(page, b0)).filter((b: string) => b.startsWith("belt_test")), "the start's beat, and no verdict").toEqual(["belt_test_start"]);
    expect(await beltsOf(page), "the saved belts as they were").toEqual(saved);
  });
});

// CAP1 RED-PROOF (v1.361.0; each mutant rebuilt into the served bundle, the 7 CAP1 tests run; test N = the Nth CAP1 test):
//   C0  dev's capstone (the three clears and the refused start's stop removed): red at 1-4, 6, 7. The writes shown: after
//       Esc a lost roll at Side Control and a move-limit end at Mount Bottom each wrote attempts.white 2 -> 3, a won roll
//       after Master the game wrote belts.won.white, a press beside the drawer 2 -> 3; the refused start left the capstone
//       live on 14 moves. Green at 5 (dev keeps a capstone on a refused stage too).
//   C1  `rollFromPosition`'s clear removed: red at 4 only (attempts 2 -> 3). The close still clears, so 1-3 and 7 stay green.
//       (PR #513's M2: test 4's press beside the open drawer now only closes it; C1's road is test 4b, at the foot.) RED AT 4b
//       ONLY, run on v1.395.0's merged build (8 Dec 2026; the mutant built alone, the file whole after a green control of 17, the
//       served neural.js the mutant's by sha256, the build back byte-identical after): 16 green, 4b red at "a technique's roll
//       from Explore, lost: a roll, not the capstone" (live true), "no capstone beat after the start" (["belt_test_lost"]) and
//       "the saved belts as they were" (attempts.white 2 -> 3).
//   C2  `_bareMap`'s clear removed: red at 1, 2, 3 and 7, at the +0.1 s check only. NOT KILLED: a stored write; the next
//       roll's clear (`rollFromPosition`) cancels it first, so the close's clear is what keeps the left board truthful.
//   C3  `rollFromPosition`'s clear moved before its ruleset refusal: red at 5 only.
//   C4  `startBeltTest` goes on after a refused start: red at 6 only (live, the budget 11 -> 14).
//   C4b the refused start's centre card left up: red at 6 only ("White Foundations capstone", opacity 1).
//   C5  `_beltStarting` never set: red at the six that start a capstone (no capstone hand is ever dealt); green at 6.
//   (v1.363.0, the reader of PR #509) L1 a refused start drops the capstone it replaced (CAP1's line): red at the Low 1 test
//       only (the capstone gone, not the same object, no verdict at its end). I4 the throw's `catch` removed (dev's): red at
//       the Info 4 test only (the capstone live after the throw; its end gave a verdict and wrote an attempt, white 2 -> 3).
// The drawer's search does not pin `rollFromPosition`'s clear: its seat press opens the page, and `_leaveRollForReference`
// already cleared the capstone on dev (C0 and C1 green there, measured). Test 4 pressed a place on the map beside the drawer;
// since PR #513's M2 that press only closes the drawer, so the road is test 4b (a technique's ▶ in the drawer's Explore, the
// numbers above being the CAP1 tests as they stood before it).
