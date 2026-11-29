#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData, validateData, decayData, scoreData } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA = path.resolve(here, '..', 'examples');
const n3 = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(3));
const n2 = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(2));

function printValidation(v, out, json) {
  if (json) {
    out(JSON.stringify(v, null, 2));
    return;
  }
  const s = v.stats || {};
  out('FWM validate — ' + path.resolve(v.dataDir || ''));
  out('  variables ' + s.variables + ' (gates ' + s.gates + ', pending ' + s.pending + ')  events ' + s.events + ' (active ' + s.activeEvents + ')');
  out('  predictions ' + s.predictions + ' (resolved ' + s.resolved + ', open ' + s.open + ', void ' + s.void + ')  revisions ' + s.revisions);
  out('  couplings ' + s.couplings + '  loops ' + s.loops + '  thresholds ' + s.thresholds + '  scenarios ' + s.scenarios);
  if (v.warnings.length) {
    out('\nwarnings (' + v.warnings.length + '):');
    for (const w of v.warnings) out('  - ' + w);
  }
  if (v.ok) {
    out('\nPASS — data satisfies the five commitments.');
  } else {
    out('\nerrors (' + v.errors.length + '):');
    for (const e of v.errors) out('  - ' + e);
    out('\nFAIL — ' + v.errors.length + ' error(s).');
  }
}

function printDecay(d, out, json) {
  if (json) {
    out(JSON.stringify(d, null, 2));
    return;
  }
  out('FWM decay — as of ' + d.asOf);
  if (!d.variables.length) {
    out('  no live event pressure.');
    return;
  }
  out('\nnet pressure by variable:');
  for (const v of d.variables) {
    out('  ' + v.id.padEnd(6) + ' pressure ' + n3(v.pressure).padStart(8) + '   from ' + v.contributions.length + ' event(s)');
    for (const c of v.contributions.slice(0, 3)) {
      out('        ' + c.eventId + '  p=' + n3(c.pressure).padStart(8) + '  decay=' + n2(c.decay) + '  age=' + c.ageDays + 'd');
    }
  }
  out('\nmost persistent events:');
  for (const e of d.events.slice(0, 5)) {
    out('  ' + e.id + '  decay ' + n2(e.decay) + '  age ' + e.ageDays + 'd / half-life ' + e.halfLifeDays + 'd  pressure ' + n3(e.pressure));
  }
  if (d.warnings.length) {
    out('\nwarnings:');
    for (const w of d.warnings) out('  - ' + w);
  }
}

function printScore(s, out, json) {
  if (json) {
    out(JSON.stringify(s, null, 2));
    return;
  }
  out('FWM score — resolved predictions');
  if (!s.results.length) {
    out('  no resolved predictions.');
    return;
  }
  out('\nper prediction:');
  for (const r of s.results) {
    if (r.type === 'binary') {
      out('  ' + r.id + '  binary p=' + n2(r.probability) + '  outcome=' + r.outcome + '  Brier=' + n3(r.brier));
    } else if (r.type === 'direction') {
      out('  ' + r.id + '  direction ' + r.direction + ' p=' + n2(r.probability) + '  outcome=' + r.outcome + '  ' + (r.hit ? 'HIT' : 'MISS') + '  Brier=' + n3(r.brier));
    } else {
      out('  ' + r.id + '  interval [' + r.interval[0] + ', ' + r.interval[1] + ']@' + Math.round(r.confidence * 100) + '%  outcome=' + r.outcome + '  IS=' + n2(r.intervalScore) + '  ' + (r.covered ? 'covered' : 'MISSED'));
    }
  }
  const m = s.summary;
  out('\nsummary:');
  out('  Brier n=' + m.nBrier + '  mean=' + n3(m.meanBrier) + (m.insufficientBrier ? '  (n<5: indicative only)' : ''));
  out('  interval n=' + m.nInterval + '  mean IS=' + n2(m.meanInterval) + '  coverage=' + (m.coverage === null ? '—' : Math.round(m.coverage * 100) + '%') + (m.insufficientInterval ? '  (n<5: indicative only)' : ''));
  out('  calibration ECE=' + n3(m.ece));
  if (s.skill) {
    out('  skill vs baseline n=' + s.skill.n + '  model=' + n3(s.skill.modelBrier) + '  baseline=' + n3(s.skill.baselineBrier) + '  BSS=' + n3(s.skill.brierSkillScore));
  }
  out('\ncalibration bins:');
  for (const b of s.calibration) {
    out('  ' + n2(b.lo) + '–' + n2(b.hi) + '  n=' + b.n + '  forecast=' + n2(b.meanForecast) + '  observed=' + n2(b.observed));
  }
  if (s.warnings.length) {
    out('\nwarnings:');
    for (const w of s.warnings) out('  - ' + w);
  }
}

function flag(argv, name, fallback) {
  const i = argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

export function main(argv = process.argv.slice(2), out = (s) => console.log(s), err = (s) => console.error(s)) {
  const cmd = argv[0] || 'help';
  const dataDir = flag(argv, 'data', DEFAULT_DATA);
  const asOf = flag(argv, 'as-of', new Date().toISOString().slice(0, 10));
  const json = argv.includes('--json');

  const load = () => {
    try {
      return loadData(dataDir);
    } catch (e) {
      throw new Error(e.message);
    }
  };
  const checkAsOf = () => {
    if (typeof asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
      throw new Error('--as-of must be YYYY-MM-DD, got ' + JSON.stringify(asOf));
    }
  };

  if (cmd === 'validate') {
    const data = load();
    const v = validateData(data);
    v.dataDir = data.dir;
    printValidation(v, out, json);
    return v.ok ? 0 : 1;
  }

  if (cmd === 'decay') {
    checkAsOf();
    const data = load();
    const v = validateData(data);
    if (!v.ok) {
      v.dataDir = data.dir;
      printValidation(v, out, json);
      err('refusing to compute decay on invalid data; run validate first');
      return 1;
    }
    printDecay(decayData(data, asOf), out, json);
    return 0;
  }

  if (cmd === 'score') {
    const data = load();
    const v = validateData(data);
    if (!v.ok) {
      v.dataDir = data.dir;
      printValidation(v, out, json);
      err('refusing to score invalid data; run validate first');
      return 1;
    }
    printScore(scoreData(data), out, json);
    return 0;
  }

  if (cmd === 'demo') {
    checkAsOf();
    const data = load();
    const v = validateData(data);
    v.dataDir = data.dir;
    if (json) {
      const outObj = { validation: v };
      if (v.ok) {
        outObj.decay = decayData(data, asOf);
        outObj.score = scoreData(data);
      }
      out(JSON.stringify(outObj, null, 2));
      return v.ok ? 0 : 1;
    }
    printValidation(v, out, false);
    if (!v.ok) return 1;
    out('\n' + '─'.repeat(64) + '\n');
    printDecay(decayData(data, asOf), out, false);
    out('\n' + '─'.repeat(64) + '\n');
    printScore(scoreData(data), out, false);
    return 0;
  }

  if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
    out('Falsifiable World Model — reference tools');
    out('');
    out('  node tools/fwm.mjs validate [--data DIR] [--json]');
    out('  node tools/fwm.mjs decay    [--data DIR] [--as-of YYYY-MM-DD] [--json]');
    out('  node tools/fwm.mjs score    [--data DIR] [--json]');
    out('  node tools/fwm.mjs demo     [--data DIR] [--as-of YYYY-MM-DD] [--json]');
    out('');
    out("  --data defaults to this repository's examples/ directory. validate exits 1 on errors.");
    out('  decay and score refuse to run on invalid data.');
    return 0;
  }

  throw new Error('unknown command "' + cmd + '"; try: node tools/fwm.mjs help');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    process.exitCode = main();
  } catch (e) {
    console.error('error: ' + e.message);
    process.exitCode = 1;
  }
}
