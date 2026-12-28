import { test, expect, type Page } from "@playwright/test";
import { journey } from "../dsl";
import { openChoiceVideo, CARD, NAME } from "../fixtures/video-cards";

/**
 * COLD-START BACKFILL — journey 3, Phase 2: the worst thing the Phase 1 measurement found.
 *
 * The app's comprehension payloads are deferred on purpose (flashcards.json 4.3MB gz,
 * technique-content.js 5.3MB gz — first paint must not wait on them). On a Fast-4G cold load of
 * the real build, measured in tests/artifacts/coldstart/probe-throttled-timeline.json:
 *
 *      app_ready @ 2.5s → hand_dealt @ 7.0s (10 options) → decks @ 25.3s → content @ 27.0s
 *
 * So a first-time visitor's opening decision is taken with NO landing question, NO definition and
 * NO film: the card reads "X-Guard Top / Top / ○ / MORE ▸" over a jargon hand with a clock
 * running. That much is a payload-size problem (journey 1 owns it). What makes it a BUG is what
 * happens when the payload finally lands mid-turn: `onFlashcardsReady()` refreshes the drill
 * panel, the option odds and the drill tab — but never the landing card. The state that greeted
 * the visitor in silence stays silent for its ENTIRE turn, so the question-first landing (the
 * app's central comprehension mechanic) never happens for their first decision.
 * Evidence: tests/artifacts/coldstart/probe-late-payload.json — before and after
 * `onFlashcardsReady()`, `hasQ:false`.
 *
 * These are gate-quality tests: deterministic, hermetic, no throttling, no timing assertions.
 *
 * THE TWO FLAGSHIP CLAIMS ARE NOW MADE AGAINST A REALLY-LATE PAYLOAD. They used to stash
 * `a.flashcards` and hand it back by calling `onFlashcardsReady()` directly, because `boot()` waited
 * for the decks and the DSL served them instantly — so the assertion was about a hook, not about a
 * cold start. The DSL can now hold a named payload back (`boot({ payloads: … })`, see PayloadRule),
 * which means the app's OWN `fetch().then()` delivers the decks mid-turn and nothing is stubbed. The
 * Watch backfill also holds the real manifest (D10-N1). The remaining tests keep the stash for
 * re-render mechanics (content refresh, the freeze guard, entry animation) where transport is beside the point.
 * See also coldstart-late-payload.spec.ts for the skew measured end to end.
 */

type Read = {
  hasQ: boolean;
  hasDef: boolean;
  mcOpts: number;
  pos: string | null;
  decisionLeft: number;
  qShown: number;
  funnel: string[];
};

// D-333 (the D3-B1 class): since D-318 (af3aac311) a new landing card stays hidden
// (`data-reader-pending`, visibility:hidden) until the deferred reader publishes it, and a backfill
// builds a new card that is pending again. Wait for the card a visitor can see, with its finite entry
// animation done, never for a fixed time: under a 2.5s reader.js hold the clicks below landed on the
// canvas and the sheet read found a hidden card (claude-verify H14hold: 101, 196 and 271 red).
const cardSettled = (page: Page) =>
  expect.poll(() => page.evaluate(() => {
    const el = document.querySelector("[data-landcard]") as HTMLElement | null;
    return !!el && getComputedStyle(el).visibility === "visible" && el.getBoundingClientRect().height > 1 &&
      !el.getAnimations().some((an) => Number.isFinite(an.effect?.getComputedTiming().endTime as number));
  }), { timeout: 10_000, message: "the landing card is published and its entry animation finished" }).toBe(true);

const read = (page: any): Promise<Read> =>
  page.evaluate(() => {
    const a = (window as any).__neural;
    return {
      hasQ: !!document.querySelector("[data-land-q]"),
      hasDef: !!document.querySelector("[data-land-def]"),
      mcOpts: document.querySelectorAll("[data-land-mc-opt]").length,
      pos: a && a.currentPos != null ? a.nodes[a.currentPos]?.t : null,
      decisionLeft: a.decisionRemaining ? a.decisionRemaining() : 0,
      qShown: (a.beats || []).filter((b: any) => b.beat === "land_q_shown")
        .length,
      funnel: (a.csBeats || [])
        .filter((b: any) => b.beat === "funnel")
        .map((b: any) => b.step),
    };
  });

// the deck payload is still in flight: neural.js and graph-data.json have landed (the app is
// playable), flashcards.json has not. This is the state a 4G visitor plays their first turn in.
const withoutDecks = (page: any) =>
  page.evaluate(() => {
    const a = (window as any).__neural;
    (window as any).__ngDecks = a.flashcards;
    a.flashcards = null;
  });

// ...and now it lands, through the exact seam boot()'s fetch uses
const decksArrive = (page: any) =>
  page.evaluate(() => {
    const a = (window as any).__neural;
    a.flashcards = (window as any).__ngDecks;
    a.onFlashcardsReady();
  });

/** The deck payload is genuinely in flight — held by the harness, never stubbed on the app — and
 *  lands through the app's own `fetch().then()` when the spec lets it through. */
const decksLandFor = async (j: any, page: any) => {
  j.releasePayload("flashcards/_index.json");
  await page.waitForFunction(
    () => !!(window as any).__neural.flashcards,
    null,
    {
      timeout: 30_000,
    },
  );
  await j.advance(200); // one pump so the backfilled render is on the page
  // The manifest is only the FIRST hop: the chain is manifest → this deck's chunk → the MC
  // distractor pool (neighbour chunks), each a real fetch resolving on the WALL clock, no sim
  // timers involved. The claim under test is "the payload landing mid-turn gives THIS landing
  // its question" — not "within one 200ms pump" — so wait for the dock, bounded; the .catch
  // leaves the reporting to the assertions that follow, which still make the claim.
  await page
    .waitForFunction(() => !!document.querySelector("[data-land-q]"), null, { timeout: 15_000 })
    .catch(() => {});
};

test("cold start: the deck payload landing mid-turn gives the CURRENT state its question", async ({
  page,
}) => {
  const j = journey(page);
  // genuinely fresh profile AND a genuinely outstanding payload: no progress, no objectives, and
  // flashcards.json still on the wire, exactly as a 4G visitor's first turn is played
  await j.boot("/", {
    keepTutorial: true,
    payloads: { "flashcards/_index.json": { never: true } },
  });
  await j.land("Mount Top"); // first roll, coach read and dismissed — the hand is on the table

  const before = await read(page);
  expect(
    before.hasQ,
    "no deck payload yet, so the state greets the visitor in silence",
  ).toBe(false);
  // v1.133.0: the clock times the QUESTION — a landing whose deck is still on the wire has no
  // question yet, so it has NO clock at all. Nothing drains while the payload is late.
  expect(
    before.decisionLeft,
    "no question on the table, no clock over it",
  ).toBe(0);
  expect(
    before.funnel,
    "the funnel has nothing to report either",
  ).not.toContain("question_shown");

  // ── the payload arrives while they are still reading the same hand ──
  await decksLandFor(j, page);

  const after = await read(page);
  expect(after.pos, "still the same state — the roll has not moved on").toBe(
    before.pos,
  );
  expect(
    after.hasQ,
    "the card the visitor is looking at gains its question",
  ).toBe(true);
  expect(after.mcOpts, "as real multiple choice").toBeGreaterThan(1);
  expect(after.funnel, "and the funnel records it").toContain("question_shown");

  // the fix is measurable, not just visible: the beat says this question was backfilled
  const shown = await page.evaluate(() =>
    (window as any).__neural.beats
      .filter((b: any) => b.beat === "land_q_shown")
      .pop(),
  );
  expect(shown.backfill, "the beat marks it as a late arrival").toBe(true);

  // it is a REAL surface, clicked at MEASURED COORDINATES. `locator.click()` was used here and it
  // does not support this claim: it scrolls the element into view first, so it passes on a card whose
  // answers sit below the fold where the visitor actually is, and it retries through interception.
  // `clickByMouse` refuses to scroll, refuses an off-screen centre, and names whatever
  // `document.elementFromPoint` says is really under the cursor — which is what pins the
  // pointer-events:auto trap (a fixed overlay that does not re-enable it is unclickable, because the
  // canvas hit-tests above it, and a keyboard-driven assertion masks that entirely).
  await cardSettled(page);
  // U47 d: the backfilled question asks first; Answer for Points, where it sits, shows its answers.
  await j.scrollTo("[data-land-ask-go]"); // v1.435.0: it asks under the film, below the first screen
  await j.clickByMouse("[data-land-ask-go]", "the backfilled question's Answer for Points");
  await j.tapGuardSettled(); // the double-tap guard: a deliberate answer comes after it
  await cardSettled(page);
  await j.clickByMouse(
    "[data-land-mc-opt]",
    "the backfilled question's first MC option",
  );
  await j.expectBeat("land_q_answered");
  expect(
    (await read(page)).funnel,
    "the cold-start funnel reaches its answer step",
  ).toContain("question_answered");
});

test("cold start: a late dossier adds film without replacing the complete article", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/", { keepTutorial: true });
  await withoutDecks(page); // both heavy payloads are outstanding
  await j.land("Mount Top");
  const article = page.locator('[data-reader-ready="true"] [data-reader-body]');
  await expect(article).toContainText("Mount");
  const published = await article.textContent();

  // technique-content.js lands (the harness aborts the real 21MB file, so inject the shape it
  // defines for exactly the state being played) and calls its ready hook
  await page.evaluate(() => {
    const a = (window as any).__neural;
    const key = a.deckKeyFor(a.nodes[a.currentPos]).key;
    (window as any).NG_CONTENT = {
      decks: { [key]: { def: "A one-line definition of where you are.", clips: [{ id: "aQ2vFXXBn-o", title: "Late film" }] } },
    };
    a.onContentReady();
  });

  await expect(page.locator('[data-land-film]')).toContainText("Late film");
  expect(await article.textContent(), "dossier completion leaves the published article intact").toBe(published);
  await expect(page.locator('[data-land-more]')).toHaveCount(0);
});

// v1.230.0 reverses the v1.218.1/v1.220.0 Inspect wrapper. The same late-backfill
// invariant belongs to Watch's native modal: the arriving question cannot steal its keys.
test("cold start: a payload arriving behind Watch preserves the viewer and cannot answer through it", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  // D10-N1: removing decks after bootVideoCards had already mounted a question was not a cold
  // backfill. Hold the real manifest before this first landing, then deliver it behind Watch.
  const j = journey(page);
  await j.boot("/", { payloads: { "flashcards/_index.json": { never: true } } });
  await j.land("Mount Top");
  expect((await read(page)).hasQ, "premise: the cold landing has no question before Watch").toBe(false);
  expect(j.payloadTimeline().filter(e => e.pattern === "flashcards/_index.json"), "the real deck manifest is still held")
    .toEqual([expect.objectContaining({ releasedAtSim: null, releasedAtMs: null })]);
  // D10-N1 fixture timing: expose the card before installing its test clip. Otherwise the
  // visibility observer can replace Watch's source button while the viewer is already open.
  await page.locator(CARD).scrollIntoViewIfNeeded();
  await j.readerLayoutSettled();
  await openChoiceVideo(page, NAME);
  // VID1: Watch is the theater (WAS the move's modal, `[data-choice-viewer]` / `_choiceWatch`).
  const view = page.locator('.ng-video-theater');
  await expect(view).toBeVisible();
  const before = await page.evaluate(() => {
    const a = (window as any).__neural;
    (window as any).__watchIdentity = a._filmTheater.dialog;
    return { commits: a.beats.filter((b: any) => b.beat === 'commit').length, answers: a.beats.filter((b: any) => b.beat === 'land_q_answered').length };
  });
  await decksLandFor(j, page);
  await j.landSettled();
  expect((await read(page)).hasQ, "the newly backfilled question exists behind Watch").toBe(true);
  expect(await page.evaluate(() => (window as any).__neural._filmTheater?.dialog === (window as any).__watchIdentity)).toBe(true);
  // ...and its video still plays: the film the landing re-renders stops only its own clips (VID1, `_clearLandFilm`).
  expect(await page.evaluate(() => { const p = (window as any).__players.at(-1); return { destroy: p.destroy, state: p.state } }),
    "the move's video keeps playing while the deck lands").toEqual({ destroy: 0, state: 1 });
  await expect(view).toBeVisible();
  await page.keyboard.press('a'); await page.keyboard.press('1');
  expect(await page.evaluate(() => {
    const a = (window as any).__neural;
    return { commits: a.beats.filter((b: any) => b.beat === 'commit').length, answers: a.beats.filter((b: any) => b.beat === 'land_q_answered').length };
  })).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await expect(page.locator(`${CARD} [data-choice-watch]`)).toBeFocused();
  await expect(page.locator('[data-landcard]')).toBeVisible();
  expect((await read(page)).hasQ, "closing Watch preserves the newly backfilled question").toBe(true);
  await expect(page.locator('[data-land-q]')).toBeVisible();
});

test("cold start: the FIRST landing carries its question, and a late payload reaches it", async ({
  page,
}) => {
  // THE ONLY PATH THAT MATTERS — v1.104.0 form. The 3-panel first-roll coach is DELETED (owner),
  // so a cold visitor's default first landing is simply the card + the hand. What survives from
  // the v1.82.x adjudication is the substance: the FIRST landing a visitor ever sees must gain
  // its question when the deck payload lands mid-turn, and that question must be answerable BY
  // MOUSE at measured coordinates (the card is a fixed overlay over a hit-testing canvas).
  const j = journey(page);
  await j.boot("/", {
    keepTutorial: true,
    payloads: { "flashcards/_index.json": { never: true } }, // really in flight, not stubbed away
  });
  await j.land("Mount Top");

  expect(
    await page.locator("[data-landcard]").count(),
    "the card is up — the visitor can see the landing surface",
  ).toBe(1);
  expect(
    (await read(page)).hasQ,
    "no deck payload yet, so no question yet",
  ).toBe(false);

  // the deck payload lands while the first landing is still the live one
  await decksLandFor(j, page);
  const after = await read(page);
  expect(
    after.hasQ,
    "the first landing gains its question, so the first decision is a comprehension moment",
  ).toBe(true);
  expect(after.funnel, "and the funnel records it").toContain("question_shown");

  // BY MOUSE, at measured coordinates: `pointer-events:auto` has to be live on the card, and the
  // option has to be where the visitor can reach it WITHOUT scrolling — exactly the part
  // `locator.click()` cannot say (it scrolls first).
  await cardSettled(page);
  // U47 d: the first landing's question asks first; Answer for Points, where it sits, shows its answers.
  await j.clickByMouse("[data-land-ask-go]", "the first landing's Answer for Points");
  await j.tapGuardSettled(); // the double-tap guard: a deliberate answer comes after it
  await cardSettled(page);
  await j.clickByMouse(
    "[data-land-mc-opt]",
    "the first landing's first MC option",
  );
  await j.expectBeat("land_q_answered");
});

test("cold start: a late dossier preserves both the unanswered question and the complete article", async ({
  page,
}) => {
  // The measured production ordering is decks @25.3s then content @27.0s — 1.7s apart. v1.82.1's
  // guard froze the card as soon as a question MOUNTED, so that second payload was dropped and the
  // first card the visitor ever reads never gained its definition. The canon requirement is
  // narrower than the guard was: never re-mount after an ANSWER. An unanswered card may be
  // completed — provided the question itself is carried across verbatim, never reshuffled.
  const j = journey(page);
  await j.boot("/", { keepTutorial: true });
  await j.land("Mount Top"); // decks present: the question is on the table, unanswered
  await expect(page.locator("[data-land-q]")).toHaveCount(1);
  // U47 d: take the question up first, so its options are laid out (and read) before the dossier lands.
  await cardSettled(page);
  await j.clickByMouse("[data-land-ask-go]", "Answer for Points");
  await j.tapGuardSettled(); // the double-tap guard: a deliberate answer comes after it
  const article = page.locator('[data-reader-ready="true"] [data-reader-body]');
  await expect(article).toContainText("Mount");
  const published = await article.textContent();
  const stands = () => page.evaluate(() => { const a = (window as any).__neural; return { top: a._landEl.getBoundingClientRect().top, film: !!a._landFilmEl?.getClientRects().length } });
  const stood = await stands();
  expect(stood.film, "premise: the video is not there yet").toBe(false);
  const before = await page.evaluate(() => ({
    q: document.querySelector("[data-land-q]")!.textContent,
    opts: Array.from(document.querySelectorAll("[data-land-mc-opt]")).map(
      (b) => (b as HTMLElement).innerText,
    ),
    shown: (window as any).__neural.beats.filter(
      (b: any) => b.beat === "land_q_shown",
    ).length,
  }));

  // ...and now the dossier lands, 1.7s later, exactly as it does in production
  await page.evaluate(() => {
    const a = (window as any).__neural;
    const key = a.deckKeyFor(a.nodes[a.currentPos]).key;
    (window as any).NG_CONTENT = {
      decks: { [key]: { def: "Knee-through pin; hips heavy, elbows in." } },
    };
    a.onContentReady();
  });

  expect(await article.textContent(), "the dossier cannot overwrite published prose").toBe(published);
  const after = await page.evaluate(() => ({
    q: document.querySelector("[data-land-q]")!.textContent,
    opts: Array.from(document.querySelectorAll("[data-land-mc-opt]")).map(
      (b) => (b as HTMLElement).innerText,
    ),
    shown: (window as any).__neural.beats.filter(
      (b: any) => b.beat === "land_q_shown",
    ).length,
  }));
  expect(after.q, "the same question, word for word").toBe(before.q);
  expect(
    after.opts,
    "and the same options in the same order — nothing reshuffled mid-read",
  ).toEqual(before.opts);
  expect(after.shown, "so it was never re-asked").toBe(before.shown);
  // still answerable BY MOUSE, where it sits, after the in-place completion
  await cardSettled(page);
  // (the video stands over the question since v1.435.0: it came in 600px high and took the question out of the window)
  expect(Math.abs((await stands()).top - stood.top), "the question stands where it was when its video comes in over it").toBeLessThanOrEqual(1);
  await j.clickByMouse(
    "[data-land-mc-opt]",
    "the carried-over question's first MC option",
  );
  await j.expectBeat("land_q_answered");
  expect(
    await page.evaluate(
      () =>
        (window as any).__neural.beats.filter(
          (b: any) => b.beat === "land_q_answered",
        ).length,
    ),
    "exactly one answer was scored",
  ).toBe(1);
});

test("cold start: the landing card stays centred through its entry animation", async ({
  page,
}) => {
  // `@keyframes ngCardIn` animates `transform`, and `.ng-landcard` uses `transform:translateX(-50%)`
  // to centre itself against `left:50%`. A keyframe that sets `transform` at all REPLACES that
  // translate, so the card entered half its own width to the right of centre and snapped left when
  // the animation ended. Invisible in a still screenshot; a visible jump every time the card
  // mounts — and the backfill mounts it again mid-turn, so a cold visitor sees it twice.
  const j = journey(page);
  await j.boot("/", { keepTutorial: true });
  // U52 b: the asking question is a quiet line with no entry animation, and a take-up keeps the card still
  // (APTS-R4). The card ENTERS when a landing shows it directly: after a take-up in this tab (the session opt-in).
  await page.evaluate(() => sessionStorage.setItem("ng-land-opted-in", "1"));
  await j.land("Mount Top");

  // Read the card's own resolved animation-name, then the keyframes it actually names. This is the
  // defect exactly: any keyframe that mentions `transform` must carry the centring translate, or
  // the browser drops it for the animation's whole duration.
  const anim = await page.evaluate(() => {
    const el = document.querySelector(".ng-landcard") as HTMLElement;
    const cs = getComputedStyle(el);
    const name = cs.animationName;
    const frames: Array<{ at: string; transform: string }> = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRule[] = [];
      try {
        rules = Array.from(sheet.cssRules || []);
      } catch {
        continue; // cross-origin sheet
      }
      for (const r of rules) {
        if ((r as any).type !== CSSRule.KEYFRAMES_RULE) continue;
        if ((r as CSSKeyframesRule).name !== name) continue;
        for (const kf of Array.from((r as CSSKeyframesRule).cssRules))
          frames.push({
            at: (kf as CSSKeyframeRule).keyText,
            transform: (kf as CSSKeyframeRule).style.transform || "",
          });
      }
    }
    // Replay the actual CSS animation and sample its rectangle, including the
    // final resting frame. Native reader coordinates use transform:none; the
    // older fixed home still uses translateX(-50%). Both must stay centred.
    el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
    const animation = el.getAnimations().find(a => (a as CSSAnimation).animationName === name)!;
    animation.pause();
    const duration = Number(animation.effect!.getTiming().duration), centres: number[] = [];
    for (const fraction of [0, .25, .5, .75, .999, 1]) {
      animation.currentTime = duration * fraction;
      const rect = el.getBoundingClientRect(); centres.push(rect.left + rect.width / 2);
    }
    animation.finish();
    const rest = el.getBoundingClientRect();
    return { name, frames, centres, restingCentre: rest.left + rest.width / 2, native: el.hasAttribute('data-reader-game-part'), centring: getComputedStyle(el).transform };
  });

  expect(anim.name, "the card animates on entry").not.toBe("none");
  expect(
    anim.frames.length,
    `@keyframes ${anim.name} was found`,
  ).toBeGreaterThan(0);
  if (anim.native) expect(anim.centring).toBe('none');
  else expect(anim.centring, "the fixed home centres by a transform").toContain("matrix");
  for (const centre of anim.centres) expect(Math.abs(centre - anim.restingCentre), "the card never jumps sideways during entry or when it finishes").toBeLessThanOrEqual(1);
  // every frame that touches transform must still shift the card half its width left
  const dropped = anim.frames.filter(
    (f) => f.transform && !/-50%/.test(f.transform),
  );
  expect(
    dropped,
    `@keyframes ${anim.name} frames drop the centring translateX(-50%): ${JSON.stringify(dropped)}`,
  ).toEqual([]);
});

test("cold start: a payload arriving after the question was answered never re-asks it", async ({
  page,
}) => {
  // CANON GUARD. Mastery is recall-proven and an MC answer is scored once; re-mounting a card the
  // player has already answered would hand out a second attempt at the same credit. So the
  // backfill is only allowed to fill a card that has never shown a question — everything else is
  // frozen, including a question already on the table (reshuffling it mid-read would be worse
  // than the missing definition it would add).
  const j = journey(page);
  await j.boot("/", { keepTutorial: true });
  await j.land("Mount Top"); // decks present from the start: the question is there immediately
  await expect(page.locator("[data-land-q]")).toHaveCount(1);
  await page.evaluate(() =>
    document
      .querySelector("[data-land-q]")!
      .setAttribute("data-identity-probe", "1"),
  );
  await j.openQuestion(); // U47 d: the answers lay out once the question is taken up
  await page.locator("[data-land-mc-opt]").first().click();
  await j.expectBeat("land_q_answered");
  const answered = await read(page);

  // a late payload event fires (in production: the dossier payload, or a re-entrant ready hook)
  await page.evaluate(() => {
    const a = (window as any).__neural;
    a.onFlashcardsReady();
    a.onContentReady();
  });

  expect(
    await page.locator("[data-land-q][data-identity-probe]").count(),
    "the answered question block is the SAME element — nothing re-mounted it",
  ).toBe(1);
  expect((await read(page)).qShown, "and no second question was shown").toBe(
    answered.qShown,
  );
  expect(
    await page.evaluate(
      () =>
        (window as any).__neural.beats.filter(
          (b: any) => b.beat === "land_q_answered",
        ).length,
    ),
    "so no second answer could be scored",
  ).toBe(1);
});
