import {
  countMeaningful,
  createState,
  meaningfulLength,
  normalizeSource,
  spanForLines,
  splitUnits,
  typeableLines,
  type TypeAlongState,
} from '@linearbits/typealong/typeAlongEngine';
import { buildCommentMask } from '@linearbits/typealong/typeAlongComments';
import { runMeaningfulTotals } from '@linearbits/typealong/typeAlongUnitProgress';
import { completionPercent } from '@/lib/utils/completionPercent';
import { computeAchievements, type Achievement } from '@linearbits/typealong/typeAlongAchievements';
import {
  loadHistory,
  mergeCharMissTotals,
  pushHistory,
  recordBest,
  type TypeAlongRun,
} from '@/store/typealong/typeAlongStats';
import {
  loadPractice,
  practiceCoverage,
  sourceFingerprint,
  withRunFinished,
  type TypeAlongPractice,
} from '@/store/typealong/typeAlongPractice';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageText,
} from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type TaFlowMode = 'continuous' | 'stepped';

export interface TaRange {
  from: number;
  to: number;
}

interface TaPick {
  anchor: number;
  head: number;
}

export interface TaSessionInputs {
  reference: string;
  lang: string | undefined;
  itemId: string;
  curriculumItemId?: string;
  langIdx: number;
  variantKey?: string | undefined;
  tags: string[] | undefined;
  timeLabel: string | undefined;
  spaceLabel: string | undefined;
  difficulty: string | undefined;
  savePersonalization?: boolean;
}

export interface RunAcc {
  typedChars: number;
  strokes: number;
  mistakes: number;
  maxCombo: number;
  jumped: number;
  charMiss: Record<string, number>;
  startedAt: number | null;
  resets: number;
  intervals: number[];
  lastStrokeAt: number | null;
  coverageAtStart: number | null;
}

export const INTERVAL_WINDOW = 160;

interface Summary {
  wpm: number;
  accuracy: number;
  seconds: number;
  mistakes: number;
  achievements: Achievement[];
  records: { wpm: boolean; accuracy: boolean; time: boolean };
  worstChar: string | null;
  worstCount: number;
  history: TypeAlongRun[];
  range: TaRange | null;
  runNumber: number;
  coverage: { pct: number; gained: number } | null;
}

export interface TaSession {
  id: string;
  inputs: TaSessionInputs;
  flowMode: TaFlowMode;
  units: string[];
  unitIndex: number;
  target: string;
  state: TypeAlongState;
  runAcc: RunAcc;
  scored: boolean;
  summary: Summary | null;
  endedAt: number | null;
  peek: boolean;
  statsVersion: number;
  range: TaRange | null;
  pick: TaPick | null;
  lineTypeable: boolean[];
  sourceKey: string;
  practice: TypeAlongPractice | null;
  practiceOpen: boolean;
}

export interface KeyOutcome {
  changed: boolean;
  mistake: boolean;
  lineChanged: boolean;
  comboMilestone: number | null;
  justCompleted: boolean;
  unitAdvanced: boolean;
}

export const NO_OP_OUTCOME: KeyOutcome = {
  changed: false,
  mistake: false,
  lineChanged: false,
  comboMilestone: null,
  justCompleted: false,
  unitAdvanced: false,
};

export function typeAlongStatsKey(
  inputs: Pick<TaSessionInputs, 'langIdx' | 'variantKey'>,
): string | number {
  return inputs.variantKey ?? inputs.langIdx;
}

export function sessionCurriculumId(inputs: TaSessionInputs): string {
  return curriculumItemIdForTypeAlong(inputs.itemId, inputs.curriculumItemId);
}

export function sessionProgressFraction(session: {
  state: TypeAlongState;
  units: string[];
  unitIndex: number;
  inputs: TaSessionInputs;
}): number {
  const { done, total } = runMeaningfulTotals(
    session.units,
    session.unitIndex,
    session.inputs.lang,
  );
  if (total === 0) return 1;
  const cur = countMeaningful(
    session.state.source,
    session.state.cursor,
    session.state.commentMask,
  );
  return Math.min(1, (done + cur) / total);
}

export function freshRun(): RunAcc {
  return {
    typedChars: 0,
    strokes: 0,
    mistakes: 0,
    maxCombo: 0,
    jumped: 0,
    charMiss: {},
    startedAt: null,
    resets: 0,
    intervals: [],
    lastStrokeAt: null,
    coverageAtStart: null,
  };
}

export function consistencyPct(intervals: number[]): number | null {
  if (intervals.length < 8) return null;
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  if (mean <= 0) return null;
  const variance = intervals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / intervals.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.round(100 * (1 - Math.min(1, cv)));
}

export function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function wpmOf(typedChars: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.min(400, Math.round((typedChars / 5 / seconds) * 60));
}

export function crossesLine(source: string, a: number, b: number): boolean {
  const lo = Math.max(0, Math.min(a, b));
  const hi = Math.min(Math.max(a, b), source.length);
  for (let i = lo; i < hi; i++) if (source[i] === '\n') return true;
  return false;
}

function computeUnits(reference: string, flowMode: TaFlowMode, lang?: string): string[] {
  const units = splitUnits(reference, flowMode === 'stepped' ? 'chunk' : 'full').filter(
    (u) => meaningfulLength(u, lang) > 0,
  );
  return units.length > 0 ? units : [''];
}

export function initFlow(
  reference: string,
  flowMode: TaFlowMode,
  lang?: string,
  range?: TaRange | null,
): { units: string[]; unitIndex: number; target: string; state: TypeAlongState } {
  if (range) {
    const target = normalizeSource(reference);
    const span = spanForLines(target, range.from, range.to);
    return { units: [target], unitIndex: 0, target, state: createState(target, lang, span) };
  }
  const units = computeUnits(reference, flowMode, lang);
  const target = units[0] ?? '';
  return { units, unitIndex: 0, target, state: createState(target, lang) };
}

export function referenceLines(
  reference: string,
  lang: string | undefined,
): { lineTypeable: boolean[]; sourceKey: string } {
  const normalized = normalizeSource(reference);
  return {
    lineTypeable: typeableLines(normalized, buildCommentMask(normalized, lang)),
    sourceKey: sourceFingerprint(normalized),
  };
}

const VARIANT_RECORD_KEYS = [
  STORAGE_KEYS.TYPEALONG_BEST,
  STORAGE_KEYS.TYPEALONG_HISTORY,
  STORAGE_KEYS.TYPEALONG_PRACTICE,
];

function adoptIndexKeyedRecords(inputs: TaSessionInputs, sourceKey: string): void {
  const { itemId, langIdx, variantKey } = inputs;
  if (variantKey == null) return;
  if (VARIANT_RECORD_KEYS.some((key) => readStorageText(key(itemId, variantKey)) != null)) return;
  const practice = readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_PRACTICE(itemId, langIdx), null);
  if (practice && typeof practice === 'object' && 'source' in practice) {
    if (practice.source !== sourceKey) return;
  }
  for (const key of VARIANT_RECORD_KEYS) {
    const raw = readStorageText(key(itemId, langIdx));
    if (raw == null) continue;
    writeStorageText(key(itemId, variantKey), raw);
    removeStorageValue(key(itemId, langIdx));
  }
}

export function practiceFor(
  inputs: TaSessionInputs,
  lines: { lineTypeable: boolean[]; sourceKey: string },
): TypeAlongPractice | null {
  if (inputs.savePersonalization === false) return null;
  adoptIndexKeyedRecords(inputs, lines.sourceKey);
  return loadPractice(
    inputs.itemId,
    typeAlongStatsKey(inputs),
    lines.sourceKey,
    lines.lineTypeable.length,
  );
}

export function coveragePct(s: Pick<TaSession, 'practice' | 'lineTypeable'>): number | null {
  return s.practice ? practiceCoverage(s.practice, s.lineTypeable).pct : null;
}

export function fitRange(range: TaRange | null, typeable: readonly boolean[]): TaRange | null {
  if (!range) return null;
  const first = typeable.indexOf(true);
  const last = typeable.lastIndexOf(true);
  if (first < 0) return null;
  const clamp = (line: number) => Math.min(last, Math.max(first, line));
  let from = clamp(Math.min(range.from, range.to));
  let to = clamp(Math.max(range.from, range.to));
  while (from <= to && !typeable[from]) from++;
  while (to >= from && !typeable[to]) to--;
  if (from > to) return null;
  return from === first && to === last ? null : { from, to };
}

export function linesTracked(s: Pick<TaSession, 'range' | 'flowMode'>): boolean {
  return s.range !== null || s.flowMode === 'continuous';
}

export function runsToEnd(s: Pick<TaSession, 'range' | 'lineTypeable'>): boolean {
  return s.range === null || s.range.to >= s.lineTypeable.lastIndexOf(true);
}

export function typeableLineNear(typeable: readonly boolean[], line: number): number {
  const n = typeable.length;
  const at = Math.min(Math.max(0, line), Math.max(0, n - 1));
  for (let i = at; i < n; i++) if (typeable[i]) return i;
  for (let i = at - 1; i >= 0; i--) if (typeable[i]) return i;
  return at;
}

export function inputsChanged(a: TaSessionInputs, b: TaSessionInputs): boolean {
  return (
    a.reference !== b.reference ||
    a.lang !== b.lang ||
    a.itemId !== b.itemId ||
    a.curriculumItemId !== b.curriculumItemId ||
    a.langIdx !== b.langIdx ||
    a.variantKey !== b.variantKey ||
    a.tags !== b.tags ||
    a.timeLabel !== b.timeLabel ||
    a.spaceLabel !== b.spaceLabel ||
    a.difficulty !== b.difficulty ||
    a.savePersonalization !== b.savePersonalization
  );
}

export function foldUnit(acc: RunAcc, final: TypeAlongState): RunAcc {
  const next: RunAcc = { ...acc, charMiss: { ...acc.charMiss } };
  next.typedChars += Math.max(
    0,
    countMeaningful(final.source, final.end, final.commentMask, final.start) - final.jumped,
  );
  next.strokes += final.strokes;
  next.mistakes += final.mistakes;
  next.jumped += final.jumped;
  next.maxCombo = Math.max(next.maxCombo, final.maxCombo);
  for (const [idxS, count] of Object.entries(final.mistakeIndex)) {
    const ch = final.source[Number(idxS)] ?? '';
    next.charMiss[ch] = (next.charMiss[ch] ?? 0) + count;
  }
  return next;
}

export function summarizeFromAcc(s: TaSession, acc: RunAcc): TaSession {
  if (s.scored) return s;
  const ended = now();
  const seconds = acc.startedAt != null ? Math.max(0.001, (ended - acc.startedAt) / 1000) : 0;
  const wpm = wpmOf(acc.typedChars, seconds);
  const total = acc.strokes + acc.mistakes;
  const accPct = total === 0 ? 100 : completionPercent(acc.strokes, total);
  const run: TypeAlongRun = {
    wpm,
    accuracy: accPct,
    mistakes: acc.mistakes,
    seconds: seconds > 0 ? Math.max(0.1, Math.round(seconds * 10) / 10) : 0,
    at: Date.now(),
  };
  const savePersonalization = s.inputs.savePersonalization !== false;
  const whole = s.range === null;
  const statsKey = typeAlongStatsKey(s.inputs);
  const { records } =
    savePersonalization && whole
      ? recordBest(s.inputs.itemId, statsKey, run)
      : { records: { wpm: false, accuracy: false, time: false } };
  const history = !savePersonalization
    ? [run]
    : whole
      ? pushHistory(s.inputs.itemId, statsKey, run)
      : loadHistory(s.inputs.itemId, statsKey);
  const newRecord = records.wpm || records.accuracy || records.time;
  const totalLines = s.range
    ? s.range.to - s.range.from + 1
    : normalizeSource(s.inputs.reference).split('\n').length;
  const practice = s.practice
    ? withRunFinished(s.practice, { whole, seconds, toEnd: runsToEnd(s) }, Date.now())
    : null;
  const coverageNow = practice ? practiceCoverage(practice, s.lineTypeable).pct : null;
  const achievements = computeAchievements({
    mistakes: acc.mistakes,
    accuracy: accPct,
    wpm,
    maxCombo: acc.maxCombo,
    jumped: acc.jumped,
    resets: acc.resets,
    lines: totalLines,
    newRecord,
  });
  let worstChar: string | null = null;
  let worstCount = 0;
  for (const [ch, count] of Object.entries(acc.charMiss)) {
    if (count > worstCount) {
      worstCount = count;
      worstChar = ch;
    }
  }
  const summary: Summary = {
    wpm,
    accuracy: accPct,
    seconds: run.seconds,
    mistakes: acc.mistakes,
    achievements,
    records,
    worstChar,
    worstCount,
    history,
    range: s.range,
    runNumber: practice ? (whole ? practice.runs : practice.drills) : 0,
    coverage:
      coverageNow == null
        ? null
        : {
            pct: coverageNow,
            gained: Math.max(0, coverageNow - (acc.coverageAtStart ?? coverageNow)),
          },
  };
  if (savePersonalization) mergeCharMissTotals(acc.charMiss);
  return { ...s, runAcc: acc, scored: true, summary, endedAt: ended, practice };
}
