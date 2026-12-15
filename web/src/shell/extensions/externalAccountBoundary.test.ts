import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { createPlatformHost, type ExtensionHostServices } from './createPlatformHost';

function services(fetchImpl: typeof fetch): ExtensionHostServices {
  return {
    viewer: { signedIn: true, displayName: 'Member', staff: false },
    navigate: vi.fn(),
    notify: vi.fn(),
    isFlagEnabled: () => true,
    fetchImpl,
  };
}

describe('module host account boundaries', () => {
  beforeEach(() => resetAccountSessionForTests());
  afterEach(() => resetAccountSessionForTests());

  it('revokes module fetch bodies across account changes', async () => {
    publishAccountSession({ id: 'a', anonymous: false });
    const host = createPlatformHost(
      services(vi.fn(async () => Response.json({ secret: 'A' }))),
      'course-notes',
    );
    const response = await host.fetch('/api/ext/course-notes');
    publishAccountSession({ id: 'b', anonymous: false });
    await expect(Promise.resolve().then(() => response.json())).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
