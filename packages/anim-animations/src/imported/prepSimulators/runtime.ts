/// <reference types="vite/client" />
import type { PrepProblem } from '../prepTypes';
import type { ProblemModule, ProblemSimulator } from './types';

const moduleLoaders = import.meta.glob<ProblemModule>([
  './problems/*.tsx',
  '!./problems/*.test.tsx',
]);
const pendingById = new Map<string, Promise<ProblemSimulator | undefined>>();
const modulePathOverrides: Record<string, string> = {
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation':
    './problems/number-of-steps-to-reduce-a-number-in-binary-representation-to-one.tsx',
};

export function simulatorSlug(problem: Pick<PrepProblem, 'id' | 'topic'>): string {
  const prefix = `prep-${problem.topic}-`;
  return problem.id.startsWith(prefix) ? problem.id.slice(prefix.length) : problem.id;
}

function moduleLoader(
  problem: Pick<PrepProblem, 'id' | 'topic'>,
): (() => Promise<ProblemModule>) | undefined {
  const slug = simulatorSlug(problem);
  const exact = moduleLoaders[`./problems/${slug}.tsx`];
  if (exact) return exact;

  const prefix = `./problems/${slug}-`;
  const matches = Object.entries(moduleLoaders).filter(([path]) => path.startsWith(prefix));
  return matches.length === 1 ? matches[0]?.[1] : undefined;
}

function moduleLoaderById(id: string): (() => Promise<ProblemModule>) | undefined {
  const override = modulePathOverrides[id];
  if (override) return moduleLoaders[override];

  const matches = Object.entries(moduleLoaders)
    .filter(([path]) => id.endsWith(`-${path.slice('./problems/'.length, -'.tsx'.length)}`))
    .sort(([left], [right]) => right.length - left.length);
  return matches[0]?.[1];
}

function loadWith(
  id: string,
  load: (() => Promise<ProblemModule>) | undefined,
): Promise<ProblemSimulator | undefined> {
  const cached = pendingById.get(id);
  if (cached) return cached;
  if (!load) return Promise.resolve(undefined);

  const pending = load()
    .then((module) => (module.manifestId === id ? module.simulator : undefined))
    .finally(() => {
      if (pendingById.get(id) === pending) pendingById.delete(id);
    });
  pendingById.set(id, pending);
  return pending;
}

export function loadPrepSimulator(
  problem: Pick<PrepProblem, 'id' | 'topic'>,
): Promise<ProblemSimulator | undefined> {
  return loadWith(problem.id, moduleLoader(problem));
}

export function loadPrepSimulatorById(id: string): Promise<ProblemSimulator | undefined> {
  return loadWith(id, moduleLoaderById(id));
}

export function invalidatePrepSimulator(id?: string): void {
  if (id) pendingById.delete(id);
  else pendingById.clear();
}
