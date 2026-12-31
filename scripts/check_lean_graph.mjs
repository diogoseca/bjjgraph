#!/usr/bin/env node
// THE LEAN GRAPH IS THE FULL ONE (v1.438.1). `node scripts/check_lean_graph.mjs` reads what regenerate_neural_data.py wrote (the served source tree and
// neural/dist, from which the app's folder is filled); `--built` reads source/public, what a deploy serves. For every copy of app/graph-data.json the
// full graph-data.json beside it is built again and compared node by node (neural/build/lean-graph.mjs). RED when a copy is missing, is older than the
// full file, differs in one value, or says nothing once. The app asks for the lean file first, so a wrong one is a wrong map for everybody.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { leanGraphFault } from "../neural/build/lean-graph.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), built = process.argv.includes("--built");
const data = built ? "source/public/static/neural/" : "source/quartz/static/neural/", full = data + "graph-data.json";
const copies = [data + "app/graph-data.json", ...(built ? [] : ["neural/dist/graph-data.json"])], faults = [], sizes = [];
const read = (path) => { try { const text = readFileSync(resolve(root, path), "utf8"); return { text, json: JSON.parse(text) }; } catch (e) { faults.push(`${path}: ${e.code === "ENOENT" ? "MISSING" : e.message}`); return null; } };
const whole = read(full); let nodes = 0, pairs = 0;
for (const path of copies) {
  const lean = read(path); if (!lean || !whole) continue;
  const said = leanGraphFault(whole.json, lean.json);
  if (said.fault) faults.push(`${path}: ${said.fault}, against ${full}. It is made from that file by npm run regenerate:neural, never by hand`);
  else ({ nodes, pairs } = said), sizes.push(lean.text.length);
}
if (faults.length || sizes.length !== copies.length) { console.error("✗ the lean graph is not the full one:\n  - " + faults.join("\n  - ")); process.exit(1); }
console.log(`✓ ${copies.length} ${copies.length === 1 ? "copy" : "copies"} of the lean graph, and the full one comes back from ${copies.length === 1 ? "it" : "each"}: ${nodes} nodes compared, ${pairs} pairs made again, ${whole.text.length - sizes[0]} characters less`);
