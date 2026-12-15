import { expect, it } from 'vitest';
import { WORKED_PREP_BRIEFS } from './workedPracticeBriefs.generated';

const verdictLabels: Record<string, readonly string[]> = {
  'prep-trees-is-complete': ['complete', 'not complete'],
  'prep-math-is-palindromic-number': ['palindrome', 'not a palindrome'],
};

it('matches both worked answers to the simulator results for all 159 problems', async () => {
  let checked = 0;
  for (const brief of WORKED_PREP_BRIEFS) {
    const slug = brief.id.slice(`prep-${brief.course}-`.length);
    const { simulator } = await import(`./problems/${slug}.tsx`);
    for (const [index, example] of brief.cases.entries()) {
      const sample = simulator.inputs[index];
      expect(sample, `${brief.id} case ${index + 1} has a simulator input`).toBeDefined();
      expect(simulator.verdict, `${brief.id} has a simulator verdict`).toBeTypeOf('function');
      const actual = sample && simulator.verdict?.(simulator.record(sample.value)).label;
      const expected = verdictLabels[brief.id]?.[index] ?? example.output;
      expect(actual, `${brief.id} case ${index + 1}`).toBe(expected);
      checked++;
    }
  }
  expect(checked).toBe(318);
}, 60_000);
