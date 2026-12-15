import { describe, expect, it } from 'vitest';
import { collapsedIdForStage, problemBriefHostsChrome, showSideSlot } from './studioSideSlot';

describe('showSideSlot', () => {
  it('keeps Understand / Run full-page', () => {
    expect(showSideSlot('overview')).toBe(false);
    expect(showSideSlot('run')).toBe(false);
    expect(showSideSlot('reflect')).toBe(false);
    expect(showSideSlot('recall')).toBe(false);
    expect(showSideSlot('assemble')).toBe(false);
  });
});

describe('collapsedIdForStage', () => {
  it('never rails a side column — full-page stages have none', () => {
    expect(collapsedIdForStage('overview')).toBeNull();
    expect(collapsedIdForStage('run')).toBeNull();
  });
});

describe('problemBriefHostsChrome', () => {
  const base = {
    activeStage: 'overview',
    hiddenIds: new Set<string>(),
    collapsedId: null as string | null,
    maximizedId: null as string | null,
  };

  it('does not host chrome on full-page spine stages', () => {
    expect(problemBriefHostsChrome(base)).toBe(false);
    expect(problemBriefHostsChrome({ ...base, activeStage: 'run' })).toBe(false);
  });
});

describe('two-sum-sorted overview gallery', () => {
  it('ships Board / Decision / Example mermaid pages', async () => {
    const { getDesignMermaid } = await import('@linear-anim/animations');
    const spec = getDesignMermaid('two-sum-sorted');
    expect(spec?.title).toMatch(/Two Sum II/i);
    expect(spec?.pages.map((page) => page.tab)).toEqual(['Board', 'Decision', 'Example']);
    expect(spec?.pages.every((page) => page.source.trim().length > 0)).toBe(true);
    // Flowchart notes must use block form — one-line `note … of X:` breaks Board render.
    expect(spec?.pages.some((page) => /note\s+\w+\s+of\s+\w+\s*:/.test(page.source))).toBe(false);
  }, 30_000);
});
