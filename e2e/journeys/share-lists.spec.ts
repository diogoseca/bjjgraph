import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { journey } from "../dsl";
import { beforeNeuralAuthNavigate, installNeuralAuthSDK, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk";

/**
 * THE GYM-WHATSAPP SHARE LINK.
 *
 * The acquisition thesis, in the owner's words: a coach posts into a gym WhatsApp group —
 * "these are the techniques we learned in today's class" — with a link. Recipients open it,
 * see exactly those techniques lit up on the knowledge graph, and can drill them.
 *
 * Four rungs of degradation are designed; the one that MATTERS is rung 3, and it is what most
 * of this file tests: with NO Cloudflare Function deployed at all, a `/l/* /l.html 200`
 * rewrite plus client-side decode delivers the whole focused experience. The Function only
 * ever adds the social preview (og:title naming the techniques), which no local test can
 * prove — that is a real-deploy check, deliberately not faked here.
 *
 * Rails: __neural.lists, .listsArray(), .listShareCode(id), .listShareUrl(id),
 *        ._sharedIncoming, ._focusIdxSet, ._listFocusId
 * Beats: list_item_added, list_shared, list_opened
 * Wire:  neural/src/lists-codec.src.js (ordinals from node_ordinals.json, never array indices)
 *
 * The opened technique's SEAT STAR (journey 1) is graph chrome UNDER the landing card since v1.221.0.
 * Measured per 400 ms pump (LDECK-RED1, reports/landing-deck-answers-star-diag.log): at rest the
 * v1.219.0 camera keeps it clear of the card (1440: 196 px above the card's top; 390: never over
 * it), and the point under its centre is the star. Known NON-claim: mid-flight (1440, one pump) it
 * crosses the attempt card's MC option and the card takes the point — so journey 1 waits for the
 * star to be REACHABLE before clicking, and nothing here asserts the flight itself.
 */

const PUBLIC = resolve(__dirname, "../../source/public");
const shellPath = resolve(PUBLIC, "l.html");

/** The production rewrite, emulated. `npx serve` knows nothing about Cloudflare's
 *  `_redirects`, so the fixture serves what Cloudflare would serve for /l/<code>: the built
 *  static shell, byte for byte, with NO Function in the path. The rule itself is asserted
 *  from the emitted `_redirects` in the SEO test below, so this emulation cannot drift from
 *  production without a test going red. */
const serveShellWithoutFunction = async (page: Page) => {
  const shell = readFileSync(shellPath);
  await page.route("**/l/*", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: shell,
    }),
  );
};

/** Open the pane on Explore the way a user does: the logo, then the tab. */
const openExplore = async (page: Page) => {
  await page.locator(".ng-logo").click();
  await page.locator("[data-view='explore']").click();
};

/** Same, but tolerant of the pane ALREADY being open (the logo is a toggle, so clicking it on
 *  an open pane closes it — and the app itself opens the pane on some share-link arrivals). */
const ensureExplore = async (page: Page) => {
  if (!(await page.evaluate(() => !!(window as any).__neural.deckShown)))
    await page.locator(".ng-logo").click();
  await page.locator("[data-view='explore']").click();
};

/** A REAL browser reload of the current URL, with storage kept.
 *  The DSL's init script wipes localStorage on every navigation unless a one-shot
 *  sessionStorage flag is set — so without this the "reload" would arrive as a brand-new
 *  device and could never test whether a code is remembered. `performance` navigation type
 *  stays "reload", which is exactly the distinction under test: a reload is the same visit. */
const reloadKeepingStorage = async (page: Page) => {
  await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1"));
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__neural?.nodes?.length);
  await page.evaluate(() => (window as any).__neural.advance(1200)); // let the boot settle
};

/** Node ids of the lit set, sorted — the graph's own answer to "what is highlighted". */
const litIds = (page: Page) =>
  page.evaluate(() => {
    const a = (window as any).__neural;
    return Array.from(a._focusIdxSet || [])
      .map((i: any) => a.nodes[i].id)
      .sort();
  });

/** Techniques whose name carries a `from <position>` qualifier — in BJJ that qualifier IS the
 *  disambiguator ("Kimura" alone is 35 different techniques in this corpus, "Americana" 16), so
 *  a coach's list is meaningless without it. Never hard-coded: picked from the live graph. */
const pickQualifiedNodes = (page: Page, n: number) =>
  page.evaluate((count) => {
    const a = (window as any).__neural;
    const usable = a.nodes
      .filter(
        (x: any) =>
          typeof x.o === "number" &&
          (x.ty === "transitions" || x.ty === "submissions") &&
          / from /i.test(x.t) &&
          a.splitName(x.t).from,
      )
      .sort((p: any, q: any) => p.o - q.o);
    const step = Math.max(1, Math.floor(usable.length / count));
    const out: any[] = [];
    for (let i = 0; out.length < count && i * step < usable.length; i++)
      out.push(usable[i * step]);
    return out.map((x: any) => ({
      id: x.id,
      name: x.t,
      main: a.splitName(x.t).main,
      from: a.splitName(x.t).from,
      o: x.o,
    }));
  }, n);

/** Pick a deterministic class-sized set of real technique nodes (never hard-coded names:
 *  content churns, and a share link must work for whatever the corpus holds today). */
const pickClassNodes = (page: Page, n: number) =>
  page.evaluate((count) => {
    const a = (window as any).__neural;
    const usable = a.nodes
      .filter(
        (x: any) =>
          typeof x.o === "number" &&
          (x.ty === "transitions" || x.ty === "submissions"),
      )
      .sort((p: any, q: any) => p.o - q.o);
    // spread across the ordinal space so the wire test exercises multi-byte varint deltas
    const step = Math.max(1, Math.floor(usable.length / count));
    const out: any[] = [];
    for (let i = 0; out.length < count && i * step < usable.length; i++)
      out.push(usable[i * step]);
    return out.map((x: any) => ({ id: x.id, name: x.t, o: x.o }));
  }, n);

// ────────────────────────────────────────────────────────────── 1. the coach builds a list

test("a coach collects today's class into a list from the surfaces they are already using", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");

  await openExplore(page);
  await expect(
    page.locator("[data-lists-section]"),
    "Lists leads Explore's sections (under the stats row) — the acquisition loop runs through it",
  ).toBeVisible();
  await expect(
    page.locator("[data-lists-head]"),
    "the header owns its count even at zero — 'Your lists (0)' (owner's call, v1.95.0)",
  ).toContainText(/Your lists\s*\(0\)/);
  // v1.196.1: Your lists FOLDS like every other Explore section and starts closed (owner: "like
  // other categories where it's collapsed by default unless we expand it"), so the empty state is
  // read by opening it. The fold itself is pinned by lists-section-fold.spec.ts.
  await page.locator('[data-explore-section="Your lists"]').click();
  await expect(
    page.locator("[data-lists-empty]"),
    "an explicit empty state, not a bare header",
  ).toBeVisible();

  // add from an Explore row: search, then the row's + affordance
  const picks = await pickClassNodes(page, 2);
  await page.locator(".ng-explorer-search input").fill(picks[0].name);
  const row = page.locator(`[data-list-add="${picks[0].id}"]`).first();
  await expect(
    row,
    "every Explore result carries an add affordance",
  ).toBeVisible();
  await row.click();
  // v1.101.9: the capture star ALWAYS asks. With no list yet the picker opens straight into the name
  // field, so a first capture is one explicit decision rather than a silent filing.
  await expect(page.locator("[data-list-pick-newname]"), "it asks where it goes").toBeVisible();
  await page.locator("[data-list-pick-newname]").fill("Class");
  await page.locator("[data-list-pick-newname]").press("Enter");

  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      const id = a.listsArray()[0]; // the list the name field just created
      return { id, items: (a.lists[id] || {}).items };
    }),
    "naming the list is what creates it and puts the technique in it",
  ).toMatchObject({ items: [picks[0].id] });
  await j.expectBeat("list_item_added");

  // add the second by OPENING that technique — which since v1.101.5 is the game card itself,
  // unfolded, with the technique's own `+` in its corner. There is no second reading surface any
  // more: no in-node container (v1.101.0) and no dossier sheet (v1.101.5).
  await page.evaluate((id: string) => {
    const a = (window as any).__neural;
    a.openDossier(a._idIndex.get(id));
  }, picks[1].id);
  const dossierAdd = page.locator(
    `[data-list-add="${picks[1].id}"][data-list-surface="seat"]`,
  );
  // Pump until the card is not just PRESENT but on screen. The card is positioned at the
  // node's screen point from the first frame of the flight, so it exists (and reports itself
  // visible) while still off-viewport — measured at x=1611 in a 1440px window, where
  // document.elementFromPoint returns null and a real mouse can never reach it. Waiting on
  // count() alone made Playwright "click" a button no user could have clicked.
  const onScreen = async () => {
    if (!(await dossierAdd.count())) return false;
    const b = await dossierAdd.boundingBox();
    return (
      !!b &&
      b.x >= 0 &&
      b.y >= 0 &&
      b.x + b.width <= 1440 &&
      b.y + b.height <= 900
    );
  };
  // ...and not merely on screen but REACHABLE: since v1.221.0 the seat star is graph chrome UNDER the
  // landing card (it used to float over it and eat the card's clicks — the deck's next chevron, an MC
  // option), so mid-flight, while the star still crosses the card, the card rightly takes the point.
  // Wait for the flight to clear it and take it with a real mouse (§6.3).
  const reachable = async () =>
    (await onScreen()) &&
    page.evaluate((id: string) => {
      const b = document.querySelector(`[data-list-add="${id}"][data-list-surface="seat"]`) as HTMLElement | null;
      if (!b) return false;
      const r = b.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!at && b.contains(at);
    }, picks[1].id);
  for (let i = 0; i < 30 && !(await reachable()); i++) await j.advance(400);
  expect(
    await onScreen(),
    "the opened technique's capture lands on screen after the flight",
  ).toBe(true);
  expect(await reachable(), "...and nothing covers it once the flight settles").toBe(true);
  await j.clickByMouse(`[data-list-add="${picks[1].id}"][data-list-surface="seat"]`, "the opened technique's seat star");
  await j.advance(1000); // drawn frames before the read (v1.281.1, STAR3: the next frame used to close it)
  // ...and the second asks too, with the one list on offer
  await expect(page.locator("[data-list-picker]"), "the star asks again").toBeVisible();
  await page.locator("[data-list-pick]").first().click();

  const stored = await page.evaluate(() => {
    const a = (window as any).__neural;
    const blob = JSON.parse(
      window.__ngGuestProgressRaw() || "{}",
    );
    return {
      v: blob.v,
      lists: blob.lists,
      live: a.lists, // carried into the failure message: which list got which technique
      count: (a.lists[a.listsArray()[0]] || {}).items.length,
    };
  });
  expect(
    stored.count,
    `both techniques land in ONE list: ${JSON.stringify(stored.live)}`,
  ).toBe(2);
  expect(
    stored.v,
    "lists ride the EXISTING v2 progress blob — no version bump, no migration",
  ).toBe(2);
  expect(
    Object.keys(stored.lists || {}).length,
    "and they are persisted, not in-memory only",
  ).toBe(1);

  // survives a reload: a coach builds the list during class and shares it after
  await j.boot("/", { preserveStorage: true });
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      const id = Object.keys(a.lists)[0];
      return a.lists[id].items.length;
    }),
    "the list is still there after a reload",
  ).toBe(2);
});

// ─────────────────────── 1b. the in-roll add, proved with a REAL MOUSE at real coordinates

/**
 * REWRITTEN to the current product (the old premise died twice over): v1.101.1 moved capture to
 * the card's absolutely-positioned CORNER — precisely so the card's height can never clip it the
 * way the old in-flow footer was clipped — and v1.102.0 made the `+` ALWAYS open the picker
 * ("dont assume", owner) instead of filing silently into activeListId. What survives is the
 * repo's most expensive recurring bug class: `.ng-landcard` is a fixed overlay over a
 * hit-testing canvas, `pointer-events` is inherited, and keyboard paths mask a dead-to-mouse
 * control (attachInput's setPointerCapture retargeting ate exactly this button until v1.101.5).
 *
 * So the whole capture FLOW runs on `page.mouse.click(x, y)` at measured coordinates, never
 * locator.click(), with `document.elementFromPoint` asserted separately so a failure names the
 * thief — with both the live question and its independent article on screen.
 */
test("the in-roll capture flow survives REAL mouse clicks on a landing card and article", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");

  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible();
  const nodeId = await page.evaluate(() => {
    const a = (window as any).__neural;
    return a.nodes[a.currentPos].id;
  });

  const card = page.locator(".ng-landcard");
  await expect(card, "the landing card is up").toBeVisible();
  // the mouse rests at the corner where the harness left it, and since v1.435.0's taller map a place's orb can lie there, hovered, its star up beside
  // the seat's: the player's mouse is on a bare part of the map
  const rest = await page.evaluate(() => {
    const a = (window as any).__neural;
    for (let y = 60; y < innerHeight - 40; y += 17) for (let x = innerWidth - 24; x > 24; x -= 23)
      if (document.elementFromPoint(x, y) === a.canvas && a._pickAt(x, y)[0] < 0) return [x, y] as [number, number];
    return null;
  });
  expect(rest, "premise: a bare part of the map").not.toBeNull();
  await page.mouse.move(...rest!); await j.advance(200);
  const add = page.locator('[data-list-add][data-list-surface="seat"]');
  await expect(add, "…and the graph seat carries the capture affordance").toHaveCount(1);

  const geom = await page.evaluate(() => {
    const b = document.querySelector('[data-seat-star]') as HTMLElement;
    const br = b.getBoundingClientRect();
    const x = Math.round(br.x + br.width / 2);
    const y = Math.round(br.y + br.height / 2);
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return {
      x,
      y,
      inViewport: br.x >= 0 && br.y >= 0 && br.right <= window.innerWidth && br.bottom <= window.innerHeight,
      pe: getComputedStyle(b).pointerEvents,
      hit: !el ? "NOTHING (the canvas is above it)" : el === b || b.contains(el) ? "the button" : `${el.tagName}.${el.className}`,
    };
  });
  expect(geom.pe, "pointer-events must be re-enabled INLINE on the button").toBe("auto");
  expect(geom.inViewport, "the corner + is on screen without scrolling").toBe(true);
  expect(geom.hit, `elementFromPoint(${geom.x},${geom.y}) must be the button itself`).toBe("the button");

  // the proof, click 1: a real trusted mouse click opens the PICKER (v1.102.0 — nothing files silently)
  await page.mouse.click(geom.x, geom.y);
  await page.waitForTimeout(250);
  const picker = page.locator(`[data-list-picker="${nodeId}"]`);
  await expect(picker, "the capture picker opens — no silent destination").toBeVisible();

  // click 2 + Enter: zero lists, so the picker opens on the name field; naming files in one action
  const nameBox = await page.evaluate(() => {
    const i = document.querySelector("[data-list-pick-newname]") as HTMLElement;
    const r = i.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  await page.mouse.click(nameBox.x, nameBox.y);
  await page.keyboard.press("Control+a"); // the field prefills the default "Class · <date>"
  await page.keyboard.type("Tonight's class");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);

  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      const id = Object.keys(a.lists || {})[0];
      return id ? { name: a.lists[id].name, items: a.lists[id].items } : null;
    }),
    "two mouse actions put the state you are standing in into a NAMED class",
  ).toMatchObject({ name: "Tonight's class", items: [nodeId] });
  await j.expectBeat("list_item_added");
});

// ────────────────────────────────────────────────────────────── 2. sharing it

test("sharing produces a canonical, WhatsApp-short link that decodes back to the same class", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");

  const picks = await pickClassNodes(page, 5);
  const listId: string = await page.evaluate(
    (ids: string[]) => {
      const a = (window as any).__neural;
      const lid = a.newList();
      for (const id of ids) a.addToList(id, lid);
      return lid;
    },
    picks.map((p) => p.id),
  );

  await openExplore(page);
  await expect(
    page.locator(`[data-list-row="${listId}"] [data-list-count]`),
  ).toHaveText(/5/);

  // Share link is in the row's ⋮ menu since LISTS-MENU (the Share icon left the row)
  await page.locator(`[data-list-menu="${listId}"]`).click();
  await page.locator(`[data-list-menu-open="${listId}"] [data-list-menu-item="share"]`).click();

  const share = await page.evaluate((lid: string) => {
    const a = (window as any).__neural;
    const url = a._lastShareUrl;
    const code = a.listShareCode(lid);
    const back = (window as any).NGLists.ngListDecodeIds(
      code,
      a._ordinalIndex(),
    );
    return {
      url,
      code,
      ids: back.ids,
      unknown: back.unknown,
      shareId: (window as any).NGLists.ngListShareId(code),
    };
  }, listId);

  expect(share.url, "the link is a /l/<code> URL").toMatch(
    /\/l\/[A-Za-z0-9_-]+$/,
  );
  expect(
    share.url.length,
    `a 5-technique link must be paste-short (got ${share.url.length}: ${share.url})`,
  ).toBeLessThan(70);
  expect(
    [...share.ids].sort(),
    "it decodes back to exactly the techniques of the class",
  ).toEqual(picks.map((p) => p.id).sort());
  expect(share.unknown, "every technique resolved — no silent drop").toEqual(
    [],
  );
  expect(
    share.shareId,
    "share_id is the first 12 chars — the creator/recipient analytics join",
  ).toBe(share.code.slice(0, 12));
  await j.expectBeat("list_shared");

  // canonicality: the SAME class shared from a differently-ordered list is the same string,
  // which is the only reason the funnel joins without server state
  const reordered = await page.evaluate(
    (ids: string[]) => {
      const a = (window as any).__neural;
      const id = a.newList("Reversed");
      for (const nid of ids.slice().reverse()) a.addToList(nid, id);
      return a.listShareCode(id);
    },
    picks.map((p) => p.id),
  );
  expect(reordered, "one set of techniques has exactly one spelling").toBe(
    share.code,
  );

  // and the code is ORDINAL-based, not index-based: the ordinals are what got committed
  const wire = await page.evaluate((code: string) => {
    const a = (window as any).__neural;
    return (window as any).NGLists.ngListDecodeOrdinals(code).ordinals.map(
      (o: number) => a.nodes.find((n: any) => n.o === o).id,
    );
  }, share.code);
  expect(
    [...wire].sort(),
    "the wire carries permanent ordinals, resolved back through them",
  ).toEqual(picks.map((p) => p.id).sort());
});

// ─────────────────────────────────────── 3. THE RUNG THAT MATTERS: no Function, full experience

test("a student opens the WhatsApp link with NO Function deployed and the graph lights up @curated", async ({
  page,
}) => {
  const j = journey(page);
  // creator half — build the class and get the real link
  await j.boot("/");
  await j.land("Mount Top");
  const picks = await pickClassNodes(page, 5);
  const code = await page.evaluate(
    (ids: string[]) => {
      const a = (window as any).__neural;
      const lid = a.newList();
      for (const id of ids) a.addToList(id, lid);
      return a.listShareCode(lid);
    },
    picks.map((p) => p.id),
  );

  // recipient half — a stranger, storage wiped by boot(), arriving on the STATIC SHELL only. A GUEST, on a site WITH ACCOUNTS
  // whatever this build is (v1.418.1): a deploy is keyed and a pull request's build is not, and keeping the class, the last step
  // here, is not the same act on the two (the list door, v1.418.0). The fixture stands for the accounts; nothing leaves the origin.
  await serveShellWithoutFunction(page);
  await j.boot(`/l/${code}`, { beforeNavigate: installNeuralAuthSDK });
  await waitNeuralAuthOwner(page, null);

  expect(
    await page.evaluate(() =>
      document.documentElement.hasAttribute("data-share-og"),
    ),
    "no Function touched this response — the shell alone is doing the work",
  ).toBe(false);

  const arrival = await page.evaluate(() => {
    const a = (window as any).__neural;
    return {
      incoming: a._sharedIncoming && a._sharedIncoming.ids,
      unknown: a._sharedIncoming && a._sharedIncoming.unknown,
      paneShown: !!a.deckShown,
      view: a._viewMode,
      lit: !!(a._focusIdxSet && a._focusIdxSet.size),
      hasLists: Object.keys(a.lists || {}).length,
    };
  });
  expect(
    [...(arrival.incoming || [])].sort(),
    "the link resolved to exactly the coach's techniques",
  ).toEqual(picks.map((p) => p.id).sort());
  expect(arrival.unknown, "nothing unresolved on the same build").toEqual([]);
  expect(
    arrival.paneShown,
    "the pane is open on arrival — the list is the first thing you read",
  ).toBe(true);
  expect(arrival.view, "on Explore, where Lists live").toBe("explore");
  expect(arrival.lit, "and the graph is lit").toBe(true);
  expect(
    arrival.hasLists,
    "a received link is not silently adopted — it is offered",
  ).toBe(0);

  expect(
    await litIds(page),
    "exactly the shared techniques are lit — none dropped, none extra",
  ).toEqual(picks.map((p) => p.id).sort());

  // the received list is READABLE as a list, every technique named
  await expect(page.locator("[data-shared-list]")).toBeVisible();
  await expect(page.locator("[data-shared-item]")).toHaveCount(5);
  for (const p of picks)
    await expect(page.locator(`[data-shared-item="${p.id}"]`)).toBeVisible();
  await j.expectBeat("list_opened");

  // the fog: a non-member is dimmed, and it is the SELECTION that dimmed it (not the path view)
  const fog = await page.evaluate(
    (ids: string[]) => {
      const a = (window as any).__neural;
      const outsider = a.nodes.find((n: any) => ids.indexOf(n.id) < 0);
      return {
        dimsOutsider: !a._focusIdxSet.has(outsider.idx),
        pathDim: !!a._pathDim,
      };
    },
    picks.map((p) => p.id),
  );
  expect(fog.dimsOutsider).toBe(true);
  expect(fog.pathDim).toBe(false);

  // …and they can DRILL them, which is the point of the whole link
  await page.evaluate(() => {
    const a = (window as any).__neural, t = a.track.bind(a);
    (window as any).__tracked = [];
    a.track = (e: string, p: unknown) => {
      (window as any).__tracked.push([e, p]);
      return t(e, p);
    };
  });
  await page.locator("[data-shared-drill]").click();
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      return { studying: a._paneStudyActive(), deckKey: a.deck && a.deck.key };
    }),
    "one click from a shared link into studying the class",
  ).toMatchObject({ studying: true });
  // the share funnel's event is a received class's, with the props it always had (LISTDECK1; the reader of PR #516, M2: an
  // own list's practice fires `neural_list_practice_opened` instead, list-deck.spec.ts)...
  const drillEvents = await page.evaluate(() =>
    (window as any).__tracked.filter(([e]: [string]) => /list_drill|list_practice/.test(e)),
  );
  expect(drillEvents.map(([e]: [string]) => e), "Drill these is the share funnel's event").toEqual(["neural_share_list_drill"]);
  expect(drillEvents[0][1]).toMatchObject({ list: "__shared", shared: true });
  // ...and "Go through every card" is offered on a received class in every state, so Drill these can still ask every card
  // whatever is due (the orchestrator's ruling of 7 Dec 2026 on M1)
  await expect(
    page.locator("[data-list-deck-all]"),
    "Drill these can still ask every card whatever is due",
  ).toHaveCount(1, { timeout: 20_000 });

  // keeping it is one deliberate click. A guest's first list is kept in a free account (v1.418.0), so the click asks for one:
  // nothing is written, and the class stays (the door itself, and the sign-in made from it: list-door.spec.ts, test 5)
  const held = () => page.evaluate(() => {
    const a = (window as any).__neural;
    return { lists: a.listsArray().map((id: string) => a.lists[id].items.length), offered: a._sharedIncoming ? a._sharedIncoming.ids.length : 0 };
  });
  await page.evaluate(() => (window as any).__neural.openPane("explore"));
  await page.locator("[data-shared-save]").click();
  await expect(page.locator("[data-list-door]"), "a guest's Save asks for the account").toBeVisible();
  expect(await held(), "nothing kept, the class still offered").toEqual({ lists: [], offered: 5 });
  await page.locator("[data-list-door]").getByText("Not now").click();
  await expect(page.locator("[data-list-door]")).toHaveCount(0);
  expect(await held(), "Not now: the same").toEqual({ lists: [], offered: 5 });

  // …and in an account it is one click, and then an ordinary list of theirs
  await signInNeuralAuthSDK(page, "share-lists-student", { email: "player@example.com", name: "Student" });
  expect(await held(), "signed in: the class is still offered").toEqual({ lists: [], offered: 5 });
  await page.evaluate(() => (window as any).__neural.openPane("explore"));
  await page.locator("[data-shared-save]").click();
  expect((await held()).lists, "saved once, still five techniques").toEqual([5]);
  await expect.poll(
    () => page.evaluate(() => Object.values((window as any).__authOwnerFixture.cloudOf("share-lists-student")?.lists || {}).map((l: any) => l.items.length)),
    { message: "persisted, in the account", timeout: 20_000 },
  ).toEqual([5]);
});

/** The creator half, factored out: build a class from `picks` and return the real share code. */
const codeFor = (page: Page, ids: string[]) =>
  page.evaluate((list: string[]) => {
    const a = (window as any).__neural;
    const lid = a.newList(); // a list is always NAMED by its writer — there is no default list
    for (const id of list) a.addToList(id, lid);
    return a.listShareCode(lid);
  }, ids);

// ─────────────── 3b. what the recipient can READ, RE-LIGHT and be asked only once

test("a received technique is named the way a coach named it: WITH the position it comes from", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  // deliberately all-qualified: "Americana" is not a technique a coach taught,
  // "Americana from Mount" is — and this corpus holds 16 different Americanas.
  const picks = await pickQualifiedNodes(page, 4);
  expect(picks.length, "the corpus must contain qualified technique names").toBe(4);
  const code = await codeFor(
    page,
    picks.map((p) => p.id),
  );

  await serveShellWithoutFunction(page);
  await j.boot(`/l/${code}`);

  for (const p of picks) {
    const row = page.locator(`[data-shared-item="${p.id}"]`);
    await expect(row).toBeVisible();
    const text = ((await row.textContent()) || "").replace(/\s+/g, " ").trim();
    expect(
      text,
      `the recipient sees "${text}" — the class drilled "${p.name}", and "${p.main}" alone ` +
        `matches ${"many"} other techniques in the graph`,
    ).toContain(p.from.replace(/^from /, ""));
    expect(text, "…without losing the technique's own name").toContain(p.main);
  }

  // the same qualifier must survive into the toast a coach sees when adding/removing — through
  // the picker row, the one add path left (`toggleListItem` and its "today's list" are gone)
  const toast = await page.evaluate((id: string) => {
    const a = (window as any).__neural;
    a.pickList(a.newList("Qualifier check"), id);
    // THE ANNOUNCER'S OWN TOAST, asserted to exist exactly once (§6.7). This read `.ng-event`, a class no
    // build has ever emitted (0 on dev f63049013 and on head), so it always fell back to the whole BODY, and
    // went red the day the body first said "Today" (v1.242.0: the badge's "Today: N of 20 cards").
    const els = document.querySelectorAll(".ng-evtoast");
    if (els.length !== 1) return "(" + els.length + " announcer toasts)";
    return (els[0].textContent || "").replace(/\s+/g, " ");
  }, picks[0].id);
  expect(toast, `the confirmation names the technique in full (got: ${toast})`).toContain(
    picks[0].from.replace(/^from /, ""),
  );
  // …and names the LIST the reader chose, never a "today's list" nobody picked
  expect(toast, "the confirmation names the chosen list").toContain("“Qualifier check”");
  expect(toast, "no phantom default list in the copy").not.toMatch(/today/i);
});

test("the recipient can re-light the received class on the graph after the fog clears", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const picks = await pickClassNodes(page, 5);
  const want = picks.map((p) => p.id).sort();
  const code = await codeFor(
    page,
    picks.map((p) => p.id),
  );

  await serveShellWithoutFunction(page);
  await j.boot(`/l/${code}`);
  expect(await litIds(page), "lit on arrival").toEqual(want);

  // the recipient closes the pane to actually play — every focus source is cleared here
  await page.locator(".ng-explorer-close").click();
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      return !!(a._focusIdxSet && a._focusIdxSet.size);
    }),
    "closing the pane clears the fog (this is the existing, intended behaviour)",
  ).toBe(false);

  // …and now they want it back. Every OTHER focus source in the app can be re-lit.
  await openExplore(page);
  const relight = page.locator("[data-shared-relight]");
  await expect(
    relight,
    "the received class — the one visual that made the link worth opening — must be re-lightable",
  ).toBeVisible();
  await relight.click();
  expect(await litIds(page), "re-lit, exactly the coach's set").toEqual(want);

  // and it survives an Explore re-render (a keystroke in the search box resets the fog)
  await page.locator(".ng-explorer-search input").fill("mount");
  expect(await litIds(page), "a search keystroke does not drop the re-lit selection").toEqual(want);
});

test("a saved or dismissed link stops asking: a reload is not a fresh offer", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const picks = await pickClassNodes(page, 3);
  const code = await codeFor(
    page,
    picks.map((p) => p.id),
  );

  // ── dismissed, then reloaded: the recipient said no once
  await serveShellWithoutFunction(page);
  await j.boot(`/l/${code}`);
  await expect(page.locator("[data-shared-list]")).toBeVisible();
  await page.locator("[data-shared-dismiss]").click();
  await reloadKeepingStorage(page);
  await ensureExplore(page);
  await expect(
    page.locator("[data-shared-list]"),
    "a dismissed link does not come back on reload — that is nagging, forever",
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => (window as any).__neural._sharedIncoming),
    "and it is not sitting in memory waiting for the next render either",
  ).toBeNull();

  // ── saved, then reloaded: it is already theirs; offering it again is a duplicate trap
  await j.boot(`/l/${code}`);
  await page.locator("[data-shared-save]").click();
  const savedIds = await page.evaluate(() => Object.keys((window as any).__neural.lists));
  await reloadKeepingStorage(page);
  await ensureExplore(page);
  await expect(
    page.locator("[data-shared-list]"),
    "a saved link is not re-offered — the list is already in their Lists",
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => Object.keys((window as any).__neural.lists).length),
    "and reloading did not duplicate it",
  ).toBe(savedIds.length);
  expect(
    await litIds(page),
    "instead the saved list is what lights up — the link still does its visual job",
  ).toEqual(picks.map((p) => p.id).sort());
});

test("Lists never contradicts itself in front of a first-time recipient", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const picks = await pickClassNodes(page, 5);
  const code = await codeFor(
    page,
    picks.map((p) => p.id),
  );

  await serveShellWithoutFunction(page);
  await j.boot(`/l/${code}`);

  const read = await page.evaluate(() => {
    const sec = document.querySelector("[data-lists-section]") as HTMLElement;
    const shared = sec.querySelector("[data-shared-list]") as HTMLElement;
    const head = sec.querySelector("[data-lists-head]") as HTMLElement;
    const order = shared && head ? shared.compareDocumentPosition(head) : 0;
    return {
      sharedFirst: !!(order & Node.DOCUMENT_POSITION_FOLLOWING),
      headText: (head ? head.textContent || "" : "").replace(/\s+/g, " ").trim(),
      emptyText: (sec.querySelector("[data-lists-empty]")?.textContent || "").replace(/\s+/g, " ").trim(),
    };
  });
  expect(
    read.sharedFirst,
    "the thing they came for is read FIRST; their own (empty) Lists cannot be printed above it",
  ).toBe(true);
  // v1.95.0, owner's call: the count is explicit even at zero — "Your lists (0)". The old
  // contradiction ("Lists (0)" over "Shared with you · 5 techniques") is resolved by
  // SCOPE, not omission: "Your" makes clear whose zero it is, and the shared block still
  // reads first.
  expect(
    read.headText,
    `the head is scoped and counted — "Your lists (0)" (got: "${read.headText}")`,
  ).toMatch(/Your lists\s*\(0\)/);
});

test("deleting a list is one press in its menu, and can be taken back", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const picks = await pickClassNodes(page, 3);
  await codeFor(
    page,
    picks.map((p) => p.id),
  );
  await openExplore(page);
  const listId = await page.evaluate(() => (window as any).__neural.listsArray()[0]); // the only list
  // LISTS-MENU (ruling 1): the row's two-step × is gone. It guarded a 24px × that sat 12px from Share, the button a coach
  // presses in front of the class; Delete is now the LAST item of the row's ⋮ menu, set apart from Share link, so it is
  // already the second deliberate press, and the 90-second Undo is the way back. So: one press deletes, Undo restores.
  const openMenu = () => j.clickByMouse(`[data-list-menu="${listId}"]`, "the list's ⋮");
  const del = `[data-list-menu-open="${listId}"] [data-list-menu-item="delete"]`;
  await openMenu();
  const items = await page.locator(`[data-list-menu-open="${listId}"] [data-list-menu-item]`).evaluateAll((els) => els.map((e) => e.getAttribute("data-list-menu-item")));
  expect(items.indexOf("delete"), "Delete is the menu's last item").toBe(items.length - 1);
  expect(items.indexOf("delete") - items.indexOf("share"), "…not next to Share link's press unless it must be").toBeGreaterThanOrEqual(1);
  await j.clickByMouse(del, "Delete");
  expect(await page.evaluate(() => Object.keys((window as any).__neural.lists).length), "one press deletes").toBe(0);
  const undo = page.locator("[data-list-undo]");
  await expect(undo, "a delete with no undo is a trap").toBeVisible();
  await j.clickByMouse("[data-list-undo]", "Undo");
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      const id = Object.keys(a.lists)[0];
      return { lists: Object.keys(a.lists).length, items: (a.lists[id] || {}).items };
    }),
    "undo restores the list, with its techniques",
  ).toMatchObject({ lists: 1, items: picks.map((p) => p.id) });

  // …AND THE OFFER EXPIRES. An undo is a reaction ("oh no, put it back"), not a record: it used to
  // be cleared only by being USED, so one delete pinned `Deleted "X" · 3 techniques · Undo` to the
  // top of Lists — above the user's own lists, above a shared class — for the whole session. The
  // window is 90s of real time; the predicate is what is asserted here (a test that sleeps 90
  // seconds is a test nobody runs).
  await openMenu();
  await j.clickByMouse(del, "Delete");
  await expect(page.locator("[data-list-undo]"), "offered right after the delete").toBeVisible();
  await page.evaluate(() => {
    const a = (window as any).__neural;
    a._undoList.t = Date.now() - 91_000; // one second past the window
    a._refreshListSurfaces();
  });
  await expect(
    page.locator("[data-list-undo]"),
    "a stale undo row is gone from Lists, not pinned there for the session",
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => (window as any).__neural._undoList),
    "…and the stashed list is released, not just hidden",
  ).toBeNull();
});

test("a hostile or stale link degrades: nothing crashes, nothing lies", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  const good = await page.evaluate(() => {
    const a = (window as any).__neural;
    const nodes = a.nodes
      .filter((n: any) => typeof n.o === "number")
      .slice(0, 3);
    const lid = a.newList();
    for (const n of nodes) a.addToList(n.id, lid);
    return {
      code: a.listShareCode(lid),
      ids: nodes.map((n: any) => n.id),
    };
  });
  // a code from a NEWER build: an ordinal this build has never heard of, alongside real ones
  const futureCode = await page.evaluate((ids: string[]) => {
    const a = (window as any).__neural;
    const os = ids.map((id: string) => a.nodes[a._idIndex.get(id)].o);
    return (window as any).NGLists.ngListEncodeOrdinals([...os, 9_000_000]);
  }, good.ids);

  await serveShellWithoutFunction(page);
  await j.boot(`/l/${futureCode}`);
  const forward = await page.evaluate(() => {
    const a = (window as any).__neural;
    return { ids: a._sharedIncoming.ids, unknown: a._sharedIncoming.unknown };
  });
  expect(
    [...forward.ids].sort(),
    "the techniques this build knows still open",
  ).toEqual([...good.ids].sort());
  expect(
    forward.unknown,
    "and the one it cannot resolve is reported, not invented",
  ).toEqual([9_000_000]);
  await expect(
    page.locator("[data-shared-unresolved]"),
    "the recipient is told, in the UI",
  ).toBeVisible();

  // a code that is PERFECTLY VALID but resolves to nothing this build knows: "the link is
  // fine, your app is older" is a different sentence from "that is not a link", and the
  // recipient can act on one of them (wait for the next deploy) and not the other.
  const staleCode = await page.evaluate(() =>
    (window as any).NGLists.ngListEncodeOrdinals([9_000_001, 9_000_002]),
  );
  await j.boot(`/l/${staleCode}`);
  const stale = await page.evaluate(() => {
    const a = (window as any).__neural;
    return {
      incoming: a._sharedIncoming,
      told: !!document.querySelector("[data-shared-stale]"),
      text: (document.querySelector("[data-shared-stale]")?.textContent || "").replace(/\s+/g, " ").trim(),
      beat: (a.beats || []).filter((b: any) => b.beat === "list_stale").length,
    };
  });
  expect(
    stale.told,
    "a valid code this build cannot resolve must SAY the link is fine and the app is behind",
  ).toBe(true);
  expect(stale.text, `and say how many (got: "${stale.text}")`).toMatch(/2/);
  expect(stale.incoming, "there is nothing to offer, so nothing is offered").toBeNull();
  expect(stale.beat, "and it is measurable: a stale open is not a failed open").toBe(1);

  // garbage: the app is a normal app, no focus set, no phantom list, no thrown error
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await j.boot("/l/not!a!code");
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      return {
        incoming: a._sharedIncoming,
        lit: !!(a._focusIdxSet && a._focusIdxSet.size),
      };
    }),
    "an unparseable code is simply not a share link",
  ).toEqual({ incoming: null, lit: false });
  await expect(
    page.locator("[data-shared-stale]"),
    "…and garbage is NOT dressed up as a stale-build message",
  ).toHaveCount(0);
  expect(errors, "and it did not throw").toEqual([]);
});

// ────────────────────────────────────────────────────────────── 4. SEO: /l is not content

test("/l leaks into NOTHING a crawler reads: not the sitemap, not llms.txt, not the index @curated", async ({
  page,
  request,
}) => {
  // the emitted rewrite rule — this is what makes the no-Function rung real in production,
  // and what the fixture emulation above stands in for
  const redirects = readFileSync(resolve(PUBLIC, "_redirects"), "utf8");
  expect(
    redirects,
    "the /l/* -> /l.html 200 rewrite is emitted for Cloudflare",
  ).toMatch(/^\/l\/\*\s+\/l\.html\s+200\s*$/m);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(
    locs.length,
    "the sitemap is the real one, not an empty file",
  ).toBeGreaterThan(4000);
  expect(
    locs.filter((u) =>
      /\/l(\.html|\/|$)/.test(u.replace(/^https?:\/\/[^/]+/, "")),
    ),
    "a share URL is not content — it must never be offered to a crawler",
  ).toEqual([]);
  // …nor in the same list's other form: the index and every file it names, as served (v1.412.0)
  const index = await (await request.get("/sitemap-index.xml")).text();
  const files = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const split = (
    await Promise.all(
      files.map(async (f) => [...(await (await request.get(f)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])),
    )
  ).flat();
  expect(split.sort(), `the index's ${files.length} files hold the addresses just read, no other`).toEqual([...locs].sort());

  const llms = await (await request.get("/llms.txt")).text();
  expect(llms.length, "llms.txt is the real one").toBeGreaterThan(1000);
  expect(
    /\/l\.html|\]\(\/l\/|https?:\/\/[^\s)]*\/l\//.test(llms),
    "nor to an AI crawler",
  ).toBe(false);

  // the edge preview names techniques from the SAME manifest, so it must carry the qualifier
  // too: a WhatsApp preview reading "Kimura, Armbar, Sweep" names nothing at all.
  const manifest = JSON.parse(readFileSync(resolve(PUBLIC, "l-manifest.json"), "utf8"));
  const qualified = Object.entries(manifest.names as Record<string, string>).filter(([, n]) =>
    / from /i.test(n),
  );
  expect(
    qualified.length,
    "the manifest holds the qualified names (648 of 1467 nodes carry a `from <position>`)",
  ).toBeGreaterThan(500);
  const { ogTitle } = await import("../../neural/src/lists.src.js").then((m) => ({
    ogTitle: m.ngShareOgTitle,
  }));
  const sample = qualified[0][1];
  expect(
    ogTitle([sample], 1),
    `the preview text keeps the position qualifier (from "${sample}")`,
  ).toContain(sample.replace(/^.*? from /i, ""));

  // THE TITLE THE FUNCTION REWRITES IS THE MARKED ONE, and it has to be: this shell carries a
  // SECOND <title> — `<title>Search</title>` inside the search button's inline SVG — and
  // HTMLRewriter selects by element name, so a bare `title` selector replaces the accessible
  // name of a control with the shared class's technique list. Asserted from the served bytes AND
  // the Function source, because only the pair proves the scoping.
  const servedShell = await (await request.get("/l.html")).text();
  const allTitles = servedShell.match(/<title[\s>]/g) || [];
  expect(
    allTitles.length,
    "premise: the shell really does contain more than one <title> element",
  ).toBeGreaterThan(1);
  expect(
    (servedShell.match(/data-share-title="1"/g) || []).length,
    "exactly one title carries the rewrite marker",
  ).toBe(1);
  expect(
    servedShell,
    "…and it is the document title in <head>, not the SVG one",
  ).toMatch(/<head><title data-share-title="1">/);
  const fnSrc = readFileSync(resolve(__dirname, "../../functions/l/[[path]].js"), "utf8");
  expect(
    fnSrc,
    "the Function scopes its title rewrite to the marker — a bare .on(\"title\") hits the SVG one",
  ).toContain('.on("title[data-share-title]"');
  expect(fnSrc, "and never selects bare `title`").not.toMatch(/\.on\(\s*"title"\s*,/);

  // and the shell itself says so out loud
  const shell = await (await request.get("/l.html")).text();
  expect(shell, "the shell is noindex,nofollow").toMatch(
    /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i,
  );
  expect(shell, "and canonicalises to the site, never to itself").not.toMatch(
    /rel=["']canonical["'][^>]*\/l\.html/i,
  );
});

// ────────────────────────────────────────────── the header + : how a list is born (v1.97.0)

// SIGNED IN SINCE v1.418.0: a guest with no list meets the list door here (list-door.spec.ts), on every build that has accounts, and
// the deploys, where this one runs, do. So the player is an account with no list; every claim below is what it was.
test("the + beside Your lists creates a class list — the one deliberate creation control @curated", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/", { beforeNavigate: beforeNeuralAuthNavigate });
  await waitNeuralAuthOwner(page, null);
  await signInNeuralAuthSDK(page, "share-lists-coach", { email: "player@example.com", name: "Coach" });
  await j.land("Mount Top");
  await openExplore(page);

  const head = page.locator("[data-lists-head]");
  await expect(head).toContainText(/Your lists\s*\(0\)/);
  await expect(
    head,
    "the old static 'share a class' caption is gone — the + replaced it",
  ).not.toContainText(/share a class/i);
  // the section starts folded (v1.196.1, lists-section-fold.spec.ts) — open it to read the line
  await page.locator('[data-explore-section="Your lists"]').click();
  await expect(
    page.locator("[data-lists-empty]"),
    "the empty line explains what custom lists are for",
  ).toContainText("Organize techniques into classes or training lists.");

  const plus = page.locator("[data-lists-new]");
  await expect(plus).toHaveAttribute("aria-label", "New list");
  const box = await j.boxOf("[data-lists-new]", "the New list +");
  expect(box.width, "44px target").toBeGreaterThanOrEqual(44);
  expect(box.height, "44px target").toBeGreaterThanOrEqual(44);

  await j.clickByMouse("[data-lists-new]", "the New list +");
  await expect(head).toContainText(/Your lists\s*\(1\)/);
  const row = page.locator("[data-list-row]");
  await expect(row).toHaveCount(1);
  // v1.99.3: the newborn opens straight into its name field ("+ then rename"), prefilled
  // with the established default name — Enter keeps it (naming is offered, never demanded)
  const born = page.locator("[data-list-rename]");
  await expect(born, "the newborn arrives editing").toBeVisible();
  await expect(born).toHaveValue(/^Class · /);
  await page.keyboard.press("Enter");
  await expect(row, "the established default name").toContainText(/Class · /);

  // "ready for adding": the newborn is the most recently touched list, so it LEADS the picker's
  // recency order — an order, not a default: nothing files into it without a pick — and its
  // row reads as selected
  const state = await page.evaluate(() => {
    const a = (window as any).__neural;
    const id = a.listsArray()[0];
    const l = a._listsMap()[id];
    return {
      empty: !!l && l.items.length === 0,
      name: l && l.name,
      focused: a._listFocusId === id,
    };
  });
  expect(state.empty, "the newborn leads the recency order, still empty").toBe(true);
  expect(state.name).toMatch(/^Class · /);
  expect(state.focused, "and its row is the selected one").toBe(true);

  // per-list sharing is untouched: the newborn row carries its ⋮, whose menu holds Share link (LISTS-MENU)
  await expect(row.locator("[data-list-menu]")).toBeVisible();
});

test("the + works at 390px inside the drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  await page.locator(".ng-logo").click(); // the phone pane opener (the pill is gone, v1.99.0)
  await expect(page.locator(".ng-drill")).toBeVisible();
  await page.locator('[data-view="explore"]').click();
  await expect(page.locator("[data-lists-new]")).toBeVisible();
  await j.clickByMouse("[data-lists-new]", "the New list + in the drawer");
  await expect(page.locator("[data-lists-head]")).toContainText(/Your lists\s*\(1\)/);
  await expect(page.locator("[data-list-row]")).toHaveCount(1);
});

// A RECEIVED CLASS'S ROWS (v1.281.1, STAR3; nobody had pressed their star). A student arrives on the WhatsApp link, reaches
// the class's rows ("Shared with you", `[data-shared-list]`: the drawer opens on its own at 1440, the share cue's open half
// opens it on a phone), presses a received technique's star by real input, and the list menu opens and is still open after
// two seconds of DRAWN frames (the harness draws only on `j.advance`); its create row files the technique: the star turns gold.
for (const v of [{ name: "1440x900 mouse", vp: { width: 1440, height: 900 }, touch: false }, { name: "390x631 touch", vp: { width: 390, height: 631 }, touch: true }]) {
  test.describe(`${v.name}, a received class`, () => {
    test.use({ viewport: v.vp, hasTouch: v.touch });
    test("a received technique's star opens the list menu and it stays open; Create files it", async ({ page }) => {
      const j = journey(page);
      await j.boot("/");
      await j.land("Mount Top");
      const picks = await pickClassNodes(page, 3);
      const code = await page.evaluate((ids: string[]) => {
        const a = (window as any).__neural;
        const lid = a.newList();
        for (const id of ids) a.addToList(id, lid);
        return a.listShareCode(lid);
      }, picks.map((p) => p.id));
      await serveShellWithoutFunction(page);
      await j.boot(`/l/${code}`);
      const press = async (sel: string, what: string) => {
        if (!v.touch) { await j.clickByMouse(sel, what); return; }
        const b = await j.boxOf(sel, what);
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      };
      if (!(await page.locator("[data-shared-list]").isVisible())) {
        await press("[data-share-open]", "the share cue's open half");
        await j.advance(300);
      }
      await expect(page.locator("[data-shared-list]"), "the received class's rows").toBeVisible();
      const star = page.locator('[data-shared-list] [data-list-add][data-list-surface="shared"]').first();
      await expect(star, "a received technique carries a star").toBeVisible();
      const id = await star.getAttribute("data-list-add");
      await star.evaluate((e) => e.setAttribute("data-probe-star", "1"));
      await expect(star).toHaveAttribute("data-list-saved", "false");
      await press("[data-probe-star]", "a received technique's star");
      for (let t = 0; t < 2000; t += 250) { await j.advance(250); await page.evaluate(() => document.body.getBoundingClientRect().top); }
      await expect(page.locator("[data-list-picker]"), "still open two seconds after the press").toBeVisible();
      await press("[data-list-pick-create]", "Create the list");
      await j.advance(500);
      await expect(page.locator("[data-list-picker]"), "creating closes the menu").toHaveCount(0);
      await expect(page.locator(`[data-shared-list] [data-list-add="${id}"][data-list-surface="shared"]`), "the received technique's star is gold: saved").toHaveAttribute("data-list-saved", "true");
    });
  });
}
