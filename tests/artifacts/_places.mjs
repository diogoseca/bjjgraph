// `node <a list of mutants> --places [folder of a built bundle]`: the list asks each of its rows for the one place it changes, and runs
// nothing. tests/mutant_lists.test.mjs asks every list so. What a list needs only to RUN (a scratch folder, a private config, the served
// files) it asks for after this, so that the question can be put to it without any of them. (Its Python twin: _places.py.)
export const PLACES = process.argv[2] === "--places", BUNDLE = process.argv[3];

/** the text with `from` changed at its one place; throws when there is none, or more than one, or nothing changes */
export function once(text, from, to = "") {
  const n = text.split(from).length - 1;
  if (n !== 1) throw Error(`stands at ${n} places: ${from}`);
  if (from === to) throw Error(`changes nothing: ${from}`);
  return text.replace(from, () => to);
}
/** rows: [name, a function that throws when the row does not find its place]. Says it as JSON, and ends the process. */
export function answer(rows) {
  const said = [];
  for (const [name, find] of rows) try { find(); } catch (e) { said.push([name, e.message]); }
  console.log(JSON.stringify({ rows: rows.length, said }));
  process.exit(0);
}
