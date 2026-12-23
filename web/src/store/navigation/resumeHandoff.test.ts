import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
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

const runtime = createTestRuntime();
afterEach(() => clearResumeRequest(runtime));

describe('resumeHandoff', () => {
  it('carries a request from producer to a single consumer', () => {
    requestResume(row('s1'), runtime);
    expect(peekResumeRequest(runtime)?.id).toBe('s1');
    expect(takeResumeRequest(runtime)?.id).toBe('s1');
    // Consumed — a second take is empty so a later mount cannot re-fire.
    expect(takeResumeRequest(runtime)).toBeNull();
    expect(peekResumeRequest(runtime)).toBeNull();
  });

  it('overwrites an unconsumed request with the latest', () => {
    requestResume(row('s1'), runtime);
    requestResume(row('s2'), runtime);
    expect(takeResumeRequest(runtime)?.id).toBe('s2');
  });

  it('notifies subscribers on request, take, and clear', () => {
    const spy = vi.fn();
    const off = subscribeResumeRequest(runtime, spy);
    requestResume(row('s1'), runtime);
    takeResumeRequest(runtime);
    requestResume(row('s2'), runtime);
    clearResumeRequest(runtime);
    off();
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('take on an empty channel does not notify', () => {
    const spy = vi.fn();
    const off = subscribeResumeRequest(runtime, spy);
    expect(takeResumeRequest(runtime)).toBeNull();
    off();
    expect(spy).not.toHaveBeenCalled();
  });
});
