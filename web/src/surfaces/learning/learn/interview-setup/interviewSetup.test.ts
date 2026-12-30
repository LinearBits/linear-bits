import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LEARNING_PROFILE } from '@/surfaces/learning/learn/dashboard/learningInsights';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  formatInterviewDay,
  interviewChipLabel,
  interviewSetupNeeded,
  interviewUpgradeLede,
  isInterviewSetupSkipped,
  markInterviewSetupSkipped,
} from './interviewSetup';

describe('interview setup helpers', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('needs a prompt only when company and date are both empty', () => {
    expect(interviewSetupNeeded(DEFAULT_LEARNING_PROFILE)).toBe(true);
    expect(interviewSetupNeeded({ ...DEFAULT_LEARNING_PROFILE, targetCompanyId: 'google' })).toBe(
      false,
    );
    expect(interviewSetupNeeded({ ...DEFAULT_LEARNING_PROFILE, interviewDate: '2026-11-01' })).toBe(
      false,
    );
  });

  it('formats a calendar day in the locale order, without the year', () => {
    expect(formatInterviewDay('2026-03-12', 'en-US')).toBe('Mar 12');
    expect(formatInterviewDay('2026-03-12', 'en-GB')).toBe('12 Mar');
    expect(formatInterviewDay('not-a-date')).toBeNull();
    expect(formatInterviewDay('2026-02-29')).toBeNull();
    expect(formatInterviewDay('2028-02-29', 'en-US')).toBe('Feb 29');
  });

  it('names the saved interview in the Pro upgrade lede', () => {
    expect(interviewUpgradeLede(DEFAULT_LEARNING_PROFILE)).toBe('');
    expect(interviewUpgradeLede({ ...DEFAULT_LEARNING_PROFILE, targetCompanyId: 'google' })).toBe(
      'Use hosted verification while you prepare for Google.',
    );
    expect(
      interviewUpgradeLede(
        { ...DEFAULT_LEARNING_PROFILE, interviewDate: '2026-03-12' },
        new Date(2026, 2, 1),
      ),
    ).toBe(
      `Use hosted verification while you prepare for your interview on ${formatInterviewDay('2026-03-12')}.`,
    );
    expect(
      interviewUpgradeLede(
        {
          ...DEFAULT_LEARNING_PROFILE,
          targetCompanyId: 'google',
          interviewDate: '2026-03-12',
        },
        new Date(2026, 2, 1),
      ),
    ).toBe(
      `Use hosted verification while you prepare for your Google interview on ${formatInterviewDay('2026-03-12')}.`,
    );
  });

  it('labels the header chip from company, date, or both', () => {
    expect(interviewChipLabel(DEFAULT_LEARNING_PROFILE)).toBeNull();
    expect(interviewChipLabel({ ...DEFAULT_LEARNING_PROFILE, targetCompanyId: 'google' })).toBe(
      'Google',
    );
    expect(
      interviewChipLabel(
        { ...DEFAULT_LEARNING_PROFILE, interviewDate: '2026-03-12' },
        new Date(2026, 2, 1),
      ),
    ).toBe('11 days');
    expect(
      interviewChipLabel(
        {
          ...DEFAULT_LEARNING_PROFILE,
          targetCompanyId: 'google',
          interviewDate: '2026-03-12',
        },
        new Date(2026, 2, 1),
      ),
    ).toBe('Google · 11 days');
  });

  it('remembers a skip for this account only', () => {
    expect(isInterviewSetupSkipped('user-1')).toBe(false);
    markInterviewSetupSkipped('user-1');
    expect(isInterviewSetupSkipped('user-1')).toBe(true);
    expect(isInterviewSetupSkipped('user-2')).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED('user-1'))).toBe('1');
  });
});
