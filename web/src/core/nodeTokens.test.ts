import { describe, expect, it } from 'vitest';
import {
  hasExplicitNodeSize,
  hasExplicitNodeTier,
  layoutEstimate,
  NODE_MAX_W,
  NODE_MIN_W,
  NODE_UI_SCALE,
  layoutFixedWidth,
  NODE_W,
} from './nodeTokens';

describe('nodeTokens', () => {
  it('NODE_UI_SCALE matches the standard width bump over the minimum', () => {
    expect(NODE_UI_SCALE).toBe(NODE_W / NODE_MIN_W);
    expect(NODE_UI_SCALE).toBe(1.25);
  });

  it('scales narrow panel layout estimates', () => {
    expect(layoutEstimate('problem').estH).toBe(Math.round(380 * NODE_UI_SCALE));
  });

  it('caps problem resize at NODE_MAX_W', () => {
    expect(NODE_MAX_W).toBe(600);
    expect(layoutFixedWidth('problem')).toBe(NODE_MAX_W);
    expect(layoutEstimate('problem').cap).toBe(NODE_MAX_W);
  });

  it('registers explicit SIZE + KIND_TIER for the studio board stage kinds', () => {
    for (const kind of ['typing', 'build', 'run', 'practice']) {
      expect(hasExplicitNodeSize(kind), `${kind} missing SIZE entry`).toBe(true);
      expect(hasExplicitNodeTier(kind), `${kind} missing KIND_TIER entry`).toBe(true);
    }
  });
});
