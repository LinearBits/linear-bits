import type { ProblemPlugin } from '@linear-anim/runtime';
import { ALTERNATIVE_APPROACHES } from './alternativeApproaches';
import { makePrepAlternativePlugin, makePrepPlugin } from './prepFactory';
import { splitAlternativeAnimationId } from './prepAlternativeIds';
import { PREP_DATA } from './prepManifest';
import {
  invalidatePrepAlternativeSimulator,
  loadPrepAlternativeSimulator,
} from './prepSimulators/alternativeRuntime';
import { invalidatePrepSimulator, loadPrepSimulator } from './prepSimulators/runtime';

const problemById = new Map(PREP_DATA.map((problem) => [problem.id, problem]));
const loaded = new Map<string, ProblemPlugin<any, any>>();
const pendingLoads = new Map<string, Promise<ProblemPlugin<any, any> | undefined>>();
const MAX_LOADED_ANIMATIONS = 8;

/** The plugin's builder: the problem's own replay, or an alternate solution's (`<problemId>--<approachId>`). */
function pluginBuilder(id: string): (() => Promise<ProblemPlugin<any, any> | undefined>) | null {
  const problem = problemById.get(id);
  if (problem) {
    return () => loadPrepSimulator(problem).then((simulator) => makePrepPlugin(problem, simulator));
  }
  const split = splitAlternativeAnimationId(id);
  const owner = split ? problemById.get(split.problemId) : undefined;
  const approach = split
    ? ALTERNATIVE_APPROACHES[split.problemId]?.find((entry) => entry.id === split.approachId)
    : undefined;
  if (!owner || !approach) return null;
  return () =>
    Promise.all([loadPrepAlternativeSimulator(owner, approach.id), loadPrepSimulator(owner)]).then(
      ([alt, sim]) => (alt ? makePrepAlternativePlugin(owner, approach, alt, sim) : undefined),
    );
}

export function loadPrepAnimation(id: string): Promise<ProblemPlugin<any, any> | undefined> {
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

export function invalidateRuntimePrepAnimation(id?: string): void {
  if (id) {
    loaded.delete(id);
    pendingLoads.delete(id);
  } else {
    loaded.clear();
    pendingLoads.clear();
  }
  invalidatePrepSimulator(id);
  invalidatePrepAlternativeSimulator();
}
