// PLAYWRIGHT EMPTIES THE LIST OF PAUSES A POLL IS GIVEN (`pollAgainstDeadline` takes from it with pop() and shift(), 1.61.1). A list with a name,
// shared by several polls, holds its pauses for the first of them and nothing after: every later poll of that process then waits a full second
// between two looks, with nothing red. So v1.424.7 made six tests of restart-notice.spec.ts 2 s slower where it meant to make them 11 s faster.
// Here: every `intervals:` of the browser suite is written out where it is used, or made anew by a call.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const E2E = resolve(dirname(fileURLToPath(import.meta.url)), "../e2e");
const FRESH = /^(\[|[\w$.]+\()/;   // a list of its own, a copy ([...X]) or what a call returns
const lists = (text) => [...text.replace(/\/\/.*$/gm, "").matchAll(/\bintervals\s*:\s*([^\s,}][^,}\n]*)/g)].map((m) => m[1]);

test("no poll of the browser suite is given a shared list of pauses: Playwright empties it", () => {
  const files = readdirSync(E2E, { recursive: true }).filter((f) => f.endsWith(".ts"));
  let seen = 0; const shared = [];
  for (const f of files) for (const l of lists(readFileSync(join(E2E, f), "utf8"))) { seen++; if (!FRESH.test(l)) shared.push(`${f}: intervals: ${l}`); }
  assert.ok(seen >= 8, `the scan reads the suite: ${seen} lists in ${files.length} files`);
  assert.deepEqual(shared, []);
  assert.deepEqual(lists("poll(f, { intervals: PUMPED, message: 1 }); poll(f, { intervals: [50, 100] }); poll(f, { intervals: pumped() })").map((l) => FRESH.test(l)), [false, true, true]);
});
