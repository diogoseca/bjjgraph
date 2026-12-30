import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { heldReward, journey } from "../dsl";

/**
 * "HOW DOES IT KNOW WHAT LIST?" — the capture picker (v1.99.5).
 *
 * Owner: "there's an add button for adding it to a list — but how does it know what list? If
 * there's two lists it always adds to the latest! It should let me select before adding, and
 * even show a create-inline option like YouTube does for playlists."
 *
 * The defect was SILENT MISFILING: `addToList(nodeId)` defaulted to `activeListId`, so with two
 * lists every + landed in whichever was touched last, with the destination invisible. Nothing
 * looked wrong until a coach shared the wrong class. (That fallback and the field itself are
 * gone since the default-list retirement: `addToList` refuses a write with no list id.)
 *
 * The contract:
 *  1. ≥2 lists → the star opens a PICKER instead of adding. Choosing the non-active list files it
 *     THERE and leaves the other untouched (that pair is the bug's regression proof).
 *  2. The check state mirrors real membership and untoggles (the checkbox doubles as remove).
 *  3. An inline "New list" row names and files in ONE action.
 *  4. Zero and one list STILL ASK (v1.101.9, owner: "dont assume"): zero opens straight into the
 *     name field, prefilled "Class · <date>"; one offers that list and a New list row. Neither is
 *     a default — they are the absence of a choice, and nothing is filed until one is made.
 *  5. THE CLOCK KEEPS RUNNING while the picker is open, and the picker never covers the option
 *     hand past a decision (canon: capture never commits the move and never stops the clock).
 *  6. THERE IS NO DEFAULT LIST (owner, 2026-09-23: "abolish the 'default' list annotation … we
 *     always select the list to add/favorite something to right?"). The rows come in the Lists
 *     panel's own recency order — `listsArray()`, most recently touched first, STRICT even inside
 *     one millisecond — and no row is marked or labelled. The "DEFAULT" chip was a CSS `::after`
 *     (helmet.html), invisible to textContent, so it is asserted on the computed pseudo-element.
 *  7. 390px: reachable, clamped inside the viewport, 44px rows.
 *
 * Rails: __neural.captureNode, .openListPicker, .pickList, .createListWith, .listsArray(),
 *        .nodeInAnyList(), .paused, .lists
 * Handles: [data-list-picker], [data-list-pick="<listId>"], [data-list-pick-new],
 *          [data-list-pick-newname], [data-list-pick-create], [data-picker-check];
 *          [data-picker-default] is asserted ABSENT
 */

const SHOTS = resolve(__dirname, "../../tests/artifacts/chrome");
mkdirSync(SHOTS, { recursive: true });

const settleSystems = async (page: Page) => {
  await page.evaluate(() => (window as any).__neural._ensureSystems());
  await expect
    .poll(() => page.evaluate(() => !!(window as any).__neural.systems), {
      timeout: 20_000,
    })
    .toBe(true);
  await page.waitForTimeout(80);
};

const openExplore = async (page: Page) => {
  await page.locator(".ng-logo").click();
  await page.locator("[data-view='explore']").click();
  await settleSystems(page);
};

/** Two named lists, created oldest-first — so "the latest" (the silent old destination) is
 *  unambiguously the SECOND one and choosing the first proves the fix. */
const seedTwoLists = (page: Page) =>
  page.evaluate(() => {
    const a = (window as any).__neural;
    const older = a.newList("Monday fundamentals");
    const newer = a.newList("Tuesday takedowns");
    return { older, newer };
  });

const pickNodes = (page: Page, n: number) =>
  page.evaluate((count) => {
    const a = (window as any).__neural;
    const usable = a.nodes
      .filter(
        (x: any) =>
          typeof x.o === "number" &&
          (x.ty === "transitions" || x.ty === "submissions") &&
          a.splitName(x.t).from,
      )
      .sort((p: any, q: any) => p.o - q.o);
    const step = Math.max(1, Math.floor(usable.length / count));
    const out: any[] = [];
    for (let i = 0; out.length < count && i * step < usable.length; i++)
      out.push(usable[i * step]);
    return out.map((x: any) => ({ id: x.id, name: x.t }));
  }, n);

/** The capture star on an Explore row, found through a search (a search renders results flat, so this
 *  reaches any technique without opening a section).
 *
 *  SCOPED BY SURFACE, deliberately: `[data-list-add]` also matches the landing card's and every
 *  option card's capture button, which live OUTSIDE the pane at the bottom of the screen — and
 *  since the pane moved LEFT (v1.94.0) an option card's + sits under it. A bare `.first()` picked
 *  one of those and spent the whole test timeout retrying a click the pane was intercepting. */
const exploreAddFor = async (page: Page, tech: { id: string; name: string }) => {
  await page.locator(".ng-explorer-search input").fill(tech.name);
  const add = page.locator(
    `[data-list-add="${tech.id}"][data-list-surface="explore"]`,
  );
  await expect(add).toBeVisible();
  return add;
};

// ─────────────────────────────────────── 1. the bug, and its regression proof

test("with two lists the star asks WHERE — and the list you choose is the one that gets it", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const { older, newer } = await seedTwoLists(page);
  const [tech] = await pickNodes(page, 1);
  await openExplore(page);

  // premise: the old silent destination was the LATEST list — the one recency puts first
  expect(
    await page.evaluate(() => (window as any).__neural.listsArray()[0]),
    "premise: the most recently made list leads the recency order",
  ).toBe(newer);

  const add = await exploreAddFor(page, tech);
  await add.click();

  const picker = page.locator("[data-list-picker]");
  await expect(picker, "the star asks instead of filing silently").toBeVisible();
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      return Object.keys(a.lists).map((k) => a.lists[k].items.length);
    }),
    "…and nothing has been filed yet",
  ).toEqual([0, 0]);

  // the rows name both lists, most recently touched first — and neither is marked
  await expect(page.locator("[data-list-pick]")).toHaveCount(2);
  const order = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-list-pick]")).map((e) =>
      e.getAttribute("data-list-pick"),
    ),
  );
  expect(order[0], "the list touched last comes first — an order, not a destination").toBe(newer);
  await expect(page.locator("[data-picker-default]"), "no row is marked the default").toHaveCount(0);

  await page.locator(`[data-list-picker]`).screenshot({
    path: resolve(SHOTS, "picker-two-lists-desktop.png"),
  });

  // THE REGRESSION PROOF: choose the OLDER list — the one the old code could never pick
  await j.clickByMouse(`[data-list-pick="${older}"]`, "the non-default list row");
  await expect(picker, "picking is decisive: the menu gets out of the way").toHaveCount(0);

  const after = await page.evaluate(
    (ids: { older: string; newer: string }) => {
      const a = (window as any).__neural;
      return {
        older: a.lists[ids.older].items,
        newer: a.lists[ids.newer].items,
      };
    },
    { older, newer },
  );
  expect(after.older, "it went where it was told").toEqual([tech.id]);
  expect(
    after.newer,
    "…and the list that used to swallow every capture is untouched",
  ).toEqual([]);
});

// ─────────────────────────────────────── 2. the check doubles as remove

test("the picker's checks mirror real membership, and tapping a checked row removes", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const { older, newer } = await seedTwoLists(page);
  const [tech] = await pickNodes(page, 1);
  await page.evaluate(
    (arg: { id: string; list: string }) =>
      (window as any).__neural.addToList(arg.id, arg.list),
    { id: tech.id, list: older },
  );
  await openExplore(page);

  // the STAR reads "captured" from ANY list, not just the active one — the old glyph called this
  // technique uncaptured because it lives in the list that is not active. Since v1.129.8 that
  // state is the star's FILL, which is what a user actually sees, rather than an aria-pressed
  // nobody could look at.
  const add = await exploreAddFor(page, tech);
  await expect(
    add.locator("svg"),
    "a FILLED star means: in at least one of your lists",
  ).toHaveAttribute("fill", "currentColor");
  await expect(add, "the control names where it already lives").toHaveAttribute(
    "aria-label",
    /Monday fundamentals/,
  );
  // ...and it announces as the MENU BUTTON it is. Not a toggle: activating it opens a chooser and
  // leaves membership untouched, so `aria-pressed` described a state that did not respond to the
  // press it was attached to. aria-expanded is the state activation really changes (v1.129.8).
  await expect(add).toHaveAttribute("aria-haspopup", "menu");
  expect(
    await add.getAttribute("aria-pressed"),
    "no toggle contract on a control that opens a menu",
  ).toBeNull();

  await add.click();
  await expect(page.locator(`[data-list-pick="${older}"]`)).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.locator(`[data-list-pick="${newer}"]`)).toHaveAttribute(
    "aria-checked",
    "false",
  );

  // tapping the checked row removes it from THAT list
  await j.clickByMouse(`[data-list-pick="${older}"]`, "the checked row");
  // …and the toast names THAT list. `removeListItem` used to fall back to "today’s list" for a
  // list without a name — which no list can be — beside an id fallback to the retired default.
  expect(
    await page.evaluate(() => (window as any).__neural.evKickerRef.current.textContent),
    "the removal names the list it came out of",
  ).toBe("Removed from “Monday fundamentals”");
  expect(
    await page.evaluate(
      (lid: string) => Object.keys((window as any).__neural.lists).indexOf(lid),
      older,
    ),
    "removing the last item drops the list (and arms the undo row — v1.99.4)",
  ).toBe(-1);
  // the Lists section only renders when Explore is NOT in search mode (a query renders flat
  // ranked results instead), so clear the query before reading the section's own surfaces
  await page.locator(".ng-explorer-search input").fill("");
  await expect(page.locator("[data-list-undo]")).toBeVisible();
});

// ─────────────────────────────────────── 3. inline create

test("New list names and files in one action — the YouTube 'new playlist' row", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  await seedTwoLists(page);
  const [tech] = await pickNodes(page, 1);
  await openExplore(page);

  const add = await exploreAddFor(page, tech);
  await add.click();
  await j.clickByMouse("[data-list-pick-new]", "the New list row");

  const inp = page.locator("[data-list-pick-newname]");
  await expect(inp, "the name field opens right there").toBeVisible();
  await expect(inp, "prefilled with the established default — offered, never demanded").toHaveValue(
    /^Class · /,
  );
  await page.locator("[data-list-picker]").screenshot({
    path: resolve(SHOTS, "picker-inline-create.png"),
  });

  await page.keyboard.type("Thursday guard");
  await page.keyboard.press("Enter");

  await expect(page.locator("[data-list-picker]")).toHaveCount(0);
  const made = await page.evaluate(
    (nid: string) => {
      const a = (window as any).__neural;
      const id = a.listsArray()[0]; // the list just made is the most recently touched
      return { name: a.lists[id].name, items: a.lists[id].items, n: Object.keys(a.lists).length, has: a.nodeInAnyList(nid) };
    },
    tech.id,
  );
  expect(made, "one action made the list AND filed the technique").toMatchObject({
    name: "Thursday guard",
    items: [tech.id],
    n: 3,
    has: true,
  });
});

// ─────────────────────────────────────── 4. zero and one list still ask

test("the star ALWAYS asks — nothing is filed into a list the reader did not choose", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const [tech, other] = await pickNodes(page, 2);
  await openExplore(page);

  // v1.101.9 overturns the old "one destination, one tap" shortcut. Owner: "list of lists should
  // show before adding anything, instead of showing it already green and saying 'added to list
  // whatever was being added last' — rather let the user select which list to add to. dont
  // assume." One list is only unambiguous the FIRST time; after that `activeListId` is whichever
  // list was last created or touched, which nobody picked.
  //
  // ZERO lists: it still asks — and opens straight into the name field, so the first capture is
  // one decision rather than one tap plus a surprise.
  const add = await exploreAddFor(page, tech);
  await add.click();
  await expect(
    page.locator("[data-list-picker]"),
    "the star asks even with nothing to choose from",
  ).toBeVisible();
  await expect(
    page.locator("[data-list-pick-newname]"),
    "…by offering the name field, not an empty menu",
  ).toBeVisible();
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      return Object.values(a.lists || {}).some((l: any) => (l.items || []).length);
    }),
    "and files NOTHING before a destination exists",
  ).toBe(false);

  // name it and commit: that is the first capture, explicitly
  await page.locator("[data-list-pick-newname]").fill("Tuesday");
  await page.locator("[data-list-pick-newname]").press("Enter");
  const first = await page.evaluate(() => {
    const a = (window as any).__neural;
    return { n: Object.keys(a.lists).length, items: a.lists[a.listsArray()[0]].items };
  });
  expect(first.n).toBe(1);
  expect(first.items).toEqual([tech.id]);

  // ONE list: it asks again. "The only list you have" is a destination worth confirming, not one
  // worth assuming — and the same menu is where a second list gets created.
  const add2 = await exploreAddFor(page, other);
  await add2.click();
  await expect(page.locator("[data-list-picker]"), "one list still asks").toBeVisible();
  const rows = page.locator("[data-list-pick]");
  await expect(rows, "with the one list on offer").toHaveCount(1);
  await expect(page.locator("[data-list-pick-new]"), "…and a way to make another").toBeVisible();
  await rows.first().click();
  expect(
    await page.evaluate(() => {
      const a = (window as any).__neural;
      return a.lists[a.listsArray()[0]].items.length;
    }),
  ).toBe(2);

  // and pressing the star on an ALREADY-captured technique asks too, so "put this in a new list"
  // is always one tap from a filled star
  const again = await exploreAddFor(page, other);
  await expect(
    again.locator("svg"),
    "it reads captured — filled, from ANY list",
  ).toHaveAttribute("fill", "currentColor");
  await again.click();
  await expect(
    page.locator("[data-list-picker]"),
    "the filled star is the way back to the chooser",
  ).toBeVisible();
  await expect(
    again,
    "and the menu button says its menu is open — the one state activation really changes",
  ).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("[data-list-pick-new]")).toBeVisible();
});

// ─────────────────────────────────────── 5. the clock

test("the picker never stops the clock, and never sits over the option hand past a decision", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  await seedTwoLists(page);
  await openExplore(page);
  await page.locator(".ng-explorer-close").click(); // back to the roll, pane shut

  await j.advance(120); // the next canvas frame restores the graph seat controls

  // Capture stays beside the graph role while the question clock is running.
  const optAdd = page.locator('[data-list-add][data-list-surface="seat"]').first();
  await expect(optAdd, "the roll carries a capture affordance").toBeVisible();

  const before = await page.evaluate(() => {
    const a = (window as any).__neural;
    return { paused: a.paused, t: a.decisionLeft };
  });
  expect(before.paused, "premise: the roll is running").toBe(false);

  await optAdd.click();
  await j.advance(1000); // drawn frames before the read (v1.281.1, STAR3: the next frame used to close it)
  await expect(page.locator("[data-list-picker]"), "still open a second of frames after the press").toBeVisible();
  expect(
    await page.evaluate(() => (window as any).__neural.paused),
    "capture NEVER stops the clock — canon, and the reason the picker is chrome not a screen",
  ).toBe(false);

  // AND IT DOES NOT COVER THE HAND. At z:90 an overlapping menu does not just look wrong — it
  // OWNS those taps, so the card the user reaches for next delivers its click to a "New list"
  // row. This assertion exists because the first version of the picker did exactly that and
  // made committing the move impossible.
  const clear = await page.evaluate(() => {
    const p = (document.querySelector("[data-list-picker]") as HTMLElement).getBoundingClientRect();
    const tray = (window as any).__neural.optionsRef.current.getBoundingClientRect();
    return { pickerBottom: Math.round(p.bottom), trayTop: Math.round(tray.top) };
  });
  expect(
    clear.pickerBottom,
    `the picker sits clear of the option tray (bottom ${clear.pickerBottom} vs tray top ${clear.trayTop})`,
  ).toBeLessThanOrEqual(clear.trayTop);

  // the clock really is draining underneath it
  await j.advance(1200);
  expect(
    await page.evaluate(() => (window as any).__neural.paused),
    "…still running after time passes with the picker up",
  ).toBe(false);

  // and it is gone the moment a decision is committed — the tray must never be re-dealt
  // underneath an open menu at z:90. Committed through the app's own path (the tray card and
  // its Execute button), not a synthetic call, so the assertion is about the real sequence.
  const first = (await j.optionTitles())[0];
  await j.pick(first);
  await expect(
    page.locator("[data-list-picker]"),
    "committing the move closes the chooser",
  ).toHaveCount(0);
});

// ─────────────────────────────────────── 6. no default: an order, never a destination

/** The picker's rows as RENDERED, and what each one PAINTS after its name. The "DEFAULT" chip was
 *  never text: helmet.html drew it as `.ng-listpicker-name::after{content:"default"}` off the
 *  row's `data-picker-default` stamp, so neither textContent nor innerText could see it — the
 *  computed pseudo-element is the only honest read of what the owner was looking at. */
const pickerRows = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-list-pick]")).map((e) => {
      const nm = e.querySelector(".ng-listpicker-name");
      return {
        id: e.getAttribute("data-list-pick"),
        marked: e.hasAttribute("data-picker-default"),
        after: nm ? getComputedStyle(nm, "::after").content : "(no name span)",
      };
    }),
  );
const paintsNothing = (after: string) => after === "none" || after === "normal";

test("no list is the default — the picker's rows are the Lists panel's recency order, and nothing files until one is picked", async ({
  page,
}) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  // SEEDED INSIDE ONE FROZEN MILLISECOND. Recency is each list's `t`, and two lists stamped in
  // the same millisecond used to TIE and fall back to key-insertion order — oldest first — so the
  // list touched last could sort second. A script, a spec or a same-frame create-and-file all
  // land there; the stamp has to be strict, and this seed is what proves it is.
  const { older, newer } = await page.evaluate(() => {
    const a = (window as any).__neural;
    const real = Date.now;
    Date.now = () => 1_790_000_000_000;
    try {
      return { older: a.newList("Monday fundamentals"), newer: a.newList("Tuesday takedowns") };
    } finally {
      Date.now = real;
    }
  });
  const [tech] = await pickNodes(page, 1);

  // NOR IS THERE A DEFAULT UNDER THE HOOD. `addToList(id)` with no list used to read
  // `listId || this.activeListId` and file into whichever list was touched last; a write that
  // names no list is now REFUSED, and nothing lands anywhere.
  const refused = await page.evaluate((id: string) => {
    const a = (window as any).__neural;
    const r = a.addToList(id);
    return { reason: r.reason, added: r.added, filed: Object.values(a.lists).map((l: any) => l.items.length) };
  }, tech.id);
  expect(refused, "a write that names no list is refused, not guessed").toEqual({
    reason: "no_list",
    added: false,
    filed: [0, 0],
  });
  await openExplore(page);

  // v1.103.3 retired the persistent "Adding to <list>" line: it existed to make v1.99.5's SILENT
  // default legible, and v1.102.0 removed the silent default. The "default" chip on the picker's
  // first row outlived it by a year; this test is where it goes too.
  await expect(page.locator("[data-lists-target]"), "no standing destination line").toHaveCount(0);

  const add = await exploreAddFor(page, tech);
  await add.click();
  await expect(page.locator("[data-list-pick]")).toHaveCount(2);

  const first = await pickerRows(page);
  expect(first.filter((r) => r.marked), "no row carries a default marker").toEqual([]);
  expect(
    first.filter((r) => !paintsNothing(r.after)),
    "…and no row PAINTS one: nothing is drawn after a list's name",
  ).toEqual([]);
  expect(
    first.map((r) => r.id),
    "the list touched last is offered first — even when both were made in one millisecond",
  ).toEqual([newer, older]);
  expect(
    first.map((r) => r.id),
    "…which is exactly the order the Lists panel reads (listsArray) — one order, two surfaces",
  ).toEqual(await page.evaluate(() => (window as any).__neural.listsArray()));
  expect(
    await page.evaluate(() =>
      Object.values((window as any).__neural.lists || {}).some((l: any) => (l.items || []).length),
    ),
    "and nothing is filed until a row is chosen",
  ).toBe(false);

  // choosing the one offered SECOND files it there — an order is not a destination
  await j.clickByMouse(`[data-list-pick="${older}"]`, "the list offered second");
  expect(
    await page.evaluate(
      (o: string) => ((window as any).__neural.lists[o].items || []).length,
      older,
    ),
    "the technique lands in the list the reader picked",
  ).toBe(1);
  // …and a removal that names no list is refused the same way — `older` is the list just used,
  // i.e. exactly the one the retired fallback would have emptied
  expect(
    await page.evaluate(
      (arg: { id: string; o: string }) => {
        const a = (window as any).__neural;
        // read `left` defensively: a fallback that removed the list's last item DELETES the list
        return { removed: a.removeListItem(arg.id), left: a.lists[arg.o] ? a.lists[arg.o].items.length : 0 };
      },
      { id: tech.id, o: older },
    ),
    "a removal that names no list is refused, not guessed",
  ).toEqual({ removed: false, left: 1 });

  // THE ORDER FOLLOWS USE — the half that keeps the order claim from being vacuous. Filing into
  // `older` touched it, so it leads now. A picker that forgot the ordering fails here or above:
  // key-insertion and alphabetical both read [older, newer] above; a picker pinned to the list
  // made last reads [newer, older] here.
  const again = await exploreAddFor(page, tech);
  await again.click();
  await expect(page.locator("[data-list-pick]")).toHaveCount(2);
  const second = await pickerRows(page);
  expect(second.map((r) => r.id), "the list just used now comes first").toEqual([older, newer]);
  expect(second.map((r) => r.id), "…still the panel's own order").toEqual(
    await page.evaluate(() => (window as any).__neural.listsArray()),
  );
  expect(
    second.filter((r) => r.marked || !paintsNothing(r.after)),
    "and the list that now leads is not promoted to a default either",
  ).toEqual([]);
});


// ─────────────────────────────────────── 7. the phone

test.describe("in the 390px drawer", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the picker is reachable and fully on screen when opened from a 390px option card", async ({
    page,
  }) => {
    const j = journey(page);
    await j.boot("/");
    await j.land("Mount Top");
    await seedTwoLists(page);

    // Capture now belongs to the graph seat. Dismiss the independently earned reward first:
    // on a phone its temporary View Collection button can cover the upper seat label.
    // v1.280.0 (GOLD1-R1): the reward card is OPAQUE over the seat here, so the position's name and
    // its star are not written under it (`_hides`); the card's close draws the map at once, which is
    // what brings the star back before the look below (challenge-feedback.src.js). Mutant R1c (the
    // close without that draw) is red at this test: the star is not found.
    if (await heldReward(page)) await page.locator("[data-reward-close]").click();
    const optAdd = page.locator('[data-list-add="Positions/Mount"][data-list-surface="seat"]');
    await expect(optAdd).toBeVisible();
    const ab = await j.boxOf('[data-list-add="Positions/Mount"][data-list-surface="seat"]', "the land + control");
    expect(await page.evaluate(({ x, y, width, height }) => {
      const b = document.querySelector('[data-list-add="Positions/Mount"][data-list-surface="seat"]')!;
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      // (or the reading column's ground, which lies over the map on a touch screen and hands the press on to it, v1.436.11: the tap below proves it)
      return b === hit || b.contains(hit) || hit?.className === "ng-reader-ground" && (window as any).__neural._reader.starAt({ clientX: x + width / 2, clientY: y + height / 2 }) === b;
    }, ab), "the seat star owns the touch target").toBe(true);
    await page.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2);

    const picker = page.locator("[data-list-picker]");
    await expect(picker).toBeVisible();
    const geo = await page.evaluate(() => {
      const el = document.querySelector("[data-list-picker]") as HTMLElement;
      const r = el.getBoundingClientRect();
      const rows = Array.from(el.querySelectorAll("[data-list-pick],[data-list-pick-new]")).map(
        (e) => {
          const b = e.getBoundingClientRect();
          const mid = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return { h: Math.round(b.height), hit: !!mid && (mid === e || e.contains(mid)) };
        },
      );
      return {
        r: { l: Math.round(r.left), t: Math.round(r.top), rt: Math.round(r.right), b: Math.round(r.bottom) },
        vw: window.innerWidth,
        vh: window.innerHeight,
        rows,
      };
    });
    expect(geo.r.l, "clamped inside the left edge").toBeGreaterThanOrEqual(0);
    expect(geo.r.rt, "…and the right").toBeLessThanOrEqual(geo.vw);
    expect(geo.r.t, "…and the top").toBeGreaterThanOrEqual(0);
    expect(geo.r.b, "…and the bottom, above the thumb band").toBeLessThanOrEqual(geo.vh);
    for (const row of geo.rows) {
      expect(row.h, "44px rows for a thumb").toBeGreaterThanOrEqual(44);
      expect(row.hit, "every row is the topmost thing at its own centre").toBe(true);
    }
    // AND IT IS ON TOP OF THE AMBIENT CHROME IT OVERLAPS. On a phone the picker's band (above
    // the tray) is exactly where `.ng-landcard` lives — root plane, z:5. The Z LADDER says a
    // deliberate screen is never underdrawn by ambient gameplay chrome, so the assertion is on
    // the PICKER'S OWN centre, not just its rows: a card painting over it would be invisible to
    // a rows-only hit test if the rows happened to sit clear.
    // The card fades in over .28s on the WALL clock, and a late-payload backfill re-render
    // restarts that entry animation — sample after it settles (the house idiom), or the
    // "readable" read catches a card mid-arrival at 0.2 opacity and calls it suppressed.
    // Wait for that animation to finish, never for a fixed time (D-333 D4-S1). Visibility is NOT part
    // of this wait: it is the claim below, so a card that never becomes visible fails there.
    await expect.poll(() => page.evaluate(() => {
      const el = document.querySelector(".ng-landcard") as HTMLElement | null;
      return !!el && el.getBoundingClientRect().height > 1 &&
        !el.getAnimations().some((an) => Number.isFinite(an.effect?.getComputedTiming().endTime as number));
    }), { timeout: 10_000, message: "the landing card's entry animation finished" }).toBe(true);
    const stack = await page.evaluate(() => {
      const p = document.querySelector("[data-list-picker]") as HTMLElement;
      const r = p.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const land = document.querySelector(".ng-landcard") as HTMLElement | null;
      const lr = land ? land.getBoundingClientRect() : null;
      return {
        topIsPicker: !!top && (top === p || p.contains(top)),
        topWas: top ? (top as HTMLElement).className || top.tagName : "none",
        pickerZ: getComputedStyle(p).zIndex,
        landZ: land ? getComputedStyle(land).zIndex : null,
        overlapsLand: !!lr && r.top < lr.bottom && r.bottom > lr.top,
        landOpacity: land ? getComputedStyle(land).opacity : null,
        landVisibility: land ? getComputedStyle(land).visibility : null,
      };
    });
    expect(
      stack.topIsPicker,
      `the picker owns its own centre (found ${stack.topWas}; picker z=${stack.pickerZ}, landcard z=${stack.landZ}, overlapping=${stack.overlapsLand})`,
    ).toBe(true);
    expect(Number(stack.pickerZ), "…from the deliberate-screen band").toBeGreaterThanOrEqual(90);
    // …and the card it shares that band with STAYS VISIBLE (v1.103.2). It used to be suppressed,
    // on the reasoning that the picker's band is exactly where the card lives on a phone. Owner:
    // the capture control "should show the list of lists to choose from without hiding ng-landcard" — and the
    // z ladder already settles it, 90 over 5. Hiding what you were reading in order to answer a
    // question ABOUT it is the wrong trade; owning the INPUT is what matters, and that is
    // asserted above by `topIsPicker`. Readable needs visibility as well as opacity: since D-318
    // (af3aac311) a card the reader has not published is visibility:hidden at full opacity.
    expect(
      stack.landVisibility,
      "the landing card is still readable behind the picker (visibility)",
    ).toBe("visible");
    expect(
      Number(stack.landOpacity),
      "the landing card is still readable behind the picker",
    ).toBeGreaterThan(0.5);

    await page.screenshot({ path: resolve(SHOTS, "picker-390-option-card.png") });

    // a real touch on a row files it, with the clock still running
    const rowBox = await j.boxOf("[data-list-pick] >> nth=1", "the second picker row");
    const chosen = await page
      .locator("[data-list-pick]")
      .nth(1)
      .getAttribute("data-list-pick");
    await page.touchscreen.tap(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
    expect(
      await page.evaluate(
        (lid: string) => (window as any).__neural.lists[lid].items.length,
        chosen!,
      ),
      "the tap filed it into the row that was tapped",
    ).toBe(1);
    expect(await page.evaluate(() => (window as any).__neural.paused)).toBe(false);
  });
});

// ─────────────────────────────────────── 8. the name a screen reader has to sit through

/**
 * THE ON-STATE LABEL ENUMERATES, AND THE ENUMERATION IS CAPPED (v1.129.8). With aria-pressed
 * gone, the label's aside is the ONLY channel by which a screen-reader user learns membership
 * without opening the menu — so it has to be there, and it has to be bearable. It used to name
 * every list, unbounded: a coach with a list per week got a 200-character button NAME, read out
 * in full on every focus. Two get named; the rest are counted. N is `count - 2`, so it is always
 * >= 1 and can never read "and 0 more".
 */
test("the on-state label names two lists and counts the rest", async ({ page }) => {
  const j = journey(page);
  await j.boot("/");
  await j.land("Mount Top");
  const [tech] = await pickNodes(page, 1);

  const label = (n: number) =>
    page.evaluate(
      (arg: { id: string; n: number }) => {
        const a = (window as any).__neural;
        a.lists = {};
        for (let i = 1; i <= arg.n; i++) a.addToList(arg.id, a.newList("List " + i));
        return a._captureCopy(arg.id);
      },
      { id: tech.id, n },
    );

  expect((await label(1)).label).toBe("Add to a list — already in “List 1”");
  expect((await label(2)).label).toBe("Add to a list — already in “List 1”, “List 2”");
  expect((await label(3)).label).toBe(
    "Add to a list — already in “List 1”, “List 2” and 1 more",
  );
  const five = await label(5);
  expect(five.label).toBe("Add to a list — already in “List 1”, “List 2” and 3 more");
  // and the TITLE is status only — never a second copy of the name, which is what made NVDA read
  // the whole sentence twice (name, then description).
  expect(five.status).toBe("In “List 1”, “List 2” and 3 more");
  expect(five.status).not.toContain("Add to a list");

  // OFF carries no title at all: a hollow star already says "not in a list", and a title that
  // duplicates the accessible name is pure repetition.
  await openExplore(page);
  const other = (await pickNodes(page, 40))[39];
  const add = await exploreAddFor(page, other);
  expect(await add.getAttribute("title"), "no title on the OFF state").toBeNull();
  expect(await add.getAttribute("aria-label")).toBe("Add to a list");

  // ...AND THE ON-STATE TITLE REACHES THE DOM. The assertions above pin `_captureCopy()` — the
  // MODEL — and the v1.129.8 mutation pass proved that is not enough: forcing `on` false in
  // `_styleListAdd` left this test green, because the `el.title = c.status` write (the only
  // sighted-mouse channel for WHICH lists a technique is in) had no DOM-level pin. `tech` is in
  // five lists by now; its rendered control must say so on hover.
  const onAdd = await exploreAddFor(page, tech);
  expect(
    await onAdd.getAttribute("title"),
    "the captured row's title carries the membership status",
  ).toMatch(/^In /);
});
