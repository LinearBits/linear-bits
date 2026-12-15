import {
  DP_MEMORY_PROBLEMS,
  DP_MEMORY_STUDIO_ITEM_IDS,
  DP_MEMORY_UNMAPPED_PROBLEM_IDS,
  type DpMemoryProblem,
  type DpMemoryProblemId,
} from '@/lib/memory/memorizeDpData';
import type { SceneProblem } from '../sceneBookTypes';

/**
 * DP memory records describe a table, not a walk, so they carry `state` /
 * `baseCases` / `transition` / `fillOrder` instead of an invariant and steps.
 * This adapter maps that shape onto what a Scene Book leaf renders.
 */
const STUDIO_IDS: Partial<Record<string, string>> = DP_MEMORY_STUDIO_ITEM_IDS;

/**
 * The palace teaches five problems no course ships (House Robber, Burst Balloons,
 * Partition Equal Subset Sum, Count Palindromic Substrings, Stock With Cooldown).
 * Derived rather than listed, so mapping one of them later just works.
 */
const UNCATALOGED: ReadonlySet<string> = new Set(DP_MEMORY_UNMAPPED_PROBLEM_IDS);

function splitComplexity(complexity: string): { time: string; space: string } {
  const parts = complexity.split('·').map((part) => part.trim());
  const time = parts.find((part) => /time/i.test(part)) ?? parts[0] ?? complexity;
  const space = parts.find((part) => /space/i.test(part)) ?? parts[1] ?? '—';
  return {
    time: time.replace(/\s*\btime\b/i, '').trim(),
    space: space.replace(/\s*\bspace\b/i, '').trim(),
  };
}

function toSceneProblem(problem: DpMemoryProblem): SceneProblem {
  const { time, space } = splitComplexity(problem.complexity);
  const studioItemId = STUDIO_IDS[problem.id];
  return {
    id: problem.id,
    family: problem.family,
    title: problem.title,
    // The state definition IS the invariant of a DP table.
    invariant: problem.state,
    steps: [`Seed: ${problem.baseCases.join(' · ')}`, problem.transition, problem.fillOrder],
    mnemonic: problem.memoryHook,
    pitfall: problem.pitfall,
    edgeCases: problem.edgeChecks,
    timeComplexity: time,
    spaceComplexity: space,
    ...(studioItemId ? { studioItemId } : {}),
    ...(UNCATALOGED.has(problem.id) ? { uncataloged: true as const } : {}),
  };
}

const BY_ID = new Map(DP_MEMORY_PROBLEMS.map((problem) => [problem.id, toSceneProblem(problem)]));

export function requireDpProblem(id: DpMemoryProblemId): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book DP problem is missing: ${id}`);
  return problem;
}
