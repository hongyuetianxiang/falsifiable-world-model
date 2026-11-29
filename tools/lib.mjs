import fs from 'node:fs';
import path from 'node:path';

export const EVENT_TYPES = [
  'statement', 'consult', 'negotiate', 'agree', 'coerce', 'regulate',
  'adjudicate', 'invest', 'appoint', 'elect', 'protest', 'disaster',
  'discover', 'other'
];

export const RELIABILITY_WEIGHT = { A: 1.0, B: 0.8, C: 0.6, D: 0.4, E: 0.2, F: 0.0 };
export const CREDIBILITY_WEIGHT = { 1: 1.0, 2: 0.9, 3: 0.75, 4: 0.55, 5: 0.3, 6: 0.1 };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const QUARTER_RE = /^\d{4}-Q[1-4]$/;
const VAR_ID_RE = /^[A-Z][A-Z0-9]*$/;
const EVENT_ID_RE = /^EV-\d{8}-\d{3}$/;
const PREDICTION_ID_RE = /^P-\d{4}-\d{4}$/;
const REVISION_ID_RE = /^REV-\d{4}-\d{4}$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string';

// Strict calendar validation: a regex match is not enough, because
// 2026-02-31 would otherwise be normalized into March by Date.parse.
export function isValidDate(s) {
  if (!isStr(s) || !DATE_RE.test(s)) return false;
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidPointInTime(s) {
  return isValidDate(s) || (isStr(s) && (MONTH_RE.test(s) || QUARTER_RE.test(s)));
}

const dayNumber = (s) => {
  if (!isValidDate(s)) throw new Error('invalid date: ' + JSON.stringify(s));
  return Math.floor(Date.parse(s + 'T00:00:00Z') / 86400000);
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readJsonl(file) {
  const text = fs.readFileSync(file, 'utf8');
  const rows = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    try {
      rows.push({ value: JSON.parse(line), line: i + 1 });
    } catch (e) {
      throw new Error(file + ':' + (i + 1) + ': invalid JSON: ' + e.message);
    }
  });
  return rows;
}

export function loadData(dir) {
  const abs = path.resolve(dir);
  const required = ['state.json', 'events.jsonl', 'predictions.jsonl', 'revisions.jsonl', 'structure.json'];
  for (const f of required) {
    if (!fs.existsSync(path.join(abs, f))) {
      throw new Error('missing ' + f + ' in ' + abs);
    }
  }
  return {
    dir: abs,
    state: readJson(path.join(abs, 'state.json')),
    events: readJsonl(path.join(abs, 'events.jsonl')),
    predictions: readJsonl(path.join(abs, 'predictions.jsonl')),
    revisions: readJsonl(path.join(abs, 'revisions.jsonl')),
    structure: readJson(path.join(abs, 'structure.json'))
  };
}

function checkDate(value, where, errors, allowMonth = false) {
  const ok = allowMonth ? isValidPointInTime(value) : isValidDate(value);
  if (!ok) {
    errors.push(where + ': expected ' + (allowMonth ? 'YYYY-MM, YYYY-Qn, or YYYY-MM-DD (valid calendar date)' : 'YYYY-MM-DD (valid calendar date)') + ', got ' + JSON.stringify(value));
    return false;
  }
  return true;
}

function checkEvidence(evidence, where, errors) {
  if (!isObj(evidence)) {
    errors.push(where + ': evidence must be an object');
    return;
  }
  if (!Object.hasOwn(RELIABILITY_WEIGHT, evidence.sourceReliability)) {
    errors.push(where + ': sourceReliability must be A–F');
  }
  if (!Number.isInteger(evidence.contentCredibility) || evidence.contentCredibility < 1 || evidence.contentCredibility > 6) {
    errors.push(where + ': contentCredibility must be an integer 1–6');
  }
  if (evidence.probability !== undefined && (!isNum(evidence.probability) || evidence.probability < 0 || evidence.probability > 1)) {
    errors.push(where + ': probability must be a number 0–1');
  }
}

function uniqueIds(items, where, errors) {
  const seen = new Set();
  for (const item of items) {
    if (!isObj(item) || !isStr(item.id)) continue;
    if (seen.has(item.id)) errors.push(where + ': duplicate id ' + item.id);
    seen.add(item.id);
  }
}

export function validateData(data) {
  const errors = [];
  const warnings = [];
  const state = data.state;
  const structure = data.structure;

  if (!isObj(state)) {
    return { ok: false, errors: ['state.json must be a JSON object'], warnings, stats: {} };
  }
  if (!isStr(state.model) || !state.model) errors.push('state.model must be a non-empty string');
  if (!isStr(state.version) || !state.version) errors.push('state.version must be a non-empty string');
  checkDate(state.asOf, 'state.asOf', errors, true);
  if (!isObj(state.domains) || Object.keys(state.domains).length === 0) {
    errors.push('state.domains must be a non-empty object');
  }
  if (!Array.isArray(state.variables) || state.variables.length === 0) {
    errors.push('state.variables must be a non-empty array');
  }

  const variables = Array.isArray(state.variables) ? state.variables : [];
  const varMap = new Map();
  uniqueIds(variables, 'state.variables', errors);

  for (const [i, v] of variables.entries()) {
    const where = 'state.variables[' + i + ']';
    if (!isObj(v)) { errors.push(where + ': must be an object'); continue; }
    if (!isStr(v.id) || !VAR_ID_RE.test(v.id)) errors.push(where + ': id must match ^[A-Z][A-Z0-9]*$');
    else if (varMap.has(v.id)) errors.push(where + ': duplicate variable id ' + v.id);
    else varMap.set(v.id, v);
    if (!isStr(v.domain) || !isObj(state.domains) || !Object.hasOwn(state.domains, v.domain)) {
      errors.push(where + ': domain must be one of state.domains');
    }
    if (!isStr(v.label) || !v.label) errors.push(where + ': label is required');
    if (!isStr(v.unit) || !v.unit) errors.push(where + ': unit is required');
    if (typeof v.gate !== 'boolean') errors.push(where + ': gate must be boolean');
    if (v.value !== null && !isNum(v.value)) errors.push(where + ': value must be a number or null');
    if (v.range !== null && v.range !== undefined) {
      if (!Array.isArray(v.range) || v.range.length !== 2 || !isNum(v.range[0]) || !isNum(v.range[1]) || v.range[0] > v.range[1]) {
        errors.push(where + ': range must be null or [low, high] with low <= high');
      } else if (isNum(v.value) && (v.value < v.range[0] || v.value > v.range[1])) {
        errors.push(where + ': value ' + v.value + ' is outside range [' + v.range[0] + ', ' + v.range[1] + ']');
      }
    }
    checkDate(v.asOf, where + '.asOf', errors, true);
    checkEvidence(v.evidence, where + '.evidence', errors);
    if (!['weekly', 'monthly', 'quarterly', 'annual'].includes(v.frequency)) errors.push(where + ': frequency must be weekly|monthly|quarterly|annual');
    if (!Array.isArray(v.sources)) errors.push(where + ': sources must be an array');
    if (!['verified', 'pending_verification', 'retired'].includes(v.status)) errors.push(where + ': status must be verified|pending_verification|retired');
    if (v.status === 'verified' && v.value === null) warnings.push(where + ': verified but value is null (direction-only variable?)');
  }

  const pending = variables.filter((v) => v.status === 'pending_verification').length;
  const pendingRatio = variables.length ? pending / variables.length : 0;
  if (pendingRatio > 0.3) {
    warnings.push('state: ' + Math.round(pendingRatio * 100) + '% of variables are pending_verification (>30%); conclusions must be conditional');
  }

  const events = data.events.map((r) => r.value);
  uniqueIds(events, 'events.jsonl', errors);
  let activeEvents = 0;
  let rejectedEvents = 0;

  for (const [i, e] of events.entries()) {
    const where = 'events.jsonl:' + data.events[i].line;
    if (!isObj(e)) { errors.push(where + ': must be an object'); continue; }
    if (!isStr(e.id) || !EVENT_ID_RE.test(e.id)) errors.push(where + ': id must match ^EV-YYYYMMDD-NNN$');
    for (const f of ['tEvent', 'tObs']) checkDate(e[f], where + '.' + f, errors);
    if (e.tObs && e.tEvent && e.tObs < e.tEvent) warnings.push(where + ': tObs is before tEvent');
    if (!['day', 'month', 'approx'].includes(e.datePrecision)) errors.push(where + ': datePrecision must be day|month|approx');
    if (!isStr(e.domain) || !isObj(state.domains) || !Object.hasOwn(state.domains, e.domain)) errors.push(where + ': domain must be one of state.domains');
    if (!EVENT_TYPES.includes(e.type)) errors.push(where + ': type must be one of ' + EVENT_TYPES.join('|'));
    if (!['P0', 'P1', 'P2', 'P3'].includes(e.priority)) errors.push(where + ': priority must be P0–P3');
    if (!isStr(e.statement) || e.statement.length < 12) errors.push(where + ': statement must be at least 12 characters');
    if (!Array.isArray(e.actors) || e.actors.length === 0) {
      errors.push(where + ': actors must be a non-empty array');
    } else {
      for (const [j, a] of e.actors.entries()) {
        if (!isObj(a) || !isStr(a.id) || !isStr(a.role)) errors.push(where + '.actors[' + j + ']: requires id and role');
      }
    }
    if (!isObj(e.magnitude)) {
      errors.push(where + ': magnitude must be an object');
    } else {
      if (e.magnitude.value !== null && !isNum(e.magnitude.value)) errors.push(where + '.magnitude.value: number or null');
      if (!isStr(e.magnitude.unit) || !e.magnitude.unit) errors.push(where + '.magnitude.unit: required');
      checkDate(e.magnitude.asOf, where + '.magnitude.asOf', errors, true);
    }
    if (!isNum(e.surprise) || e.surprise < 0 || e.surprise > 1) errors.push(where + ': surprise must be 0–1');
    const rejected = e.status === 'rejected';
    if (!Array.isArray(e.pathways)) {
      errors.push(where + ': pathways must be an array');
    } else if (rejected) {
      if (e.pathways.length > 0) errors.push(where + ': a rejected event must not carry pathways');
      if (!isStr(e.rejectionReason) || e.rejectionReason.length < 20) {
        errors.push(where + ': a rejected event requires rejectionReason (at least 20 characters)');
      }
    } else if (e.pathways.length === 0) {
      errors.push(where + ': pathways must contain at least one mounted pathway (mount or reject)');
    } else {
      for (const [j, p] of e.pathways.entries()) {
        const pw = where + '.pathways[' + j + ']';
        if (!isObj(p)) { errors.push(pw + ': must be an object'); continue; }
        if (!isStr(p.via) || !p.via) errors.push(pw + ': via is required');
        if (!isStr(p.to) || !varMap.has(p.to)) errors.push(pw + ': to must reference a state variable id');
        if (!['+', '-', '±'].includes(p.sign)) errors.push(pw + ': sign must be +, -, or ±');
        if (!Number.isInteger(p.lagDays) || p.lagDays < 0) errors.push(pw + ': lagDays must be an integer >= 0');
        if (p.elasticity !== undefined && p.elasticity !== null && (!isNum(p.elasticity) || p.elasticity < 0 || p.elasticity > 2)) {
          errors.push(pw + ': elasticity must be null or a number in [0, 2]');
        }
        checkEvidence(p.evidence, pw + '.evidence', errors);
      }
    }
    if (!Number.isInteger(e.halfLifeDays) || e.halfLifeDays < 1) errors.push(where + ': halfLifeDays must be an integer >= 1');
    if (!isNum(e.reversibility) || e.reversibility < 0 || e.reversibility > 1) errors.push(where + ': reversibility must be 0–1');
    checkEvidence(e.evidence, where + '.evidence', errors);
    if (!isStr(e.falsifier) || e.falsifier.length < 12) errors.push(where + ': falsifier must be at least 12 characters');
    if (!Array.isArray(e.source) || e.source.length === 0) {
      errors.push(where + ': source must be a non-empty array');
    } else {
      for (const [j, s] of e.source.entries()) {
        if (!isObj(s) || !isStr(s.url) || !s.url) errors.push(where + '.source[' + j + '].url: required');
        if (s.retrievedAt !== undefined) checkDate(s.retrievedAt, where + '.source[' + j + '].retrievedAt', errors);
      }
    }
    if (!['active', 'decaying', 'retracted', 'superseded', 'rejected'].includes(e.status)) {
      errors.push(where + ': status must be active|decaying|retracted|superseded|rejected');
    }
    if (e.status === 'active' || e.status === 'decaying') activeEvents++;
    if (e.status === 'rejected') rejectedEvents++;
    if (e.status !== 'rejected' && e.rejectionReason !== undefined) warnings.push(where + ': rejectionReason on a non-rejected event is ignored');
    if (e.supersedes !== undefined && e.supersedes !== null && !isStr(e.supersedes)) errors.push(where + ': supersedes must be a string or null');
  }

  const predictions = data.predictions.map((r) => r.value);
  uniqueIds(predictions, 'predictions.jsonl', errors);
  let resolvedCount = 0;
  let openCount = 0;
  let voidCount = 0;

  for (const [i, p] of predictions.entries()) {
    const where = 'predictions.jsonl:' + data.predictions[i].line;
    if (!isObj(p)) { errors.push(where + ': must be an object'); continue; }
    if (!isStr(p.id) || !PREDICTION_ID_RE.test(p.id)) errors.push(where + ': id must match ^P-YYYY-NNNN$');
    checkDate(p.createdAt, where + '.createdAt', errors);
    checkDate(p.resolvesBy, where + '.resolvesBy', errors);
    if (p.createdAt && p.resolvesBy && p.resolvesBy < p.createdAt) errors.push(where + ': resolvesBy is before createdAt');
    if (!isStr(p.question) || p.question.length < 8) errors.push(where + ': question must be at least 8 characters');
    if (!isStr(p.resolutionCriteria) || p.resolutionCriteria.length < 12) errors.push(where + ': resolutionCriteria must be at least 12 characters');
    if (!['binary', 'interval', 'direction'].includes(p.type)) errors.push(where + ': type must be binary|interval|direction');

    if (p.type === 'binary') {
      if (!isNum(p.probability) || p.probability < 0 || p.probability > 1) errors.push(where + ': binary requires probability 0–1');
    } else if (p.type === 'interval') {
      if (!Array.isArray(p.interval) || p.interval.length !== 2 || !isNum(p.interval[0]) || !isNum(p.interval[1]) || p.interval[0] >= p.interval[1]) {
        errors.push(where + ': interval requires [low, high] with low < high');
      }
      if (!isNum(p.confidence) || p.confidence <= 0 || p.confidence >= 1) errors.push(where + ': interval requires confidence in (0, 1)');
    } else if (p.type === 'direction') {
      if (!['up', 'down', 'flat'].includes(p.direction)) errors.push(where + ': direction requires up|down|flat');
      if (!isNum(p.probability) || p.probability < 0 || p.probability > 1) errors.push(where + ': direction requires probability 0–1');
    }

    if (!['open', 'resolved', 'void'].includes(p.status)) errors.push(where + ': status must be open|resolved|void');
    if (p.baseline !== undefined && p.baseline !== null) {
      if (!isObj(p.baseline) || !['base_rate', 'market', 'model', 'none'].includes(p.baseline.kind)) errors.push(where + ': baseline.kind must be base_rate|market|model|none');
      else if (p.baseline.value !== undefined && p.baseline.value !== null && !isNum(p.baseline.value)) errors.push(where + ': baseline.value must be a number or null');
    }

    if (p.status === 'open') {
      openCount++;
      if (p.resolution) errors.push(where + ': open prediction must not have a resolution');
    } else if (p.status === 'void') {
      voidCount++;
      if (p.resolution) errors.push(where + ': void prediction must not have a resolution');
      if (!isStr(p.voidReason) || p.voidReason.length < 8) errors.push(where + ': void prediction requires voidReason');
    } else if (p.status === 'resolved') {
      resolvedCount++;
      if (!isObj(p.resolution)) {
        errors.push(where + ': resolved prediction requires a resolution object');
      } else {
        checkDate(p.resolution.resolvedAt, where + '.resolution.resolvedAt', errors);
        if (!isStr(p.resolution.source) || !p.resolution.source) errors.push(where + '.resolution.source: required');
        if (p.createdAt && p.resolution.resolvedAt && p.resolution.resolvedAt < p.createdAt) errors.push(where + ': resolvedAt is before createdAt');
        if (p.resolvesBy && p.resolution.resolvedAt && p.resolution.resolvedAt > p.resolvesBy) warnings.push(where + ': resolved after resolvesBy');
        if (p.type === 'binary' && typeof p.resolution.outcome !== 'boolean') errors.push(where + '.resolution.outcome: binary requires boolean');
        if (p.type === 'interval' && !isNum(p.resolution.outcome)) errors.push(where + '.resolution.outcome: interval requires number');
        if (p.type === 'direction' && !['up', 'down', 'flat'].includes(p.resolution.outcome)) errors.push(where + '.resolution.outcome: direction requires up|down|flat');
      }
    }

    if (Array.isArray(p.relatedEvents)) {
      const eventIds = new Set(events.map((e) => e.id));
      for (const id of p.relatedEvents) {
        if (!eventIds.has(id)) warnings.push(where + ': relatedEvents references unknown event ' + id);
      }
    }
  }

  const revisions = data.revisions.map((r) => r.value);
  uniqueIds(revisions, 'revisions.jsonl', errors);
  for (const [i, r] of revisions.entries()) {
    const where = 'revisions.jsonl:' + data.revisions[i].line;
    if (!isObj(r)) { errors.push(where + ': must be an object'); continue; }
    if (!isStr(r.id) || !REVISION_ID_RE.test(r.id)) errors.push(where + ': id must match ^REV-YYYY-NNNN$');
    checkDate(r.date, where + '.date', errors);
    if (!['variable', 'event', 'structure', 'prediction', 'method'].includes(r.kind)) errors.push(where + ': kind must be variable|event|structure|prediction|method');
    if (!isStr(r.target) || !r.target) errors.push(where + ': target is required');
    if (!isObj(r.change)) errors.push(where + ': change must be an object');
    if (!isStr(r.reason) || r.reason.length < 12) errors.push(where + ': reason must be at least 12 characters');
    if (!isStr(r.lesson) || r.lesson.length < 8) errors.push(where + ': lesson must be at least 8 characters');
    if (r.rule !== undefined && r.rule !== null && !isObj(r.rule)) errors.push(where + ': rule must be an object or null');
    if (isObj(r.trigger)) {
      if (Array.isArray(r.trigger.events)) {
        const ids = new Set(events.map((e) => e.id));
        for (const id of r.trigger.events) if (!ids.has(id)) warnings.push(where + ': trigger.events references unknown event ' + id);
      }
      if (Array.isArray(r.trigger.predictions)) {
        const ids = new Set(predictions.map((p) => p.id));
        for (const id of r.trigger.predictions) if (!ids.has(id)) warnings.push(where + ': trigger.predictions references unknown prediction ' + id);
      }
    }
    const varIds = new Set(variables.map((v) => v.id));
    const eventIds = new Set(events.map((e) => e.id));
    const predictionIds = new Set(predictions.map((p) => p.id));
    if (r.kind === 'variable' && !varIds.has(r.target)) errors.push(where + ': variable target ' + r.target + ' does not exist');
    if (r.kind === 'event' && !eventIds.has(r.target)) errors.push(where + ': event target ' + r.target + ' does not exist');
    if (r.kind === 'prediction' && !predictionIds.has(r.target)) errors.push(where + ': prediction target ' + r.target + ' does not exist');
  }

  if (!isObj(structure)) {
    errors.push('structure.json must be a JSON object');
  } else {
    if (!isStr(structure.version) || !structure.version) errors.push('structure.version must be a non-empty string');
    checkDate(structure.asOf, 'structure.asOf', errors);
    const couplings = Array.isArray(structure.couplings) ? structure.couplings : [];
    const edgeMap = new Map();
    uniqueIds(couplings, 'structure.couplings', errors);
    for (const [i, c] of couplings.entries()) {
      const where = 'structure.couplings[' + i + ']';
      if (!isObj(c)) { errors.push(where + ': must be an object'); continue; }
      if (!isStr(c.id) || !c.id) errors.push(where + ': id is required');
      if (!isStr(c.from) || !varMap.has(c.from)) errors.push(where + ': from must reference a state variable');
      if (!isStr(c.to) || !varMap.has(c.to)) errors.push(where + ': to must reference a state variable');
      if (!['+', '-', '±'].includes(c.sign)) errors.push(where + ': sign must be +, -, or ±');
      if (!Array.isArray(c.lagDays) || c.lagDays.length !== 2 || !Number.isInteger(c.lagDays[0]) || !Number.isInteger(c.lagDays[1]) || c.lagDays[0] > c.lagDays[1]) {
        errors.push(where + ': lagDays must be [low, high] integers with low <= high');
      }
      if (!isNum(c.weight) || c.weight < 0 || c.weight > 1) errors.push(where + ': weight must be 0–1');
      checkEvidence(c.evidence, where + '.evidence', errors);
      if (isStr(c.from) && isStr(c.to)) {
        const key = c.from + '->' + c.to;
        if (edgeMap.has(key)) warnings.push(where + ': duplicate coupling ' + key);
        else edgeMap.set(key, c);
      }
    }

    const loops = Array.isArray(structure.loops) ? structure.loops : [];
    uniqueIds(loops, 'structure.loops', errors);
    for (const [i, l] of loops.entries()) {
      const where = 'structure.loops[' + i + ']';
      if (!isObj(l)) { errors.push(where + ': must be an object'); continue; }
      if (!isStr(l.id) || !l.id) errors.push(where + ': id is required');
      if (!Array.isArray(l.path) || l.path.length < 2) {
        errors.push(where + ': path must have at least 2 nodes');
        continue;
      }
      if (l.path[0] !== l.path[l.path.length - 1]) errors.push(where + ': path must close (first node = last node)');
      let product = 1;
      let undetermined = false;
      for (let k = 0; k < l.path.length - 1; k++) {
        const key = l.path[k] + '->' + l.path[k + 1];
        const edge = edgeMap.get(key);
        if (!edge) {
          errors.push(where + ': missing edge ' + key);
          product = 0;
          continue;
        }
        if (edge.sign === '±') undetermined = true;
        else product *= edge.sign === '+' ? 1 : -1;
      }
      const expected = undetermined ? 'undetermined' : product > 0 ? 'reinforcing' : 'balancing';
      if (!['reinforcing', 'balancing', 'undetermined'].includes(l.polarity)) errors.push(where + ': polarity must be reinforcing|balancing|undetermined');
      else if (l.polarity !== expected) errors.push(where + ': declared polarity ' + l.polarity + ' != computed ' + expected);
    }

    const thresholds = Array.isArray(structure.thresholds) ? structure.thresholds : [];
    uniqueIds(thresholds, 'structure.thresholds', errors);
    for (const [i, t] of thresholds.entries()) {
      const where = 'structure.thresholds[' + i + ']';
      if (!isObj(t)) { errors.push(where + ': must be an object'); continue; }
      if (!isStr(t.id) || !t.id) errors.push(where + ': id is required');
      if (!isStr(t.variable) || !varMap.has(t.variable)) errors.push(where + ': variable must reference a state variable');
      if (!['>', '>=', '<', '<=', '=='].includes(t.op)) errors.push(where + ': op must be >, >=, <, <=, or ==');
      if (!isNum(t.value)) errors.push(where + ': value must be a number');
      if (!isStr(t.action) || !t.action) errors.push(where + ': action is required');
      if (!['armed', 'triggered', 'retired'].includes(t.status)) errors.push(where + ': status must be armed|triggered|retired');
      const v = varMap.get(t.variable);
      if (v && t.status === 'armed' && isNum(v.value) && isNum(t.value)) {
        const hit = t.op === '>' ? v.value > t.value : t.op === '>=' ? v.value >= t.value : t.op === '<' ? v.value < t.value : t.op === '<=' ? v.value <= t.value : v.value === t.value;
        if (hit) warnings.push(where + ': condition already true (value ' + v.value + ' ' + t.op + ' ' + t.value + ') but status is armed');
      }
    }

    const scenarios = Array.isArray(structure.scenarios) ? structure.scenarios : [];
    uniqueIds(scenarios, 'structure.scenarios', errors);
    let probabilitySum = 0;
    for (const [i, s] of scenarios.entries()) {
      const where = 'structure.scenarios[' + i + ']';
      if (!isObj(s)) { errors.push(where + ': must be an object'); continue; }
      if (!isStr(s.id) || !s.id) errors.push(where + ': id is required');
      if (!isStr(s.name) || !s.name) errors.push(where + ': name is required');
      if (!isObj(s.assumptions)) errors.push(where + ': assumptions must be an object');
      if (!isNum(s.probability) || s.probability < 0 || s.probability > 1) errors.push(where + ': probability must be 0–1');
      else probabilitySum += s.probability;
      if (s.consistency !== undefined && s.consistency !== null && (!isNum(s.consistency) || s.consistency < 0 || s.consistency > 1)) {
        errors.push(where + ': consistency must be 0–1 or null');
      }
    }
    if (scenarios.length > 0 && Math.abs(probabilitySum - 1) > 0.011) {
      warnings.push('structure.scenarios: probabilities sum to ' + probabilitySum.toFixed(3) + ', not 1');
    }

    for (const c of couplings) {
      if (!isObj(c)) continue;
      const a = varMap.get(c.from);
      const b = varMap.get(c.to);
      if ((a && a.gate) || (b && b.gate)) warnings.push('structure.couplings: ' + c.id + ' touches a gate variable; gates should veto, not propagate');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      variables: variables.length,
      gates: variables.filter((v) => v.gate).length,
      pending,
      pendingRatio,
      events: events.length,
      activeEvents,
      rejectedEvents,
      predictions: predictions.length,
      resolved: resolvedCount,
      open: openCount,
      void: voidCount,
      revisions: revisions.length,
      couplings: Array.isArray(structure && structure.couplings) ? structure.couplings.length : 0,
      loops: Array.isArray(structure && structure.loops) ? structure.loops.length : 0,
      thresholds: Array.isArray(structure && structure.thresholds) ? structure.thresholds.length : 0,
      scenarios: Array.isArray(structure && structure.scenarios) ? structure.scenarios.length : 0
    }
  };
}

function evidenceWeight(e) {
  const r = RELIABILITY_WEIGHT[e.sourceReliability] ?? 0;
  const c = CREDIBILITY_WEIGHT[e.contentCredibility] ?? 0;
  return r * c;
}

export function decayData(data, asOf) {
  const warnings = [];
  const asOfDay = dayNumber(asOf);
  const byVariable = new Map();
  const eventRows = [];
  const pending = [];
  const undetermined = [];

  for (const { value: e, line } of data.events) {
    if (['retracted', 'superseded', 'rejected'].includes(e.status)) continue;
    const t = dayNumber(e.tEvent);
    const ageDays = asOfDay - t;
    if (ageDays < 0) {
      warnings.push('events.jsonl:' + line + ': ' + e.id + ' is in the future; skipped');
      continue;
    }
    const eventDecay = Math.pow(0.5, ageDays / e.halfLifeDays);
    const salience = 0.5 + 0.5 * e.surprise;
    let eventPressure = 0;
    let eventPending = 0;
    let eventUndetermined = 0;

    for (const [j, p] of e.pathways.entries()) {
      const lagDays = p.lagDays ?? 0;
      const effectiveAgeDays = ageDays - lagDays;
      const pathwayDecay = effectiveAgeDays < 0 ? null : Math.pow(0.5, effectiveAgeDays / e.halfLifeDays);
      const base = {
        eventId: e.id,
        variable: p.to,
        via: p.via,
        sign: p.sign,
        lagDays,
        ageDays,
        effectiveAgeDays: Math.max(0, effectiveAgeDays),
        daysUntilActive: Math.max(0, -effectiveAgeDays),
        decay: pathwayDecay,
        pressure: 0
      };

      if (effectiveAgeDays < 0) {
        eventPending++;
        pending.push({ ...base, status: 'pending' });
        if (!byVariable.has(p.to)) byVariable.set(p.to, []);
        byVariable.get(p.to).push({ ...base, status: 'pending' });
        continue;
      }

      if (p.sign === '±') {
        eventUndetermined++;
        undetermined.push({ ...base, status: 'undetermined' });
        if (!byVariable.has(p.to)) byVariable.set(p.to, []);
        byVariable.get(p.to).push({ ...base, status: 'undetermined' });
        continue;
      }

      const sign = p.sign === '+' ? 1 : -1;
      const rawElasticity = p.elasticity ?? 0.5;
      const elasticity = isNum(rawElasticity) && rawElasticity >= 0 ? Math.min(2, rawElasticity) : 0.5;
      const pressure = sign * elasticity * evidenceWeight(p.evidence) * salience * pathwayDecay;
      eventPressure += pressure;
      if (!byVariable.has(p.to)) byVariable.set(p.to, []);
      byVariable.get(p.to).push({ ...base, pressure, status: 'active' });
    }

    eventRows.push({
      id: e.id,
      ageDays,
      halfLifeDays: e.halfLifeDays,
      decay: eventDecay,
      pressure: eventPressure,
      pending: eventPending,
      undetermined: eventUndetermined
    });
  }

  const statusRank = { active: 0, pending: 1, undetermined: 2 };
  const variables = [...byVariable.entries()].map(([id, contributions]) => {
    contributions.sort((a, b) => (statusRank[a.status] - statusRank[b.status]) || (Math.abs(b.pressure) - Math.abs(a.pressure)));
    return { id, pressure: contributions.reduce((s, c) => s + c.pressure, 0), contributions };
  }).sort((a, b) => Math.abs(b.pressure) - Math.abs(a.pressure) || a.id.localeCompare(b.id));

  eventRows.sort((a, b) => Math.abs(b.pressure) - Math.abs(a.pressure) || a.id.localeCompare(b.id));
  return { asOf, events: eventRows, variables, pending, undetermined, warnings };
}

const LOG_CLIP = 1e-15;

export function logLoss(probability, outcome) {
  const p = Math.min(1 - LOG_CLIP, Math.max(LOG_CLIP, probability));
  return -(outcome * Math.log(p) + (1 - outcome) * Math.log(1 - p));
}

export function wilsonInterval(successes, n, z = 1.96) {
  if (!Number.isInteger(n) || n <= 0) return null;
  const p = successes / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p) / n) + z2 / (4 * n * n))) / denominator;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted, q) {
  if (sorted.length === 0) return null;
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
}

function mean(values) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

// Deterministic bootstrap: the same data always yields the same interval.
function bootstrapMeanCI(values, reps = 2000, seed = 42) {
  if (values.length < 2) return null;
  const random = mulberry32(seed);
  const means = [];
  for (let r = 0; r < reps; r++) {
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[Math.floor(random() * values.length)];
    means.push(sum / values.length);
  }
  means.sort((a, b) => a - b);
  return { reps, low: quantile(means, 0.025), high: quantile(means, 0.975) };
}

function bootstrapSkillCI(pairs, reps = 2000, seed = 43) {
  if (pairs.length < 2) return null;
  const random = mulberry32(seed);
  const bss = [];
  const llss = [];
  for (let r = 0; r < reps; r++) {
    let mb = 0;
    let mbase = 0;
    let mll = 0;
    let mllBase = 0;
    for (let i = 0; i < pairs.length; i++) {
      const row = pairs[Math.floor(random() * pairs.length)];
      mb += (row.p - row.o) ** 2;
      mbase += (row.b - row.o) ** 2;
      mll += logLoss(row.p, row.o);
      mllBase += logLoss(row.b, row.o);
    }
    mb /= pairs.length;
    mbase /= pairs.length;
    mll /= pairs.length;
    mllBase /= pairs.length;
    if (mbase > 0) bss.push(1 - mb / mbase);
    if (mllBase > 0) llss.push(1 - mll / mllBase);
  }
  return {
    reps,
    bss: bss.length ? { low: quantile(bss.sort((a, b) => a - b), 0.025), high: quantile(bss.sort((a, b) => a - b), 0.975) } : null,
    logLoss: llss.length ? { low: quantile(llss.sort((a, b) => a - b), 0.025), high: quantile(llss.sort((a, b) => a - b), 0.975) } : null
  };
}

export function scoreData(data) {
  const warnings = [];
  const results = [];
  const brier = [];
  const interval = [];

  for (const { value: p, line } of data.predictions) {
    if (p.status !== 'resolved' || !p.resolution) continue;
    const y = p.resolution.outcome;
    if (p.type === 'binary') {
      if (typeof y !== 'boolean') { warnings.push('predictions.jsonl:' + line + ': binary outcome is not boolean; skipped'); continue; }
      const o = y ? 1 : 0;
      const s = (p.probability - o) ** 2;
      const ll = logLoss(p.probability, o);
      results.push({ id: p.id, type: 'binary', probability: p.probability, outcome: y, brier: s, logLoss: ll });
      brier.push({ id: p.id, p: p.probability, o, score: s, ll });
    } else if (p.type === 'direction') {
      if (!['up', 'down', 'flat'].includes(y)) { warnings.push('predictions.jsonl:' + line + ': direction outcome invalid; skipped'); continue; }
      const o = y === p.direction ? 1 : 0;
      const s = (p.probability - o) ** 2;
      const ll = logLoss(p.probability, o);
      results.push({ id: p.id, type: 'direction', direction: p.direction, probability: p.probability, outcome: y, hit: !!o, brier: s, logLoss: ll });
      brier.push({ id: p.id, p: p.probability, o, score: s, ll });
    } else if (p.type === 'interval') {
      if (!isNum(y)) { warnings.push('predictions.jsonl:' + line + ': interval outcome is not a number; skipped'); continue; }
      const [lo, hi] = p.interval;
      const alpha = 1 - p.confidence;
      const width = hi - lo;
      const below = Math.max(0, lo - y);
      const above = Math.max(0, y - hi);
      const s = width + (2 / alpha) * below + (2 / alpha) * above;
      const covered = y >= lo && y <= hi;
      results.push({ id: p.id, type: 'interval', interval: [lo, hi], confidence: p.confidence, outcome: y, intervalScore: s, covered, width, penaltyBelow: (2 / alpha) * below, penaltyAbove: (2 / alpha) * above });
      interval.push({ id: p.id, score: s, covered });
    }
  }

  const nBrier = brier.length;
  const brierScores = brier.map((r) => r.score);
  const logLosses = brier.map((r) => r.ll);
  const meanBrier = mean(brierScores);
  const meanLogLoss = mean(logLosses);
  const nInterval = interval.length;
  const meanInterval = mean(interval.map((r) => r.score));
  const covered = interval.filter((r) => r.covered).length;
  const coverage = nInterval ? covered / nInterval : null;

  const bins = [
    { lo: 0, hi: 0.2 }, { lo: 0.2, hi: 0.4 }, { lo: 0.4, hi: 0.6 },
    { lo: 0.6, hi: 0.8 }, { lo: 0.8, hi: 1.0000001 }
  ].map((b) => ({ ...b, n: 0, sumP: 0, sumO: 0 }));
  for (const r of brier) {
    const b = bins.find((x) => r.p >= x.lo && r.p < x.hi) || bins[bins.length - 1];
    b.n += 1; b.sumP += r.p; b.sumO += r.o;
  }
  const calibration = bins.filter((b) => b.n > 0).map((b) => ({
    lo: b.lo,
    hi: Math.min(1, b.hi),
    n: b.n,
    meanForecast: b.sumP / b.n,
    observed: b.sumO / b.n,
    observedCI: wilsonInterval(b.sumO, b.n)
  }));
  let ece = null;
  if (nBrier > 0) {
    ece = calibration.reduce((s, b) => s + (b.n / nBrier) * Math.abs(b.meanForecast - b.observed), 0);
    if (nBrier < 20) warnings.push('calibration: only ' + nBrier + ' resolved probability forecasts (<20); ECE and binned calibration are indicative only');
  }

  const pairs = [];
  for (const { value: p } of data.predictions) {
    if (p.status !== 'resolved' || !p.resolution || !isObj(p.baseline)) continue;
    if (!isNum(p.baseline.value)) continue;
    if (p.type === 'binary' && typeof p.resolution.outcome === 'boolean') {
      pairs.push({ p: p.probability, o: p.resolution.outcome ? 1 : 0, b: p.baseline.value });
    } else if (p.type === 'direction' && ['up', 'down', 'flat'].includes(p.resolution.outcome)) {
      pairs.push({ p: p.probability, o: p.resolution.outcome === p.direction ? 1 : 0, b: p.baseline.value });
    }
  }
  let skill = null;
  if (pairs.length > 0) {
    const mb = mean(pairs.map((r) => (r.p - r.o) ** 2));
    const mbase = mean(pairs.map((r) => (r.b - r.o) ** 2));
    const mll = mean(pairs.map((r) => logLoss(r.p, r.o)));
    const mllBase = mean(pairs.map((r) => logLoss(r.b, r.o)));
    const skillCI = bootstrapSkillCI(pairs);
    skill = {
      n: pairs.length,
      modelBrier: mb,
      baselineBrier: mbase,
      brierSkillScore: mbase === 0 ? null : 1 - mb / mbase,
      modelLogLoss: mll,
      baselineLogLoss: mllBase,
      logLossSkillScore: mllBase === 0 ? null : 1 - mll / mllBase,
      bssCI: skillCI ? skillCI.bss : null,
      logLossSkillCI: skillCI ? skillCI.logLoss : null
    };
  }

  return {
    results,
    summary: {
      resolved: results.length,
      nBrier,
      meanBrier,
      meanBrierCI: bootstrapMeanCI(brierScores),
      meanLogLoss,
      meanLogLossCI: bootstrapMeanCI(logLosses, 2000, 44),
      nInterval,
      meanInterval,
      meanIntervalCI: bootstrapMeanCI(interval.map((r) => r.score), 2000, 45),
      coverage,
      coverageCI: wilsonInterval(covered, nInterval),
      ece,
      insufficientBrier: nBrier < 5,
      insufficientInterval: nInterval < 5,
      insufficientCalibration: nBrier < 20
    },
    calibration,
    skill,
    warnings
  };
}
