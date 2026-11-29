export type Reliability = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type EventType =
  | 'statement' | 'consult' | 'negotiate' | 'agree' | 'coerce' | 'regulate'
  | 'adjudicate' | 'invest' | 'appoint' | 'elect' | 'protest' | 'disaster'
  | 'discover' | 'other';
export type EventStatus = 'active' | 'decaying' | 'retracted' | 'superseded' | 'rejected';
export type PredictionType = 'binary' | 'interval' | 'direction';
export type PredictionStatus = 'open' | 'resolved' | 'void';
export type Sign = '+' | '-' | '±';

export interface Evidence {
  sourceReliability: Reliability;
  contentCredibility: number;
  probability?: number;
}

export interface Source {
  url: string;
  title?: string;
  retrievedAt?: string;
  archive?: string;
}

export interface Actor {
  id: string;
  role: string;
}

export interface Magnitude {
  value: number | null;
  unit: string;
  range?: [number, number] | null;
  asOf: string;
}

export interface Pathway {
  via: string;
  to: string;
  sign: Sign;
  lagDays: number;
  elasticity?: number | null;
  evidence: Evidence;
  note?: string;
}

export interface Event {
  id: string;
  tEvent: string;
  tObs: string;
  datePrecision: 'day' | 'month' | 'approx';
  domain: string;
  type: EventType;
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  statement: string;
  actors: Actor[];
  magnitude: Magnitude;
  surprise: number;
  pathways: Pathway[];
  halfLifeDays: number;
  reversibility: number;
  evidence: Evidence;
  falsifier: string;
  source: Source[];
  status: EventStatus;
  rejectionReason?: string;
  supersedes?: string | null;
  tags?: string[];
  notes?: string;
}

export interface Variable {
  id: string;
  domain: string;
  label: string;
  unit: string;
  gate: boolean;
  value: number | null;
  range?: [number, number] | null;
  asOf: string;
  evidence: Evidence;
  frequency: 'weekly' | 'monthly' | 'quarterly' | 'annual';
  sources: string[];
  status: 'verified' | 'pending_verification' | 'retired';
}

export interface State {
  model: string;
  version: string;
  asOf: string;
  domains: Record<string, string>;
  variables: Variable[];
}

export interface Resolution {
  resolvedAt: string;
  source: string;
  outcome: boolean | number | 'up' | 'down' | 'flat';
}

export interface Prediction {
  id: string;
  createdAt: string;
  resolvesBy: string;
  question: string;
  resolutionCriteria: string;
  type: PredictionType;
  probability?: number;
  interval?: [number, number];
  confidence?: number;
  direction?: 'up' | 'down' | 'flat';
  status: PredictionStatus;
  resolution?: Resolution;
  voidReason?: string;
  baseline?: { kind: 'base_rate' | 'market' | 'model' | 'none'; value?: number | null };
  relatedEvents?: string[];
}

export interface Revision {
  id: string;
  date: string;
  kind: 'variable' | 'event' | 'structure' | 'prediction' | 'method';
  target: string;
  change: Record<string, unknown>;
  reason: string;
  lesson: string;
  rule?: Record<string, unknown> | null;
  trigger?: { events?: string[]; predictions?: string[] };
}

export interface Coupling {
  id: string;
  from: string;
  to: string;
  sign: Sign;
  lagDays: [number, number];
  weight: number;
  evidence: Evidence;
}

export interface Loop {
  id: string;
  path: string[];
  polarity: 'reinforcing' | 'balancing' | 'undetermined';
}

export interface Threshold {
  id: string;
  variable: string;
  op: '>' | '>=' | '<' | '<=' | '==';
  value: number;
  action: string;
  status: 'armed' | 'triggered' | 'retired';
}

export interface Scenario {
  id: string;
  name: string;
  assumptions: Record<string, unknown>;
  probability: number;
  consistency?: number | null;
}

export interface Structure {
  version: string;
  asOf: string;
  couplings: Coupling[];
  loops: Loop[];
  thresholds: Threshold[];
  scenarios: Scenario[];
}

export interface DataSet {
  dir: string;
  state: State;
  events: Array<{ value: Event; line: number }>;
  predictions: Array<{ value: Prediction; line: number }>;
  revisions: Array<{ value: Revision; line: number }>;
  structure: Structure;
}

export interface ValidationStats {
  variables: number;
  gates: number;
  pending: number;
  pendingRatio: number;
  events: number;
  activeEvents: number;
  rejectedEvents: number;
  predictions: number;
  resolved: number;
  open: number;
  void: number;
  revisions: number;
  couplings: number;
  loops: number;
  thresholds: number;
  scenarios: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: ValidationStats;
  dataDir?: string;
}

export interface ConfidenceInterval {
  reps: number;
  low: number;
  high: number;
}

export interface DecayContribution {
  eventId: string;
  variable: string;
  via: string;
  sign: Sign;
  lagDays: number;
  ageDays: number;
  effectiveAgeDays: number;
  daysUntilActive: number;
  decay: number | null;
  pressure: number;
  status: 'active' | 'pending' | 'undetermined';
}

export interface DecayEvent {
  id: string;
  ageDays: number;
  halfLifeDays: number;
  decay: number;
  pressure: number;
  pending: number;
  undetermined: number;
}

export interface DecayResult {
  asOf: string;
  events: DecayEvent[];
  variables: Array<{ id: string; pressure: number; contributions: DecayContribution[] }>;
  pending: DecayContribution[];
  undetermined: DecayContribution[];
  warnings: string[];
}

export interface CalibrationBin {
  lo: number;
  hi: number;
  n: number;
  meanForecast: number;
  observed: number;
  observedCI: [number, number] | null;
}

export interface ScoredBinary {
  id: string;
  type: 'binary';
  probability: number;
  outcome: boolean;
  brier: number;
  logLoss: number;
}

export interface ScoredDirection {
  id: string;
  type: 'direction';
  direction: 'up' | 'down' | 'flat';
  probability: number;
  outcome: 'up' | 'down' | 'flat';
  hit: boolean;
  brier: number;
  logLoss: number;
}

export interface ScoredInterval {
  id: string;
  type: 'interval';
  interval: [number, number];
  confidence: number;
  outcome: number;
  intervalScore: number;
  covered: boolean;
  width: number;
  penaltyBelow: number;
  penaltyAbove: number;
}

export interface SkillScore {
  n: number;
  modelBrier: number;
  baselineBrier: number;
  brierSkillScore: number | null;
  modelLogLoss: number;
  baselineLogLoss: number;
  logLossSkillScore: number | null;
  bssCI: { low: number; high: number } | null;
  logLossSkillCI: { low: number; high: number } | null;
}

export interface ScoreSummary {
  resolved: number;
  nBrier: number;
  meanBrier: number | null;
  meanBrierCI: ConfidenceInterval | null;
  meanLogLoss: number | null;
  meanLogLossCI: ConfidenceInterval | null;
  nInterval: number;
  meanInterval: number | null;
  meanIntervalCI: ConfidenceInterval | null;
  coverage: number | null;
  coverageCI: [number, number] | null;
  ece: number | null;
  insufficientBrier: boolean;
  insufficientInterval: boolean;
  insufficientCalibration: boolean;
}

export interface ScoreResult {
  results: Array<ScoredBinary | ScoredDirection | ScoredInterval>;
  summary: ScoreSummary;
  calibration: CalibrationBin[];
  skill: SkillScore | null;
  warnings: string[];
}

export const EVENT_TYPES: readonly EventType[];
export const RELIABILITY_WEIGHT: Record<Reliability, number>;
export const CREDIBILITY_WEIGHT: Record<string, number>;

export function isValidDate(value: unknown): boolean;
export function isValidPointInTime(value: unknown): boolean;
export function loadData(dir: string): DataSet;
export function validateData(data: DataSet): ValidationResult;
export function decayData(data: DataSet, asOf: string): DecayResult;
export function scoreData(data: DataSet): ScoreResult;
export function logLoss(probability: number, outcome: number): number;
export function wilsonInterval(successes: number, n: number, z?: number): [number, number] | null;
