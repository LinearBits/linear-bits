import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareSmallText, countSmallText } from './check-small-text.mjs';

test('counts only fixed sizes under 12px', () => {
  assert.equal(countSmallText('text-[11px] sm:text-[9.5px] text-[12px] text-xs text-[110px]'), 2);
});

test('a scope may shrink but not grow', () => {
  assert.deepEqual(compareSmallText({ a: 3, b: 1, c: 2 }, { a: 2, b: 2, c: 2 }), {
    grown: ['a'],
    shrunk: ['b'],
  });
});
