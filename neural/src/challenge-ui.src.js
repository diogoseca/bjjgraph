const NG_CHALLENGE_TRACK_COLORS = Object.freeze({
  white: "#d8dde8",
  blue: "#78a2f5",
  purple: "#b38bdd",
  brown: "#bd8a68",
  black: "#8d929f",
});

function ngChallengeHTML(value) {
  return String(value == null ? "" : value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// ladder headers speak plain belts (owner, v1.96.0): "White belt", never
// "White Foundations · WHITE CONTENT TRACK". Track ids and data names are unchanged.
function ngBeltDisplayName(trackId) {
  return trackId.charAt(0).toUpperCase() + trackId.slice(1) + " belt";
}

const NG_CHALLENGE_UI_METHODS = {
  // THE CORRIDOR'S DRAWING IS challenge-corridor.src.js's, a file of its own that comes when Master the game first opens (v1.429.0):
  // what is here says what the lessons ARE and which are open; other parts of the app ask it before any lesson is drawn.
  // ── the score belt as a VISUAL is retired (v1.98.1, owner: "we should no longer see
  // this") — the header mount died in v1.96.0, the Explore mount died here. The renderer
  // (_knowledgeBlock: woven meter, band road, white-floor display) lives in git history at
  // v1.96.0 if a home is ever wanted again. gameScore() and the Challenges tab belt are
  // untouched; the score's one exposure is the Explore tab subtitle below.

  // THE PATH ROW LEFT THE DRAWER (v1.287.0, owner 15 Nov: "it's time to remove the Path section from the sidebar"; SET1
  // slice B, his four small losses accepted 16 Nov). Its tail, the worn track's proven units in words ("2 of 6 units", the
  // first loss), went with it, and so did `renderTabSubtitles`, which painted nothing else. The belt the player wears is
  // the "Master the game" row's (`beltWorn()`); `wornBelt()` still names the Path's own course for the corridor.

  noteLearningViewOpen(view) {
    // A render is not a visit: setGiMode can repaint the corridor behind a closed drawer or a deck over it. Reject it
    // BEFORE consuming the per-open dedupe flag, so the beat belongs to the next visible visit (SIDECX3). Since v1.287.0
    // the corridor is drawn only in Master the game, so its visit is Master the game's: the drawer shown and Practice on it.
    if (view === "challenges" && (!this.deckShown || !this._practiceInDrawer())) return;
    this._learningViewsTracked = this._learningViewsTracked || {};
    if (this._learningViewsTracked[view]) return;
    this._learningViewsTracked[view] = true;
    if (view === "challenges") {
      // THE WHITE OBJECTIVE'S BEAT MOVED WITH THE CORRIDOR (P22, v1.287.0, SET1 slice B). "Open Challenges"
      // (`white.challenges`) completes on it, and the White Foundations patch needs all 20 White objectives: until v1.287.0
      // only the Path's first visible visit fired it, so without this line nobody new could earn the patch. It fires on
      // the first visible draw of Master the game's corridor in each drawer opening (the dedupe resets on close), as it
      // did for the Path. `neural_challenges_viewed` ENDED with the Path (the fourth small loss, accepted; a data-loss
      // event, CLAUDE.md 6.7): its series stops on the ship day, and `neural_practice_opened` carries on.
      this.fx("challenges_opened", {
        tracks: NG_CHALLENGE_TRACKS.length,
      });
    } else if (view === "history") {
      this.track("neural_history_viewed", {});
    }
  },

  selectedChallengeTrack() {
    const requested = this.get(
      "challengeSelectedTrack",
      this.wornBelt().id,
    );
    return this.beltUnlocked(requested)
      ? requested
      : this.wornBelt().id;
  },

  // EVERYTHING OPENS (U163 c, owner, 13 Nov: "the belt only shows"). Until v1.270.0 this was the progression lock (U87):
  // a section, a lesson, a checkpoint, a capstone and a track pick were open only up to the worn belt. It now asks one
  // thing, "is this a belt", so every caller stays (one seam, §6.5) and every section is open; the Path's own evidence
  // gates (a checkpoint after its lessons, a capstone after its checkpoints) are not belt locks and stay where they are.
  // e2e/journeys/everything-opens.spec.ts and tests/belt_worn.test.mjs (P1-B, rewritten) pin it.
  beltUnlocked(id) {
    return ngBeltRank(id) >= 0;
  },

  // A BELT TEST THAT CAN BE STARTED IS NEVER BEHIND "SHOW EARLIER BELTS" (PATH-R1, ruling 3; the reader of #430 finding 3).
  // A capstone is startable when every unit of its belt is complete, which is the very thing that moves `wornBelt()` past
  // that belt, so with the corridor drawing earlier belts behind the reveal, every startable test lived there, at the foot
  // of the page. Startable = the curriculum's belt has a test, it is not won, and every unit is complete (the capstone
  // row's own `ready && !won`, `challengeCurriculumElement`).
  _beltTestStartable(id) {
    const belt = this.curriculum && this.curriculum.belts.find((item) => item.id === id);
    if (!belt || !belt.test) return false;
    if (this.belts && this.belts.won && this.belts.won[id]) return false;
    return belt.units.every((unit) => this.unitComplete(id, unit));
  },

  _repaintBeltCorridor() {
    if (this._session?.practice && this._sessionInline()) this._practiceCorridor();
    else this.renderExplorer();
  },

  selectChallengeTrack(trackId) {
    if (!this.beltUnlocked(trackId)) return;
    // selecting a folded belt opens it — collapse is presentation only, never a lock
    if (!this._beltSectionOpen(trackId)) this._setBeltSectionOpen(trackId, true);
    if (this.selectedChallengeTrack() !== trackId) {
      this.set("challengeSelectedTrack", trackId);
      this.track("neural_challenge_track_viewed", { track_id: trackId });
    }
    this._repaintBeltCorridor();
  },

  // Eligible corridor sections keep independent presentation folds in ONE settings map.
  // Every section can fold (U163 c: none is locked). The worn belt opens by default. The map may still carry a
  // "tutorial" key from before v1.137.0 — nothing reads it, and a settings key can never
  // be deleted (CLAUDE.md §6.6), so it simply sits there.
  _beltSectionOpen(id) {
    if (!this.beltUnlocked(id)) return false;
    const map = this.get("challengeOpenSections", null);
    if (
      map &&
      typeof map === "object" &&
      Object.prototype.hasOwnProperty.call(map, id)
    ) {
      return !!map[id];
    }
    return id === this.wornBelt().id;
  },

  // THE FRONTIER BELT (v1.99.2, owner: "what's that pinning about? show the belt open on
  // the topmost section still left to complete") — the first belt, in corridor order,
  // whose live lessons are not all done. It replaces the pinned track everywhere the UI
  // used one: default-open section, arrival scroll, frontier glow, challenge cue,
  // selected-track fallback. NAVIGATION ONLY since v1.211.0: the tab belt is `wornBelt()`,
  // because this falls back to the corridor's top when everything is done (right for a
  // scroll target, wrong for a belt — it painted a finished player white). `challengePinnedTrack` is DORMANT: still merged in
  // progress blobs for compatibility, read by nothing.
  _frontierBeltId() {
    const belts = (this.curriculum && this.curriculum.belts) || [];
    for (const belt of belts) {
      const summary = this._beltLessonSummary(belt.id);
      if (summary && summary.total && summary.done < summary.total) return belt.id;
    }
    return belts.length ? belts[0].id : "white"; // everything proven -> the corridor's top
  },

  _setBeltSectionOpen(id, open) {
    if (!this.beltUnlocked(id)) return;
    const current = this.get("challengeOpenSections", null);
    const map = Object.assign(
      {},
      current && typeof current === "object" ? current : {},
    );
    map[id] = !!open;
    this.set("challengeOpenSections", map);
  },

  // done / total LIVE lessons of one belt — what the belt header counts (the objective
  // count moved to the Getting started section along with the objectives themselves)
  _beltLessonSummary(trackId) {
    const belt =
      this.curriculum &&
      this.curriculum.belts.find((item) => item.id === trackId);
    if (!belt) return null;
    let done = 0;
    let total = 0;
    for (const unit of belt.units) {
      for (const lesson of unit.lessons) {
        if (!this._lessonLive(lesson)) continue;
        total += 1;
        if (this.lessonDone(lesson.deckKey)) done += 1;
      }
    }
    return { done: done, total: total };
  },


  openLearningView(view, trackId) {
    if (trackId && this.beltUnlocked(trackId)) {
      this.settings = this.settings || {};
      this.settings.challengeSelectedTrack = trackId;
      (this._settingsAt = this._settingsAt || {}).challengeSelectedTrack =
        Date.now();
    }
    // THE PATH'S DOOR (v1.287.0, SET1 slice B): "challenges" opens Master the game, where the corridor lives
    // (`setViewMode` → `openCorridor`), and must not be followed by `openExplorer`, whose `openPane` would leave the
    // session it just opened. View Collection (O1) comes through here.
    // "collection" is the corridor's rewards shelf (O3; PATH-R1 5a, the reader of #430 nit a: it fell through to
    // `openExplorer` and landed on the drawer's list): Master the game with the shelf open, as View Collection does
    if (view === "collection") this._scrollRewardsShelf = true;
    this.setViewMode(view);
    if (view !== "challenges" && view !== "collection") this.openExplorer(); // openPane renders the active view's body (and hides any in-pane dossier)
  },
};

Object.assign(Component.prototype, NG_CHALLENGE_UI_METHODS);
