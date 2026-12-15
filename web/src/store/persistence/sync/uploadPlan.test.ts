import { expect, it } from 'vitest';
import { createUploadPlan, acknowledgeRows } from './uploadPlan';

it('retries refused, failed and truncated rows with stable timestamp ties', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, updatedAt: id === 'c' ? '2' : '1' }));
  const held = new WeakSet<(typeof items)[number]>();
  function build() {
    const plan = createUploadPlan<(typeof items)[number], (typeof items)[number]>(4, held);
    for (const entry of items)
      plan.add(entry, () => {
        expect(held.has(entry)).toBe(false);
        return { ...entry };
      });
    return plan.finish();
  }
  const { rows, entries, omittedBeforeChunking } = build();
  expect(rows.map((row) => row.id)).toEqual(['c', 'a', 'b', 'd']);
  expect(omittedBeforeChunking).toBe(true);
  acknowledgeRows(rows.slice(0, 2), entries, held, (row) => row.id !== 'a');
  const retry = build();
  expect(retry.rows.map((row) => row.id)).toEqual(['a', 'b', 'd', 'e']);
  expect(retry.omittedBeforeChunking).toBe(false);
  acknowledgeRows(retry.rows, retry.entries, held);
  expect(build().rows).toEqual([]);
  items[0] = { ...items[0]! };
  expect(build().rows).toEqual([items[0]]);
});
