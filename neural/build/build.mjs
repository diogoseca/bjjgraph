// Neural Graph production build (Phase 1) — LEAN, no-eval, no-bloat.
//
// Discovery: the app is a dc-runtime *template* app, not a JSX-render app. It has no
// render() — it has renderVals() returning refs, and its UI is the <x-dc> template
// skeleton (all bindings are simple identifiers: 40 ref="{{ }}" + 10 value subs, zero
// expressions, zero inline handlers). All interactivity is wired imperatively in boot()
// off those refs. So we need NEITHER React NOR eval NOR the 60 KB design-tool runtime —
// just a tiny shim (createRef + a DCLogic base) + a ~40-line template renderer.
// This is the leanest faithful build (owner: "cut the bloat"): drops support.js entirely.
//
//   source app : neural/src/app.src.jsx  (the class body; fetches patched to the data base)
//   template   : neural/src/xdc-template.html  (skeleton after <helmet>)
//   props      : neural/src/props.json  (baked to current defaults — the version you like)
//   css        : neural/src/helmet.html <style> + Google-fonts @import  -> neural/dist/neural.css
// Run from anywhere: node neural/build/build.mjs   (resolves esbuild from source/node_modules)
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { buildGameBundles } from "./game-bundles.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(HERE, "..", p);
const SOURCE = resolve(HERE, "../../source");
const require = createRequire(resolve(SOURCE, "package.json"));
const { build, transform } = require("esbuild");

// THE APP'S BROWSER FLOOR (ES2020, v1.399.3): every app bundle and worker is built at esbuild target es2020, so `?.` and `??`
// ship as written instead of es2019's longer rewrites (the eager download about 3.4 KB gzip lighter). The floor this states:
// Chrome and Edge 80, Firefox 74, Safari 13.1 (iOS 13.4). No browser below it loses anything: the app's own loader (Quartz's
// variant.inline.ts, shipped in prescript.js, which Quartz bundles with no target) has used optional chaining since v1.54.0, so
// such a browser cannot parse it and is shown the static article; and the eager bundle already calls `replaceChildren` (Chrome
// 86, Safari 14) as the landing card renders. game-bundles.mjs, study-bundles.mjs and worker-core.mjs state the same target;
// tests/build_target.test.mjs fails naming the file and line of any app build whose target differs, or that states none.
const NG_BUNDLE_TARGET = "es2020";

// APP VERSION, baked at build time (v1.148.1). `openFeedback()` reports it as `app_version`
// on every neural_technique_requested / neural_issue_reported capture. It was READ there from
// v1.105.5 and DEFINED nowhere, and the read is `typeof NG_APP_VERSION !== "undefined" ? ... :
// null` — so it degraded silently to null for ~40 versions of feedback (CLAUDE.md 6.6: a
// fallback that produces a plausible value and never says it fired). Hence the throw: an
// absent version must break the build, never bake `undefined` and read as clean.
const APP_VERSION = JSON.parse(readFileSync(resolve(HERE, "../../package.json"), "utf8")).version;
if (!APP_VERSION) throw new Error("build.mjs: root package.json has no version to bake as NG_APP_VERSION");
const settingsUI = readFileSync(R("src/settings-ui.src.js"), "utf8");
const SETTINGS_UI_BUILD = APP_VERSION + ":" + createHash("sha256").update(settingsUI).digest("hex");

// 1) app source: patch relative data fetches to the configurable base
const sound = readFileSync(R("src/sound.src.js"), "utf8");
const challengeDefinitions = readFileSync(
  R("src/challenge-definitions.src.js"),
  "utf8",
);
const challengeEngine = readFileSync(R("src/challenge-engine.src.js"), "utf8");
const challengeUI = readFileSync(R("src/challenge-ui.src.js"), "utf8");
const challengeFeedback = readFileSync(
  R("src/challenge-feedback.src.js"),
  "utf8",
);
const challengeCSS = readFileSync(R("src/challenge-ui.css"), "utf8");
const challengeCollectionCSS = readFileSync(
  R("src/challenge-collection.css"),
  "utf8",
);
const challengeFeedbackCSS = readFileSync(
  R("src/challenge-feedback.css"),
  "utf8",
);
const systemsCSS = readFileSync(R("src/systems.css"), "utf8");
const conceptsCSS = readFileSync(R("src/concepts.css"), "utf8");
// THE READING STYLESHEET IS READ HERE AND DELIBERATELY NOT JOINED INTO `cssJoined` (v1.194.0).
// It is emitted as its own artifact below and fetched by the deferred reader. See the long
// note at the top of src/reading.css for why, and the both-halves assertion after the emit.
const readingCSS = readFileSync(R("src/reading.css"), "utf8");

// lists-codec.src.js is a REAL ES module (so `node --test` and a Cloudflare Pages Function
// can import the identical source — one codec, never a second implementation to drift).
// This entry is concatenated text, not a module graph, so the `export ` keywords are
// stripped here. If that ever silently stops matching, the bundle breaks at parse time and
// the whole app disappears — so assert it, loudly, at build time.
const stripExports = (file) => {
  const raw = readFileSync(R("src/" + file), "utf8");
  const out = raw.replace(/^export (function|const|let|var|class) /gm, "$1 ");
  if (out === raw || /^\s*(export|import)\s/m.test(out)) {
    throw new Error(
      `build.mjs: ${file} export-strip failed (no match, or an export/import survived). ` +
        "Fix the strip regex or the file — pinned by tests/share_lists_*.test.mjs.",
    );
  }
  return out;
};
const listsCodec = stripExports("lists-codec.src.js");
// lists.src.js shares ONE scope with the codec here, so a duplicated top-level name would be
// a SyntaxError that deletes the whole app. Assert the collision can't creep in.
const listsStore = stripExports("lists.src.js");
// flow.src.js is a REAL ES module for the same reason the codec is: `node --test` imports
// the identical source, so the browser kernel and `tests/flow.test.mjs` can never drift
// apart, and the Python reference (`scripts/solve_flow.py`) gates ONE implementation.
const flowKernel = stripExports("flow.src.js");
// wire-keys.src.js joins them: the ONE decoder of the ordinal-keyed eager wire (the deck
// manifest and the score table, v1.204.3). The digest Worker and the unit suite import the
// identical source, so the app and the mail allow-list can never decode two different ways.
const wireKeys = stripExports("wire-keys.src.js");
const knowledgeProfile = stripExports("knowledge-profile.src.js");
const gameplanDebt = stripExports("gameplan-debt.src.js");
const progressOwner = stripExports("progress-owner.src.js");
const systemsDemand = stripExports("systems-demand.src.js");
// belt.src.js (v1.211.0): the ONE definition of the belt a player wears and of its cross-device
// merge. A real module for the codec's reason: the unit suite and the digest Worker (which names
// the next belt in the training-day email) import the identical source.
const beltRule = stripExports("belt.src.js");
// rating.src.js (v1.269.0): the ONE definition of the rating — the share of the game recalled now, its points and
// the belt lines (table a). Pure and shared like the belt rule: the unit suite imports the identical source.
const ratingRule = stripExports("rating.src.js");
// belt-avatar.src.js (v1.401.0): what the player's belted avatar wears, for the sidebar's foot and the map's corner. Pure like
// the two above; the unit suite imports it. Its drawing and the slab's pace are the deferred belt-art.js below (v1.401.0).
const beltAvatar = stripExports("belt-avatar.src.js");
// intro-ask.src.js (v1.430.0): whom the introduction's later files are fetched for. The app asks it at its start; intro.js imports the same.
const introAsk = stripExports("intro-ask.src.js");
// fold.src.js (v1.432.0): the space above the moves, a test of two: the draw, and the numbers of the group `moves`.
const fold = stripExports("fold.src.js");
{
  // EVERY top-level binding form, not just function/const: two `let NGL_FOO` in one scope is
  // the same SyntaxError, and it would delete the same whole app. (The guard used to scan
  // function|const only, so a colliding `let`/`var`/`class` walked straight past it.)
  const names = (src) =>
    new Set(
      [...src.matchAll(/^(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map(
        (m) => m[1],
      ),
    );
  const groups = [["lists-codec.src.js", listsCodec], ["lists.src.js", listsStore], ["flow.src.js", flowKernel], ["wire-keys.src.js", wireKeys], ["knowledge-profile.src.js", knowledgeProfile], ["gameplan-debt.src.js", gameplanDebt], ["progress-owner.src.js", progressOwner], ["systems-demand.src.js", systemsDemand], ["belt.src.js", beltRule], ["rating.src.js", ratingRule], ["belt-avatar.src.js", beltAvatar], ["intro-ask.src.js", introAsk], ["fold.src.js", fold]];
  const clash = [];
  for (let a = 0; a < groups.length; a++) {
    for (let b = a + 1; b < groups.length; b++) {
      const na = names(groups[a][1]), nb = names(groups[b][1]);
      for (const x of na) if (nb.has(x)) clash.push(`${x} (${groups[a][0]} vs ${groups[b][0]})`);
    }
  }
  if (clash.length) {
    throw new Error(
      "build.mjs: lists-codec.src.js and lists.src.js declare the same top-level name(s) " +
        `[${clash.join(", ")}] — in the concatenated bundle that is a SyntaxError and the app ` +
        "disappears. Rename one side (see the scope note at the top of lists.src.js).",
    );
  }
}

let app = readFileSync(R("src/app.src.jsx"), "utf8");
// PER-RULE, AND IT THROWS (v1.104.6). Two of the four rewrites were DEAD — the app has fetched
// `flashcards/_index.json` (via `_dataBase()`) since v1.80.4 and `systems.json` the same way, so
// `fetch("flashcards.json"` and `fetch("systems.json"` matched nothing. The old guard only warned
// when EVERY rule missed, so a rule going stale was invisible: it took a 15-test cold-start
// failure and an audit to find. A rewrite that cannot fire is a lie about what the bundle does.
const FETCH_REWRITES = [
  ['fetch("graph-data.json"', 'fetch((window.__NEURAL_DATA_BASE||"")+"graph-data.json"'],
  ['fetch("curriculum.json"', 'fetch((window.__NEURAL_DATA_BASE||"")+"curriculum.json"'],
];
for (const [from] of FETCH_REWRITES) {
  if (!app.includes(from))
    throw new Error(
      `[build] fetch rewrite is DEAD: ${from} appears nowhere in app.src.jsx. Either the call was ` +
        "renamed (update this list) or it now builds its own URL through _dataBase() (drop the rule). " +
        "A rule that never fires silently stops prefixing __NEURAL_DATA_BASE, which is how the e2e " +
        "harness serves its fixtures.",
    );
}
let patched = app;
for (const [from, to] of FETCH_REWRITES) patched = patched.replaceAll(from, to);
app = patched;

// 2) template skeleton (strip the <helmet> — its <style>/fonts go to neural.css)
let tpl = readFileSync(R("src/xdc-template.html"), "utf8");
tpl = tpl.replace(/<helmet>[\s\S]*?<\/helmet>/, "").trim();

// ── AN HTML COMMENT IS DOCUMENTATION THE BROWSER CANNOT READ, AND IT SHIPPED (v1.144.0) ─────
// Same shape as the CSS-comment finding below, one file over: the template is embedded in the
// bundle as a JSON string literal and then written to `innerHTML`, so every `<!-- … -->` in
// xdc-template.html was minified past by esbuild (it is inside a string, not code), gzipped,
// downloaded by every first-time visitor, and parsed into inert DOM comment nodes.
// Measured when this went in: 26 comments, 5,356 B of a 21,778 B template — a quarter of it,
// and it is the z-ladder notes, the owner rulings and the retirement history that make this
// file readable. They stay in source and stop being payload.
//
// Safe because the runtime does nothing with comment nodes (`mountNeural` only rewrites
// `ref="{{ }}"` / `on<Event>="{{ }}"` / `{{ }}` and queries `[data-ng-ref]` / `[data-ng-on]`),
// there are no conditional comments (`<!--[if …]>`) and no `<!--` inside an attribute value or
// a script/style block — all three checked before the pattern went in. POSITIVE COVERAGE, NOT
// SILENCE (§6.6): the count is printed, and a strip that suddenly matches nothing throws
// rather than quietly reinstating the weight.
const tplComments = tpl.match(/<!--[\s\S]*?-->/g) || [];
if (!tplComments.length) {
  throw new Error(
    "[build] xdc-template.html has no HTML comments — either the pattern stopped matching " +
      "(fix it) or the template genuinely lost its documentation (delete this strip and its " +
      "counter, deliberately). A strip that matches nothing must never read as a clean pass.",
  );
}
if (/<!--\s*\[if/i.test(tpl)) {
  throw new Error(
    "[build] xdc-template.html now carries a CONDITIONAL comment, which is a directive rather " +
      "than documentation — this strip would delete markup. Handle it explicitly.",
  );
}
const tplCommentBytes = tplComments.reduce((n, c) => n + Buffer.byteLength(c), 0);
tpl = tpl.replace(/<!--[\s\S]*?-->/g, "");

// 3) baked props (current design defaults — the loaded version, no tweak UI)
const rawProps = JSON.parse(readFileSync(R("src/props.json"), "utf8"));
const props = Object.fromEntries(
  Object.entries(rawProps).map(([k, v]) => [
    k,
    v && typeof v === "object" && "default" in v ? v.default : v,
  ]),
);

// 4) compose the entry
const entry = `
// ---- minimal dc-runtime shim (no React, no eval) ----
// (LEAK1, v1.298.1: a module-level \`__ngRefs\` once kept every ref every app ever made, read by nothing, so a dead app's
// elements, and through their listeners the app, lived for the page's life: each ref now lives with its app alone)
const React = { createRef() { return { current: null } } }
class DCLogic {
  constructor(props) { this.props = props || {}; this.state = {} }
  forceUpdate() { /* template skeleton is static; the app updates the DOM imperatively via refs */ }
  componentDidMount() {}
  componentWillUnmount() {}
  renderVals() { return {} }
}

;(globalThis).NG_APP_VERSION = ${JSON.stringify(APP_VERSION)}

/* ---- begin sound.src.js ---- */
${sound}
/* ---- end sound.src.js ---- */

/* ---- begin share-link list codec + store (pure; ordinals <-> URL code, lists, og text) ---- */
${listsCodec}
${listsStore}

/* ---- begin flow.src.js (the FLOW kernel: policy evaluation + adjoint) ---- */
${flowKernel}
/* ---- end flow.src.js ---- */

/* ---- begin wire-keys.src.js (the ordinal-keyed eager wire: deck manifest + score table) ---- */
${wireKeys}
/* ---- end wire-keys.src.js ---- */

/* ---- shared simulation knowledge and completed evidence ---- */
${knowledgeProfile}
${gameplanDebt}

// The codec's functions the browser journeys call to read or make a share code inside the page. Nothing that ships reads this
// global: the app calls them by name in this scope, the share preview (functions/) and the units import the modules themselves.
// So it lists what the journeys use and no more, and a function only this list named leaves the bundle with its line.
;(globalThis).NGLists = { ngListEncodeOrdinals, ngListDecodeOrdinals, ngListEncodeIds, ngListDecodeIds, ngListShareId }
/* ---- end share-link list codec + store ---- */

/* ---- begin belt.src.js (the belt a player wears: rule, stripes, cross-device merge) ---- */
${beltRule}
/* ---- end belt.src.js ---- */

/* ---- begin rating.src.js (the rating: share of the game recalled now, points, belt lines) ---- */
${ratingRule}
/* ---- end rating.src.js ---- */

/* ---- begin belt-avatar.src.js (the belted avatar: what it wears) ---- */
${beltAvatar}
/* ---- end belt-avatar.src.js ---- */

/* ---- begin intro-ask.src.js (whom the introduction is fetched for) ---- */
${introAsk}
/* ---- end intro-ask.src.js ---- */

/* ---- begin fold.src.js (the space above the moves) ---- */
${fold}
/* ---- end fold.src.js ---- */

/* ---- begin challenge definitions + pure engine ---- */
${challengeDefinitions}
${challengeEngine}
/* ---- end challenge definitions + pure engine ---- */

/* ---- begin progress-owner.src.js ---- */
${progressOwner}
/* ---- end progress-owner.src.js ---- */

${systemsDemand}

const NG_SETTINGS_UI_BUILD = ${JSON.stringify(SETTINGS_UI_BUILD)};
/* ---- begin app.src.jsx (patched) ---- */
${app}
/* ---- end app.src.jsx ---- */
// The hand's win chances (app/hand-odds.js) use the app's own probability rules, by reference (game-bundles.mjs checks the list).
const NG_HAND_ODDS_KNOWLEDGE = { ngKnowledgeSharpAfter, ngKnowledgeOutcomeWeights, ngKnowledgeSkew, ngKnowledgeRulesetTable, ngKnowledgeOpponentDefenseKey, ngKnowledgeOpponentWeights };
Component.prototype._fetchGameplanStudyHost = async function(attempt, { onState }) {
  const ownerStamp = this._progressOwnerStamp, generation = this._gameStudyGeneration || 0;
  const isCurrent = () => !this.__ngDestroyed && this._progressCurrent()
    && this._progressOwnerStamp === ownerStamp && (this._gameStudyGeneration || 0) === generation;
  const url = new URL(this._dataBase() + "app/game-study.js", document.baseURI);
  url.searchParams.set("v", ${JSON.stringify(APP_VERSION)}); url.searchParams.set("attempt", String(attempt));
  const runtime = await import(url.href);
  if (!isCurrent()) throw Object.assign(new Error("stale-study-browser-import"), { phase: "unavailable" });
  return runtime.ngGameplanStudyInstallBrowser(this, { build: runtime.NG_GAMEPLAN_STUDY_BUILD,
    attempt, ownerStamp, isCurrent, expectedVersion: ${JSON.stringify(APP_VERSION)}, onState });
};
Component.prototype._fetchSettingsPresentation = function(attempt) {
  const url = new URL(this._dataBase() + "app/settings-ui.js", document.baseURI);
  if (url.origin !== window.location.origin) return Promise.reject(new Error("Settings presentation must be same-origin"));
  url.searchParams.set("v", NG_SETTINGS_UI_BUILD); url.searchParams.set("attempt", String(attempt));
  return import(url.href);
};
Component.prototype._fetchMasteryGold = function(attempt) {
  const url = new URL(this._dataBase() + "app/mastery-gold.js", document.baseURI);
  url.searchParams.set("v", ${JSON.stringify(APP_VERSION)}); url.searchParams.set("attempt", String(attempt));
  return import(url.href);
};
Component.prototype._fetchGameplanRuntime = function(attempt) {
  const url = new URL(this._dataBase() + "app/gameplan.js", document.baseURI);
  url.searchParams.set("v", ${JSON.stringify(APP_VERSION)});
  url.searchParams.set("attempt", String(attempt));
  return import(url.href);
};


/* ---- begin challenge UI ---- */
${challengeUI}
${challengeFeedback}
/* ---- end challenge UI ---- */

const __TPL = ${JSON.stringify(tpl)}
const __PROPS = ${JSON.stringify(props)}

function __resolve(vals, key) {
  let v = vals
  for (const part of key.split(".")) { if (v == null) return ""; v = v[part] }
  return v == null || typeof v === "object" ? "" : String(v)
}

function mountNeural(boot) {
  let root = document.getElementById("neural-root")
  if (!root) { root = document.createElement("div"); root.id = "neural-root"; document.body.appendChild(root) }
  try {
    const inst = new Component(__PROPS)
    boot.host.bind(inst, boot)
    const vals = { ...__PROPS, ...(inst.renderVals ? inst.renderVals() : {}) }
    // render the skeleton: ref="{{ x }}" -> data-ng-ref; on<Event>="{{ x }}" -> data-ng-on
    // (bound as a real listener below — else the handler fn stringifies into a dead, CSP-blocked
    // inline attribute); any other {{ x }} -> value.
    const html = __TPL
      .replace(/ref="\\{\\{\\s*([\\w$.]+)\\s*\\}\\}"/g, (_, n) => 'data-ng-ref="' + n + '"')
      .replace(/on(\\w+)="\\{\\{\\s*([\\w$.]+)\\s*\\}\\}"/g, (_, ev, n) => 'data-ng-on="' + ev.toLowerCase() + ':' + n + '"')
      .replace(/\\{\\{\\s*([\\w$.]+)\\s*\\}\\}/g, (_, k) => __resolve(vals, k))
    root.innerHTML = html
    // bind refs to their DOM elements (the app reads e.g. this.canvasRef.current in boot())
    root.querySelectorAll("[data-ng-ref]").forEach((el) => {
      const n = el.getAttribute("data-ng-ref")
      const ref = vals[n]
      if (ref && typeof ref === "object") ref.current = el
      el.removeAttribute("data-ng-ref")
    })
    // bind template on<Event> handlers imperatively from renderVals() (logo/Close/Terms/Privacy/etc.)
    root.querySelectorAll("[data-ng-on]").forEach((el) => {
      const spec = el.getAttribute("data-ng-on"); const ci = spec.indexOf(":")
      const ev = spec.slice(0, ci), name = spec.slice(ci + 1)
      const fn = vals[name]
      if (typeof fn === "function") el.addEventListener(ev, fn)
      el.removeAttribute("data-ng-on")
    })
    inst.__ngRoot = root
    // idempotent teardown for SPA nav: run the app's own componentWillUnmount (cancels rAF,
    // disconnects ResizeObserver, removes window keydown/resize listeners, clears timers), then
    // detach the overlay root so no zombie instance keeps the keyboard hijacked after navigation.
    inst.destroy = function () {
      if (inst.__ngDestroyed) return
      // Normal SPA teardown preserves the pending local grade before retiring its stamp.
      // Account transitions already captured/saved outgoing state and fail this guard.
      try { if (inst._progressLoaded && inst._progressCurrent()) inst._flushSave() } catch (e) {}
      inst.__ngDestroyed = true
      try { if (inst.componentWillUnmount) inst.componentWillUnmount() } catch (e) { console.warn("[neural] teardown error:", e) }
      try { if (inst.__ngRoot && inst.__ngRoot.remove) inst.__ngRoot.remove() } catch (e) {}
      if ((window).__neural === inst) (window).__neural = null
    }
    ;(window).__neural = inst
    const mounting = inst.componentDidMount ? inst.componentDidMount() : null
    // a start that breaks is caught here, so no listener hears it: it is handed on (v1.431.0)
    if (mounting && typeof mounting.catch === "function") mounting.catch((error) => { __ngFailed({ error }); boot.host.mountFailed(inst) })
    return inst
  } catch (e) {
    console.error("[neural] mount failed:", e)
    root.remove()
    document.documentElement.dataset.variant = "legacy"
    throw e
  }
}
// idempotent (re-)mount hook for the SPA router: no-op if a live overlay root is still connected.
function __mountNeuralOnce() {
  const existing = (window).__neural
  if (existing && existing.__ngRoot && document.body.contains(existing.__ngRoot)) return existing
  __progressHost.bootstrap()
  return (window).__neural
}
const __progressHost = ngProgressCreateHost({
  // removeItem (L2-R1, v1.292.0): an Undo of the confirm that made a browser's first journal takes that key away again
  // (the owner host's unjournal). Found by master-cloze.spec.ts on the built page: the unit's storage had it, this one
  // did not, and the owner host fell back to leaving the key behind, empty.
  storage: { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value), removeItem: key => localStorage.removeItem(key) },
  resolveUser: async () => {
    const auth = window.__bjjAuth
    if (!auth) {
      if (!window.__SUPABASE_URL && !window.__SUPABASE_ANON_KEY) return null
      throw new Error("Account service is not ready")
    }
    // Guests are decided here first (ngAuthIsGuest, app.src.jsx): a cached v1 façade has no
    // resolveNeuralUser, and holding a signed-out visitor on it is QREV7 M2. Only a stored session
    // or an OAuth return on a v1 façade still holds.
    if (ngAuthIsGuest(auth)) return null
    if (typeof auth.resolveNeuralUser !== "function") throw new Error("Account service must be refreshed")
    return auth.resolveNeuralUser()
  },
  mount: boot => { const held = document.getElementById("neural-progress-recovery"); if (held) held.remove(); return mountNeural(boot) },
  hold: (result, host) => {
    let box = document.getElementById("neural-progress-recovery")
    if (!box) { box = document.createElement("section"); box.id = "neural-progress-recovery"; document.body.appendChild(box) }
    box.innerHTML = ""
    box.style.cssText = "position:fixed;inset:15%;z-index:10001;overflow:auto;padding:24px;background:#172030;color:#edf0f7;border:1px solid #8294ba;border-radius:12px"
    box.setAttribute("role", "alert")
    const title = document.createElement("h2"); title.textContent = "Your saved progress needs attention"
    const text = document.createElement("p"); text.textContent = "Play is paused because saved progress could not be safely restored. Your existing copies have been kept. You can retry after fixing browser storage or download a recovery copy."
    const retry = document.createElement("button"); retry.textContent = "Retry"; retry.onclick = () => host.retry()
    retry.style.cssText = "min-height:44px;min-width:88px;padding:8px 14px;font:inherit;cursor:pointer"
    box.append(title, text, retry)
    const backup = host.recoverySnapshot()
    if (backup) {
      const download = document.createElement("button"); download.textContent = "Download recovery copy"
      download.style.cssText = "min-height:44px;padding:8px 14px;font:inherit;cursor:pointer"
      download.onclick = () => { const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], {type:"application/json"})); const link = document.createElement("a"); link.href=url; link.download="bjjgraph-progress-recovery.json"; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000) }
      box.appendChild(download)
    }
  }
})
// A FAILURE ON A VISITOR'S DEVICE IS TOLD (v1.431.0): from here on, before the app is mounted. What is told of it, and what never, is
// errors.src.js, which nobody downloads until something has failed. It is asked for ONCE: what fails before it is here waits on the
// same promise and is told then, and when it cannot be fetched (offline) nothing happens and nothing is asked again.
let __ngErrors
function __ngFailed(what) {
  (__ngErrors ||= import(Component.prototype._appAsset("errors.js"))).then((m) => m.ngTellError(what, Component.prototype.track), () => {})
}
window.addEventListener("error", __ngFailed)
window.addEventListener("unhandledrejection", __ngFailed)
;(window).__mountNeural = __mountNeuralOnce
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", __mountNeuralOnce, { once: true })
else __mountNeuralOnce()
`;
mkdirSync(R("build/.tmp"), { recursive: true });
writeFileSync(R("build/.tmp/entry.tsx"), entry);

// 5) bundle (tsx loader handles class fields; no JSX factory needed — the app has none)
mkdirSync(R("dist"), { recursive: true });
// Source data and mechanics emission precede this build in every caller. The
// game builder rejects stale source/law hashes before writing any runtime bundle.
await buildGameBundles({ root: resolve(HERE, "../.."), build });

// No static import from the eager entry: fetched only by openSettings intent.
await build({
  stdin: { contents: settingsUI, sourcefile: "settings-ui.src.js", resolveDir: R("src"), loader: "js" },
  bundle: true, format: "esm", target: NG_BUNDLE_TARGET, minify: true, legalComments: "none",
  // Emit settings strings as UTF-8 to keep their deferred payload compact.
  charset: "utf8",
  define: { NG_SETTINGS_UI_BUILD: JSON.stringify(SETTINGS_UI_BUILD) },
  outfile: R("dist/settings-ui.js"), logLevel: "info",
});

// No import or prefetch until masteryGold is on (or the one-line site policy changes).
await build({
  entryPoints: [R("src/mastery-gold.src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, legalComments: "none", charset: "utf8", outfile: R("dist/mastery-gold.js"), logLevel: "info",
});

// The belt drawn (the knot, one line) and the slab's pace (v1.401.0, the owner's U264 a: out of the boot payload). No static
// import: the app's `_ensureBeltArt` imports it one frame and a task after the first playable hand, or on intent (the drawer
// opened, the first press or key). Declared in check_payload_budget.py's DEFERRED; banned on boot by payload-first-hand.
// ITS STYLESHEET RIDES IN IT (v1.401.0, D1): src/belt-art.css (the belt drawn; the drawer's foot is eager again, D2 re-ruled),
// stripped and minified as neural.css is, becomes the module's `NG_BELT_CSS`; the app writes it as a <style> when the module
// lands. Both halves are asserted below, after neural.css is made (BELT_PROBE).
const beltCSS = (await transform(readFileSync(R("src/belt-art.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), { loader: "css", minify: true })).code.trim();
await build({
  entryPoints: [R("src/belt-art.src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, legalComments: "none", charset: "utf8", outfile: R("dist/belt-art.js"), logLevel: "info",
  define: { NG_BELT_CSS_BUILD: JSON.stringify(beltCSS) },
});
// The marks for the linked dots out of sight (EDGE1, v1.428.0): fetched with the belt's drawing (`_ensureBeltArt`), never on boot.
await build({
  entryPoints: [R("src/edge-line.src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, legalComments: "none", charset: "utf8", outfile: R("dist/edge-line.js"), logLevel: "info",
});

// A failure on a visitor's device (v1.431.0): asked for by the entry's two listeners once something has failed, by nobody else.
await build({
  entryPoints: [R("src/errors.src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, legalComments: "none", charset: "utf8", outfile: R("dist/errors.js"), logLevel: "info",
});

// THE INTRODUCTION (v1.430.0): intro.js (the draw, what is counted, what the three tellings share), asked for at the start for a
// newcomer's device (intro-ask.src.js), and one file per telling, of which a device fetches its own group's. No static import between them: the story's
// file is handed what it needs. Declared in check_payload_budget.py's DEFERRED; banned on boot by payload-first-hand.
for (const name of ["intro", "intro-light", "intro-film", "intro-map"]) await build({
  entryPoints: [R("src/" + name + ".src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, legalComments: "none", charset: "utf8", outfile: R("dist/" + name + ".js"), logLevel: "info",
});

// The belt lessons and the collection, drawn (v1.429.0): asked for when Master the game first opens (`_ensureCorridor`), never on boot.
await build({
  entryPoints: [R("src/challenge-corridor.src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, legalComments: "none", charset: "utf8", outfile: R("dist/corridor.js"), logLevel: "info",
});

// Independent article renderer: requested on reading intent or after the real first hand.
// READER_ONLY_PROPS: minifying shortens locals but keeps a property name whole, and the deferred cap is exact. These names
// live only inside reader.src.js, so they can shrink; the source stays readable. A name the app or a spec reads must
// never be listed, because it would come back undefined rather than throw. tests/reader_mangle.test.mjs pins this: all but
// `held` anywhere, as `.name`, a quoted name or a key, and `held` only through the reader's four spellings. It does not pin
// `held` through another local name, or a name built at runtime. A stale entry fails it too. This stays because it saves
// 620 B, and v1.251.3's seven (from placeTop on) saved a further 161 B, which paid the hold's fix. v1.252.0's seven (to leadCells)
// pay for U109 to U111: the last four were renamed from common words (serial, tiles, article, lead) so the gate can scan them.
// mediaSlot (U113 b's label paid for): the two specs that read it take the slot by its data-reader-media-slot attribute now.
// tests/artifacts/article_sections_mutants.mjs spells some of them, but it edits the source before this build, so that is not a read.
// HIDESEC2 (U131 b2): closedRow and hiddenSections left with the Hidden sections fold; the closed-part message's eleven names (noticeMap
// to shields) pay part of its own cost. Its method is noticeHeld, not held: `held` is the reader's held line, assigned in layoutNow, and
// a method by that name was overwritten by it (measured: a message never left, "this.a is not a function").
// MORE2 (v1.393.0): moveIds, relatedPrinciples and principleWhy, the related principles' three methods, pay part of their own cost.
// Its review's fixes add principleLinks, lateLinks, linkSource and tocRow (the late section's); never `linksOwed`, which e2e/dsl.ts reads.
// v1.434.0: filmLayout to _readerMayFocus came from app.src.jsx, where only the reader called them; the last three are the line above the cards.
// v1.430.13: the names from wallAt on pay for `turn` (an article stands under its own place's name).
// v1.435.1: `extract` left the list, for the app wraps it (`_ownHead`); wallPress pays for it.
const READER_ONLY_PROPS = /^(?:teaseDrop|mediaSlot|sortColumns|readingInteraction|gameHomes|renderSerial|tileSizer|pageArticle|leadCells|placeTop|gridW|gameKey|selecting|seating|gameInput|referenceClips|lightReference|highlightReference|syncSections|mediaOrigin|gamePage|splitSections|syncIndex|mediaNext|readingOrder|chromeActive|partEl|roleLinks|ownsMedia|indexBest|held|heldAt|heldY|noticeMap|noticeHome|noticeHeld|holdNotice|armNotice|leaveNotice|closeNotices|dropNotice|undoNotice|dropNotices|swallowing|shields|moveIds|relatedPrinciples|principleWhy|principleLinks|lateLinks|linkSource|tocRow|wallAt|unwalling|paintPart|partClosed|openedFor|metered|meterAct|filmLayout|_landFilmMoved|_referenceLanded|_referenceArrives|_readerMayFocus|startHere|startLine|accountHere|wallPress)$/;
await build({
  entryPoints: [R("src/reader.src.js")], bundle: true, format: "esm", target: NG_BUNDLE_TARGET,
  minify: true, mangleProps: READER_ONLY_PROPS, legalComments: "none", charset: "utf8", outfile: R("dist/reader.js"), logLevel: "info",
});

await build({
  entryPoints: [R("build/.tmp/entry.tsx")],
  bundle: true,
  // Load the shared player only when a System is opened.
  external: ["/static/system-preview.js"],
  format: "iife",
  target: NG_BUNDLE_TARGET,
  minify: true,
  legalComments: "none",
  // NO charset here (measured in LAB BELT SEARCH, v1.401.0): utf8 makes neural.js 870 B smaller raw but 228 B LARGER gzipped,
  // and the eager line is counted in gzip; the deferred ES modules above and in game-bundles.mjs take it (raw is their measure).
  outfile: R("dist/neural.js"),
  loader: { ".tsx": "tsx" },
  jsx: "automatic",
  jsxImportSource: "preact",
  absWorkingDir: SOURCE,
  nodePaths: [resolve(SOURCE, "node_modules")],
  logLevel: "info",
});

// 6) CSS from the helmet <style> ONLY. The Google-fonts @import is deliberately NOT carried:
// the Quartz page already loads the same families in its own <head>, and a failed @import
// fires the <link>'s onerror in Chromium — which variant.inline.ts answers by removing the
// WHOLE app stylesheet. With the @import in place, any fonts hiccup (ad-blocker, offline,
// the hermetic e2e route) silently unstyled the entire app. helmet.html keeps the link for
// the standalone design-tool preview; the shipped bundle must not depend on it.
const helmet = readFileSync(R("src/helmet.html"), "utf8");
const styleM = helmet.match(/<style>([\s\S]*?)<\/style>/);
const cssJoined = [
  styleM ? styleM[1] : "",
  challengeCSS,
  challengeCollectionCSS,
  challengeFeedbackCSS,
  readFileSync(R("src/choice-value.css"), "utf8"),
].join("\n");
// Reference-page styles are requested with their deferred indexes. The game boot should not
// pay for a reader it never opens. Both local refresh commands copy every built app asset.
//
// NAMED `reference.css`, NOT `readers.css` (renamed before either branch merged).
// The article and option-sheet stylesheet is `reading.css`, emitted below. Two files one letter apart in
// one directory, serving surfaces that share no selector, no class name and no declaration
// set, is a wrong-file edit waiting to happen (CLAUDE.md 6.7). `reference.css` also says what
// it holds: Systems, Principles and Learning are REFERENCE PAGES, the owner's own words in
// CLAUDE.md 5. The assessment is reports/integrate-stylesheet-collision.md.
writeFileSync(R("dist/reference.css"), (await transform(systemsCSS + "\n" + conceptsCSS, { loader: "css", minify: true })).code);

// ── CSS COMMENTS ARE PAYLOAD UNLESS SOMETHING STRIPS THEM, AND NOTHING DID ──────────────────
// The JS above goes through esbuild, which drops comments — so "documentation at the code is
// free" is true of app.src.jsx and was FALSE of every stylesheet joined here. Nothing minified
// this file: the helmet's <style> was lifted verbatim and the four CSS files concatenated raw.
// Measured when this was written: 16,778 B of comments in a 58,159 B stylesheet — 29% of it,
// 7,665 B of it after gzip, downloaded by every first-time visitor. That is twenty times the
// margin by which the boot payload had just breached its own ceiling, and it was entirely
// documentation the browser cannot read.
//
// Stripping here rather than asking authors to write less: the comments are worth keeping in
// source (this repo's whole documentation practice depends on them) and worth nothing in the
// bundle. Same deal the JS already gets.
//
// Safe because CSS comments cannot nest and this bundle has no `/*` inside a string, url() or
// content: value, and no `/*!` preserve markers — both checked before the regex went in. If
// either ever changes, this must become a real CSS parser rather than a pattern.
//
// AND THE WHITESPACE IS THE SAME BILL (v1.144.0). Stripping comments left the stylesheet
// otherwise verbatim: every indent, every newline, every `: ` after a property name still
// shipped. The JS beside it goes through esbuild's minifier; the CSS went through a regex.
// esbuild minifies CSS too — same tool, same build, already resolved above — so it now runs
// here as well, AFTER the comment strip (which stays: it is what the `/*` assertion below
// gates, and it keeps the printed comment figure honest rather than folding it into a single
// opaque "minified" number). Measured on this stylesheet: 39,049 -> 33,535 B raw,
// 8,078 -> 7,415 B gzip, zero warnings, no rule reordering — it is whitespace and shorthand.
const cssStripped = cssJoined.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*\n+/g, "\n");
const cssSaved = Buffer.byteLength(cssJoined) - Buffer.byteLength(cssStripped);
const cssMin = (await transform(cssStripped, { loader: "css", minify: true })).code;
if (cssMin.length >= cssStripped.length) {
  throw new Error(
    `[build] the CSS minifier returned ${cssMin.length} B from ${cssStripped.length} B — it did ` +
      "nothing. A no-op minify is the same silence the comment strip above exists to prevent.",
  );
}
const cssMinSaved = Buffer.byteLength(cssStripped) - Buffer.byteLength(cssMin);
writeFileSync(R("dist/neural.css"), cssMin);

// ── THE DEFERRED READING STYLESHEET (v1.194.0) ─────────────────────────────────────────────
// Same strip -> minify chain as the eager sheet, emitted as its OWN artifact so the ~237 gzip
// bytes of reading rules never reach the boot payload. `app/reading.css` is declared in
// scripts/check_payload_budget.py's DEFERRED tuple and banned from boot by
// e2e/journeys/payload-first-hand.spec.ts's BANNED_ON_BOOT.
const readStripped = readingCSS.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*\n+/g, "\n");
const readMin = (await transform(readStripped, { loader: "css", minify: true })).code;
writeFileSync(R("dist/reading.css"), readMin);

// BOTH HALVES, OR THE CLAIM IS NOT CHECKED. "The rules are absent from neural.css" is also
// satisfied by an empty or missing reading.css, and "present in reading.css" is satisfied by a
// build that ALSO left them in the eager sheet — which would ship them twice and save nothing.
// A filename ban cannot see rules embedded in another file; only this can.
// v1.230.0: Inspect's .r-s renderer is retired (feat/video-cards). The complete article root
// (.ng-reader-article, the sections reader's own class) and its index (.ng-reader-toc) must exist
// here and remain absent from the eager CSS.
const READ_PROBE = [".ng-reader-article", ".ng-reader-toc"];
for (const sel of READ_PROBE) {
  if (!readMin.includes(sel)) {
    throw new Error(
      `[build] reading.css is missing ${sel} — the deferred stylesheet is empty or the selector ` +
        "was renamed. An absent rule set makes the neural.css assertion below pass for free.",
    );
  }
  if (cssMin.includes(sel)) {
    throw new Error(
      `[build] ${sel} is in the EAGER neural.css as well as reading.css — the reading rules were ` +
        "joined into cssJoined. That ships them twice and charges the eager ceiling for bytes " +
        "the deferral exists to move. Remove readingCSS from cssJoined.",
    );
  }
}
// THE SAME TWO HALVES FOR belt-art.css (v1.401.0, D1): the belt drawn's rules are in belt-art.js and in no eager rule. An empty
// sheet, or a rule left in (or copied back to) helmet.html, ships the bytes twice or styles nothing; either throws here.
// AND THE FOOT'S THE OTHER WAY ROUND (D2 re-ruled, 14 Dec: the drawer opens drawn at once): eager, and never in the module.
const beltJs = readFileSync(R("dist/belt-art.js"), "utf8");
for (const sel of [".ng-belt-art", ".ng-belt-tag"]) {
  if (!beltCSS.includes(sel) || !beltJs.includes(sel)) throw new Error(`[build] belt-art.js is missing ${sel}: src/belt-art.css did not reach the module`);
  if (cssMin.includes(sel)) throw new Error(`[build] ${sel} is in the EAGER neural.css as well as belt-art.js: a rule of belt-art.css is in helmet.html`);
}
for (const sel of [".ng-acctwrap{", ".ng-goal-go", ".ng-you-cog", ".ngSignupCta"]) {
  if (!cssMin.includes(sel)) throw new Error(`[build] the drawer's foot rule ${sel} is not in the EAGER neural.css: the foot would open unstyled`);
  if (beltCSS.includes(sel)) throw new Error(`[build] the drawer's foot rule ${sel} is in belt-art.js: the foot's rules are eager (D2 re-ruled)`);
}
// POSITIVE COVERAGE, NOT SILENCE (§6.6): print what was removed, so a build that quietly stops
// stripping — or one where the pattern matches nothing — is visible instead of looking clean.
//
// ASSERT ON THE REGEX'S OWN OUTPUT, NOT ON THE MINIFIER'S. This check was written in v1.139.3 to
// gate the comment strip above it, and v1.144.0 moved it onto `cssMin` while adding the minify
// step — which made it a tautology: esbuild's CSS minifier drops comments itself, so `cssMin`
// never contains `/*` whether or not the strip worked. Proved by mutation during review: with the
// strip turned into a complete no-op, this assertion still passed. Restored to `cssStripped`, the
// value the strip actually produces, which is the only string that can answer the question it asks.
if (cssStripped.includes("/*")) {
  throw new Error(
    `[build] neural.css still contains "/*" after the comment strip — the pattern no longer ` +
      `matches what this stylesheet actually holds; fix the strip rather than shipping comments.`,
  );
}
// ...and the shipped bytes too, which is a different question with a different failure: the strip
// could be perfect and a future minifier option could reintroduce a preserved `/*!` licence banner.
if (cssMin.includes("/*")) {
  throw new Error(
    `[build] neural.css carries "/*" AFTER minification even though the strip left none — the ` +
      `minifier is preserving a comment (a /*! banner?). Decide deliberately whether it ships.`,
  );
}

console.log(
  `[build] lean neural/dist/neural.js + neural.css written (no React/eval/support.js) — ` +
    `stripped ${cssSaved.toLocaleString()} B of CSS comments + ` +
    `${cssMinSaved.toLocaleString()} B of CSS whitespace, and ` +
    `${tplCommentBytes.toLocaleString()} B of template comments (${tplComments.length}), ` +
    `from the boot payload`,
);
// The deferred artifact reports itself, so a build that silently stopped emitting it is visible
// rather than looking clean (§6.6). Both halves of its invariant were asserted above.
console.log(
  `[build] deferred neural/dist/reading.css written — ${Buffer.byteLength(readMin).toLocaleString()} B ` +
    `(${(Buffer.byteLength(readingCSS) - Buffer.byteLength(readMin)).toLocaleString()} B of comments and ` +
    `whitespace stripped), NOT in neural.css and NOT on the boot payload`,
);

// No regex lookbehind in any bundle. Safari below 16.4 cannot parse one, so a literal takes the whole module down, on every article.
// Here and not in a unit, because ci-validate never builds the bundles: this runs on every build, the deploys' included. A throw with the
// count printed, so a scan that found nothing to scan cannot read as clean. tests/neural_bundle_regex.test.mjs pins that this stays.
{
  const bundles = readdirSync(R("dist")).filter(f => f.endsWith(".js"));
  if (bundles.length < 8) throw new Error(`[build] the lookbehind scan found only ${bundles.length} bundles in dist`);
  const dirty = bundles.filter(f => /\(\?<[=!]/.test(readFileSync(R("dist/" + f), "utf8")));
  if (dirty.length) throw new Error("[build] a regex lookbehind reached a bundle: " + dirty.join(", "));
  console.log(`[build] ${bundles.length} bundles, no regex lookbehind`);
}
