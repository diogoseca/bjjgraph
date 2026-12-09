import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
// THE STATE'S NAME OUTRANKS THE ANNOUNCER — the ordering gate for the app's on-screen type
// hierarchy (v1.138.0).
//
// Owner, watching a roll: "the announcement ... is larger than the current label of the current
// node, and it shouldn't be the case. The current node is the fucking URL of the page ... it
// should be absolutely the biggest text that's shown on this page, not the announcement."
//
// It was: the announcer shipped at 22px straight from the original design import and the focused
// pair label at 18px, so a transient status line outranked the state it was describing by 1.22x.
// That label is the ONLY place the current node is named during a roll — `renderLandCard`
// deliberately carries no header (v1.101.1) *because* "the graph names the focused node beside
// it" — so the inversion left the page's subject as the second-largest thing on its own screen.
//
// WHY A UNIT AND NOT ONLY A JOURNEY. Before this file, setting the announcer to 40px and the
// label to 6px turned ZERO specs red across every journey, gen spec, probe and unit in the repo:
// nothing anywhere asserted either size, or the relation between them. This runs in
// `npm run test:units` (ci-validate.yml, every PR) with no browser, so the ordering can never
// silently invert again. e2e/journeys/announcer-coherence.spec.ts covers what this cannot —
// the RENDERED sizes, through a real cascade and the render's own published output.
//
// THREE COUPLINGS, one question each:
//   1. the announcer must read BELOW the name, at every breakpoint;
//   2. the draw, `richLabel` and `_labelWidthPx` must all read `nameFontPx(n)` — that trio was
//      hand-copied literals, and `dual-pair.spec.ts` measures `_labelWidthPx`, NOT the render, so
//      a drift there mis-frames the phone with every existing test still green (CLAUDE.md 6.5);
//   3. the template's inline size is a first-frame guess and must stay a plain literal, because
//      `_applyTypeScale` overwrites it — if it ever grows a `{{ }}` or a breakpoint, this file's
//      reading of it is wrong and it should fail loudly rather than pass on a stale parse.
//
// `new Component({})`, NOT `Object.create(Component.prototype)`: these are class FIELDS, which
// live on the instance, so the prototype route reads `undefined` and every comparison below would
// compare undefined against undefined — a check that never ran, reporting clean (CLAUDE.md 6.6).
//
// Run: node --test tests/neural_type_scale.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "../neural/src/app.src.jsx");
const TPL = resolve(HERE, "../neural/src/xdc-template.html");
const WIRE = JSON.parse(
  readFileSync(
    resolve(HERE, "../source/quartz/static/neural/graph-data.json"),
    "utf8",
  ),
);
const src = readFileSync(APP, "utf8");
const tpl = readFileSync(TPL, "utf8");

const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(
  class DCLogic {},
  { createRef: () => ({ current: null }) },
);

/** The real instance at a given viewport width. `isMobile()` reads `this.W` (falling back to
 *  `window.innerWidth`, which does not exist here), so the width must be set explicitly. */
function at(width) {
  const a = new Component({});
  a.W = width;
  return a;
}

/** A recording 2D context: `draw()` runs unchanged, but no browser/GPU is required. */
function recordingContext(texts) {
  const state = {};
  const gradient = { addColorStop() {} };
  return new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "fillText")
        return (text, x, y) =>
          texts.push({ text: String(text), x, y, font: target.font });
      if (key === "measureText")
        return (text) => {
          const match = String(target.font || "").match(/([\d.]+)px/);
          const px = match ? parseFloat(match[1]) : 12;
          return { width: String(text).length * px * 0.55 };
        };
      if (key === "createLinearGradient" || key === "createRadialGradient")
        return () => gradient;
      return () => {};
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}

/** Run the real wire through the real ingest and canvas draw paths at one camera scale. */
function labelApp() {
  const a = at(495);
  a.props = {};
  a.settings = {};
  a.beats = [];
  a.track = () => {};
  a._saveProgress = () => {};
  a.get = (_key, fallback) => fallback;
  a.set = () => {};
  a.ingest(structuredClone(WIRE));
  const focus = a.nodes.find(
    (n) => n.t === "Trap and Roll from Mount" && n.role === "defender",
  );
  assert.ok(focus, "the reported defender node exists in the shipped wire");
  const partner = a.nodes[focus.pi];
  assert.ok(partner, "the reported node has its attacker pair");
  const texts = [];
  a.ctx = recordingContext(texts);
  a.H = 600;
  a.dpr = 1;
  a.alpha = 1;
  a.now = 10;
  a.startTime = 0;
  a.focusIdx = focus.idx;
  a.currentPos = focus.idx;
  a.playerRole = "top";
  a.paused = true;
  a.pulse = null;
  a.activeMove = null;
  a.optionIdxs = [];
  a.trail = [];
  a.ripples = [];
  a.anim = (_key, fallback) => fallback;
  // This harness records canvas text without a DOM. Seat-star DOM placement and input
  // are covered by e2e/journeys/seat-star.spec.ts, while the canvas labels stay real here.
  a._syncSeatStars = () => {};
  // ...and the same for the controls the map's names keep clear of (`_nameBlocks`, v1.275.0: DOM boxes): none here, the
  // whole canvas free. What it measures, and the names' layout against it, is e2e/journeys/map-names.spec.ts.
  a._nameBlocks = () => ({ blocks: [], l: 0, r: a.W, b: a.H, v: "" });
  a.cam = { cx: focus.x, cy: (focus.y + partner.y) / 2, vw: a.W / 3 };
  return { a, texts };
}

const WIDTHS = [320, 360, 390, 414, 640, 641, 768, 1024, 1280, 1440];

test("the announcer never outranks the name of the state it is describing", () => {
  let checked = 0;
  for (const w of WIDTHS) {
    const a = at(w);
    const name = a.nameFontPx();
    const ann = a.announcerPx();
    assert.ok(
      Number.isFinite(name) && name > 0,
      `${w}px: nameFontPx() must be a real size, got ${name}`,
    );
    assert.ok(
      Number.isFinite(ann) && ann > 0,
      `${w}px: announcerPx() must be a real size, got ${ann}`,
    );
    // a full step, not a rounding: the owner asked for a hierarchy you can see, and 1px is not one
    assert.ok(
      ann <= name / 1.15,
      `${w}px: the announcer (${ann}px) must read clearly below the state's name (${name}px)`,
    );
    checked++;
  }
  // POSITIVE COVERAGE (CLAUDE.md 6.6): "matched nothing" must never look like "all fine"
  assert.equal(
    checked,
    WIDTHS.length,
    "every viewport in the table must have been checked",
  );
});

test("the phone keeps the label size its width bound was measured at", () => {
  // e2e/journeys/dual-pair.spec.ts asserts `labelRight < W` at 320/360/390 from the UNTRIMMED
  // `_labelWidthPx`, and measured (tests/artifacts/_label_size_probe.mjs) 320px admits at most
  // 19px before that journey goes red (in e2e-full; it left the deploy gate at v1.263.0). Growing this without re-running that probe is the
  // failure this test exists to make loud.
  assert.ok(
    at(320).nameFontPx() <= 19,
    "320px: the narrow label size must stay inside dual-pair.spec.ts's bound",
  );
  assert.equal(
    at(640).nameFontPx(),
    at(320).nameFontPx(),
    "one narrow value up to isMobile()'s own 640px edge",
  );
  assert.ok(
    at(641).nameFontPx() > at(640).nameFontPx(),
    "…and the wide step must actually be a step",
  );
});

// U261 a (owner, 2026-12-07): "on a phone the current name is 22.5 px when it fits the screen, else 18". The fit is
// `_labelWidthPx` at 22.5 against the room a phone's framing leaves it (`rollCamTarget`: the orb's margin, the pair's wider
// orb at the roll's zoom, its focus mark x1.28 to its middle and its widest ring x3 past it, which the label clears (`halfW`):
// U261-R1, the reader's finding 2, where the first cut's x1.28 twice cut names that a dealt move's x2.4 ring pushed 3.9px on),
// the gap and the edge's 12px. The widths here are stubbed so the rule itself is read; the drawn sizes and the 320px bound on
// the real names are dual-pair.spec.ts, map-names.spec.ts and phone-name-fit.spec.ts.
// MUTANTS (each red here after a clean control): the fit's comparison inverted; the orb term dropped (the 1px-over case); the
// first cut's x1.28 twice (1.024 for 1.712 in the source: the 1px-over case).
test("a phone draws a name that fits at 22.5px and one that would run off at 18px", () => {
  const a = at(390);
  a.graphW = 4000;
  a.nodes = [{ idx: 0, r: 20, pi: 1 }, { idx: 1, r: 24, pi: 0 }];
  let wide = 0;
  a._labelWidthPx = (_n, px) => { assert.equal(px, 22.5, "the fit is measured at the size it would be drawn at"); return wide; };
  const orb = (1.28 + 3) * 24 * Math.max(0.4, Math.min(1, 2 * a.ROLL_ZOOM)) * a.W / a.graphW / a.ROLL_ZOOM;
  const room = a.W - a.NG_LABEL_LEFT_MIN - 23 - orb;
  wide = room - 1;
  assert.equal(a.nameFontPx(a.nodes[0]), 22.5, "a name 1px inside its room is drawn at 22.5px");
  wide = room + 1;
  assert.equal(a.nameFontPx(a.nodes[0]), 18, "a name 1px past its room (the pair's wider orb counted, its widest ring past it) is drawn at 18px");
  assert.equal(a.nameFontPx(), 18, "with no node to measure, the bound");
  a.W = 1024;
  assert.equal(a.nameFontPx(a.nodes[0]), 30, "a computer's name is 30px whatever its length");
});

test("the draw, richLabel and _labelWidthPx all read nameFontPx() — no hand-copied mirrors", () => {
  // CLAUDE.md 6.5: `_labelWidthPx` is a MEASUREMENT of what the draw will do, and dual-pair.spec.ts
  // reads the measurement rather than the render — so a literal re-appearing at any of these three
  // sites is invisible to every other gate in the repo.
  const sites = [
    // U261 a (2026-12-07): the size is the NODE's on a phone, so each site passes the node it draws
    [/const namePx = focused \? this\.nameFontPx\(n\) : 15;/, "pair-group draw"],
    [
      /const rNamePx = big \? this\.nameFontPx\(n\) : 13;/,
      "richLabel big branch",
    ],
    [/_labelWidthPx\(n, px = this\.nameFontPx\(n\)\) \{/, "_labelWidthPx"],
  ];
  for (const [re, what] of sites) {
    assert.equal(
      (src.match(re) || []).length,
      1,
      `${what} must read nameFontPx() exactly once`,
    );
  }
  // and the literal that used to live there must be gone from every canvas font string
  assert.equal(
    (src.match(/ctx\.font = \(?(?:big|focused) \? "700 18px /g) || []).length,
    0,
    "no canvas label may hard-code the old 18px focus size",
  );
  // the drawn size must be PUBLISHED, or the journey gate has to re-type it and would agree with
  // a broken build by construction (CLAUDE.md 6.3)
  assert.match(
    src,
    /_lastPairLabel = \{[^}]*namePx: namePx/,
    "_lastPairLabel must publish namePx",
  );
  assert.match(
    src,
    /_lastRichLabel = \{[^}]*namePx: rNamePx/,
    "_lastRichLabel must publish namePx",
  );
});

test("a qualified focus keeps separate, compact subtitle rows across label LODs", () => {
  const { a, texts } = labelApp();

  a.draw();
  const split = a._lastPairLabel;
  assert.ok(a._lodK > 0.5, `the pair must be split, got LOD ${a._lodK}`);
  assert.ok(split, "the real pair renderer emitted a focused label");
  assert.equal(split.main, "Trap and Roll");
  assert.equal(split.qual, "from Mount");
  assert.equal(split.sub, "DEFENDING");
  assert.equal(split.above, false, "DEFENDING is the lower role");
  assert.equal(
    split.subY - split.qualY,
    split.qualY - split.nameY,
    "the qualifier and lower role use the same compact baseline rhythm",
  );
  assert.ok(
    texts.some((row) => row.text === "Trap and Roll"),
    "the split canvas drew the short title",
  );
  assert.ok(
    texts.some((row) => row.text === "from Mount"),
    "the split canvas drew the qualifier",
  );

  texts.length = 0;
  a.cam.vw = a.W; // scale 1: below pairGroup's merge threshold
  a.draw();
  const merged = a._lastRichLabel;
  assert.ok(a._lodK < 0.5, `the pair must be merged, got LOD ${a._lodK}`);
  assert.equal(a._lastPairLabel, null, "the split-pair renderer stood down");
  assert.ok(merged, "the real merged renderer emitted a focused label");
  assert.equal(merged.name, "Trap and Roll", "the title stays short");
  assert.equal(
    merged.qual,
    "from Mount",
    "the origin remains its own subtitle",
  );
  assert.ok(
    merged.qualY > merged.nameY,
    "the qualifier baseline is below the title",
  );
  assert.ok(
    texts.some((row) => row.text === "Trap and Roll"),
    "the merged canvas drew the short title",
  );
  assert.ok(
    texts.some((row) => row.text === "from Mount"),
    "the merged canvas drew the qualifier",
  );
  assert.ok(
    !texts.some((row) => row.text === "Trap and Roll from Mount"),
    "no canvas row recomposes the qualifier into the title",
  );
});

test("the template's announcer size is a first-frame guess the app overwrites", () => {
  const row = tpl.match(/<div ref="\{\{ evTextRef \}\}" style="([^"]*)"/);
  assert.ok(
    row,
    "the announcer text row must still be findable in xdc-template.html",
  );
  const px = row[1].match(/font-size:([\d.]+)px;/);
  assert.ok(
    px,
    `the announcer row must carry a plain px font-size, got: ${row[1].slice(0, 60)}`,
  );
  const guess = parseFloat(px[1]);
  // it is never READ by the app, but a guess further from the truth than the step it is guessing
  // means a visible reflow on the first resize — so pin it to the wide value it stands in for.
  assert.equal(
    guess,
    at(1280).announcerPx(),
    "the first-frame guess must match announcerPx() at desktop width",
  );
  assert.match(
    src,
    /_applyTypeScale\(\)/,
    "…and _applyTypeScale must exist to overwrite it",
  );
  assert.match(
    src,
    /resize\(\)\s*\{[\s\S]*?this\._applyTypeScale\(\);[\s\S]*?\n  \}/,
    "_applyTypeScale must be driven from resize(), which is where this.W is set",
  );
});
