import { describe, expect, it } from 'vitest';
import {
  adminFeedbackQuery,
  isFeedbackOverdue,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import type { AdminFeedbackRecord } from '@linearbits/shared/feedback/types';

describe('feedback inbox query', () => {
  it('sends the SLA filter and a non-default sort', () => {
    const qs = new URLSearchParams(adminFeedbackQuery({ overdue: true, sort: 'priority' }));
    expect(qs.get('overdue')).toBe('true');
    expect(qs.get('sort')).toBe('priority');
  });

  it('leaves the defaults off the wire', () => {
    expect(adminFeedbackQuery({ overdue: false, sort: 'newest' })).toBe('');
  });

  it('reads the server overdue flag, never a client clock', () => {
    const base = { id: 'a', createdAt: '2000-01-01T00:00:00Z' } as AdminFeedbackRecord;
    expect(isFeedbackOverdue(base)).toBe(false);
    expect(isFeedbackOverdue({ ...base, overdue: true } as AdminFeedbackRecord)).toBe(true);
  });
});
