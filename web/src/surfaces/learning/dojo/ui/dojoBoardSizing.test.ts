import { describe, expect, it } from 'vitest';
import {
  DOJO_STAGE_W,
  dojoColumnBudget,
  dojoColumnShare,
  dojoGridChromePx,
  dojoGridChromePxTight,
} from './dojoBoardSizing';

describe('dojoBoardSizing', () => {
  it('uses container-query width, not viewport or %', () => {
    expect(DOJO_STAGE_W).toBe('var(--dojo-stage-w, 100cqw)');
    expect(dojoColumnShare(7, 82, 5.5)).toContain('100cqw');
    expect(dojoColumnBudget(7, 20, 5.5)).toContain('100cqw');
    expect(dojoColumnShare(7, 82, 5.5)).not.toContain('100vw');
    expect(dojoColumnBudget(7, 20, 5.5)).not.toContain('100%');
  });

  it('computes chrome padding for grid gaps', () => {
    expect(dojoGridChromePx(7, 4)).toBe(32);
    expect(dojoGridChromePxTight(7, 2, 8)).toBe(20);
  });
});
