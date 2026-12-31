// Prepared integration module: import from neural/build/build.mjs after all worker
// sources are reconciled. Metadata emission must precede this build. No app/worker
// code is loaded by the page merely because these artifacts exist.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { buildStudyBundles } from "./study-bundles.mjs";
import { buildGameWorkerCore } from "./worker-core.mjs";
import { handOddsWays } from "./hand-odds-ways.mjs";
import { leanGraphFault } from "./lean-graph.mjs";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const stable = (v) => v && typeof v === "object"
  ? Array.isArray(v) ? "[" + v.map(stable).join(",") + "]"
    : "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}"
  : JSON.stringify(v);

function browserSource(root, name) {
  let text = readFileSync(resolve(root, "neural/src", name), "utf8");
  // The one CommonJS identity bridge belongs to standalone Node tests. Browser
  // concatenation uses the already included authoritative identity implementation.
  text = text.replace(/^var ngMdpIdentity = typeof module[^\n]+\? require\('\.\/mdp-identity\.src\.js'\) : (\{[^\n]+\});\n/, "var ngMdpIdentity = $1;\n");
  text = text.replace(/\nif\s*\(typeof module\s*!==\s*['"]undefined['"]\s*&&\s*module\.exports\)\s*module\.exports\s*=\s*\{[\s\S]*?\};\s*$/, "\n");
  // Node uses a lazy CommonJS bridge for the optional large-kernel solver. The
  // browser worker links that function below; no dynamic require may survive.
  text = text.replace(": typeof module !== 'undefined' && module.exports ? require('./mdp-certified.src.js').ngMdpCertifiedSteps : null;", ": null;");
  text = text.replace(/^export (function|const|let|var|class) /gm, "$1 ");
  text = text.replace(/\nexport\s*\{[A-Za-z0-9_$,\s]+\};\s*$/, "\n");
  if (/\bmodule\.exports|\brequire\s*\(|^\s*(import|export)\s/m.test(text)) {
    throw new Error("game-bundles: unresolved module boundary in " + name);
  }
  return text;
}

function joinSources(root, names) {
  const bindings = new Map();
  return names.map(name => {
    const text = browserSource(root, name);
    for (const match of text.matchAll(/^(?:async )?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) {
      const prior = bindings.get(match[1]);
      if (prior) throw new Error(`game-bundles: duplicate ${match[1]} in ${prior} and ${name}`);
      bindings.set(match[1], name);
    }
    return "\n/* " + name + " */\n" + text;
  }).join("\n");
}

export async function buildGameBundles({ root, build }) {
  const src = resolve(root, "neural/src"), dist = resolve(root, "neural/dist");
  const data = resolve(root, "source/quartz/static/neural");
  const manifestBytes = readFileSync(resolve(data, "mdp/manifest.json"));
  const manifest = JSON.parse(manifestBytes);
  if (manifest.version !== 1 || manifest.codec !== "mdp-columns-v1" || manifest.status !== "COMPLETE") {
    throw new Error("game-bundles: complete current mechanics metadata required");
  }
  const provenance = manifest.provenance;
  if (digest(readFileSync(resolve(data, "graph-data.json"))) !== provenance.graphHash
    || digest(readFileSync(resolve(src, "app.src.jsx"))) !== provenance.gameplayHash) {
    throw new Error("game-bundles: graph/gameplay changed after metadata emission");
  }
  const laws = { certified: "mdp-certified.src.js", identity: "mdp-identity.src.js", model: "mdp-model.src.js",
    adapter: "mdp-adapter.src.js", knowledge: "knowledge-profile.src.js" };
  for (const [name, file] of Object.entries(laws)) {
    if (digest(readFileSync(resolve(src, file))) !== provenance.lawHashes[name]) {
      throw new Error("game-bundles: stale mechanics law " + name);
    }
  }
  const expected = {
    manifestHash: digest(manifestBytes),
    manifestBytes: manifestBytes.length,
    graphHash: provenance.graphHash,
    modelHash: provenance.modelHash,
    lawHashes: provenance.lawHashes,
    // Bound to the actual opponent-routing source, not to an optimistic label.
    opponentPolicyHash: digest(stable({ version: 1, gameplayHash: provenance.gameplayHash,
      adapterHash: provenance.lawHashes.adapter })),
  };
  const graph = JSON.parse(readFileSync(resolve(data, "graph-data.json"), "utf8"));
  // THE FILE THE APP FETCHES is the lean copy (v1.438.1), and the app hashes what it fetched. The full file stays the graph's name everywhere; whoever
  // asks "is the live graph the one my sums were made from" is given both hashes, the lean one bound here to the full one it must read back to.
  // It lies in neural/dist, which fills the app's folder; a dist that was emptied, or is of another emit, gets the served tree's copy.
  const tried = [dist, resolve(data, "app")].map((folder) => {
    try { const bytes = readFileSync(resolve(folder, "graph-data.json")); return { bytes, ...leanGraphFault(graph, JSON.parse(bytes)) }; } catch (e) { return { fault: e.code || e.message }; }
  }), lean = tried.find((copy) => !copy.fault)?.bytes;
  if (!lean) throw new Error("game-bundles: no lean copy of graph-data.json (neural/dist: " + tried[0].fault + "; static/neural/app: " + tried[1].fault + "); run npm run regenerate:neural");
  mkdirSync(dist, { recursive: true });
  writeFileSync(resolve(dist, "graph-data.json"), lean);
  if (typeof graph.evFrame !== "string" || !Array.isArray(graph.evLam)
    || manifest.variants.some(v => !graph.evLam.includes(v.lossAversion))) {
    throw new Error("game-bundles: emitted opponent frame/lambda selectors missing");
  }
  const version = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;
  // Explicit computation admission, measured on complete learned GI/no-gi
  // cap12 support. These limits do not truncate or change the gameplay horizon.
  // A larger kernel remains unavailable until independently admitted/measured.
  const computation = {
    expansion: { maxStates: 40000, maxBranches: 400000, maxMilliseconds: 10000 },
    solve: { maxStates: 40000, maxBranches: 400000, maxMilliseconds: 15000 },
  };
  const runtimeBuild = { ...expected, version, computation, manifestHash: digest(manifestBytes),
    manifestBytes: manifestBytes.length,
    variants: manifest.variants.map(v => ({ ...v, evFrame: graph.evFrame })) };
  // Immutable URL keeps stale clients from reading another release's manifest.
  // Exact bytes remain identical to the producer's canonical manifest.
  const immutableManifest = resolve(data, "mdp/manifest-" + runtimeBuild.manifestHash + ".json");
  let current; try { current = readFileSync(immutableManifest); } catch (e) { if (e.code !== "ENOENT") throw e; }
  if (!current || !current.equals(manifestBytes)) writeFileSync(immutableManifest, manifestBytes);
  mkdirSync(dist, { recursive: true });
  // every bundle here at es2020, the app's one browser floor (the comment at NG_BUNDLE_TARGET in build.mjs; ES2020, v1.399.3)
  // charset utf8 (v1.401.0, LAB BELT SEARCH): every bundle here is an ES module or a worker, which a browser always decodes as
  // UTF-8, so a "·" ships as itself instead of a \xB7 escape (the same strings, fewer bytes; settings-ui.js already does this).
  const common = { bundle: true, minify: true, charset: "utf8", legalComments: "none", logLevel: "info",
    absWorkingDir: root, treeShaking: true };
  // The solver that worked out a hand behind the table (its host, its worker, its card adapter) is no longer built (v1.429.0): the hand's own
  // sum took its place (hand-odds.src.js), and nothing the app loads asked for them. Its laws live on in the core below, which the plan's
  // study runs, and its sources judge the hand's sum in tests/_hand_odds_harness.mjs.
  const core = await buildGameWorkerCore({root,build,joinSources,common,expected});
  // Serial builds share one caller-owned memory reservation.
  // THE HAND'S WIN CHANCES, asked for beside the graph (hand-odds.src.js): the sum, where the ways out of every finish lead, and the graph
  // file they were read from, by its two hashes (the full file's, the lean copy's); on another graph file the app shows no win chance.
  const ways = handOddsWays(data), law = /^const NG_HAND_ODDS_KNOWLEDGE = \{([^}]*)\};$/m.exec(readFileSync(resolve(root, "neural/build/build.mjs"), "utf8"));
  const given = (law?.[1] || "").split(",").map(k => k.trim()), used = new Set([...readFileSync(resolve(src, "hand-odds.src.js"), "utf8").matchAll(/\bK\.(ngKnowledge\w+)/g)].map(m => m[1]));
  if (!used.size || given.length !== used.size || given.some(k => !used.has(k))) throw new Error("game-bundles: hand-odds uses " + [...used] + ", build.mjs gives " + given);
  await build({ ...common, stdin: { contents: 'export { ngHandOdds } from "./hand-odds.src.js";\nexport const NG_ODDS_WAYS = ' + JSON.stringify(ways.text)
    + ', NG_ODDS_GRAPH = "' + provenance.graphHash + " " + digest(lean) + '";\n', resolveDir: src, sourcefile: "hand-odds.js" },
    target: "es2020", format: "esm", outfile: resolve(dist, "hand-odds.js") });
  await build({ ...common, entryPoints: [resolve(src, "gameplan.src.js")],
    target: "es2020", format: "esm", outfile: resolve(dist, "gameplan.js") });
  const study = await buildStudyBundles({ root, build, common, expected, runtimeBuild, joinSources, computation, core, lean });
  const files = ["hand-odds.js", "gameplan.js", ...study.files, core.file];
  const receipt = { version: 1, sharedCore: { file: core.file, sha256: core.sha256, bytes: core.bytes, sourceKey: core.sourceKey, sourceHashes: core.sourceHashes }, expected, study: study.config, manifestHash: runtimeBuild.manifestHash,
    files: Object.fromEntries(files.map(file => { const bytes = readFileSync(resolve(dist, file));
      return [file, { bytes: bytes.length, sha256: digest(bytes) }]; })) };
  // Local build receipt stays outside the deployable app directory.
  writeFileSync(resolve(root, "neural/build/.tmp/game-bundles.json"), JSON.stringify(receipt, null, 2) + "\n");
  return receipt;
}
