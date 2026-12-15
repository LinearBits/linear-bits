import { describe, expect, it } from 'vitest';
import {
  EMPTY_ONBOARDING_STATE,
  WHEN_OPTIONS,
  dailyLoadLabel,
  goalForWhen,
  isOnboardingCompleted,
  markOnboardingCompleted,
  normalizeOnboardingState,
  readOnboardingState,
  reminderOptInPreferences,
  reviewDueLabel,
  writeOnboardingState,
} from './onboardingState';
import { STORAGE_KEYS } from '@/store/storageKeys';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('onboarding state', () => {
  it('keeps a free walk in this tab and persists it only for Pro', () => {
    localStorage.clear();
    sessionStorage.clear();
    const state = { ...EMPTY_ONBOARDING_STATE, goal: 'loop' as const };
    writeOnboardingState(state);
    expect(readOnboardingState()).toEqual(state);
    expect(localStorage.getItem(STORAGE_KEYS.LEARN_ONBOARDING)).toBeNull();
    writeOnboardingState(state, true);
    expect(sessionStorage.getItem(STORAGE_KEYS.LEARN_ONBOARDING)).toBeNull();
    expect(readOnboardingState(true)).toEqual(state);
    expect(readOnboardingState()).toEqual(EMPTY_ONBOARDING_STATE);
  });

  it('reads a malformed record field by field, never throwing', () => {
    expect(normalizeOnboardingState(null)).toEqual(EMPTY_ONBOARDING_STATE);
    expect(normalizeOnboardingState('nope')).toEqual(EMPTY_ONBOARDING_STATE);
    expect(
      normalizeOnboardingState({
        goal: 'loop',
        when: 'yesterday',
        patternId: 'dp',
        roomAnswer: { patternId: 'dp', correct: 'yes' },
        furthestStep: 3.7,
        completedAt: 'now',
      }),
    ).toEqual({
      goal: 'loop',
      when: '',
      patternId: 'dp',
      roomAnswer: null,
      completedAt: null,
    });
  });

  it('derives a goal from the timeline: a dated interview is a loop, no date is staying sharp', () => {
    expect(goalForWhen('sprint')).toBe('loop');
    expect(goalForWhen('month')).toBe('loop');
    expect(goalForWhen('quarter')).toBe('loop');
    expect(goalForWhen('open')).toBe('sharp');
  });

  it('keeps a well-formed answer intact', () => {
    const answer = { patternId: 'bfs', correct: false, choice: 0, due: 5, answeredAt: 1 };
    expect(normalizeOnboardingState({ roomAnswer: answer }).roomAnswer).toEqual(answer);
  });

  it('labels the first review from the card due time, not a constant', () => {
    const now = 1_000_000_000_000;
    expect(reviewDueLabel(now - 1, now)).toBe('now');
    expect(reviewDueLabel(now + 10 * 60_000, now)).toBe('today');
    expect(reviewDueLabel(now + 26 * HOUR, now)).toBe('1 day');
    expect(reviewDueLabel(now + 2 * DAY - 1, now)).toBe('2 days');
    expect(reviewDueLabel(now + 6.6 * DAY, now)).toBe('7 days');
  });

  it('describes each timeline as an estimate with a study budget the profile can hold', () => {
    for (const option of WHEN_OPTIONS) {
      expect(option.dailyMinutes % 5).toBe(0);
      expect(option.dailyMinutes).toBeGreaterThanOrEqual(10);
      // Singular is reachable now that the count is derived: the lightest
      // budget (15 min) buys one room at the catalog's ~8 min pace.
      expect(dailyLoadLabel(option)).toMatch(/^~\d+ rooms?\/day · \d+ min$/);
    }
  });
});

describe('reminderOptInPreferences', () => {
  it('turns reminders on without overwriting saved cadence, zone, or quiet hours', () => {
    expect(
      reminderOptInPreferences(
        {
          optedIn: false,
          cadence: 'weekly',
          timezone: 'Europe/Berlin',
          quietHoursStart: '22:00',
          quietHoursEnd: '07:00',
        },
        'America/Los_Angeles',
      ),
    ).toEqual({
      optedIn: true,
      cadence: 'weekly',
      timezone: 'Europe/Berlin',
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
    });
    expect(reminderOptInPreferences(null, 'America/Los_Angeles')).toEqual({
      optedIn: true,
      cadence: 'daily',
      timezone: 'America/Los_Angeles',
      quietHoursStart: '',
      quietHoursEnd: '',
    });
  });

  it('detects and marks onboarding completion', () => {
    localStorage.clear();
    sessionStorage.clear();
    expect(isOnboardingCompleted()).toBe(false);

    markOnboardingCompleted(true);
    expect(isOnboardingCompleted()).toBe(true);
  });
});
