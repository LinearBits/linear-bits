import { expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { recordSubmission, subscribeSubmissionHistory } from './submissionsClient';

const { post, audience } = vi.hoisted(() => ({
  post: vi.fn(),
  audience: { current: 'first-account' },
}));

vi.mock('@/platform', () => ({ platformFetchResult: vi.fn(), platformSyncRequest: post }));
vi.mock('@/platform/api/platformClient', () => ({
  getPlatformFetchAudience: () => audience.current,
}));

it('publishes an acknowledged write to its problem only within the same audience', async () => {
  const runtime = createTestRuntime();
  const first = vi.fn();
  const other = vi.fn();
  const unsubscribe = subscribeSubmissionHistory(runtime, 'two-sum', first);
  const unsubscribeOther = subscribeSubmissionHistory(runtime, 'reverse-list', other);
  const input = {
    itemId: 'two-sum',
    language: 'go',
    verdict: 'accepted',
    passed: 3,
    total: 3,
    runtimeMs: 2,
    code: 'package main',
    contentVersion: 'v1',
  };
  try {
    const replies: Array<(result: unknown) => void> = [];
    post.mockImplementation(() => new Promise((resolve) => replies.push(resolve)));
    const saved = recordSubmission(input, runtime);
    expect(first).not.toHaveBeenCalled();
    replies[0]!({ ok: true });
    expect(await saved).toBe(true);
    expect(first).toHaveBeenCalledOnce();
    expect(other).not.toHaveBeenCalled();

    const savedElsewhere = recordSubmission(input, runtime);
    audience.current = 'latest-account';
    replies[1]!({ ok: true });
    expect(await savedElsewhere).toBe(true);
    expect(first).toHaveBeenCalledOnce();

    post.mockResolvedValueOnce({ ok: false });
    expect(await recordSubmission(input, runtime)).toBe(false);
    expect(first).toHaveBeenCalledOnce();
  } finally {
    unsubscribe();
    unsubscribeOther();
    runtime.dispose();
  }
});
