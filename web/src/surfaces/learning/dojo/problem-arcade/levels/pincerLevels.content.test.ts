import { describe, expect, it } from 'vitest';
import { authoringProblemDojoSeed } from '@/content/dojo/problem/problemDojoAuthoring.testSupport';
import { problemArcadeSpecFromSeed } from './arcadeSpec';
import { buildPincerArcadeLevels } from './pincerLevels';

describe('Two sum II arcade teaching', () => {
  it('teaches the generated no-pair board without quoting a different Recall example', () => {
    const seed = authoringProblemDojoSeed('two-sum-sorted');
    expect(seed).toBeDefined();
    const noPair = buildPincerArcadeLevels(problemArcadeSpecFromSeed(seed!))[2]!;

    expect(noPair.title).toBe('No such pair');
    expect(noPair.lesson).toContain(`Target ${noPair.target}:`);
    expect(noPair.lesson).toContain('short sum rules out the left value');
    expect(noPair.lesson).toContain('long sum rules out the right');
    expect(noPair.lesson).not.toContain(seed!.training.nextMove);
  });
});
