import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { platformFetchStatus } from './client';
import { billingMeResponseSchema, profileResponseSchema } from './responseSchemas';
import {
  INVALID_RESPONSE_CODE,
  checkResponse,
  setSchemaFailureReporter,
  summarizeSchemaFailure,
} from './schema';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('response schemas', () => {
  it('summarises failures by path and code, never by value', () => {
    const checked = checkResponse(profileResponseSchema<{ id: string }>(), {
      id: 7,
      display_name: 'Sensitive Name',
    });
    expect(checked).toEqual({ ok: false, issues: 'id:invalid_type' });
    expect(summarizeSchemaFailure(new TypeError('boom'))).toBe('TypeError');
  });

  it('keeps unknown keys and returns the original object', () => {
    const body = { id: 'u1', brand_new_field: { nested: true } };
    const checked = checkResponse(profileResponseSchema<typeof body>(), body);
    expect(checked.ok && checked.data).toBe(body);
  });

  it('requires the billing keys a gate dereferences', () => {
    const schema = billingMeResponseSchema<object>();
    expect(checkResponse(schema, { plan_id: 'pro' }).ok).toBe(false);
    expect(
      checkResponse(schema, {
        plan_id: 'pro',
        subscription_status: 'active',
        flags: { learn: true },
        limits: { ai: -1 },
        balances: { ai: 3 },
        effective_plan_id: 'pro',
      }).ok,
    ).toBe(true);
  });
});

describe('platformFetchStatus with a schema', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_SERVER_URL', 'https://api.example.test');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    setSchemaFailureReporter(null);
  });

  it('returns a typed invalid-response failure and reports it', async () => {
    const reporter = vi.fn();
    setSchemaFailureReporter(reporter);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ plan_id: 'pro' })));
    const res = await platformFetchStatus('/api/billing/me?x=1', {
      schema: billingMeResponseSchema<{ plan_id: string }>(),
    });
    expect(res).toMatchObject({ ok: false, status: 200, code: INVALID_RESPONSE_CODE });
    expect(reporter).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/api/billing/me', method: 'GET', status: 200 }),
    );
  });

  it('survives a throwing reporter', async () => {
    setSchemaFailureReporter(() => {
      throw new Error('reporter down');
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));
    const res = await platformFetchStatus('/api/billing/me', {
      schema: billingMeResponseSchema<object>(),
    });
    expect(res.ok).toBe(false);
  });

  it('passes a valid body through and never sends the schema to fetch', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 'u1' }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await platformFetchStatus('/api/auth/me', {
      schema: profileResponseSchema<{ id: string }>(),
    });
    expect(res).toEqual({ ok: true, status: 200, data: { id: 'u1' } });
    expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty('schema');
  });
});
