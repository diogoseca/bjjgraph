// A SMALL robots.txt MATCHER (RFC 9309), shared by tests/robots_rules.test.mjs and e2e/journeys/robots-render.spec.ts,
// so the unit test and the journey read the file by one rule.
//
// What it does, by section of the RFC:
//   2.2.1  a group is one or more User-agent lines and the rules under them; the agent's token is compared without
//          case; groups naming the same agent are joined; an agent nobody names falls back to `*`; with no `*` group
//          everything is allowed.
//   2.2.2  the rule whose path is the longest match wins, whatever the order of the lines; at equal length Allow wins;
//          no match is allowed; an empty path matches nothing; /robots.txt itself is always allowed. Paths are compared
//          with their query, case and all, after percent-encoding is made even.
//   2.2.3  `*` is any run of characters, a final `$` is the end of the address, `#` starts a comment.
// Other lines (Sitemap, Content-Signal) are no part of a group and do not end one (2.2.4).
//
// Python's urllib.robotparser, which tests/agent_discovery_test.py uses, takes the FIRST match in file order instead
// (3.11). The two agree on the site's file because its Allow stands above the Disallow it carves a file out of.

/** Even out percent-encoding: escapes in upper case, an escaped unreserved character as itself, the rest escaped. */
function even(path) {
  const encoded = path.replace(/[^\x21-\x7e]+/g, (s) => encodeURIComponent(s));
  return encoded.replace(/%([0-9a-f]{2})/gi, (all, hex) => {
    const c = String.fromCharCode(parseInt(hex, 16));
    return /[A-Za-z0-9\-._~]/.test(c) ? c : all.toUpperCase();
  });
}

/** The file as groups: [{ agents: ["*"], rules: [{ allow, path }] }], in file order. */
export function parseRobots(text) {
  const groups = [];
  let group = null;
  let naming = false; // the last group line was a User-agent line, so another one joins the same group
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!naming) groups.push((group = { agents: [], rules: [] }));
      group.agents.push(value.toLowerCase());
      naming = true;
    } else if (key === "allow" || key === "disallow") {
      naming = false;
      if (group) group.rules.push({ allow: key === "allow", path: value });
    }
  }
  return groups;
}

/** Every rule that binds `agent`: the groups that name it, joined, or the `*` groups when none does. */
export function rulesFor(groups, agent) {
  const named = (name) => groups.filter((g) => g.agents.includes(name.toLowerCase()));
  const own = named(agent);
  return (own.length ? own : named("*")).flatMap((g) => g.rules);
}

function matches(pattern, path) {
  const end = pattern.endsWith("$");
  const parts = (end ? pattern.slice(0, -1) : pattern).split("*").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp("^" + parts.join("[\\s\\S]*") + (end ? "$" : "")).test(path);
}

/** May a crawler bound by `rules` fetch this address (absolute, or a path with its query)? */
export function mayFetch(rules, address) {
  const url = new URL(address, "https://robots.invalid");
  const path = even(url.pathname + url.search);
  if (url.pathname === "/robots.txt") return true;
  let best = null;
  for (const rule of rules) {
    const pattern = even(rule.path);
    if (!pattern || !matches(pattern, path)) continue;
    if (!best || pattern.length > best.length || (pattern.length === best.length && rule.allow)) best = { length: pattern.length, allow: rule.allow };
  }
  return best ? best.allow : true;
}
