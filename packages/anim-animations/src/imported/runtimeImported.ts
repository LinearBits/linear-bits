import type { ProblemPlugin } from '@linear-anim/runtime';
import {
  invalidateAlternativeSimulators,
  loadAlternativeSimulator,
} from '../alternativeSimulators';
import { ALTERNATIVE_APPROACHES } from './alternativeApproaches';
import { makeAlternativePlugin } from './alternativePlugin';
import { makeImportedPlugin } from './factory';
import { IMPORTED_DATA } from './manifest';
import { splitAlternativeAnimationId } from './prepAlternativeIds';
import { problemSummaryFor } from './problemSummaries';
import { invalidateSimulator, loadSimulator } from './simulators/runtime';

const problemById = new Map(IMPORTED_DATA.map((problem) => [problem.id, problem]));
const loaded = new Map<string, ProblemPlugin<any, any>>();
const pendingLoads = new Map<string, Promise<ProblemPlugin<any, any> | undefined>>();
const MAX_LOADED_ANIMATIONS = 8;

/** The plugin's builder: the problem's own replay, or an alternate solution's (`<problemId>--<approachId>`). */
function pluginBuilder(id: string): (() => Promise<ProblemPlugin<any, any> | undefined>) | null {
  const problem = problemById.get(id);
  if (problem) return () => makeImportedPlugin(problem);
  const split = splitAlternativeAnimationId(id);
  const owner = split ? problemById.get(split.problemId) : undefined;
  const approach = split
    ? ALTERNATIVE_APPROACHES[split.problemId]?.find((entry) => entry.id === split.approachId)
    : undefined;
  if (!owner || !approach) return null;
  return () =>
    Promise.all([
      loadAlternativeSimulator(owner.id, approach.id),
      loadSimulator(owner.id, owner.title, owner.category),
    ]).then(([alt, sim]) =>
      alt
        ? makeAlternativePlugin(
            { ...owner, summary: problemSummaryFor(owner, owner.categoryTitle) },
            approach,
            alt,
            sim,
          )
        : undefined,
    );
}

export function loadImportedAnimation(id: string): Promise<ProblemPlugin<any, any> | undefined> {
  const build = pluginBuilder(id);
  if (!build) return Promise.resolve(undefined);

  const cached = loaded.get(id);
  if (cached) {
    loaded.delete(id);
    loaded.set(id, cached);
    return Promise.resolve(cached);
  }
  const inFlight = pendingLoads.get(id);
  if (inFlight) return inFlight;

  const pending = build()
    .then((plugin) => {
      if (plugin && pendingLoads.get(id) === pending) {
        loaded.set(id, plugin);
        if (loaded.size > MAX_LOADED_ANIMATIONS) loaded.delete(loaded.keys().next().value!);
      }
      return plugin;
    })
    .finally(() => {
      if (pendingLoads.get(id) === pending) pendingLoads.delete(id);
    });
  pendingLoads.set(id, pending);
  return pending;
}

export function invalidateRuntimeImportedAnimation(id?: string): void {
  if (id) {
    loaded.delete(id);
    pendingLoads.delete(id);
  } else {
    loaded.clear();
    pendingLoads.clear();
  }
  invalidateSimulator(id);
  invalidateAlternativeSimulators();
}
