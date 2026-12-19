import { expect, it } from 'vitest';
import { simulator as randomPickIndex } from './problems/random-pick-index';
import { simulator as randomPickWithWeight } from './problems/random-pick-with-weight';
import { simulator as randomizedSet } from './problems/insert-delete-getrandom-o1';

it('shows the draws that reproduce both random index examples', () => {
  expect(randomPickIndex.inputs).toHaveLength(2);
  for (const sample of randomPickIndex.inputs) {
    expect(sample.label).toContain('draws=');
    expect(randomPickIndex.verdict?.(randomPickIndex.record(sample.value)).label).toBe('index 3');
  }
});

it('shows the ticket values and exact weighted results', () => {
  expect(randomPickWithWeight.inputs).toHaveLength(2);
  const expected = ['[0, 1]', '[0, 0, 1, 1, 2, 2]'];
  for (const [index, answer] of expected.entries()) {
    const sample = randomPickWithWeight.inputs[index]!;
    expect(sample.label).toMatch(/targets|tickets/);
    expect(randomPickWithWeight.verdict?.(randomPickWithWeight.record(sample.value)).label).toBe(
      answer,
    );
  }
});

it('reports the selected RandomizedSet value after a tail swap', () => {
  const sample = randomizedSet.inputs[0]!;
  expect(randomizedSet.verdict?.(randomizedSet.record(sample.value)).label).toBe(
    '[true, true, true, true, 1]',
  );
});
