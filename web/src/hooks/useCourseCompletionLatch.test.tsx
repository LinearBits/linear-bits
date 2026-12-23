// @vitest-environment happy-dom

import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { Course } from '@/content/types';

const state = vi.hoisted(() => ({
  completeEnrollment: vi.fn(),
  upsertEnrollment: vi.fn(),
  isComplete: vi.fn(),
  auth: { profile: {}, userId: 'account-one', isAnonymous: false, impersonating: false },
  enrollments: { byCourse: {} as Record<string, { progress: number; completedAt?: number }> },
  access: { canMark: true, pending: false, requireAccount: vi.fn(() => true) },
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => state.access,
}));
vi.mock('@/platform', () => ({ completeEnrollment: state.completeEnrollment }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => state.auth }));
vi.mock('@/store/persistence/enrollments', () => ({
  upsertEnrollment: state.upsertEnrollment,
  useEnrollments: () => state.enrollments,
}));
import {
  resetCourseCompletionRequestsForTests,
  useCourseCompletionLatch,
} from './useCourseCompletionLatch';

const course = {
  id: 'course-one',
  topics: [{ items: [{ id: 'item-one', requiredForCompletion: true, curriculumRole: 'core' }] }],
} as Course;
const completedAt = '2026-10-06T10:00:00.000Z';

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

describe('useCourseCompletionLatch', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    resetCourseCompletionRequestsForTests(runtime);
    state.completeEnrollment.mockReset();
    state.upsertEnrollment.mockReset();
    state.isComplete.mockReset().mockReturnValue(true);
    state.auth = { profile: {}, userId: 'account-one', isAnonymous: false, impersonating: false };
    state.enrollments = { byCourse: {} };
    state.access = { canMark: true, pending: false, requireAccount: vi.fn(() => true) };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not claim completion when the server rejects it', async () => {
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });

    renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledWith(course.id));
    expect(state.upsertEnrollment).not.toHaveBeenCalled();
  });

  it('latches only the verified server completion', async () => {
    state.completeEnrollment.mockResolvedValue({
      ok: true,
      data: { courseId: course.id, progress: 1, completedAt },
    });

    renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.upsertEnrollment).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(state.upsertEnrollment).toHaveBeenCalledWith(course.id, {
        progress: 1,
        completedAt: Date.parse(completedAt),
      }),
    );
  });

  it('rechecks legacy local completion after enrollment sync clears it', async () => {
    state.enrollments = {
      byCourse: { [course.id]: { progress: 1, completedAt: Date.parse(completedAt) } },
    };
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });

    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.completeEnrollment).not.toHaveBeenCalled();
    state.enrollments = { byCourse: { [course.id]: { progress: 0 } } };
    rerender();
    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledWith(course.id));
  });

  it('does not request an authenticated completion for a guest', () => {
    state.auth.isAnonymous = true;
    renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.completeEnrollment).not.toHaveBeenCalled();
  });

  it('rechecks completion when the resolver’s evidence changes', async () => {
    state.isComplete.mockReturnValue(false);
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });
    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.completeEnrollment).not.toHaveBeenCalled();

    // A new resolver (say, a Recall Dojo completion landed) is a new isComplete.
    state.isComplete = vi.fn().mockReturnValue(true);
    rerender();
    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledWith(course.id));
  });

  it('rechecks completion when saved evidence changes during a rejected request', async () => {
    let rejectFirst: (value: unknown) => void = () => {};
    state.completeEnrollment
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            rejectFirst = resolve;
          }),
      )
      .mockResolvedValueOnce({ ok: true, data: { courseId: course.id, progress: 1, completedAt } });

    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);
    state.isComplete = vi.fn().mockReturnValue(true);
    rerender();
    await act(async () => rejectFirst({ ok: false, status: 409 }));

    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(state.upsertEnrollment).toHaveBeenCalledWith(course.id, {
        progress: 1,
        completedAt: Date.parse(completedAt),
      }),
    );
  });

  it('silently skips the saved completion for a Free member', () => {
    state.access.canMark = false;
    renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.completeEnrollment).not.toHaveBeenCalled();
    expect(state.access.requireAccount).not.toHaveBeenCalled();
  });

  it('waits for entitlements to settle before requesting completion', async () => {
    state.access.pending = true;
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });
    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    expect(state.completeEnrollment).not.toHaveBeenCalled();
    state.access = { ...state.access, pending: false };
    rerender();
    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledWith(course.id));
  });

  it('does not request completion in an interview workspace', () => {
    renderHook(() => useCourseCompletionLatch([course], state.isComplete, false));
    expect(state.completeEnrollment).not.toHaveBeenCalled();
  });

  it('ignores an old account response after the account changes', async () => {
    let finishOld: (value: unknown) => void = () => {};
    state.completeEnrollment
      .mockImplementationOnce(() => new Promise((resolve) => (finishOld = resolve)))
      .mockResolvedValueOnce({ ok: false, status: 409 });

    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    state.auth.userId = 'account-two';
    rerender();
    await act(async () => finishOld({ ok: true, data: { progress: 1, completedAt } }));
    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledTimes(2));
    expect(state.upsertEnrollment).not.toHaveBeenCalled();
  });
  it('does not re-send a refused completion on every progress change', async () => {
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });
    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    await waitFor(() => expect(state.completeEnrollment).toHaveBeenCalledTimes(1));
    await act(async () => {});

    for (let commit = 0; commit < 5; commit += 1) {
      state.isComplete = vi.fn().mockReturnValue(true);
      state.enrollments = { byCourse: {} };
      rerender();
    }
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);
  });

  it('asks again after a refusal while evidence may still be syncing, then stops', async () => {
    vi.useFakeTimers();
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });
    const { rerender } = renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);

    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    expect(state.completeEnrollment).toHaveBeenCalledTimes(2);
    await act(async () => vi.advanceTimersByTimeAsync(20_000));
    expect(state.completeEnrollment).toHaveBeenCalledTimes(3);

    await act(async () => vi.advanceTimersByTimeAsync(60 * 60_000));
    state.isComplete = vi.fn().mockReturnValue(true);
    rerender();
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(3);
  });

  it('keeps retrying a network or server failure with backoff', async () => {
    vi.useFakeTimers();
    state.completeEnrollment
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' })
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'oops' })
      .mockResolvedValueOnce({ ok: true, data: { courseId: course.id, progress: 1, completedAt } });
    renderHook(() => useCourseCompletionLatch([course], state.isComplete));
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);

    await act(async () => vi.advanceTimersByTimeAsync(4_999));
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);
    for (const delay of [1, 20_000, 80_000, 5 * 60_000]) {
      await act(async () => vi.advanceTimersByTimeAsync(delay));
    }
    expect(state.completeEnrollment).toHaveBeenCalledTimes(5);
    expect(state.upsertEnrollment).toHaveBeenCalledWith(course.id, {
      progress: 1,
      completedAt: Date.parse(completedAt),
    });
  });

  it('sends one request when the workspace and the map ask for the same course', async () => {
    let finish: (value: unknown) => void = () => {};
    state.completeEnrollment.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    renderHook(
      () => {
        useCourseCompletionLatch([course], state.isComplete);
        useCourseCompletionLatch([course], state.isComplete);
      },
      { wrapper },
    );
    const map = renderHook(() => useCourseCompletionLatch([course], state.isComplete), { wrapper });
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);

    await act(async () =>
      finish({ ok: true, data: { courseId: course.id, progress: 1, completedAt } }),
    );
    expect(state.upsertEnrollment).toHaveBeenCalledTimes(1);
    state.enrollments = {
      byCourse: { [course.id]: { progress: 1, completedAt: Date.parse(completedAt) } },
    };
    map.rerender();
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);
  });

  it('keeps a refusal backoff across a remount instead of asking again at once', async () => {
    vi.useFakeTimers();
    state.completeEnrollment.mockResolvedValue({ ok: false, status: 409 });
    const first = renderHook(() => useCourseCompletionLatch([course], state.isComplete), {
      wrapper,
    });
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);
    first.unmount();

    renderHook(() => useCourseCompletionLatch([course], state.isComplete), { wrapper });
    await act(async () => {});
    expect(state.completeEnrollment).toHaveBeenCalledTimes(1);

    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    expect(state.completeEnrollment).toHaveBeenCalledTimes(2);
  });
});
