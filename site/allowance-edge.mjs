// THE MONTHLY ALLOWANCE OF NEW PAGES, HELD AT THE EDGE (v1.325.0). functions/_middleware.js wraps
// the site's own middleware in it: `onRequest = withAllowance(withRedirects(table))`, so it sees
// every request first and `next()` is site/agent-response.mjs exactly as before. It stays ONE
// function (not a Pages middleware array) so tests/redirect_fallback_bundle.test.mjs still calls
// the bundled entry the way Pages does.
//
// OFF UNLESS `METER_HOLD` IS "on". Off, `allowance` returns `context.next()` itself: the same
// Response object the site serves today, with no store read, no subrequest and no log line
// (tests/allowance_edge.test.mjs proves all three). Turning it on is a Pages variable, the
// owner's word.
//
// ON, for a GET of a Positions, Transitions or Submissions article, one verdict per response:
//   · FREE (served whole, counted nowhere) when the app says so on its own fetch: the page's
//     questions are answered, it was reached by a move in a roll, or the device opened it already
//     this month (`X-Bjj-Free`). A navigation carries no such header, and one that claims to be a
//     navigation is never read for it.
//   · A VERIFIED search crawler gets the whole article: its address must fall in the ranges its
//     engine publishes, or (other engines) pass a reverse and forward DNS check. A user-agent
//     alone verifies nothing.
//   · SIGNED IN (the app's fetch carries the reader's token): the database decides
//     (supabase/allowance_v1.sql, `open_page`), counted on the account.
//   · SIGNED OUT: the device's own count, when the app sends it (`X-Bjj-Device: used=N`, which can
//     only ever restrict), then the network's: distinct new pages per network per UTC month,
//     limit METER_VISITOR_LIMIT × METER_NET_FACTOR. The network is the address (IPv4) or its /64
//     (IPv6), stored only as an HMAC with a random salt minted per month and dropped with that
//     month, so last month's codes can be linked to nothing. The address itself is never stored
//     and never logged.
// Past the allowance the article is HELD BACK: the response carries the page's head (minus the
// structured data that repeats the article: FAQ and step lists), the title, the article's
// opening paragraph and a short panel; it is never cached (`private, no-store`). A whole
// response stays reusable by this browser for five minutes (`private, max-age=300`). Every
// metered response says what was decided in `X-Bjj-Allowance`, which the app follows. While the
// hold is on, every article carries the paywalled-content markup the search engines document
// (`isAccessibleForFree: false`, `hasPart` → `.bjj-metered`).
//
// FAIL OPEN, every case: a store that cannot be read or written in time, a database that does
// not answer, ranges that cannot be fetched, a page whose article cannot be found exactly once:
// the page is served whole, and the header says `state=unknown` where nothing was decided.
//
// THE NUMBERS are named Pages variables with the owner's defaults (U240 a, U242 b): a visitor's
// 30 new pages a month (METER_VISITOR_LIMIT) and a factor of 3 for a connection
// (METER_NET_FACTOR), so a connection of signed-out visitors is held at 90.
import { prefersMarkdown } from "./agent-response.mjs";

export const METER_DEFAULTS = Object.freeze({ visitorLimit: 30, netFactor: 3 });
const ARTICLE_PAGE = /^\/(Positions|Transitions|Submissions)\/.+/;
const ROLE = /\/(Top|Bottom|Attacker|Defender)$/i;
const FREE_CLAIMS = new Set(["answered", "landing", "opened"]);
const STORE_MS = 300;
const ACCOUNT_MS = 800;
const WHOLE_CACHE = "private, max-age=300";
const WALL_CACHE = "private, no-store";

// ── numbers ─────────────────────────────────────────────────────────────────────────────────
const whole = (v, d) => (Number.isInteger(Number(v)) && Number(v) >= 0 && v !== "" && v != null ? Number(v) : d);
export function meterNumbers(env) {
  const visitorLimit = whole(env.METER_VISITOR_LIMIT, METER_DEFAULTS.visitorLimit);
  const netFactor = Math.max(1, whole(env.METER_NET_FACTOR, METER_DEFAULTS.netFactor));
  return { visitorLimit, netFactor, networkLimit: visitorLimit * netFactor };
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
// are the engines' own published lists; `dns` is the host suffixes a reverse lookup must end in.
export const CRAWLERS = [
  { name: "google", ua: /Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google/i,
    ranges: ["https://developers.google.com/static/search/apis/ipranges/googlebot.json",
      "https://developers.google.com/static/search/apis/ipranges/special-crawlers.json",
      "https://developers.google.com/static/search/apis/ipranges/user-triggered-fetchers-google.json"] },
  { name: "bing", ua: /bingbot|BingPreview|msnbot/i, ranges: ["https://www.bing.com/toolbox/bingbot.json"] },
  { name: "apple", ua: /Applebot/i, dns: [".applebot.apple.com"] },
  { name: "yandex", ua: /YandexBot|YandexImages/i, dns: [".yandex.ru", ".yandex.net", ".yandex.com"] },
];
const rangeMemo = new Map(); // url -> { at, prefixes }
async function prefixesFrom(url, fetcher) {
  const hit = rangeMemo.get(url);
  if (hit && Date.now() - hit.at < 36e5) return hit.prefixes;
  const res = await fetcher(url, { cf: { cacheTtl: 86400, cacheEverything: true } });
  if (!res.ok) throw new Error("ranges " + res.status);
  const json = await res.json();
  const prefixes = (json.prefixes || []).map((p) => p.ipv4Prefix || p.ipv6Prefix).filter(Boolean);
  if (!prefixes.length) throw new Error("ranges empty");
  rangeMemo.set(url, { at: Date.now(), prefixes });
  return prefixes;
}
const dnsMemo = new Map(); // ip -> { at, host }
async function dohJson(name, type, fetcher) {
  const res = await fetcher("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(name) + "&type=" + type,
    { headers: { accept: "application/dns-json" } });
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
    const ptr = (await dohJson(reverseName(ip), "PTR", fetcher)).map((a) => String(a.data).replace(/\.$/, "").toLowerCase());
    host = null;
    for (const name of ptr) {
      const back = (await dohJson(name, ip.includes(":") ? "AAAA" : "A", fetcher)).map((a) => String(a.data));
      if (back.some((x) => (ip.includes(":") ? v6Num(x) === v6Num(ip) : x === ip))) { host = name; break; }
    }
    dnsMemo.set(ip, { at: Date.now(), host });
  }
  return !!host && suffixes.some((s) => host.endsWith(s));
}
/** "verified" | "refused" | "unknown" (could not check: fail open) | null (no crawler claimed). */
export async function crawlerCheck(ua, ip, fetcher = fetch) {
  const engine = CRAWLERS.find((c) => c.ua.test(ua || ""));
  if (!engine) return null;
  if (!ip) return "refused";
  try {
    if (engine.ranges) {
      for (const url of engine.ranges) if ((await prefixesFrom(url, fetcher)).some((c) => inCidr(ip, c))) return "verified";
      return "refused";
    }
    return (await verifiedByDns(ip, engine.dns, fetcher)) ? "verified" : "refused";
  } catch {
    return "unknown";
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
const renewsOf = (now) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
const tableOf = (month) => "reads_" + month.replace("-", "");   // reads_YYYYMM, from a validated month only
const ready = new WeakMap(); // the store -> { month, salt }, per isolate (keyed on the store, so a new binding starts over)
async function monthSalt(db, month) {
  const known = ready.get(db);
  if (known && known.month === month) return known.salt;
  const table = tableOf(month);
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS salts (month TEXT PRIMARY KEY, salt TEXT NOT NULL)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS ${table} (net TEXT NOT NULL, page TEXT NOT NULL, PRIMARY KEY (net, page)) WITHOUT ROWID`),
  ]);
  let row = await db.prepare("SELECT salt FROM salts WHERE month = ?").bind(month).first();
  if (!row) {
    // The month's first request: mint its salt, then DROP every earlier month's table and salt,
    // so no earlier code can be linked again, by anyone. One table per month: a DROP, never a
    // delete of every row.
    await db.prepare("INSERT OR IGNORE INTO salts (month, salt) VALUES (?, ?)")
      .bind(month, hex(crypto.getRandomValues(new Uint8Array(32)))).run();
    const old = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'reads_[0-9][0-9][0-9][0-9][0-9][0-9]' AND name <> ?")
      .bind(table).all();
    const drops = (old.results || []).map((r) => db.prepare(`DROP TABLE IF EXISTS ${tableOf(r.name.slice(6, 10) + "-" + r.name.slice(10))}`));
    await db.batch([...drops, db.prepare("DELETE FROM salts WHERE month <> ?").bind(month)]);
    row = await db.prepare("SELECT salt FROM salts WHERE month = ?").bind(month).first();
  }
  ready.set(db, { month, salt: row.salt });
  return row.salt;
}
export async function countNetwork(db, now, network, site, limit) {
  const month = monthOf(now), table = tableOf(month);
  const salt = await monthSalt(db, month);
  const net = (await hmac(salt, "net|" + network)).slice(0, 32);
  const page = (await hmac(salt, "page|" + site)).slice(0, 16);
  const r = await db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(page = ?), 0) AS seen FROM ${table} WHERE net = ?`).bind(page, net).first();
  const used = Number(r?.n) || 0;
  if (Number(r?.seen) > 0) return { state: "counted", used };
  if (used >= limit) return { state: "over", used };
  await db.prepare(`INSERT OR IGNORE INTO ${table} (net, page) VALUES (?, ?)`).bind(net, page).run();
  return { state: "open", used: used + 1 };
}

// ── the account count (Supabase) ────────────────────────────────────────────────────────────
async function countAccount(env, token, path, fetcher) {
  const res = await fetcher(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/open_page", {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ page: path }),
    signal: AbortSignal.timeout(ACCOUNT_MS),
  });
  if (res.status === 401 || res.status === 403) return null;   // not a valid sign-in: counted as signed out
  if (!res.ok) throw new Error("account " + res.status);
  const v = await res.json();
  if (!v || !["open", "counted", "over"].includes(v.state)) throw new Error("account answer");
  return { state: v.state, used: Number(v.used) || 0, limit: v.limit ?? "none" };
}
const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

// ── the page ────────────────────────────────────────────────────────────────────────────────
const PAYWALL = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","isAccessibleForFree":false,"hasPart":{"@type":"WebPageElement","isAccessibleForFree":false,"cssSelector":".bjj-metered"}}</script>';
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ARTICLE = /<article\b([^>]*)>([\s\S]*?)<\/article>/g;
/** Marks the one article for the paywall markup; null when the page has no single article. */
function markArticle(html) {
  const found = [...html.matchAll(ARTICLE)];
  if (found.length !== 1 || !html.includes("</head>")) return null;
  const [all, attrs] = found[0];
  const tag = /\bclass="/.test(attrs) ? "<article" + attrs.replace(/\bclass="/, 'class="bjj-metered ') + ">" : '<article class="bjj-metered"' + attrs + ">";
  return { html: html.replace("</head>", () => PAYWALL + "</head>"), tag, all, inner: found[0][2] };
}
function wallFor(inner, renews) {
  const lead = [...inner.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/g)].map((m) => m[0])
    .find((p) => p.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().length >= 80);
  const [y, m, d] = renews.split("-").map(Number);
  return (lead || "") + '<section class="bjj-allowance-wall" data-allowance-wall="">' +
    "<p>This page is part of this month's free pages.</p>" +
    `<p>New pages open again on ${d} ${esc(MONTHS[m - 1])} ${y}. Pages you've opened stay open, and so does every page whose questions are answered.</p></section>`;
}
const REPEATS_ARTICLE = /<script type="application\/ld\+json">(?:(?!<\/script>)[\s\S])*?"@type"\s*:\s*"(?:FAQPage|HowTo)"[\s\S]*?<\/script>/g;

async function respond(res, verdict, renews, wall) {
  const html = await res.text();
  const marked = markArticle(html);
  const headers = new Headers(res.headers);
  for (const h of ["content-length", "content-encoding", "etag", "last-modified"]) headers.delete(h);
  let body = html, held = false;
  if (marked) {
    // function replacements: an article's own text may hold `$&` or `$1`, which a string replacement would expand
    body = wall
      ? marked.html.replace(REPEATS_ARTICLE, "").replace(marked.all, () => marked.tag + wallFor(marked.inner, renews) + "</article>")
      : marked.html.replace(marked.all, () => marked.tag + marked.inner + "</article>");
    held = wall;
  }
  const state = wall && !held ? "unknown" : verdict.state;   // no single article: nothing held (fail open)
  headers.set("Cache-Control", held ? WALL_CACHE : WHOLE_CACHE);
  headers.set("X-Bjj-Allowance", [`state=${state}`, `scope=${verdict.scope}`, `used=${verdict.used ?? 0}`,
    `limit=${verdict.limit ?? "none"}`, `renews=${renews}`].join("; "));
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}

/** The middleware. `deps` exists for tests: { fetch, now }. */
export function makeAllowance(deps = {}) {
  return async function allowance(context) {
    const { request, env = {} } = context;
    if (env.METER_HOLD !== "on" || request.method !== "GET") return context.next();
    let path;
    try { path = decodeURIComponent(new URL(request.url).pathname).replace(/\.html$/, "").replace(/\/$/, ""); } catch { return context.next(); }
    if (!ARTICLE_PAGE.test(path) || prefersMarkdown(request.headers.get("accept") || "")) return context.next();

    const fetcher = deps.fetch || fetch, now = deps.now ? deps.now() : new Date();
    const res = await context.next();
    if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return res;   // only an article that exists

    const renews = renewsOf(now), site = path.replace(ROLE, "");
    const numbers = meterNumbers(env);
    const ip = request.headers.get("CF-Connecting-IP");
    const navigation = request.headers.get("sec-fetch-mode") === "navigate";
    const send = (v) => respond(res, v, renews, v.state === "over");

    const crawler = await crawlerCheck(request.headers.get("user-agent"), ip, fetcher);
    if (crawler === "verified" || crawler === "unknown") return send({ state: crawler === "verified" ? "free" : "unknown", scope: "crawler" });

    const claim = !navigation && request.headers.get("x-bjj-free");
    if (claim && FREE_CLAIMS.has(claim.trim())) return send({ state: "free", scope: "device" });

    const token = !navigation && (request.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i)?.[1];
    if (token && env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
      try {
        const v = await countAccount(env, token, path, fetcher);
        if (v) return send({ ...v, scope: "account" });
      } catch {
        return send({ state: "unknown", scope: "account" });
      }
    }

    const device = !navigation && (request.headers.get("x-bjj-device") || "").match(/(?:^|;)\s*used=(\d+)/)?.[1];
    if (device != null && Number(device) >= numbers.visitorLimit) return send({ state: "over", scope: "device", used: Number(device), limit: numbers.visitorLimit });

    const network = networkOf(ip);
    if (!network || !env.METER_DB) return send({ state: "unknown", scope: "network" });
    try {
      const v = await within(STORE_MS, countNetwork(env.METER_DB, now, network, site, numbers.networkLimit));
      return send({ ...v, scope: "network", limit: numbers.networkLimit });
    } catch {
      return send({ state: "unknown", scope: "network" });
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
