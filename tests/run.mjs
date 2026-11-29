import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  loadData, validateData, decayData, scoreData,
  isValidDate, isValidPointInTime, logLoss, wilsonInterval
} from '../tools/lib.mjs';
import { main } from '../tools/fwm.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const examples = path.join(root, 'examples');
// Keep relative --data arguments stable when the test file is invoked by absolute path.
process.chdir(root);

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

function clone() {
  return structuredClone(data);
}

function assertInvalid(mutator, needle) {
  const bad = clone();
  mutator(bad);
  const v = validateData(bad);
  assert.equal(v.ok, false, 'expected validation to fail');
  assert.ok(v.errors.some((e) => e.includes(needle)), 'missing error: ' + needle + '\n' + v.errors.join('\n'));
}

const data = loadData(examples);

test('example data validates', () => {
  const v = validateData(data);
  assert.equal(v.ok, true, v.errors.join('; '));
  assert.equal(v.errors.length, 0);
});

test('example counts include the rejected event', () => {
  const v = validateData(data);
  assert.equal(v.stats.variables, 9);
  assert.equal(v.stats.events, 6);
  assert.equal(v.stats.activeEvents, 5);
  assert.equal(v.stats.rejectedEvents, 1);
  assert.equal(v.stats.predictions, 9);
  assert.equal(v.stats.resolved, 6);
  assert.equal(v.stats.open, 2);
  assert.equal(v.stats.void, 1);
  assert.equal(v.stats.loops, 2);
  assert.equal(v.stats.couplings, 7);
});

test('decay: lag delays the inference pathway', () => {
  const d = decayData(data, '2026-11-29');
  const t1 = d.variables.find((v) => v.id === 'T1');
  assert.ok(t1, 'T1 has pressure');
  approx(t1.pressure, -0.253, 0.0015);
  const contribution = t1.contributions[0];
  assert.equal(contribution.effectiveAgeDays, 112);
  assert.equal(contribution.lagDays, 30);
  approx(contribution.decay, 0.75, 0.003);
});

test('decay: event pressure is the sum of its active pathways', () => {
  const d = decayData(data, '2026-11-29');
  const ev = d.events.find((e) => e.id === 'EV-20260710-003');
  assert.ok(ev);
  approx(ev.pressure, -0.174, 0.0015);
  assert.equal(ev.pending, 0);
  assert.equal(ev.undetermined, 0);
});

test('decay: lagged pathways are pending, not silently applied', () => {
  const d = decayData(data, '2026-11-29');
  assert.equal(d.pending.length, 7);
  assert.ok(d.pending.every((p) => p.status === 'pending' && p.pressure === 0 && p.daysUntilActive > 0));
  const t3 = d.variables.find((v) => v.id === 'T3');
  const pending = t3.contributions.filter((c) => c.status === 'pending');
  assert.equal(pending.length, 3);
  assert.ok(pending.every((c) => c.decay === null && c.pressure === 0));
});

test('decay: pending pathways become active later', () => {
  const later = decayData(data, '2027-11-29');
  assert.ok(later.pending.length < decayData(data, '2026-11-29').pending.length);
  const e1 = later.variables.find((v) => v.id === 'E1');
  assert.ok(e1.pressure < 0, 'E1 pressure turns negative when EV-20260402-002 lag elapses');
});

test('decay: a ± pathway is retained as undetermined', () => {
  const bad = clone();
  bad.events[2].value.pathways[0].sign = '±';
  const v = validateData(bad);
  assert.equal(v.ok, true, v.errors.join('; '));
  const d = decayData(bad, '2026-11-29');
  assert.equal(d.undetermined.length, 1);
  const c2 = d.variables.find((v) => v.id === 'T1').contributions.find((x) => x.eventId === 'EV-20260710-003');
  assert.equal(c2.status, 'undetermined');
  assert.equal(c2.pressure, 0);
});

test('decay: rejected events never enter the ledger', () => {
  const d = decayData(data, '2026-11-29');
  assert.equal(d.events.some((e) => e.id === 'EV-20261112-006'), false);
  assert.equal(d.variables.some((v) => v.contributions.some((c) => c.eventId === 'EV-20261112-006')), false);
});

test('decay: invalid as-of dates are refused', () => {
  assert.throws(() => decayData(data, '2026-02-31'), /invalid date/);
});

test('dates: strict calendar checks', () => {
  assert.equal(isValidDate('2024-02-29'), true);
  assert.equal(isValidDate('2026-02-31'), false);
  assert.equal(isValidDate('2026-13-01'), false);
  assert.equal(isValidDate('2026-00-10'), false);
  assert.equal(isValidPointInTime('2026-11'), true);
  assert.equal(isValidPointInTime('2026-Q3'), true);
  assert.equal(isValidPointInTime('2026-11-31'), false);
});

test('validation rejects a calendar-invalid state date', () => {
  const bad = clone();
  bad.state.asOf = '2026-02-31';
  const v = validateData(bad);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some((e) => e.includes('valid calendar date')));
});

test('validation accepts month and quarter timestamps', () => {
  const bad = clone();
  bad.state.asOf = '2026-Q3';
  bad.state.variables[0].asOf = '2026-11';
  const v = validateData(bad);
  assert.equal(v.ok, true, v.errors.join('; '));
});

test('validation rejects prototype keys as evidence grades', () => {
  assertInvalid((d) => { d.events[0].value.evidence.sourceReliability = 'toString'; }, 'sourceReliability must be A–F');
});

test('validation rejects negative and oversized elasticity', () => {
  assertInvalid((d) => { d.events[0].value.pathways[0].elasticity = -0.1; }, 'elasticity must be null or a number in [0, 2]');
  assertInvalid((d) => { d.events[0].value.pathways[0].elasticity = 2.1; }, 'elasticity must be null or a number in [0, 2]');
});

test('validation rejects a rejected event that carries pathways', () => {
  assertInvalid((d) => {
    d.events[5].value.pathways = [structuredClone(d.events[0].value.pathways[0])];
  }, 'a rejected event must not carry pathways');
});

test('validation rejects a rejected event without a reason', () => {
  assertInvalid((d) => { delete d.events[5].value.rejectionReason; }, 'requires rejectionReason');
});

test('validation rejects an active event with no pathways', () => {
  assertInvalid((d) => { d.events[0].value.pathways = []; }, 'pathways must contain at least one mounted pathway');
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

test('score: log loss values and mean', () => {
  assert.ok(Math.abs(logLoss(0.7, 1) - 0.3566749439) < 1e-8);
  assert.ok(Math.abs(logLoss(0.4, 0) - 0.5108256238) < 1e-8);
  assert.ok(Math.abs(logLoss(0, 1) - 34.5387763949) < 1e-6);
  const s = scoreData(data);
  approx(s.summary.meanLogLoss, 0.391628934, 1e-7);
  assert.ok(s.summary.meanLogLossCI.low <= s.summary.meanLogLoss);
  assert.ok(s.summary.meanLogLossCI.high >= s.summary.meanLogLoss);
});

test('score: bootstrap intervals are present and deterministic', () => {
  const a = scoreData(data).summary;
  const b = scoreData(data).summary;
  assert.ok(a.meanBrierCI && a.meanBrierCI.reps === 2000);
  assert.ok(a.meanBrierCI.low <= a.meanBrier && a.meanBrier <= a.meanBrierCI.high);
  assert.deepEqual(a.meanBrierCI, b.meanBrierCI);
  assert.deepEqual(a.meanLogLossCI, b.meanLogLossCI);
});

test('score: interval score and coverage', () => {
  const s = scoreData(data);
  const p4 = s.results.find((r) => r.id === 'P-2026-0004');
  approx(p4.intervalScore, 30);
  assert.equal(p4.covered, true);
  assert.equal(s.summary.coverage, 1);
  assert.ok(s.summary.coverageCI[0] <= 1 && s.summary.coverageCI[1] === 1);
});

test('score: baseline skill and its interval', () => {
  const s = scoreData(data);
  assert.ok(s.skill);
  approx(s.skill.brierSkillScore, 0.568);
  approx(s.skill.logLossSkillScore, 0.435, 0.01);
  assert.ok(s.skill.bssCI.low <= s.skill.brierSkillScore && s.skill.bssCI.high >= s.skill.brierSkillScore);
  assert.ok(s.skill.logLossSkillCI.low <= s.skill.logLossSkillScore && s.skill.logLossSkillCI.high >= s.skill.logLossSkillScore);
});

test('score: ECE is reported with an insufficiency warning', () => {
  const s = scoreData(data);
  approx(s.summary.ece, 0.32);
  assert.equal(s.summary.insufficientCalibration, true);
  assert.ok(s.warnings.some((w) => w.includes('<20')));
  assert.ok(s.calibration.every((b) => Array.isArray(b.observedCI)));
});

test('wilson interval has the expected bounds', () => {
  const ci = wilsonInterval(0, 5);
  approx(ci[0], 0);
  approx(ci[1], 0.4345, 0.001);
  assert.equal(wilsonInterval(0, 0), null);
});

test('validation rejects an unmounted pathway', () => {
  assertInvalid((d) => { d.events[0].value.pathways[0].to = 'NOPE'; }, 'to must reference a state variable');
});

test('validation rejects a falsifier that is too short', () => {
  assertInvalid((d) => { d.events[0].value.falsifier = 'no'; }, 'falsifier must be at least 12 characters');
});

test('validation rejects a wrong loop polarity', () => {
  assertInvalid((d) => {
    d.structure.loops[0].polarity = d.structure.loops[0].polarity === 'reinforcing' ? 'balancing' : 'reinforcing';
  }, 'declared polarity');
});

test('validation rejects a binary prediction without probability', () => {
  assertInvalid((d) => { delete d.predictions[0].value.probability; }, 'binary requires probability');
});

test('schemas parse and encode the v0.2 contract', () => {
  const schemaDir = path.join(root, 'schema');
  for (const file of fs.readdirSync(schemaDir)) {
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(schemaDir, file), 'utf8')), file);
  }
  const eventSchema = JSON.parse(fs.readFileSync(path.join(schemaDir, 'event.schema.json'), 'utf8'));
  assert.ok(eventSchema.properties.status.enum.includes('rejected'));
  assert.equal(eventSchema.properties.pathways.items.properties.elasticity.maximum, 2);
  assert.ok(Array.isArray(eventSchema.allOf));
  const stateSchema = JSON.parse(fs.readFileSync(path.join(schemaDir, 'state.schema.json'), 'utf8'));
  assert.ok(stateSchema.$id.endsWith('/state.schema.json'));
});

test('package metadata points at real files', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '0.2.0');
  assert.equal(pkg.type, 'module');
  assert.ok(fs.existsSync(path.join(root, pkg.types)));
  assert.ok(fs.existsSync(path.join(root, pkg.exports['.'].import)));
  assert.ok(fs.existsSync(path.join(root, pkg.bin.fwm)));
  assert.ok(pkg.files.includes('types/'));
});

test('CLI validate on examples exits 0 and prints PASS', () => {
  const r = runCli(['validate', '--data', examples]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('PASS'));
  assert.ok(r.out.includes('rejected 1'));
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
  assert.equal(parsed.validation.stats.events, 6);
  assert.ok(parsed.decay.variables.length > 0);
  assert.ok(parsed.decay.pending.length > 0);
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

test('CLI rejects a malformed or calendar-invalid --as-of', () => {
  let r = runCli(['decay', '--as-of', '29-11-2026']);
  assert.equal(r.code, 2);
  assert.ok(r.err.includes('valid YYYY-MM-DD'));
  r = runCli(['decay', '--as-of', '2026-02-31']);
  assert.equal(r.code, 2);
});

test('CLI rejects a flag without a value', () => {
  const r = runCli(['validate', '--data']);
  assert.equal(r.code, 2);
  assert.ok(r.err.includes('--data requires a value'));
});

test('CLI rejects unknown options and commands', () => {
  let r = runCli(['validate', '--nope']);
  assert.equal(r.code, 2);
  assert.ok(r.err.includes('unknown option'));
  r = runCli(['explode']);
  assert.equal(r.code, 2);
  assert.ok(r.err.includes('unknown command'));
});

test('CLI --version and version exit 0', () => {
  let r = runCli(['--version']);
  assert.equal(r.code, 0);
  assert.equal(r.out.trim(), '0.2.0');
  r = runCli(['version']);
  assert.equal(r.code, 0);
  assert.equal(r.out.trim(), '0.2.0');
});

test('CLI init creates a working starter dataset', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fwm-init-'));
  const target = path.join(tmp, 'model');
  try {
    const r = runCli(['init', target]);
    assert.equal(r.code, 0, r.err);
    for (const file of ['state.json', 'events.jsonl', 'predictions.jsonl', 'revisions.jsonl', 'structure.json']) {
      assert.ok(fs.existsSync(path.join(target, file)), file);
    }
    const v = runCli(['validate', '--data', target]);
    assert.equal(v.code, 0);
    assert.ok(v.out.includes('PASS'));
    const again = runCli(['init', target]);
    assert.equal(again.code, 1);
    assert.ok(again.err.includes('non-empty'));
    const forced = runCli(['init', target, '--force']);
    assert.equal(forced.code, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('CLI score prints log loss and bootstrap intervals', () => {
  const r = runCli(['score', '--data=' + examples]);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('log loss'));
  assert.ok(r.out.includes('bootstrap 95% CI'));
  assert.ok(r.out.includes('BSS=0.568'));
});

test('CLI help exits 0', () => {
  const r = runCli(['help']);
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('node tools/fwm.mjs validate'));
  assert.ok(r.out.includes('init'));
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) {
  for (const f of failures) {
    console.error('\n--- ' + f.name + ' ---\n' + (f.error && f.error.stack ? f.error.stack : f.error));
  }
  process.exit(1);
}
