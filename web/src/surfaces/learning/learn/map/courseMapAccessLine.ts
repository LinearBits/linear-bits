import { COURSE_MAP_PROMISE } from '@/lib/seo/site';
import {
  liveMeterLine,
  tokenCount,
  type LiveMeterSheet,
} from '@/surfaces/learning/learn/premium/unlockOutcome';

/**
 * Courses dashboard subtitle. Problems are unpriced (migration 270), so this is the public
 * promise; only a server price for opening a problem brings tokens back.
 */
export function courseMapAccessLine(sheet: LiveMeterSheet): string {
  return liveMeterLine(
    sheet,
    'problem_unlock',
    0,
    COURSE_MAP_PROMISE,
    (cost) =>
      `Every course, topic by topic. ${tokenCount(cost)} ${cost === 1 ? 'opens' : 'open'} a problem — Pro uses no tokens.`,
    COURSE_MAP_PROMISE,
  );
}
