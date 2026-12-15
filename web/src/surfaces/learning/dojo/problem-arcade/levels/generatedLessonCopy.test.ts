import { describe, expect, it } from 'vitest';
import { authoringProblemDojoSeed } from '@/content/dojo/problem/problemDojoAuthoring.testSupport';
import { problemArcadeSpecFromSeed } from './arcadeSpec';
import { buildBisectArcadeLevels } from './bisectLevels';
import { buildFloodArcadeLevels } from './floodLevels';
import { buildListSpliceArcadeLevels } from './spliceLevels';
import { buildFrequencyCountArcadeLevels } from './tallyLevels';
import { buildMemoDfsArcadeLevels } from './vaultLevels';

describe('generated arcade lesson copy', () => {
  it('does not present Recall search values as the generated search board', () => {
    const seed = authoringProblemDojoSeed('binary-search-recursive')!;
    const level = buildBisectArcadeLevels(problemArcadeSpecFromSeed(seed))[3]!;

    expect(seed.training.guardrail).toContain('Target 17');
    expect(level.lesson).not.toContain(seed.training.guardrail);
    expect(level.lesson).toContain('Lower bound keeps the equal midpoint');
  });

  it('does not name a fixed Recall node in a generated flood board', () => {
    const seed = authoringProblemDojoSeed('imp-0-01-bfs-shortest-reach')!;
    const level = buildFloodArcadeLevels(problemArcadeSpecFromSeed(seed))[1]!;

    expect(seed.training.invariant).toContain('Node 6');
    expect(level.lesson).not.toContain(seed.training.invariant);
    expect(level.lesson).toContain('A node already given a distance is not enqueued again');
  });

  it('describes the k on each generated deletion board', () => {
    const seed = authoringProblemDojoSeed('prep-linked-lists-delete-every-kth-node-in-dll')!;
    const levels = buildListSpliceArcadeLevels(problemArcadeSpecFromSeed(seed));

    for (const index of [1, 3]) {
      const level = levels[index]!;
      expect(level.lesson).toContain(`k = ${level.k}`);
      expect(level.lesson).not.toContain(seed.training.nextMove);
    }
    expect(levels[1]!.k).not.toBe(levels[3]!.k);
  });

  it('describes the equal-value ring without claiming a seam already exists', () => {
    const seed = authoringProblemDojoSeed(
      'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
    )!;
    const level = buildListSpliceArcadeLevels(problemArcadeSpecFromSeed(seed))[3]!;

    expect(new Set(level.values).size).toBe(1);
    expect(level.lesson).toContain('hold the same value');
    expect(level.lesson).not.toContain('wraps once at the seam');
  });

  it('does not tell a cycle-free board that a fixed example proves a cycle', () => {
    const seed = authoringProblemDojoSeed('imp-23-detect-cycle')!;
    const level = buildMemoDfsArcadeLevels(problemArcadeSpecFromSeed(seed))[2]!;

    expect(level.objective).toContain('no loop');
    expect(level.lesson).toContain('Paint a node black');
    expect(level.lesson).not.toContain(seed.training.nextMove);
  });

  it('does not name Recall list nodes on a generated deep-copy board', () => {
    const seed = authoringProblemDojoSeed('prep-linked-lists-deep-copy-random-pointers')!;
    const level = buildMemoDfsArcadeLevels(problemArcadeSpecFromSeed(seed))[2]!;

    expect(level.objective).toContain('Copy the 5-node list');
    expect(level.lesson).toContain('Connect both pointers to copies');
    expect(level.lesson).not.toContain(seed.training.nextMove);
  });

  it('teaches generated encoded strings without quoting the Recall strings', () => {
    const seed = authoringProblemDojoSeed(
      'imp-57-check-if-an-original-string-exists-given-two-enc',
    )!;
    const level = buildMemoDfsArcadeLevels(problemArcadeSpecFromSeed(seed))[2]!;

    expect(level.objective).toContain('"11" and "11b"');
    expect(level.lesson).toContain('A digit run changes the difference');
    expect(level.lesson).not.toContain(seed.training.nextMove);
  });

  it('keeps generated tally boards free of fixed Recall letters', () => {
    for (const id of [
      'prep-strings-find-all-subset-words',
      'prep-strings-find-first-unique-character',
      'prep-strings-custom-sort-string',
    ]) {
      const seed = authoringProblemDojoSeed(id)!;
      const level = buildFrequencyCountArcadeLevels(problemArcadeSpecFromSeed(seed))[2]!;

      expect(level.lesson).toContain(seed.title);
      expect(level.lesson).not.toContain(seed.training.nextMove);
    }
  });
});
