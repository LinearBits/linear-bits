import { describe, expect, it } from 'vitest';
import { PREP_CHANNELS, channelColor } from '@/lib/canvas/consoleChannels';
import { hasExplicitAccent, panelAccent } from './panelAccent';
import { panelNodeChrome } from './panelNodeChrome';

describe('panelAccent', () => {
  it('keeps Notes (and legacy Mistakes kind) on a neutral edge tone', () => {
    expect(panelAccent('notes')).toBe('var(--edge)');
    expect(panelAccent('mistakes')).toBe('var(--edge)');
    expect(hasExplicitAccent('notes')).toBe(true);
    expect(hasExplicitAccent('mistakes')).toBe(true);
  });

  it('does not use warn/bad for Notes / Mistakes panel kinds', () => {
    expect(panelAccent('notes')).not.toBe('var(--warn)');
    expect(panelAccent('mistakes')).not.toBe('var(--bad)');
  });

  it('falls back to accent for unknown kinds', () => {
    expect(panelAccent('not-a-real-kind')).toBe('var(--accent)');
    expect(hasExplicitAccent('not-a-real-kind')).toBe(false);
  });

  it('keeps prep setup accents aligned with interview console channels', () => {
    for (const channel of PREP_CHANNELS) {
      expect(panelAccent(channel.kind), channel.kind).toBe(channelColor(channel.kind));
    }
  });
});

describe('panelAccent prototype keys', () => {
  it('treats Object.prototype member names as unknown kinds', () => {
    for (const kind of ['constructor', 'toString', '__proto__']) {
      expect(hasExplicitAccent(kind)).toBe(false);
      expect(panelAccent(kind)).toBe('var(--accent)');
      expect(panelNodeChrome(kind)).toEqual({});
    }
  });
});
