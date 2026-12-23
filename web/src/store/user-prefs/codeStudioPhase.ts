import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
export type CodeStudioPhase = 'reassemble' | 'recall';

/** Which optional phases exist for the current problem + language variant. */
export interface PhaseAvailability {
  hasPieces: boolean;
}

/** Ordered list of phases that actually exist, always ending in `recall`. */
export function phaseSequence({ hasPieces }: PhaseAvailability): CodeStudioPhase[] {
  const seq: CodeStudioPhase[] = [];
  if (hasPieces === true) seq.push('reassemble');
  seq.push('recall');
  return seq;
}

function firstPhase(av: PhaseAvailability): CodeStudioPhase {
  return phaseSequence(av)[0] ?? 'recall';
}

/** The phase after `current`, clamped to the last (recall). */
export function nextPhase(current: CodeStudioPhase, av: PhaseAvailability): CodeStudioPhase {
  const seq = phaseSequence(av);
  const i = seq.indexOf(current);
  if (i === -1) return firstPhase(av);
  return seq[Math.min(i + 1, seq.length - 1)] ?? 'recall';
}

export interface ReassembleProgress {
  placedIds: string[];
  trayIds: string[];
  mistakes: number;
}

function phaseKey(itemId: string, variant: string | number): string {
  return STORAGE_KEYS.CODE_PHASE(itemId, variant);
}

function progressKey(itemId: string, variant: string | number): string {
  return STORAGE_KEYS.REASSEMBLE_PROGRESS(itemId, variant);
}

interface CodeStudioPhaseTempState {
  readonly phases: Map<string, CodeStudioPhase>;
  readonly progress: Map<string, ReassembleProgress>;
}

const CODE_STUDIO_PHASE_TOKEN = createRuntimeToken<CodeStudioPhaseTempState>(
  'store/user-prefs/codeStudioPhase',
);

function tempOf(runtime: AppRuntime): CodeStudioPhaseTempState {
  return runtime.get(CODE_STUDIO_PHASE_TOKEN, (rt) => {
    const state: CodeStudioPhaseTempState = {
      phases: new Map(),
      progress: new Map(),
    };
    const clear = () => {
      state.phases.clear();
      state.progress.clear();
    };
    // Non-persisted progress lives only in memory, so sign-out must drop it or the
    // next account in this tab resumes the previous learner's reassembly.
    onAccountDeparture(rt, clear);
    onAccountStateCleared(clear);
    return state;
  });
}

function isPhase(value: unknown): value is CodeStudioPhase {
  return value === 'reassemble' || value === 'recall';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function isReassembleProgress(value: unknown): value is Partial<ReassembleProgress> {
  const candidate = value as Partial<ReassembleProgress>;
  return isObject(value) && Array.isArray(candidate.placedIds) && Array.isArray(candidate.trayIds);
}

function compactStringIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const id = entry.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function normalizeReassembleProgress(progress: Partial<ReassembleProgress>): ReassembleProgress {
  return {
    placedIds: compactStringIds(progress.placedIds),
    trayIds: compactStringIds(progress.trayIds),
    mistakes: nonNegativeInt(progress.mistakes),
  };
}

/** Resume the saved phase if it still exists for this problem, else the first phase. */
export function loadPhase(
  itemId: string,
  variant: string | number,
  av: PhaseAvailability,
  persist = true,
  runtime: AppRuntime = currentAppRuntime(),
): CodeStudioPhase {
  const seq = phaseSequence(av);
  const key = phaseKey(itemId, variant);
  const raw = persist
    ? readStorageJson(key, null as CodeStudioPhase | null, isPhase)
    : (tempOf(runtime).phases.get(key) ?? null);
  if (raw && isPhase(raw) && seq.includes(raw)) return raw;
  return seq[0] ?? 'recall';
}

export function savePhase(
  itemId: string,
  variant: string | number,
  phase: CodeStudioPhase,
  persist = true,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!isPhase(phase)) return;
  const key = phaseKey(itemId, variant);
  if (persist) writeStorageJson(key, phase);
  else if (runtime) tempOf(runtime).phases.set(key, phase);
}

export function loadReassembleProgress(
  itemId: string,
  variant: string | number,
  persist = true,
  runtime: AppRuntime = currentAppRuntime(),
): ReassembleProgress | null {
  const key = progressKey(itemId, variant);
  const progress = persist
    ? readStorageJson(key, null, isReassembleProgress)
    : (tempOf(runtime).progress.get(key) ?? null);
  return progress ? normalizeReassembleProgress(progress) : null;
}

export function saveReassembleProgress(
  itemId: string,
  variant: string | number,
  progress: ReassembleProgress,
  persist = true,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const key = progressKey(itemId, variant);
  const normalized = normalizeReassembleProgress(progress);
  if (persist) writeStorageJson(key, normalized);
  else if (runtime) tempOf(runtime).progress.set(key, normalized);
}

export function clearReassembleProgress(
  itemId: string,
  variant: string | number,
  persist = true,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const key = progressKey(itemId, variant);
  if (persist) removeStorageValue(key);
  else if (runtime) tempOf(runtime).progress.delete(key);
}
