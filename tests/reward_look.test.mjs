// A LOOK AT THE REWARD NOTICE COMES THROUGH e2e/dsl.ts (v1.424.3). The notice leaves by itself after 4.8 s of wall clock, so a test that asks
// whether its ✕ is there and then presses it can find it gone on a busy machine: 26 places in 19 specs did. `heldReward` stops the timer in the
// turn that sees it (harness-reward.spec.ts holds that, in a browser); this refuses a journey that looks for itself.
// MUTANT: any of those places put back as it was ......... red here, with its file and line.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";

const E2E = resolve(import.meta.dirname, "../e2e");
// Two looks of its own. The branch feat-opening-shell (v1.425.0) mends both; whoever merges it takes the name out of here. A file named
// here that has no look of its own any more is red below, so the line cannot outlive its reason.
const NOT_YET = new Set(["journeys/article-sections.spec.ts"]);

test("no journey looks for the reward notice's ✕ by itself before pressing it", () => {
  let asked = 0; const found = [], left = new Set();
  for (const dir of ["journeys", "gen", "screens"]) for (const name of readdirSync(join(E2E, dir)).filter((f) => f.endsWith(".ts"))) {
    const file = `${dir}/${name}`;
    readFileSync(join(E2E, file), "utf8").split("\n").forEach((line, i) => {
      if (/heldReward\(|dismissReward\(/.test(line)) asked++;
      const look = /\[data-reward-close\]["']\)\.isVisible\(\)|document\.querySelector\(["']\[data-reward-close\]["']\).*getBoundingClientRect\(\)/.test(line);
      if (look) NOT_YET.has(file) ? left.add(file) : found.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(found, [], "use j.dismissReward(), or heldReward(page) before a press of the spec's own (e2e/dsl.ts)");
  assert.deepEqual([...NOT_YET].filter((f) => !left.has(f)), [], "mended: take these names out of NOT_YET");
  assert.ok(asked >= 30, `the journeys that ask it were read (${asked})`);
});
