import { describe, expect, it } from 'vitest';
import { interviewCountdown, interviewCountdownLabel } from './interviewCountdown';

describe('interviewCountdown', () => {
  it('reproduces the destination headline strings', () => {
    expect(interviewCountdown(null, 'headline')).toBe('No interview date');
    expect(interviewCountdown(-1, 'headline')).toBe('Date passed');
    expect(interviewCountdown(0, 'headline')).toBe('Today');
    expect(interviewCountdown(1, 'headline')).toBe('1 day');
    expect(interviewCountdown(12, 'headline')).toBe('12 days');
  });

  it('reproduces the plan panel sentence strings', () => {
    expect(interviewCountdown(null, 'sentence')).toBe('Set a date to pace the plan');
    expect(interviewCountdown(-1, 'sentence')).toBe('Interview date has passed');
    expect(interviewCountdown(0, 'sentence')).toBe('Interview day');
    expect(interviewCountdown(1, 'sentence')).toBe('Tomorrow');
    expect(interviewCountdown(12, 'sentence')).toBe('12 days to go');
  });

  it('speaks the near cases as phrases, not durations', () => {
    expect(interviewCountdownLabel(null)).toBe('No interview date set');
    expect(interviewCountdownLabel(-1)).toBe('Your interview date has passed');
    expect(interviewCountdownLabel(0)).toBe('Your interview is today');
    expect(interviewCountdownLabel(12)).toBe('12 days until your interview');
  });
});
