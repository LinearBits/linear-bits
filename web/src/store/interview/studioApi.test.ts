import { describe, expect, it } from 'vitest';
import { PREP_FOCUS_LANES, PREP_FOCUS_ORDER, prepFocusLaneFor } from '@/lib/canvas/consoleChannels';
import { resolveStudioMode } from './studioApi';

const flags = (over: Partial<Parameters<typeof resolveStudioMode>[0]>) => ({
  live: false,
  stageMode: false,
  debriefMode: false,
  practiceMode: false,
  ...over,
});

describe('resolveStudioMode', () => {
  it('maps flag combinations onto the five console phases', () => {
    expect(resolveStudioMode(flags({}))).toBe('prep');
    expect(resolveStudioMode(flags({ practiceMode: true }))).toBe('practice');
    expect(resolveStudioMode(flags({ live: true }))).toBe('live');
    expect(resolveStudioMode(flags({ live: true, stageMode: true }))).toBe('stage');
    expect(resolveStudioMode(flags({ debriefMode: true }))).toBe('debrief');
  });

  it('debrief wins over live and practice; stage only exists while live', () => {
    expect(resolveStudioMode(flags({ live: true, debriefMode: true }))).toBe('debrief');
    expect(resolveStudioMode(flags({ practiceMode: true, debriefMode: true }))).toBe('debrief');
    expect(resolveStudioMode(flags({ stageMode: true }))).toBe('prep');
  });
});

describe('prep focus lanes', () => {
  it('every setup card and the launch card own exactly one lane', () => {
    const laned = Object.values(PREP_FOCUS_LANES).flat();
    expect(new Set(laned).size).toBe(laned.length);
    expect(laned.sort()).toEqual(['prep-brief', 'prep-agenda', 'interview-session'].sort());
  });

  it('resolves merged sections to the lane of the card that hosts them', () => {
    expect(prepFocusLaneFor('prep-loop')).toBe('setup');
    expect(prepFocusLaneFor('prep-questions')).toBe('content');
    expect(prepFocusLaneFor('prep-defaults')).toBe('launch');
  });

  it('resolves lanes through channel aliases and rejects live channels', () => {
    expect(prepFocusLaneFor('prep-agenda')).toBe('content');
    // interview-room aliases to interview-session — the launch lane.
    expect(prepFocusLaneFor('interview-room')).toBe('launch');
    expect(prepFocusLaneFor('whiteboard')).toBeNull();
    expect(prepFocusLaneFor(undefined)).toBeNull();
  });

  it('lane order cycles through every lane and ends on `all`', () => {
    expect(PREP_FOCUS_ORDER).toEqual(['setup', 'content', 'launch', 'all']);
    expect(PREP_FOCUS_LANES.setup).toEqual(['prep-brief']);
  });
});
