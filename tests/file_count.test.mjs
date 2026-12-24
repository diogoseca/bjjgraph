// scripts/check_file_count.py: both sides of each line, the count itself, and a site that was not looked at. Where it stands in the
// deploys is tests/build_chains.test.mjs's.
// MUTANTS (24 Dec 2026, each red here): either line moved by one; red lets the deploy go on; the warning not said; only the top folder
// counted; nothing counted is fine; no summary.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL("../scripts", import.meta.url));
const python = (code, args = [], env = {}) => spawnSync("python3", ["-B", "-c", `import sys; sys.path.insert(0, ${JSON.stringify(scripts)}); import check_file_count as c\n${code}`, ...args], { encoding: "utf8", env: { ...process.env, ...env } });

test("the lines: a warning from 19,000 files, red from 19,900, and nothing counted is red", () => {
  const said = python("print(c.LIMIT, *map(c.verdict, (1, 18999, 19000, 19899, 19900, 20001, 0)))");
  assert.equal(said.stdout.trim(), "20000 ok ok warning warning red red red", said.stderr);
});

test("the gate itself, with its lines at 3 and 5: every file in every folder counts, red stops the deploy, the summary has the count", () => {
  const dir = mkdtempSync(join(tmpdir(), "file-count-"));
  try {
    const site = join(dir, "public"), summary = join(dir, "summary.md");
    mkdirSync(join(site, "a/b"), { recursive: true });
    for (const [files, status, words] of [[0, 1, "::error"], [2, 0, ""], [3, 0, "::warning"], [4, 0, "::warning"], [5, 1, "::error"]]) {
      for (let k = 0; k < files; k++) writeFileSync(join(site, ["", "a", "a/b"][k % 3], `${k}.html`), "");
      writeFileSync(summary, "");
      const run = python("c.WARN, c.RED = 3, 5\nc.main()", ["--site", site], { GITHUB_STEP_SUMMARY: summary });
      assert.equal(run.status, status, `${files} files: ${run.stdout}${run.stderr}`);
      assert.equal(run.stdout.match(/::\w+/)?.[0] ?? "", words, `${files} files`);
      assert.match(readFileSync(summary, "utf8"), new RegExp(`(^|\\s)${files} files in the built site, of the 20,000`));
    }
  } finally { rmSync(dir, { recursive: true }); }
});
