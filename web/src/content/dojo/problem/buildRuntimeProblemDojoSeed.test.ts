import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { authoringProblemDojoSeeds } from './problemDojoAuthoring.testSupport';
import { buildRuntimeProblemDojoSeed } from './buildRuntimeProblemDojoSeed';
import { PROBLEM_DOJO_AUTHORED_TRAINING } from './problemDojoCatalog';
import { loadAuthoredProblemDojoTraining } from './_generated/problemDojoAuthoredTraining';

const training = vi.hoisted(() => ({ failNext: false }));

vi.mock('./problemDojoTraining', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./problemDojoTraining')>();
  return {
    ...actual,
    buildProblemDojoTrainingModel: (
      ...args: Parameters<typeof actual.buildProblemDojoTrainingModel>
    ) => {
      if (training.failNext) {
        training.failNext = false;
        throw new Error('training model failed');
      }
      return actual.buildProblemDojoTrainingModel(...args);
    },
  };
});

describe('buildRuntimeProblemDojoSeed', () => {
  it('routes production briefs through the paid-content-safe build alias', () => {
    const source = readFileSync(
      new URL('./buildRuntimeProblemDojoSeed.ts', import.meta.url),
      'utf8',
    );
    expect(source).toContain("import('@/content/problemBriefs')");
    expect(source).not.toContain("import('@/content/_generated/problemBriefs')");
  });

  it('fails closed on unknown plugin ids', async () => {
    await expect(buildRuntimeProblemDojoSeed('')).resolves.toBeUndefined();
    await expect(buildRuntimeProblemDojoSeed('local-unseeded-problem')).resolves.toBeUndefined();
  });

  it('shares one rebuilt seed per problem across opens', async () => {
    const runtime = createTestRuntime();
    const [pluginId] = Object.keys(authoringProblemDojoSeeds);
    const first = await buildRuntimeProblemDojoSeed(pluginId, runtime);
    expect(first).toBeDefined();
    await expect(buildRuntimeProblemDojoSeed(pluginId, runtime)).resolves.toBe(first);
  });

  it('drops a failed rebuild so the next open retries it', async () => {
    const runtime = createTestRuntime();
    // Not the first id: the test above already cached its seed. An authored
    // override skips the generated model, so pick a problem that derives one.
    const pluginId = Object.keys(authoringProblemDojoSeeds)
      .slice(1)
      .find((id) => !(id in PROBLEM_DOJO_AUTHORED_TRAINING))!;
    training.failNext = true;
    await expect(buildRuntimeProblemDojoSeed(pluginId, runtime)).rejects.toThrow(
      'training model failed',
    );
    await expect(buildRuntimeProblemDojoSeed(pluginId, runtime)).resolves.toMatchObject({
      id: pluginId,
    });
  });

  it('shards every authored training override without drift', async () => {
    const ids = Object.keys(PROBLEM_DOJO_AUTHORED_TRAINING);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      await expect(loadAuthoredProblemDojoTraining(id), id).resolves.toEqual(
        PROBLEM_DOJO_AUTHORED_TRAINING[id],
      );
    }
    await expect(loadAuthoredProblemDojoTraining('__proto__')).resolves.toBeUndefined();
    await expect(
      loadAuthoredProblemDojoTraining('local-unseeded-problem'),
    ).resolves.toBeUndefined();
  });

  it('uses the authored training without deriving a generated model', async () => {
    const pluginId = Object.keys(PROBLEM_DOJO_AUTHORED_TRAINING).find(
      (id) => id !== Object.keys(authoringProblemDojoSeeds)[0],
    )!;
    training.failNext = true;
    const seed = await buildRuntimeProblemDojoSeed(pluginId);
    expect(seed?.training).toEqual(PROBLEM_DOJO_AUTHORED_TRAINING[pluginId]);
    training.failNext = false;
  });

  it('rebuilds every authored seed with identical hands-on training lines', async () => {
    const entries = Object.entries(authoringProblemDojoSeeds);
    expect(entries.length).toBeGreaterThan(300);

    for (const [pluginId, authored] of entries) {
      const runtime = await buildRuntimeProblemDojoSeed(pluginId);
      expect(runtime, pluginId).toBeDefined();
      // The arcade generators and Flow Forge read exactly these fields; a
      // runtime rebuild that drifts from the authored corpus would ship
      // boards and lessons the ladder test never verified.
      expect(
        {
          title: runtime!.title,
          difficulty: runtime!.difficulty,
          pattern: runtime!.training.pattern,
          statement: runtime!.training.statement,
          invariant: runtime!.training.invariant,
          nextMove: runtime!.training.nextMove,
          guardrail: runtime!.training.guardrail,
          proof: runtime!.training.proof,
          family: runtime!.training.family,
        },
        pluginId,
      ).toEqual({
        title: authored.title,
        difficulty: authored.difficulty,
        pattern: authored.training.pattern,
        statement: authored.training.statement,
        invariant: authored.training.invariant,
        nextMove: authored.training.nextMove,
        guardrail: authored.training.guardrail,
        proof: authored.training.proof,
        family: authored.training.family,
      });
    }
  }, 60_000);
});
