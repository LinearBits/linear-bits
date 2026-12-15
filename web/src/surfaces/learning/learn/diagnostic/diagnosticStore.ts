/**
 * Local persistence for the placement diagnostic.
 *
 * Deliberately device-local and dependency-free: a cold-start learner is by
 * definition anonymous and may well be offline, so this must work with no
 * account, no network and no server round-trip. Resume state and the final
 * result live in one small record, and `skip` is a first-class terminal state so
 * the panel can honour "not now" forever without nagging.
 */
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { DiagnosticProgress } from './diagnosticEngine';
import { EMPTY_PROGRESS } from './diagnosticEngine';

const KEY = STORAGE_KEYS.PLACEMENT_DIAGNOSTIC;

/** Bank layout the stored choice indices refer to. */
const BANK_VERSION = 2;

/**
 * Bank v1 choice index → current index, for the questions whose choices moved
 * when the answer key was spread across positions. A record saved before that
 * keeps meaning what the learner picked.
 */
const V1_CHOICE_MOVES: Readonly<Record<string, readonly number[]>> = {
  'diag-hash-maps-o1': [0, 3, 1, 2],
  'diag-sliding-window-cost': [1, 0, 2, 3],
  'diag-heaps-top-k': [0, 3, 1, 2],
  'diag-graphs-bfs-shortest': [1, 0, 2, 3],
  'diag-dp-overlapping': [0, 2, 1, 3],
};

type DiagnosticStatus = 'idle' | 'in-progress' | 'completed' | 'skipped';

interface DiagnosticPending {
  questionId: string;
  choice: number;
}

export interface DiagnosticRecord {
  status: DiagnosticStatus;
  progress: DiagnosticProgress;
  updatedAt: number;
  /** The explanation still on screen. Cleared when the learner continues. */
  pending?: DiagnosticPending;
  /** Seeds this attempt's choice order, so a reload shows the same layout. */
  seed?: number;
  /** Bank layout `progress.answers` indexes; absent means v1. */
  bank?: number;
}

const EMPTY: DiagnosticRecord = { status: 'idle', progress: EMPTY_PROGRESS, updatedAt: 0 };

function isDiagnosticRecord(value: unknown): value is DiagnosticRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as DiagnosticRecord;
  if (!['idle', 'in-progress', 'completed', 'skipped'].includes(record.status)) return false;
  const progress = record.progress;
  return (
    Boolean(progress) &&
    Array.isArray(progress.asked) &&
    Boolean(progress.answers) &&
    typeof progress.answers === 'object'
  );
}

function readPending(value: unknown): DiagnosticPending | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const pending = value as DiagnosticPending;
  if (typeof pending.questionId !== 'string' || pending.questionId.length === 0) return undefined;
  if (!Number.isInteger(pending.choice) || pending.choice < 0) return undefined;
  return { questionId: pending.questionId, choice: pending.choice };
}

function movedChoice(questionId: string, choice: number): number {
  return V1_CHOICE_MOVES[questionId]?.[choice] ?? choice;
}

function fromBankV1(record: DiagnosticRecord): DiagnosticRecord {
  const answers = Object.fromEntries(
    Object.entries(record.progress.answers).map(([id, choice]) => [id, movedChoice(id, choice)]),
  );
  const pending = readPending(record.pending);
  return {
    ...record,
    progress: { ...record.progress, answers },
    ...(pending
      ? { pending: { ...pending, choice: movedChoice(pending.questionId, pending.choice) } }
      : {}),
    bank: BANK_VERSION,
  };
}

export function newDiagnosticSeed(): number {
  return Math.floor(Math.random() * 0x7fff_ffff);
}

export function loadDiagnostic(): DiagnosticRecord {
  const stored = readStorageJson<DiagnosticRecord>(KEY, EMPTY, isDiagnosticRecord);
  const record = stored === EMPTY || stored.bank === BANK_VERSION ? stored : fromBankV1(stored);
  const pending = readPending(record.pending);
  if (pending) return { ...record, pending };
  if (!record.pending) return record;
  const { pending: _drop, ...rest } = record;
  return rest;
}

export function saveDiagnostic(record: DiagnosticRecord): DiagnosticRecord {
  const next = { ...record, updatedAt: Date.now(), bank: BANK_VERSION };
  if (!readPending(next.pending)) delete next.pending;
  writeStorageJson(KEY, next);
  return next;
}
