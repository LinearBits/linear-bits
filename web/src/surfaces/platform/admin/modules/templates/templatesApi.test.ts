import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import { fetchMailPreview, fetchMailRegistry, sendMailTest } from './templatesApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: vi.fn(),
  platformAuthRequest: vi.fn(),
}));

const registry = {
  templates: [],
  messages: [],
  delivery: {
    configured: false,
    provider: 'none',
    from: '',
    contactTo: '',
    appBaseUrl: '',
  },
};

describe('templates API', () => {
  beforeEach(() => vi.mocked(platformFetchStatus).mockReset());

  it('accepts the complete registry emitted by the backend', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: registry });
    expect(await fetchMailRegistry()).toEqual({ ok: true, status: 200, data: registry });
    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/templates');
  });

  it('rejects partial registry responses instead of showing a partial catalog as complete', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { messages: [], delivery: registry.delivery } as never,
    });
    expect(await fetchMailRegistry()).toEqual({
      ok: false,
      status: 200,
      error: 'Mail registry response is invalid.',
    });
  });

  it('only displays nonempty HTML for the requested preview', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'another_template', html: '<html>Wrong mail</html>' },
    });
    expect(await fetchMailPreview('template', 'password_reset')).toEqual({
      ok: false,
      status: 200,
      error: 'Mail preview response is invalid.',
    });
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'password_reset', html: '<html>Reset mail</html>' },
    });
    expect(await fetchMailPreview('template', 'password_reset')).toEqual({
      ok: true,
      status: 200,
      data: { id: 'password_reset', html: '<html>Reset mail</html>' },
    });
    expect(platformFetchStatus).toHaveBeenCalledWith(
      '/api/admin/templates/preview?kind=template&id=password_reset',
    );
  });

  it('posts a test send with only the kind — never a recipient', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'a b', kind: 'message', to: 'me@linearbits.com', subject: '[Test] Hi' },
    });
    const res = await sendMailTest('message', 'a b');
    expect(res.ok).toBe(true);
    expect(platformAuthRequest).toHaveBeenCalledWith('/api/admin/templates/a%20b/test-send', {
      method: 'POST',
      body: JSON.stringify({ kind: 'message' }),
    });
  });

  it('passes a refused test send through and rejects a malformed success', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'outbound mail is not configured',
    });
    expect(await sendMailTest('template', 'x')).toEqual({
      ok: false,
      status: 503,
      error: 'outbound mail is not configured',
    });
    vi.mocked(platformAuthRequest).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {} as never,
    });
    expect((await sendMailTest('template', 'x')).ok).toBe(false);
  });
});
