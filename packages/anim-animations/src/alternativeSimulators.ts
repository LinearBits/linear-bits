/// <reference types="vite/client" />
import type { AlternativeModule, AlternativeSimulator } from './imported/simulators/types';

/**
 * Alternate-solution replays for the imported library and the curated set, one
 * file per `<problemId>--<approachId>` (prep keeps its own slug-named folder,
 * see `imported/prepSimulators/alternativeRuntime.ts`). Loaded by id only, so the
 * public build reaches them without the solution tables.
 */
const moduleLoaders: Record<string, () => Promise<AlternativeModule>> = {
  ...import.meta.glob<AlternativeModule>('./imported/simulators/alternatives/*.tsx'),
  ...import.meta.glob<AlternativeModule>('./curatedAlternatives/*.tsx'),
};
const DIRECTORIES = ['./imported/simulators/alternatives/', './curatedAlternatives/'];
const pending = new Map<string, Promise<AlternativeSimulator | undefined>>();

function loaderFor(id: string): (() => Promise<AlternativeModule>) | undefined {
  for (const directory of DIRECTORIES) {
    const load = moduleLoaders[`${directory}${id}.tsx`];
    if (load) return load;
  }
  return undefined;
}

/** True when `<problemId>--<approachId>` has an authored replay here. */
export function hasAlternativeSimulator(problemId: string, approachId: string): boolean {
  return loaderFor(`${problemId}--${approachId}`) !== undefined;
}

export function loadAlternativeSimulator(
  problemId: string,
  approachId: string,
): Promise<AlternativeSimulator | undefined> {
  const id = `${problemId}--${approachId}`;
  const cached = pending.get(id);
  if (cached) return cached;
  const load = loaderFor(id);
  if (!load) return Promise.resolve(undefined);
  const next = load()
    .then((module) =>
      module.manifestId === problemId && module.approachId === approachId
        ? module.simulator
        : undefined,
    )
    .finally(() => {
      if (pending.get(id) === next) pending.delete(id);
    });
  pending.set(id, next);
  return next;
}

export function invalidateAlternativeSimulators(): void {
  pending.clear();
}
