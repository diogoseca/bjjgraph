// EVERY SCREEN (SCREENS1): the dev hub's gallery of the REAL app, shot from the built site by `npm run screens`.
// Reads ./manifest.json (scripts/screens_gallery.mjs) and ./build.json (stamped by scripts/build_forward_components.mjs)
// and renders one tile per surface: its name, how a player reaches it, both sizes, and the marks the owner asked for.
// A row that was not captured shows its reason in place of the picture; nothing is hidden.

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
/** Versions are 1.MAJOR.MINOR; the distance that matters is MAJOR (a feature or structural change). */
const major = (v) => Number(String(v || "").split(".")[1]) || 0
/** How far behind the pictures may fall before the page says so: ten feature versions (about a week of work here). */
export const STALE_MAJORS = 10

const app = document.querySelector("#app")
const [manifest, build] = await Promise.all([
  fetch("./manifest.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("./build.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
])

if (!manifest || !manifest.rows?.length) {
  app.innerHTML = `<h1>Every screen (from the real build)</h1><p class="es-lede">No gallery has been assembled on this build yet: run <code>npm run screens</code> on a built site.</p>`
} else {
  const c = manifest.counts
  const behind = build ? major(build.version) - major(manifest.shotVersion) : 0
  const filters = [
    ["all", "All", c.surfaces],
    ["captured", "Captured", c.captured],
    ["missing", "Not captured", c.notCaptured],
    ["nojourney", "No journey reaches this", c.noJourney],
    ["noroute", "No visible route", c.noRoute],
  ]
  const areas = [...new Set(manifest.rows.map((r) => r.area))]
  const shot = (r, size) => {
    const s = r.shots[size], label = size === "phone" ? "390x631, touch" : "1440x900, mouse"
    if (s.file) return `<figure class="es-shot"><a href="./${esc(s.file)}" target="_blank" rel="noopener"><img loading="lazy" src="./${esc(s.file)}" width="${s.w}" height="${s.h}" alt="${esc(r.name)}, ${label}" /></a><figcaption>${label} &middot; ${esc(s.via)}</figcaption></figure>`
    return `<div class="es-missing"><b>${label}: not captured</b>${esc(s.notCaptured)}</div>`
  }
  const tile = (r) => {
    const internal = ["phone", "desktop"].some((s) => r.shots[s].via === "internal")
    const marks = [
      r.journey.reached === false && `<span class="es-mark nojourney" title="no spec under e2e/journeys or e2e/gen names its marker, opener or address">no journey reaches this</span>`,
      r.journey.reached === null && `<span class="es-mark notjudged" title="${esc(r.journey.why)}">journeys not judged</span>`,
      r.route !== "visible" && `<span class="es-mark noroute" title="${esc(r.routeNote)}">no route found (${esc(r.route)})</span>`,
      internal && `<span class="es-mark internal" title="shot through an internal call: no press reaches it">shot by an internal call</span>`,
    ].filter(Boolean).join("")
    const flags = [r.shots.phone.file || r.shots.desktop.file ? "captured" : "missing", r.journey.reached === false && "nojourney", r.route !== "visible" && "noroute"].filter(Boolean).join(" ")
    return `<article class="es-tile" data-flags="${flags}" data-text="${esc((r.name + " " + r.reach + " " + r.id + " " + r.drawnBy).toLowerCase())}">
      <h3>${esc(r.name)}</h3>
      <p class="es-reach">${esc(r.reach)}</p>
      <p class="es-meta">${r.needs ? `Needs: ${esc(r.needs)} &middot; ` : ""}Drawn by <code>${esc(r.drawnBy)}</code>${r.journey.reached ? ` &middot; named by ${r.journey.count} spec${r.journey.count === 1 ? "" : "s"}` : ""}${r.routeNote ? ` &middot; ${esc(r.routeNote)}` : ""}</p>
      ${marks ? `<div class="es-marks">${marks}</div>` : ""}
      <div class="es-shots">${shot(r, "phone")}${shot(r, "desktop")}</div>
    </article>`
  }
  app.innerHTML = `
    <nav class="es-top"><a href="/dev/">&larr; Dev hub</a><span class="es-stamp">Owner only: not linked from the site, not indexed.</span></nav>
    <h1>Every screen (from the real build)</h1>
    <p class="es-lede">Every surface a player can reach, found in the app's source and shot from the built site by the journeys' own seeded players. Unlike the mock libraries on the hub, these are pictures of the real app.</p>
    <p class="es-stamp">Shot from v${esc(manifest.shotVersion)} (commit ${esc(String(manifest.shotCommit).slice(0, 9))}) on ${esc(String(manifest.shotAt).slice(0, 10))}${build ? ` &middot; this page built from v${esc(build.version)} (${esc(String(build.commit).slice(0, 9))})` : ""}.</p>
    ${behind >= STALE_MAJORS ? `<p class="es-stale">These pictures are ${behind} feature versions behind this build. Refresh them with <code>npm run screens</code>.</p>` : ""}
    <div class="es-counts" role="group" aria-label="Filter">${filters.map(([k, l, n], i) => `<button type="button" data-filter="${k}" aria-pressed="${i === 0}">${l} <b>${n}</b></button>`).join("")}
      <input class="es-search" type="search" placeholder="Search by name, press or function" aria-label="Search" /></div>
    ${areas.map((a) => { const rs = manifest.rows.filter((r) => r.area === a); return `<section data-area="${esc(a)}"><h2 class="es-area">${esc(a)}<small>${rs.length}</small></h2>${rs.map(tile).join("")}</section>` }).join("")}`

  let filter = "all", query = ""
  const apply = () => {
    for (const t of app.querySelectorAll(".es-tile"))
      t.hidden = !(filter === "all" || t.dataset.flags.split(" ").includes(filter)) || (query && !t.dataset.text.includes(query))
    for (const s of app.querySelectorAll("section[data-area]")) s.hidden = ![...s.querySelectorAll(".es-tile")].some((t) => !t.hidden)
  }
  app.querySelector(".es-counts").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filter]"); if (!b) return
    filter = b.dataset.filter
    for (const x of app.querySelectorAll("button[data-filter]")) x.setAttribute("aria-pressed", String(x === b))
    apply()
  })
  app.querySelector(".es-search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); apply() })
}
