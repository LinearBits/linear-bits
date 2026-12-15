import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import {
  clearResumeRequest,
  peekResumeRequest,
  requestResume,
  subscribeResumeRequest,
  takeResumeRequest,
} from './resumeHandoff';

function row(id: string, overrides: Partial<InterviewSummary> = {}): InterviewSummary {
  return {
    id,
    title: 'Interview',
    brief: null,
    status: 'active',
    roomCode: 'ROOM',
    guestLinkEnabled: true,
    canvasLocked: false,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

afterEach(() => clearResumeRequest());

describe('resumeHandoff', () => {
  it('carries a request from producer to a single consumer', () => {
    requestResume(row('s1'));
    expect(peekResumeRequest()?.id).toBe('s1');
    expect(takeResumeRequest()?.id).toBe('s1');
    // Consumed — a second take is empty so a later mount cannot re-fire.
    expect(takeResumeRequest()).toBeNull();
    expect(peekResumeRequest()).toBeNull();
  });

  it('overwrites an unconsumed request with the latest', () => {
    requestResume(row('s1'));
    requestResume(row('s2'));
    expect(takeResumeRequest()?.id).toBe('s2');
  });

  it('notifies subscribers on request, take, and clear', () => {
    const spy = vi.fn();
    const off = subscribeResumeRequest(spy);
    requestResume(row('s1'));
    takeResumeRequest();
    requestResume(row('s2'));
    clearResumeRequest();
    off();
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('take on an empty channel does not notify', () => {
    const spy = vi.fn();
    const off = subscribeResumeRequest(spy);
    expect(takeResumeRequest()).toBeNull();
    off();
    expect(spy).not.toHaveBeenCalled();
  });
});
