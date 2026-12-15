import { describe, expect, it } from 'vitest';
import { feedbackFiledDay } from './useFeedbackModel';

// The inbox's since/until filter is read by the server in the operator's zone
// (adminFeedbackQuery sends `tz`), so the client's re-check after an edit must
// use the same day, not the UTC date sliced off the timestamp.
describe('feedbackFiledDay', () => {
  it('reads the filing day in the operator zone', () => {
    // 8pm in New York is already the next day in UTC.
    expect(feedbackFiledDay('2026-11-17T01:00:00Z', 'America/New_York')).toBe('2026-11-16');
    expect(feedbackFiledDay('2026-11-17T01:00:00Z', 'UTC')).toBe('2026-11-17');
    // East of UTC the day turns over first.
    expect(feedbackFiledDay('2026-11-16T20:00:00Z', 'Asia/Tokyo')).toBe('2026-11-17');
  });

  it('falls back to the timestamp date when it cannot be parsed', () => {
    expect(feedbackFiledDay('not a timestamp')).toBe('not a time');
  });
});
