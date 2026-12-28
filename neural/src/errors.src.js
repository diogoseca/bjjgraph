// A FAILURE ON A VISITOR'S DEVICE IS TOLD (v1.435.0). Until now it reached nobody. This file is fetched only once something has failed:
// two listeners in the bundle's entry (neural/build/build.mjs, `__ngFailed`) ask for it and hand it what they heard, and the entry hands
// it a start that broke as well, which its own catch would otherwise keep to itself. The event: `neural_error_raised`, docs/SEO.md.
//
// WHAT IS TOLD: the error's kind (its name) and the place, one line of the stack as the browser writes it: function, file with its
// version, line, column. `track` adds what every event of ours carries.
// WHAT IS NEVER TOLD: THE MESSAGE. A failed JSON.parse quotes the text it could not read, and that may be the name of a list or a note.
// Chromium writes the message into the stack too, so it is taken out before a line is looked for; Firefox and Safari do not. A name that
// is itself written like a place of ours goes out with it (tests/errors.test.mjs plants four).
// WHOSE FAILURES: the first line that names a file is where it failed. It must be a file of the app, on the live site or its preview:
// one pattern on that address, so an extension, a player, the sign-in library, a copy of this site elsewhere and a developer's own
// server all fall away together. No browser under remote control either.
// NOT TOLD: a file or an answer that did not arrive (offline, or the page was left): the browsers' words for it ("import" and
// "Importing" both), and an abort. A fault of ours whose own words hold "fetch" or "import" falls away with them.
const OURS = /[/.]bjjgraph\.(org|pages\.dev)\/static\/neural\/app\//, AWAY = /fetch|mport|Load failed|NetworkE|AbortE/;
const told = new Set();
/** `v` is an ErrorEvent, a PromiseRejectionEvent or `{ error }`; `track` is the app's own (it asks nothing of its `this`). */
export function ngTellError(v, track) {
  try {
    const e = v.error || v.reason, at = /\S.*:\/\/.*/.exec(e.stack.replace(e.message, ""))[0];
    if (navigator.webdriver || told.size > 4 || told.has(at) || !OURS.test(at) || AWAY.test(e)) return;
    told.add(at);
    track("neural_error_raised", { kind: e.name, at });
  } catch { /* nothing to read (a word thrown, another site's "Script error."): and a listener for failures must not be one */ }
}
