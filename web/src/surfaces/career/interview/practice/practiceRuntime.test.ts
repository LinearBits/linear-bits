import { describe, expect, it } from 'vitest';
import type {
  InterviewLaunchConfig,
  InterviewLaunchQuestion,
} from '@/lib/interview/interviewLaunch';
import {
  clampCueIndex,
  cueForIndex,
  practiceCueCount,
  practiceCueView,
  practiceDurationMs,
  practiceRemainingMs,
} from './practiceRuntime';

function q(id: string, text: string): InterviewLaunchQuestion {
  return { id, text, category: 'general', asked: false };
}

function config(overrides: Partial<InterviewLaunchConfig> = {}): InterviewLaunchConfig {
  return {
    title: 'Mock',
    durationMinutes: 45,
    questions: [q('a', 'Tell me about yourself'), q('b', 'Reverse a list'), q('c', 'Scale it')],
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

describe('practiceRuntime', () => {
  describe('clampCueIndex', () => {
    it('clamps into bounds and floors', () => {
      expect(clampCueIndex(-3, 3)).toBe(0);
      expect(clampCueIndex(5, 3)).toBe(2);
      expect(clampCueIndex(1.9, 3)).toBe(1);
    });
    it('returns 0 for an empty deck or non-finite index', () => {
      expect(clampCueIndex(2, 0)).toBe(0);
      expect(clampCueIndex(Number.NaN, 3)).toBe(0);
    });
  });

  describe('cueForIndex', () => {
    it('builds a cue at the clamped position with the supplied timestamp', () => {
      const cue = cueForIndex(config(), 1, 1234);
      expect(cue).toEqual({ id: 'b', text: 'Reverse a list', at: 1234, asked: false });
    });
    it('returns null when there are no questions', () => {
      expect(cueForIndex(config({ questions: [] }), 0)).toBeNull();
      expect(cueForIndex(null, 0)).toBeNull();
    });
  });

  describe('practiceCueView', () => {
    it('reports prev/next availability at the deck edges', () => {
      const first = practiceCueView(config(), 0);
      expect(first.index).toBe(0);
      expect(first.total).toBe(3);
      expect(first.hasPrev).toBe(false);
      expect(first.hasNext).toBe(true);

      const last = practiceCueView(config(), 2);
      expect(last.hasPrev).toBe(true);
      expect(last.hasNext).toBe(false);
    });
    it('clamps an out-of-range index into the deck', () => {
      const view = practiceCueView(config(), 99);
      expect(view.index).toBe(2);
      expect(view.cue?.id).toBe('c');
    });
    it('handles an empty deck without a cue', () => {
      const view = practiceCueView(config({ questions: [] }), 0);
      expect(view.total).toBe(0);
      expect(view.cue).toBeNull();
      expect(view.hasPrev).toBe(false);
      expect(view.hasNext).toBe(false);
    });
  });

  describe('clock math', () => {
    it('derives duration in ms and guards bad values', () => {
      expect(practiceDurationMs(config({ durationMinutes: 45 }))).toBe(45 * 60_000);
      expect(practiceDurationMs(config({ durationMinutes: 0 }))).toBe(0);
      expect(practiceDurationMs(null)).toBe(0);
    });
    it('counts down from the start and never goes negative', () => {
      const c = config({ durationMinutes: 1 });
      expect(practiceRemainingMs(c, null, 10_000)).toBe(60_000);
      expect(practiceRemainingMs(c, 10_000, 10_000)).toBe(60_000);
      expect(practiceRemainingMs(c, 10_000, 40_000)).toBe(30_000);
      expect(practiceRemainingMs(c, 10_000, 999_999)).toBe(0);
    });
  });

  it('exposes the deck size', () => {
    expect(practiceCueCount(config())).toBe(3);
    expect(practiceCueCount(null)).toBe(0);
  });
});
