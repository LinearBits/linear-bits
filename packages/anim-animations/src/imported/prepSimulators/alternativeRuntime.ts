/// <reference types="vite/client" />
import type { PrepProblem } from '../prepTypes';
import { simulatorSlug } from './runtime';
import type { AlternativeModule, AlternativeSimulator } from './types';

const moduleLoaders = import.meta.glob<AlternativeModule>('./alternatives/*.tsx');
const pending = new Map<string, Promise<AlternativeSimulator | undefined>>();

function modulePath(problem: Pick<PrepProblem, 'id' | 'topic'>, approachId: string): string {
  return `./alternatives/${simulatorSlug(problem)}--${approachId}.tsx`;
}

/** True when an alternate replay is authored for this approach. */
export function hasPrepAlternativeSimulator(
  problem: Pick<PrepProblem, 'id' | 'topic'>,
  approachId: string,
): boolean {
  return modulePath(problem, approachId) in moduleLoaders;
}

export function loadPrepAlternativeSimulator(
  problem: Pick<PrepProblem, 'id' | 'topic'>,
  approachId: string,
): Promise<AlternativeSimulator | undefined> {
  const key = `${problem.id}--${approachId}`;
  const cached = pending.get(key);
  if (cached) return cached;
  const load = moduleLoaders[modulePath(problem, approachId)];
  if (!load) return Promise.resolve(undefined);
  const next = load()
    .then((module) =>
      module.manifestId === problem.id && module.approachId === approachId
        ? module.simulator
        : undefined,
    )
    .finally(() => {
      if (pending.get(key) === next) pending.delete(key);
    });
  pending.set(key, next);
  return next;
}

/**
 * The public build knows an animation only by id, not by its problem row:
 * `prep-arrays-two-sum--brute-force-pairs` → `alternatives/two-sum--brute-force-pairs.tsx`.
 */
export function loadPrepAlternativeSimulatorById(
  problemId: string,
  approachId: string,
): Promise<AlternativeSimulator | undefined> {
  const suffix = `--${approachId}.tsx`;
  const match = Object.keys(moduleLoaders)
    .filter((path) => path.endsWith(suffix))
    .sort((a, b) => b.length - a.length)
    .find((path) => problemId.endsWith(`-${path.slice('./alternatives/'.length, -suffix.length)}`));
  if (!match) return Promise.resolve(undefined);
  const slug = match.slice('./alternatives/'.length, -suffix.length);
  const topic = problemId.slice('prep-'.length, -(slug.length + 1));
  return loadPrepAlternativeSimulator({ id: problemId, topic }, approachId);
}

export function invalidatePrepAlternativeSimulator(): void {
  pending.clear();
}
