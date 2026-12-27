import { describe, expect, it, vi } from 'vitest';
import { createGuardedCaller, issueRouteGrant, unguarded } from './guardedFetch';
import { ROUTE_REQUIREMENTS } from './routeRequirements.generated';

const ROUTES = {
  'GET /api/admin/users': { access: 'staff' },
  'POST /api/billing/checkout': { access: 'authenticated', entitlement: 'billing' },
} as const;

describe('guardedFetch compile-time grant contract', () => {
  it('executes with a matching grant or explicit unguarded reason', async () => {
    const exec = vi.fn(async () => new Response('{}', { status: 200 }));
    const call = createGuardedCaller(ROUTES, exec);
    await call('GET /api/admin/users', { grant: issueRouteGrant('GET /api/admin/users') });
    await call('POST /api/billing/checkout', {
      grant: unguarded.byDesign('Server validates plan eligibility before creating session'),
    });
    expect(exec).toHaveBeenCalledTimes(2);
  });

  it('binds directly to generated cmd/routes inventory', async () => {
    const exec = vi.fn(async () => new Response('{}', { status: 200 }));
    const call = createGuardedCaller(ROUTE_REQUIREMENTS, exec);
    await call('GET /api/admin/access', { grant: issueRouteGrant('GET /api/admin/access') });
    expect(ROUTE_REQUIREMENTS['GET /api/admin/access'].access).toBe('staff');
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown endpoints at runtime', async () => {
    const call = createGuardedCaller(ROUTES, async () => new Response('{}'));
    expect(() =>
      call('GET /api/unknown' as never, {
        grant: unguarded.byDesign('test unknown endpoint rejection'),
      }),
    ).toThrow(/Unknown guarded route/);
  });
});
