import { expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({ platformFetchResult: vi.fn() }));
vi.mock('./platformClient', () => ({ platformFetchResult: client.platformFetchResult }));

import { fetchRunQuota } from './runQuotaApi';

it('binds the quota read to the profile shown by Learn', async () => {
  client.platformFetchResult.mockResolvedValue({
    ok: true,
    status: 200,
    data: { unlimited: true },
  });

  await fetchRunQuota('acct-1');

  expect(client.platformFetchResult).toHaveBeenCalledWith(
    '/api/learning/run-quota?expected_profile_id=acct-1',
  );
});
