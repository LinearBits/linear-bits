import { BackgroundVariant } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import { backgroundVariantFor, browseMenuAnchor } from './canvasStageModel';

const stage = { left: 100, top: 50, right: 900, width: 800, height: 600 };

describe('backgroundVariantFor', () => {
  it('maps lines and cross, and falls back to dots', () => {
    expect(backgroundVariantFor('lines')).toBe(BackgroundVariant.Lines);
    expect(backgroundVariantFor('cross')).toBe(BackgroundVariant.Cross);
    expect(backgroundVariantFor('dots')).toBe(BackgroundVariant.Dots);
  });
});

describe('browseMenuAnchor', () => {
  it('anchors to the trigger rect without measuring the stage', () => {
    const stageRect = vi.fn(() => stage);
    const trigger = { left: 10, top: 20, right: 40, width: 30, height: 12 };
    expect(browseMenuAnchor('consoleBar', trigger, stageRect)).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 12,
    });
    expect(stageRect).not.toHaveBeenCalled();
  });

  it('falls back to each source spot on the stage', () => {
    const rect = () => stage;
    expect(browseMenuAnchor('consoleBar', undefined, rect)).toEqual({ x: 740, y: 58 });
    expect(browseMenuAnchor('studioSidebar', undefined, rect)).toEqual({ x: 112, y: 62 });
    expect(browseMenuAnchor('keyboard', undefined, rect)).toEqual({ x: 340, y: 58 });
  });

  it('returns null when the stage is not mounted', () => {
    expect(browseMenuAnchor('keyboard', undefined, () => undefined)).toBeNull();
  });
});
