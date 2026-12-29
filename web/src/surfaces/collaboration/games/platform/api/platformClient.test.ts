import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const platform = vi.hoisted(() => ({
  isArcadeConfigured: vi.fn(),
  platformFetch: vi.fn(),
}));
vi.mock('@/platform/api/platformClient', () => platform);

import { isPlatformConfigured, platformFetch } from './platformClient';

describe('Games platform client', () => {
  it('asks the shared platform client whether the arcade is enabled', async () => {
    platform.isArcadeConfigured.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const runtime = createTestRuntime();

    await expect(isPlatformConfigured(runtime)).resolves.toBe(true);
    await expect(isPlatformConfigured(runtime)).resolves.toBe(false);
    expect(platform.isArcadeConfigured).toHaveBeenCalledWith(runtime);
  });

  it('re-exports the one platform fetch rather than owning a second HTTP stack', () => {
    expect(platformFetch).toBe(platform.platformFetch);
  });
});
