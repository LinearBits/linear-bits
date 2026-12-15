import { countLabel } from '@/lib/utils/plural';
/**
 * The one interview countdown formatter.
 *
 * Two surfaces used to spell the same reading differently: the run queue's
 * destination printed "12 days" while the plan panel printed "12 days to go",
 * and each carried its own aria-label ladder. Both now come from here, so a
 * copy change lands in one place.
 *
 * `headline` is the terse destination reading; `sentence` is the plan panel's
 * prose. The aria ladder belongs to `headline` — the plan panel's phrase is
 * already a sentence.
 */
export type CountdownTone = 'headline' | 'sentence';

export function interviewCountdown(days: number | null, tone: CountdownTone): string {
  if (tone === 'sentence') {
    if (days == null) return 'Set a date to pace the plan';
    if (days < 0) return 'Interview date has passed';
    if (days === 0) return 'Interview day';
    if (days === 1) return 'Tomorrow';
    return `${days} days to go`;
  }
  if (days == null) return 'No interview date';
  if (days < 0) return 'Date passed';
  if (days === 0) return 'Today';
  return `${countLabel(days, 'day')}`;
}

/**
 * Spoken form of the headline reading. The near cases are phrases rather than
 * durations — "Today until your interview" is not English.
 */
export function interviewCountdownLabel(days: number | null): string {
  if (days == null) return 'No interview date set';
  if (days < 0) return 'Your interview date has passed';
  if (days === 0) return 'Your interview is today';
  return `${interviewCountdown(days, 'headline')} until your interview`;
}
