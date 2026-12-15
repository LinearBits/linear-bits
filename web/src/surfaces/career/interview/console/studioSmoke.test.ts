// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import {
  CONSOLE_CHANNELS,
  LIVE_CHANNELS,
  PREP_CHANNELS,
  STAGE_MUTE_CHANNELS,
  channelFor,
  channelColor,
} from '@/lib/canvas/consoleChannels';
import {
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import {
  getStudioState,
  flushStudioLaunchConfig,
  patchStudioLaunchConfig,
  scopeStudioLaunchConfig,
  setStudioLaunchConfig,
  STUDIO_LAUNCH_STORAGE_KEY,
} from './studioStore';

describe('Interview Studio smoke', () => {
  it('exposes six live channels plus two setup cards with theme colors', () => {
    expect(LIVE_CHANNELS).toHaveLength(6);
    // Setup + Plan; Loop, Questions and Room access live inside them now.
    expect(PREP_CHANNELS.map((ch) => ch.kind)).toEqual(['prep-brief', 'prep-agenda']);
    expect(CONSOLE_CHANNELS).toHaveLength(11);
    // Live channels come first so the 1–6 hotkeys keep their indexes.
    expect(CONSOLE_CHANNELS.slice(0, 6)).toEqual(LIVE_CHANNELS);
    for (const ch of CONSOLE_CHANNELS) {
      expect(ch.color.startsWith('var(') || ch.color.startsWith('oklch')).toBe(true);
      expect(channelFor(ch.kind)?.label).toBe(ch.label);
      expect(channelColor(ch.kind)).toBe(ch.color);
    }
    // Setup cards are prep-only AND stage-muted (candidates can never see them).
    for (const ch of PREP_CHANNELS) {
      expect(ch.prepOnly).toBe(true);
      expect(ch.stageMuted).toBe(true);
    }
  });

  it('aliases legacy interview panel kinds to canonical channels', () => {
    expect(channelFor('interview-room')?.kind).toBe('interview-session');
    expect(channelFor('interview-scorecard')?.kind).toBe('interview-evaluation');
  });

  it('defines stage-mute host channels', () => {
    expect(STAGE_MUTE_CHANNELS).toContain('interview-session');
    expect(STAGE_MUTE_CHANNELS).toContain('interview-evaluation');
  });

  it('keeps the launch plan available when durable persistence is offline', () => {
    const config = buildInterviewLaunchConfig(defaultInterviewPrepDraft());
    setStudioLaunchConfig(config);
    expect(getStudioState().launchConfig).toEqual(config);
    expect(JSON.parse(sessionStorage.getItem(STUDIO_LAUNCH_STORAGE_KEY) ?? '{}').room).toBeNull();
    scopeStudioLaunchConfig('ABCD');
    patchStudioLaunchConfig({ notes: 'Offline notes survive reloads.' });
    flushStudioLaunchConfig();
    const stored = JSON.parse(sessionStorage.getItem(STUDIO_LAUNCH_STORAGE_KEY) ?? '{}');
    expect(stored.room).toBe('ABCD');
    expect(stored.config.notes).toBe('Offline notes survive reloads.');
    setStudioLaunchConfig(null);
    expect(sessionStorage.getItem(STUDIO_LAUNCH_STORAGE_KEY)).toBeNull();
  });
});
