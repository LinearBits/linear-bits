import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import {
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@/lib/session/sessionSignal';

vi.mock('@/lib/network/apiServer', () => ({ apiServerHttpBase: () => 'https://api.example.test' }));

import {
  activateAIProvider,
  activateStorageProvider,
  connectAIProvider,
  connectS3Storage,
  disconnectAIProvider,
  disconnectStorageProvider,
  getIntegrationCatalog,
  getProfileIntegrations,
  startStorageOAuth,
  testStorageProvider,
  updateAIProviderModel,
  verifyAIProvider,
} from './profileIntegrationsApi';

const BASE = 'https://api.example.test/api/profiles/me/integrations';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('profileIntegrationsApi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the status with credentials and no cache', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json({ openai: { configured: true, hint: '1234' } }));

    await expect(getProfileIntegrations()).resolves.toEqual({
      ok: true,
      data: { openai: { configured: true, hint: '1234' } },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      BASE,
      expect.objectContaining({ credentials: 'include', cache: 'no-store' }),
    );
  });

  it('keeps "unreachable" and "malformed" apart from "nothing saved"', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(getProfileIntegrations()).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Network error',
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({ openai: { apiKey: 'x' } }));
    await expect(getProfileIntegrations()).resolves.toEqual({
      ok: false,
      status: 200,
      error: 'Unexpected response',
    });
  });

  it('normalizes AI and storage status and drops every credential-shaped field', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({
        schemaVersion: 2,
        openai: { configured: true, hint: '1234', apiKey: 'never' },
        ai: {
          activeProvider: 'openai',
          providers: [
            { provider: 'openai', configured: true, model: ' gpt-4o ', active: true, apiKey: 'x' },
          ],
        },
        storage: {
          activeProvider: 's3',
          providers: [
            {
              provider: 's3',
              configured: true,
              authKind: 's3',
              active: true,
              config: { bucket: 'exports', secretAccessKey: 'never' },
              credentials: { refreshToken: 'never' },
            },
          ],
        },
      }),
    );

    await expect(getProfileIntegrations()).resolves.toEqual({
      ok: true,
      data: {
        openai: { configured: true, hint: '1234' },
        ai: {
          activeProvider: 'openai',
          providers: [{ provider: 'openai', configured: true, model: 'gpt-4o', active: true }],
        },
        storage: {
          activeProvider: 's3',
          providers: [
            {
              provider: 's3',
              configured: true,
              authKind: 's3',
              active: true,
              config: { bucket: 'exports' },
            },
          ],
        },
      },
    });
  });

  it('passes the server’s own error sentence and status through', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: 'Key validation failed' }, 422));
    await expect(
      connectAIProvider({ provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o' }),
    ).resolves.toEqual({
      ok: false,
      status: 422,
      error: 'Key validation failed',
    });
  });

  it('uses a distinct method for each AI provider action', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(json({ openai: { configured: false } })));

    await connectAIProvider({ provider: 'anthropic', apiKey: ' k ', model: ' m ' });
    await updateAIProviderModel('anthropic', ' m2 ');
    await verifyAIProvider('anthropic');
    await activateAIProvider('anthropic');
    await disconnectAIProvider('anthropic');

    expect(
      fetchMock.mock.calls.map(([url, init]) => [url, init?.method, init?.body ?? null]),
    ).toEqual([
      [`${BASE}/ai/anthropic`, 'PUT', JSON.stringify({ apiKey: 'k', model: 'm', activate: false })],
      [`${BASE}/ai/anthropic`, 'PATCH', JSON.stringify({ model: 'm2' })],
      [`${BASE}/ai/anthropic/verify`, 'POST', null],
      [`${BASE}/ai/runtime`, 'PATCH', JSON.stringify({ provider: 'anthropic' })],
      [`${BASE}/ai/anthropic`, 'DELETE', null],
    ]);
  });

  it('waits longer than server-side verification when connecting or changing a model', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
        const signal = init?.signal;
        if (!signal) throw new Error('Missing request deadline');
        signals.push(signal);
        return new Promise<Response>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      });
      const pending = Promise.all([
        connectAIProvider({ provider: 'anthropic', apiKey: 'key', model: 'model' }),
        updateAIProviderModel('anthropic', 'model-2'),
        verifyAIProvider('anthropic'),
      ]);
      expect(signals).toHaveLength(3);
      await vi.advanceTimersByTimeAsync(29_999);
      expect(signals.every((signal) => !signal.aborted)).toBe(true);
      await vi.advanceTimersByTimeAsync(1);
      expect(signals.every((signal) => signal.aborted)).toBe(true);
      expect((await pending).every((result) => !result.ok && result.status === 0)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses an empty key without a request', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    await expect(
      connectAIProvider({ provider: 'openai', apiKey: '  ', model: 'gpt-4o' }),
    ).resolves.toMatchObject({ ok: false, error: 'Enter an API key.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts only the provider’s own authorization host', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        json({ authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=ok' }, 201),
      )
      .mockResolvedValueOnce(
        json({ authorizationUrl: 'https://accounts.google.com.attacker.test/oauth' }, 201),
      );

    await expect(startStorageOAuth('google_drive', true)).resolves.toMatchObject({ ok: true });
    await expect(startStorageOAuth('google_drive')).resolves.toMatchObject({ ok: false });
  });

  it('reads the catalog and runs the storage lifecycle on distinct endpoints', async () => {
    const aggregate = { openai: { configured: false } };
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        json({
          schemaVersion: 2,
          aiProviders: [],
          storageProviders: [
            { id: 's3', label: 'S3', authKind: 's3', description: 'Bucket', available: true },
          ],
        }),
      )
      .mockResolvedValueOnce(json(aggregate))
      .mockResolvedValueOnce(json(aggregate))
      .mockResolvedValueOnce(json(aggregate))
      .mockResolvedValueOnce(json({ testedAt: '2026-11-10T12:00:00Z' }));

    await expect(getIntegrationCatalog()).resolves.toMatchObject({
      storageProviders: [{ id: 's3', available: true }],
    });
    await connectS3Storage({
      endpoint: ' https://s3.example.test ',
      region: 'us-east-1',
      bucket: ' b ',
      prefix: 'p',
      accessKeyId: ' A ',
      secretAccessKey: ' S ',
    });
    await activateStorageProvider('s3');
    await disconnectStorageProvider('s3');
    await expect(testStorageProvider('s3')).resolves.toEqual({
      ok: true,
      testedAt: '2026-11-10T12:00:00Z',
    });

    expect(fetchMock.mock.calls.slice(1).map(([url, init]) => [url, init?.method])).toEqual([
      [`${BASE}/storage/s3`, 'PUT'],
      [`${BASE}/storage/runtime`, 'PATCH'],
      [`${BASE}/storage/s3`, 'DELETE'],
      [`${BASE}/storage/s3/test`, 'POST'],
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toMatchObject({
      endpoint: 'https://s3.example.test',
      bucket: 'b',
      accessKeyId: 'A',
      secretAccessKey: 'S',
      sessionToken: '',
    });
  });

  it('discards a response if the account changes while its body is being read', async () => {
    try {
      publishAccountSession({ id: 'first', anonymous: false });
      const response = json({});
      vi.spyOn(response, 'json').mockImplementation(async () => {
        publishAccountSession({ id: 'second', anonymous: false });
        return { openai: { configured: true, hint: '1234' } };
      });
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response);
      await expect(getProfileIntegrations()).resolves.toEqual({
        ok: false,
        status: 0,
        error: 'Request audience changed',
      });
    } finally {
      resetAccountSessionForTests();
    }
  });

  it('notifies session unauthorized on 401 and discards responses across account switches', async () => {
    const unauthorizedPaths: string[] = [];
    const unsub = subscribeSessionUnauthorized((path) => unauthorizedPaths.push(path));
    try {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(json({ error: 'Unauthorized' }, 401));
      await expect(getProfileIntegrations()).resolves.toMatchObject({ ok: false, status: 401 });
      expect(unauthorizedPaths).toEqual(['/api/profiles/me/integrations']);

      publishAccountSession({ id: 'acct-1', anonymous: false });
      let resolveFetch!: (value: Response) => void;
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
      );
      const pending = getProfileIntegrations();
      publishAccountSession({ id: 'acct-2', anonymous: false });
      resolveFetch(json({ openai: { configured: true, hint: '9999' } }));
      await expect(pending).resolves.toEqual({
        ok: false,
        status: 0,
        error: 'Request audience changed',
      });
    } finally {
      unsub();
      resetSessionSignalForTests();
      resetAccountSessionForTests();
    }
  });
});
