import { describe, expect, it, vi } from 'vitest';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { fetchTokenPrices } from './tokenEconomyApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: vi.fn(),
}));

describe('token price read', () => {
  it('surfaces an incomplete response instead of showing an empty catalog', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: {} });

    await expect(fetchTokenPrices()).resolves.toMatchObject({ ok: false });
  });

  it('retains inactive rows for recovery', async () => {
    const price = {
      action_key: 'code_run',
      target_kind: 'none',
      cost: 2,
      display_name: 'Code run',
      active: false,
    };
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { prices: [price] },
    });

    await expect(fetchTokenPrices()).resolves.toMatchObject({
      ok: true,
      data: [price],
    });
  });
});
