// A Cloudflare D1 stand-in over node:sqlite (D1 is SQLite), for the allowance edge's tests (site/allowance-edge.mjs).
// It answers the D1 calls the module makes (prepare/bind/first/run/all/batch, `meta.changes` on run), records every SQL
// statement in `calls`, and can wait `latency` ms before each call so that concurrent requests really interleave, as
// they do against the real store. Statements still run one at a time, as D1 runs them.
//
// `latency` is a live property: a test can fill the store fast, then make it slow (v1.377.0). `end()` stands for the
// platform ending the request: on Workers, work still pending once the response is sent and not handed to
// `context.waitUntil` may be cancelled. After `end()` every statement is refused (counted in `refused`) instead of run, so a
// write nobody kept alive never lands here either, whatever node itself would have let it finish. `latency` may also be a
// function of the statement (only the writes slow), and a statement matching `failing` throws once its wait is over.
import { DatabaseSync } from "node:sqlite";

// The store's own time is not the test's to freeze: tests/allowance_edge.test.mjs freezes `setTimeout` (FLAKE1, its hook), so
// the latency keeps the real timer, taken before any test runs.
const realSetTimeout = setTimeout;

export function fakeD1({ latency = 0 } = {}) {
  const db = new DatabaseSync(":memory:");
  const calls = [];
  const me = { latency, failing: null, refused: 0, ended: false };
  const wait = (sql) => {
    const ms = typeof me.latency === "function" ? me.latency(sql) : me.latency;
    return ms ? new Promise((r) => realSetTimeout(r, ms)) : Promise.resolve();
  };
  // runs AFTER the wait: a statement still on its way when the request ends is refused
  const live = (sql) => {
    if (me.ended) { me.refused++; throw new Error("the request has ended"); }
    if (me.failing?.test(sql)) throw new Error("D1_ERROR: the store failed");
  };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => { calls.push(sql); await wait(sql); live(sql); return db.prepare(sql).get(...args) ?? null; },
    run: async () => { calls.push(sql); await wait(sql); live(sql); const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
    all: async () => { calls.push(sql); await wait(sql); live(sql); return { results: db.prepare(sql).all(...args) }; },
  });
  return Object.assign(me, {
    prepare: (sql) => stmt(sql),
    batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; },
    end: () => { me.ended = true; },
    calls, db,
  });
}
