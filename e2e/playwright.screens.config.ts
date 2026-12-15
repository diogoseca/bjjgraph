import { defineConfig } from "@playwright/test"

/**
 * EVERY SCREEN (SCREENS1): the capture behind the dev hub's "Every screen (from the real build)" page. A TOOL, not a gate:
 * no workflow runs it and no deploy waits on it. It drives the BUILT site (source/public) through the journeys' own DSL
 * (seeded players, test mode, every off-origin request aborted) to each row of e2e/screens/inventory.json and shoots it at
 * 390x631 by touch and 1440x900 by mouse.
 *
 *   npm run screens            # capture (resumable) + assemble the gallery into forward/every-screen/
 *   npm run screens:capture    # capture only; a row already shot from the SAME bundle is skipped
 *   SCREENS_FORCE=1 npm run screens:capture     # shoot every row again
 *   SCREENS_ONLY=<regex on row id> npm run screens:capture
 *
 * Its own port, :8163, with reuseExistingServer:false (CLAUDE.md 6.4: a result from a shared port is someone else's build).
 * The capture's working files go to screens-out/ (gitignored); only the compact pictures the gallery step writes into
 * forward/every-screen/shots/ are committed. Needs a built site AND a fresh bundle (`npm run build`, then
 * `npm run dev:neural:app`): a stale neural.js shoots yesterday's app.
 */
const PORT = process.env.SCREENS_PORT || "8163"

export default defineConfig({
  testDir: "./screens",
  timeout: 120_000,
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: "off",
  },
  webServer: {
    command: `node ../scripts/e2e-serve.mjs ../source/public -l ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
