// IS THE LEAN GRAPH THE FULL ONE? (v1.438.1) The app fetches app/graph-data.json, which says nothing twice; everything else reads the full file.
// The full one is built again from the lean one by the app's own reader (`ngWireStrength`) and compared key by key and node by node. The build of
// the bundles asks this before it binds the two hashes to each other, and scripts/check_lean_graph.mjs asks it of every copy, in CI and at a deploy.
import { ngWireStrength } from "../src/wire-keys.src.js";

/** One text for one value: keys in order, and a number as JavaScript has it (40.0 is 40, -0.0 is 0). */
const text = (v) => v && typeof v === "object"
  ? Array.isArray(v) ? "[" + v.map(text).join(",") + "]"
    : "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + text(v[k])).join(",") + "}"
  : JSON.stringify(v);

/** `{ fault, nodes, pairs }`: the first difference in words, or null; how many nodes were compared and how many pairs the reader made. Takes `lean` over. */
export function leanGraphFault(full, lean) {
  const a = full?.nodes, b = lean?.nodes, no = (fault) => ({ fault, nodes: 0, pairs: 0 });
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length) return no("no nodes to compare");
  if (a.length !== b.length) return no(`${b.length} nodes for ${a.length}`);
  const pairs = ngWireStrength(b); if (!pairs) return no("not one strength is said once");
  for (const k of new Set([...Object.keys(full), ...Object.keys(lean)])) if (k !== "nodes" && text(full[k]) !== text(lean[k])) return no(`"${k}" differs`);
  for (let i = 0; i < a.length; i++) if (text(a[i]) !== text(b[i])) return no(`node ${i}, ${a[i]?.id}, differs`);
  return { fault: null, nodes: a.length, pairs };
}
