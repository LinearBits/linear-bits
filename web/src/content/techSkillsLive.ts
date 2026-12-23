import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { TechSkillCategoryDef, TechSkillDef } from './techSkills.data';

export interface TechSkillsPayload {
  skills: TechSkillDef[];
  categories: TechSkillCategoryDef[];
}

const EMPTY_TECH_SKILLS_PAYLOAD: TechSkillsPayload = Object.freeze({
  skills: [],
  categories: [],
});

export interface TechSkillsStoreRecord {
  snapshot: TechSkillsPayload;
  generation: number;
  readonly listeners: Set<() => void>;
}

export const TECH_SKILLS_LIVE_TOKEN =
  createRuntimeToken<TechSkillsStoreRecord>('content/techSkillsLive');

function recordOf(runtime: AppRuntime): TechSkillsStoreRecord {
  return runtime.get(TECH_SKILLS_LIVE_TOKEN, () => ({
    snapshot: EMPTY_TECH_SKILLS_PAYLOAD,
    generation: 0,
    listeners: new Set(),
  }));
}

export function setLiveTechSkills(
  payload: TechSkillsPayload | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  const skills = [...(payload?.skills ?? [])];
  const categories = [...(payload?.categories ?? [])];
  record.snapshot = { skills, categories };
  record.generation += 1;
  for (const listener of [...record.listeners]) listener();
}

export function getLiveTechSkills(runtime: AppRuntime = currentAppRuntime()): TechSkillDef[] {
  return recordOf(runtime).snapshot.skills;
}

export function getLiveTechSkillCategories(
  runtime: AppRuntime = currentAppRuntime(),
): TechSkillCategoryDef[] {
  return recordOf(runtime).snapshot.categories;
}

export function getTechSkillsGeneration(runtime: AppRuntime = currentAppRuntime()): number {
  return recordOf(runtime).generation;
}

/** A reader of something built from the catalog on `runtime`, rebuilt only when replaced. */
export function fromLiveTechSkills<T>(
  build: (catalog: TechSkillsPayload) => T,
): (runtime?: AppRuntime) => T {
  const derivedToken = createRuntimeToken<{
    entry: { from: TechSkillsPayload; value: T } | null;
  }>('content/techSkillsLive/derived');
  return (runtime: AppRuntime = currentAppRuntime()) => {
    const snap = recordOf(runtime).snapshot;
    const holder = runtime.get(derivedToken, () => ({ entry: null }));
    if (holder.entry?.from !== snap) {
      holder.entry = { from: snap, value: build(snap) };
    }
    return holder.entry.value;
  };
}

export function subscribeTechSkills(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const record = recordOf(runtime);
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}

export function useLiveTechSkills(): TechSkillsPayload {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeTechSkills(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => recordOf(runtime).snapshot, [runtime]);
  // Stable between swaps, so callers can key memos on it.
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
