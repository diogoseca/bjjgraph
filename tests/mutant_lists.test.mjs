// EVERY LIST OF MUTANTS STILL FINDS ITS PLACES (v1.430.10). A row of tests/artifacts/*mutant* breaks the app in one way and asks that one test
// goes red at one claim. Most lists are run by hand, once, when their claim is written; the app moves on, and a row whose text has gone
// breaks nothing: whoever counts on it believes a claim is held that nobody holds. In December 2026, 85 rows in 18 of 33 lists were
// so, and none had said it. (neural_app_mutants.mjs has a test of its own since v1.424.3, for the same reason: 87 of 282.)
//
// Here every list is asked, in seconds and without a browser: a runner by `--places` (tests/artifacts/_places.mjs, _places.py), a list that is
// only data by reading it. A row that does not find exactly one place is named. Mend it to today's code and see it red once at its claim; or
// remove it, with the reason in its list's header (a list that is only data keeps the row, with `retired`: the reason).
//
// WHAT IT DOES NOT SEE: whether the row still turns its test red (that is a run of the list), and a list whose name does not hold "mutant".
// MUTANTS, each red here by name: a row's text gone from the app, or standing there twice; a retired row counted as live; a list of the folder
// that nobody asks; a runner that answers for no row.
//
// MISSING TESTS: what a row found that no test holds any more, seen by running it (green). Whoever writes the test takes its line out.
//   - The corridor of Master the game drawn again behind a closed drawer counts no second visit (`noteLearningViewOpen`'s guard). The journey
//     (path-visit-telemetry.spec.ts) folds the card before it closes the drawer, so nothing is drawn there. Row: path-hidden-render-counted.
//   - The last grade of a session brings its end card on to the screen when it stands below it (`_sessionGraded`'s scroll). The journey's card
//     (practice-page.spec.ts, "finishing at 390") is short enough to need none. Row: B3-no-scroll.
//   - A board that was never played is aimed again while it is paused, when its card changes the free band (`stagedIdle` in updateCamera). The
//     journey (url-arrival.spec.ts, "framed clear of the landing card") sees the right frame without it. Row: suppress-staged-camera-retarget.
import { execFile } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";
import { appBundle } from "./_app_bundle.mjs";
import { once } from "./artifacts/_places.mjs";

const { test, assert } = depsPromised(import.meta.url, { ...SOURCE_DEPS, modules: ["esbuild"] });
const ROOT = resolve(import.meta.dirname, ".."), LISTS = join(ROOT, "tests/artifacts"), source = (f) => readFileSync(join(ROOT, f), "utf8");

// a runner, and how many rows it has at least (a list that lost its rows is not a list whose rows are all right)
const RUNNERS = {
  "article_sections_mutants.mjs": 250, "belt_row_mutants.mjs": 20, "deeper_plan_mutants.mjs": 25, "intro_core_mutants.mjs": 70, "intro_draw_mutants.mjs": 100,
  "intro_journey_mutants.mjs": 60, "ladder_p1_mutants.mjs": 20, "question_off_screen_mutants.mjs": 6, "reading_browse_mutant.mjs": 1, "roll_motions_mutants.mjs": 28,
  "settings_layout_mutants.mjs": 28, "short_phone_mutants.mjs": 5, "video_viewer_mutants.mjs": 12, "escape_clips_mutants.py": 8, "no_names_prose_mutants.py": 40,
  "video_cards_mutants.py": 10, "video_theater_mutants.py": 28,
};
// only data: [file, from, to] of each row that is not retired
const DATA = ["automatic_role_reader_mutant.json", "dual_node_role_url_mutants.json", "ladder_p1_fix_mutants.json", "sidebar_delta_mutants.json", "sidebar_keyboard_mutants.json",
  "sidebar_path_mutants.json", "sidebar_r3_mutants.json", "tab_title_mutants.json", "title_ci_mutants.json"];
// asked elsewhere, or not to be asked, each with its reason
const NAMED = {
  "neural_app_mutants.mjs": "tests/neural_app_mutants.test.mjs asks it",
  "video_viewer_mutants.json": "the rows of video_viewer_mutants.mjs", "video_theater_mutants.json": "the rows of video_theater_mutants.py",
  "ladder_p1_mutants.json": "the record of one run (4 November 2026)", "ladder_p1_mutants.md": "the same record in words", "sidebar_mutants.md": "a record in words",
  "escape_clips_mutants.json": "the record of one run",
  "no_names_mutants.py": "changes a built page and asserts each text when it runs; the unit suites have no built site",
};

/** the rows of a list that is only data, whatever it calls its two texts */
const rowsOf = (text) => [JSON.parse(text)].flat().filter((r) => (r.name || r.id) && !r.retired).map((r) => [r.name || r.id, r.file, r.from ?? r.a ?? r.before, r.to ?? r.b ?? r.after]);
const ask = (rows, read = source) => rows.flatMap(([name, file, from, to]) => { try { once(read(file), from, to); return []; } catch (e) { return [`${name}: ${e.message}`]; } });

/** what a runner says of its rows: { rows, said: [[name, why]…] } */
const answerOf = (list, dir) => new Promise((done, fail) => execFile(list.endsWith(".py") ? "python3" : process.execPath, [...(list.endsWith(".py") ? ["-B"] : []), join(LISTS, list), "--places", dir],
  { cwd: ROOT, maxBuffer: 1 << 26 }, (error, out, err) => error ? fail(new Error(`${list} --places: ${err.slice(-600) || error.message}`)) : done(JSON.parse(out))));

test("every row of every runner finds the one place it changes", async () => {
  const { js, css, late } = appBundle(), dir = mkdtempSync(join(tmpdir(), "mutant-lists-")), said = [];
  try {
    for (const [name, text] of Object.entries({ "neural.js": js, "neural.css": css, ...late })) writeFileSync(join(dir, name), text);
    const lists = Object.entries(RUNNERS), answers = {};
    // (four at a time: they only read)
    await Promise.all([0, 1, 2, 3].map(async (k) => { for (let i = k; i < lists.length; i += 4) answers[lists[i][0]] = await answerOf(lists[i][0], dir); }));
    for (const [list, least] of lists) {
      assert.ok(answers[list].rows >= least, `${list} answers for ${answers[list].rows} rows, and had at least ${least}`);
      said.push(...answers[list].said.map(([row, why]) => `${list} ${row}: ${why}`));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(said, [], `${said.length} rows change nothing any more, or more than they say`);
});

test("every live row of the lists that are only data finds the one place it changes", () => {
  let rows = 0; const said = [];
  for (const list of DATA) { const live = rowsOf(source("tests/artifacts/" + list)); rows += live.length; said.push(...ask(live).map((s) => `${list} ${s}`)); }
  // the three rows of the presentation list that change a component; its others change a built page, and assert each text when they run
  const parts = [...source("tests/artifacts/_presentation_mutants.sh").matchAll(/python3 - (source\/\S+) <<'(MUTM\d+)'\n[^\n]*\n[^\n]*\nold='(.*)'\n/g)].map(([, file, name, from]) => [name, file, from, from + " "]);
  assert.equal(parts.length, 3, "the presentation list's component rows were read");
  said.push(...ask(parts).map((s) => `_presentation_mutants.sh ${s}`));
  assert.ok(rows >= 30, `the lists were read (${rows} live rows)`);
  assert.deepEqual(said, []);
});

test("no list of mutants stands in the folder that is not asked", () => {
  const asked = new Set([...Object.keys(RUNNERS), ...DATA, ...Object.keys(NAMED), "_presentation_mutants.sh"]), there = readdirSync(LISTS).filter((f) => /mutant/i.test(f));
  assert.deepEqual(there.filter((f) => !asked.has(f)), [], "add it above: a runner answers --places, a list that is only data is read, anything else gives its reason");
  assert.deepEqual([...asked].filter((f) => !there.includes(f)), [], "named above, and gone from the folder");
});

test("a row is named when its text is gone or stands twice, and a retired one is not asked", () => {
  const app = () => "one(a);two(b);two(b)";
  assert.deepEqual(ask([["there", "f", "one(a)", "x"]], app), []);
  assert.deepEqual(ask([["gone", "f", "three(c)", "x"], ["twice", "f", "two(b)", "x"], ["idle", "f", "one(a)", "one(a)"]], app),
    ["gone: stands at 0 places: three(c)", "twice: stands at 2 places: two(b)", "idle: changes nothing: one(a)"]);
  const text = JSON.stringify([{ _note: "words" }, { name: "live", file: "f", a: "1", b: "2" }, { name: "old", file: "f", a: "3", b: "4", retired: "its claim is gone" }]);
  assert.deepEqual(rowsOf(text), [["live", "f", "1", "2"]]);
});
