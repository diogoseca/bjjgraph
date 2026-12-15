// THE SOUND CATALOG'S WORDS, for the /dev sound lab only (ROOM1, v1.373.0).
// sound.src.js's NG_SOUND_CATALOG carries what the engine plays (beat, voice, priority, sceneMs). These words name and describe
// each cue for the lab (forward/sounds/app.js) and nothing in the app reads them, so they stay out of the app's bundle: this file
// is appended to sound.src.js by scripts/build_forward_components.mjs alone, never by neural/build/build.mjs. Loaded after the
// catalog, it writes each cue's words onto it and throws if a cue has none or a beat here is not in the catalog.
const NG_SOUND_NOTES = {
  land: { label: "Gravity settle", group: "Flow", durationMs: 360, context: "The player arrives at a position.", character: "A soft orbital drop with a low atmospheric tail." },
  options_dealt: { label: "Neural scan", group: "Flow", durationMs: 420, context: "A new hand of techniques appears.", character: "Three quick impulses sweep across the stereo field." },
  roll_staged: { label: "Orbit staged", group: "Flow", durationMs: 360, context: "A graph node is staged as the next starting position.", character: "A distant locator pulse settles onto the selected node." },
  commit: { label: "Capacitor latch", group: "Decision", durationMs: 260, context: "The player commits to a technique.", character: "A compact electrical lock with restrained weight." },
  sweep_start: { label: "Warp charge", group: "Decision", durationMs: 760, context: "The probability sweep begins.", character: "Filtered current accelerates through a wide spatial rise." },
  detonation: { label: "Plasma impact", group: "Decision", durationMs: 640, context: "The roll lands inside the success band.", character: "A compressed low impact wrapped in ionized air." },
  hit_stop: { label: "Signal cut", group: "Decision", durationMs: 300, context: "The roll misses and motion briefly freezes.", character: "A damped disconnect collapses without an arcade buzz." },
  impact_success: { label: "Synapse connected", group: "Decision", durationMs: 620, context: "A move or outcome resolves successfully.", character: "A crystalline connection opens upward across the field." },
  impact_fail: { label: "Synapse dropped", group: "Decision", durationMs: 480, context: "A move fails or is countered.", character: "A muted neural fold sinks into a low filtered tail." },
  expiry_warning: { label: "Window closing", group: "Decision", durationMs: 160, context: "The decision timer enters its final seconds.", character: "A dry radar pulse signals urgency without alarm." },
  hesitated: { label: "Initiative lost", group: "Decision", durationMs: 260, context: "The decision window expires. You froze, so the opponent takes the exchange.", character: "A compact targeting chirp closes the hand — the turn is no longer yours." },
  stakes: { label: "Opponent acquired", group: "Defense", durationMs: 720, context: "A ranked opponent and match stakes are introduced.", character: "A distant dual-tone scan establishes tension." },
  opponent_attack: { label: "Threat inbound", group: "Defense", durationMs: 520, context: "The opponent commits to an attack.", character: "A low directional warning crosses toward the player." },
  defend_start: { label: "Shield charging", group: "Defense", durationMs: 680, context: "A submission defense sequence opens.", character: "A rising protective field gathers around a deep pulse." },
  caught: { label: "Containment field", group: "Defense", durationMs: 920, context: "The player is caught in a submission threat.", character: "Close dissonant currents narrow the available space." },
  escape: { label: "Phase escape", group: "Defense", durationMs: 660, context: "The player exits the immediate submission.", character: "A rising current slips sideways out of containment." },
  relief: { label: "Pressure released", group: "Defense", durationMs: 640, context: "The full defensive exchange resolves safely.", character: "A warm suspended chord exhales into silence." },
  escape_odds_pumped: { label: "Escape route charged", group: "Defense", durationMs: 240, context: "Study improves the odds of an escape.", character: "A restrained electrical credit confirms the advantage." },
  bonus_pumped: { label: "Knowledge connected", group: "Learning", durationMs: 620, context: "A study answer improves technique probability.", character: "A quick crystalline bridge confirms useful recall." },
  mc_correct: { label: "Answer confirmed", group: "Learning", durationMs: 620, context: "A multiple-choice answer is correct.", character: "A bright neural connection resolves upward." },
  mc_wrong: { label: "Retry signal", group: "Learning", durationMs: 440, context: "A multiple-choice answer is wrong.", character: "A soft descending fold keeps the player moving." },
  recall_proven: { label: "Recall proven", group: "Learning", durationMs: 1120, context: "A card reaches recall-proven mastery.", character: "A small constellation assembles into a stable chord." },
  combo: { label: "Momentum rising", group: "Momentum", durationMs: 440, context: "A correct landing answer grows the combo.", character: "Two electric impulses climb with controlled energy." },
  combo_big: { label: "Momentum supernova", group: "Momentum", durationMs: 1040, context: "Momentum reaches Ultra or a higher tier.", character: "A broad stellar flare rewards the rare peak." },
  combo_break: { label: "Filament snapped", group: "Momentum", durationMs: 520, context: "A wrong or ignored answer breaks momentum.", character: "A stretched current severs and falls away." },
  lesson_done: { label: "Lesson orbit complete", group: "Progression", durationMs: 920, context: "A curriculum lesson is completed.", character: "Three soft bodies settle into a resolved orbit." },
  unit_done: { label: "Unit constellation complete", group: "Progression", durationMs: 1380, context: "Every lesson in a unit is complete.", character: "A wider constellation blooms without a game-show jingle." },
  checkpoint_start: { label: "Checkpoint gate open", group: "Progression", durationMs: 860, context: "A checkpoint assessment begins.", character: "A low aperture opens beneath a focused upper tone." },
  checkpoint_passed: { label: "Checkpoint resolved", group: "Progression", durationMs: 1380, context: "A checkpoint is passed.", character: "The completed path resolves as a calm stellar chord." },
  checkpoint_failed: { label: "Checkpoint unstable", group: "Progression", durationMs: 760, context: "A checkpoint must be attempted again.", character: "The field dims but leaves a recoverable pulse." },
  belt_test_start: { label: "Belt test threshold", group: "Progression", durationMs: 1360, context: "A belt test starts.", character: "A deep synthetic resonance marks the threshold." },
  belt_test_won: { label: "Belt stellar fanfare", group: "Progression", durationMs: 2480, context: "A belt test is won.", character: "A two-stage starflight fanfare lands with real scale." },
  belt_test_lost: { label: "Belt reactor shutdown", group: "Progression", durationMs: 1760, context: "A belt test ends in defeat.", character: "Energy drains downward, leaving a quiet recovery tone." },
  tutorial_done: { label: "Tutorial constellation", group: "Progression", durationMs: 1120, context: "The full tutorial checklist is completed.", character: "A compact constellation confirms orientation." },
  challenge_completed: { label: "Objective logged", group: "Rewards", durationMs: 280, context: "A Challenge objective is satisfied by gameplay evidence.", character: "A brief electrical confirmation that stays out of the way." },
  patch_earned: { label: "Patch stitched", group: "Rewards", durationMs: 720, context: "A patch acknowledges a meaningful milestone.", character: "A low handshake resolves into a bright woven pair." },
  coin_earned: { label: "Mat Coin minted", group: "Rewards", durationMs: 320, context: "A mint-once Mat Coin lands, with no balance and no gameplay effect.", character: "A small metallic flip that never takes itself seriously." },
  list_shared: { label: "Constellation transmitted", group: "Sharing", durationMs: 520, context: "A class list is shared: the link is copied (or handed to the share sheet).", character: "A set of points locks together and departs as one signal." },
  list_opened: { label: "Constellation received", group: "Sharing", durationMs: 480, context: "A received /l/<code> link resolves and its techniques light up on arrival.", character: "A projected panel unfolds around the arriving selection." },
  victory_cascade: { label: "Star-jump victory", group: "Outcomes", durationMs: 2280, context: "A roll ends in victory and the graph cascade begins.", character: "A deep launch expands through ascending constellations." },
  finish: { label: "Terminal lock", group: "Outcomes", durationMs: 980, context: "The finishing submission is confirmed.", character: "A focused high lock seals over a stable low core." },
  defeat_drain: { label: "Reactor shutdown", group: "Outcomes", durationMs: 1760, context: "The opponent wins the roll.", character: "A controlled power-down collapses into a distant harmonic." },
  roll_end: { label: "Orbit closed", group: "Outcomes", durationMs: 640, context: "The roll report finishes its terminal sequence.", character: "A soft descending orbit closes the sound field." },
  beacon_moved: { label: "Graph beacon", group: "Interface", durationMs: 180, context: "The active graph beacon moves to a new node.", character: "A tiny positional ping, intentionally near the noise floor." },
}

;(() => {
  const catalog = globalThis.NG_SOUND_CATALOG
  if (!Array.isArray(catalog)) throw new Error("[neural-sound] the notes load after sound.src.js, which defines the catalog")
  const beats = new Set(catalog.map((cue) => cue.beat))
  for (const beat of Object.keys(NG_SOUND_NOTES)) {
    if (!beats.has(beat)) throw new Error(`[neural-sound] notes for a beat the catalog lacks: ${beat}`)
  }
  for (const cue of catalog) {
    const note = NG_SOUND_NOTES[cue.beat]
    if (!note) throw new Error(`[neural-sound] Cue "${cue.beat}" has no notes in sound-notes.src.js`)
    Object.assign(cue, note)
  }
})()
