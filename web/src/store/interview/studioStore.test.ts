// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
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

afterEach(() => exitPractice());

describe('studioStore practice run', () => {
  it('returns prep to setup when the signed-in learner leaves', () => {
    publishAccountSession({ id: 'learner', anonymous: false });
    setPrepFocus('launch');
    expect(getStudioState().prepFocus).toBe('launch');
    publishAccountSession({ id: null, anonymous: true });
    expect(getStudioState().prepFocus).toBe('setup');
  });

  it('starts a practice run and clears stage/debrief state', () => {
    setStageMode(true);
    setDebriefMode(true);
    const c = config();
    startPractice(c);
    const s = getStudioState();
    expect(s.practiceMode).toBe(true);
    expect(s.practiceConfig).toBe(c);
    expect(s.debriefMode).toBe(false);
    expect(s.stageMode).toBe(false);
    expect(s.activeCue).toBeNull();
  });

  it('ends a practice run into debrief but keeps it flagged as practice', () => {
    startPractice(config());
    setActiveCue({ id: 'a', text: 'Q', at: 0, asked: false });
    endPractice();
    const s = getStudioState();
    expect(s.practiceMode).toBe(true);
    expect(s.debriefMode).toBe(true);
    expect(s.activeCue).toBeNull();
  });

  it('clears the cued question when an interview ends into its debrief', () => {
    setActiveCue({ id: 'a', text: 'Q', at: 0, asked: false });
    setDebriefMode(true);
    expect(getStudioState().activeCue).toBeNull();
    expect(getStudioState().debriefMode).toBe(true);
  });

  it('endPractice is a no-op outside a practice run', () => {
    setDebriefMode(false);
    endPractice();
    expect(getStudioState().debriefMode).toBe(false);
    expect(getStudioState().practiceMode).toBe(false);
  });

  it('exits practice back to the prep phase', () => {
    startPractice(config());
    endPractice();
    exitPractice();
    const s = getStudioState();
    expect(s.practiceMode).toBe(false);
    expect(s.practiceConfig).toBeNull();
    expect(s.debriefMode).toBe(false);
  });
});
