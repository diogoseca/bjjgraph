// Deployment gate: execute authored/undated fixtures against the real transformer and
// Head, then inspect actual served output. No browser navigation or harness stubs.
// Covers publication provenance and OG/JSON-LD agreement; not first observed CDN deployment.
// The corpus guard (scripts/check_publication_dates.py, its header has the whole rule) holds the two
// dates by two rules. Publication: UTC days, span and largest day share, which catch a checkout
// stamp that millisecond cardinality passes. Modification (v1.425.0): EVERY page prints the date Git
// gives for its own source at HEAD, which catches lastmod's dormant build-clock fallback on one page
// as on all, and passes a release that honestly changes every page in one day; a day-share floor
// cannot do either. It reads the whole history: both deploys, e2e-full's shards and its generated
// job check out with fetch-depth 0, and a shallow checkout is red by name, never skipped.
import { test, expect } from "@playwright/test";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const requireFromSource = createRequire(path.join(ROOT, "source/package.json"));
const matter = requireFromSource("gray-matter");

test("@curated publication provenance survives clones and worktrees in the real renderer", () => {
  const output = execFileSync(
    process.execPath,
    ["--test", "tests/published_time.test.mjs", "tests/git_date_maps.test.mjs"],
    {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 30_000,
    },
  );
  expect(output).toMatch(/# pass [1-9]\d*/);
  expect(output).toContain("# fail 0");
});

test("@curated served publication metadata matches authored or followed Git evidence", async ({
  request,
}) => {
  // THE ORACLE NEEDS THE WHOLE HISTORY (v1.198.2). On a shallow repository `--follow` stops at the
  // boundary and "expects" the boundary's date, so the failure read as the BUILD being wrong. That
  // is what PR #217 shard 3/4 showed until Playwright's own PR-event base fetch was switched off
  // (`captureGitInfo` in e2e/playwright.config.ts). Name the precondition before comparing dates.
  expect(
    execFileSync("git", ["rev-parse", "--is-shallow-repository"], { cwd: ROOT, encoding: "utf8" }).trim(),
    "the --follow oracle runs on complete history (shallow here = a depth-limited fetch after checkout; see captureGitInfo in e2e/playwright.config.ts)",
  ).toBe("false");
  const pages = [
    ["Positions/Mount/Top", "Positions/Mount/Top"],
    ["Principles", "Principles"],
    // Refactor sentinel: first-add says 2026-02-09; --follow reaches 2025-06-15.
    ["Transitions/100-percent-Sweep", "Transitions/100% Sweep"],
    // D-459 / plan:248,681: live sibling has no publishDate/date; --follow reaches 2025-06-15 (22 commits).
    [
      "Submissions/Anaconda-Choke/from-Anaconda-Control/Attacker",
      "Submissions/Anaconda Choke/from Anaconda Control/Attacker",
    ],
    [
      "Transitions/Mount-to-Armbar/Attacker",
      "Transitions/Mount to Armbar/Attacker",
    ],
  ];
  for (const [route, source] of pages) {
    const { data } = matter(
      fs.readFileSync(path.join(ROOT, "content", `${source}.md`), "utf8"),
    );
    const authored = data.publishDate ?? data.date;
    const followedHistory =
      authored === undefined
        ? execFileSync(
            "git",
            ["log", "--follow", "--format=%aI", "--", `content/${source}.md`],
            {
              cwd: ROOT,
              encoding: "utf8",
            },
          )
        : undefined;
    const oldest =
      authored === undefined
        ? followedHistory!.trim().split("\n").at(-1)
        : authored;
    const expected = oldest ? new Date(oldest).toISOString() : undefined;
    // Each page is independent; synchronous Git probes can outlive the server's
    // idle keep-alive window between requests. Do not retain those connections.
    const response = await request.get(`/${route}.html`, {
      headers: { Connection: "close" },
    });
    expect(response.ok(), route).toBeTruthy();
    const html = await response.text();
    const publication = html.match(
      /<meta property="article:published_time" content="([^"]+)"/,
    );
    const publicationTags =
      html.match(/<meta property="article:published_time"/g) ?? [];
    expect(publicationTags.length, `${route}: publication tag count`).toBe(
      expected === undefined ? 0 : 1,
    );
    if (
      publication?.[1] !== expected ||
      process.env.PUBLICATION_GIT_DIAGNOSTIC === "1"
    ) {
      // The manual job logs every sample. Normal gates capture mismatches only.
      // Keep the independent --follow oracle and exact date equality intact.
      const inspectGit = (args: string[]) => {
        const result = spawnSync("git", args, {
          cwd: ROOT,
          encoding: "utf8",
          timeout: 10_000,
        });
        return {
          args,
          status: result.status,
          stdout: result.stdout,
          stderr: result.stderr,
          error: result.error?.message,
        };
      };
      const gitPathEnvironment = (key: "GIT_DIR" | "GIT_WORK_TREE") => {
        const value = process.env[key];
        if (value === undefined) return { present: false };
        const relative = path.relative(ROOT, path.resolve(ROOT, value));
        const outside =
          relative === ".." ||
          relative.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relative);
        // Never dump environment values or external paths into an artifact.
        return {
          present: true,
          path: outside ? "<outside-checkout>" : relative || ".",
        };
      };
      const evidence = {
        route,
        source,
        authored: authored ?? null,
        followedHistory: followedHistory ?? null,
        oldest,
        expected,
        received: publication?.[1],
        gitEnvironment: {
          GIT_DIR: gitPathEnvironment("GIT_DIR"),
          GIT_WORK_TREE: gitPathEnvironment("GIT_WORK_TREE"),
        },
        git: [
          inspectGit(["--version"]),
          inspectGit([
            "rev-parse",
            "--show-toplevel",
            "--is-shallow-repository",
            "HEAD",
          ]),
          inspectGit(["show", "-s", "--format=%H %P %aI %cI", "HEAD"]),
          inspectGit(["status", "--porcelain", "--", `content/${source}.md`]),
          // Replay the oracle's exact original command, including its format.
          inspectGit([
            "log",
            "--follow",
            "--format=%aI",
            "--",
            `content/${source}.md`,
          ]),
          inspectGit([
            "log",
            "--follow",
            "--format=%H %aI %P",
            "--",
            `content/${source}.md`,
          ]),
          inspectGit([
            "-c",
            "core.commitGraph=false",
            "log",
            "--follow",
            "--format=%H %aI %P",
            "--",
            `content/${source}.md`,
          ]),
          inspectGit(["replace", "-l"]),
          inspectGit([
            "config",
            "--show-origin",
            "--get-regexp",
            "^(core\\.(commitgraph|ignorecase)|diff\\.(renames|renamelimit)|log\\.follow)$",
          ]),
        ],
      };
      // CI uploads test-results; body-only attachments live in the HTML report.
      const evidencePath = test
        .info()
        .outputPath(
          `publication-git-evidence-${source.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`,
        );
      fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
      fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2), "utf8");
      console.log("PUBLICATION_GIT_EVIDENCE " + JSON.stringify(evidence));
      await test.info().attach("publication-git-evidence", {
        contentType: "application/json",
        path: evidencePath,
      });
    }
    expect(publication?.[1], `${route}: publication`).toBe(expected);
    const modified = html.match(
      /<meta property="article:modified_time" content="([^"]+)"/,
    );
    expect(modified?.[1], `${route}: modification retained`).toMatch(
      /^\d{4}-\d{2}-\d{2}T/,
    );
    const schemas = [
      ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),
    ]
      .map((match) => JSON.parse(match[1]))
      .filter((schema) =>
        ["WebPage", "Article", "CollectionPage"].includes(schema["@type"]),
      );
    expect(schemas.length, `${route}: enriched entities`).toBeGreaterThan(0);
    for (const schema of schemas) {
      expect(schema.datePublished, route).toBe(expected);
      expect(schema.dateModified, route).toBe(modified?.[1]);
    }
  }
});

test("@curated publication AND modification dates retain corpus-wide temporal spread", () => {
  // This scans the entire emit, including HTML parsing, rather than sampled metadata.
  // The shared-host control exceeded 120s; bound it without mistaking timeout for a red assertion.
  test.setTimeout(360_000);
  const result = spawnSync("python3", ["scripts/check_publication_dates.py"], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 300_000,
  });
  // Preserve the real failure text: an opaque subprocess error is not a red assertion.
  expect(result.error, result.error?.message).toBeUndefined();
  expect(result.status, result.stdout + result.stderr).toBe(0);
  expect(result.stdout).toContain(
    "PASS published coverage and spread, every modified date its source's own, OG/JSON-LD agreement",
  );
  // "No mismatch" counts only beside how many pages were compared: 6,038 and 6,035 at v1.425.0.
  for (const field of ["article:modified_time", "dateModified"])
    expect(
      Number(result.stdout.match(new RegExp(`${field} (\\d+) pages compared, 0 mismatches`))?.[1]),
      `${field}: pages compared with Git`,
    ).toBeGreaterThanOrEqual(6000);
});
