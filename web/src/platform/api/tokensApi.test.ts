import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spendTokens } from './tokensApi';

const request = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult: request }));

function sentBody(): unknown {
  const init = request.mock.calls[0]?.[1] as { body?: string } | undefined;
  return JSON.parse(init?.body ?? 'null');
}

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ ok: true, status: 200, data: null });
});

describe('spendTokens', () => {
  it('posts the action and target', async () => {
    await spendTokens('problem_unlock', 'two-sum');

    expect(request).toHaveBeenCalledWith(
      '/api/learning/tokens/spend',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(sentBody()).toEqual({ action_key: 'problem_unlock', target_id: 'two-sum' });
  });

  it('adds the quote the learner was shown', async () => {
    await spendTokens('problem_unlock', 'two-sum', 2);

    expect(sentBody()).toEqual({
      action_key: 'problem_unlock',
      target_id: 'two-sum',
      expected_cost: 2,
    });
  });

  it('keeps a quote of zero, which means nothing may be charged', async () => {
    await spendTokens('problem_unlock', 'two-sum', 0);

    expect(sentBody()).toMatchObject({ expected_cost: 0 });
  });

  it('binds the purchase to the account that showed the quote', async () => {
    await spendTokens('problem_unlock', 'two-sum', 2, 'learner-1');

    expect(sentBody()).toEqual({
      action_key: 'problem_unlock',
      target_id: 'two-sum',
      expected_cost: 2,
      expected_profile_id: 'learner-1',
    });
  });
});
