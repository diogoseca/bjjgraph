// THE MONTHLY ALLOWANCE OF NEW PAGES, HELD AT THE EDGE (v1.335.0). functions/_middleware.js wraps
// the site's own middleware in it: `onRequest = withAllowance(withRedirects(table))`, so it sees
// every request first and `next()` is site/agent-response.mjs exactly as before. It stays ONE
// function (not a Pages middleware array) so tests/redirect_fallback_bundle.test.mjs still calls
// the bundled entry the way Pages does (and, with the hold on, proves this module is wired there).
//
// OFF UNLESS `METER_HOLD` IS "on". Off, `allowance` returns `context.next()` itself: the same
// Response object the site serves today, with no store read, no subrequest and no log line
// (tests/allowance_edge.test.mjs proves all three). Turning it on is a Pages variable.
//
// THE APP NO LONGER TELLS IT WHO IS READING (v1.418.0): `X-Bjj-Free`, `X-Bjj-Device` and the token below were
// sent by the reader from v1.410.0 to v1.417.x only, and it does not read `X-Bjj-Allowance`. SO NEVER SWITCH THE HOLD ON
// WITH THIS APP: a signed-in reader, and a page whose questions are answered, would be held as any visitor's.
//
// ON, for a GET of a Positions, Transitions or Submissions article that the site serves as HTML,
// one verdict per response:
//   · A PREFETCH is never counted and never served: a request whose `Sec-Purpose`, `Purpose` or
//     `X-Purpose` says prefetch, prerender or preview, or whose `X-Moz` says prefetch, gets 503
//     with `no-store`, so the browser loads the page for real if the reader opens it.
//   · FREE (served whole, counted nowhere) when the app says so on its own fetch: the page's
//     questions are answered, it was reached by a move in a roll, or the device opened it already
//     this month (`X-Bjj-Free`). A navigation carries no such header, and one that claims to be a
//     navigation is never read for it. A CLAIM IS BOUNDED (WALL2, v1.410.0): it is admitted into its
//     connection's free list for the month, at most METER_VISITOR_LIMIT × METER_FREE_FACTOR pages, by
//     ONE conditional insert as the count is; a page already in the list is free again and spends
//     nothing; past that the claim is not read and the page is judged as if none was made. A claim
//     with no address or no store is judged as if none was made too.
//   · A VERIFIED search crawler gets the whole article: its address must fall in the ranges its
//     engine publishes, or (engines without published ranges) pass a reverse and forward DNS
//     check of at most three names. A user-agent alone verifies nothing. Ranges that cannot be
//     fetched in time fail open (whole); a DNS check that fails or times out is a PERSON.
//   · SIGNED IN (the app's fetch carries the reader's token): the database decides
//     (supabase/allowance_v1.sql, `open_page`), counted on the account. 401 and 403 mean "not
//     signed in" (the visitor's count follows); a 400 with SQLSTATE 22023 means "not a counted
//     page" (served whole, counted nowhere); anything else, an error or no answer in 800 ms, and the
//     request is judged as a plain visit (A TOKEN NEVER BUYS MORE THAN A PLAIN VISIT), its reason noted.
//   · SIGNED OUT: the device's own count, when the app sends it (`X-Bjj-Device: used=N`, which can
//     only ever restrict), then the network's: distinct new pages per network per UTC month,
//     limit METER_VISITOR_LIMIT × METER_NET_FACTOR, admitted by ONE conditional insert, so the
//     limit holds exactly under concurrency. The network is the address (IPv4) or its /64 (IPv6),
//     stored only as an HMAC with a random salt minted per month; a new month drops every EARLIER
//     month's table and salt (never the current one, never a later one), so last month's codes can
//     be linked to nothing. The address itself is never stored and never logged.
// Past the allowance the article is HELD BACK: the body, its headings, the contents list (it sits
// outside the article) and the structured data are withheld; the response keeps the page's head
// minus every structured-data block but the organisation and the breadcrumb, the title, the
// article's opening paragraph and a short panel. An embedded video is never charged for. The head's existing search description is kept
// as today, by design: search results already show it. The inline graph slice (with the page's
// flashcards) is dropped, and so is the page's alternate-format link. Every script outside the article
// stays, so the app boots on a held page, shows the wall in its reader and reports it (WALLEV1,
// v1.404.0: `neural_wall_shown`, surface "page", through the analytics postscript.js installs when
// the build has a key; tests/allowance_edge.test.mjs pins the scripts on real pages). It is never cached
// (`private, no-store`). A whole response stays reusable by this browser for five minutes
// (`private, max-age=300`). Every metered response says what was decided in `X-Bjj-Allowance`,
// which the app follows. While the hold is on, every article carries the paywalled-content markup
// the search engines document (`isAccessibleForFree: false`, `hasPart` → `.bjj-metered`).
//
// CACHING. Every metered answer is `private`, and site/agent-response.mjs keeps the CDN at
// no-store, so a per-reader answer never reaches another reader. `Vary` carries only `accept`:
// that is safe ONLY while both hold, so never make a whole page `public`. scripts/
// check_headers_cache.py reads `functions/` only, so it does not see these values; they differ
// from `_headers`'s page tier on purpose (a per-reader answer must be private), and only while on.
//
// FAIL OPEN, every case: a store that cannot be read or written in 300 ms (a bound, not an abort), ranges
// that cannot be fetched, a request dated before the
// store's newest month, a page whose article or table of contents cannot be read: the page is
// served whole, the header says `state=unknown` with its `reason`, and the reason is counted per
// UTC day in the store's `meter_daily` (no identifiers).
//
// A database that fails or does not answer in 800 ms is not a fail-open: the request is judged as a
// plain visit (the device's count and the connection's), and the call is ended at the bound (WALLFIX).
// LIMIT: ending it stops the edge waiting, not the database, so a call the database committed just
// before the bound has charged the account, and the request is then counted on the connection too:
// rarely, one page charged twice (nothing cheap prevents it: the rule needs the connection's count).
//
// A SLOW STORE STILL COUNTS THE PAGE (v1.377.0). The verdict waits for the store at most 300 ms;
// past that the page is served whole at once, and the count already on its way is handed to the
// platform (`context.waitUntil`), so it still lands after the response has gone. Without that the
// runtime may cancel it once the response is sent. It is the SAME count, never a second one: the
// store's single conditional insert (a late one skips the verdict's read). So a page is counted once
// whichever way the answer comes, and never past the limit. Only a timeout defers a count; an error
// ends it. A late count that fails is
// logged (its reason only: no address, no page) and noted as `late-count-failed`; the reader has
// the page already and never sees it. Notes stay best effort (bounded at 300 ms), so on a slow store
// `meter_daily` can undercount them; the log line is the complete record.
//
// THE NUMBERS are named Pages variables with defaults: a visitor's 30 new pages a month
// (METER_VISITOR_LIMIT), a factor of 3 for a connection (METER_NET_FACTOR), so a connection of
// signed-out visitors is held at 90, and a factor for a connection's free claims (METER_FREE_FACTOR,
// WALL2; its default of 10, a free list of 300 pages a month, stands only until the owner rules on
// it). A value that is not whole digits is the default.

export const METER_DEFAULTS = Object.freeze({ visitorLimit: 30, netFactor: 3, freeFactor: 10 });
const ARTICLE_PAGE = /^\/(Positions|Transitions|Submissions)\/.+/;
// a role in ANY case: the site publishes some role pages in lower case beside their capitalised twins
const ROLE = /\/(Top|Bottom|Attacker|Defender)$/i;
/** The place a page belongs to: its address without its role. One place, one count. */
export const siteOf = (path) => path.replace(ROLE, "");
const FREE_CLAIMS = new Set(["answered", "landing", "opened"]);
const STORE_MS = 300;
const ACCOUNT_MS = 800;           // the verdict waits this long for the database; past it the call is ended (WALLFIX)
const RANGES_MS = 1500;
const DNS_MS = 800;
const DNS_NAMES = 3;
const DNS_MEMO = 512;
const WHOLE_CACHE = "private, max-age=300";
const WALL_CACHE = "private, no-store";

// ── numbers ─────────────────────────────────────────────────────────────────────────────────
const digits = (v, d) => (/^\d+$/.test(String(v ?? "").trim()) ? Number(String(v).trim()) : d);
export function meterNumbers(env) {
  const visitorLimit = digits(env.METER_VISITOR_LIMIT, METER_DEFAULTS.visitorLimit);
  const netFactor = Math.max(1, digits(env.METER_NET_FACTOR, METER_DEFAULTS.netFactor));
  const freeFactor = digits(env.METER_FREE_FACTOR, METER_DEFAULTS.freeFactor);
  return { visitorLimit, netFactor, networkLimit: visitorLimit * netFactor, freeFactor, freeLimit: visitorLimit * freeFactor };
}

// ── prefetches ──────────────────────────────────────────────────────────────────────────────
/** True for a speculative load: Sec-Purpose / Purpose / X-Purpose naming prefetch, prerender or preview, or X-Moz: prefetch. */
export function isPrefetch(headers) {
  const purpose = ["sec-purpose", "purpose", "x-purpose"].map((h) => headers.get(h) || "").join(" ").toLowerCase();
  return /\b(prefetch|prerender|preview)\b/.test(purpose) || /\bprefetch\b/i.test(headers.get("x-moz") || "");
}

// ── addresses ───────────────────────────────────────────────────────────────────────────────
function v6Groups(ip) {
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  if (ip.includes("::") ? h.length + t.length > 7 : h.length !== 8) return null;
  const g = [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  return g.every((x) => /^[0-9a-f]{1,4}$/.test(x)) ? g.map((x) => parseInt(x, 16)) : null;
}
const v4Num = (ip) => {
  const p = ip.split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null;
  return p.reduce((n, x) => n * 256n + BigInt(x), 0n);
};
const v6Num = (ip) => { const g = v6Groups(ip); return g && g.reduce((n, x) => n * 65536n + BigInt(x), 0n); };
/** The network a count is kept for: the IPv4 address, or the IPv6 /64. Null when unreadable. */
export function networkOf(ip) {
  if (!ip) return null;
  if (ip.includes(":")) { const g = v6Groups(ip); return g && g.slice(0, 4).map((x) => x.toString(16)).join(":") + "::/64"; }
  return v4Num(ip) == null ? null : ip;
}
/** Is `ip` inside `cidr` (IPv4 or IPv6)? */
export function inCidr(ip, cidr) {
  const [base, bitsText] = cidr.split("/");
  const v6 = base.includes(":");
  if (v6 !== ip.includes(":")) return false;
  const size = v6 ? 128n : 32n, bits = BigInt(bitsText ?? size);
  const a = v6 ? v6Num(ip) : v4Num(ip), b = v6 ? v6Num(base) : v4Num(base);
  if (a == null || b == null || bits < 0n || bits > size) return false;
  const shift = size - bits;
  return a >> shift === b >> shift;
}

// ── crawlers ────────────────────────────────────────────────────────────────────────────────
// Each engine: the user-agent token that CLAIMS it, then how the claim is VERIFIED. Range files
// are the engines' own published lists for their search crawlers; `dns` is the host suffixes a
// reverse lookup must end in.
export const CRAWLERS = [
  { name: "google", ua: /Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google/i,
    ranges: ["https://developers.google.com/static/search/apis/ipranges/googlebot.json",
      "https://developers.google.com/static/search/apis/ipranges/special-crawlers.json"] },
  { name: "bing", ua: /bingbot|BingPreview|msnbot/i, ranges: ["https://www.bing.com/toolbox/bingbot.json"] },
  { name: "apple", ua: /Applebot/i, dns: [".applebot.apple.com"] },
  { name: "yandex", ua: /YandexBot|YandexImages/i, dns: [".yandex.ru", ".yandex.net", ".yandex.com"] },
];
const rangeMemo = new Map(); // url -> { at, prefixes }: the engines' public lists, per isolate
async function prefixesFrom(url, fetcher) {
  const hit = rangeMemo.get(url);
  if (hit && Date.now() - hit.at < 36e5) return hit.prefixes;
  const res = await fetcher(url, { cf: { cacheTtl: 86400, cacheEverything: true }, signal: AbortSignal.timeout(RANGES_MS) });
  if (!res.ok) throw new Error("ranges " + res.status);
  const json = await res.json();
  const prefixes = (json.prefixes || []).map((p) => p.ipv4Prefix || p.ipv6Prefix).filter(Boolean);
  if (!prefixes.length) throw new Error("ranges empty");
  rangeMemo.set(url, { at: Date.now(), prefixes });
  return prefixes;
}
// Verdicts of the DNS check, per isolate: bounded, oldest first out, for a day. The key is the
// address, held in memory only and only for a request claiming an engine checked this way.
const dnsMemo = new Map(); // ip -> { at, host }
async function dohJson(name, type, fetcher) {
  const res = await fetcher("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(name) + "&type=" + type,
    { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(DNS_MS) });
  if (!res.ok) throw new Error("dns " + res.status);
  return (await res.json()).Answer || [];
}
function reverseName(ip) {
  if (!ip.includes(":")) return ip.split(".").reverse().join(".") + ".in-addr.arpa";
  const g = v6Groups(ip);
  return g.map((x) => x.toString(16).padStart(4, "0")).join("").split("").reverse().join(".") + ".ip6.arpa";
}
async function verifiedByDns(ip, suffixes, fetcher) {
  const hit = dnsMemo.get(ip);
  let host = hit && Date.now() - hit.at < 864e5 ? hit.host : undefined;
  if (host === undefined) {
    // at most DNS_NAMES names, and only those with the engine's own suffix are looked up forward
    const ptr = (await dohJson(reverseName(ip), "PTR", fetcher)).map((a) => String(a.data).replace(/\.$/, "").toLowerCase())
      .filter((name) => suffixes.some((s) => name.endsWith(s))).slice(0, DNS_NAMES);
    host = null;
    for (const name of ptr) {
      const back = (await dohJson(name, ip.includes(":") ? "AAAA" : "A", fetcher)).map((a) => String(a.data));
      if (back.some((x) => (ip.includes(":") ? v6Num(x) === v6Num(ip) : x === ip))) { host = name; break; }
    }
    if (dnsMemo.size >= DNS_MEMO) dnsMemo.delete(dnsMemo.keys().next().value);
    dnsMemo.set(ip, { at: Date.now(), host });
  }
  return !!host;
}
/** "verified" | "refused" | "unknown" (published ranges could not be read: fail open) | null (no crawler claimed). */
export async function crawlerCheck(ua, ip, fetcher = fetch) {
  const engine = CRAWLERS.find((c) => c.ua.test(ua || ""));
  if (!engine) return null;
  if (!ip) return "refused";
  if (engine.ranges) {
    try {
      for (const url of engine.ranges) if ((await prefixesFrom(url, fetcher)).some((c) => inCidr(ip, c))) return "verified";
      return "refused";
    } catch {
      return "unknown";
    }
  }
  try {
    return (await verifiedByDns(ip, engine.dns, fetcher)) ? "verified" : "refused";
  } catch {
    return "refused";   // a DNS check that fails or times out verifies nothing: a person
  }
}

// ── the network count (D1) ──────────────────────────────────────────────────────────────────
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hmac(keyHex, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(keyHex), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
const monthOf = (now) => now.toISOString().slice(0, 7);
const dayOf = (now) => now.toISOString().slice(0, 10);
const renewsOf = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
const tableOf = (month) => "reads_" + month.replace("-", "");   // reads_YYYYMM, from a validated month only
const freeOf = (month) => "free_" + month.replace("-", "");     // free_YYYYMM, a connection's free claims (WALL2), the same way
const tallyOf = (month) => "tally_" + month.replace("-", "");   // tally_YYYYMM, each connection's number of free claims, kept by free_'s trigger
const late = (reason) => Object.assign(new Error(reason), { reason });
const salts = new WeakMap(); // the store -> Map(month -> salt), per isolate: a salt is only ever used for its own month
async function monthSalt(db, month) {
  const known = salts.get(db)?.get(month);
  if (known) return known;
  await db.prepare("CREATE TABLE IF NOT EXISTS salts (month TEXT PRIMARY KEY, salt TEXT NOT NULL)").run();
  // A request dated before the newest month the store knows (a late request across midnight) mints
  // and deletes nothing: it fails open.
  const newest = (await db.prepare("SELECT MAX(month) AS m FROM salts").first())?.m;
  if (newest && newest > month) throw late("store-late-month");
  const table = tableOf(month);
  const tables = [
    db.prepare(`CREATE TABLE IF NOT EXISTS ${table} (net TEXT NOT NULL, page TEXT NOT NULL, PRIMARY KEY (net, page)) WITHOUT ROWID`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ${freeOf(month)} (net TEXT NOT NULL, page TEXT NOT NULL, PRIMARY KEY (net, page)) WITHOUT ROWID`),
    // the list's tally, kept in the very statement that admits a claim (a trigger), so the bound reads one row, never the list
    db.prepare(`CREATE TABLE IF NOT EXISTS ${tallyOf(month)} (net TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID`),
    db.prepare(`CREATE TRIGGER IF NOT EXISTS ${freeOf(month)}_n AFTER INSERT ON ${freeOf(month)} BEGIN INSERT INTO ${tallyOf(month)} (net, n) VALUES (NEW.net, 1) ON CONFLICT (net) DO UPDATE SET n = n + 1; END`),
    db.prepare("CREATE TABLE IF NOT EXISTS meter_daily (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what)) WITHOUT ROWID"),
  ];
  let row = await db.prepare("SELECT salt FROM salts WHERE month = ?").bind(month).first();
  if (!row) {
    // The month's first request: mint its salt, then DROP every EARLIER month's table and salt, so no
    // earlier code can be linked again. Never the current month, never a later one. One table per
    // month: a DROP, never a delete of every row. The daily notes keep two months.
    // The mint asks AGAIN, in the same statement, that no later month exists: a slow request (its
    // count kept alive past the response) can resume after the next month's first request has rolled
    // over, and must then mint nothing and create nothing (store-late-month). So the month's table
    // is created only once its salt is confirmed.
    await db.prepare("INSERT OR IGNORE INTO salts (month, salt) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM salts WHERE month > ?1)")
      .bind(month, hex(crypto.getRandomValues(new Uint8Array(32)))).run();
    row = await db.prepare("SELECT salt FROM salts WHERE month = ?").bind(month).first();
    if (!row) throw late("store-late-month");
    // the free lists and their tallies go with the counts (WALL2): every EARLIER month's, never the current one or a later one
    // (a list's trigger goes with its table)
    const old = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND (name GLOB 'reads_[0-9][0-9][0-9][0-9][0-9][0-9]' AND name < ?1 OR name GLOB 'free_[0-9][0-9][0-9][0-9][0-9][0-9]' AND name < ?2 OR name GLOB 'tally_[0-9][0-9][0-9][0-9][0-9][0-9]' AND name < ?3)")
      .bind(table, freeOf(month), tallyOf(month)).all();
    const named = { reads: tableOf, free: freeOf, tally: tallyOf };
    const drops = (old.results || []).map((r) => /^(reads|free|tally)_(\d{4})(\d{2})$/.exec(r.name)).filter(Boolean)
      .map(([, kind, y, m]) => db.prepare(`DROP TABLE IF EXISTS ${named[kind](y + "-" + m)}`));
    const [y, m] = month.split("-").map(Number);
    const keepFrom = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    await db.batch([...tables, ...drops, db.prepare("DELETE FROM salts WHERE month < ?").bind(month),
      db.prepare("DELETE FROM meter_daily WHERE day < ?").bind(keepFrom)]);
  } else {
    // A salt found here can still be dropped by a rollover before the next statement; a count that
    // then lands writes one row under a salt the store no longer holds (linked to nothing) in a
    // table the next month's first request drops.
    await db.batch(tables);
  }
  salts.set(db, new Map([[month, row.salt]]));
  return row.salt;
}
// `wanted` is asked once the insert is done: a count that is late (its reader served already) skips
// the verdict's read, which nobody would use. `held` (a hold, the device's or the account's): nothing is inserted, and the
// page is served whole only when the connection counted its place already this month (-> "counted", with no count: one key
// read, whatever the connection holds; nothing reads a count on a page served whole), else -> null (v1.410.3).
export async function countNetwork(db, now, network, site, limit, wanted = () => true, held = false) {
  const month = monthOf(now), table = tableOf(month);
  const salt = await monthSalt(db, month);
  const net = (await hmac(salt, "net|" + network)).slice(0, 32);
  const page = (await hmac(salt, "page|" + site)).slice(0, 16);
  if (held) {
    if (!wanted()) return null;
    return (await db.prepare(`SELECT 1 AS x FROM ${table} WHERE net = ?1 AND page = ?2`).bind(net, page).first()) ? { state: "counted" } : null;
  }
  // ONE statement admits a new page only while the network is under its limit: concurrent requests
  // are serialised by the store, so the limit holds exactly.
  const ins = await db.prepare(`INSERT OR IGNORE INTO ${table} (net, page) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM ${table} WHERE net = ?1) < ?3`)
    .bind(net, page, limit).run();
  const added = Number(ins?.meta?.changes ?? 0) > 0;
  if (!wanted()) return null;
  const r = await db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(page = ?2), 0) AS seen FROM ${table} WHERE net = ?1`).bind(net, page).first();
  const used = Number(r?.n) || 0;
  if (added) return { state: "open", used };
  if (Number(r?.seen) > 0) return { state: "counted", used };
  return { state: "over", used };
}
// A FREE CLAIM, BOUNDED (WALL2): admitted into the connection's free list for the month while the list holds fewer than
// `limit` pages. -> true (free) | false (the list is full: judged as if unclaimed) | null (late: nobody reads it). The page is
// coded as the count codes it, so last month's list links to nothing either. WHAT A CLAIM COSTS never grows with the list:
// a listed page is one primary-key read and no write; a new one, that read and ONE conditional insert whose condition reads
// one row, the connection's tally (concurrent claims are serialised by the store, so the bound holds exactly); one refused
// (a full list, or the same page admitted meanwhile by another request) reads its key once more.
export async function claimFree(db, now, network, site, limit, wanted = () => true) {
  const month = monthOf(now), table = freeOf(month);
  const salt = await monthSalt(db, month);
  const net = (await hmac(salt, "net|" + network)).slice(0, 32);
  const page = (await hmac(salt, "page|" + site)).slice(0, 16);
  const listed = async () => !!(await db.prepare(`SELECT 1 AS x FROM ${table} WHERE net = ?1 AND page = ?2`).bind(net, page).first());
  if (await listed()) return true;
  const ins = await db.prepare(`INSERT OR IGNORE INTO ${table} (net, page) SELECT ?1, ?2 WHERE coalesce((SELECT n FROM ${tallyOf(month)} WHERE net = ?1), 0) < ?3`)
    .bind(net, page, limit).run();
  if (Number(ins?.meta?.changes ?? 0) > 0) return true;
  if (!wanted()) return null;
  return listed();
}
// A fail-open's reason, counted per UTC day: no address, no page, no account. Best effort and
// bounded like the count itself: a note that cannot be written in time is dropped.
async function note(env, now, reason) {
  if (!env.METER_DB) return;
  const db = env.METER_DB;
  try {
    await within(STORE_MS, Promise.resolve().then(() => db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS meter_daily (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what)) WITHOUT ROWID"),
      db.prepare("INSERT INTO meter_daily (day, what, n) VALUES (?, ?, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1").bind(dayOf(now), reason),
    ])), "note-timeout");
  } catch { /* a note is never worth an error */ }
}
// A late count that did not land (A SLOW STORE OR DATABASE): logged with its reason only, never an address or a
// page, and noted. It resolves, never throws: the reader has the page already.
function lateCountFailed(env, now, e) {
  console.warn("[allowance] a late count did not land: " + (e?.reason || String(e?.message || e).slice(0, 160)));
  return note(env, now, "late-count-failed");
}

// ── the account count (Supabase) ────────────────────────────────────────────────────────────
// -> a verdict, or { signedOut }, or { notCounted }, or throws { reason } (the request then judged as a plain visit, noted).
// `signal` ends the call: the caller ends it at the account's bound.
async function countAccount(env, token, path, fetcher, signal) {
  let res;
  try {
    res = await fetcher(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/open_page", {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ page: path }),
      signal,
    });
  } catch (e) {
    throw late(e?.name === "TimeoutError" || e?.name === "AbortError" ? "account-timeout" : "account-unreachable");
  }
  if (res.status === 401 || res.status === 403) return { signedOut: true };
  if (res.status === 400) {
    const body = await res.json().catch(() => null);
    if (body?.code === "22023") return { notCounted: true };
  }
  if (!res.ok) throw late("account-" + res.status);
  const v = await res.json().catch(() => null);
  // A VERDICT IS ONLY WHAT open_page WRITES (supabase/allowance_v1.sql): one of its three states, `used` a whole number,
  // `limit` a whole number or null (no limit), and an "over" always with a limit. Anything else cannot be judged (v1.410.3).
  const whole = (n) => Number.isInteger(n) && n >= 0;
  if (!v || !["open", "counted", "over"].includes(v.state)) throw late("account-answer");
  if (!whole(v.used) || !(v.limit === null || whole(v.limit)) || (v.state === "over" && v.limit === null)) throw late("account-answer");
  return { state: v.state, used: v.used, limit: v.limit ?? "none" };
}
const within = (ms, p, reason) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(late(reason)), ms))]);

// ── the page ────────────────────────────────────────────────────────────────────────────────
const PAYWALL = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","isAccessibleForFree":false,"hasPart":{"@type":"WebPageElement","isAccessibleForFree":false,"cssSelector":".bjj-metered"}}</script>';
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ARTICLE = /<article\b([^>]*)>([\s\S]*?)<\/article>/g;
const LD = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
const KEPT_LD = /^\s*\{"@context":"https:\/\/schema\.org","@type":"(Organization|BreadcrumbList)"/;
// An embedded video is never charged for.
const FILM = /<section\b[^>]*\bid="film-study"[^>]*>/;
const videoList = (json) => {
  try {
    const v = JSON.parse(json);
    return v?.["@type"] === "ItemList" && Array.isArray(v.itemListElement) && v.itemListElement.length > 0 && v.itemListElement.every((x) => x?.["@type"] === "VideoObject");
  } catch { return false; }
};
const MD_LINK = /<link\b[^>]*type="text\/markdown"[^>]*>/gi;
// the page's inline graph slice carries its flashcards (questions and answers); nothing the app boots from reads it
const PAGE_DATA = /<script\b[^>]*\bid="page-graph-data"[^>]*>[\s\S]*?<\/script>/g;

/** [innerStart, innerEnd, outerEnd] of the element whose opening tag starts at `at`, or null. */
function elementAt(html, at) {
  const name = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(at))?.[1];
  if (!name) return null;
  const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, "gi");
  tags.lastIndex = at;
  let depth = 0, inner = -1, m;
  while ((m = tags.exec(html))) {
    if (m[1]) { if (--depth === 0) return [inner, m.index, tags.lastIndex]; }
    else if (!m[0].endsWith("/>") && ++depth === 1) inner = tags.lastIndex;
  }
  return null;
}
/** Marks the one article for the paywall markup; null when the page has no single article. */
function markArticle(html) {
  const found = [...html.matchAll(ARTICLE)];
  if (found.length !== 1 || !html.includes("</head>")) return null;
  const [all, attrs, inner] = found[0];
  const tag = /\bclass="/.test(attrs) ? "<article" + attrs.replace(/\bclass="/, 'class="bjj-metered ') + ">" : '<article class="bjj-metered"' + attrs + ">";
  return { html: html.replace("</head>", () => PAYWALL + "</head>"), tag, all, inner };
}
// WALLEV1 (v1.404.0): the wall carries the count it was decided on, `data-allowance-used` and `data-allowance-limit`, whole
// numbers only, because the app reports the wall it shows (neural_wall_shown, surface "page": neural/src/reader.src.js
// `wallSeen`) and a page cannot read its own navigation's `X-Bjj-Allowance`. The same two numbers that header already says.
const count = (name, v) => (/^\d+$/.test(String(v ?? "")) ? ` data-allowance-${name}="${v}"` : "");
// WALL2 (v1.405.0): the self-host line at the foot of the wall, the same line the app's wall ends with (neural/src/meter.src.js
// `NG_WALL_HOST`, which this module cannot import: tests/meter.test.mjs 9 pins the two equal). A plain link, in a new tab.
export const WALL_HOST = { href: "https://github.com/diogoseca/bjjgraph", text: "Or host your own copy of this site" };
const HOST_LINE = `<p class="ng-wall-host"><a href="${WALL_HOST.href}" target="_blank" rel="noopener" data-wall-host="">${esc(WALL_HOST.text)}</a></p>`;
function wallFor(inner, renews, verdict, film = "") {
  const lead = [...inner.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/g)].map((m) => m[0])
    .find((p) => p.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().length >= 80);
  const [y, m, d] = renews.split("-").map(Number);
  return (lead || "") + film + '<section class="bjj-allowance-wall" data-allowance-wall=""' + count("used", verdict.used) + count("limit", verdict.limit) + ">" +
    "<p>This page is part of this month's free pages.</p>" +
    `<p>New pages open again on ${d} ${esc(MONTHS[m - 1])} ${y}. Pages you've opened stay open, and so does every page whose questions are answered.</p>` +
    HOST_LINE + "</section>";
}
/** The held page, or null when it cannot be held safely (then it is served whole: fail open). */
function holdPage(marked, renews, verdict) {
  // every structured-data block but the organisation's and the breadcrumb repeats the article
  let html = marked.html.replace(LD, (block, json) => (KEPT_LD.test(json) || json.includes('"isAccessibleForFree":false') || videoList(json) ? block : ""));
  html = html.replace(MD_LINK, "").replace(PAGE_DATA, "");
  // the table of contents sits OUTSIDE the article and lists every heading of it: empty it
  const toc = html.search(/<[a-zA-Z][a-zA-Z0-9-]*\b[^>]*\bid="toc-content"[^>]*>/);
  if (toc >= 0) {
    const at = elementAt(html, toc);
    if (!at) return null;
    html = html.slice(0, at[0]) + html.slice(at[1]);
  } else if (/\bclass="[^"]*\btoc\b/.test(html)) {
    return null;   // a table of contents this code cannot find the body of
  }
  if (html.split(marked.all).length !== 2) return null;
  const inner = marked.inner, at = inner.search(FILM), span = at < 0 ? null : elementAt(inner, at);
  if (at >= 0 && !span) return null;
  const film = span ? inner.slice(at, span[2]) : "", rest = span ? inner.slice(0, at) + inner.slice(span[2]) : inner;
  return html.replace(marked.all, () => marked.tag + wallFor(rest, renews, verdict, film) + "</article>");
}

async function respond(res, verdict, renews, wall) {
  const html = await res.text();
  const marked = markArticle(html);
  const headers = new Headers(res.headers);
  for (const h of ["content-length", "content-encoding", "etag", "last-modified"]) headers.delete(h);
  let body = html, held = false, reason = verdict.reason;
  if (marked) {
    const heldHtml = wall && holdPage(marked, renews, verdict);
    if (heldHtml) { body = heldHtml; held = true; }
    else body = marked.html.replace(marked.all, () => marked.tag + marked.inner + "</article>");   // function replacement: an article may hold `$&`
  }
  if (wall && !held) reason = "no-single-article";
  const state = wall && !held ? "unknown" : verdict.state;
  headers.set("Cache-Control", held ? WALL_CACHE : WHOLE_CACHE);
  if (held && headers.has("link")) {
    const links = headers.get("link").split(/,(?=\s*<)/).filter((l) => !/type="text\/markdown"/.test(l)).map((l) => l.trim());
    links.length ? headers.set("link", links.join(", ")) : headers.delete("link");
  }
  // `used` only when the verdict has a count (v1.410.3: a hold's counted place has none, and is never said to be 0)
  headers.set("X-Bjj-Allowance", [`state=${state}`, `scope=${verdict.scope}`, ...(verdict.used != null ? [`used=${verdict.used}`] : []),
    `limit=${verdict.limit ?? "none"}`, `renews=${renews}`, ...(reason ? [`reason=${reason}`] : [])].join("; "));
  return { response: new Response(body, { status: res.status, statusText: res.statusText, headers }), reason: reason || null };
}

/** The middleware. `deps` exists for tests: { fetch, now }. */
export function makeAllowance(deps = {}) {
  return async function allowance(context) {
    const { request, env = {} } = context;
    if (env.METER_HOLD !== "on" || request.method !== "GET") return context.next();
    let path;
    try { path = decodeURIComponent(new URL(request.url).pathname).replace(/\.html$/, "").replace(/\/$/, ""); } catch { return context.next(); }
    if (!ARTICLE_PAGE.test(path)) return context.next();

    const fetcher = deps.fetch || fetch, now = deps.now ? deps.now() : new Date();
    const res = await context.next();
    // only an article that exists and is served as HTML (a Markdown answer is never counted)
    if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return res;
    if (isPrefetch(request.headers)) {
      await res.body?.cancel();
      const headers = new Headers(res.headers);
      for (const h of ["content-length", "content-encoding", "etag", "last-modified", "content-type"]) headers.delete(h);
      headers.set("Cache-Control", "no-store");
      return new Response(null, { status: 503, statusText: "Prefetch not served", headers });
    }

    const renews = renewsOf(now), site = siteOf(path);
    const numbers = meterNumbers(env);
    const ip = request.headers.get("CF-Connecting-IP");
    const navigation = request.headers.get("sec-fetch-mode") === "navigate";
    const later = (p) => (typeof context.waitUntil === "function" ? context.waitUntil(p) : p);
    const send = async (v) => {
      const out = await respond(res, v, renews, v.state === "over");
      if (out.reason) await later(note(env, now, out.reason));
      return out.response;
    };

    const crawler = await crawlerCheck(request.headers.get("user-agent"), ip, fetcher);
    if (crawler === "verified") return send({ state: "free", scope: "crawler" });
    if (crawler === "unknown") return send({ state: "unknown", scope: "crawler", reason: "ranges-unreachable" });

    const network = networkOf(ip);
    // A FREE CLAIM, BOUNDED (WALL2): one insert into the connection's free list, raced against the store's bound like the
    // count (late, the same insert is kept alive past the response). A full list reads on, as if no claim was made, and the
    // device's count never judges a page the app claims is free.
    const claim = !navigation && (request.headers.get("x-bjj-free") || "").trim(), claimed = FREE_CLAIMS.has(claim);
    if (claimed && network && env.METER_DB) {
      let served = false;
      const claiming = claimFree(env.METER_DB, now, network, site, numbers.freeLimit, () => !served);
      try {
        if (await within(STORE_MS, claiming, "store-timeout")) return send({ state: "free", scope: "device" });
      } catch (e) {
        if (e.reason === "store-timeout") { served = true; later(claiming.catch((f) => lateCountFailed(env, now, f))); }
        return send({ state: "unknown", scope: "device", reason: e.reason || "store-error" });
      }
    }

    const token = !navigation && (request.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i)?.[1];
    // A HOLD (the account's or the device's) never holds a place the connection has counted already this month (WALL2 round 2):
    // with a token the account still judges first and is charged as before; only a page it would hold asks the connection's
    // count, which then inserts nothing. With no address or no store the account's verdict stands.
    // A TOKEN NEVER BUYS MORE THAN A PLAIN VISIT (WALLFIX): an account that cannot be judged (an answer that is not a verdict,
    // 401, 403 or 22023; any error; no answer within its bound) leaves the request to the device's count and the connection's,
    // exactly as a plain visit, its reason noted. The call is ended there, never kept for a late answer (its LIMIT: the header).
    let hold = null;
    if (token) {
      if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) await later(note(env, now, "account-config"));
      else {
        // ONE call to the database, raced against the bound
        const ask = new AbortController(), asking = countAccount(env, token, path, fetcher, ask.signal);
        let v = null;
        try { v = await within(ACCOUNT_MS, asking, "account-timeout"); } catch (e) {
          ask.abort(); asking.catch(() => {});
          await later(note(env, now, e.reason || "account-error"));
        }
        if (v?.notCounted) return send({ state: "free", scope: "account", reason: "not-a-counted-page" });
        if (v && !v.signedOut) {
          if (v.state !== "over" || !network || !env.METER_DB) return send({ ...v, scope: "account" });
          hold = { ...v, scope: "account" };
        }
      }
    }

    // The device's count (the app's own word, never on a navigation, never with a claim) can only hold a page back, and never
    // one whose place the connection has counted already this month: that one is served whole first.
    const device = !navigation && !claimed && (request.headers.get("x-bjj-device") || "").match(/(?:^|;)\s*used=(\d+)/)?.[1];
    const deviceOver = device != null && Number(device) >= numbers.visitorLimit;
    const overDevice = { state: "over", scope: "device", used: Number(device), limit: numbers.visitorLimit };
    if (deviceOver && (!network || !env.METER_DB)) return send(overDevice);
    hold = hold || (deviceOver ? overDevice : null);

    if (!network) return send({ state: "unknown", scope: "network", reason: "no-address" });
    if (!env.METER_DB) return send({ state: "unknown", scope: "network", reason: "store-missing" });
    // ONE count, raced against the bound. Late, the same count is kept alive past the response (A SLOW
    // STORE OR DATABASE), and it skips the verdict's read. A store that fails or is slow holds nobody: whole, its reason noted.
    let served = false;
    const counting = countNetwork(env.METER_DB, now, network, site, numbers.networkLimit, () => !served, !!hold);
    try {
      const v = await within(STORE_MS, counting, "store-timeout");
      if (!v) return send(hold);
      return send({ ...v, scope: "network", limit: numbers.networkLimit });
    } catch (e) {
      if (e.reason === "store-timeout") { served = true; later(counting.catch((f) => lateCountFailed(env, now, f))); }
      return send({ state: "unknown", scope: "network", reason: e.reason || "store-error" });
    }
  };
}
export const allowance = makeAllowance();
/** Wraps a Pages handler: the allowance first, then `inner` with the ORIGINAL context. Off, the
 *  response is inner's own object, untouched. */
export function withAllowance(inner, deps) {
  const mw = deps ? makeAllowance(deps) : allowance;
  return (context) => mw({ ...context, next: () => inner(context) });
}
