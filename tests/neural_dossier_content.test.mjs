// Source -> actual emitted chunks/index contracts. No renderer or emitter copies stand in
// for the artifacts a browser fetches. Run regenerate:neural before this suite.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { ngWireAliases } from "../neural/src/wire-keys.src.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PAYLOAD = join(ROOT, "source/quartz/static/neural");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : entry.name.endsWith(".json") ? [path] : [];
  });
}
const source = Object.fromEntries(["Positions", "Transitions", "Submissions"].map((section) => [
  section, files(join(ROOT, "content", section)).map((path) => ({ path, data: read(path) })),
]));
const families = new Map(source.Submissions.filter(({ data }) => data.is_family)
  .map(({ path, data }) => [path.slice(0, -5), data]));
const familyOf = ({ path }) => families.get(dirname(path));
const chunks = files(join(PAYLOAD, "content"));
const dossiers = Object.assign({}, ...chunks.map(read));
const wire = read(join(PAYLOAD, "graph-data.json"));
// aliases.json is format 2 since ROOM1 (each family's aka once); the app's own decoder rebuilds the per-site record.
const aliases = ngWireAliases(read(join(PAYLOAD, "aliases.json")));
if (!aliases) throw new Error("aliases.json does not decode (format 2, ngWireAliases)");
const ownAliases = (data) => data.aliases || [];
const confuse = (data) => (data?.disambiguations || []).map(({ name, reason }) => ({ n: name, why: reason }));

function eachDossier(fn) {
  for (const [section, records] of Object.entries(source)) {
    for (const record of records) {
      const { data } = record;
      if (data.is_family) continue;
      for (const role of section === "Positions" ? ["top", "bottom"] : [null]) {
        const key = data.name + (role ? `|${role[0].toUpperCase()}${role.slice(1)}` : "");
        assert.ok(dossiers[key], `missing emitted dossier ${key}`);
        fn(dossiers[key], data, section, role, section === "Submissions" ? familyOf(record) : undefined, key);
      }
    }
  }
}

test("all source names and own summaries reach dossiers with family provenance", () => {
  let seen = 0, inherited = 0, own = 0, distinctions = 0;
  eachDossier((dossier, data, section, role, family, key) => {
    seen++;
    assert.equal(dossier.lead, data.summary, `${key}: own summary`);
    assert.deepEqual(dossier.aka || [], ownAliases(data), `${key}: own aliases`);
    assert.deepEqual(dossier.confuse || [], confuse(data), `${key}: own disambiguation`);
    own += !!data.aliases?.length;
    if (family && (family.aliases?.length || family.disambiguations?.length)) {
      assert.equal(dossier.family?.name, family.name, `${key}: source family`);
      assert.deepEqual(dossier.family.aka || [], ownAliases(family));
      assert.deepEqual(dossier.family.confuse || [], confuse(family));
      inherited += !!family.aliases?.length;
      distinctions += !!family.disambiguations?.length;
    } else assert.equal(dossier.family, undefined, `${key}: no invented family`);
  });
  assert.ok(seen > 1000 && own > 0 && inherited > 0 && distinctions > 0, "nontrivial source coverage");
  assert.equal(dossiers["Reverse Armbar from Mount"].family.name, "Armbar");
  assert.equal(dossiers["Rolling Omoplata from Omoplata Control"].family.name, "Omoplata");
  assert.equal(dossiers["Buggy Choke from Half Guard"].family, undefined, "a root leaf is not a family hub");
});

test("both position seats preserve their properties and decision targets", () => {
  let roles = 0, actions = 0, framedActions = 0, roleTargets = 0;
  eachDossier((dossier, data, section, role, family, key) => {
    if (!role) return;
    roles++;
    const rd = data[role], p = rd.state_properties;
    assert.deepEqual(dossier.props, { pts: p.point_value, type: p.position_type,
      risk: p.risk_level, energy: p.energy_cost, time: p.time_sustainability }, key);
    assert.deepEqual(dossier.drills, rd.training_drills.slice(0, 3).map(({ name, duration }) => ({ n: name, dur: duration })));
    for (let branch = 0; branch < dossier.decisionTree.length; branch++) {
      const emitted = dossier.decisionTree[branch], authored = rd.decision_tree[branch];
      assert.equal(emitted.cond, authored.condition);
      for (let a = 0; a < emitted.acts.length; a++) {
        const raw = authored.actions[a], [technique, probability, target] = emitted.acts[a];
        actions++;
        assert.equal(technique, raw.technique);
        // Dossiers publish the no-gi scalar and a position display name. Demi is
        // the first position whose decision actions exercise maps and role targets.
        const framed = raw.probability !== null && typeof raw.probability === "object";
        framedActions += Number(framed);
        roleTargets += Number(raw.target.includes("/"));
        assert.equal(probability, framed ? raw.probability.nogi : raw.probability);
        assert.equal(target, raw.target === "game-over" ? "Game Over" : raw.target.split("/")[0]);
        assert.ok(target, `${key}: destination cannot be empty`);
      }
    }
  });
  assert.equal(roles, source.Positions.length * 2);
  assert.ok(actions > 2000);
  assert.ok(framedActions >= 6, "Demi's six absent no-gi decision cells were checked");
  assert.ok(roleTargets >= 6, "role-qualified source targets were checked");
  assert.equal(dossiers["Mount|Top"].props.pts, 4);
  assert.equal(dossiers["Mount|Bottom"].props.pts, -4);
  assert.equal(dossiers["Knee on Belly|Bottom"].props.pts, 0);
});

// U111 (owner, 2026-11-09): "Show only the injury risks". The dossier keeps the risks and the notice; speed, tap signals, release
// and restrictions stay authored in the source and on the static page, and no longer reach the dossier, which the app never read.
test("every leaf submission keeps its injury risks and categories, and only those safety parts", () => {
  let count = 0;
  eachDossier((dossier, data, section, role, family, key) => {
    if (section !== "Submissions") return;
    count++;
    const sc = data.safety_considerations, safety = dossier.safety;
    assert.deepEqual(dossier.kind, { cat: data.submission_category, type: data.submission_type, area: data.target_area });
    assert.deepEqual(safety.risks, sc.injury_risks.map(({ injury, severity }) => ({ i: injury, sev: severity })), key);
    assert.deepEqual(Object.keys(safety).sort(), ["notice", "risks"], key);
    assert.ok(sc.application_speed && sc.tap_signals.length && sc.release_protocol.length && sc.training_restrictions.length, `${key}: the source keeps every part`);
    assert.ok(safety.notice.includes(data.target_area));
    assert.ok(safety.notice.includes(sc.injury_risks[0].injury));
    assert.match(safety.notice, /Tap early; release immediately on the tap/);
  });
  assert.equal(count, source.Submissions.filter(({ data }) => !data.is_family).length);
  assert.equal(dossiers["Inside Heel Hook from Honey Hole"].safety.speed, undefined);
});

test("all variation shapes and mistake consequences reach their emitted readers", () => {
  let submissions = 0, positions = 0, reasons = 0;
  eachDossier((dossier, data, section, role) => {
    const entries = data.variations || data.variants_and_adaptations || data.variations_and_setups || [];
    if (entries.length) {
      const selected = entries.slice(0, 6);
      assert.deepEqual(dossier.variations, selected.map((entry) => entry.name || entry.variant_name || entry.variation_name));
      for (const name of dossier.variations) assert.ok(dossier.varNote[name], `${data.name}: ${name} lacks context`);
      submissions += section === "Submissions";
      positions += section === "Positions";
    }
    for (const perspective of role ? [role] : ["attacker", "defender"]) {
      const mistakes = role ? dossier.mistakes : dossier.perspectives[perspective].mistakes;
      for (let i = 0; i < mistakes.length; i++) {
        const consequence = data[perspective].common_errors[i].consequence;
        assert.ok(mistakes[i].why, `${data.name}: consequence lost`);
        assert.ok(mistakes[i].why.length <= 140);
        assert.ok(consequence.startsWith(mistakes[i].why.replace(/…$/, "")));
        reasons++;
      }
    }
  });
  assert.ok(submissions > 200 && positions > 0 && reasons > 1000);
});

test("deferred aliases have exact site IDs and match dossier provenance", () => {
  const expected = new Set();
  for (const node of wire.nodes) {
    const section = node.id.split("/")[0];
    const name = section === "Positions" ? node.t.replace(/ Top$/, "") : node.t;
    const record = source[section].find(({ data }) => data.name === name && !data.is_family);
    assert.ok(record, `wire site cannot be independently joined by title: ${node.id}`);
    const { data } = record;
    const family = section === "Submissions" ? familyOf(record) : undefined;
    if (!data.aliases?.length && !family?.aliases?.length) continue;
    expected.add(node.id);
    const actual = aliases[node.id];
    assert.ok(actual, `${node.id}: no deferred record`);
    assert.deepEqual(actual.aka, data.aliases || []);
    if (family?.aliases?.length) assert.deepEqual(actual.family, { name: family.name, aka: family.aliases });
    else assert.equal(actual.family, undefined);
  }
  assert.deepEqual(new Set(Object.keys(aliases)), expected, "no missing or invented sites");
  assert.ok(expected.size > 150);
  assert.ok(chunks.every((path) => statSync(path).size <= 40000), "actual chunk buckets fit the payload ceiling");
});

function python(script) {
  const result = spawnSync("python3", ["-B", "-c", script], {
    cwd: ROOT, encoding: "utf8", timeout: 60000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, BJJ_JOIN_STRICT: "0" },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout || String(result.error));
}

test("curated clips preserve order and metadata; hub clips reach only their assigned half", () => {
  python(String.raw`
import sys
sys.path.insert(0, 'scripts')
import _neural_content as nc
own = {'id': 'aaaaaaaaaaa', 'title': 'Own role', 'front': True, 'duration': 125, 'verified': 'private provenance'}
hub = [{'id': own['id'], 'title': 'Hub duplicate', 'half': 'both', 'start': 30, 'duration': 50},
       {'id': 'bbbbbbbbbbb', 'half': 'top', 'duration': 32},
       {'id': 'ccccccccccc', 'half': 'bottom'}, {'id': 'ddddddddddd', 'half': 'both'},
       {'id': 'eeeeeeeeeee'}]
top = nc._position_dossier({'clips': [own]}, 'Top', hub_clips=hub)['clips']
bottom = nc._position_dossier({'clips': [own]}, 'Bottom', hub_clips=hub)['clips']
assert [c['id'] for c in top] == ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ddddddddddd']
assert [c['id'] for c in bottom] == ['aaaaaaaaaaa', 'ccccccccccc', 'ddddddddddd']
assert top[0] == {'id': 'aaaaaaaaaaa', 'title': 'Own role', 'duration': 125, 'front': True}
assert bottom[0] == top[0] # local front/order/metadata win over a differently trimmed hub duplicate
assert top[1]['half'] == 'top' and bottom[1]['half'] == 'bottom'
assert all(c['id'] != 'eeeeeeeeeee' for c in top + bottom)
assert nc._clips([{'id': 'zzzzzzzzzzz', 'duration': 600}, own])[0]['id'] == 'zzzzzzzzzzz'
print('asserted clip order, provenance exclusion, duration/front, both halves and untagged suppression')
`);
});

test("every emitted clip belongs to its own role or an explicitly assigned position hub", () => {
  let halves = 0, clips = 0, expectedClips = 0;
  eachDossier((dossier, data, section, role, family, key) => {
    for (const side of role ? [role] : ["attacker", "defender"]) {
      const emitted = role ? dossier.clips || [] : dossier.perspectives?.[side]?.clips || [];
      assert.equal(new Set(emitted.map(c => c.id)).size, emitted.length, `${key}/${side}: one display occurrence per video ID`);
      const authored = [...(data[side]?.clips || []), ...(role ? (data.clips || []).filter(c => [role, "both"].includes(c.half)) : [])];
      // Compare the renderer's output to the eligible SOURCE, including order and its four-clip
      // display cap. Curation can remove mismatches without weakening this completeness check.
      const expectedIds = [...new Set(authored.filter(c => typeof c.id === "string" && /^[A-Za-z0-9_-]{11}$/.test(c.id)).map(c => c.id))].slice(0, 4);
      assert.deepEqual(emitted.map(c => c.id), expectedIds, `${key}/${side}: local array first, then routed hubs, one occurrence per ID`);
      expectedClips += expectedIds.length;
      halves++;
      for (const clip of emitted) {
        const source = authored.find(c => c.id === clip.id);
        assert.ok(source, `${key}/${side}: ${clip.id} must have role provenance`);
        for (const field of ["front", "half", "duration"]) assert.equal(clip[field], source[field], `${key}/${side}/${field}`);
        clips++;
      }
    }
  });
  assert.ok(halves > 2500 && expectedClips > 0, `positive coverage: ${halves} halves, ${expectedClips} eligible source clips`);
  assert.equal(clips, expectedClips, "every eligible displayed source clip is emitted");
  console.log(`clip provenance: ${halves} halves; ${clips} emitted / ${expectedClips} expected clips`);
});

test("synthetic aliases retain order, provenance, and entries beyond six; target probability keeps zero", () => {
  python(String.raw`
import sys
sys.path.insert(0, 'scripts')
import _neural_content as nc
own = {'name': 'Rolling Finish', 'summary': 'A precise variant definition.',
       'aliases': [' First ', 'first', '', *[f'Name {i}' for i in range(7)]]}
family = {'name': 'Family', 'summary': 'General definition.', 'aliases': ['Family synonym'],
          'disambiguations': [{'name': 'Other', 'reason': 'Different mechanics.'}]}
d = nc._technique_dossier(own, 'Transition', {}, hub=family)
assert d['aka'] == ['First', *[f'Name {i}' for i in range(7)]]
assert d['family'] == {'name': 'Family', 'aka': ['Family synonym'],
                       'confuse': [{'n': 'Other', 'why': 'Different mechanics.'}]}
assert d['lead'] == own['summary']
rd = {'decision_tree': [{'condition': 'Blocked', 'actions': [
    {'technique': 'Reset', 'success_rate': 0, 'probability': 75, 'target': 'Guard'},
    {'technique': 'Absent frame', 'success_rate': None, 'probability': 75, 'target': 'Guard'}]}]}
p = nc._position_dossier(rd, 'Bottom')
assert p['decisionTree'][0]['acts'] == [['Reset', 0, 'Guard'], ['Absent frame', None, 'Guard']]
`);
});

// U111: the safety guard now refuses both ways, lost injury risks and a dropped part coming back into the dossier.
test("source-mapping guards refuse lost safety and missing alias sites even in report-only mode", () => {
  python(String.raw`
import json, sys
from pathlib import Path
sys.path.insert(0, 'scripts')
import _neural_content as nc
import regenerate_neural_data as bridge
graph = json.loads(Path('graph.json').read_text())
original = nc._safety
def readd(source):
    emitted = original(source)
    emitted['release'] = source['safety_considerations']['release_protocol']
    return emitted
def truncate(source):
    emitted = original(source)
    emitted['risks'] = emitted['risks'][:1]
    return emitted
for mutant, said in ((readd, 'carrying a part U111 drops: release'), (truncate, 'carrying a part U111 drops: ')):
    nc._safety = mutant
    try:
        nc.build_ng_content(graph)
    except SystemExit as failure:
        assert said in str(failure), str(failure)[:300]
    else:
        raise AssertionError(mutant.__name__ + ' safety emitted successfully with JOIN_STRICT=0')
nc._safety = original
nodes = json.loads(Path('source/quartz/static/neural/graph-data.json').read_text())['nodes']
nodes = [n for n in nodes if n.get('t') != 'Kosoto Gari']
try:
    bridge.build_alias_index(nodes)
except SystemExit as failure:
    assert 'Kosoto Gari' in str(failure) and 'expected one alias site' in str(failure)
else:
    raise AssertionError('missing alias site emitted successfully with JOIN_STRICT=0')
`);
});
