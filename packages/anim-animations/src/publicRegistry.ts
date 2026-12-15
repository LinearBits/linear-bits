import type { ProblemPlugin, PluginMeta } from '@linear-anim/runtime';
import { PUBLIC_ANIMATION_META, PUBLIC_PROBLEM_META, type PublicAnimationMeta } from './publicMeta';

export type AnimationMeta = PublicAnimationMeta;
export type PluginGroup = PublicAnimationMeta['group'];
export type ProblemMeta = AnimationMeta & {
  animations: string[];
  defaultAnimation: string;
};

function normalizeId(id: string): string {
  return id.trim().toLowerCase();
}

function stripAuthoredPluginContent(plugin: ProblemPlugin<any, any>): ProblemPlugin<any, any> {
  const {
    code: _code,
    extraCode: _extraCode,
    runnerCases: _runnerCases,
    quiz: _quiz,
    codePieces: _codePieces,
    tabs: _tabs,
    wires: _wires,
    ...safe
  } = plugin;
  return safe;
}

const metaById = new Map(PUBLIC_ANIMATION_META.map((meta) => [normalizeId(meta.id), meta]));
const problemRows: ProblemMeta[] = PUBLIC_PROBLEM_META?.length
  ? PUBLIC_PROBLEM_META
  : PUBLIC_ANIMATION_META.map((meta) => ({
      ...meta,
      animations: [meta.id],
      defaultAnimation: meta.id,
    }));
const problemsById = new Map(problemRows.map((problem) => [normalizeId(problem.id), problem]));
const problemByAnimation = new Map<string, string>();
const animationsByProblem = new Map<string, AnimationMeta[]>();
for (const problem of problemRows) {
  for (const animationId of problem.animations) {
    problemByAnimation.set(normalizeId(animationId), problem.id);
  }
  const list = problem.animations
    .map((animationId) => metaById.get(normalizeId(animationId)))
    .filter((meta): meta is AnimationMeta => meta !== undefined);
  animationsByProblem.set(normalizeId(problem.id), list);
}

const cachedAnimationMeta: AnimationMeta[] = [...PUBLIC_ANIMATION_META];
const cachedProblemRows: ProblemMeta[] = [...problemRows];

const loaded = new Map<string, ProblemPlugin<any, any>>();
const MAX_LOADED_ANIMATIONS = 8;
const pendingLoads = new Map<string, Promise<ProblemPlugin<any, any> | undefined>>();
let cacheGeneration = 0;
type RuntimePrepModule = typeof import('./publicRuntimePrep');
type RuntimeImportedModule = typeof import('./publicRuntimeImported');
let runtimePrepModule: Promise<RuntimePrepModule> | undefined;
let runtimeImportedModule: Promise<RuntimeImportedModule> | undefined;

function getRuntimePrepModule(): Promise<RuntimePrepModule> {
  if (runtimePrepModule) return runtimePrepModule;
  const pending = import('./publicRuntimePrep').catch((error) => {
    if (runtimePrepModule === pending) runtimePrepModule = undefined;
    throw error;
  });
  runtimePrepModule = pending;
  return pending;
}

function getRuntimeImportedModule(): Promise<RuntimeImportedModule> {
  if (runtimeImportedModule) return runtimeImportedModule;
  const pending = import('./publicRuntimeImported').catch((error) => {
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
    (runtime) => runtime.invalidatePublicPrepAnimation(id),
    () => undefined,
  );
}

function queueRuntimeImportedInvalidation(id?: string): void {
  const pending = runtimeImportedModule;
  if (!pending) return;
  void pending.then(
    (runtime) => runtime.invalidatePublicImportedAnimation(id),
    () => undefined,
  );
}

async function loadRuntimePrepAnimation(
  meta: PublicAnimationMeta,
): Promise<ProblemPlugin<any, any>> {
  const runtime = await getRuntimePrepModule();
  return runtime.loadPublicPrepAnimation(meta);
}

async function loadRuntimeImportedAnimation(
  meta: PublicAnimationMeta,
): Promise<ProblemPlugin<any, any>> {
  const runtime = await getRuntimeImportedModule();
  return runtime.loadPublicImportedAnimation(meta);
}

export function listAnimationMeta(): AnimationMeta[] {
  return [...cachedAnimationMeta];
}

export function getAnimationMeta(id: string): AnimationMeta | undefined {
  return metaById.get(normalizeId(id));
}

export function listProblems(): ProblemMeta[] {
  return [...cachedProblemRows];
}

export function getProblem(id: string): ProblemMeta | undefined {
  return problemsById.get(normalizeId(id));
}

export function problemIdForAnimation(animationId: string): string {
  return problemByAnimation.get(normalizeId(animationId)) ?? normalizeId(animationId);
}

export function getAnimationsForProblem(problemId: string): AnimationMeta[] {
  const cached = animationsByProblem.get(normalizeId(problemId));
  if (cached) return [...cached];
  const single = getAnimationMeta(problemId);
  return single ? [single] : [];
}

async function loadUncached(pluginId: string): Promise<ProblemPlugin<any, any> | undefined> {
  const meta = metaById.get(pluginId);
  if (!meta) return undefined;
  const plugin =
    meta.group === 'prep'
      ? await loadRuntimePrepAnimation(meta)
      : meta.group === 'imported'
        ? await loadRuntimeImportedAnimation(meta)
        : await (await import('./publicCurated')).loadPublicCuratedAnimation(pluginId);
  if (!plugin) return undefined;
  return stripAuthoredPluginContent(plugin);
}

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
  queueRuntimePrepInvalidation(pluginId);
  queueRuntimeImportedInvalidation(pluginId);
}

export function toPluginMeta(meta: AnimationMeta): PluginMeta {
  return {
    id: meta.id,
    title: meta.title,
    difficulty: (meta.difficulty || 'Medium') as PluginMeta['difficulty'],
    tags: meta.tags,
    summary: meta.summary,
  };
}
