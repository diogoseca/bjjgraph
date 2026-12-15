function ngMatches(definition, beat, props) {
  if (!beat) return false;
  const events = [definition.event, ...(definition.aliases || [])];
  if (!events.includes(beat)) return false;
  return !definition.when || definition.when(props || {});
}

function ngProgressEntry(entry, definition) {
  const done = !!(entry && entry.done);
  const raw = Number(entry && entry.progress);
  return {
    progress: done
      ? definition.target
      : Math.max(
          0,
          Math.min(
            definition.target,
            Number.isFinite(raw) ? raw : 0,
          ),
        ),
    done,
    t: Number(entry && entry.t) || 0,
  };
}

function ngAdvanceChallenges(state, beat, props, snapshot, now) {
  const current = state || {};
  let next = current;
  let changed = false;
  const completed = [];
  for (const definition of NG_ALL_CHALLENGES) {
    const before = ngProgressEntry(current[definition.id], definition);
    let progress = before.progress;
    if (definition.snapshot && snapshot) {
      const measured = Number(snapshot[definition.snapshot]);
      if (Number.isFinite(measured)) progress = Math.max(progress, measured);
    }
    if (ngMatches(definition, beat, props)) progress += 1;
    progress = Math.min(definition.target, progress);
    const done = before.done || progress >= definition.target;
    if (progress === before.progress && done === before.done) continue;
    if (!changed) next = { ...current };
    changed = true;
    next[definition.id] = {
      progress,
      done,
      t: done && !before.done ? now : before.t || now,
    };
    if (done && !before.done) completed.push(definition.id);
  }
  return { state: next, changed, completed };
}

function ngTrackSummary(state, trackId) {
  const definitions = NG_CHALLENGES.filter((item) => item.track === trackId);
  let done = 0;
  for (const definition of definitions) {
    if (ngProgressEntry((state || {})[definition.id], definition).done) {
      done += 1;
    }
  }
  return {
    done,
    total: definitions.length,
    complete: definitions.length > 0 && done === definitions.length,
  };
}

function ngRewardChanges(
  state,
  badges,
  coins,
  runtime,
  completed,
  beat,
  props,
  now,
) {
  let nextBadges = badges || {};
  let nextCoins = coins || {};
  const nextRuntime = {
    afterLoss: false,
    sheetsSinceLand: 0,
    ...(runtime || {}),
  };
  const newBadges = [];
  const newCoins = [];
  const clearedTracks = [];
  const completedSet = new Set(completed || []);

  for (const patch of NG_BADGE_DEFINITIONS) {
    if (nextBadges[patch.id]) continue;
    const earned =
      (patch.sourceTrack && ngTrackSummary(state, patch.sourceTrack).complete) ||
      (patch.sourceChallenge &&
        !!(state[patch.sourceChallenge] && state[patch.sourceChallenge].done)) ||
      (patch.event &&
        patch.event === beat &&
        (!patch.when || patch.when(props || {})));
    if (!earned) continue;
    if (nextBadges === badges) nextBadges = { ...(badges || {}) };
    nextBadges[patch.id] = { t: now };
    newBadges.push(patch.id);
    if (patch.sourceTrack) clearedTracks.push(patch.sourceTrack);
  }

  const candidates = new Set();
  for (const coin of NG_MAT_COINS) {
    if (
      coin.sourceChallenge &&
      state[coin.sourceChallenge] &&
      state[coin.sourceChallenge].done
    ) {
      candidates.add(coin.id);
    }
    if (
      coin.event &&
      coin.event === beat &&
      (!coin.when || coin.when(props || {}))
    ) {
      candidates.add(coin.id);
    }
  }
  if (beat === "roll_end") {
    nextRuntime.afterLoss = props && props.outcome === "lose";
  }
  const study = !!(props && props.study);
  // TAP AND CARRY ON, ARMED BY A LOSS, WAITS THROUGH A STUDY FOR THE NEXT NORMAL STAGING (OFF6, v1.401.2; the OFF5 finding,
  // worded to what happens by the reader's L2 and L3 on PR #534). `roll_staged` counts in a study (the Roam challenge is a
  // staged roll anywhere), so before this a lost Normal roll paid Tap and Carry On on the next roll staged from the map even
  // when it was a study (the opponent's Off): a coin for a roll that was not played. The app marks every beat a study sends
  // here (`study`, `noteChallenges`); on one, the armed coin is neither paid nor cleared (a study's `roll_end` never reaches
  // the engine either, NG_STUDY_UNCOUNTED), so it waits for the next roll staged with the opponent on, played or not
  // (pressing a place on the map stages one, `stageRollAt`). `startRoll` (New roll, the restart) and `startBeltTest` send no
  // `roll_staged`: a roll started that way pays nothing, and its `roll_end` re-arms the coin on a loss and clears it unpaid
  // otherwise, as before OFF6. `afterLoss` lives in `_challengeRuntime`, which is not stored: nothing a player keeps changes
  // shape. Pinned by tests/study_no_coins.test.mjs and e2e/journeys/off-no-coins.spec.ts.
  if (beat === "roll_staged" && nextRuntime.afterLoss && !study) {
    candidates.add("tap-and-carry-on");
    nextRuntime.afterLoss = false;
  }
  if (beat === "land" || beat === "roll_end") {
    nextRuntime.sheetsSinceLand = 0;
  }
  if (beat === "sheet_opened") nextRuntime.sheetsSinceLand += 1;
  if (beat === "commit") {
    if (nextRuntime.sheetsSinceLand >= 3) {
      candidates.add("research-position");
    }
    nextRuntime.sheetsSinceLand = 0;
  }
  // NO COIN OF ANY KIND ON A STUDY'S BEAT (OFF6, v1.401.2; the reader's H1 on PR #534, ruled: nothing pays a coin on a beat
  // marked study). The coins tied to a challenge (Houdini, Pulled Guard Again, Oss and Found) are read from the challenge
  // state on every call, so one finished in a study (twelve videos finish Oss and Found: `sheet_opened` counts there) or
  // finished before it and never paid is paid on the first beat without the mark, once, and nothing is lost; the event coins
  // fire on beats a study never sends (NG_STUDY_UNCOUNTED). No list of owed coins is kept, so nothing new is stored. A coin
  // paid late carries the paying beat's technique as its `context`, which no surface shows.
  if (study) candidates.clear();
  for (const id of candidates) {
    if (nextCoins[id]) continue;
    if (nextCoins === coins) nextCoins = { ...(coins || {}) };
    const context = props && (props.technique || props.via);
    nextCoins[id] = context
      ? { t: now, context: String(context) }
      : { t: now };
    newCoins.push(id);
  }
  return {
    badges: nextBadges,
    coins: nextCoins,
    runtime: nextRuntime,
    newBadges,
    newCoins,
    clearedTracks,
    changed:
      newBadges.length > 0 ||
      newCoins.length > 0 ||
      completedSet.size > 0,
  };
}

function ngMergeChallengeMaps(local, cloud) {
  const out = {};
  const ids = new Set([
    ...Object.keys(local || {}),
    ...Object.keys(cloud || {}),
  ]);
  for (const id of ids) {
    const definition =
      NG_CHALLENGE_BY_ID[id] || { target: Number.MAX_SAFE_INTEGER };
    const left = ngProgressEntry((local || {})[id], definition);
    const right = ngProgressEntry((cloud || {})[id], definition);
    const progress = Math.max(left.progress, right.progress);
    const done = left.done || right.done;
    const times = [left.t, right.t].filter((value) => value > 0);
    out[id] = {
      progress: done
        ? Math.max(progress, definition.target || progress)
        : progress,
      done,
      t: times.length
        ? done
          ? Math.min(...times)
          : Math.max(...times)
        : 0,
    };
  }
  return out;
}

function ngMergeCollectibles(local, cloud) {
  const out = {};
  const ids = new Set([
    ...Object.keys(local || {}),
    ...Object.keys(cloud || {}),
  ]);
  for (const id of ids) {
    const left = (local || {})[id];
    const right = (cloud || {})[id];
    const times = [Number(left && left.t), Number(right && right.t)].filter(
      (value) => value > 0,
    );
    const context = (left && left.context) || (right && right.context);
    out[id] = context
      ? { t: times.length ? Math.min(...times) : 0, context }
      : { t: times.length ? Math.min(...times) : 0 };
  }
  return out;
}

function ngMigrateWhiteChallenges(challenges, tut, timestamp) {
  let nextChallenges = challenges || {};
  const nextDone = { ...((tut && tut.done) || {}) };
  let changed = false;
  for (const definition of NG_WHITE_CHALLENGES) {
    const entry = ngProgressEntry(
      nextChallenges[definition.id],
      definition,
    );
    if (nextDone[definition.legacyId] && !entry.done) {
      if (nextChallenges === challenges) {
        nextChallenges = { ...(challenges || {}) };
      }
      nextChallenges[definition.id] = {
        progress: definition.target,
        done: true,
        t: entry.t || timestamp || 0,
      };
      changed = true;
    } else if (entry.done && !nextDone[definition.legacyId]) {
      nextDone[definition.legacyId] = 1;
      changed = true;
    }
  }
  return {
    challenges: nextChallenges,
    tut: { ...(tut || {}), done: nextDone },
    changed,
  };
}

function ngResetWhiteChallenges(challenges) {
  const next = { ...(challenges || {}) };
  for (const definition of NG_WHITE_CHALLENGES) {
    delete next[definition.id];
  }
  return next;
}
