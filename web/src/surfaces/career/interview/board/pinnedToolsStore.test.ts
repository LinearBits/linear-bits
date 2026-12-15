import { describe, expect, it } from 'vitest';
import { parseCuePinned } from './pinnedToolsStore';

describe('parseCuePinned', () => {
  it('reads the cue from the pinned list', () => {
    expect(parseCuePinned({ pinned: ['cue'] })).toBe(true);
    expect(parseCuePinned({ pinned: [] })).toBe(false);
  });

  it('falls back to nothing pinned for anything else', () => {
    expect(parseCuePinned(null)).toBe(false);
    expect(parseCuePinned('pinned')).toBe(false);
    expect(parseCuePinned({ pinned: 'cue' })).toBe(false);
  });
});
