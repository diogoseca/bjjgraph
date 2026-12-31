// The complete published article is the source of truth. This module is deferred:
// content arrivals prepare dormant controls; game articles load after the real hand.
// Film has dedicated normal-home and section preferences; legacy keys remain in storage.
// D-338 retired Focus on reading: `readingFocus` and its reading* overrides are never read
// again (a settings key can never be deleted, §6.6), so a saved Focus cannot strand anyone.
// v1.253.0 (owner, U114 a, 2026-11-09: "retire those 2 components"): the article's ✕ and the shelf were the only writers of readerBook,
// landMap and landFeedback, so those three are never read again either: a saved "off" can strand nobody. The article-away map view,
// hiding the map and hiding the game's feedback went with them (his call).
import { ngIntroMet } from "./intro-draw.src.js";
import { sectionsLook } from "./sections-look.src.js";
export { sectionsLook };   // (for the dashboard, which can be opened before a reader is: settings-ui.src.js)
import { sectionLine } from "./section-line.src.js";
import { ngIntroWanted } from "./intro-ask.src.js";
import { NG_METER, NG_METER_PAGE, ngMeterYM, ngMeterMonth, ngMeterSite, ngMeterRead, ngMeterAdd, ngMeterHalf, ngMeterCounts, ngMeterCards, ngMeterCardsLine, NG_WALL_SHOWN, NG_WALL_ACTION, NG_WALL_ACTIONS, NG_WALL_HOST, ngWallProps, NG_EDGE_MS } from "./meter.src.js";
// METER1: the session replay and autocapture skip any element carrying the app's no-capture class (`NG_NO_CAPTURE` in app.src.jsx,
// the same string; the eager constant cannot reach this bundle), so the meter's count line and its wall's panel are never recorded.
const NO_CAPTURE = "ph-no-capture";
let meterSaid = false;   // the meter's fail-open warning, said once a page (`meterFault`)
// WALL2: an account's "is it unlimited?" answer, once per page load per account (`unlimited`); never stored
const unlimitedOf = new Map();
// a promise's answer, or null once `ms` have passed (the promise goes on; nobody reads it)
const bounded = (ms, p) => Promise.race([p, new Promise(r => setTimeout(r, ms, null))]);
const GAME_KEYS = { film: "landFilm", card: "landCard", hand: "landHand" };
const CONTENT = /^\/(Positions|Transitions|Submissions|Principles|Learning|Systems)(?:\/|$)/i;
const ROLES = /\/(Top|Bottom|Attacker|Defender)$/i;
// An exchange's picture (`shot`): the widest, in times the roll's own zoom (a whole exchange fits it in 6 of 10 on a phone and in half on a
// computer; it took up to 24 times), but as far out as a place may stand (`far`, in map widths: place-view.src.js's `VIEW.far`) where it begins so wide; the calm round the places (left, top, right, foot, in px: map-light.src.js's `NG_LIGHT.calm`), and how many
// seconds it goes ahead of the light (what the camera's spring lags: 2 / 14, `trackW` in updateCamera)
const NG_SHOT = { max: 3, far: 0.42, calm: [34, 38, 34, 37], lead: 0.143 };
const REFERENCE = /^\/(Principles|Learning|Systems)\//;
const cleanPath = (path) => decodeURI(new URL(path, location.href).pathname).replace(/\.html$/, "").replace(/\/$/, "") || "/";
// WALL2: the reader opens only an address that resolves to the site's own origin (a path such as `//host/x` does not)
const own = (path) => new URL(path, location.href).origin == location.origin;
const pathRole = path => (path.split("/").pop() || "Guide") + " perspective";
// MORE2: a technique's article (and only one) carries its Related principles, from the concepts index asked for with the page.
// The article never waits for it (the review's L2, Cobbler's ruling): one drawn first gets the section when the index lands (`lateLinks`).
const TECHNIQUE = /^\/(Transitions|Submissions)\//;

// Shared with the deferred Settings UI. Persist semantic types, never a route,
// translated heading or ordinal. Additions do not delete old settings (§6.6).
export const SECTION_TYPES = [
  ["videos", "Video"], ["aka", "Also known as"], ["confused", "Often confused with"], ["definition", "Position definition"],
  ["overview", "How it works"], ["principles", "Essential principles"], ["principle-links", "Related principles"],
  ["recognition", "Recognition"], ["setup", "Setup"], ["prerequisites", "Prerequisites"],
  ["options", "Options and applications"], ["safety", "Safety guides"], ["mistakes", "Common mistakes"],
  ["escapes", "Escape paths"], ["favorable-outcomes", "Favorable outcomes"], ["outcomes", "Outcomes"],
  ["training", "Training"], ["statistics", "Statistics"], ["variations", "Variations"],
  ["role-comparison", "Role comparison"], ["top-summary", "From the top"], ["bottom-summary", "From the bottom"],
  ["attacker-summary", "As the attacker"], ["defender-summary", "As the defender"],
  ["assessment", "Self-assessment"], ["progress", "Progress markers"], ["integration", "Position integration"],
  ["sources", "Sources"], ["course", "Course"], ["related", "Related"], ["additional", "Additional reading"],
];
export function sectionShown(app, type, open = true) {
  return app.get("readerSection." + type, open) !== false;
}
// v1.438.0, the look `new` on a phone: a kind nobody here has closed or opened starts closed, its line saying what is inside, unless it is one of these:
// what one reads through, and what may hurt somebody. Asked, never stored.
const STARTS_OPEN = /^(videos|aka|confused|definition|overview|principles|safety)$/;
// Group aliases by their semantic type; identity aliases below ship each name only once.
const SECTION_IDS = Object.fromEntries(Object.entries({
  "videos": "film-study official-preview",
  "overview": "overview definition",
  "definition": "state-invariants",
  "aka": "also-known-as",
  "confused": "often-confused-with",
  "principles": "key-principles building-blocks key-takeaways",
  "recognition": "recognition-cues",
  "setup": "setup-requirements conditions",
  "prerequisites": "prerequisites fit",
  "options": "defensive-options execution-steps common-counters opponent-defense-patterns decision-tree applications where-to-apply how-to-apply coverage",
  "safety": "safety-considerations",
  "mistakes": "common-mistakes mistakes-to-avoid mistakes",
  "escapes": "escape-paths",
  "outcomes": "possible-outcomes outcomes terminal-state",
  "training": "exercises training-drills training-progressions practice how-to-practice training",
  "variations": "variations-and-setups variants-and-adaptations variations variants",
  "assessment": "knowledge-assessment self-assessment test-your-knowledge",
  "statistics": "position-metrics",
  "progress": "progress-markers",
  "integration": "position-integration",
  "related": "related related-content related-positions related-submissions related-techniques techniques from-positions",
}).flatMap(([type, ids]) => ids.split(" ").map(id => [id, type])));
for (const type of "favorable-outcomes role-comparison top-summary bottom-summary attacker-summary defender-summary sources".split(" ")) SECTION_IDS[type] = type;
const SECTION_ORDER = ["videos", "overview", "principles", "recognition", "setup", "prerequisites", "options", "safety", "mistakes"];
// Owner (2026-11-01, Side Control Bottom): "what people will probably care most about is 'What is side control
// bottom?'", then the principles; decisions and mistakes are "very nice", statistics go up, the overview "looks very
// boring", and prerequisites and training go down. Sections he did not name keep their place at rank 50, and a position's
// safety keeps its seat between options and mistakes (S1 a moved only a submission's guide). Position pages only: the reader
// sorts the article, so this is the live order; the templates' order is what a no-JS page shows.
const POSITION_ORDER = "videos aka confused definition principles options safety mistakes statistics overview prerequisites training".split(" ");
// MORE2 (the owner's U269 a, 8 Dec 2026, building the MORE1 sheets he saw: "mistakes first, related principles one tap away"; his
// note: "related principles ... should show after essential principles"). A TECHNIQUE's article (a transition or a submission, either
// role or the hub) reads What it is, then its common mistakes, then its essential principles and the principles that name it, then
// the rest as before. A submission's guide still goes last (S1 a, `rank`). Positions and reference pages keep their orders above.
// Pinned by e2e/journeys/related-principles.spec.ts.
const TECHNIQUE_ORDER = "videos overview mistakes principles principle-links recognition setup prerequisites options safety".split(" ");
// Where both stand nobody is on top. The data has a top and a bottom for every place and no mark for these, so they are told by name.
const UPRIGHT = /^standing (?!guard)|clinch/i;
/** `b` comes after `a` in the page */
const stands = (a, b) => !!(a.compareDocumentPosition(b) & 4);
// `el` to its place beside `ref`, and the keyboard's focus stays in it: moveBefore never takes it out, so nothing is announced again; in a browser
// without it, a node taken out and put back has lost the focus, and what had it gets it back. `pane` stays where it is scrolled to: Chrome's
// moveBefore brings what has the focus into view at the next layout (987px at 1440x900), which the write asks for before it sets the place.
const put = (pane, ref, el, after) => {
  const box = ref.parentElement, had = document.activeElement, top = pane.scrollTop, own = box.moveBefore;
  if (own) box.moveBefore(el, after ? ref.nextSibling : ref); else after ? ref.after(el) : ref.before(el);
  if (el.contains(had)) { if (own) pane.scrollTop = top; else had.focus({ preventScroll: true }); }
};
// D-338 (owner): one close icon, the same on every width, and a closed section becomes a
// light label (its glyph above its name, no box). Both faces live in the one toggle and CSS
// shows the face that matches [data-collapsed]: replacing a child between pointerdown and
// click would detach the mouse target and lose its first activation.
// U11 (owner, 2026-10-21): sections no longer have icons. A closed one reads as its greyed name followed by
// an eye with a slash, so people understand it is hidden.
const EYE_OFF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 3l18 18"/></svg>';
// MORE2: "open in a new tab", the small icon right of a related principle's name
const NEW_TAB = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6m0-6-9 9m7 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
function eyeOff() { const icon = element("span", { class: "ng-section-eye", "aria-hidden": "true" }); icon.innerHTML = EYE_OFF; return icon; }
// HIDESEC2 (owner, U131, 2026-11-11: "b2, Settings own it, with the message in place"; his note: "This is also valid for other sections
// that are closed ... and the name of the section should be bold or some other style to differentiate it from the other text in the
// sentence"). A part's ✕ (Moves, Questions, the video, any article section) hides it and leaves nothing behind: no label, no "Hidden
// sections" fold. Settings > Rolling owns the way back (Bottom of the screen; Article sections), and where the index shows (1440), its row
// still reopens a part. In the part's own place a message says so for five seconds: the part's name in bold, "Settings" a press that opens
// Settings at that part's switch, and Undo. A part a map tap took away for this landing keeps its label (paintPart): no switch can bring
// a one-landing hide back.
// THE PRESS RULE. HIDESEC1 measured b2's first build: when the message left, what stood under it moved up a line, and a press aimed at
// Undo landed on the moved neighbour (a film button at 1440, prose at 390). The claim now is that a press aimed at a message never lands
// on something else: (1) a message never leaves while a mouse is over it, a pointer is down on it, or it holds focus; (2) leaving, it
// fades and its controls stop taking presses, but its place stays and takes a press itself, which brings the message back; (3) the places
// close only once every message has left and gone quiet, so no message moves while one stands; (4) for SHIELD_MS after they close, a
// press that starts inside a closed place is swallowed whole (shield). Several closed in a row: one message per part, each in its place.
// Pinned by e2e/journeys/hidden-sections.spec.ts.
const NOTICE_MS = 5000, AGAIN_MS = 2000, FADE_MS = 400, QUIET_MS = 400, SHIELD_MS = 400;
// A message moves focus to its Undo only after a key press, so a mouse or a finger never sees a ring.
let byKey = false;
// v1.438.0, THE LOOKS THAT FOLD (`accordion`, `new`; sections-look.src.js): the whole head is the press, 44px high from edge to edge, an arrow at its
// right end. A closed section stays as its head, so nothing has gone: no message, no way back to look for. Its text stays findable by the
// browser's own search where the browser can do that (`hidden="until-found"`), and is printed. What was closed in one look is closed in every other.
// Pinned by e2e/journeys/section-looks.spec.ts.
function faces(type, title) {
  const close = element("span", { class: "ng-section-x", "aria-hidden": "true" }, "✕");
  const label = element("span", { class: "ng-section-closed" });
  label.append(element("span", {}, title), eyeOff());
  return [close, label];
}

// Thirty and eleven call sites; the bundle shortens locals but keeps a property name whole, and the deferred cap is exact.
const rect = el => el?.getBoundingClientRect();
const listen = (el, ...args) => el.addEventListener(...args);
// `neural_section_seen` has been sent (`seeSection`). This file is loaded once a page load, so once a visit, whatever the app does with its reader.
let sectionSeen = false;
function element(tag, attrs = {}, text = "") {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.textContent = text;
  return node;
}
// v1.254.0, the ghost press: a background tap closes the card and its "Show Questions" label takes the card's place at once, so on
// touch the click that ends the same tap (hit-tested after the layout moved) landed on the label and reopened the card (768x1024,
// 1 landing in 8 at "/"). A pointer's click counts only if its own pointerdown was on the button; a key's (detail 0) always does.
// A mouse cannot tell: its click goes to the common ancestor of where it went down and up.
let downOn = null;
const down = (event) => { downOn = event.target; };
function button(label, action, attrs = {}) {
  const node = element("button", { type: "button", ...attrs }, label);
  node.style.pointerEvents = "auto";
  document.addEventListener("pointerdown", down, true);
  listen(node, "click", (event) => { event.stopPropagation(); if (!event.detail || node.contains(downOn)) action(event); });
  return node;
}

// WALL2: the self-host line at the foot of the app's wall (meter.src.js `NG_WALL_HOST`; the edge writes the same line on its own wall)
function hostLine() {
  const line = element("p", { class: "ng-wall-host" });
  line.append(element("a", { href: NG_WALL_HOST.href, target: "_blank", rel: "noopener", "data-wall-host": "" }, NG_WALL_HOST.text));
  return line;
}

export async function installReader(app) {
  // Measure only styled chrome. A bare nav initially lays out at the top of the
  // wrap; reserving that rectangle would move the hand above the viewport and
  // poison the camera's tighten-only band cache before the CSS arrives.
  if (!await app._ensureReadCSS()) throw new Error("Reading styles could not be loaded.");
  if (app._reader || app.__ngDestroyed) return;
  sectionsLook(app);
  const reader = app._reader = new Reader(app);
  app._readerFailed = false;
  // Game intent is explicit. Restoring a layer, closing Browse or leaving Focus is
  // deliberately absent from these lifters: none of those actions starts a roll.
  for (const name of ["rollFromPosition", "stageRollAt", "startRoll", "resetRoll"]) {
    const original = app[name];
    app[name] = function (...args) {
      // D-318 U6a: the other half replaces the reading role switch, including
      // its history and dormant intent. Other map navigation keeps its owner.
      const node = name === "stageRollAt" && this.nodes[args[0]];
      if (reader.intent && node?.pi === this.focusIdx) {
        let path = this._nodeUrlPath(node.idx);
        if (!ROLES.test(path)) path += "/" + (node.ty === "positions" ? "Top" : "Attacker");
        return this._readArticle(path);
      }
      if (!reader.seating) reader.leaveReading();
      return original.apply(this, args);
    };
  }
  const activate = app.activateOption;
  // The one question, asked once (FOLLOW2): `_canPlay` is `activateOption`'s own guard, the option's reach included. A copy
  // of that guard stood here, without the film theater's clause; a play that is refused begins nothing.
  app.activateOption = function (opt, pick, card, inspect, key) {
    if (!inspect && this._canPlay(opt, card, key)) reader.beginPlay();
    return activate.call(this, opt, pick, card, inspect, key);
  };
  const execution = app.executionCard;
  app.executionCard = function (opt) {
    const card = execution.call(this, opt), row = this.optionsRef.current;
    if (card && row?.parentElement === reader.game) {
      const shown = this._optionCards.find(c => c.opt === opt).card;
      // Escape owns the reservation's lifetime (arrival, resize or deliberate
      // reading). Native flow carries measured row/height instead of a fixed
      // preview push, including the selected card's group-label clearance.
      const box = rect(row), game = rect(reader.game);
      card.style.marginTop = rect(shown).top - box.top - parseFloat(getComputedStyle(row).paddingTop) + "px";
      card._ngDock.bottom = window.innerHeight - box.bottom;
      card._ngDock.reader = { rowTop: box.top - game.top, height: game.height, rowHeight: box.height };
    }
    return card;
  };
  // An answer starts play on the SAME question and hand; rebuilding would lose
  // its grade or pay it twice. Inspecting an opponent's option is still reading.
  const answered = app._landAnswered;
  app._landAnswered = function (...args) {
    const result = answered.apply(this, args);
    reader.beginPlay();
    return result;
  };
  const attempt = app.enterAttempt;
  app.enterAttempt = function (...args) { reader.beginPlay(); return attempt.apply(this, args); };
  // METER1: the allowance's one config, where journeys read it and flip `countRollLandings` both ways (reading-meter.spec.ts),
  // and its counters (`_meterStat`: decisions made with the meter on, pages counted, walls built, faults it fell open on), which
  // every meter journey asserts so that none can pass with the meter doing nothing.
  // A grade, or a deck landing, can master a page: a walled one opens in place (`unwall`). A counted one gives its credit back by
  // itself: the count is read as the opened pages NOT mastered now (`meter`), so nothing needs writing when a deck is learned.
  app._meterCfg = NG_METER;
  app._meterStat = app._meterStat || { decided: 0, counted: 0, walled: 0, free: 0, faults: 0, unlimited: 0 };
  const knowledge = app._publishKnowledge;
  app._publishKnowledge = function (...args) { const result = knowledge.apply(this, args); reader.unwall(); return result; };
  const apply = app._applyLayers;
  app._applyLayers = function (...args) { const result = apply.apply(this, args); reader.sync(); return result; };
  const deck = app.setDeckOpen;
  app.setDeckOpen = function (...args) {
    const result = deck.apply(this, args);
    if (!args[0] && reader.intent) reader.lightReference();
    return result;
  };
  for (const name of ["expandClip", "collapseClip"]) {
    const original = app[name];
    app[name] = function (...args) {
      // D-353: a play is the player's own input and settles a pinned landing, as grading does. Every
      // clip opens in the theater since VID1 (until v1.280.0 a reference clip opened in place), and the
      // landing still settles. No sync here: moving a film that just started could pause it.
      if (name === "expandClip") this._readerPin = null;
      const result = original.apply(this, args); reader.layout(); return result;
    };
  }
  const scroll = app._readApply;
  app._readApply = function (...args) { const result = scroll.apply(this, args); reader.layout(); return result; };
  const pageDeck = app._updateLandDeck;
  app._updateLandDeck = function (...args) {
    const result = pageDeck.apply(this, args);
    // A new page starts at the deck's top. Since D-338 put Videos and Moves above Questions
    // that is the card's own top edge, never the flow's (which would scroll the deck away).
    if (reader.gamePage != null && this._landPage != null && reader.gamePage !== this._landPage) {
      const root = reader.root, top = this._landEl ? rect(this._landEl).top - rect(root).top + root.scrollTop - 6 : 0;
      root.scrollTop = Math.min(root.scrollTop, Math.max(0, top));
    }
    reader.gamePage = this._landPage;
    return result;
  };
  const readKey = app._readKey;
  app._readKey = function (event) { return reader.gameKey(event) || readKey.call(this, event); };
  // The reader's parts reopen from their own labels; a dock the app built before this module arrived goes.
  app._layerDockEl?.remove(); app._layerDockEl = null;
  // HIDESEC1 b: a part's own ✕ is the one handle that asks for the message (src "x"); Settings and Undo do not.
  const layer = app.setLayer;
  app.setLayer = function (name, on, src) {
    const result = layer.apply(this, arguments);
    // D-351's own rule: closing the card settles a pinned landing. _readerHold's release asks for the card to still exist, which the ✕
    // removes first, so the pin outlived the close and kept the closed card's old top: the message, then the film, stood 4px into
    // Moves' band (card-close-gap.spec.ts's 1440 control, on a landing the hold had pinned). Measured: dev's run was simply unpinned.
    if (result && name === "card" && on === false) this._readerPin = null;
    if (result && src === "x" && on === false) reader.notice(name === "film" ? "videos" : name);
    // WIDTH5 (13 Nov 2026): a part shown again ends the press window (`shield`). The window keeps a press aimed at a message that has just
    // gone from landing on what moved into its place; a part brought back by Settings or Undo is the player's own act, not something that
    // moved, and it comes back where its message stood: under p5's wider message, Moves' close (362-386 at 390) is inside that place, so
    // a tap on it within the window was swallowed (hidden-sections.spec.ts, "several closed in a row"). WAS: the window ran its 400ms out.
    else if (result && on !== false) reader.shields = [];
    return result;
  };
  // HIDESEC2 with free roam (#370, v1.256.5): `_putReaderAway` hides the reader by visibility alone, so a message standing in it kept its
  // timers, and when its place then closed, the press window (shield) would have swallowed a press on the map, visible again under it.
  // Putting the article away takes every message with it, at once and with no window: nothing visible moves under a hidden reader.
  const putAway = app._putReaderAway;
  if (putAway) app._putReaderAway = function (away) { if (away) reader.dropNotices(); return putAway.apply(this, arguments); };
  // THE READER'S PAGE-WIDE LISTENERS GO WITH IT (LEAK1, v1.298.1): one AbortController a reader (`reader.life`), aborted in
  // `destroy()`; every listener this reader adds to document or window passes its signal (`on`, and `this.life` in the class)
  const life = reader.life = new AbortController();
  const on = (target, type, fn, opts) => target.addEventListener(type, fn, { ...(typeof opts === "boolean" ? { capture: opts } : opts), signal: life.signal });
  on(document, "keydown", () => { byKey = true; }, true);
  on(document, "pointerdown", () => { byKey = false; }, true);
  // THE SECTION AN ADDRESS ASKED FOR (`askedSect`, layoutNow) is held until the player's first own input, wherever it is, and then never again (v1.435.8, `freeSect`): a wheel, a
  // finger, a key, a press on the map or a card.
  // A scroll the hold did not write (the bar's, a screen reader's) says the same by itself, in the reader's scroll listener.
  on(reader.root, "scroll", () => { reader.giveBack(); reader.spy(); }, { passive: true });
  for (const type of ["wheel", "pointerdown", "keydown"]) on(window, type, () => reader.freeSect(), { capture: true, passive: true });
  // A WHEEL IN THE STRIP BETWEEN TWO CARDS IS THE PAGE'S (v1.438.0): the map shows in it, 16 px between the moves and what stands under them, and a
  // mouse there met the map: the page stood still under the pointer and the map was pulled smaller. The browser scrolls only what the pointer meets,
  // so the page is moved here, as the row's own glide is. Only where the page is met close above and close below: beside the cards the wheel is the
  // map's. Only the wheel: a press in the strip stays the map's, and closes the page. On a touch screen what is met is the page's ground, never the
  // canvas, and the wheel between the cards is the map's there (`ground`; touch-scroll.spec.ts). The ground lies under the whole window, so "the page
  // close above and below" says nothing there: the canvas must be the event's target AND what the browser meets at the pointer (an event handed to the
  // canvas has the first alone; one of a scroll that began on a card has the second alone, and the browser moves the page itself). strip-wheel.spec.ts.
  on(app.wrapRef.current, "wheel", (event) => {
    const { clientX: x, clientY: y, deltaX, deltaY, deltaMode } = event, at = (d) => document.elementFromPoint(x, y + d), page = (d) => reader.root.contains(at(d));
    if (event.target !== app.canvas || at(0) !== app.canvas || event.ctrlKey || Math.abs(deltaX) > Math.abs(deltaY) || !page(-17) || !page(17)) return;
    event.preventDefault(); event.stopPropagation();
    reader.root.scrollBy(0, deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? innerHeight : 1));
  }, { capture: true, passive: false });
  for (const type of ["pointerdown", "mousedown", "touchstart", "pointerup", "mouseup", "touchend", "click"]) {
    // #372's review (D4): a window touch listener that is not passive holds every touch scroll on the page for the main thread. Only
    // the click and the pointer's own events are cancelled; a touch event is stopped, never cancelled, so it can stay passive.
    on(window, type, event => reader.shield(event), { capture: true, passive: type.startsWith("touch") });
  }
  // UXLAB #25 (owner, 2026-12-04: "Sidebar closes on a press outside it"): THE PRESS-OUTSIDE PAIR. While the drawer shows, a CLICK
  // outside it closes it, as its ✕ does: a primary press that lifts within 6px of where it went down, and it goes on to what it was on
  // (a button, a card). A press on the MAP (its canvas) is the app's tap router's (`attachInput`, `end`: a tap closes the drawer
  // there, and on the bare map that is all it does, U259 a); this pair takes every other press, and is deferred with the
  // reader, whose install comes with the first page (a landing's, an article's): before it nothing outside the drawer can be pressed
  // but the map. Capture phase: the wrap's pointer capture (§6.1) retargets the pointerup, so only the pointerdown's target is read.
  // NOT OUTSIDE: the drawer's own column (it runs the full height from the left: whatever lies over it there, a toast over its top,
  // the reward card on a phone, is the drawer's too), its toggle
  // (`.ng-logo` closes it itself), the reader and its index, a menu or a dialog and what opens one (`aria-haspopup`: the seat star,
  // whose list menu works beside an open drawer, STAR1), a notice's own controls (`role=status`/`alert`: the reward card's ✕, the
  // account banner, the replay bar), the z ladder's deliberate screens (90-99: the modal, a list's menu, the play sheet; the account menu until v1.409.0), and a
  // press that closed a menu (`_pressAway`, as on the map: that press is the menu's). NOT WHILE THE DRAWER KEEPS (`_keepDrawer`,
  // the one predicate of every closer): Master the game (U258 a, owner 2026-12-07), a checkpoint and a session's deck (M1, PR
  // #513's independent reader, 7 Dec 2026): its drawer stays, whatever is pressed outside it.
  // AN APP FROM BEFORE THE DEPLOY HAS NO `_keepDrawer` (N1, PR #513's independent reader, Re-check 2): this file is fetched when
  // the first page comes (`_appAsset`, `?v=` the app's version) and the server holds only the new one, so a tab opened before
  // the deploy runs this pair against an app without it, and a bare call threw on every press while its drawer showed. There the
  // drawer KEEPS, so the pair never arms, as PR #518's M3 guards `_within` in master-list.js: that app never had the pair (dev's
  // reader closes nothing on a press outside the drawer), and its map's router never closes the drawer on a computer either. Its
  // `_practiceInDrawer` (the first cut of this guard) kept Master the game alone, so beside a list, a checkpoint or a session's
  // deck the pair closed what that app keeps, and a checkpoint was abandoned (the sync's verifier, 9 Dec 2026: dev's app with
  // this reader, a box beside the drawer).
  const keeps = () => app._keepDrawer ? app._keepDrawer() : true;
  let down = null;
  const inside = (t) => {
    for (; t; t = t.parentElement) if (t.matches(".ng-logo,.ng-reader,.ng-reader-toc,[role=menu],[role=dialog],[aria-haspopup],[role=status],[role=alert]") || getComputedStyle(t).zIndex >= 90) return true;
  };
  on(document, "pointerdown", (e) => {
    down = app.deckShown && !keeps() && e.isPrimary && !e.button && e.clientX > rect(app.drillRef.current).right && e.target != app.canvasRef.current && !inside(e.target) ? e : null;
  }, true);
  on(document, "pointerup", (e) => {
    const d = down; down = null;
    if (d && app._pressAway != d.timeStamp && e.pointerId == d.pointerId && Math.hypot(e.clientX - d.clientX, e.clientY - d.clientY) <= 6 && app.deckShown) app.setDeckOpen(false);
  }, true);
  reader.hooked = true; reader.publishCard(app._landEl);
  // EVERY ANSWER COUNTS AS ONE (v1.436.13): `neural_answer_given {correct}`, right or wrong, the first or a later one. The app's own
  // `neural_card_answered` goes out for a right answer with its first credit alone (`_noteKnowledgeCredit`), so whoever answered wrong and left read
  // as somebody who had done nothing. `_gradeKnowledge` is the one place an answer becomes a grade, whatever asked (a roll, the defence, the study
  // deck, a practice run): a clock that runs out, an answer looked at and a second press on one question grade nothing there, and send nothing here.
  // It listens from this file, so the first download carries nothing for it; what was answered before the file came is in the app's own record of the
  // page's answers and is told now. Through `track` as it is at that moment: the introduction lays its marks over it (intro-draw.src.js).
  // A hidden move's Yes or No and the blanks of Master the game are not graded there and have events of their own. answer-given.spec.ts.
  const grade = app._gradeKnowledge, given = (correct) => app.track("neural_answer_given", { correct });
  for (const a of Object.values(app._knowledgeAttempts || {})) given(a.correct);
  app._gradeKnowledge = function (key, card, correct, ...rest) {
    const result = grade.call(this, key, card, correct, ...rest);
    if (result.status === "applied") given(!!correct);
    return result;
  };
  // THE INTRODUCTION (v1.430.0, intro.src.js) ON AN ARTICLE: its one quiet line. The front page's story is asked for by the app itself, before
  // its first landing (`_introHold`). A file that does not come draws nobody, and the next page asks again.
  const show = (look, now) => import(app._appAsset("intro.js")).then((m) => m.ngIntro(app, look, now));
  app._introAgain = { met: () => ngIntroMet(), show };   // Settings' row
  if (ngIntroWanted(app)) show(new URLSearchParams(location.search).get("onboarding")).catch((e) => console.warn("[intro] could not load", e));
}

class Reader {
  constructor(app) {
    this.app = app;
    this.cache = new Map();
    this.noticeMap = new Map(); this.shields = [];
    this.renderSerial = 0;
    this.gamePage = app._landPage;
    this.interacting = false;
    this.trayBottom = 84;
    // _pushUrl changes the address without replacing Quartz's DOM. Only data-slug
    // identifies this cached article; location.pathname would reuse the wrong page.
    const slug = document.body.dataset.slug;
    if (slug && document.querySelector("article")) this.cache.set(cleanPath("/" + slug), this.extract(document));
    this.root = app._readerEl = element("section", { class: "ng-reader", "aria-label": "Reading", "data-reader": "", tabindex: "-1" });
    // WHO TAKES A PRESS IN THE COLUMN (v1.436.11, issue 583). The map is seen, and pressed, between the column's cards, so the column let every
    // press through (`pointer-events: none`) and its parts took theirs back. An iPhone's Safari gives a swipe to a scroller only if the scroller
    // itself takes presses: a finger on the article's text moved nothing, and once the moves and the video (layers of their own, which it does
    // scroll by) had left the screen the page stood still. SO ON A TOUCH SCREEN THE COLUMN TAKES PRESSES (`data-takes-touch`, written by the
    // layout, from the first one on), and what lies under its cards is `ground`, whose presses are the map's: a tap, a drag, a pinch, the wheel
    // (`_onMap`, app.src.jsx). Not a layer of its own for the text: whether such a layer is kept is Safari's to decide, not ours. A mouse is as it was.
    // NEITHER THE GROUND NOR THE COLUMN ANSWERS A PRESS ITSELF. A finger is wide, and the browser gives one that comes down a few pixels beside a
    // small control to the control, but only while what it really hit is no press target nearer than something that holds them both. Over the
    // canvas that is the wrap. With a click listener on the column, or a tab stop, it was the column: a finger beside the star or Search pressed the
    // bare map, the page closed and a roll under way was over. So the column's listeners are on its PARTS (below), never on it, and on a touch
    // screen it is no tab stop (the layout; it was the article's text and the game that took the keyboard anyway): touch-scroll.spec.ts.
    // (That is Chromium. An iPhone gives the PRESS to the finger's own point always and only the CLICK to a control near it, measured in its
    // simulator, 30 Dec 2026: there a finger 4 to 8 px beside Search presses the bare map and opens the search, with this ground as without it.
    // With a listener on the column the click was lost as well.)
    this.ground = element("div", { class: "ng-reader-ground", "aria-hidden": "true" });
    this.coarse = matchMedia("(pointer:coarse)");
    // Clicking question text gives subsequent keys to the game, rather than
    // the reading root's native document-key path.
    this.game = element("div", { class: "ng-reader-game", tabindex: "-1" });
    this.mediaHome = element("div", { class: "ng-reader-media-home", "data-land-media-slot": "" });
    this.articleEl = element("div", { class: "ng-reader-article" });
    this.root.append(this.ground, this.game, this.articleEl);
    // whose star the press under way began on (`stars`): only that one is clicked, not one the camera has brought under the finger since, and none
    // where the map takes no press just now (`_mapWaits`: a hand is coming there, the index has just left)
    app._on(app.wrapRef.current, "pointerdown", (event) => { this.starDown = !app._mapWaits?.(event) && event.target.star; }, true);
    // These controls exist before any article fetch finishes. A late title or
    // prose response must not insert a new toolbar above a live answer.
    // D-338 removed Focus on reading and Browse (the logo opens the same Explore pane).
    // The head keeps the page's h1 and, on reference pages, Study tools; bare, it has no box.
    this.head = element("header", { class: "ng-reader-head", "data-bare": "" });
    this.heading = element("h1", { tabindex: "-1" });
    this.tools = element("div", { class: "ng-reader-tools" });
    this.head.append(this.heading, this.tools); this.game.append(this.head);
    // D-338: no header names Moves or Questions. Each closes with its own ✕ (the hand's
    // and the card's); a closed one leaves this label in its place, which reopens it.
    this.gameSections = [["hand", "Moves"], ["card", "Questions"]].map(([part, title]) => {
      const id = "reader-" + part, card = element("div", { class: "ng-reader-closed-part", id, "data-collapsed": "false", hidden: "" });
      const toggle = button("", () => this.toggle(part), { "data-game-open": part, "aria-controls": id + "-body" });
      toggle.append(faces(part, title)[1]); card.append(toggle); this.game.append(card);
      return { part, type: part, title, id, card, toggle };
    });
    // It never moves after this (D-501: that reloads a player): the question goes before it or after it (`layoutNow`).
    this.game.append(this.mediaHome);
    this.gameHomes = new Map();
    this.sections = [];
    app.wrapRef.current.append(this.root);
    // HIDESEC2 (#372's review, D5): the closed-part messages' one live region, in the tree before the first message, so a screen reader
    // hears the first sentence too (a region inserted with its text is often missed).
    this.live = element("div", { role: "status", class: "ng-sr-only" });
    app.wrapRef.current.append(this.live);
    // (on the column's parts, never on the column: `ground`, above. The head stands in one of the two, or beside them)
    for (const part of [this.head, this.game, this.articleEl]) for (const type of ["wheel", "touchstart", "pointerdown", "focusin"]) {
      listen(part, type, (event) => {
        // Paging can replace the target before this event bubbles. Its original
        // path still identifies game input, even after that target is detached.
        // The Videos section lives in the game flow (D-338) but is reading, not play.
        if (this.gameInput(event)) return;
        // Toolbar activation has its own intent. Native text selection and prose
        // focus count as reading before the question clock gets another frame.
        if (type === "wheel" || type === "touchstart" || !event.target.closest(".ng-reader-tools")) this.readingInteraction(type, event);
        event.stopPropagation();
      }, { passive: true });
    }
    // UXLAB #90 (owner, 2026-12-04: "scrolling over the moves scrolls the page down, not the moves sideways"): the hand's row, adopted
    // into this column, glides on any wheel (the app's own listener on the row, v1.123.0: deltaY too, as on the map's tray, where nothing
    // above it scrolls). Here a VERTICAL wheel over it is the page's while the page can scroll: stopped on its way down to the row,
    // never prevented, so the browser scrolls the page. An across wheel (a trackpad's swipe, Shift+wheel) goes on to the row and
    // glides it (`_trayGlideBy`, still the row's one scrollLeft writer, §6.5). Deferred with the reader: the map alone has no page.
    listen(this.root, "wheel", (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) && this.root.scrollHeight - this.root.clientHeight > 1 && app.optionsRef.current.contains(event.target)) event.stopPropagation();
    }, { capture: true, passive: true });
    listen(this.root, "keydown", (event) => {
      // the search's keys go on to the app from the article too (REFSEARCH: a late "/" was dead here)
      if (event.key !== "Escape" && !this.app._isSearchKey(event) && !this.gameInput(event)) { this.readingInteraction(); event.stopPropagation(); }
    });
    // G2 for the article (v1.435.0): a question taken up scrolls into view, the article with it, so the second click of a double click on "Answer for
    // Points" lies on the text beside or under the card, and a link there took the player away from the question just opened. It waits as the map does.
    listen(this.articleEl, "click", (event) => { if (app._landTapGuard("land")) { event.preventDefault(); event.stopPropagation(); } }, true);
    for (const part of [this.head, this.game, this.articleEl]) listen(part, "click", (event) => this.link(event));
    // The reader's place survives the browser's clamp. When the scrollport grows for a moment (the
    // pane opening moves the bottom reservation) the shorter maximum clamps scrollTop to the new end;
    // that scroll is not the reader's, so the place is kept and layoutNow restores it once the
    // document allows. Any other scroll, the reader's own or a deliberate write, is the new place.
    // A clamp is the END moving under the place, so the place must lie past the end. v1.250.1: this asked only "at the
    // end and below the place", which is also the first tick of a smooth Ctrl+Home from the end, when that tick moves
    // 1px. layoutNow then wrote the place back, the running animation kept the +1 as an offset, and it stopped at 1
    // for good (reading-navigation.spec.ts on CI run 42152251420; 2 of 72 under load on two cores, 0 of 40 without).
    listen(this.root, "scroll", () => {
      const r = this.root, end = r.scrollHeight - r.clientHeight;
      if (!(r.scrollTop >= end - 1 && this.placeTop > end + 1)) { this.placeTop = r.scrollTop; if (r.scrollTop !== this.heldAt) this.freeSect(); }   // (v1.435.8: a scroll that is not the hold's own)
      if (r.scrollTop) this.app._ensureBeltArt?.();   // the map stands still under a scrolled page (edge-line.src.js, which rides it): a page opened at a section shows no hand to bring it
      this.layout();
    }, { passive: true });
    this.resize = new ResizeObserver(() => this.layout());
    // A tile's height decides where the next one goes: a font swap or a late player changes it with no other layout.
    this.tileSizer = new ResizeObserver(() => this.layout());
    this.resize.observe(this.root);
    this.resize.observe(this.head);
  }
  // METER1 (the review of PR #479, F1): the wall's action is the game's, not reading. As reading, its press and its focus declined
  // the landing's question (`readingInteraction` -> `_declineLandQ`) on a page a map tap had walled: "Keep playing" spent the very
  // question that would earn the page.
  gameInput(event) { const path = event.composedPath(); return path.includes(this.game) || !!this.meterAct && path.includes(this.meterAct); }
  /** THE STAR BESIDE A PLACE'S NAME STANDS ON THE MAP, SO UNDER THIS COLUMN (plane 3, the column's is 5), and under its ground no finger finds it. So each
   *  star has its place ON the ground, over itself and as large, and under the cards as the star is: the browser meets it there, a few pixels beside
   *  it too, and its click is the star's. The app calls this whenever it has placed its stars (`_syncSeatStars`), the layout when the column moved.
   *  (`star`: read by the press, in the constructor. A star that is gone takes its place with it, also from under a finger.)
   *  `role: button` IS FOR SAFARI, not for a reader (the ground is aria-hidden, and the star itself is the button the keys and a screen reader find).
   *  On an iPhone it clicks a form control, or what has a control's role, at once; on any other element it waits 32 ms and watches the page, and if
   *  anything appears meanwhile it takes the tap for a pointer passing over and sends no click (`nodeTriggersFastPath`, WebKit's WebPageCocoa.mm).
   *  Not a `<button>`: that would take the keyboard at a press, and be met by every rule for the column's buttons. */
  stars() {
    const { ground, root } = this, stars = root.hasAttribute("data-takes-touch") ? [...this.app._seatStarButtons?.values() || []] : [];
    for (const at of [...ground.children]) if (!stars.includes(at.star)) at.remove();
    for (const star of stars) {
      let at = [...ground.children].find((el) => el.star === star);
      if (!at) {
        ground.append(at = element("i", { role: "button", "data-star-for": star.dataset.seatStar })); at.star = star;
        listen(at, "click", () => { if (this.starDown === star) star.click(); });
      }
      const css = `top:${-parseFloat(root.style.top)}px;width:${star.style.width};height:${star.style.height};border-radius:${star.style.borderRadius};transform:${star.style.transform}`;
      if (at.css !== css) at.style.cssText = at.css = css;
    }
  }
  /** WHO GETS AS FAR AS AN ARTICLE'S SECTIONS (v1.436.12): `neural_section_seen`, once a visit, with the kind of page and nothing else (docs/SEO.md).
   *  Seen is: 60px of them, the first one's head, in the reader's window for a second. The second because a page draws its article before its moves and
   *  its video, which then stand over it and push it under the first screen: that counts nobody. It is this file's own, no byte of the first download.
   *  The sections' own test draws here (v1.438.0, sections-look.src.js): at once where somebody has scrolled to them, for nothing has differed on the
   *  screen until then, else after the same second. What is watched is whatever stands first, the row of names or the sections: both begin at one height,
   *  so that no look is counted sooner than the other. */
  seeSection() {
    const type = /^\/(Positions|Transitions|Submissions|Principles|Learning|Systems)\//.exec(this.path)?.[1].toLowerCase();
    this.seeing?.disconnect(); clearTimeout(this.seen);
    if (!type || !window.IntersectionObserver) return;
    const draw = () => this.app._sectionsLook.seen(this.root.dataset.sections, type);
    this.seeing = new IntersectionObserver(all => {
      clearTimeout(this.seen); if (!all.pop().isIntersecting) return;
      if (this.root.scrollTop > 0) draw();
      this.seen = setTimeout(() => {
        this.seeing.disconnect(); draw();
        if (!sectionSeen) { sectionSeen = true; this.app.track("neural_section_seen", { node_type: type }); }
      }, 1000);
    }, { root: this.root, rootMargin: "0px 0px -60px" });
    this.seeing.observe(this.jump?.offsetHeight ? this.jump : this.body);
  }
  extract(doc) {
    const article = doc.querySelector("article");
    if (!article) throw new Error("This page has no article.");
    return {
      title: doc.querySelector("h1.article-title, .article-title, h1")?.textContent?.trim() || doc.title.split(" | ")[0],
      tab: doc.title,
      html: article.innerHTML,
    };
  }
  async page(path, signal) {
    if (this.cache.has(path)) return this.cache.get(path);
    const response = await fetch(path, { signal, credentials: "same-origin" });
    if (!response.ok) throw new Error("The article could not be loaded (" + response.status + ").");
    const record = this.extract(new DOMParser().parseFromString(await response.text(), "text/html"));
    this.cache.set(path, record);
    // A small session cache, not a second copy of the corpus.
    if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value);
    return record;
  }
  // The close of a page ends a request in flight (BGCLOSE-R1, F7: `_closePage`): no late render, no late address. A page
  // still loading leaves no path behind, so the next open of it loads it (`open`'s same-path return would keep the loading line).
  /** AN ARTICLE STANDS UNDER ITS OWN PLACE'S NAME OR NOT AT ALL (v1.430.13). A landing names its place at once and asks for its article a
   *  frame and a timer later (`_queueReader`: a hand must be up). Until then the reader holds the last place's page, and laid out for the
   *  new place its first lines came up under the new name: 0.15 to 0.3 s on a phone with a slow processor, one recorded picture of them on
   *  a slow line, fifteen once the film's file was there on arrival. Page and index step out of sight in the landing's own call, and come back
   *  as ANY page opens (`openedFor`, the request that stood then) or the landing asks for none (`skip`). Out of sight only: nothing is measured
   *  differently, and the loading line is never put away (`body`: an article stands there). Asked at the landing (with the card put away nothing
   *  else lays the reader out in that call: one frame), as a page opens, and by every layout. `openedFor` is for a page that is not a
   *  landing's: the practice card's "Show article" opens one while the last landing's request still stands. */
  turn() {
    const q = this.app._readerQueued, late = q && !q.skip && q !== this.openedFor && this.body?.parentNode && cleanPath(q.path) !== this.path;
    for (const el of [this.articleEl, this.contents]) if (el) el.style.visibility = late ? "hidden" : "";
  }
  cancel() { this.abort?.abort(); this.renderSerial++; if (this.root.dataset.readerReady !== "true") this.path = null; }
  async open({ path, intent, push }) {
    const url = new URL(path, location.href);
    // METER1: the chosen-place mark (`_meterPick`, app.src.jsx) is spent by the first open after it, whatever that open shows, so
    // it can never wait for a later landing a move reaches (`meter`)
    const pick = this.app._meterPick;
    this.app._meterPick = null;
    path = cleanPath(url.href);
    if (!own(path) || !intent && this.path === path) return;
    if (this.path !== path) {
      if (this.app._landFilmEl?.dataset.referenceFilm) this.app._clearLandFilm();
      this.place(this.mediaHome); this.media = null;
      // (and the section the page before was brought to, here and not later: seating the place lays the reader out, a few lines down, and took its old place back)
      this.root.scrollTop = this.placeTop = this.askedSect = 0;
    }
    this.path = path;
    this.intent = intent;
    const hit = this.app._nodeAndRoleForPath(path);
    this.interacting = !!intent && hit.idx < 0;
    if (intent && hit.idx >= 0) {
      // Reuse the real seat, question and choices without a deal, rush or clock.
      // The selected technique owns focus/URL; its origin remains the engine seat.
      this.seating = true;
      // A cached direct article can finish before the first animation frame.
      // Seat timestamps must use the frame clock's origin, never undefined.
      if (!Number.isFinite(this.app.now)) this.app.now = this.app.lastT || 0;
      try { this.app.rollFromPosition(hit.idx, true, hit.role, true); }   // an arrival: keeps a session the panel shows (REFSEARCH-2)
      finally { this.seating = false; this.app._meterPick = null; }   // METER1: this open is the choice; its seat marks nothing more
      this.app._staged = this.app.currentPos;
      this.app._urlSeeded = true;
      this.app._refPage = false;
      this.app.introDone = true;
    }
    this.abort?.abort();
    const controller = this.abort = new AbortController(), serial = ++this.renderSerial;
    this.reference = null;
    if (intent && /^\/(Principles|Learning|Systems)\//i.test(path)) {
      this._referenceArrives();   // the map's focus cleared, and the query too, but not an open panel's (REFSEARCH)
      this.highlightReference(path, serial);
    }
    push = push && !this.app._writeUrl(url, { ngReading: true });
    this.root.dataset.readerPath = path;
    this.root.dataset.readerReady = "false";
    if (this.contents) this.contents.hidden = true;
    this.place(this.mediaHome);
    // the page's first article: its room is there and empty, and the words are said (role=status) but not shown (v1.422.0)
    this.sections = []; this.mediaSlot = null; this.leadCells = this.evened = 0; this.wallAt = null;
    this.articleEl.replaceChildren(...(this.head.parentElement === this.articleEl ? [this.head] : []), element("p", { role: "status", style: serial > 1 ? "" : "opacity:0" }, "Loading the complete article…"));
    this.turn(this.openedFor = this.app._readerQueued);
    this.sync();
    // MORE2: with the page, never after it. A failed index is not the session's answer (the review's L2, Cobbler's ruling): the app
    // keeps a failed fetch, which empties Explore's Principles and Learning lists for good, so the reader forgets the one it asked for,
    // once, and the next technique article (or Explore's next draw) asks again. Here and not in `_ensureConcepts`: the eager bundle.
    const a = this.app, concepts = TECHNIQUE.test(path) && a._ensureConcepts().then(list => { if (!list.length && a._conceptsMissing) a._conceptsWait = a._conceptsMissing = null; });
    // A hub includes its context and the full default perspective below it. A
    // role arrival also carries the hub, including submission safety. Links to
    // the other perspective retain their own canonical URL and authored text.
    const hub = path.replace(ROLES, ""), pair = /^\/(Positions|Transitions|Submissions)\//i.test(path);
    try {
      const record = await this.page(path, controller.signal);
      let guidePath = path, context = null, guide = record;
      if (pair && ROLES.test(path)) context = await this.page(hub, controller.signal);
      else if (pair) {
        const roleLink = this.roleLinks(record.html, path)[0];
        if (roleLink) { context = record; guidePath = roleLink.pathname; guide = await this.page(guidePath, controller.signal); }
      }
      if (serial !== this.renderSerial || this.app.__ngDestroyed) return;
      // METER1: decided once, here, for the page about to be shown (never for one that failed to load or was overtaken).
      this.metered = this.meter(path, intent, hit, pick);
      // WALL2: an unlimited account is never walled by the app's own meter
      if (this.metered?.wall && await this.unlimited()) {
        if (serial !== this.renderSerial || this.app.__ngDestroyed) return;
        this.app._meterStat.unlimited++; this.metered = null;
      }
      this.app._writeUrl(push ? url : undefined, push && { ngReading: true });
      this.render(...(this.last = [record.title, guide, guidePath, context, hub]));
      this.whole = this.metered?.wall ? null : path;
      this.root.dataset.readerReady = "true";
      this.wallSeen();
      this.sync();
      // D-352: ready means laid out. A reference arrival's first layout moves the head (Study tools)
      // out of the game's header row; a frame later, a click aimed at "ready" hit the map instead.
      this.layoutNow();
      this.seeSection();
      if (url.hash) {
        // v1.435.8: THE SECTION AN ADDRESS ASKED FOR IS HELD WHERE IT WAS BROUGHT (`layoutNow`). The page goes there first; its moves, its question and its video come in
        // above it a second or three later and took it down by 479 to 876px, by a link to a section of another page and by a step onto one. It is a piece of the
        // article's own text, never of the game, so nothing still being built can be it. Not under an opening, which goes there again as its board shows (`_boardShown`).
        const to = this.anchor(url.hash);
        if (to && !a._camOpen) { this.askedSect = to; this.askedY = rect(to).top; this.heldAt = this.placeTop = this.root.scrollTop; }
      }
      else if (this.interacting && this._readerMayFocus()) this.heading.focus({ preventScroll: true });   // REFSEARCH
      // MORE2: an index that lands after the article (`lateLinks`); `linksOwed` until then, which the harness waits on (e2e/dsl.ts)
      if (concepts) { this.linksOwed = serial; concepts.then(() => this.lateLinks(serial)); }
    } catch (error) {
      if (serial !== this.renderSerial || error.name === "AbortError" || this.app.__ngDestroyed) return;
      // #331's review (R1): Retry reopens the address as asked, its #section included; `path` is normalised and has none.
      this.articleEl.replaceChildren(element("p", { role: "alert" }, error.message),
        button("Retry article", () => this.open({ path: url.href, intent, push }), { "data-reader-retry": "" }),
        element("a", { href: path, target: "_blank", rel: "noopener" }, "Open the original page in a new tab"));
    }
  }
  // METER1 (neural/src/meter.src.js says what counts and why). The verdict for one page: null = shown whole (off; not a metered kind;
  // the page already on screen whole; a mastered page; a site in this month's opened or free list; a landing a played move reached,
  // which joins the free list; a fault), else `{used}` (just counted: the month's count now) or `{wall, half, path}`. `pick`: the
  // mark this open spent, the place a roll the PLAYER started started from (app.src.jsx `enterLand`), a chosen page like a reading
  // open; the app's own starts (`startRoll`) leave no mark and are free like a move's landing (P11).
  // `whole`: the page the reader last showed whole, so opening it again on purpose (its search hit, its Browse row) while it is
  // on screen never turns it into a wall under the player. THE OPENED LIST IS NEVER TRIMMED (the re-check of PR #479, N1: a credit
  // given back by deleting the site walled the very page it named on re-open, and walled it again after one wrong answer): a
  // site in it stays open all month, whatever its mastery later does, and the count against the limit is the number of its sites
  // NOT mastered NOW (ruling 2: 29 opened and one mastered are 29 used). Every throw, the storage's included, falls OPEN
  // through `meterFault`.
  meter(path, intent, hit, pick) {
    const a = this.app, st = a._meterStat;
    if (!(NG_METER.on || window.__NG_METER_VISIT__) || !NG_METER_PAGE.test(path)) return null;
    try {
      st.decided++;
      const node = a.nodes[hit.idx], half = ngMeterHalf(a, hit), picked = a.nodes[pick], site = ngMeterSite(path);
      const chosen = intent || NG_METER.countRollLandings || !!(node && picked && a.siteIdOf(picked.id) === a.siteIdOf(node.id));
      // ONE COUNT RULE (`ngMeterCounts`, P9): a page whose site adds nothing to the count (mastered, either half) is never walled
      if (path === this.whole || !ngMeterCounts(a, site)) { st.free++; return null; }
      const store = window.localStorage, month = ngMeterMonth(a._epochDay()), s = ngMeterRead(store, month);
      if (s.bad) this.meterFault("damaged");
      if (s.p.includes(site) || s.f.includes(site)) { st.free++; return null; }
      // a landing a played move reached: free, and free for the rest of the month (ruling 3)
      if (!chosen) { ngMeterAdd(store, month, site, "f"); st.free++; return null; }
      const used = s.p.filter(x => ngMeterCounts(a, x)).length;
      if (used >= NG_METER.limit) { st.walled++; return { wall: 1, half, path, used }; }
      ngMeterAdd(store, month, site, "p"); st.counted++;
      return { used: used + 1 };
    } catch (e) { this.meterFault("decide", e); return null; }
  }
  // WALL2: "is this account unlimited?", one question, one place that answers it: the database's `allowance_limit`
  // (`subscription_tier = 'premium'`), read through `allowance_status()` (supabase/allowance_v1.sql, granted to signed-in
  // readers), asked ONCE per page load per account whatever its outcome (an answer that failed stays failed for the load). Asked
  // only before the app's own wall for a signed-in reader. No answer within ONE bound of NG_EDGE_MS over the whole ask, or no
  // such function, FAILS OPEN (whole) and says so once.
  async unlimited() {
    const A = this.app._auth();
    if (!A?.isAuthenticated?.()) return false;
    try {
      const v = await bounded(NG_EDGE_MS, A.getSession().then(s => {
        const id = s?.user?.id, token = s?.accessToken, url = window.__SUPABASE_URL, key = window.__SUPABASE_ANON_KEY;
        if (!id || !token || !url || !key) throw new Error("no session or no database");
        if (!unlimitedOf.has(id)) unlimitedOf.set(id, fetch(url.replace(/\/$/, "") + "/rest/v1/rpc/allowance_status", { method: "POST", body: "{}",
          headers: { apikey: key, authorization: "Bearer " + token, "content-type": "application/json" } }).then(res => res.ok && res.json()).then(v => {
          if (!v || typeof v !== "object" || !("limit" in v)) throw new Error("allowance_status");
          return v.limit === null;
        }));
        return unlimitedOf.get(id);
      }));
      if (v == null) throw new Error("allowance_status timed out");
      return v;
    } catch (e) { this.meterFault("account", e); return true; }
  }
  // THE METER FAILS OPEN AND SAYS SO (traps §6.6): counted for journeys (`_meterStat.faults`), and one console line a page.
  meterFault(where, e) {
    this.app._meterStat.faults++;
    if (meterSaid) return;
    meterSaid = true;
    console.warn("[meter] fell open (" + where + "): the page is shown whole and nothing is counted", e || "");
  }
  // WALLEV1 (meter.src.js says what is sent, and why): once per open that shows a wall, after its render, so a re-render of the
  // same open (a setting, a grade's card count, a late index) never sends again. The app's own wall (`metered.wall`) first, else
  // the edge's in the article shown (`[data-allowance-wall]`, its numbers written on it). `wallAt` is this view's properties.
  wallSeen() {
    const m = this.metered, edge = !m?.wall && this.articleEl.querySelector("[data-allowance-wall]"), n = (v) => (/^\d+$/.test(v || "") ? +v : null);
    this.wallAt = m?.wall ? ngWallProps("app", this.path, m.used, NG_METER.limit, this.app._auth())
      : edge ? ngWallProps("page", this.path, n(edge.dataset.allowanceUsed), n(edge.dataset.allowanceLimit), this.app._auth()) : null;
    if (this.wallAt) this.app.track(NG_WALL_SHOWN, this.wallAt);
  }
  // A press of a control on the wall, from the control's own handler (a press it ignores is not sent): `card` is the app's wall,
  // or the tile that holds the edge's.
  wallPress(card, action) {
    if (this.wallAt && card && (card.matches("[data-meter-wall]") || card.querySelector("[data-allowance-wall]"))) this.app.track(NG_WALL_ACTION, { ...this.wallAt, action });
  }
  // The wall: the page's name, its opening paragraph, and one panel with one action. Every section goes (the article is the
  // allowance), the film stays in the game's home (it is not the article's: `mediaSlot` goes with the sections).
  wallUp(m) {
    // the opening's first paragraph: "How it works" where the page has one, else the first section that has prose
    const a = this.app, p = s => !s.control && s.body.querySelector("p:not(.ng-section-provenance)");
    const first = this.sections.find(s => s.type === "overview" && p(s)) || this.sections.find(p), lead = first && p(first).cloneNode(true);
    // the month and the renewal in the site's English, day first ("1 January"), whatever the browser's own language
    const [y, mo] = ngMeterYM(a._epochDay()), day = (k, o) => new Date(Date.UTC(y, mo + k, 1)).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
    const wall = element("section", { class: "ng-section-card ng-meter-wall", "data-meter-wall": "", role: "region", "aria-labelledby": "ng-meter-title" });
    const panel = element("div", { class: "ng-meter-panel " + NO_CAPTURE }), cards = ngMeterCards(a, m.half), slot = { play: ["Keep playing", () => this.scrollTo(this.game)] }[NG_METER.action];
    panel.append(element("p", { class: "ng-meter-head" }, "You've opened your " + NG_METER.limit + " new pages for " + day(0, { month: "long" }) + "."),
      element("p", {}, "New pages open again on " + day(1, { day: "numeric", month: "long" }) + ". Pages you've opened this month stay open, and so does every page whose questions are answered."));
    if (cards) panel.append(element("p", { class: "ng-meter-own", "data-meter-cards": cards.join("/") }, ngMeterCardsLine(cards)));
    // the game's input (`gameInput`): its press, its focus and its keys are play, never reading, and its keys stay its own
    const act = this.meterAct = button(slot[0], () => { this.wallPress(wall, NG_WALL_ACTIONS[NG_METER.action]); slot[1](); }, { "data-meter-action": NG_METER.action });
    // its activation keys stay its own (the app reads Enter and Space as play); every other key, an answer's included, goes on
    listen(act, "keydown", event => { if (event.key === "Enter" || event.key === " ") event.stopPropagation(); });
    panel.append(act);
    if (lead) lead.className = "ng-meter-lead";
    wall.append(element("h2", { id: "ng-meter-title" }), element("div", { class: "ng-section-body" }, ""));
    wall.lastChild.append(...(lead ? [lead] : []), panel, hostLine());
    // built whole before a section goes, so a throw above (caught in `render`) leaves the article as it was
    for (const s of this.sections) this.tileSizer.unobserve(s.card);
    this.sections = []; this.mediaSlot = null; this.body.replaceChildren();
    return wall;
  }
  // A walled page whose half has just been mastered opens in place, whole: the same records, rendered again, nothing counted.
  // Short of that, its count of cards at that stage follows the grades.
  unwall() {
    const m = this.metered;
    if (!m?.wall || this.unwalling) return;
    this.unwalling = setTimeout(() => {
      this.unwalling = 0;
      // only the walled page itself, rendered and still the reader's (never over a newer page still loading)
      if (this.metered !== m || this.path !== m.path || this.root.dataset.readerReady !== "true" || this.app.__ngDestroyed) return;
      try {
        // the same rule as the decision (`ngMeterCounts`): the page opens once its site adds nothing to the count
        if (!ngMeterCounts(this.app, ngMeterSite(m.path))) { this.metered = this.wallAt = null; this.whole = m.path; this.render(...this.last); this.sync(); this.layoutNow(); return; }
        const cards = ngMeterCards(this.app, m.half), line = this.root.querySelector("[data-meter-cards]");
        if (cards && line) { line.dataset.meterCards = cards.join("/"); line.textContent = ngMeterCardsLine(cards); }
      } catch (e) { this.meterFault("unwall", e); }
    });
  }
  // MORE2 (the owner's U269 a; his note: "related principles should have the link be a small icon right of the principle name").
  // The Principles that name this move explicitly (`refs`; the emitter's rule, never a blanket principle's applicability), a row
  // each. Its name opens its gist IN PLACE (the summary, and the line its own page authors on why it names this move, once that
  // body lands), so nothing navigates and a roll keeps its seat, its question, its log and its address; so does the rest of the
  // row. The icon is its own 44px target beside the name, a sibling and never inside the press that toggles, and opens the whole
  // page in a new tab for the same reason (`link` leaves a _blank link to the browser). It is a section like any other: its ✕,
  // its index row, its Settings switch (`principle-links`). Every class is its own `ng-rp` (the review's M1: the Explore card and
  // the belt's row own `ng-principle-*`). A technique's Attacker, Defender and hub pages all carry it: the refs name the move, and
  // `moveIds` takes its pair and its site. Pinned by e2e/journeys/related-principles.spec.ts.
  principleLinks(source = this.linkSource) {
    const links = source ? this.relatedPrinciples(this.path.replace(ROLES, "")) : [];
    if (!links.length) return null;
    const box = element("section", { "data-source-id": "principle-links" });
    links.forEach((c, i) => {
      const fold = element("div", { class: "ng-rp", "data-principle": c.id }), row = element("div", { class: "ng-rp-row" });
      const id = "reader-principle-" + this.renderSerial + "-" + i, more = element("div", { class: "ng-rp-body", id, hidden: "" });
      const flip = () => {
        const open = more.hidden;
        more.hidden = !open; name.setAttribute("aria-expanded", open); fold.toggleAttribute("data-open", open);
        if (open) this.principleWhy(more, c);
        this.readingInteraction();
      };
      const name = button(c.name, flip, { class: "ng-rp-name", "aria-expanded": "false", "aria-controls": id });
      const page = element("a", { class: "ng-rp-page", href: c.url, target: "_blank", rel: "noopener", "aria-label": c.name + ": the whole page, in a new tab", title: "The whole page, in a new tab" });
      const rest = element("span", { class: "ng-rp-fold", "aria-hidden": "true" });
      page.innerHTML = NEW_TAB;
      listen(rest, "click", () => rest.contains(downOn) && flip());
      more.append(element("p", { "data-why": "", hidden: "" }), element("p", {}, c.summary));
      row.append(name, page, rest); fold.append(row, more); box.append(fold);
    });
    return { type: "principle-links", title: Object.fromEntries(SECTION_TYPES)["principle-links"], parts: [{ node: box, source }] };
  }
  // MORE2 (the review's L2, Cobbler's ruling, 8 Dec 2026): the article is drawn at once and never waits for the concepts index. One
  // drawn before the index landed gets its Related principles when it does: the card in its place (right after Essential principles,
  // the order's rank), its index row, its saved switch; and the line the reader is on stays where it is on screen (the same pick as
  // `layoutNow`'s held line: the first line at or below the reader's top, in either column). Not while a press is down on the card
  // (`_readerPress`, which `layoutNow` waits for too), never over a wall (METER1), never twice, never for an article since replaced.
  lateLinks(serial) {
    const a = this.app, root = this.root;
    if (a._readerPress && serial === this.renderSerial) return void setTimeout(() => this.lateLinks(serial), 100);
    if (this.linksOwed === serial) this.linksOwed = 0;
    if (serial !== this.renderSerial || a.__ngDestroyed || this.metered?.wall || !this.body?.isConnected || this.sections.some(s => s.type === "principle-links")) return;
    const group = this.principleLinks();
    if (!group) return;
    const top = rect(root).top, before = TECHNIQUE_ORDER.slice(0, TECHNIQUE_ORDER.indexOf("principle-links"));
    let line = null, was = 1 / 0;
    for (const e of this.articleEl.querySelectorAll("p,li")) { const y = rect(e).top; if (y >= top - 0.5 && y < was) { was = y; line = e; } }
    let at = this.sections.findIndex(s => !before.includes(s.type));
    if (at < 0) at = this.sections.length;
    const next = this.sections[at], card = this.tile(group, this.sections.length + 1, at), section = this.sections[at];
    this.body.insertBefore(card, next?.card || null);
    this.jumpRow();
    const row = this.tocRow(section), after = this.sections.slice(at + 1).find(s => s.row)?.row;
    this.contents?.insertBefore(row, after || null);
    this.syncSections();
    this.layoutNow();
    if (line?.offsetWidth) { root.scrollTop += Math.round(rect(line).top - was); this.placeTop = root.scrollTop; }
  }
  // MORE2: the ids a principle's `refs` can name this move by: its site, and either member of its pair
  moveIds(hub) {
    const a = this.app, n = a.nodes[a._nodeAndRoleForPath(hub).idx];
    return new Set(n ? [n.id, n.pairId, a.siteIdOf(n.id)].filter(Boolean) : []);
  }
  // the Principles whose `refs` hold this move, by name; none until the concepts index has landed (`lateLinks` adds them then)
  relatedPrinciples(hub) {
    const ids = this.moveIds(hub), byOrdinal = this.app._ordinalIndex();
    return ids.size ? (this.app.concepts || []).filter(c => c.refs?.some(o => ids.has(byOrdinal.get(o)))).sort((x, y) => x.name.localeCompare(y.name)) : [];
  }
  // why THIS principle names THIS move: the line its own page authors (its glue's role), from its body, one chunk fetched on the open.
  // A principle related only because the move names it has no such line, and shows its summary alone.
  principleWhy(more, c) {
    const a = this.app, ids = this.moveIds(this.path.replace(ROLES, "")), line = more.firstChild;
    // never a family's one sentence for all (`fam`, the review's L6): an authored line, or the summary alone
    const show = body => { const role = body?.glue?.find(g => !g.fam && g.nodes?.some(id => ids.has(id)))?.role; line.textContent = role || ""; line.hidden = !role; };
    show(a._docBody(c.key, () => show(a._docBody(c.key))));
  }
  async highlightReference(path, serial) {
    const a = this.app, id = path.slice(1), system = path.startsWith("/Systems/");
    let record;
    if (system) record = await a._ensureSystemRecord(id);
    else { await a._ensureConcepts(); record = a._conceptsById?.[id]; }
    if (!record || serial !== this.renderSerial || a.__ngDestroyed || !this.intent) return;
    this.reference = { record, system };
    // the id, the map lit, and an open drawer turned to the entry
    this._referenceLanded(system, id);   // EARLY1-R2
  }
  // THE READER'S REFERENCE PAGE HAS ITS RECORD (reader.src.js, its reference highlight, after the concepts or the system record
  // are fetched): its id is set and the map lit, as before. AND AN OPEN DRAWER ON EXPLORE'S ROOT TURNS TO THE PAGE'S OWN
  // ENTRY (EARLY1-R2; the reader of #432, its re-read: on a principle, a system and a learning page the early press ended
  // on the root list where a late press ends on the entry, 6 of 6, the state contradicting itself with the id set under
  // the list). A drawer opened before the id landed (an early press honoured at the end of boot, or a press in the first
  // moments after the data: a race dev has too) had built the root list and stayed on it. So when the drawer shows that
  // list, with no query typed and no entry the player opened, it is drawn again with the id. A query typed by then is
  // kept, results and all, whenever it was typed: since REFSEARCH the reader no longer empties the query of an open
  // panel (`_referenceArrives`; until then one typed before the reader's file landed was wiped, and this took its
  // results for the root list). It stood in app.src.jsx until v1.434.0,
  // when the first download had less room left than the reader's file.
  _referenceLanded(system, id) {
    const a = this.app, light = () => this.lightReference();   // handed to the app: the method's own name is shortened in this file
    a._refEntry = { system, id, light };   // the page's own entry, for a query emptied later (`_referenceEntryBack`)
    const list = a.explorerListRef.current;
    const onRoot = !!(a.deckShown && a._viewMode === "explore" && !a._paneStudyActive() && !(a._exQ || "").trim() &&
      list && !list.querySelector("[data-concept-detail], [data-system-detail]"));
    if (system) { a._systemId = id; a._systemRecordStatus = "ready"; }
    else a._conceptId = id;
    light();
    if (onRoot) a.renderExplorer();
  }
  lightReference() {
    if (!this.reference) return;
    const { record, system } = this.reference, a = this.app;
    if (system) { a._systemId = record.id; a.setFocusIdxSet(a.systemNodeIdxs(record)); }
    else { a._conceptId = record.id; a.focusConcept(record); }
  }
  roleLinks(html, path) {
    const box = document.createElement("div"); box.innerHTML = html;
    const base = new URL(path, location.origin), links = new Map();
    for (const a of box.querySelectorAll("a[href]")) {
      const url = new URL(a.getAttribute("href"), base);
      if (url.origin === location.origin && ROLES.test(url.pathname) && url.pathname.replace(ROLES, "") === path.replace(ROLES, "")) links.set(url.pathname, url);
    }
    return [...links.values()].sort((a, b) => Number(/Bottom|Defender/i.test(a.pathname)) - Number(/Bottom|Defender/i.test(b.pathname)));
  }
  pageArticle(record, path, kind) {
    const article = element("article", { "data-reader-article": kind, "data-source-path": path });
    article.innerHTML = record.html;
    article.querySelectorAll("script,style").forEach((node) => node.remove());
    // v1.251.4: no heading is injected into section#overview any more. The tile names it, and on a hub the injected one showed once per
    // text section, so the tile read "How it works" three times. The section keeps id="overview", which anchor() finds first anyway.
    const base = new URL(path, location.origin);
    // Source pages sometimes repeat a section's id on its heading. Each clone id
    // is unique, and heading links resolve within this article, never the hidden DOM.
    article.querySelectorAll("[id]").forEach((node, index) => {
      const id = node.id, mapped = "reader-" + this.renderSerial + "-" + kind + "-" + index;
      node.dataset.sourceId = id; node.id = mapped;
    });
    for (const node of article.querySelectorAll("[href],[src],[poster]")) {
      for (const attr of ["href", "src", "poster"]) {
        const value = node.getAttribute(attr); if (!value) continue;
        const url = new URL(value, base);
        // S1 a: a seat's safety line names its hub's guide, so that link also works without the app. The
        // reader shows that guide on the seat's own page, so a link to the page's own hub stays in place.
        if (attr === "href" && url.origin === base.origin && [path, path.replace(ROLES, "")].includes(cleanPath(url.href)) && url.hash) {
          node.dataset.readerAnchor = decodeURIComponent(url.hash.slice(1));
          node.setAttribute(attr, path + url.hash);
        } else node.setAttribute(attr, url.href);
        if (attr === "href" && url.origin === location.origin && ROLES.test(url.pathname) && /^Play as /i.test(node.textContent.trim())) node.textContent = node.textContent.replace(/Play as /i, "Read as ");
      }
      for (const attr of [...node.attributes]) if (/^on/i.test(attr.name)) node.removeAttribute(attr.name);
    }
    // The media owner supplies one live host; article extraction never creates
    // another player. Retain all authored prose, credits and source destinations.
    article.querySelectorAll("iframe").forEach((frame) => {
      const source = frame.getAttribute("src"), parent = frame.parentElement;
      // Seatless pages have no landing dossier. Adapt their published embeds to
      // the SAME media owner before retiring the source player, including clips
      // in Learning/System pages. No game seat or second playback path is made.
      if (REFERENCE.test(path) && source) {
        const url = new URL(source), id = url.pathname.match(/^\/embed\/([^/]+)/)?.[1];
        if (id && /(^|\.)youtube(-nocookie)?\.com$/.test(url.hostname)) {
          const clip = frame.closest(".film-clip");
          this.referenceClips.push({ id, title: clip?.querySelector("strong")?.textContent || frame.title || "Instructional video",
            start: Number(url.searchParams.get("start")) || 0, end: Number(url.searchParams.get("end")) || undefined,
            vertical: clip?.classList.contains("film-clip--vertical") });
        }
      }
      if (source && !parent?.parentElement?.querySelector('a[href*="youtu"]')) {
        const link = element("a", { href: source, target: "_blank", rel: "noopener" }, "Watch video");
        frame.replaceWith(link);
      } else frame.remove();
    });
    return article;
  }
  render(title, record, path, context, hub) {
    this.place(this.mediaHome);
    this.referenceClips = [];
    this.articleEl.replaceChildren(...(this.head.parentElement === this.articleEl ? [this.head] : []));
    const tools = this.tools;
    this.heading.textContent = title;
    tools.querySelector("[data-reader-study]")?.remove();
    if (REFERENCE.test(this.path)) {
      tools.append(button("Study tools", async () => {
        const id = this.path.slice(1);
        if (id.startsWith("Systems/")) this.app.openSystem(id);
        else { await this.app._ensureConcepts(); if (this.path.slice(1) === id) this.app.openConcept(id); }
      }, { "data-reader-study": "" }));
    }
    this.head.toggleAttribute("data-bare", !tools.children.length);
    const body = this.body = element("div", { "data-reader-body": "", tabindex: "0" });
    if (context) {
      const shared = this.pageArticle(context, hub, "hub");
      // A perspective page is already complete. Its hub contains BOTH players'
      // summaries, execution steps and outcomes, which must never leak across a
      // seat or stand in for an unauthored defender. Only shared safety is added.
      if (ROLES.test(this.path)) {
        shared.replaceChildren(...shared.querySelectorAll('[data-source-id="safety-considerations"]'));
      }
      body.append(shared);

    }
    body.append(this.pageArticle(record, path, "guide"));
    this.splitSections(body);
    // METER1: no section survives a wall, so the index lists none; a wall that cannot be built falls open (`meterFault`)
    let wall = null;
    if (this.metered?.wall) try { wall = this.wallUp(this.metered); } catch (e) { this.metered = null; this.meterFault("wall", e); }
    this.contents?.remove();
    const contents = this.contents = this.app._readerTocEl = element("nav", { class: "ng-reader-toc", "aria-label": "Table of contents", id: "reader-contents", hidden: "" });
    // Ambient state (z:6), outside the native scrollport. Its inline hit surface
    // is named separately in attachInput: pointerdown must not capture the wrap.
    contents.style.pointerEvents = "auto";
    // THE SECOND PRESS OF TWO ON ONE SPOT IS THE FIRST ONE'S (v1.436.10). A press on an entry moves the page, and the index with it, in the same
    // moment: what comes under a pointer that has not moved is the map, where a press closes the page, or another entry (the list
    // scrolls inside itself too, `syncIndex`). The index stood still until now, so the second press met the entry of the first. So for 0.6 s after a press in it (`pressed`) the place the index has just left takes no
    // press for the map (`indexLeft`, which `_mapWaits` asks), and another entry come under the same spot takes none either.
    listen(contents, "click", event => {
      const p = this.pressed, link = event.target.closest("a");
      if (this.indexLeft(event) && link != p.link && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 24) { event.preventDefault(); event.stopPropagation(); return; }
      if (event.detail) this.pressed = { t: event.timeStamp, x: event.clientX, y: event.clientY, link, box: rect(contents) };   // (a key's press has no spot)
      this.link(event);
    });
    listen(contents, "scroll", () => this.indexFade(), { passive: true });
    for (const type of ["wheel", "touchstart", "focusin"]) listen(contents, type, event => {
      this.readingInteraction(); event.stopPropagation();
    }, { passive: true });
    listen(contents, "keydown", event => { if (event.key !== "Escape" && !this.app._isSearchKey(event)) event.stopPropagation(); });   // REFSEARCH-R1: the second stopper
    const hit = this.app._nodeAndRoleForPath(path), node = this.app.nodes[hit.idx];
    const indexTitle = element("h2", {}, title);
    if (node) {
      // UXLAB #92, #94, #95 (owner, 2026-12-04, reversing D-338's "role first, the qualifier in line"): the NAME leads and the role
      // follows it in a quieter italic, in the graph's own word for that seat ("the first toc item should be like Side Control
      // _Bottom_ (no aka Side Mount)"; "Attacking ... should match the specific Finishing instead of Attacking ... same thing for
      // other roles"). `seatWord` is the canvas sub-line's vocabulary: Top/Bottom, Finishing/Escaping, Attempting/Defending. A hub's
      // path names no seat and reads as the primary one, as before. The origin ("from Twister Side Control") is the second line, a
      // real subtitle in small letters ("the front position is also important to be shown at the bottom of Twister attacking");
      // an alias, a family alias or a kind in brackets (`nodeQual`'s other answers) is not shown here.
      const word = this.app.seatWord(node.ty, !/\/(Bottom|Defender)$/.test(path)), from = this.app.splitName(node.t).from;
      indexTitle.replaceChildren(this.app.graphName(node) + " ", element("em", { class: "ng-reader-role" }, word[0] + word.slice(1).toLowerCase()));
      // (the space reads as one: a block's leading space is not painted, and a screen reader and textContent say the line apart)
      if (from) indexTitle.append(" ", element("small", { class: "ng-reader-from" }, from));
    }
    contents.append(indexTitle);
    // D-338: the index navigates and shows what is closed; it no longer opens or closes a
    // section (the section's own ✕ and label do), and "Section settings" is gone from it.
    for (const section of this.readingOrder(!!node)) if (!section.more) contents.append(this.tocRow(section));
    // U131 b2 retired U25 a's "Hidden sections" disclosure: a closed section stays where it is, hidden (syncSections).
    this.articleEl.append(body); this.jumpRow();
    // METER1: the wall names the page as the index does (its heading here is the one a reader can see: the head's h1 is hidden),
    // and a page that has just spent one of the last new pages says how many are left, once, above its first tile. Either is the
    // body's first block, full width, and `sortColumns` starts it under the stage, as it starts a first tile (`meterEl`).
    const used = this.metered?.used, left = NG_METER.limit - used;
    this.meterEl = wall || used >= NG_METER.quiet && element("p", { class: "ng-meter-left " + NO_CAPTURE, "data-meter-left": left },
      (left > 0 ? left + " new page" + (left == 1 ? "" : "s") + " left" : "Your last new page") + " this month · pages whose questions are answered stay open");
    if (wall) wall.firstChild.append(...indexTitle.cloneNode(true).childNodes);
    if (this.meterEl) body.prepend(this.meterEl);
    this.app.wrapRef.current.append(contents);
    this.syncSections();
  }
  /** The look an article is drawn in, asked once an article, so that nothing changes under a reader. */
  dress() {
    const look = this.root.dataset.sections = this.app._sectionsLook.look();
    this.folds = look !== "original"; this.lines = look === "new"; this.tail = this.lines && innerWidth <= 640;
    this.found = new Set(); this.findable = "onbeforematch" in this.root; if (this.room) this.room.style.height = 0;
  }
  /** Another look chosen in the dashboard: the article behind it is drawn again at once, and the section that fills most of the screen stays where it stood. */
  relook() {
    const root = this.root, was = this.sections;
    if (!this.last || !this.body?.isConnected || this.metered?.wall || root.dataset.readerReady !== "true") return;
    const box = rect(root), seen = s => { const r = rect(s.card); return Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top); };
    const most = root.scrollTop > 0 && [...was].sort((a, b) => seen(b) - seen(a))[0], at = most && rect(most.card).top;
    this.render(...this.last); this.sync(); this.layoutNow();
    const now = most && this.sections.slice(was.indexOf(most)).find(s => rect(s.card).height);
    if (now) { root.scrollTop += rect(now.card).top - at; this.placeTop = root.scrollTop; }
  }
  splitSections(body) {
    this.dress();
    const path = this.path, parts = [], position = /^\/Positions\//.test(path);
    for (const article of [...body.children]) {
      if (!article.matches("article")) continue;
      const flat = [];
      const walk = (node) => {
        if (node.nodeType === 1 && node.matches("main.content-wrapper,main.system-guide,.learning-reader" + (position ? ",.entity-relations" : ""))) [...node.childNodes].forEach(walk);
        else if (node.nodeType === 1 || node.nodeType === 3 && node.textContent.trim()) flat.push(node);
      };
      [...article.childNodes].forEach(walk);
      let range;
      const places = [];
      for (const node of flat) {
        // A System page keeps empty <span>s where its old addresses pointed. Each goes into the part after it, where the static page lands:
        // as parts of their own they were blank lines under "How it works", and `key-principles` a card "Essential principles" with
        // nothing in it. (Its own <h1>, the name the head already says, is hidden in reading.css; `anchor` lands on the card for both.)
        if (node.nodeType === 1) {
          if (node.matches("span:empty")) { places.push(node); continue; }
          node.prepend(...places.splice(0));
        }
        if (node.nodeType === 1 && node.matches("h2")) {
          range = element("section", { "data-source-id": node.dataset.sourceId || "" });
          parts.push({ node: range, source: article }); range.append(node);
        } else if (range && !(node.nodeType === 1 && node.matches("section"))) range.append(node);
        else { range = null; parts.push({ node, source: article }); }
      }
    }
    const buckets = new Map(), transition = /^\/Transitions\//.test(path), submission = /^\/Submissions\//.test(path);
    const defender = /\/Defender$/.test(path), bottom = /\/Bottom$/.test(path), reference = /^\/(Learning|Systems)\//.test(path);
    const labels = Object.fromEntries(SECTION_TYPES);
    labels.recognition = transition ? "Recognize the transition" : "Recognize the attack";
    labels.setup = transition ? "Set up the transition" : "Set up the attack";
    if (/^\/Systems\//.test(path)) labels.prerequisites = "Is this for you?";
    // U113 b (owner, 2026-11-09): since U111 a submission's guide holds only its injury risks, so its tile and index row say so.
    if (submission) labels.safety = "Injury risks";
    labels.options = /^\/Systems\//.test(path) ? "Coverage and limits" : position ? "Decisions from " + (bottom ? "bottom" : "top") : defender ? "Defensive options" : transition ? "Execution and counters" : submission ? "Attacking options" : /^\/Learning\//.test(path) ? "In practice" : "Applications";
    let ordinal = 0;
    for (const part of parts) {
      const n = part.node, heading = n.nodeType === 1 && n.querySelector("h2,h3,summary"), id = n.dataset?.sourceId || "";
      // A position's relations are two paragraphs, not sections: their class names them (owner: "sections of their own").
      let type = SECTION_IDS[id] || SECTION_IDS[n.className], title;
      // Template IDs are preferred. Irregular Markdown retains each complete h2
      // range; unknown sections never fall into a content-dropping allow-list.
      if (!type && heading) {
        const text = heading.textContent.trim().toLowerCase();
        if (/^(sources|references)$/.test(text)) type = "sources";
        else if (/^related|^explore techniques|^from which positions/.test(text)) type = "related";
        else if (/^film study|^official preview/.test(text)) type = "videos";
        else if (/^top vs bottom|^attacker vs defender/.test(text)) type = "role-comparison";
        else if (/^what (is|are)\b/.test(text)) type = "overview";
      }
      if (!type && n.nodeType === 1 && n.matches("[data-course-container]")) type = n.dataset.coursePlacement === "top" ? "overview" : "course";
      if (!type) type = heading ? "additional" : "overview";
      if (type === "prerequisites" && !position && /^\/(Submissions|Transitions)\//.test(path)) type = "setup";
      // LINK1 (v1.408.1): the "Often confused with" line arrives as a real link. The templates used to put a wikilink
      // inside raw HTML, which Quartz never resolves, and a bracket-stripping patch here hid it in this tile only. The
      // templates now write an anchor, and scripts/check_raw_wikilinks.py fails a build whose article text shows `[[`.
      const key = type === "additional" ? type + "-" + ordinal++ : type;
      title = type === "additional" ? heading.textContent.trim() : labels[type];
      if (!buckets.has(key)) buckets.set(key, { type, title, parts: [] });
      buckets.get(key).parts.push(part);
    }
    if (this.referenceClips.length && !buckets.has("videos")) buckets.set("videos", { type: "videos", title: "Video", parts: [] });
    // MORE2: the related principles (`principleLinks`), from the guide's page (the last part's; the index for one that lands later)
    this.linkSource = (transition || submission) && parts[parts.length - 1]?.source;
    const links = this.principleLinks();
    if (links) buckets.set("principle-links", links);
    // U101 b, U102 a (owner, 2026-11-06, replacing the split into tiles): "there should only be one overview, and it shouldn't be
    // called 'overview.'" A position's section opens with its first sentences and "Read more" opens the rest in place, one way, so
    // the label goes with the opening. Every word stays in the DOM. The class, because Learning, Systems and Submission family
    // pages publish their own <details>, and a rule that hid their summaries would hide a question once it opened.
    // U103 a (owner, 2026-11-06): a bare hub too, on both of its text sections, the shared one and its seat's. Named by source id,
    // because a hub's role links come first in the bucket and hold a <p> of their own.
    for (const { node: wall } of position && buckets.get("overview")?.parts || []) if (wall.dataset?.sourceId == "overview") {
      const paragraphs = [...wall.querySelectorAll(":scope>p")];
      if (paragraphs[0]) {
        // The first sentence end at 240 characters or past it. No lookbehind: Safari below 16.4 cannot parse one, and a literal fails
        // the whole module, on every article. tests/neural_bundle_regex.test.mjs pins that.
        const html = paragraphs[0].innerHTML, lead = /^[^]{239,}?[.!?](?=\s+[A-Z])/.exec(html)?.[0] || html, more = element("details", { class: "ng-rm" });
        paragraphs[0].innerHTML = lead;
        more.append(element("summary", {}, "Read more"));
        if (lead != html) { const rest = element("p"); rest.innerHTML = html.slice(lead.length); more.append(rest); }
        more.append(...paragraphs.slice(1));
        if (more.children[1]) wall.append(more);
      }
    }
    // U111, U112 a (owner, 2026-11-09): a submission's guide is cut in its template, so the reader shows the page's own Safety section
    // whole: the injury risks and the closing "Go slow." line (templates/Submissions/TEMPLATE-DUAL.md.jinja2). No reader code, 0 B.
    const order = position ? POSITION_ORDER : transition || submission ? TECHNIQUE_ORDER : SECTION_ORDER;
    const ordered = [...buckets.values()].sort((a, b) => {
      // S1 a (owner, 2026-11-06): on a submission the full guide is the last teaching section, before Related,
      // and one line above the steps carries the rule. Transitions share the section id and keep their place.
      const rank = x => submission && x.type === "safety" ? 99 : order.includes(x.type) ? order.indexOf(x.type) : x.type === "related" ? 100 : x.type === "sources" && reference ? 101 : 50;
      return rank(a) - rank(b);
    }).flatMap(group => (transition || submission) && group.type == "training"
      // U100 a (owner, 2026-11-06): each bold-led phase of Training is its own tile. Not a word changes, and no heading is invented:
      // "Training 2" is the "1, 2, or 3 overviews" he rejected, and a phase opens with its own bold name. It is still one section: one
      // index row, one ✕ on the first tile, one saved setting by type, one closed label. Measured on every seat, end gap at 1440x900:
      // on a Transition, where Training is last, the median falls from 752px to 124px, better on 2,003 of 2,022. On a Submission it
      // rises, 916px to 1,592px, worse on 572 of 576: S1 a puts Safety last, and it lands beside one tall Training tile, but the phases
      // level the columns and leave it alone. A position stays whole, measured worse in round 2. A Submission keeps it (U111).
      // UNGUARDED: every paragraph after the first phase moves, and only paragraphs. A phase with no bold lead would be a tile with no
      // name, and a list inside a phase would stay in the first tile, out of order. Neither exists (2,598 seats swept at v1.251.1).
      ? [group, ...[...group.parts[0].node.querySelectorAll(":scope>p:not([class])~p")].map(node => ({ ...group, more: 1, parts: [{ ...group.parts[0], node }] }))]
      : group);
    this.sections = []; this.mediaSlot = null;
    this.tileSizer.disconnect();
    body.replaceChildren();
    ordered.forEach((group, index) => body.append(this.tile(group, index)));
  }
  // One section's card (its heading, its ✕, its body), into `this.sections` at `at`: `splitSections` deals them all, `lateLinks` one late.
  tile(group, index, at = this.sections.length) {
    const path = this.path;
    // U65 note (owner, 2026-10-29): game pages already show the film in the stage. Retire their
    // duplicate credits tile; retain only its closed-section control and index preference. Reference
    // pages keep the full Videos tile because it is their player's home.
    const control = group.type === "videos" && !REFERENCE.test(path);
    const id = "reader-section-" + this.renderSerial + "-" + index;
    const card = element("section", { class: "ng-section-card", "data-section-type": group.type, id });
    card.toggleAttribute("data-media-control", control);
    const heading = element("h2", { id: id + "-title" }), folds = this.folds;
    const toggle = button("", () => {
      if (folds && !control) return this.pressHead(group.type, toggle);
      const opening = !sectionShown(this.app, group.type);
      this.toggleSection(group.type);
      if (!opening) this.notice(group.type, card);
      // A close too, in this task: the columns are layoutNow's, and until it runs the tiles after this one keep the old sides.
      this.layoutNow();
      if (opening) this.scrollTo(card, toggle);
    }, { "data-section-toggle": group.type, "aria-controls": id + "-body" });
    toggle.append(...folds ? [element("span", { class: "ng-section-x", "aria-hidden": "true" })] : faces(group.type, group.title)); heading.append(element("span", { class: "ng-section-title" }, group.title), toggle);
    // (the button says the section's name itself; said by both, a screen reader would read the heading twice)
    if (folds) { heading.dataset.fold = ""; heading.firstChild.ariaHidden = "true"; }
    const sum = this.lines && !group.more && element("span", { class: "ng-section-sum", id: id + "-sum", "aria-hidden": "true", hidden: "" });
    if (sum) { heading.append(sum); toggle.setAttribute("aria-describedby", sum.id); }
    const content = element("div", { class: "ng-section-body", id: id + "-body" });
    // found by the browser's search: open for this visit, and no choice of the reader's
    if (folds) listen(content, "beforematch", () => { this.found.add(group.type); this.sync(); this.layoutNow(); });
    if (group.type === "videos") { this.mediaSlot = element("div", { "data-reader-media-slot": "" }); content.append(this.mediaSlot); }
    for (const part of control ? [] : group.parts) {
      const fragment = element("article", { "data-reader-article": part.source.dataset.readerArticle, "data-source-path": part.source.dataset.sourcePath });
      if (!ROLES.test(path) && group.parts.some(p => p.source.dataset.readerArticle !== part.source.dataset.readerArticle)) {
        // v1.251.4: once for a run of parts from one page, not once a part: a hub's How it works said "For both sides" twice in a row.
        const said = part.source.dataset.readerArticle === "hub" ? "For both sides" : pathRole(part.source.dataset.sourcePath);
        if (said != group.said) fragment.append(element("p", { class: "ng-section-provenance" }, group.said = said));
      }
      // Keep authored headings, anchors and complete safety text in the source
      // fragment. The new heading supplies the visible semantic group title.
      const sourceHeading = part.node.nodeType === 1 && part.node.querySelector("h2");
      if (sourceHeading && group.parts.length === 1) sourceHeading.classList.add("ng-section-source-title");
      fragment.append(part.node); content.append(fragment);
    }
    // WALL2 (ruling (a) on WALLEV1's finding 1): the tile that holds the edge's wall (site/allowance-edge.mjs, `[data-allowance-wall]`)
    // is always shown, whatever its type's setting, and carries no ✕: a reader who once closed "How it works" met an empty, zero-height
    // tile on a held page while the wall was reported seen. The setting is never rewritten (storage only adds), so every other page
    // of that type stays closed as the reader chose. `walled` is read by `shown`, the one answer for a tile's look.
    const walled = !!content.querySelector("[data-allowance-wall]");
    if (walled) toggle.remove();
    if (!group.more) { card.setAttribute("aria-labelledby", heading.id); card.append(heading); }
    card.append(content);
    this.sections.splice(at, 0, { ...group, id, card, body: content, toggle, control, walled, sum });
    this.tileSizer.observe(card);
    return card;
  }
  // a section's index row (`render`'s, and `lateLinks`' for one that arrives late)
  tocRow(section) {
    const row = element("div", { class: "ng-reader-toc-row", "data-toc-section": section.id, "data-toc-type": section.type });
    const link = element("a", { href: "#" + section.id, "data-section-link": section.id, "aria-label": "Go to " + section.title }, section.title);
    link.style.pointerEvents = "auto";
    row.append(link, eyeOff());
    return section.row = row;
  }
  // D-338 (owner): Video, Moves, Questions, then the article in its own order.
  readingOrder(game) {
    const video = this.sections.filter(s => s.type === "videos");
    return [...(game ? this.gameSections : []), ...video, ...this.sections.filter(s => s.type !== "videos")];
  }
  partEl(part) { return part === "card" ? this.app._landEl : part === "hand" ? this.app.optionsRef.current : null; }
  // A head's press: it closes or opens under the finger, and the head stays where it is and keeps the focus. Closing at the page's very end would pull
  // everything down, so the page keeps the missing room under itself, and gives it back as one scrolls up again (`giveBack`).
  pressHead(type, head) {
    const root = this.root, y = rect(head).top, off = () => rect(head).top - y;
    const shown = !this.shown({ type }); this.found.delete(type);
    this.toggleSection(type, shown); this.layoutNow(); head.focus({ preventScroll: true });
    if (Math.abs(off()) >= .5) root.scrollTop += off();
    const lack = Math.ceil(off()); if (lack < 1) return;
    const room = this.room ||= element("div", { class: "ng-reader-room", "aria-hidden": "true" }); this.articleEl.append(room);
    room.style.height = room.offsetHeight + lack + "px"; root.scrollTop += off();
  }
  giveBack() {
    const root = this.root, h = this.room?.offsetHeight; if (!h) return;
    const need = Math.max(0, Math.ceil(root.scrollTop + root.clientHeight - root.scrollHeight + h)); if (need < h) this.room.style.height = need + "px";
  }
  // THE ROW OF THE SECTIONS' NAMES (`new`, on a phone, where there is no index): it stays at the pane's top while one reads, lights the section being read
  // and follows it. A press on a name goes there and opens it if it is closed. A video on a game page is no section of the row: it stands over the
  // article. reading.css shows it up to 640px.
  jumpRow() {
    this.jump?.remove(); this.jump = this.lit = null; if (!this.lines || !this.sections.length) return;
    const strip = element("div", { class: "ng-jump-in" });
    for (const s of this.sections) if (!s.more && !s.walled && !s.control) strip.append(s.chip = button(s.title, () => {
      if (!this.shown(s)) { this.toggleSection(s.type, true); this.layoutNow(); }
      this.root.scrollTop += rect(s.card).top - rect(this.jump).bottom - 6; s.toggle.focus({ preventScroll: true });
    }, { "data-jump": s.type }));
    this.jump = element("nav", { class: "ng-jump", "aria-label": "Sections of this page" });
    this.jump.append(strip, button("", () => { this.root.scrollTop = 0; }, { "data-jump-top": "", "aria-label": "To the top of the page" }));
    this.body.before(this.jump); this.syncSections(); this.spy();
  }
  spy() {
    if (!this.jump?.offsetHeight) return;
    const line = rect(this.jump).bottom + 12, now = this.sections.filter(s => s.chip && rect(s.card).height && rect(s.card).top <= line).pop()?.chip;
    if (now === this.lit) return;
    this.lit?.removeAttribute("aria-current"); this.lit = now; if (!now) return;
    now.setAttribute("aria-current", "true");
    const strip = now.parentElement; strip.scrollLeft = Math.max(Math.min(strip.scrollLeft, now.offsetLeft - 16), now.offsetLeft + now.offsetWidth + 16 - strip.clientWidth);
  }
  toggleSection(type, shown = !this.shown({ type })) {
    // D-354 N2: reopening Videos is the player's own input, so it settles a pinned landing as a grade
    // does; while pinned, the home the close hid stayed hidden (D-352's sticky rule) until the parts settled.
    if (shown && type === "videos") this.app._readerGraded();
    this.readingInteraction();
    this.app.set("readerSection." + type, shown);
    this.sync();
  }
  syncSections() {
    let focus;
    for (const s of [...this.gameSections, ...this.sections]) {
      const body = s.part ? this.partEl(s.part) : s.body;
      const shown = this.shown(s), focused = !shown && (body?.contains(document.activeElement) || !s.part && s.card.dataset.collapsed !== "true" && s.card.contains(document.activeElement));
      if (s.type === "videos" && !shown && !body.hidden) this.app.pauseLandFilm();
      // A game part's label, row and aria, and the Video row, read paintPart's one answer (an open part shows itself and its own ✕;
      // only a closed one, or one taken away with its landing, leaves its label). A tile's own look keeps its preference.
      if (s.part || s.type === "videos") this.paintPart(s);
      if (!s.part) {
        s.card.dataset.collapsed = String(!shown);
        // U131 b2: a closed tile stays where it is, hidden, unless its message stands in it; nothing moves, so no player reloads (D-501)
        // and both of the old paths (moveBefore, and its absence in Safari and Firefox) are one. A phase goes with Training's first tile.
        const held = this.noticeMap.get(s.type)?.home === s.card;
        s.card.toggleAttribute("data-notice", held);
        const folds = this.folds;
        if (folds && this.findable) { if (shown) body.removeAttribute("hidden"); else body.setAttribute("hidden", "until-found"); } else body.hidden = body.inert = !shown;
        s.card.hidden = !shown && !held && (!folds || !!s.more);
        s.chip?.toggleAttribute("data-closed", !shown);
        if (s.sum) { if (!shown && !s.sum.textContent) s.sum.textContent = s.control ? "" : sectionLine(s.type, this.sections.filter(x => x.type === s.type).map(x => x.body)); s.sum.parentElement.toggleAttribute("data-sum", !(s.sum.hidden = shown || !s.sum.textContent)); }
        if (s.type !== "videos") s.row?.setAttribute("data-collapsed", String(!shown));
        if (s.toggle.getAttribute("aria-expanded") !== String(shown)) {
          s.toggle.setAttribute("aria-expanded", String(shown)); s.toggle.setAttribute("aria-label", (folds ? "" : shown ? "Hide " : "Show ") + s.title);
        }
      }
      // U11: where the index shows, a closed section has no control in the content, so focus goes to its index row.
      // U131 b2: nothing is left where it was, so focus goes to its index row, else the reader (the message's Undo takes it only after a
      // key, in notice()).
      if (focused) focus = this.folds && !s.more ? s.toggle : this.root.hasAttribute("data-indexed") && s.row?.querySelector("a") || this.root;
    }
    focus?.focus({ preventScroll: true });
  }

  link(event) {
    const link = event.target.closest("a[href]");
    // WALLEV1: only while a wall is up. WALL2: the self-host line is its own action, never also "link"
    if (link && this.wallAt) this.wallPress(link.closest(".ng-section-card"), link.hasAttribute("data-wall-host") ? NG_WALL_ACTIONS.host : "link");
    // The one listener that counts a press on a course link stands on the document (app.src.jsx), where nothing stopped here arrives.
    this.app._onAffiliateClick(event);
    // Quartz's global handler ignores defaultPrevented. Stop propagation even for
    // modified clicks, while leaving the browser's new-tab behavior untouched.
    event.stopPropagation();
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank" || link.hasAttribute("download")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !own(cleanPath(url.href))) return;
    if (link.dataset.readerAnchor) {
      event.preventDefault(); this.readingInteraction();
      this.anchor(url.hash, link.closest("article") || this.root); return;
    }
    if (link.dataset.sectionLink) {
      event.preventDefault(); this.readingInteraction();
      const section = [...this.gameSections, ...this.sections].find(s => s.id === link.dataset.sectionLink);
      // U11 (owner): where the index shows, a closed section leaves no placeholder in the content, so its
      // index row reopens it before going there. (BGCLOSE, v1.294.0: a card or film "the background tap took away" was
      // brought back here too, v1.253.0; a press on the map closes the whole page now, the index with it, so there is
      // no such card to bring back and that branch is gone.)
      if (section && this.root.hasAttribute("data-indexed") && !this.shown(section)) {
        if (section.part) this.toggle(section.part); else this.toggleSection(section.type, true);
        this.layoutNow();
      }
      // An open game part is its own landmark; a closed one is its label. A section's
      // top edge leads, and focus goes to its one control.
      if (section?.part) this.scrollTo(this.on(section.part) && this.partEl(section.part) || section.toggle);
      else if (section) this.scrollTo(section.card, section.toggle);
      return;
    }
    if (CONTENT.test(url.pathname) || !/\.[a-z0-9]+$/i.test(url.pathname)) {
      // Both reader stages normalize URLs; keep the parsed query/hash without rebuilding them.
      event.preventDefault(); this.app._readArticle(url, true, true, "article_link");
    }
  }
  anchor(hash, scope = this.root) {
    const id = decodeURIComponent(hash.replace(/^#/, ""));
    const fragments = scope.dataset?.sourcePath ? [...this.root.querySelectorAll("article[data-source-path]")].filter(a => a.dataset.sourcePath === scope.dataset.sourcePath) : [scope];
    // The link's own source page answers first: ids repeat across pages. S1 a: a seat's guide lives in its hub's fragment.
    const node = [...fragments, this.root].map(f => f.querySelector('[data-source-id="' + CSS.escape(id) + '"]')).find(Boolean);
    if (!node) return;
    node.tabIndex = -1;
    const section = node.closest(".ng-section-card");
    // D-482: a closed target is hidden (U131 b2; inside U25 a's disclosure before). Reveal it before measuring/focusing, just as an
    // index link reveals its section.
    if (section?.dataset.collapsed === "true") {
      this.toggleSection(section.dataset.sectionType, true); this.layoutNow();
    }
    // (a heading its card's own stands for, and a place with nothing in it, have no width: the card's head is where to land)
    const to = this.scrollTo(rect(node).width ? node : section.querySelector("[data-section-toggle]"));
    this.app._writeUrl(this.path + hash, { ngReading: !!this.intent }, true);
    return to;
  }
  scrollTo(node, focus = node) {
    // U65 leaves no painted game Videos card. Both its disclosure and index navigate to
    // the surviving film, whose close control can retain focus after the old label disappears.
    if ("mediaControl" in node.dataset) {
      node = this.mediaHome;
      focus = node.querySelector("[data-film-close]");
    }
    // (the row of names stands over the article's top, never over the game above it; what the browser scrolls to by itself: `scroll-padding`, reading.css)
    this.root.scrollTop += rect(node).top - rect(this.root).top - 6 - (this.articleEl.contains(node) && this.jump?.offsetHeight || 0);
    if (focus) focus.focus({ preventScroll: true });
    return node;
  }
  // As the line held too: what comes in above moves it from there, and the next change of width would have brought the page back to where it had stood.
  freeSect() { if (this.askedSect) this.askedSect = this.held = 0; }
  readingInteraction(type, event) {
    // U47 d / APTS-R4: a scroll does not decline a question still asking. Chromium sends a touch or pen press's
    // pointerdown BEFORE touchstart, so that press counts as a scroll too; a link still declines on its click
    // (sections and anchors below come back here with no type, articles through _readArticle).
    const scroll = type === "wheel" || type === "touchstart" || type === "pointerdown" && event.pointerType !== "mouse";
    // Reading stops the game every time it is running: since D-338 a Videos clip is reading too, so
    // a pane that paused first can resume the game on close while the reader is still reading.
    // SHORT1: with a taken-up question's card on the screen and one of its answers out of view, a scroll is the player reaching
    // for it, not reading (the owner: reaching for an answer must never decline it), so it returns here untouched (`!scroll`
    // keeps the decline out). Until v1.262.3 it declined on touch-down. The app owns the rest (`_rch`, app.src.jsx): this file's
    // bytes are deferred and capped to the byte, the app's are not; folded into this line it costs 20 B.
    if (scroll && this.app._rch() || this.interacting && this.app.paused) { if (!scroll && !this.intent) this.app._declineLandQ("reading"); return; }
    this.interacting = true;
    if (!this.intent) this.app._declineLandQ("reading", scroll);
    this.app.setPaused(true); this.app._chainArticle(false);   // (in the opponent's turn page and index are stepped back: not under a reader)
    // Do not move text during a drag selection. The clock is already declined;
    // expanding after pointerup keeps the browser's native selection intact.
    if (type === "pointerdown") {
      this.selecting = true;
      this.selectionEnd = () => { this.selecting = false; if (!this.app.__ngDestroyed) this.sync(); };
      listen(document, "pointerup", this.selectionEnd, { once: true, signal: this.life?.signal });
    }
    this.sync();
  }
  // WHAT THE PLAYER TYPED, AND WHERE THEY PUT THE FOCUS, ARE NOT TAKEN BY A READER THAT LANDS LATER (REFSEARCH;
  // the third read of #432, finding 1: after an early search press on a principle, system or learning page, "arm" typed
  // before the reader's own file landed was emptied when it landed, and the focus jumped to the article's heading, 4 of
  // 4). The reader asks these two when a reference page arrives in it (they stood in app.src.jsx until v1.434.0). `_readArticle` shuts the panel when a page is
  // ASKED for, so a panel that is open when the page LANDS was opened by the player since: its query is theirs and
  // stays. And the article's heading takes the focus only while they have not put it somewhere themselves: the panel
  // shut, and no text field focused. A plain arrival (no press) still ends on the heading, for a screen-reader user.
  _referenceArrives() {
    const a = this.app;
    a.clearFocus();
    if (a.deckShown) return;
    a._exQ = ""; if (a.explorerSearchRef.current) a.explorerSearchRef.current.value = "";
  }
  _readerMayFocus() {
    const a = this.app, at = document.activeElement;
    return !a.deckShown && !(at && at.closest && at.closest("input,textarea,select,[contenteditable]"));
  }
  leaveReading() {
    document.removeEventListener("pointerup", this.selectionEnd);
    this.selecting = false;
    this.app._readerIntent = false;
    this.intent = false; this.interacting = false;
    this.sync();
  }
  beginPlay() {
    if (!this.intent && !this.interacting) return;
    const a = this.app;
    this.startLine?.remove();   // with the cards it stands over, not a frame after them (the next layout says the same)
    this.leaveReading();
    // A finish can clear the hand before the next tick. Record the deliberate
    // start here so that a one-action roll is still eligible for its history.
    a._played = true;
    a._applyLayers();
    a._engage();
    a.setPaused(false);
  }
  on(part) {
    if (part === "film") return sectionShown(this.app, "videos");
    return !GAME_KEYS[part] || this.app.get(GAME_KEYS[part], true) !== false;
  }
  // The only callers are a closed part's label and its index row, so this only ever OPENS: it never turns a part off, even when the
  // look it was pressed in is a frame stale (#354's review, round 7 finding 1, where a stale "closed" label saved landCard off). A part
  // off by its preference opens. (BGCLOSE: a part "the background tap took away" came back here too; that state is gone.)
  toggle(part) {
    const a = this.app;
    if (part === "film") { this.toggleSection("videos", true); return; }
    if (!this.on(part)) a.setLayer(part, true, "reader");
    else { this.sync(); return; }
    this.interacting = false;
    this.sync();
    // The label just pressed is hidden once its part reopens: focus that part's own ✕.
    const reopened = part === "card" ? a._landEl?.querySelector("[data-land-close]") : a._handCloseEl;
    (reopened || this.gameSections.find(s => s.part === part)?.toggle)?.focus({ preventScroll: true });
  }
  // HIDESEC2: where a part's message stands. A game part's is its label slot; a game page's video is the film's home in the stage (it
  // takes the film's width and column there, layoutNow); a section's, and a reference page's Video, is the section's own tile.
  // #372's review (D6): on an index page several "additional" tiles share one setting, so a section's message takes the tile that was
  // pressed (its own place, its own heading), never the first tile of its type.
  noticeHome(key, tile) {
    const part = this.gameSections.find(s => s.part === key);
    if (part) return part.card;
    if (key === "videos" && !this.ownsMedia()) return this.mediaHome;
    return tile || this.sections.find(s => s.type === key)?.card;
  }
  // Said aloud and shown nowhere: emptied first, so that the same words are heard again.
  say(words) {
    const live = this.live; live.textContent = "";
    requestAnimationFrame(() => live.textContent = words);
  }
  notice(key, tile) {
    const a = this.app, home = this.noticeHome(key, tile), part = this.gameSections.find(s => s.part === key);
    const title = part ? part.title : key === "videos" ? "Video" : this.sections.find(s => s.card === home)?.title;
    this.dropNotice(key);
    if (!home || !title) return;
    // v1.438.0: where a closed part keeps its head, that is the way back, and it does not go after five seconds
    if (this.folds) { this.sync(); this.layoutNow(); (part || this.sections.find(s => s.type === key)).toggle.focus({ preventScroll: true }); return; }
    // A screen reader hears the plain sentence once, from one live region that is always in the tree; the painted copy is not live.
    const said = title + " hidden. You can show it again in Settings.";
    this.say(said);
    const box = element("div", { class: "ng-hidesec-notice", "data-hidesec-notice": key, "data-phase": "on" });
    const line = element("span", { class: "ng-hidesec-line" });
    // SET1: Settings opens on the group that holds this part's switch: the moves and the question card are the roll's, every
    // section (the video too) is the article's.
    line.append(element("b", {}, title), " hidden. You can show it again in ",
      button("Settings", () => { a._settingsAim = key; a.openSettings(part ? "rolling" : "reading", "reader"); }, { "data-hidesec-settings": key, "aria-label": "Open Settings at " + title }), ".");
    const undo = button("Undo", () => this.undoNotice(key), { "data-hidesec-undo": key, "aria-label": "Undo: show " + title + " again" });
    box.append(line, undo);
    const n = { key, home, box, hold: {} };
    this.noticeMap.set(key, n);
    const up = () => this.holdNotice(n, "down", false);
    listen(box, "pointerenter", e => { if (e.pointerType === "mouse") this.holdNotice(n, "over", true); });
    listen(box, "pointerleave", e => { if (e.pointerType === "mouse") this.holdNotice(n, "over", false); });
    listen(box, "pointerdown", () => {
      this.holdNotice(n, "down", true);
      for (const type of ["pointerup", "pointercancel"]) listen(document, type, up, { once: true, signal: this.life?.signal });
    });
    // Focus holds it only when a key put it there: a tap's click focuses the button it lands on (measured: a tap on the leaving place
    // focused Undo) and a finger never takes focus back, so that hold never lifted.
    listen(box, "focusin", () => { if (byKey) this.holdNotice(n, "focus", true); });
    listen(box, "focusout", e => { if (!box.contains(e.relatedTarget)) this.holdNotice(n, "focus", false); });
    home.append(box);
    this.sync(); this.layoutNow();
    if (byKey) undo.focus({ preventScroll: true });
    this.armNotice(n, NOTICE_MS);
  }
  armNotice(n, ms) { clearTimeout(n.timer); n.timer = setTimeout(() => this.leaveNotice(n), ms); }
  noticeHeld(n) { return Object.values(n.hold).some(Boolean); }
  holdNotice(n, why, on) {
    n.hold[why] = on;
    if (this.noticeMap.get(n.key) !== n) return;
    if (this.noticeHeld(n)) {
      clearTimeout(n.timer);
      // A press on (or a mouse over) a leaving message's place is aimed at it: it comes back.
      if (n.box.dataset.phase !== "on") { n.box.dataset.phase = "on"; n.quiet = false; for (const c of n.box.children) c.inert = false; }
    } else this.armNotice(n, AGAIN_MS);
  }
  leaveNotice(n) {
    if (this.noticeHeld(n) || this.noticeMap.get(n.key) !== n) return;
    // Its controls stop taking presses at once; its place keeps its height and takes them (holdNotice) until the places close.
    n.box.dataset.phase = "leaving";
    for (const c of n.box.children) c.inert = true;
    const fade = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : FADE_MS;
    clearTimeout(n.timer); n.timer = setTimeout(() => { n.quiet = true; this.closeNotices(); }, fade + QUIET_MS);
  }
  // The last message to go quiet closes every place at once, and a press starting inside one in the next SHIELD_MS is swallowed.
  // #372's review (D1): it is also asked after any drop (an Undo, a part shown again, a page change), because the message that went
  // quiet first returned here early and nothing asked again: it stood leaving for good, invisible and taking presses.
  closeNotices() {
    const all = [...this.noticeMap.values()];
    if (!all.length || all.some(n => n.box.dataset.phase !== "leaving" || !n.quiet || this.noticeHeld(n))) return;
    const until = performance.now() + SHIELD_MS;
    this.shields = all.map(n => ({ r: rect(n.box), until }));
    for (const n of all) { clearTimeout(n.timer); n.box.remove(); }
    this.noticeMap.clear();
    this.sync(); this.layoutNow();
  }
  dropNotice(key) {
    const n = this.noticeMap.get(key);
    if (!n) return;
    clearTimeout(n.timer); n.box.remove(); this.noticeMap.delete(key);
  }
  dropNotices() {
    if (!this.noticeMap.size && !this.shields.length) return;
    for (const key of [...this.noticeMap.keys()]) this.dropNotice(key);
    this.shields = [];
    this.sync(); this.layoutNow();
  }
  undoNotice(key) {
    const a = this.app, home = this.noticeMap.get(key)?.home;
    this.dropNotice(key);
    // #372's review (D3): a game part's Undo turns on its own part only. toggle() also restores a landing a map tap took away, so
    // Moves' Undo brought back a card the player had sent away.
    if (this.gameSections.some(s => s.part === key)) {
      a.setLayer(key, true, "undo"); this.interacting = false; this.sync(); this.layoutNow();
      (key === "card" ? a._landEl?.querySelector("[data-land-close]") : a._handCloseEl)?.focus({ preventScroll: true });
    } else {
      this.toggleSection(key, true); this.layoutNow();
      // The part comes back where its message stood, in view, so nothing scrolls; focus goes to its own close, as a reopen from that
      // close's twin did (U65: a game page's video focuses the film's ✕).
      const s = this.sections.find(s => s.card === home) || this.sections.find(s => s.type === key);
      (s?.control ? a._landFilmEl?.querySelector("[data-film-close]") : s?.toggle)?.focus({ preventScroll: true });
    }
    this.closeNotices();
  }
  // Window capture, ahead of every handler: a press that starts in a just-closed place is swallowed whole (down, up, the touch's own
  // events and the click), so it cannot land on what moved there. A new press elsewhere starts clean.
  shield(event) {
    if (event.type === "pointerdown") {
      const now = performance.now(), x = event.clientX, y = event.clientY;
      this.shields = (this.shields || []).filter(s => now < s.until);
      this.swallowing = this.shields.some(({ r }) => x >= r.left && x < r.right && y >= r.top && y < r.bottom) ? now : 0;
    }
    // #372's review (D4): one press, 800 ms at most: a press whose click never comes (a cancelled touch) cannot leave it armed for the
    // next key or script click.
    if (!this.swallowing || performance.now() - this.swallowing > 800) { this.swallowing = 0; return; }
    event.stopImmediatePropagation();
    if (event.cancelable && !event.type.startsWith("touch")) event.preventDefault();
    if (event.type === "click") this.swallowing = 0;
  }
  // ONE answer for a game part's look and the Video row's (#354's review, round 7 findings 1 and 6): closed by its preference. The
  // label, the index row, aria-expanded and the Hide/Show text all read it, and every layout pass paints it, so none can go stale
  // when the landing's state moves without a sync (a commit). (BGCLOSE, v1.294.0: "or taken away with this landing by a
  // background tap" was its second clause, `_landAway`; a press on the map closes the whole page now, so the clause is gone.)
  partClosed(s) { return !this.shown(s); }
  // A tile's or a part's look: its preference, but a tile that holds the edge's wall always shows (WALL2, `tile`).
  shown(s) { return s.part ? this.on(s.part) : s.walled || this.found?.has(s.type) || sectionShown(this.app, s.type, !this.tail || STARTS_OPEN.test(s.type)); }
  paintPart(s) {
    const closed = this.partClosed(s);
    s.row?.setAttribute("data-collapsed", String(closed));
    if (!s.part) return;
    s.card.dataset.collapsed = String(closed);
    const held = this.noticeMap.has(s.part);
    s.card.toggleAttribute("data-notice", held);
    // BGCLOSE (v1.294.0): the label's slot shows only while a closed part's message stands in it. Its second case, "closed while
    // its preference is on", was the card a background tap took away (`_landAway`): the "Questions" label with the struck eye.
    // A press on the map closes the whole page now, so that case cannot arise, and the label itself is never shown (its
    // button stays as the part's `aria-controls` holder and focus fallback; the stylesheet hides it under a message).
    // (v1.438.0: but in a look that folds a closed part is its head, like any section)
    s.card.toggleAttribute("data-fold", !!this.folds);
    s.card.hidden = !(this.folds ? closed : held) || REFERENCE.test(this.path);
    if (s.toggle.getAttribute("aria-expanded") !== String(!closed)) {
      s.toggle.setAttribute("aria-expanded", String(!closed)); s.toggle.setAttribute("aria-label", (closed ? "Show " : "Hide ") + s.title);
    }
  }
  sync() {
    const a = this.app, wrap = a.wrapRef.current;
    // HIDESEC2: a message goes at once, with no gap left, when its part comes back by any road (Undo, Settings, the index row, another
    // device) or its place goes (a new article replaces the tiles). The part itself takes the place, so nothing moves under a press.
    let dropped = 0;
    for (const n of [...this.noticeMap.values()]) {
      if (!n.home.isConnected || (this.gameSections.some(s => s.part === n.key) ? this.on(n.key) : sectionShown(a, n.key))) { this.dropNotice(n.key); dropped++; }
    }
    const expanded = !!(this.interacting && !this.selecting);
    this.root.toggleAttribute("data-reading-expanded", expanded);
    wrap.classList.toggle("ng-reader-dormant", !!this.intent);
    this.syncMedia();
    this.syncSections();
    this.publishCard(a._landEl);
    if (dropped) this.closeNotices();
  }
  // D-338: the film's one home is its Videos section, first in the flow, under the section's one preference.
  // v1.253.0: the article can no longer be put away, so that is always so; the app still asks.
  wantsMedia() { return true; }
  ownsMedia(host = this.app._landFilmEl) { return !!host && host.parentElement === this.mediaSlot; }
  placesMedia(host = this.app._landFilmEl) { return !!host && (host.parentElement === this.mediaSlot || host.parentElement === this.mediaHome); }
  // A suspended player needs an explicit way to resume. Keep this presentation deferred; pauseLandFilm
  // remains the owner's API. A stale player (a fallback move discarded its handle) is reopened by this press like any
  // other: since VID1 every open is the theater and plays at once (was v1.230.0's expandClip `resume` flag).
  resumeFilm(card) {
    if (card.querySelector("[data-film-resume]")) return;
    const a = this.app;
    const play = button("Play", () => {
      if (card._mediaStale) { const clip = card._mediaClip; a.collapseClip(card); a.expandClip(card, clip); }
      else { card._mediaPaused = false; try { card._player?.playVideo(); } catch (error) {} play.remove(); }
    }, { class: "ng-film-resume", "data-film-resume": "", "aria-label": "Resume video" });
    card.append(play);
  }
  // (Here since v1.434.0, from app.src.jsx: only the reader calls it, and the first download has no room for what comes after it.)
  // appendChild reloads an embed. Its old API object is no longer a live player;
  // callbacks carry a generation, and only an explicit normal play can bind anew.
  _landFilmMoved() {
    const a = this.app;
    for (const card of a._landFilmEl?.querySelectorAll(".ng-clip") || []) {
      if (!card._expanded) continue;
      card._mediaPaused = true; card._mediaStale = true;
      card._mediaGeneration = (card._mediaGeneration || 0) + 1;
      if (card._loop) { clearInterval(card._loop); card._loop = null; }
      card._player = null;
      // A reloaded autoplay URL can start without an API callback. Keep the
      // same iframe stopped; only the normal Play path binds a new player.
      const frame = card.querySelector("iframe");
      if (frame) { frame.removeAttribute("srcdoc"); frame.src = "about:blank"; }
    }
  }
  // The ONLY placement writer. Both parents remain connected. Native moveBefore
  // keeps an active iframe alive; the LibreWolf-compatible fallback pauses first.
  place(target) {
    const host = this.media;
    if (!host || !target?.isConnected || !host.isConnected || host.parentElement === target) return;
    if (typeof target.moveBefore === "function") target.moveBefore(host, target === this.mediaOrigin && this.mediaNext?.parentElement === target ? this.mediaNext : null);
    else { this.app.pauseLandFilm(); target.appendChild(host); this._landFilmMoved(); }
    host.toggleAttribute("data-reader-media", target === this.mediaSlot);
    host.toggleAttribute("data-reader-game-media", target === this.mediaHome);
    this.app._dockLandFilm();
  }
  syncMedia() {
    const a = this.app, hit = this.path && a._nodeAndRoleForPath(this.path);
    // hit.role is the origin's top/bottom game seat. A technique's media role
    // is its authored attacker/defender perspective, a different coordinate.
    const node = hit && a.nodes[hit.idx];
    const mediaRole = node?.ty === "positions" ? hit.role || a.playerRole : /\/Defender$/.test(this.path || "") || node?.role === "defender" ? "defender" : "attacker";
    const wants = this.wantsMedia() && !!this.mediaSlot;
    const referencePath = hit?.idx < 0 ? this.path : undefined;
    if (wants && referencePath && this.referenceClips?.length && a._landFilmEl?.dataset.referenceFilm !== referencePath) a._renderLandFilm(this.referenceClips, referencePath);
    // Clip supply belongs to the existing owner. A late/mismatched role never
    // becomes an alternative resolver in the reader (escape owns that feed).
    if (wants && !a._landFilmEl && hit?.idx >= 0 && a._landIdx === hit.idx) {
      const n = a.nodes[hit.idx], role = a._landPerspSide(n) || a.playerRole;
      if (mediaRole === role) {
        const clips = a._landFilmClips(n);
        if (clips?.length) a._renderLandFilm(clips);
      }
    }
    const host = a._landFilmEl;
    if (host && host !== this.media) {
      this.place(this.mediaHome);
      this.media = host; this.mediaOrigin = host.parentElement; this.mediaNext = host.nextSibling;
    }
    // Once a landing's parts are out (`pub`), its film is told by the LANDING, not by the article on show: that one can still be the last
    // place's, where the landing's own opens after the 0.8 s, and its film passed for another place's as the hold began. Only until a page
    // opens (`openedFor`): over another one, opened beside the board, the film of this landing is folded away.
    const q = a._readerQueued, own = q?.pub && q !== this.openedFor;
    const correct = host && hit && (referencePath ? host.dataset.referenceFilm === referencePath : host._ngMediaIdx === (own ? q : hit).idx && (own || host._ngMediaRole === mediaRole));
    if (referencePath && !wants) a.pauseLandFilm();
    // D-368 (layout C, the video cards' approved A geometry): a game node's current card keeps the game's
    // media home, beside the question on a desktop and above it on a phone, under the Videos section's own
    // toggle. A reference page's film is reading and keeps its Videos slot.
    if (wants && correct && !a._readerPin && referencePath) this.place(this.mediaSlot);
    else this.place(this.mediaHome);
    // Without a Videos section the film keeps the game home, still under that one preference.
    if (host) host.hidden = wants ? !correct || !referencePath && !sectionShown(a, "videos") : this.wantsMedia() ? !sectionShown(a, "videos") : !a.get("landFilm", true);
    if (this.ownsMedia()) {
      host.hidden = false;
      if (!sectionShown(a, "videos")) a.pauseLandFilm();
    }
  }
  restoreGame() {
    for (const [el, home] of this.gameHomes) {
      this.resize.unobserve(el);
      if (el.isConnected && home.parent?.isConnected) {
        home.parent.insertBefore(el, home.next?.parentElement === home.parent ? home.next : null);
        for (const [key, value, priority] of home.styles) { if (value) el.style.setProperty(key, value, priority); else el.style.removeProperty(key); }
        el.removeAttribute("data-reader-game-part");
      }
    }
    this.gameHomes.clear(); this.game.style.height = "0px";
  }
  gameKey(event) {
    // Game keys still read the whole question; End must not jump past it to the
    // article's final source. Article focus retains the browser's native keys.
    const a = this.app, card = a._landEl, target = event.target;
    if (!card || this.interacting || a.deckShown || a._landHidden() || event.metaKey || event.ctrlKey || event.altKey ||
        target !== document.body && !this.game.contains(target) || target?.closest("input,textarea,select,[contenteditable]") ||
        !/^(Home|End|PageUp|PageDown)$/.test(event.key)) return false;
    // The question's own span: since D-338 Videos and Moves sit above it, so Home is its top edge.
    // Home and PageUp never move the view down (D5-S2: at arrival the reader sits above the card).
    // Under the window's edge (it comes after the video, v1.435.0) PageDown turns one page and stops at it: it went there at once, past what nobody
    // had seen. And from its top edge PageUp and Home go on up: the moves and the video stand there.
    const { root } = this, top = root.scrollTop, page = root.clientHeight, step = page * .85, at = card.offsetTop, start = Math.max(0, at - 6), end = Math.max(start, at + card.offsetHeight + 12 - page), up = top > start ? start : 0;
    root.scrollTop = event.key === "Home" ? up : event.key === "End" ? end : event.key === "PageUp" ? Math.max(up, top - step)
      : at > top + page - 44 ? Math.min(start, top + step) : Math.max(start, Math.min(end, top + step));
    event.preventDefault();
    return true;
  }
  // U9 b (owner): the old site's table of contents. Each row's opacity follows how much of its part is in
  // view (0.35 to 0.85), and the index scrolls to keep the most visible row in its middle when that changes.
  syncIndex() {
    const c = this.contents;
    if (!c || c.hidden) return;
    const view = rect(this.root), span = view.height || 1;
    let best = null, most = 0;
    for (const s of [...this.gameSections, ...this.sections]) {
      if (!s.row) continue;
      const parts = s.part ? [this.partEl(s.part), s.card] : [...this.sections.filter(x => x.title == s.title).map(x => x.card), s.type === "videos" && this.media?.parentElement === this.mediaHome ? this.mediaHome : null];
      let seen = 0;
      for (const el of parts) {
        const r = el?.isConnected && !el.hidden && rect(el);
        if (r?.height) seen = Math.max(seen, Math.max(0, Math.min(r.bottom, view.bottom) - Math.max(r.top, view.top)) / Math.min(r.height, span));
      }
      s.row.style.opacity = (.35 + .5 * seen).toFixed(2);
      if (seen > most) { most = seen; best = s.row; }
    }
    if (best && best !== this.indexBest) { this.indexBest = best; c.scrollTop = best.offsetTop - c.clientHeight / 2 + best.clientHeight / 2; }
  }
  /** Is this press where the index stood when it was pressed, 0.6 s ago or less? (`pressed`; the events' own clock, which a busy page does not stretch) */
  indexLeft(e) {
    const p = this.pressed, b = p?.box;
    return !!b && e.timeStamp - p.t < 600 && e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
  }
  // UXLAB #88: the index scrolls with no scrollbar, so an edge fades only while there is more of it that way: "t" above, "b" below
  // (reading.css). Read on the index's own scroll and after each layout of its band; it writes one attribute and nothing else.
  indexFade() {
    const c = this.contents;
    if (!c || c.hidden) return;
    const fade = (c.scrollTop > 1 ? "t" : "") + (c.scrollTop + c.clientHeight < c.scrollHeight - 1 ? "b" : "");
    // written only when it changes (a scroll's every event reads it); none is no attribute, so no mask
    fade ? c.dataset.tocFade != fade && (c.dataset.tocFade = fade) : delete c.dataset.tocFade;
  }
  layout() {
    if (this.layoutFrame || this.app.__ngDestroyed) return;
    this.layoutFrame = requestAnimationFrame(() => { this.layoutFrame = 0; this.layoutNow(); });
  }
  /** THE PICTURE OF AN EXCHANGE (`_shot`, app.src.jsx): how wide, and where it looks. Read every frame, composed anew only when a light sets
   *  off (`pulse.path`), the window changes size, or the drawer opens or closes: the room is what the drawer leaves once it stands.
   *  HOW WIDE: every place of the exchange so far, if they fit; else those the light goes to now; never closer than the roll's own framing of
   *  the place, never closer than it was, and never made wider than `max`, for past that the places are dots.
   *  WHERE: the least pan that brings them in. `views` = the picture with the light at each place of its way: that place always in it, then
   *  what comes next, then where it came from, then the rest, each as far as the ones before it allow. While the light travels the picture
   *  goes from one to the next at the light's own pace, a moment ahead of it (`lead`: what the camera's spring lags), so the light stays in it. */
  shot(s) {
    const a = this.app, p = a.pulse, size = [a.W, a.H, Math.round(a._paneLayout(true).left)].join("x");
    const fresh = !s.views || p && p.path !== s.path || s.size !== size;
    if (fresh) { s.size = size; s.end = null; this.compose(s, p ? p.path : s.path || [a.currentPos]); }
    s.ride = false;
    // the page can be scrolled while the game stands: the picture is the one of the moment it stopped (v1.437.1's rule: the map stands still under the page)
    const top = this.root.scrollTop; if (fresh || !a.paused) s.top = top;
    const view = c => a._paneCameraTarget({ cx: c[0], cy: c[1], vw: s.w, _paneFraction: s.pane }), last = s.views.length - 1;
    // the move played stands clear of everything that lies over the map, its name with it. Between an attack's entry and its finish no move is under way for a second,
    // and after a miss none until the opponent's: the picture is kept, it does not fall back and come again
    const end = a._execution && !(s.end && s.top !== top) ? (s.end = this.frameExecution(view(s.views[last]), a.nodes[a._exchangeAt()])) : s.end || view(s.views[last]);
    if (!p || p.done || p.path !== s.path || p.seg >= last) return end;
    const i = p.seg, from = view(a._execution ? s.near([p.path[i]], [end.cx, end.cy]) : s.views[i]), to = i + 1 < last ? view(s.views[i + 1]) : end;
    // LESS MOTION: placed, not travelled. The picture stands where this leg leads to from when the light sets out
    if (from.cx === to.cx && from.cy === to.cy || a._reducedMotion()) return to;
    // (the light waits 0.38 s before it sets out: `updateTravel`)
    const sec = p.t + ((i || p.t ? 0 : Math.min(0, a.now - p.t0 - .38)) + NG_SHOT.lead) / a._legTime(p.path[i], p.path[i + 1], p.cap), e = a.ease(Math.max(0, Math.min(1, sec)));
    s.ride = !fresh;
    return { ...to, cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e };
  }
  compose(s, path) {
    const a = this.app, n = a.nodes, W = a.W, H = a.H, P = a._paneLayout(true), R = { ...a._viewRect({ band: true }), left: P.left }, T = a.camTarget, ly = a._LY || (q => q.y), [L, U, E, D] = NG_SHOT.calm;
    s.path = path; s.ids = [...new Set([...path, ...(s.ids || [])])];
    // where the camera may stand at the width w to have every one of `ids` in the calm of the band, as it is drawn: both its dots, and their light
    const stand = (ids, w) => ids.map(i => {
      const q = n[i], m = a.pairMid(q), z = w / W, r = q.r * 1.28 * Math.max(.4, Math.min(1, w / (a.graphW * .5))), v = r + (q.pi >= 0 ? Math.abs(ly(q) - m.y) : 0), g = 8 * z;
      return [m.x + (W / 2 - R.right) * z + Math.max(E * z, r + g), m.x + (W / 2 - R.left) * z - Math.max(L * z, r + g), m.y + (H / 2 - R.bottom) * z + Math.max(D * z, v + g), m.y + (H / 2 - R.top) * z - Math.max(U * z, v + g)];
    });
    const fits = (ids, w) => { const v = stand(ids, w), most = k => Math.max(...v.map(q => q[k])), least = k => Math.min(...v.map(q => q[k])); return most(0) <= least(1) && most(2) <= least(3); };
    // (its limit too is the one it began with: a place it only passes through may stand wider by itself, and raised it)
    const rest = s.w ? 0 : a.rollCamTarget(a.pairMid(n[path[0]]), false, path[0]).vw, max = s.max ||= Math.max(rest, NG_SHOT.max * a.graphW * a.ROLL_ZOOM);
    const was = s.w || Math.max(rest, Math.min(Math.max(max, NG_SHOT.far * a.graphW), a.cam.vw)), wide = ids => { let w = was; while (w < max && !fits(ids, w)) w = Math.min(max, w * 1.02); return w; };
    s.w = wide(s.ids); if (!fits(s.ids, s.w)) s.w = wide(path);
    // as far as the ones before it allow: each narrows where the camera may stand, or draws it to its own side
    s.near = (ids, at) => {
      const c = [-1e9, 1e9, -1e9, 1e9], into = (v, k) => Math.max(c[k], Math.min(c[k + 1], v));
      for (const [x0, x1, y0, y1] of stand(ids, s.w)) for (const [k, lo, hi] of [[0, x0, x1], [2, y0, y1]]) [c[k], c[k + 1]] = lo > hi ? [into((lo + hi) / 2, k), into((lo + hi) / 2, k)] : [into(lo, k), into(hi, k)];
      return [into(at[0], 0), into(at[1], 2)];
    };
    // what stands in the middle of the band stays there while the picture widens
    s.pane = P.shift / W;
    let at = [T.cx - (s.pane - (T._paneFraction || 0)) * T.vw + ((R.left + R.right - W) / 2) * (T.vw - s.w) / W, T.cy + ((R.top + R.bottom - H) / 2) * (T.vw - s.w) / W];
    s.views = path.map((_, i) => at = s.near([...path.slice(i), ...path.slice(0, i).reverse(), ...s.ids], at));
  }
  frameExecution(target, node) {
    // D-322: a scrolled-to-top choice must keep its clicked rectangle. Fit the
    // whole pair/name around occupied surfaces, not above an impossible band.
    // This target still flies through the app's integrator; arrival, manual
    // input and leases never call this execution-only seam.
    const a = this.app, W = a.W, H = a.H, scale = W / target.vw;
    // Both fallbacks COUNT (traps §6.6): journeys assert noFit is 0 where a slot must exist.
    const said = a._execFrame || (a._execFrame = { noFrame: 0, noFit: 0 });
    // updateCamera runs before draw: until the first frame publishes _LY there is no
    // painted pair to clear (the pumped clock reached this and threw from the loop).
    if (!a._LY) { said.noFrame++; return target; }
    const k = Math.max(.4, Math.min(1, target.vw / (a.graphW * .5)));
    const point = q => ({ x: W / 2 + (q.x - target.cx) * scale, y: H / 2 + (a._LY(q) - target.cy) * scale });
    const pair = [node, node.pi >= 0 ? a.nodes[node.pi] : null].filter(Boolean);
    const orbs = pair.map(q => { const p = point(q), r = a._nodeHalfW(q, scale, k, a._lodK ?? 1); return { left: p.x - r, right: p.x + r, top: p.y - r, bottom: p.y + r }; });
    const p = point(node), midY = H / 2 + (a.pairMid(node).y - target.cy) * scale;
    // The shared full-size name width also bounds the smaller travelling name.
    // Reserve the role and qualifier rows at either naming anchor (seat/pair).
    const box = { left: Math.min(...orbs.map(r => r.left)), right: Math.max(...orbs.map(r => r.right)) + 11 + Math.max(80, a._labelWidthPx(node)),
      top: Math.min(...orbs.map(r => r.top), p.y - 36, midY - 36), bottom: Math.max(...orbs.map(r => r.bottom), p.y + 40, midY + 40) };
    // ...and the ring of its chance (v1.437.3), which the needle goes all the way round: as wide as draw() has it, 44 to 72 px, and its line. Where there is no room
    // for all of it (a phone on its side) the pair and the name come first
    const R = Math.min(72, Math.max(44, 22 * scale)) + 4, ringed = { left: Math.min(box.left, p.x - R), right: Math.max(box.right, p.x + R), top: Math.min(box.top, p.y - R), bottom: Math.max(box.bottom, p.y + R) };
    const root = rect(this.root), occupied = [];
    const visible = el => {
      if (!el?.isConnected) return null;
      const cs = getComputedStyle(el), r = rect(el);
      if (!r.width || !r.height || cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return null;
      const clip = this.root.contains(el) ? root : { top: 0, bottom: H };
      return { left: r.left, right: r.right, top: Math.max(0, r.top, clip.top), bottom: Math.min(H, r.bottom, clip.bottom) };
    };
    for (const el of [a._execution.card, a.evRef.current, this.articleEl, this.body, this.contents, this.head, this.tools,
      ...this.gameSections.map(s => s.card), a._landEl, a._landFilmEl, a._handCloseEl,
      a.accountRef.current, a.shareCueRef.current, a._challengeRewardEl, ...a.wrapRef.current.querySelectorAll(".ng-logo,.ng-search,[data-map-you] button")]) {
      const r = visible(el); if (r && r.bottom > r.top) occupied.push(r);
    }
    const card = visible(a._execution.card), toast = visible(a.evRef.current);
    // D-326: the above-card band exists only if it can hold the box with its 12px
    // clearances. A thinner one (11px on a scrolled phone) used to reject every
    // candidate and return the unfitted target; it is free 2-D space instead.
    const band = card && toast && card.top - toast.bottom >= box.bottom - box.top + 24;
    const left = a._paneLayout().left + 12, right = W - 12;
    // D-326: a phone's centred reduced-motion stand-in leaves 96px a side, which
    // fits the reserved box only at a 4px clearance. Painted pixels still never touch.
    const plain = box, search = (within, reserved) => {
      const taken = reserved ? [...occupied, reserved] : occupied;
      for (const box of [ringed, plain]) for (const gap of [12, 4]) {
        const xs = [0, left - box.left, right - box.right], ys = [0, 12 - box.top, H - 12 - box.bottom];
        for (const r of taken) { xs.push(r.left - gap - box.right, r.right + gap - box.left); ys.push(r.top - gap - box.bottom, r.bottom + gap - box.top); }
        if (band) ys.push(toast.bottom + 1 - p.y, card.top - 1 - p.y);
        if (within) ys.push(within.top - box.top, within.bottom - box.bottom);
        let best, distance = Infinity;
        for (const x of new Set(xs)) for (const y of new Set(ys)) {
          const cost = x * x + y * y;
          if (cost >= distance || box.left + x < left || box.right + x > right || box.top + y < 12 || box.bottom + y > H - 12 ||
            band && (p.y + y <= toast.bottom || p.y + y >= card.top) || within && (box.top + y < within.top || box.bottom + y > within.bottom)) continue;
          if (taken.some(r => box.left + x < r.right + gap && box.right + x > r.left - gap && box.top + y < r.bottom + gap && box.bottom + y > r.top - gap)) continue;
          best = { ...target, cx: target.cx - x / scale, cy: target.cy - y / scale }; distance = cost;
        }
        if (best) return best;
      }
      return null;
    };
    // D-329: the landing's rows mount below the reader's node band, so a pair framed inside it is
    // never covered when the move lands. Prefer the band wherever the box fits beside the card;
    // otherwise search free space with the landing rows' column below the band occupied.
    // D-370 (orchestrator, D9-N3 (i)): a phone pick with the reader scrolled about 170-290px has no slot in
    // the band (the Moves row and the stage have scrolled into it) and none beside the column (a phone's
    // column is the screen), and the unfitted target painted the pair over 3 occupied surfaces at 230-290px.
    // In that case only, D-329's reservation yields: free space the landing rows will take later is free
    // now. With no free spot anywhere the pair falls back to the band (D9-N3 (iii), the floor), counted.
    // The painted pair never intersects an occupied rectangle (roll-execution's phone sweep, reader scroll
    // 0-290px at 390x844 and 390x631).
    // (the band as it is to be seen: a story has the map between its own bars, `_viewRect`, intro.src.js)
    const nodeBand = this.nodeBand ? a._viewRect({ band: true }) : null, col = rect(this.articleEl);
    const free = nodeBand && (search(nodeBand) || col.width && search(null, { left: col.left, right: col.right, top: nodeBand.bottom, bottom: H })) || search(null);
    if (free) return free;
    // U52 b: D-370's free space was the landing card's slot, emptied for the execution. An asking question is a
    // quiet line, so on a phone with the reader scrolled 170-200px over the band the slot left under the executing
    // row (65px at 390x844) is shorter than the pair's box, and the pair fell back under the card just pressed
    // (roll-execution's phone sweep). Open the missing height under the row for this execution only: the
    // handoff's height grows, so the article moves down and the clicked row never does. Once per execution,
    // counted (traps §6.6); the reservation leaves with the execution's card.
    const handoff = a._executionDock()?.reader;
    if (handoff && card && !handoff.slot && nodeBand) {
      const need = Math.ceil(box.bottom - box.top + 24 - (col.top - card.bottom));
      if (need > 0 && need < H / 3) {
        handoff.slot = need; said.slot = (said.slot || 0) + 1;
        this.layoutNow();
        return this.frameExecution(target, node);
      }
    }
    said.noFit++;
    return nodeBand ? { ...target, cy: target.cy - Math.min(Math.max(0, nodeBand.top - box.top), nodeBand.bottom - box.bottom) / scale } : target;
  }
  publishCard(card) {
    // Complete new controls adopt before their first paint; observer updates to
    // already-published controls stay coalesced, and a press still defers both.
    if (card?.hasAttribute("data-reader-pending")) this.layoutNow(); else this.layout();
  }
  // THE LINE ABOVE THE CARDS (v1.434.0): "You are on top. Tap a move to play it.", and "Start here" where the first card's badge says
  // "Suggested". A press plays the move at once, and nothing on the page said so.
  // FOR WHOM: a device nobody has played a move on. The saved progress tells it, `tut.done`: `commit` (its twin is the challenge
  // `white.commit`, "Execute a move") is written by the press itself, from a place or a submission, and `escape` by an escape; neither is ever
  // trimmed. The exchange ledger (`flow`) would not do: it knows no move played from a submission's page and forgets after 180 days.
  // Somebody who has signed out has played in the account's copy, so a device that holds one is nobody new. No key of its own.
  // WHERE: on a page opened on purpose (`_readerIntent`), as its hand stands. Not in a roll: any play ends that
  // (`beginPlay`), and the one the front page begins never had it. Nor in a live catch, a study (its moves are counted nowhere, so it would never
  // end) or a story, which opens over the page it was asked for on. With the first press it is gone.
  // IT MOVES NOTHING: it stands in the room between the map's share and the row's title, which every page has, its foot 10px into the row's
  // box. It is the reader's and not the row's, because the row's box clips what stands over it and carries what it holds along sideways.
  // Not a live region: a screen reader meets it once, on its way to the cards. e2e/journeys/first-line.spec.ts.
  startHere(hand, row) {
    const a = this.app, done = a.tut?.done || {};
    const on = !!(hand && a._readerIntent && !done.commit && !done.escape && !a._defensePressure && !a._studyRoll
      && !document.getElementById("ng-intro") && !this.accountHere());
    if (on !== !!a._startHere) { a._startHere = on; a.paintChoiceValues(); }
    if (!on) { this.startLine?.remove(); return; }
    const line = this.startLine ||= element("p", { class: "ng-start-line" }), n = a.nodes[a.currentPos];
    const say = (n.ty !== "positions" || UPRIGHT.test(n.t) ? "" : a.playerRole === "bottom" ? "You are on the bottom. " : "You are on top. ")
      + (matchMedia("(hover: none)").matches ? "Tap" : "Click") + " a move to play it.";
    if (line.textContent !== say) line.textContent = say;
    if (line.nextSibling !== row) row.before(line);
    return line;
  }
  accountHere() { try { return /owner:account:/.test(Object.keys(localStorage)); } catch (e) { return false; } }
  // (Here since v1.434.0, from app.src.jsx: only the reader calls it, and the first download has no room for what comes after it.)
  // The media owner supplies width and spacing; Sections measures its natural height.
  // Below 1152px of free pane, the film fills the 680px reading column (16px phone
  // gutters). Above it, 400px leaves room for the deck, arrows and Contents lane.
  filmLayout(width, height, paired, card, row, column, tease = column) {
    const a = this.app;
    const wide = width >= 1152, ask = row && card?.hasAttribute("data-land-ask");
    const css = ask && getComputedStyle(card);
    const gap = ask && parseFloat(css.getPropertyValue("--section-gap"));
    const hint = ask && width >= 1024 && a._handShown() && !!a._reader;
    // U104: in columns an asking card is the column's width (v1.253.0: the grid's, `tease`, under an open Moves row), and its height feeds
    // the Moves band and the article's columns. The line
    // is fitted to one line by its ResizeObserver, a frame after its width changes, so a pane slide read a wrapped line, 17px taller:
    // the columns flipped between passes and the reader's line jumped 11.8px on Mount Bottom at 1440. Size and fit it here first.
    // On a phone too (it was the columns' alone): the film stands right under the line, and moved up a row of text a frame after it came.
    // It starts at the moves' label (`moves`, reader.src.js), and a submission's few moves stand in the middle: from there a line of the
    // grid's whole width ended past the grid, 30px at 1440 (its ✕ under the index's links) and 270px at 1920 (off the screen). It ends
    // where the grid does (v1.430.15). By offsets: a card on its way in is moved by a transform. The reader leaves this width alone.
    if (ask) {
      const first = a._handShown() && row.firstElementChild, last = row.lastElementChild;
      if (first) tease = Math.min(tease, (tease + last.offsetLeft + last.offsetWidth - first.offsetLeft) / 2);
      if (card.style.width !== tease + "px") card.style.setProperty("width", tease + "px", "important");
      const qt = card.querySelector("[data-land-ask-text]").parentNode;
      if (qt.clientWidth !== qt._fitW) a._fitAskLine(qt, qt._fitW = qt.clientWidth);
    }
    // VIDEO3: the hint occupies the choices row's bottom band. The existing askStep
    // then places its text one token below the cards, inside that band, without a
    // separate stage row. Restore the original inline padding on reveal/hide/resize;
    // deleting the declaration would lose the template's eight-pixel baseline.
    if (row) {
      row._askPadding ??= row.style.paddingBottom;
      row.style.paddingBottom = hint ? card.getBoundingClientRect().height + gap + "px" : row._askPadding;
    }
    return [paired && (column || wide && !hint) && height > 500, column || Math.min(wide ? 400 : 680, width - 32),
      ask && (!wide || hint) ? gap - parseFloat(getComputedStyle(row).paddingBottom)
        - (card.querySelector("[data-land-ask-text]").getBoundingClientRect().top - card.getBoundingClientRect().top) : null];
  }
  layoutNow() {
    if (!this.hooked || this.app.__ngDestroyed || this.app._readerPress || this.laying) return;
    this.laying = true;
    // DASH-R4: locals for repeated element reads pay for the review fixes because the bundle shortens
    // locals but keeps property names whole. These elements are set once, in the constructor.
    const root = this.root, art = this.articleEl, game = this.game, home = this.mediaHome, toc = this.contents, tools = this.tools;
    let keep, was, seat, rest = 0;
    const style = (el, key, value, priority = "") => {
      // One numeric-to-px boundary keeps all geometry writes and their equality
      // guard identical, without repeating the unit conversion at every call.
      if (typeof value === "number") value += "px";
      const old = el.style.getPropertyValue(key);
      const same = old === value || old.endsWith("px") && value.endsWith("px") && Math.abs(parseFloat(old) - parseFloat(value)) < 1 / 64;
      if (!same || el.style.getPropertyPriority(key) !== priority) el.style.setProperty(key, value, priority);
    };
    try {
      const a = this.app, { innerHeight: H, innerWidth: W } = window, free = a._paneLayout();
      const width = Math.max(240, Math.min(680, free.width - 24));
      const head = this.head;
      const reference = REFERENCE.test(this.path);
      const ownTop = Math.max(68, (rect(a.wrapRef.current.querySelector(".ng-logo"))?.bottom || 0) + 12);
      // Without chrome (including a null return on reference pages), the entire
      // head belongs before the article, never over the map. Chrome positions
      // the SAME head in its header row; phone tools remain in the article.
      // headBottom replaces ownTop only. Keep the node band/gameTop and add
      // offset before the fit clamp: there is no map-band head reservation.
      // Optional bottomReserve already includes the 8px flow gap; do not subtract it a second time.
      let chrome = typeof a.readerChromeFrame === "function" ? a.readerChromeFrame(head) : null;
      if (head) {
        const flow = reference ? art : game;
        const parent = chrome ? root : flow, toolsParent = chrome && W <= 640 ? flow : head;
        let moved = false;
        if (head.parentElement !== parent) { if (!chrome) head.removeAttribute("style"); parent.prepend(head); moved = true; }
        if (tools.parentElement !== toolsParent) { tools.removeAttribute("style"); toolsParent.prepend(tools); moved = true; }
        // Re-measure once after changing homes, not on every observer callback.
        if (chrome && moved) chrome = a.readerChromeFrame(head);
        if (!chrome) {
          head.removeAttribute("data-chrome-head");
          if (this.chromeActive) head.removeAttribute("style");
        }
      }
      this.chromeActive = !!chrome;
      // D-433 adapts D-370 to U35: the live phone catch question must be reachable
      // before and after Answer for Points (U47 d) without scrolling. Account and native Moves retain their space.
      const phoneCatch = !reference && a._phoneCatch();
      a.wrapRef.current.toggleAttribute("data-phone-catch", phoneCatch);
      const top = chrome ? chrome.headBottom : ownTop;
      // TOCR1 (owner, 2026-12-17: "move the toc right pls"): the index sits on the RIGHT, 24px inside the free area's right edge,
      // which is the window's (the drawer docks left). WAS U9 b (owner, 2026-10-21): on the LEFT, 24px inside the free area, "the
      // inset it had on the right". The grid's two margins stay equal (`indexEdge`, below), so the index stands in the right one,
      // 12px clear of the grid, exactly as it stood in the left one; nothing else on the page moves. Where the index does not fit
      // (`fits`: under 1,350px of free width, or 500px of height) it stays hidden, as it was on the left.
      const tocWidth = toc ? parseFloat(getComputedStyle(toc).width) : 200;
      const lead = free.left + free.width - 24 - tocWidth;
      // U97 b (owner, 2026-11-06): the index shows only from about 1,350px of free width. With it the grid is 472px narrower,
      // and a line stops reading well: 45 characters is the floor, measured at 1,346 on five real pages (32 at 1,152). Below
      // this the grid is 902px, so the seam is 24px, not the 222 it was at 1,152.
      const fits = H > 500 && free.width >= 1350;
      // Where the index fits, the Moves tray (which sits beside its rows, D-338) starts 12px past
      // the index's width from the free area's left edge (its 24px inset, its width, its 12px clearance) and stays centred on the
      // column, so the grid ends the same 12px short of the index on the right (TOCR1). Decided by the fit, not by readiness, so a
      // loading article never re-centres the hand.
      const indexEdge = fits ? free.left + 36 + tocWidth : null;
      // Grow only the article's inner grid, leaving the native column, hand and index homes alone.
      // The left index still has its 12px clearance; phone gutters leave the glow visible.
      // Owner (2026-11-01, replacing U55 b's run to the right edge): the choices row "should always have the same
      // size as the grid", and "I kind of like it that it's centered". So on a desktop the grid and the row share one
      // box, centred on the free area: it starts at the index's 12px clearance and mirrors that margin on the right.
      // Only the phone keeps a full-width row.
      // U110 a (owner, 2026-11-09): "the landcard width isn't harmonized ... not long ass horizontal lines of text". Under 1,024px every
      // stacked container, the question, the film and the tiles, is capped at one width and centred, so they share both edges. 496px:
      // a tile's text is 468px, 70 characters of the body text at its measured 6.68px each (Plus Jakarta Sans, 16px), and at 600px the
      // deck's outside arrows have exactly their 52px. Each keeps its own phone width under the cap, so a phone is unchanged. The cap
      // also keeps the grid under 660px, so the article is one column and the stage stacks until 1,024px, where nothing changes.
      // U110 a: the Moves row shares the column's edges wherever the stacked box binds, from 600px free (the cap), so on a
      // phone-sized screen from 600 to 640px too. Under 600px a phone keeps its full-width tray.
      const flush = this.trayFlush = W > 640 || free.width >= 600;
      // v1.436.12: and only there does the cap bind. Under 600px free the row runs from 12px and off the window, and a column kept at 496 stood
      // narrower than the row over it (32 to 528 under 12 to 552 at 559): there every part is the window less the row's 12px sides, up to 599.
      const cap = free.width < 1024 && (flush ? 496 : 600);
      // WIDTH4 (owner, 2026-11-12 18:18, on a phone: "it still doesnt look as wide as the choices row and as other sections in the
      // article"): under 600px free the grid takes the Moves row's width, the viewport less the row's own 12px gutters,
      // so on a phone the moves, the question, the film and the article's tiles share one box (12-378 at 390, 12-547 at 559;
      // from 521 to 599px the 496px cap still bound them until v1.436.12). WAS: the viewport less 64 (32-358 at 390,
      // 20px inside the moves on each side). The 24 is the phone stylesheet's `.ng-optionrow:not([data-flush])` padding, 12px a side,
      // as a constant: reading it costs 55B the deferred set does not have. card-section.spec.ts measures the row's content box and the
      // face against each other at 390 and 360, so the two cannot part silently.
      const grid = indexEdge ? free.width + 2 * (free.left - indexEdge) : Math.max(240, Math.min(cap || 902, free.width - (flush ? 64 : 24)));
      // U59 c: the share cue in the corner reserves
      // the bottom too: the reader ends above it and the cue never covers text or a link.
      // v1.253.0 (owner, 2026-11-09: "cuts off its content 10 to 20 px before the fold"): where the win bar fell under the grid the legend
      // docked 8px off the bottom and the reader ended one 8px gap above the bar: 41px of article on every phone and tablet.
      // WINBAR1 (owner, 2026-11-11: "the win-lose bar shouldn't show for such screens") put the bar away there and the reserve stopped
      // counting it, so the column runs to the bottom edge; the 8px dock went with it. WINBAR3 (owner, 2026-12-22) retired the bar, and
      // with it `barUnder`, this layout's measure of where the bar fell. The lane runs to the screen's right edge for the share cue's
      // reserve (the cue stands in that corner).
      const lane = { left: free.center - grid / 2, right: W };
      // With the shelf retired (U114 a) nothing else reserves the bottom: the article runs to the fold (owner, 2026-11-09).
      const end = H - (chrome?.bottomReserve ?? a._readerReserve(lane));
      for (const [key, value] of Object.entries({ left: 0, top, width: W, height: Math.max(80, end - top) })) style(root, key, value);
      // the ground is as large as the window onto the column and stays there (sticky): it takes no room of its own
      style(this.ground, "height", Math.max(80, end - top)); style(this.ground, "margin-bottom", -Math.max(80, end - top));
      // ...and only now may the column take the finger: before its ground has a size it would lie over the map itself, and the map be dead. An app
      // from before v1.436.11 cannot tell the ground from the column: there the column never takes it, and all is as it was
      const touch = !!a._onMap && !!this.coarse?.matches;
      if (touch !== root.hasAttribute("data-takes-touch")) { root.toggleAttribute("data-takes-touch", touch); if (touch) root.removeAttribute("tabindex"); else root.tabIndex = -1; }
      if (touch) this.stars();
      // Contents never participates in the column's width or centre calculation.
      style(art, "width", Math.min(680, free.width - 24));
      style(art, "margin-left", Math.max(12, free.center - parseFloat(art.style.width) / 2));
      // U59 c: when the grid's width changes (the pane opening, a resize), the first text block starting
      // within the reader keeps its place on screen; the finally puts it back after every other write.
      // DASH-R4: only once the article itself has scrolled above the reader's top. At the arrival the
      // stage (node band, Moves, question) owns the top and holds still, as on dev, when the pane opens,
      // the window narrows or a phone turns.
      // v1.249.2: one line, at one height, for a whole pane slide, until the reader's place moves (placeTop survives the
      // browser's clamp and any real scroll overwrites it). A slide is many passes, and a lane change does two things to a
      // re-picked line: it reorders which line comes first, and it can shorten the document so scrollTop clamps. A pass
      // then took the clamped height as the new place and the close landed elsewhere: 179-333px at the end of Transitions
      // and Submissions at 768, 971px at a landed Mount Top.
      // v1.251.3: heldAt is the read-back, not the sum written. At a fractional scale the browser snaps a write to its device pixels
      // (3122.39990234375 for 3122.4), so the place, which is the read-back, never equalled the sum, the hold let go, and a line re-picked
      // mid-slide drifted: 100.81px on Armbar from Mount at 1.25 and 1152, and 71.88px at 1.5 on fecd354a3, the carry there or not. A 1px
      // tolerance fixed 1 to 2 but not 0.5 (browser zoom under 100%), where a device pixel is 2 CSS px: 127.63px. The read-back holds
      // at every scale measured, 0.5 to 2, and === still lets any real scroll go.
      // v1.251.1: offsetWidth, not isConnected. A closed tile stays connected, so the hold kept a line with no box, read its top as 0,
      // and threw the reader up by heldY on every pass of the slide (4,345 -> 745 on Knee Slice Pass). It is 0 detached or unrendered.
      // v1.253.0: a line within half a pixel of the reader's top is the line at its top. Strictly below it, a line at 73.86 against a
      // 74px top was skipped for the next one, and opening Explore at 1152 then threw the skipped line 353px (article-dashboard, 30%).
      // v1.251.0: the columns reflow on the same width change, so the source order no longer runs down the page. The
      // line is the block nearest the reader's top in either column, and a tie stays with the earlier block.
      // v1.251.0 (U97 b): the free width, not the grid's. The grid now stands at 902px through most of a pane slide, while the
      // film still flips from beside the question to under it and grows the stage: 143-168px with no anchor to hold the line.
      // v1.428.0: `late` (the app sets it to 1): a submission's choices came later than the opening waits for them, above an article that
      // is being read once its top has reached the upper third of the screen: on a computer its head is still there then, and it all went
      // down 488px. (Not from the first pixel scrolled on: who has moved 20px still waits for the hand, and it came in above the screen.) The
      // line is held then too, for 1.5 s from here on, because the hand is fitted over several passes (27px and 9px on a phone after
      // the first). And a film comes with them, at the head of the right column: until the next article both columns start under it
      // (`evened`), or the right one goes down alone (303px) and the tiles after it change sides. Asked once, here: a player who
      // starts to scroll a second later has seen the board as it is.
      // v1.435.0: with a tall video over the question the article is being read before its head has reached the top, and the pane, opening, shrank
      // the video and took the text up with it (207px at 1152): there its upper third is where the hold begins. And A QUESTION TAKEN UP IS BEING
      // READ AS SOON AS ITS HEAD STANDS IN THE PANE (`open`): the same shrinking video took it up by 34px at 1440, and a video that came late, over
      // it, took it 600px down, out of the window. It is the line then: it is the first thing in the pane that is read.
      // (its text, 60px of it, as `_landView` has it: held at the 46px that look out before a landing's video is in, the place came scrolled by 240px)
      // v1.435.1: ONLY A CARD THAT IS OUT, AND ONE SOMEBODY HAS HAD BEFORE THEM. A card is built hidden (`data-reader-pending`), 188px down the pane, and laid
      // out by the pass that publishes it: once a question was taken up in a tab every later card is built open, and this took the building spot for
      // the reading line. A page whose video was there by then came scrolled by 425 to 1,019px, the map gone; so did a scrolled page whose own place
      // was pressed on the map. And a page nobody has touched keeps its top: with the moves put away its question is in the window at 0, and a video
      // over 0.8s late took the page down after it. A scroll says that somebody reads; at 0 the press does, a question taken up (`seen`) or
      // answered. `seen` alone does not do: no frame sets it while a page is being read (`_landView` answers null under `_readerIntent`).
      const fold = !!a._fold?.();
      const now = performance.now(); if (this.late === 1) this.late = (this.evened = rect(art).top < innerHeight / 3) && now + 1500;
      const late = now < this.late, q = a._landQ, qa = fold && q && (q.seen || q.answered || root.scrollTop) && !a._landAsk && a._landEl, qy = qa?.offsetWidth && qa.dataset.readerPending !== "" ? rect(qa).top : -1, open = qy >= top && qy < innerHeight - 60;
      keep = (this.gridW - (this.gridW = free.width) || late || open && !this.filmed && a._landFilmEl) && (late || open || rect(art).top < (fold ? innerHeight / 3 : top)) && (this.placeTop === this.heldAt && this.held?.offsetWidth
        ? (was = this.heldY, this.held) : open ? (was = this.heldY = qy, qa) : (was = 1 / 0, [...art.querySelectorAll("p,li")].reduce((line, e) => { const y = rect(e).top; return y >= top - 0.5 && y < was ? (was = this.heldY = y, e) : line; }, null)));
      // v1.435.8, WHO IS HELD, one rule, the first that stands: (1) the section the address asked for, until the player's first own input ends that for good;
      // then, as before it: (2) what is held already, (3) a question that is out and being read, (4) the line at the top. So over (1) an open question, taken up
      // earlier in the tab, never wins, and a press on that question ends (1) before the pass that the press asks for.
      if (this.askedSect?.offsetWidth) { was = this.heldY = this.askedY; keep = this.askedSect; }
      style(art, "--article-width", grid);
      // Owner (2026-11-06, replacing U59 c's rows and U65 b's pairing): two columns, "never a big gap following the
      // previous section". In reading order each open tile goes to the column that is shorter now, and a tie goes left.
      // A tile starts where that column ends, and that height only grows, so a head never starts above the one before
      // it: head tops down the page are the DOM's and the index's order, and the left wins a draw. Real heights: overview
      // has only a 400-character minimum, so a character count cannot size a tile. 24 is reading.css's --gap on two
      // columns; on one, a side changes nothing. Both columns are one width, so a side cannot change a height.
      this.sortColumns(...this.leadCells || []);
      if (toc) {
        toc.hidden = root.dataset.readerReady !== "true" || !fits;
        root.toggleAttribute("data-indexed", !toc.hidden);
        // THE INDEX BEGINS WHERE THE PAGE BEGINS UNDER THE MAP (v1.436.10; before it hung from the search whatever stood below, UXLAB #88). At rest
        // its title is on the line of the moves' title (`rest`, the row's own place and 10px, said by `placeHand`, with a row or without
        // one: the first thing under the map stands there then). It goes up with the page and stays 12px under the lowest control at the top of
        // the map's left column (the drawer button and search), read wherever the index stands, when painted: the open drawer hides both, and
        // the index then stops at the reader's own top. A page without a map above it (`reference`) has no row: it stands up there from the start.
        // TOCR1 (2026-12-17): on the RIGHT, 24px inside the window's edge. Its foot is 12px over the reader's end, which a share cue in that corner
        // raises (`_readerReserve`), or over a control of the map in its own column (`[data-map-foot]`: a control in a corner joins by
        // carrying the attribute, and calls `_reader.layout()` when it shows, hides or moves). The legend is none: its key shows on
        // the map alone, never beside an index, and its empty box took 94px of the 264 there are at rest. The rows scroll inside the band
        // (reading.css: no scrollbar, a fade at an edge only while there is more that way, `indexFade`).
        // HOW IT GOES UP: by the transform written here, in the pass each scroll asks for already, and on a dense screen by reading.css, which ties
        // the way it has to go (`--up`) to the page's own scroll and wins over the transform: why two, and what was measured, there. The room under it
        // changes on the way. Whole pixels: a fraction reads back as another string, and a settled page would be written to in every pass.
        // THE ONE WRITER of the index's inline geometry is `seat`, and it writes last, after the held line has put the page back.
        // A control TOLD to step aside (`data-crowd`, the map's player) is gone from the column at once: its `visibility` turns
        // hidden only 0.2 s later (helmet.html's fade), so the pass its toggle asks for still saw it and a later pass moved the
        // band, a write in a settled page (SIDE2, v1.409.0: reading-media-placement.spec.ts at 390, "without … resize loops",
        // once the reader's pass asks the player; mutant index-crowd). `data-yield` keeps its seam, as it is meant to.
        const column = (selector, edge, gap, any) => [...a.wrapRef.current.querySelectorAll(selector)].flatMap(el => {
          const r = rect(el);
          return r.height && (any || r.right > lead && r.left < lead + tocWidth) && getComputedStyle(el).visibility != "hidden" && !el.hasAttribute("data-crowd") ? [r[edge] + gap] : [];
        });
        seat = () => {
          const stop = Math.max(top, ...column(".ng-logo,.ng-search", "bottom", 12, 1)), up = Math.max(0, Math.round(rest - stop)), now = Math.max(0, Math.round(up - root.scrollTop)), foot = Math.min(end, ...column("[data-map-foot]", "top", 0)) - 12;
          this.indexAt = [stop + up, foot];   // where it stands with the page at its top, and its foot: the map is drawn for that (edge-line.src.js, `rest`)
          for (const [key, value] of Object.entries({ left: lead, right: "auto", top: stop, "--up": up, transform: "translateY(" + now + "px)", "max-height": Math.max(44, foot - stop - now) })) style(toc, key, value);
          // TOCR1: the reward notice (challenge-feedback.css: 4.8s, the top right corner, z 14) steps left of the index, its right edge on the
          // grid's (the index's 12px clearance), while the two would touch: the notice ends at 162px, a long name's at 180.
          // It reads `--toc-clear` from the host it is appended to; without it the notice keeps its 20px.
          style(a.__ngRoot || document.body, "--toc-clear", toc.hidden || stop + now > 192 ? "" : free.left + free.width - lead + 12);
          this.syncIndex(); this.indexFade();
        };
      }
      root.toggleAttribute("data-reference", reference);
      for (const s of [...this.gameSections, this.sections.find(s => s.type === "videos")]) if (s) this.paintPart(s);
      this.nodeBand = reference ? null : a._readerBand(top);
      this.nodeBandAt = a.W + "x" + a.H;   // the size it was laid out for (S3-R1: `_viewRect` reads no other size's band)
      const band = this.nodeBand?.height || 0;
      if (reference) { this.restoreGame(); return; }
      const card = a._landEl, row = a.optionsRef.current, showCard = card && this.on("card"), showHand = row && a._handShown();
      const deck = !!card?.classList.contains("ng-land-deck");
      // U52 b: an asking question is a quiet line with no outside arrows to clear, so it takes the column's width.
      // Its step stays the deck's: taking it up must move nothing above its answers (D-351, the answer appears
      // once at its final rect; a smaller asking step moved Moves and the answers 8px at 1440).
      const asking = card?.hasAttribute("data-land-ask"), arrows = deck && !asking;
      // D-351: _readerHold keeps a landing's card and hand unpublished until the article it asked
      // for renders (800ms at most). Parts the ceiling publishes are pinned (_readerPin), and the
      // Videos lift and the film's move wait until they settle: a late article used to move live
      // answers under the pointer.
      const hold = a._readerHold(this, W, H), pin = a._readerPin;
      this.turn();
      // A pin that begins (-1: `_readerHold`) asks once more whose film stands there (`syncMedia`), before it remembers it.
      if (hold < 0) this.syncMedia();
      const moved = (el, key) => {
        if (!el) return;
        if (!this.gameHomes.has(el)) {
          const keys = ["position", "left", "right", "top", "bottom", "transform", "width", "height"];
          this.gameHomes.set(el, { parent: el.parentElement, next: el.nextSibling, styles: keys.map(k => [k, el.style.getPropertyValue(k), el.style.getPropertyPriority(k)]) });
          // A choice can execute before the deferred reader adopts the hand.
          // Translate its fixed rectangle once into the native flow.
          const dock = el === row && a._executionDock();
          if (dock) {
            const box = rect(el), top = rect(game).top;
            dock.reader = { rowTop: box.top - top, height: box.bottom - top, rowHeight: box.height };
          }
          // The hand goes to its own closed label: first of the parts. (Where the question goes, the pass itself says, below.)
          if (key === "hand") this.gameSections[0].card.after(el); else home.before(el);
          el.setAttribute("data-reader-game-part", key);
          // A late question can replace its body after syncSections. Publish
          // the named eye's target with the actual adopted surface, once.
          if (key === "card" || key === "hand") el.id = "reader-" + key + "-body";
          this.resize.observe(el);
        }
      };
      // A native scrollport contains the actual, already-dealt controls. Their
      // handlers, question/answer state and row order are never reconstructed.
      const oldTop = card && !this.gameHomes.has(card) ? rect(card).top :
        showHand && !this.gameHomes.has(row) ? rect(row).top : null;
      // Keep the node-band reservation through navigation. A new card can be
      // adopted before its article arrives; resetting here would jump it to 64px.
      if (this.gameTop == null && oldTop > 0) this.gameTop = Math.max(64, oldTop - ownTop);
      const gap = showCard && showHand ? deck ? 16 : a.isMobile() ? 8 : 12 : 0;
      // D-352 S2: a pinned landing keeps the media home it was pinned with, its film and its height:
      // any other film (a late chunk's, measuring 0 before its thumbnails load) waits hidden until
      // the parts settle, so nothing opens above or over the pinned rows.
      let homeMedia = this.media?.parentElement === home && !this.media.hidden, film = homeMedia;
      // HIDESEC2: the video's message holds the film's place while it stands: the film's home, width and column, at its own height.
      const note = this.noticeMap.get("videos")?.home === home ? this.noticeMap.get("videos").box : null;
      const filmHeight = () => note && !film ? rect(note).height : a.currentFilmHeight?.() ?? rect(this.media).height;
      // Its height is taken below (`mediaHeight`), once the home is unfolded and has its width: here, in the film's first layout, the
      // home may still be folded from a landing without one, and a pin that remembered 0px took its own film away in the next pass.
      if (pin) {
        // Sticky: a hidden home measures 0, so re-testing the height would show the film again. The first pass that has a film names it.
        homeMedia = homeMedia && !pin.hid && this.media === (pin.film ??= this.media) && !(filmHeight() > pin.mh);
        if (!homeMedia) pin.hid = true;
      }
      this.filmed = film = homeMedia;
      if (note) homeMedia = true;
      let start = Math.max(6, showCard || showHand || homeMedia ? this.gameTop ?? 64 : 0);
      if (chrome) start += chrome.offset;
      // Adopt the existing controls; the phone catch branch below also aligns Tab order.
      moved(row, "hand"); moved(card, "card");
      const position = (el, x, y, w) => {
        for (const [key, value] of Object.entries({ position: "absolute", left: x, right: "auto", top: y, bottom: "auto" })) style(el, key, value, "important");
        // Inspect owns the hand's horizontal animation. Clearing its transform
        // here exposes the closing row before its overflow/scroll is restored;
        // a following execution then inherits a different rectangle.
        if (el !== row) style(el, "transform", "none", "important");
        if (w != null) style(el, "width", w, "important");
      };
      // Book keeps a stable, scrollable node reservation. Tall questions grow
      // downward instead of squeezing that reservation or moving live answers.
      // Chrome may own the desktop head; phone tools always remain in this flow.
      const inlineHead = tools?.parentElement === game ? tools : head?.parentElement === game ? head : null;
      if (inlineHead) position(inlineHead, free.center - width / 2, band + (chrome?.offset || 0), width);
      const headHeight = inlineHead ? rect(inlineHead).height + 6 : 0;
      if (home.hidden !== !homeMedia) home.hidden = !homeMedia;
      // D-368 (layout C): the current film sits in the game's stage. U65 removes the duplicate article
      // credits; the retained Videos control still governs the film.
      // U104 (owner, 2026-11-06): the question is the left column's first row and the current technique's video card the right's,
      // asking or open. Under an 800px grid a column is too narrow for a card and its arrow (288px at 768), so they stack, question first.
      const column = grid > 800 && H > 500 ? (grid - 24) / 2 : 0;
      // v1.253.0 (owner, 2026-11-09): "when it's just a one liner tease it should appear under the choices row" and take "as much width as
      // the choices row does": in columns, under an open Moves row, the asking line is the grid's width; opened, it takes the left column.
      // Outside the columns it hands the line's own width over too: the film stands right under it, so it is fitted before anything is placed.
      const tease = asking ? column ? showHand ? grid : column : Math.min(cap || 520, free.width - 32) : column;
      // THE SPACE ABOVE THE MOVES (v1.432.0; `_fold` says where not): the video by itself under the moves, as wide as they are, and the question
      // after it, in a place of its own. Else the question stands in the moves' band, with the video beside or under it.
      let [beside, mediaWidth, askStep] = this.filmLayout(cap ? Math.min(free.width, cap + 32) : free.width, H, homeMedia && (showCard || column), card, fold ? null : row, column, tease);
      if (fold && row?._askPadding != null) row.style.paddingBottom = row._askPadding;
      if (fold && column && homeMedia) { beside = false; mediaWidth = grid; }
      const mediaLayout = homeMedia ? beside ? "side-by-side" : "stacked" : "none";
      if (game.dataset.mediaLayout !== mediaLayout) game.dataset.mediaLayout = mediaLayout;
      // WIDTH4: on a phone the film takes the grid's box too (WAS the viewport less 32, 4px inside the moves on each side at 390).
      if (!flush) mediaWidth = grid;
      // WIDTH2 (U152 b): where both margins beside the section hold a 44px target, from 600px free up to the columns, the face is the
      // section's own width and each arrow stands tight outside it. WIDTH4 (p5): on a phone too the face is the whole section, and the
      // arrows stand INSIDE it, in its own 44px side padding (helmet.html, the phone rule under .ng-landnav). Only the columns (a 24px
      // gap before the film) and a flush row whose margins cannot hold a target (a narrow window beside the pane) keep the face less
      // two 32px lanes.
      const arrowLanes = arrows && (column || flush && free.width - grid < 88) ? 64 : 0;
      // CARDWIDTH (owner, 2026-11-12, a note on a 390x631 phone): "landcard section isn't going the same width as the choices row
      // container! ... the left and right arrows on each side should tightly fit ... centered on whatever space there is left on the
      // left and right". The SECTION, the face and its two arrows, spans the Moves row's own box: the grid (which under 600px free is
      // the row less its phone gutters, WIDTH4), and in columns the left column. Where lanes are kept the face takes all of it but a 32px lane
      // per arrow; the arrow's 44px target abuts the face and reaches 12px past the section's edge, into the gutter beside it, and its
      // glyph rides 6px toward the face, the middle of its lane (helmet.html, .ng-landnav). No deck, the face alone spans it.
      // WAS (to v1.262.10): the column less 104, a 52px lane per arrow OUTSIDE the face, so at 390 the face was 286px with its arrows
      // on the screen's edges, 40px in from the Moves row's 12px gutter on each side; at 768 the face was the row's 496px and its
      // arrows hung outside the row; in columns the face was the column less 52, Previous outside the grid or stacked over Next.
      // Unchanged: an asking line keeps its own width (U52 b). Gone: the 390px face beside its film outside the columns, which no
      // window reaches: the film goes beside the question only from 1,152px free on a window over 500px tall, and there the grid
      // (902px, or 878px and more beside the 200px index) always takes columns.
      if (card && !asking) style(card, "width", (column || grid) - arrowLanes, "important");   // an asking line's is `filmLayout`'s
      // ...but after the video the line stands in a place of its own, and `filmLayout` was handed no row to fit it to: its width, and its one line
      if (fold && asking) {
        style(card, "width", tease, "important"); const line = card.querySelector("[data-land-ask-text]").parentNode;
        if (line.clientWidth !== line._fitW) a._fitAskLine(line, line._fitW = line.clientWidth);
      }
      const cardWidth = rect(card)?.width || 0;
      style(home, "width", mediaWidth, "important");
      // Videos supplies its natural content height (A: ~241px desktop, ~220px
      // phone). Measuring the shared host keeps its future renderer independent.
      // D-353: a film in the media home is observed like the Videos card, so its growth (a played
      // clip opens over frames) relays out the rows below it instead of covering them.
      if (film) this.resize.observe(this.media);
      // D-368: the film stays home under C, so place() never docks it again; its reel's edge arrows are
      // re-read here, after the home's width changes, or a stale data-off leaves Next dead to the mouse.
      if (film) a._syncFilmEdges?.();
      const mediaHeight = homeMedia ? filmHeight() : 0;
      if (pin) pin.mh ??= mediaHeight;
      const cardHeight = showCard ? rect(card).height : 0, handHeight = showHand ? rect(row).height : 0;
      const handoff = a._executionDock()?.reader;
      // Centred on the free area. (Its 10px/16px floor went with CARDWIDTH: every width above is at most the free width less 24.)
      let cardX = free.center - cardWidth / 2, cardY, gameHeight;
      {
        // D-338 (owner): Video, Moves, Questions, then the article, under the node band.
        // No header names a part; a closed one keeps its place as its label. An escape's
        // handoff keeps the hand's clicked rectangle, and the card below it stays put too.
        const left = free.center - width / 2, step = deck || fold ? 16 : a.isMobile() ? 8 : 12;
        const label = part => this.gameSections.find(s => s.part === part).card;
        // D-368: Moves follow the node band at the parts' own step (it used to sit under the lifted Videos
        // card): a zoomed roll-start pair reaches the band's edge, so 6px left camera-continuity no 2px clearance.
        let y = band + Math.max(headHeight, step) + (chrome?.offset || 0);
        // The grid's own box, so no move or ✕ hides under an index link. The app pads the row by the pane
        // (free.left), so its box starts that much before the grid's edge; trayFlush takes its 24px inset away.
        const rowLeft = flush ? free.center - grid / 2 - free.left : 0;
        const placeHand = () => {
          if (pin) y = pin.rowTop || (pin.rowTop = y);
          // A catch's escapes stand where they stood under its question's one line, once that is put away (`_caught`): on a phone it is over them.
          // Never where an open card had pushed them: a missed one goes with a single X, and they stayed 303px down, under bare map, with Undo under the window.
          if (a._caught?.()) { if (asking) this.caughtY = y - band; else if (!a._layerOn("card")) y = band + (this.caughtY ?? y - band); }
          const rowTop = handoff?.rowTop ?? y;
          rest = top + rowTop + 10;   // the index's line (`seat`), a row there or not
          if (row) position(row, rowLeft, rowTop, flush ? grid + free.left : W);
          const line = this.startHere(handHeight > 99 && headHeight < 9, row);   // 3px in, as the row's title is; tools in the page's head stand in its place
          if (line) position(line, free.center - grid / 2 + 3, rowTop + 10 - rect(line).height);
          // Variant b: a label (a landing's take-away, or b2's message) takes the grid's edges, as the tiles do.
          if (!label("hand").hidden) { position(label("hand"), free.center - grid / 2, y, grid); y += rect(label("hand")).height + step; }
          else y = rowTop + (handoff?.rowHeight ?? handHeight) + (askStep ?? step);
        };
        // D-433 (2026-10-26), D-370 adapted to U35: Answer for Points (U47 d) and all shown answers
        // must be reachable on arrival, with no scroll writer. The SAME untimed
        // Moves row follows the phone question; all other landings keep layout C.
        // Keep DOM/Tab order aligned too, restoring it on a desktop resize.
        const questionFirst = phoneCatch && showCard && row;
        if (questionFirst) { if (card.nextSibling !== row) row.before(card); }
        else { if (card?.nextSibling === row) row.after(card); placeHand(); }
        // D-368 (layout C): the stage after Moves. On a desktop the current card sits 60px beside the
        // question (400 + 60 + 390, the approved A geometry), tops aligned so the question stays high.
        // U52 b (owner, 2026-10-28) supersedes D-368's stacked order: the question comes "immediately
        // following the your move row", so stacked, the current card follows the question in every
        // landing (it already did in a catch, so the answers stay on screen).
        // CARDGAP1 (owner, 2026-11-11, v1.256.3): "this big ass space between sections where the landcard used to be". A film-first
        // line stood here, `homeMedia && !beside && !follows`: placed the film, then `y += mediaHeight + 12`. Since U52 b (v1.241.0)
        // dropped the catch from `follows`, that test was the closed-card film line's below (`!showCard`), so the two always fired
        // together; the later one moved the film under the label and the first left its height behind, above the label: 240px at
        // 390x844, 311px at 574x760, the film's height plus 20. It was the only thing the line did. Pinned by card-close-gap.spec.ts.
        let reach = 0;
        const placeFilm = () => { position(home, free.center - mediaWidth / 2, y, mediaWidth); y += mediaHeight; };
        // the video under the moves, and the question's place under it
        if (fold && homeMedia) { placeFilm(); if (cardHeight || rect(label("card")).height) y += step; }
        if (pin) y = pin.cardY || (pin.cardY = y);
        cardY = y;
        if (column) cardX = free.center - grid / 2 + arrowLanes / 2;
        // Owner (2026-11-06, U90): "the question below the choices should be left aligned, aligned with the left start of
        // Your choices/moves label". The label is its group's first line, 3px inside it, and the line's text sits 4px inside
        // the card. offsetLeft, because a scrolled tray or Inspect's slide moves the label and must not take the line along.
        const moves = showHand && asking && row.firstElementChild;
        // Under the video (`fold`) it is the video's edge: a hand of few moves is centred, and its label's place carried the line out of the page.
        if (moves) cardX = (fold ? free.center - grid / 2 : rowLeft + moves.offsetLeft) - 1;
        if (card) position(card, cardX, cardY);
        // The deck's backs peek 3px per remaining card below the face; the article clears them.
        if (showCard) y += cardHeight + 3 * (a._landStackEl?.childElementCount || 0);
        else if (!label("card").hidden) { position(label("card"), free.center - grid / 2, y, grid); y += rect(label("card")).height; }
        if (questionFirst) { y += step; placeHand(); y -= step; }
        if (fold) {
          // An open question is as wide as one column, and the article goes on beside it from where it stood while it asked.
          if (column && cardHeight) {
            if (asking) this.teaseDrop = [card, y - cardY];
            const from = cardY + (this.teaseDrop?.[0] === card ? this.teaseDrop[1] : 0);
            reach = from - y; y = from;
          }
        }
        else if (homeMedia && !beside) {
          // The step after Moves is already in y; a shown question, or a painted label, adds its own. None painted (the index carries it, or no card yet
          // on this landing), the film takes the place the label would: one step under Moves, never two.
          if (showCard || rect(label("card")).height) y += step;
          placeFilm();
        }
        // U104: the film's cell. An asking question is a line in the Moves band, whose padding the row gives back as it opens, so
        // the film starts where the open card will, and taking the question up moves it nowhere. `reach` is how far the taller
        // cell runs past the shorter one, and each column carries on under its own.
        if (column && !fold) {
          // A closed question leaves its label, a row across the grid, so both cells start under it; from cardY the right column
          // ran up over the label and took its reopening press (D-338, at 1,024 to 1,349px, where no index sits beside it).
          // #346's review (finding 3): the asking line sits in the Moves band only while Moves is open (placeHand), so only then does
          // the film start where the open card will; with Moves closed, it starts on the question, which opens downward.
          // v1.253.0: a tease across the row puts the film under it, and the film keeps that place as the question opens: the tease's
          // height, kept for this card (a new landing's card is a new element), drops the opened card's film by the same amount.
          if (tease > column && askStep != null) this.teaseDrop = [card, cardHeight - 3];
          // #354's review (finding 7): only while Moves is open, where the tease spans; with Moves closed the asking line is the column's
          // and the film starts on the question (finding 3), whatever Moves did earlier on this card.
          const drop = showCard && showHand && this.teaseDrop?.[0] === card ? this.teaseDrop[1] : 0;
          const filmEnd = (showCard ? cardY : y) + (homeMedia ? (showHand && askStep != null ? step + 3 : 0) + drop + mediaHeight : 0);
          if (homeMedia) position(home, free.center + 12, filmEnd - mediaHeight, mediaWidth);
          reach = filmEnd - y; y = Math.min(y, filmEnd);
        }
        gameHeight = Math.max((handoff?.height ?? 0) + (handoff?.slot || 0), y);
        this.leadCells = [-reach, reach].map(x => Math.max(x, this.evened ? -x : 0));
        this.sortColumns(...this.leadCells);
      }
      for (const [el, key] of [[a._landStackEl, "stack"], [a._landNavEl, "nav"]]) {
        if (el && card) { moved(el, key); position(el, cardX, cardY, cardWidth); style(el, "height", cardHeight); }
      }
      // Tab, a screen reader and the index meet the parts as they stand: the video before the question, or after it. The video never moves
      // (D-501: that reloads a player), so what belongs to the question does, and only when the page's order changes.
      let last = home;
      for (const el of [card, this.gameSections[1].card, a._landStackEl, a._landNavEl]) if (el && el.parentElement === game) {
        if (fold !== stands(fold ? last : home, el)) put(root, fold ? last : home, el, fold);
        last = el;
      }
      const filmRow = this.sections.find(s => s.type === "videos" && s.row)?.row, askRow = this.gameSections[1].row;
      // (v1.435.8: both in the page. After a page of ideas the question's row is out of it still, for which the browser names either order, as it likes; at the wrong one the
      // move threw, and the opening of the next place broke off. It takes win chances that are there in the very pass that seats the place, as on the tests' clock; by a real one
      // 0 of 72 presses and steps met it. The index is made again as the article comes.)
      if (filmRow?.isConnected && askRow?.isConnected && fold !== stands(filmRow, askRow)) put(toc, filmRow, askRow, fold);
      if (a._landNavEl && showCard) {
        // Long answers keep their outside arrows beside the visible face.
        const cardTop = top + cardY - root.scrollTop;
        const middle = (Math.max(top, cardTop) + Math.min(end, cardTop + cardHeight)) / 2 - cardTop;
        // #354's review (finding 5): with little of the face in view the guide keeps each arrow's top on the face, off the choices.
        // CARDWIDTH retired the 70 it kept beside the index, where Previous stood one target above Next: it is back on its own side.
        style(a._landNavEl, "--guide-y", Math.max(22, Math.min(cardHeight - 22, middle)));
      }
      style(game, "height", gameHeight);
      // (v1.438.0: under a question closed to its head the article keeps the room its sections keep from each other, reading.css's --gap)
      style(art, "margin-top", !this.folds || this.gameSections[1].card.hidden ? 6 : W < 600 ? 18 : 24);
      // #354's review (finding 3): Answer for Points' 23px hang (helmet.html) reaches a tile's ✕ where the film is closed: 328px² of the
      // first tile's 1,936px² at 390x631 (ask-line.spec.ts, every point sampled with elementsFromPoint), as it reached the retired
      // article ✕; that ✕ takes the shared corner. Only where the card's own ✕ is clear of it: the card is one stacking context, so a tile
      // ✕ raised there would cover the card's ✕ too (1440, the film closed). Measured after this pass's game height and article margin,
      // so the pass that moves the tiles decides on where they now are (round 7's review, nit 7).
      const go = rect(card?.querySelector("[data-land-ask-go]")), shut = rect(card?.querySelector("[data-land-close]"));
      const meets = (x, y) => x && y.width && x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top;
      for (const s of this.sections) { const b = rect(s.toggle); s.toggle.style.zIndex = meets(go, b) && !meets(shut, b) ? 6 : ""; }
      this.trayBottom = H - end + 12 + Math.min(128, H * .15);
      this.cardBottom = this.trayBottom;
      // Publication is the last write, after the actual controls and their
      // outside arrows have a final rectangle. Keyboard/clock ask the same flag.
      if (hold <= 0) card?.removeAttribute("data-reader-pending");
      for (const [el] of this.gameHomes) if (!el.isConnected) { this.resize.unobserve(el); this.gameHomes.delete(el); }
      // the map's player asks, in this pass, whether the card or its arrows now take his corner (SIDE2, v1.409.0): the pass that
      // places them decides, not the map's next frame (card-section.spec.ts at 1024x768; mutant crowd-reader). A change there asks
      // for one more pass (`layout()`, a frame later), which finds it settled.
      a._paintMapYou?.();
    } finally {
      if (this.placeTop > root.scrollTop) root.scrollTop = this.placeTop;
      // After the clamp's restore, and it is the new place at once: the pane slides open over many
      // passes, and the next pass's clamp must not put back a place its scroll event has not recorded.
      // Rounded: the pane slides open over ~40 passes, and an unrounded correction is rounded by the browser the same
      // way each time, so the line crept 5px up and then lost the anchor to the block below it (26px).
      // SIDECX5: a partially clipped block above the top can wrap and move the first visible line;
      // anchor a block starting within the reader instead, retaining the rounded correction.
      if (keep) { this.held = keep; root.scrollTop += Math.round(rect(keep).top - was); this.heldAt = this.placeTop = root.scrollTop; }
      this.laying = false;
      seat?.();
    }
  }
  // U104: l and r are how far the stage's taller first-row cell reaches past the shorter one, so each column carries on under its own cell.
  sortColumns(l = 0, r = 0) {
    // METER1: the meter's block (the wall, or the quiet line) starts under the stage's taller cell, and the tiles under it.
    const m = this.meterEl;
    if (m?.isConnected) { m.style.marginTop = Math.max(l, r) + "px"; l = r = 0; }
    const a = l, b = r;
    let last = 0;
    for (const s of this.sections) {
      // #346's review (finding 2): a tile this pass skips keeps neither, or a closed one carried its margin into "Hidden sections".
      // Only the skipped ones are written: rewriting an open tile would lay it out again on every pass.
      const css = s.card.style;
      // HIDESEC2: a closed tile holding its message keeps its place in its column until the message has gone.
      if (s.card.hidden || s.control && this.shown(s)) { css.marginTop = css.clear = ""; continue; }
      // Within a pixel is a draw: a reader sees one line, and the left wins it.
      const right = l > r + 1, height = rect(s.card).height + 24, at = right ? r : l;
      s.card.toggleAttribute("data-right", right);
      // The first tile under the taller cell starts below it. A float's margin counts from the float before it (CSS 2.1 9.5.1 rule 5),
      // and with nothing yet across the column two tiles of one side would stand side by side, so each clears its own side.
      // `last` is where the float before it starts, margin and all: a first tile's margin is part of it, so it moves `last` nowhere.
      // (v1.428.0: with room over both columns the right one's first tile stood 303px too high.)
      const first = right ? r == b : l == a;
      css.marginTop = first ? at - last + "px" : 0;
      css.clear = a + b ? right ? "right" : "left" : "";
      if (!first) last = at;
      if (right) r += height; else l += height;
    }
  }
  destroy() {
    this.life?.abort();   // every page-wide listener this reader added (LEAK1)
    downOn = null;   // (the module's last pressed element: it can be this app's, and hold it)
    cancelAnimationFrame(this.layoutFrame);
    for (const n of this.noticeMap.values()) clearTimeout(n.timer);
    this.live?.remove();
    this.place(this.mediaOrigin); this.restoreGame();
    this.abort?.abort(); this.resize.disconnect(); this.tileSizer.disconnect(); this.seeing?.disconnect(); clearTimeout(this.seen); this.root.remove(); this.contents?.remove();
    this.app._readerTocEl = null;
    (this.app.__ngRoot || document.body).style.removeProperty("--toc-clear");   // TOCR1: the reward notice back in its corner
    document.removeEventListener("pointerup", this.selectionEnd);
    this.app.wrapRef.current?.classList.remove("ng-reader-dormant", "ng-reader-no-map", "ng-reader-no-feedback");
    this.app.__ngRoot?.classList.remove("ng-reader-no-feedback");
  }
}
