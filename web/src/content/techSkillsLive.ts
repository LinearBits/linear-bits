import { useSyncExternalStore } from 'react';
import type { TechSkillCategoryDef, TechSkillDef } from './techSkills.data';

export interface TechSkillsPayload {
  skills: TechSkillDef[];
  categories: TechSkillCategoryDef[];
}

let liveSkills: TechSkillDef[] = [];
let liveCategories: TechSkillCategoryDef[] = [];
let generation = 0;
let snapshot: TechSkillsPayload = { skills: liveSkills, categories: liveCategories };
const listeners = new Set<() => void>();

export function setLiveTechSkills(payload: TechSkillsPayload | null | undefined): void {
  liveSkills = [...(payload?.skills ?? [])];
  liveCategories = [...(payload?.categories ?? [])];
  snapshot = { skills: liveSkills, categories: liveCategories };
  generation += 1;
  for (const listener of listeners) listener();
}

export function getLiveTechSkills(): TechSkillDef[] {
  return liveSkills;
}

export function getLiveTechSkillCategories(): TechSkillCategoryDef[] {
  return liveCategories;
}

export function getTechSkillsGeneration(): number {
  return generation;
}

/** A reader of something built from the catalog, rebuilt only when the catalog is replaced. */
export function fromLiveTechSkills<T>(build: (catalog: TechSkillsPayload) => T): () => T {
  let built: { from: TechSkillsPayload; value: T } | null = null;
  return () => {
    if (built?.from !== snapshot) built = { from: snapshot, value: build(snapshot) };
    return built.value;
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLiveTechSkills(): TechSkillsPayload {
  useSyncExternalStore(subscribe, getTechSkillsGeneration, getTechSkillsGeneration);
  // Stable between swaps, so callers can key memos on it.
  return snapshot;
}
