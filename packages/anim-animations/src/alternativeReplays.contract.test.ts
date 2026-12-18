/**
 * Contract for alternate-solution replays in every group: each file names a real
 * approach of its problem, sits where `alternativeFile` says, is listed in
 * problemVariants.json, records every example its tab offers, carries that
 * approach's code, and ends on the answer the problem's own replay reaches.
 */
import { describe, expect, it } from 'vitest';
import manifest from '../manifest.json';
import { alternativeFile, loadVariants } from '../scripts/build-manifest.mjs';
import { ALTERNATIVE_APPROACHES } from './imported/alternativeApproaches';
import { alternativeAnimationId, splitAlternativeAnimationId } from './imported/prepAlternativeIds';
import { PREP_DATA } from './imported/prepManifest';
import type { AlternativeModule } from './imported/simulators/types';
import { loadAnimation } from './registry';

const modules = {
  ...import.meta.glob<AlternativeModule>('./imported/prepSimulators/alternatives/*.tsx', {
    eager: true,
  }),
  ...import.meta.glob<AlternativeModule>('./imported/simulators/alternatives/*.tsx', {
    eager: true,
  }),
  ...import.meta.glob<AlternativeModule>('./curatedAlternatives/*.tsx', { eager: true }),
};
const variants: Record<string, { animations: string[] }> = loadVariants();

/**
 * Problems with more than one right answer: any topological order is valid, so
 * Kahn's queue and a DFS post-order agree on validity, not on one order. Both
 * replays still have to end on a correct answer.
 */
const MANY_RIGHT_ANSWERS = new Set([
  'imp-0-08-topological-sort-with-dfs',
  'imp-20-course-schedule',
]);
const rows = new Map(manifest.animations.map((row) => [row.id, row]));

describe('alternate-solution replay ids', () => {
  it('round-trip through the problem and approach ids', () => {
    const id = alternativeAnimationId('prep-arrays-two-sum', 'brute-force-pairs');
    expect(id).toBe('prep-arrays-two-sum--brute-force-pairs');
    expect(splitAlternativeAnimationId(id)).toEqual({
      problemId: 'prep-arrays-two-sum',
      approachId: 'brute-force-pairs',
    });
    // A problem id may end in a hyphen; the approach id never holds `--`.
    expect(
      splitAlternativeAnimationId('imp-79-partition-minimize-sum---two-pointer-meet-in-the-middle'),
    ).toEqual({
      problemId: 'imp-79-partition-minimize-sum-',
      approachId: 'two-pointer-meet-in-the-middle',
    });
    expect(splitAlternativeAnimationId('prep-arrays-two-sum')).toBeNull();
    expect(splitAlternativeAnimationId('--x')).toBeNull();
    expect(splitAlternativeAnimationId('prep-arrays-two-sum--')).toBeNull();
  });

  it('never collide with a problem id', () => {
    expect(PREP_DATA.filter((problem) => problem.id.includes('--'))).toEqual([]);
    for (const approaches of Object.values(ALTERNATIVE_APPROACHES)) {
      expect(approaches.filter((approach) => approach.id.includes('--'))).toEqual([]);
    }
    expect(
      manifest.problems.filter((problem: { id: string }) => problem.id.includes('--')),
    ).toEqual([]);
  });
});

describe('alternate-solution replays', () => {
  const entries = Object.entries(modules);

  it('exist', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it.each(entries)(
    '%s matches its approach, its examples and the problem answer',
    async (path, module) => {
      const owner = rows.get(module.manifestId);
      expect(owner, `${path}: unknown problem ${module.manifestId}`).toBeDefined();
      if (!owner) return;
      expect(path).toBe(`./${alternativeFile(owner, module.approachId)}`);
      const approach = ALTERNATIVE_APPROACHES[owner.id]?.find((a) => a.id === module.approachId);
      expect(
        approach,
        `${path}: ${module.approachId} is not an approach of ${owner.id}`,
      ).toBeDefined();

      const id = alternativeAnimationId(owner.id, module.approachId);
      expect(variants[owner.id]?.animations, `${id} is listed in problemVariants.json`).toContain(
        id,
      );
      expect(rows.get(id)?.problemId, `${id} has a manifest row`).toBe(owner.id);

      const [plugin, primary] = await Promise.all([loadAnimation(id), loadAnimation(owner.id)]);
      expect(plugin?.meta.id).toBe(id);
      expect(plugin?.code?.approachId).toBe(module.approachId);
      expect(module.simulator.time).toMatch(/^O\(/);
      expect(module.simulator.space).toMatch(/^O\(/);
      expect(primary).toBeDefined();
      if (!plugin || !primary) return;

      const inputs = module.simulator.inputs ?? primary.inputs;
      expect(plugin.inputs).toEqual(inputs);
      for (const input of inputs) {
        const frames = module.simulator.record(input.value);
        expect(frames.length, `${id}/${input.id} records frames`).toBeGreaterThan(1);
        expect(frames[0]?.move.type, `${id}/${input.id} opens on INIT`).toBe('INIT');
        for (const frame of frames) {
          expect(frame.move.caption, `${id}/${input.id}/${frame.move.type}`).not.toMatch(
            /undefined|NaN/,
          );
        }
        if (module.simulator.inputs || !module.simulator.verdict || !primary.verdict) continue;
        const answer = module.simulator.verdict(frames);
        const expected = primary.verdict(primary.record(input.value));
        if (MANY_RIGHT_ANSWERS.has(owner.id)) {
          expect(answer.ok, `${id}/${input.id} answer is valid`).toBe(expected.ok);
          continue;
        }
        expect(answer.label, `${id}/${input.id} answer`).toBe(expected.label);
      }
    },
  );
});
