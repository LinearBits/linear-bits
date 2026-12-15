import { describe, expect, it } from 'vitest';
import { PROBLEM_ARCADE_ENGINES } from '@/content/dojo/problem-arcade/_generated/problemArcadeIndex';
import { buildBisectArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/bisectLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { guidedActionForBisect } from './guidedAction';
import {
  LEVELS,
  createState,
  declareAbsent,
  discard,
  probe,
  simulateOptimal,
  type BisectLevel,
} from './search';

const SPEC: ProblemArcadeSpec = {
  pluginId: 'binary-search',
  title: 'Binary Search',
  difficulty: 'Easy',
  pattern: 'Binary Search',
  statement: 'Search a sorted row.',
  invariant: 'The target stays in the live range.',
  nextMove: 'Probe the middle.',
  guardrail: 'Discard only the impossible half.',
  proof: 'Each probe shrinks the live range.',
};

function guidedRun(level: BisectLevel): number {
  let state = createState(level);
  let actions = 0;
  let done = false;
  for (let guard = 0; guard < level.values.length * 4 + 8; guard += 1) {
    const guided = guidedActionForBisect(level, state);
    expect(guided, `${level.id} action ${actions}`).not.toBeNull();
    if (!guided) break;
    actions += 1;
    if (guided.key === 'm') {
      const result = probe(level, state);
      expect(result.ok, level.id).toBe(true);
      if (!result.ok) break;
      state = result.state;
      if (result.outcome === 'found') done = true;
    } else if (guided.key === 'l' || guided.key === 'h') {
      const result = discard(level, state, guided.key);
      expect(result.ok, level.id).toBe(true);
      if (!result.ok) break;
      state = result.state;
      if (result.outcome === 'lowerBoundComplete') done = true;
    } else if (guided.key === 'x') {
      expect(declareAbsent(level, state).ok, level.id).toBe(true);
      done = true;
    } else {
      throw new Error(`Unsupported guided key ${guided.key}`);
    }
    if (done) break;
  }
  expect(done, `${level.id} guided run did not finish`).toBe(true);
  return actions;
}

describe('Bisect next action', () => {
  it('only suggests valid keys across authored and problem-generated levels', () => {
    const problemIds = Object.entries(PROBLEM_ARCADE_ENGINES)
      .filter(([, kind]) => kind === 'bisect')
      .map(([pluginId]) => pluginId);
    expect(problemIds.length).toBeGreaterThan(0);
    const generated = problemIds.flatMap((pluginId) =>
      (['Easy', 'Medium', 'Hard'] as const).flatMap((difficulty) =>
        buildBisectArcadeLevels({ ...SPEC, pluginId, difficulty }),
      ),
    );
    for (const level of [...LEVELS, ...generated]) {
      expect(guidedRun(level), level.id).toBe(simulateOptimal(level).actions);
    }
  });
});
