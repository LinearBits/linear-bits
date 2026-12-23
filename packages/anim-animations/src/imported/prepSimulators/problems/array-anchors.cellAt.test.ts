/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { cellAt } from './array-anchors';

describe('cellAt', () => {
  it('skips the area band drawn before the bars', () => {
    const row = document.createElement('div');
    row.innerHTML =
      '<div class="ac-band"></div><div class="ac-col" id="a"></div><div id="b"></div>';
    expect(cellAt(row, 0)?.id).toBe('a');
    expect(cellAt(row, 1)?.id).toBe('b');
    expect(cellAt(row, 2)).toBeNull();
  });
});
