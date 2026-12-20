import { describe, expect, it } from 'vitest';
import {
  LIVE_CODE_LINES,
  LIVE_CODE_NUMS,
  LIVE_CODE_TARGETS,
  LIVE_CODE_TOTAL_CHARS,
  traceBinarySearch,
} from './heroLiveCodeTrace';

describe('traceBinarySearch', () => {
  it.each(LIVE_CODE_TARGETS)('finds %i at its real index on the return line', (target) => {
    const steps = traceBinarySearch(LIVE_CODE_NUMS, target);
    const last = steps.at(-1)!;
    expect(last.found).toBe(LIVE_CODE_NUMS.indexOf(target));
    expect(LIVE_CODE_LINES[last.line]!.trim()).toBe('return mid');
    expect(last.probes).toBeLessThanOrEqual(Math.ceil(Math.log2(LIVE_CODE_NUMS.length + 1)));
  });

  it('narrows the window monotonically and ends on return -1 when missing', () => {
    const steps = traceBinarySearch(LIVE_CODE_NUMS, 40);
    for (let i = 1; i < steps.length; i += 1) {
      expect(steps[i]!.hi - steps[i]!.lo).toBeLessThanOrEqual(steps[i - 1]!.hi - steps[i - 1]!.lo);
    }
    const last = steps.at(-1)!;
    expect(last.found).toBeNull();
    expect(LIVE_CODE_LINES[last.line]!.trim()).toBe('return -1');
  });

  it('counts every typed character including line breaks', () => {
    expect(LIVE_CODE_TOTAL_CHARS).toBe(LIVE_CODE_LINES.join('\n').length);
  });
});
