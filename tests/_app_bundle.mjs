// The app's eager bundle and stylesheet, as the browser is served them, built for a unit test in a folder of their own.
//
// ci-validate never builds the app: the whole build needs the emitted game mechanics (`regenerate:mdp`), which the PR gate does
// not make. neural.js and neural.css do not: only the game bundles read them, so this runs the REAL neural/build/build.mjs, copied
// beside a stand-in for `game-bundles.mjs` that writes those bundles' names empty. Nothing under the repo is written.
// The bytes are the shipped ones: both files' hashes equal tests/artifacts/build_fingerprint.json's rows (read at v1.423.0).
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const GAME = ["hand-odds.js", "gameplan.js"];

export function appBundle() {
  const dir = mkdtempSync(join(tmpdir(), "app-bundle-"));
  try {
    mkdirSync(join(dir, "neural/build"), { recursive: true });
    cpSync(join(ROOT, "neural/build/build.mjs"), join(dir, "neural/build/build.mjs"));
    writeFileSync(join(dir, "neural/build/game-bundles.mjs"), `import { writeFileSync } from "node:fs"; import { join } from "node:path";
export async function buildGameBundles({ root }) { for (const f of ${JSON.stringify(GAME)}) writeFileSync(join(root, "neural/dist", f), ""); }\n`);
    symlinkSync(join(ROOT, "neural/src"), join(dir, "neural/src"));
    symlinkSync(join(ROOT, "source"), join(dir, "source"));
    cpSync(join(ROOT, "package.json"), join(dir, "package.json"));
    const run = spawnSync(process.execPath, [join(dir, "neural/build/build.mjs")], { encoding: "utf8" });
    if (run.status !== 0) throw new Error("the app bundle did not build:\n" + run.stderr);
    const read = (name) => readFileSync(join(dir, "neural/dist", name), "utf8");
    return { js: read("neural.js"), css: read("neural.css"), late: Object.fromEntries(["edge-line.js", "reader.js", "corridor.js", "settings-ui.js", "intro.js", "intro-film.js", "opening.js", "place-view.js", "figures.js", "errors.js", "reading.css"].map((name) => [name, read(name)])) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
