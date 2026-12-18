import { describe, expect, it } from 'vitest';
import { http, HttpResponse, useMswServer } from '../../../test/msw';

const server = useMswServer(
  http.get('https://msw.linearbits.test/api/health', () =>
    HttpResponse.json({ status: 'ok', service: 'learn' }),
  ),
);

describe('MSW test server (Learn pilot)', () => {
  it('intercepts typed HTTP responses without stubbing global fetch', async () => {
    const res = await fetch('https://msw.linearbits.test/api/health');
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ status: 'ok', service: 'learn' });
  });

  it('supports per-test overrides via server.use()', async () => {
    server.use(
      http.get('https://msw.linearbits.test/api/health', () =>
        HttpResponse.json({ status: 'degraded' }, { status: 503 }),
      ),
    );
    const res = await fetch('https://msw.linearbits.test/api/health');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'degraded' });
  });
});
