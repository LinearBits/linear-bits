import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gradeCheckpoint } from './learningApi';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  platformFetchResult: (...args: unknown[]) => platformFetchResult(...args),
}));

describe('gradeCheckpoint request', () => {
  beforeEach(() => {
    platformFetchResult.mockReset();
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: {} });
  });

  it('names the content version the answers were given against', async () => {
    await gradeCheckpoint({
      checkpointId: 'cp-1',
      answers: { q1: 'a' },
      expectedContentVersion: 'v7',
    });

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning/grade-checkpoint', {
      method: 'POST',
      body: JSON.stringify({
        checkpointId: 'cp-1',
        answers: { q1: 'a' },
        expectedContentVersion: 'v7',
      }),
    });
  });

  it('leaves the field out when the caller has no version to name', async () => {
    await gradeCheckpoint({ checkpointId: 'cp-1', answers: { q1: 'a' } });

    const [, init] = platformFetchResult.mock.calls[0]!;
    expect(JSON.parse(String(init.body))).toEqual({ checkpointId: 'cp-1', answers: { q1: 'a' } });
  });
});
