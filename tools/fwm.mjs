#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData, validateData, decayData, scoreData, isValidDate } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA = path.resolve(here, '..', 'examples');
const DATA_FILES = ['state.json', 'events.jsonl', 'predictions.jsonl', 'revisions.jsonl', 'structure.json'];
const VERSION = JSON.parse(fs.readFileSync(path.resolve(here, '..', 'package.json'), 'utf8')).version;

const n3 = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(3));
const n2 = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(2));
const pct = (v) => (v === null || v === undefined ? '—' : Math.round(v * 100) + '%');
const ci = (c, digits = 3) => (c ? '[' + Number(c.low).toFixed(digits) + ', ' + Number(c.high).toFixed(digits) + ']' : '—');

class UsageError extends Error {}

const HELP = [
  'Falsifiable World Model — reference tools',
  '',
  '  node tools/fwm.mjs validate [--data DIR] [--json]',
  '  node tools/fwm.mjs decay    [--data DIR] [--as-of YYYY-MM-DD] [--json]',
  '  node tools/fwm.mjs score    [--data DIR] [--json]',
  '  node tools/fwm.mjs demo     [--data DIR] [--as-of YYYY-MM-DD] [--json]',
  '  node tools/fwm.mjs init     [DIR] [--force]',
  '  node tools/fwm.mjs version',
  '',
  "  --data defaults to this repository's examples/ directory.",
  '  validate exits 1 on data errors and 2 on usage errors.',
  '  decay and score refuse to run on invalid data.',
  '  init copies a starter dataset to DIR (default: ./fwm-data).'
].join('\n');

function localToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function parse(argv) {
  const opts = { json: false, force: false, help: false, version: false, data: undefined, asOf: undefined };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') { opts.json = true; continue; }
    if (arg === '--force') { opts.force = true; continue; }
    if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
    if (arg === '--version' || arg === '-v') { opts.version = true; continue; }
    if (arg.startsWith('--data=')) {
      opts.data = arg.slice('--data='.length);
      if (!opts.data) throw new UsageError('--data requires a value');
      continue;
    }
    if (arg === '--data') {
      const value = argv[++i];
      if (value === undefined || value.startsWith('--')) throw new UsageError('--data requires a value');
      opts.data = value;
      continue;
    }
    if (arg.startsWith('--as-of=')) {
      opts.asOf = arg.slice('--as-of='.length);
      if (!opts.asOf) throw new UsageError('--as-of requires a value');
      continue;
    }
    if (arg === '--as-of') {
      const value = argv[++i];
      if (value === undefined || value.startsWith('--')) throw new UsageError('--as-of requires a value');
      opts.asOf = value;
      continue;
    }
    if (arg.startsWith('-')) throw new UsageError('unknown option ' + arg);
    positional.push(arg);
  }
  return { opts, positional };
}

function printValidation(v, out, json) {
  if (json) {
    out(JSON.stringify(v, null, 2));
    return;
  }
  const s = v.stats || {};
  out('FWM validate — ' + path.resolve(v.dataDir || ''));
  out('  variables ' + s.variables + ' (gates ' + s.gates + ', pending ' + s.pending + ')  events ' + s.events + ' (active ' + s.activeEvents + ', rejected ' + s.rejectedEvents + ')');
  out('  predictions ' + s.predictions + ' (resolved ' + s.resolved + ', open ' + s.open + ', void ' + s.void + ')  revisions ' + s.revisions);
  out('  couplings ' + s.couplings + '  loops ' + s.loops + '  thresholds ' + s.thresholds + '  scenarios ' + s.scenarios);
  if (v.errors.length) {
    out('\nerrors (' + v.errors.length + '):');
    for (const e of v.errors) out('  - ' + e);
  }
  if (v.warnings.length) {
    out('\nwarnings (' + v.warnings.length + '):');
    for (const w of v.warnings) out('  - ' + w);
  }
  if (v.ok) out('\nPASS — data satisfies the five commitments.');
  else out('\nFAIL — ' + v.errors.length + ' error(s).');
}

function printDecay(d, out, json) {
  if (json) {
    out(JSON.stringify(d, null, 2));
    return;
  }
  out('FWM decay — as of ' + d.asOf);
  if (!d.variables.length) {
    out('  no live event pressure.');
  } else {
    out('\nnet pressure by variable:');
    for (const v of d.variables) {
      const active = v.contributions.filter((c) => c.status === 'active').length;
      const pending = v.contributions.filter((c) => c.status === 'pending').length;
      const undetermined = v.contributions.filter((c) => c.status === 'undetermined').length;
      const notes = [];
      if (pending) notes.push('pending ' + pending);
      if (undetermined) notes.push('undetermined ' + undetermined);
      out('  ' + v.id.padEnd(6) + ' pressure ' + n3(v.pressure).padStart(8) + '   from ' + active + ' active pathway(s)' + (notes.length ? '  (' + notes.join(', ') + ')' : ''));
      for (const c of v.contributions.slice(0, 4)) {
        if (c.status === 'pending') {
          out('        ' + c.eventId + '  PENDING  effective in ' + c.daysUntilActive + 'd (lag ' + c.lagDays + 'd)');
        } else if (c.status === 'undetermined') {
          out('        ' + c.eventId + '  UNDETERMINED  sign ±  effective age ' + c.effectiveAgeDays + 'd');
        } else {
          out('        ' + c.eventId + '  p=' + n3(c.pressure).padStart(8) + '  decay=' + n2(c.decay) + '  effAge=' + c.effectiveAgeDays + 'd (lag ' + c.lagDays + 'd)');
        }
      }
    }
  }
  if (d.events.length) {
    out('\nmost persistent events:');
    for (const e of d.events.slice(0, 5)) {
      const extra = [e.pending ? 'pending ' + e.pending : '', e.undetermined ? 'undetermined ' + e.undetermined : ''].filter(Boolean).join(', ');
      out('  ' + e.id + '  decay ' + n2(e.decay) + '  age ' + e.ageDays + 'd / half-life ' + e.halfLifeDays + 'd  pressure ' + n3(e.pressure) + (extra ? '  (' + extra + ')' : ''));
    }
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
      out('  ' + r.id + '  binary p=' + n2(r.probability) + '  outcome=' + r.outcome + '  Brier=' + n3(r.brier) + '  logLoss=' + n3(r.logLoss));
    } else if (r.type === 'direction') {
      out('  ' + r.id + '  direction ' + r.direction + ' p=' + n2(r.probability) + '  outcome=' + r.outcome + '  ' + (r.hit ? 'HIT' : 'MISS') + '  Brier=' + n3(r.brier) + '  logLoss=' + n3(r.logLoss));
    } else {
      out('  ' + r.id + '  interval [' + r.interval[0] + ', ' + r.interval[1] + ']@' + Math.round(r.confidence * 100) + '%  outcome=' + r.outcome + '  IS=' + n2(r.intervalScore) + '  ' + (r.covered ? 'covered' : 'MISSED'));
    }
  }
  const m = s.summary;
  out('\nsummary:');
  out('  Brier n=' + m.nBrier + '  mean=' + n3(m.meanBrier) + '  bootstrap 95% CI=' + ci(m.meanBrierCI) + (m.insufficientBrier ? '  (n<5: indicative only)' : ''));
  out('  log loss n=' + m.nBrier + '  mean=' + n3(m.meanLogLoss) + '  bootstrap 95% CI=' + ci(m.meanLogLossCI));
  out('  interval n=' + m.nInterval + '  mean IS=' + n2(m.meanInterval) + '  coverage=' + pct(m.coverage) + '  coverage 95% CI=' + (m.coverageCI ? '[' + pct(m.coverageCI[0]) + ', ' + pct(m.coverageCI[1]) + ']' : '—') + (m.insufficientInterval ? '  (n<5: indicative only)' : ''));
  out('  calibration ECE=' + n3(m.ece) + (m.insufficientCalibration ? '  (n<20: indicative only)' : ''));
  if (s.skill) {
    out('  Brier skill vs baseline n=' + s.skill.n + '  model=' + n3(s.skill.modelBrier) + '  baseline=' + n3(s.skill.baselineBrier) + '  BSS=' + n3(s.skill.brierSkillScore) + '  bootstrap 95% CI=' + ci(s.skill.bssCI));
    out('  log-loss skill vs baseline  model=' + n3(s.skill.modelLogLoss) + '  baseline=' + n3(s.skill.baselineLogLoss) + '  skill=' + n3(s.skill.logLossSkillScore) + '  bootstrap 95% CI=' + ci(s.skill.logLossSkillCI));
  }
  out('\ncalibration bins:');
  for (const b of s.calibration) {
    out('  ' + n2(b.lo) + '–' + n2(b.hi) + '  n=' + b.n + '  forecast=' + n2(b.meanForecast) + '  observed=' + n2(b.observed) + '  95% CI=' + (b.observedCI ? '[' + n2(b.observedCI[0]) + ', ' + n2(b.observedCI[1]) + ']' : '—'));
  }
  if (s.warnings.length) {
    out('\nwarnings:');
    for (const w of s.warnings) out('  - ' + w);
  }
}

function initData(target, force, opts, out) {
  if (opts.data !== undefined) throw new UsageError('init does not accept --data; pass the target directory as a positional argument');
  const dir = path.resolve(target);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0 && !force) {
    throw new Error('refusing to write into non-empty directory ' + dir + ' (use --force to overwrite the five data files)');
  }
  fs.mkdirSync(dir, { recursive: true });
  for (const file of DATA_FILES) {
    fs.copyFileSync(path.join(DEFAULT_DATA, file), path.join(dir, file));
  }
  out('created starter dataset in ' + dir);
  out('  ' + DATA_FILES.join(', '));
  out('next: node tools/fwm.mjs validate --data ' + JSON.stringify(dir));
  return 0;
}

function loadAndValidate(dataDir) {
  const data = loadData(dataDir);
  const validation = validateData(data);
  validation.dataDir = data.dir;
  return { data, validation };
}

function run(argv, out, err) {
  const { opts, positional } = parse(argv);
  if (opts.version) { out(VERSION); return 0; }
  if (opts.help) { out(HELP); return 0; }

  const cmd = positional[0] || 'help';
  if (cmd === 'help') { out(HELP); return 0; }
  if (cmd === 'version') { out(VERSION); return 0; }

  if (cmd === 'init') {
    if (positional.length > 2) throw new UsageError('init accepts at most one directory');
    return initData(positional[1] || 'fwm-data', opts.force, opts, out);
  }

  if (!['validate', 'decay', 'score', 'demo'].includes(cmd)) {
    throw new UsageError('unknown command "' + cmd + '"; try: node tools/fwm.mjs help');
  }
  if (positional.length > 1) throw new UsageError('unexpected argument "' + positional[1] + '"');
  const dataDir = opts.data || DEFAULT_DATA;
  const asOf = opts.asOf || localToday();
  if (!isValidDate(asOf)) throw new UsageError('--as-of must be a valid YYYY-MM-DD date, got ' + JSON.stringify(asOf));

  if (cmd === 'validate') {
    const { validation } = loadAndValidate(dataDir);
    printValidation(validation, out, opts.json);
    return validation.ok ? 0 : 1;
  }

  if (cmd === 'decay' || cmd === 'score' || cmd === 'demo') {
    const { data, validation } = loadAndValidate(dataDir);
    if (!validation.ok) {
      printValidation(validation, out, opts.json);
      err('refusing to run ' + cmd + ' on invalid data; run validate first');
      return 1;
    }
    if (cmd === 'decay') {
      printDecay(decayData(data, asOf), out, opts.json);
      return 0;
    }
    if (cmd === 'score') {
      printScore(scoreData(data), out, opts.json);
      return 0;
    }
    if (opts.json) {
      out(JSON.stringify({ validation, decay: decayData(data, asOf), score: scoreData(data) }, null, 2));
      return 0;
    }
    printValidation(validation, out, false);
    out('\n' + '─'.repeat(64) + '\n');
    printDecay(decayData(data, asOf), out, false);
    out('\n' + '─'.repeat(64) + '\n');
    printScore(scoreData(data), out, false);
    return 0;
  }
  return 0;
}

export function main(argv = process.argv.slice(2), out = (s) => console.log(s), err = (s) => console.error(s)) {
  try {
    return run(argv, out, err);
  } catch (e) {
    if (e instanceof UsageError) {
      err('usage error: ' + e.message);
      err('run "node tools/fwm.mjs help" for usage');
      return 2;
    }
    err('error: ' + e.message);
    return 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = main();
