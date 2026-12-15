import { afterEach, describe, expect, it, vi } from 'vitest';

function stubLocation(hostname: string, protocol = 'https:'): void {
  vi.stubGlobal('location', { hostname, protocol, origin: `${protocol}//${hostname}` });
}

describe('apiServerHttpBase', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('trims an absolute API URL', async () => {
    vi.stubEnv('VITE_API_SERVER_URL', 'https://api.example.test/');
    const { apiServerHttpBase } = await import('./apiServer');
    expect(apiServerHttpBase()).toBe('https://api.example.test');
  });

  // A build that forgets the env var must still hit pad through Learn, not the
  // dead api.linearbits.com hostname.
  it('falls back to Learn apex on sibling linearbits hosts', async () => {
    vi.stubEnv('VITE_API_SERVER_URL', '');
    stubLocation('linearpad.linearbits.com');

    const { apiServerHttpBase } = await import('./apiServer');
    expect(apiServerHttpBase()).toBe('https://linearbits.com');
  });

  it('keeps the :8070 default in local dev', async () => {
    vi.stubEnv('VITE_API_SERVER_URL', '');
    stubLocation('localhost', 'http:');

    const { apiServerHttpBase } = await import('./apiServer');
    expect(apiServerHttpBase()).toBe('http://localhost:8070');
  });
});
