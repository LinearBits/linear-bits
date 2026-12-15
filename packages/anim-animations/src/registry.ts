/**
 * Animation registry — load any ProblemPlugin by stable ID.
 * IDs match Linear Pad pluginIds (binary-search, imp-*, prep-*, …).
 */
import type { ProblemPlugin, PluginMeta } from '@linear-anim/runtime';
import { curatedPlugins, GROUP_LOADERS, type PluginGroup } from './index';
import manifest from '../manifest.json';

export type AnimationMeta = {
  id: string;
  title: string;
  difficulty: string;
  tags: string[];
  summary: string;
  tier: 'curated' | 'imported' | 'prep';
  category?: string;
  group: PluginGroup;
  /** Problem this animation visualizes (defaults to its id). */
  problemId?: string;
  /** Variant label when a problem has more than one animation. */
  variant?: string;
};

/** A problem owns an ordered list of animation ids (its visualizations). */
export type ProblemMeta = AnimationMeta & {
  animations: string[];
  defaultAnimation: string;
};

export type { PluginGroup };

function normalizeId(id: string): string {
  return id.trim().toLowerCase();
}

const metaById = new Map<string, AnimationMeta>();
for (const m of manifest.animations as AnimationMeta[]) {
  metaById.set(normalizeId(m.id), m);
}

/** Problem view. Falls back to 1:1 for pre-v2 manifests without `problems`. */
const problemsById = new Map<string, ProblemMeta>();
const problemIdByAnimation = new Map<string, string>();
{
  const rawProblems = (manifest as { problems?: ProblemMeta[] }).problems;
  const list: ProblemMeta[] = rawProblems?.length
    ? rawProblems
    : (manifest.animations as AnimationMeta[]).map((a) => ({
        ...a,
        animations: [a.id],
        defaultAnimation: a.id,
      }));
  for (const p of list) {
    problemsById.set(normalizeId(p.id), p);
    for (const aid of p.animations) problemIdByAnimation.set(normalizeId(aid), p.id);
  }
}

/** Sync catalog for sidebar / learning-app meta. */
export function listAnimationMeta(): AnimationMeta[] {
  return Array.from(metaById.values());
}

export function getAnimationMeta(id: string): AnimationMeta | undefined {
  return metaById.get(normalizeId(id));
}

/** All problems (each owns 1..N animations). */
export function listProblems(): ProblemMeta[] {
  return Array.from(problemsById.values());
}

export function getProblem(id: string): ProblemMeta | undefined {
  return problemsById.get(normalizeId(id));
}

/** The problem id an animation belongs to (its own id when 1:1). */
export function problemIdForAnimation(animationId: string): string {
  return problemIdByAnimation.get(normalizeId(animationId)) ?? normalizeId(animationId);
}

/** Ordered animation metas for a problem (empty if unknown). */
export function getAnimationsForProblem(problemId: string): AnimationMeta[] {
  const p = problemsById.get(normalizeId(problemId));
  if (!p) {
    const single = metaById.get(normalizeId(problemId));
    return single ? [single] : [];
  }
  return p.animations
    .map((aid) => metaById.get(normalizeId(aid)))
    .filter((a): a is AnimationMeta => !!a);
}

const loaded = new Map<string, ProblemPlugin<any, any>>();
const MAX_LOADED_ANIMATIONS = 8;
const pendingLoads = new Map<string, Promise<ProblemPlugin<any, any> | undefined>>();
const groupMaps = new Map<PluginGroup, Promise<Map<string, ProblemPlugin<any, any>>>>();
let cacheGeneration = 0;
type RuntimePrepModule = typeof import('./imported/runtimePrep');
type RuntimeImportedModule = typeof import('./imported/runtimeImported');
let runtimePrepModule: Promise<RuntimePrepModule> | undefined;
let runtimeImportedModule: Promise<RuntimeImportedModule> | undefined;

function getRuntimePrepModule(): Promise<RuntimePrepModule> {
  if (runtimePrepModule) return runtimePrepModule;
  const pending = import('./imported/runtimePrep').catch((error) => {
    if (runtimePrepModule === pending) runtimePrepModule = undefined;
    throw error;
  });
  runtimePrepModule = pending;
  return pending;
}

function getRuntimeImportedModule(): Promise<RuntimeImportedModule> {
  if (runtimeImportedModule) return runtimeImportedModule;
  const pending = import('./imported/runtimeImported').catch((error) => {
    if (runtimeImportedModule === pending) runtimeImportedModule = undefined;
    throw error;
  });
  runtimeImportedModule = pending;
  return pending;
}

function queueRuntimePrepInvalidation(id?: string): void {
  const pending = runtimePrepModule;
  if (!pending) return;
  void pending.then(
    (runtime) => runtime.invalidateRuntimePrepAnimation(id),
    () => undefined,
  );
}

function queueRuntimeImportedInvalidation(id?: string): void {
  const pending = runtimeImportedModule;
  if (!pending) return;
  void pending.then(
    (runtime) => runtime.invalidateRuntimeImportedAnimation(id),
    () => undefined,
  );
}

async function loadRuntimePrepAnimation(id: string): Promise<ProblemPlugin<any, any> | undefined> {
  const runtime = await getRuntimePrepModule();
  return runtime.loadPrepAnimation(id);
}

async function loadRuntimeImportedAnimation(
  id: string,
): Promise<ProblemPlugin<any, any> | undefined> {
  const runtime = await getRuntimeImportedModule();
  return runtime.loadImportedAnimation(id);
}

function loadGroup(group: PluginGroup): Promise<Map<string, ProblemPlugin<any, any>>> {
  let pending = groupMaps.get(group);
  if (!pending) {
    pending = GROUP_LOADERS[group]()
      .then((plugins) => {
        const map = new Map<string, ProblemPlugin<any, any>>();
        for (const p of plugins) {
          map.set(normalizeId(p.meta.id), p);
        }
        return map;
      })
      .catch((error) => {
        groupMaps.delete(group);
        throw error;
      });
    groupMaps.set(group, pending);
  }
  return pending;
}

async function loadUncached(pluginId: string): Promise<ProblemPlugin<any, any> | undefined> {
  const meta = metaById.get(pluginId);
  if (!meta) {
    // Preserve stale-manifest recovery without pulling the complete prep group.
    const curated = curatedPlugins.find((p) => normalizeId(p.meta.id) === pluginId);
    if (curated) return curated;
    const curatedAlternative = await (
      await import('./curatedAlternatives')
    ).loadCuratedAlternative(pluginId, curatedPlugins);
    if (curatedAlternative) return curatedAlternative;
    if (pluginId.startsWith('prep-')) {
      const prep = await loadRuntimePrepAnimation(pluginId);
      if (prep) return prep;
    }
    return loadRuntimeImportedAnimation(pluginId);
  }

  if (meta.group === 'prep') return loadRuntimePrepAnimation(pluginId);
  if (meta.group === 'imported') return loadRuntimeImportedAnimation(pluginId);
  if (meta.problemId && meta.problemId !== pluginId) {
    const alternative = await (
      await import('./curatedAlternatives')
    ).loadCuratedAlternative(pluginId, curatedPlugins);
    if (alternative) return alternative;
  }

  return (await loadGroup(meta.group)).get(pluginId);
}

/** Load a full ProblemPlugin (record + View + pedagogy) by animation ID. */
export function loadAnimation(id: string): Promise<ProblemPlugin<any, any> | undefined> {
  const pluginId = normalizeId(id);
  const cached = loaded.get(pluginId);
  if (cached) {
    loaded.delete(pluginId);
    loaded.set(pluginId, cached);
    return Promise.resolve(cached);
  }

  const existing = pendingLoads.get(pluginId);
  if (existing) return existing;

  const generation = cacheGeneration;
  const pending = loadUncached(pluginId)
    .then((plugin) => {
      if (plugin && generation === cacheGeneration && pendingLoads.get(pluginId) === pending) {
        loaded.set(pluginId, plugin);
        if (loaded.size > MAX_LOADED_ANIMATIONS) loaded.delete(loaded.keys().next().value!);
      }
      return plugin;
    })
    .finally(() => {
      if (pendingLoads.get(pluginId) === pending) pendingLoads.delete(pluginId);
    });
  pendingLoads.set(pluginId, pending);
  return pending;
}

/**
 * Drop cached plugins so the next loadAnimation() rebuilds them from the current
 * module bindings. Clears this registry's Maps only — it cannot re-import an
 * already-evaluated ES module, so a truly fresh read still needs the source
 * module to be reloaded (Vite's file-watch reload in dev, or a republish + page
 * load). Call after a save or republish. Pass an id to target one, or omit for all.
 */
export function invalidateAnimation(id?: string): void {
  const pluginId = id ? normalizeId(id) : undefined;
  cacheGeneration += 1;
  if (pluginId) {
    loaded.delete(pluginId);
    pendingLoads.delete(pluginId);
  } else {
    loaded.clear();
    pendingLoads.clear();
  }
  groupMaps.clear();
  queueRuntimePrepInvalidation(pluginId);
  queueRuntimeImportedInvalidation(pluginId);
}

/** Sync curated plugins only (small set, always in entry). */
export function listCurated(): ProblemPlugin<any, any>[] {
  return curatedPlugins;
}

export function toPluginMeta(m: AnimationMeta): PluginMeta {
  return {
    id: m.id,
    title: m.title,
    difficulty: (m.difficulty as PluginMeta['difficulty']) || 'Medium',
    tags: m.tags,
    summary: m.summary,
  };
}
