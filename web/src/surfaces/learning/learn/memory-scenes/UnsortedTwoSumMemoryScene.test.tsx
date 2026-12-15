/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UnsortedTwoSumMemoryScene } from './UnsortedTwoSumMemoryScene';

describe('UnsortedTwoSumMemoryScene', () => {
  it('keeps the ledger cue while following the selected example', () => {
    const { container, rerender } = render(
      <UnsortedTwoSumMemoryScene input={{ nums: [11, 15, 2, 8, 7], target: 9 }} />,
    );
    expect(container.textContent).toContain('2 → index 2');
    expect(container.textContent).toContain('2 + 7');

    rerender(<UnsortedTwoSumMemoryScene input={{ nums: [3, 2, 8, 7, 4], target: 6 }} />);
    expect(container.textContent).toContain('2 → index 1');
    expect(container.textContent).toContain('2 + 4');
    expect(container.textContent).not.toContain('2 + 7');
    expect(container.querySelector('desc')?.textContent).toContain('target 6');

    rerender(<UnsortedTwoSumMemoryScene input={{ nums: [1, 4, 8], target: 20 }} />);
    expect(container.textContent).toContain('seek a pair');
    expect(container.querySelector('desc')?.textContent).not.toContain('matching values');
  });
});
