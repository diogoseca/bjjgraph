// A Cloudflare D1 stand-in over node:sqlite (D1 is SQLite), for the allowance edge's tests (site/allowance-edge.mjs).
// It answers the D1 calls the module makes (prepare/bind/first/run/all/batch, `meta.changes` on run), records every SQL
// statement in `calls`, and can wait `latency` ms before each call so that concurrent requests really interleave, as
// they do against the real store. Statements still run one at a time, as D1 runs them.
import { DatabaseSync } from "node:sqlite";

// The store's own time is not the test's to freeze: tests/allowance_edge.test.mjs freezes `setTimeout` (FLAKE1, its hook), so
// the latency keeps the real timer, taken before any test runs.
const realSetTimeout = setTimeout;

export function fakeD1({ latency = 0 } = {}) {
  const db = new DatabaseSync(":memory:");
  const calls = [];
  const wait = () => (latency ? new Promise((r) => realSetTimeout(r, latency)) : Promise.resolve());
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => { calls.push(sql); await wait(); return db.prepare(sql).get(...args) ?? null; },
    run: async () => { calls.push(sql); await wait(); const r = db.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
    all: async () => { calls.push(sql); await wait(); return { results: db.prepare(sql).all(...args) }; },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; }, calls, db };
}
