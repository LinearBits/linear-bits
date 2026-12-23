// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { publishAccountSession } from '@/lib/session/accountSession';
import {
  endPractice,
  exitPractice,
  getStudioState,
  setActiveCue,
  setDebriefMode,
  setPrepFocus,
  setStageMode,
  startPractice,
} from './studioStore';

function config(overrides: Partial<InterviewLaunchConfig> = {}): InterviewLaunchConfig {
  return {
    title: 'Mock',
    durationMinutes: 45,
    questions: [{ id: 'a', text: 'Q', category: 'general', asked: false }],
    rubric: [],
    notes: '',
    brief: {
      candidate: '',
      role: 'Engineer',
      company: '',
      objective: '',
      durationMinutes: 45,
      focus: ['coding'],
      agenda: [],
    },
    autoRecord: false,
    settings: { hideHints: true, hideSolutions: true },
    ...overrides,
  };
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createAppRuntime();
});

afterEach(() => exitPractice(runtime));

describe('studioStore practice run', () => {
  it('returns prep to setup when the signed-in learner leaves', () => {
    publishAccountSession({ id: 'learner', anonymous: false });
    setPrepFocus('launch', runtime);
    expect(getStudioState(runtime).prepFocus).toBe('launch');
    publishAccountSession({ id: null, anonymous: true });
    expect(getStudioState(runtime).prepFocus).toBe('setup');
  });

  it('starts a practice run and clears stage/debrief state', () => {
    setStageMode(true, runtime);
    setDebriefMode(true, runtime);
    const c = config();
    startPractice(c, runtime);
    const s = getStudioState(runtime);
    expect(s.practiceMode).toBe(true);
    expect(s.practiceConfig).toBe(c);
    expect(s.debriefMode).toBe(false);
    expect(s.stageMode).toBe(false);
    expect(s.activeCue).toBeNull();
  });

  it('ends a practice run into debrief but keeps it flagged as practice', () => {
    startPractice(config(), runtime);
    setActiveCue({ id: 'a', text: 'Q', at: 0, asked: false }, runtime);
    endPractice(runtime);
    const s = getStudioState(runtime);
    expect(s.practiceMode).toBe(true);
    expect(s.debriefMode).toBe(true);
    expect(s.activeCue).toBeNull();
  });

  it('clears the cued question when an interview ends into its debrief', () => {
    setActiveCue({ id: 'a', text: 'Q', at: 0, asked: false }, runtime);
    setDebriefMode(true, runtime);
    expect(getStudioState(runtime).activeCue).toBeNull();
    expect(getStudioState(runtime).debriefMode).toBe(true);
  });

  it('endPractice is a no-op outside a practice run', () => {
    setDebriefMode(false, runtime);
    endPractice(runtime);
    expect(getStudioState(runtime).debriefMode).toBe(false);
    expect(getStudioState(runtime).practiceMode).toBe(false);
  });

  it('exits practice back to the prep phase', () => {
    startPractice(config(), runtime);
    endPractice(runtime);
    exitPractice(runtime);
    const s = getStudioState(runtime);
    expect(s.practiceMode).toBe(false);
    expect(s.practiceConfig).toBeNull();
    expect(s.debriefMode).toBe(false);
  });
});
