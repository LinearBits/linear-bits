import { describe, expect, it } from 'vitest';
import { hasPatchFields, holdsForegroundFields, splitDrainSafePatch } from './drainSafePatch';

describe('splitDrainSafePatch', () => {
  it('keeps the debrief and turning the link off, holds everything else', () => {
    const { safe, held } = splitDrainSafePatch({
      notes: 'n',
      rubric: [],
      recommendation: 'hire',
      guestLinkEnabled: false,
      canvasLocked: true,
      timeline: [],
      questions: [],
      expectedUpdatedAt: 'v1',
    });
    expect(safe).toEqual({
      notes: 'n',
      rubric: [],
      recommendation: 'hire',
      guestLinkEnabled: false,
    });
    expect(held).toEqual({ canvasLocked: true, timeline: [], questions: [] });
  });

  it('holds turning the invite link back on', () => {
    expect(splitDrainSafePatch({ guestLinkEnabled: true })).toEqual({
      safe: {},
      held: { guestLinkEnabled: true },
    });
  });

  it('tells bookkeeping from changes the host made', () => {
    expect(hasPatchFields({ expectedUpdatedAt: 'v1' })).toBe(false);
    expect(holdsForegroundFields({ timeline: [] })).toBe(false);
    expect(holdsForegroundFields({ timeline: [], canvasLocked: true })).toBe(true);
  });
});
