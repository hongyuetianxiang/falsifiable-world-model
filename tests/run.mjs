import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadData, validateData, decayData, scoreData } from '../tools/lib.mjs';
import { main } from '../tools/fwm.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const examples = path.resolve(here, '..', 'examples');
// Keep relative --data arguments stable when the test file is invoked by absolute path.
process.chdir(path.resolve(here, '..'));

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    failures.push({ name, error: e });
    console.log('FAIL ' + name);
  }
}

function approx(actual, expected, eps = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= eps, 'expected ' + expected + ', got ' + actual);
}

function runCli(args) {
  const out = [];
  const err = [];
  let code = 0;
  try {
    code = main(args, (s) => out.push(String(s)), (s) => err.push(String(s)));
  } catch (e) {
    err.push(e.message);
    code = 1;
  }
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const data = loadData(examples);

test('example data validates', () => {
  const v = validateData(data);
  assert.equal(v.ok, true, v.errors.join('; '));
  assert.equal(v.errors.length, 0);
});

test('example counts are stable', () => {
  const v = validateData(data);
  assert.equal(v.stats.variables, 9);
  assert.equal(v.stats.events, 5);
  assert.equal(v.stats.predictions, 9);
  assert.equal(v.stats.resolved, 6);
  assert.equal(v.stats.open, 2);
  assert.equal(v.stats.void, 1);
  assert.equal(v.stats.loops, 2);
  assert.equal(v.stats.couplings, 7);
});

test('decay: T1 pressure at 2026-11-29', () => {
  const d = decayData(data, '2026-11-29');
  const t1 = d.variables.find((v) => v.id === 'T1');
  assert.ok(t1, 'T1 has pressure');
  approx(t1.pressure, -0.234, 0.0015);
  const ev = d.events.find((e) => e.id === 'EV-20260710-003');
  approx(ev.decay, 0.69, 0.01);
});

test('decay: pressure fades with time', () => {
  const early = decayData(data, '2026-11-29').variables.find((v) => v.id === 'T1').pressure;
  const late = decayData(data, '2027-11-29').variables.find((v) => v.id === 'T1').pressure;
  assert.ok(Math.abs(late) < Math.abs(early));
});

test('score: binary Brier values', () => {
  const s = scoreData(data);
  const byId = new Map(s.results.map((r) => [r.id, r]));
  approx(byId.get('P-2026-0003').brier, 0.09);
  approx(byId.get('P-2026-0005').brier, 0.16);
  approx(byId.get('P-2026-0006').brier, 0.16);
  approx(byId.get('P-2026-0007').brier, 0.04);
  approx(byId.get('P-2026-0008').brier, 0.09);
  approx(s.summary.meanBrier, 0.108);
});

test('score: interval score and coverage', () => {
  const s = scoreData(data);
  const p4 = s.results.find((r) => r.id === 'P-2026-0004');
  approx(p4.intervalScore, 30);
  assert.equal(p4.covered, true);
  assert.equal(s.summary.coverage, 1);
});

test('score: baseline skill score', () => {
  const s = scoreData(data);
  assert.ok(s.skill);
  approx(s.skill.brierSkillScore, 0.568);
});

test('validation rejects an unmounted pathway', () => {
  const bad = structuredClone(data);
  bad.events[0].value.pathways[0].to = 'NOPE';
  const v = validateData(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('to must reference a state variable')));
});

test('validation rejects a falsifier that is too short', () => {
  const bad = structuredClone(data);
  bad.events[0].value.falsifier = 'no';
  const v = validateData(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('falsifier must be at least 12 characters')));
});

test('validation rejects a wrong loop polarity', () => {
  const bad = structuredClone(data);
  bad.structure.loops[0].polarity = bad.structure.loops[0].polarity === 'reinforcing' ? 'balancing' : 'reinforcing';
  const v = validateData(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('declared polarity')));
});

test('validation rejects a binary prediction without probability', () => {
  const bad = structuredClone(data);
  delete bad.predictions[0].value.probability;
  const v = validateData(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('binary requires probability')));
});

test('CLI validate on examples exits 0 and prints PASS', () => {
  const r = runCli(['validate', '--data', examples]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('PASS'));
});

test('CLI validate on broken data exits 1 and prints FAIL', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fwm-test-'));
  try {
    fs.cpSync(examples, tmp, { recursive: true });
    const evPath = path.join(tmp, 'events.jsonl');
    const lines = fs.readFileSync(evPath, 'utf8').trim().split(/\r?\n/);
    const first = JSON.parse(lines[0]);
    first.pathways[0].to = 'NOPE';
    lines[0] = JSON.stringify(first);
    fs.writeFileSync(evPath, lines.join('\n') + '\n');
    const r = runCli(['validate', '--data', tmp]);
    assert.equal(r.code, 1);
    assert.ok(r.out.includes('FAIL'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('CLI demo --json returns machine-readable sections', () => {
  const r = runCli(['demo', '--as-of', '2026-11-29', '--json']);
  assert.equal(r.code, 0);
  const parsed = JSON.parse(r.out);
  assert.equal(parsed.validation.ok, true);
  assert.ok(parsed.decay.variables.length > 0);
  assert.ok(parsed.score.results.length > 0);
});

test('CLI demo does not depend on the caller cwd', () => {
  const old = process.cwd();
  try {
    process.chdir(os.tmpdir());
    const r = runCli(['demo', '--as-of', '2026-11-29', '--json']);
    assert.equal(r.code, 0);
    assert.equal(JSON.parse(r.out).validation.ok, true);
  } finally {
    process.chdir(old);
  }
});

test('CLI rejects a malformed --as-of', () => {
  const r = runCli(['decay', '--as-of', '29-11-2026']);
  assert.equal(r.code, 1);
  assert.ok(r.err.includes('--as-of must be YYYY-MM-DD'));
});

test('CLI help exits 0', () => {
  const r = runCli(['help']);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('node tools/fwm.mjs validate'));
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  for (const f of failures) {
    console.error('\n--- ' + f.name + ' ---\n' + (f.error && f.error.stack ? f.error.stack : f.error));
  }
  process.exit(1);
}
