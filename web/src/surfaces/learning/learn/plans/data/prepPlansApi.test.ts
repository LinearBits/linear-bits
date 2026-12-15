import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPrepPlan,
  deletePrepPlan,
  getPrepPlan,
  listFullPrepPlans,
  listPrepPlans,
  refreshFreePracticePlan,
  updatePrepPlan,
} from './prepPlansApi';

vi.mock('@/platform/api/platformClient', () => ({
  platformFetchResult: vi.fn(),
}));

import { platformFetchResult } from '@/platform/api/platformClient';

const mockFetchResult = vi.mocked(platformFetchResult);

describe('prepPlansApi', () => {
  beforeEach(() => {
    mockFetchResult.mockReset();
  });

  it('lists prep plans as PlatformResult', async () => {
    mockFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ id: 'p1', title: 'Comcast', itemCount: 2, completedCount: 1, updatedAt: 't' }],
    });
    const result = await listPrepPlans();
    expect(mockFetchResult).toHaveBeenCalledWith('/api/prep-plans');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(1);
    expect(result.data?.[0]?.title).toBe('Comcast');
  });

  it('lists full prep plans as PlatformResult', async () => {
    mockFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          id: 'p1',
          title: 'Comcast',
          items: [],
          notes: '',
          ownerProfileId: 'u1',
          createdAt: 't',
          updatedAt: 't',
        },
      ],
    });
    const result = await listFullPrepPlans();
    expect(mockFetchResult).toHaveBeenCalledWith('/api/prep-plans?view=full');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(1);
  });

  it('distinguishes list failure from empty', async () => {
    mockFetchResult.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'unavailable',
    });
    const failure = await listPrepPlans();
    expect(failure).toEqual({ ok: false, status: 503, error: 'unavailable' });

    mockFetchResult.mockResolvedValue({ ok: true, status: 200, data: [] });
    const empty = await listPrepPlans();
    expect(empty).toEqual({ ok: true, status: 200, data: [] });
  });

  it('creates a prep plan', async () => {
    mockFetchResult.mockResolvedValue({
      ok: true,
      status: 201,
      data: { id: 'p1', title: 'New plan', items: [] },
    });
    const result = await createPrepPlan('New plan', ['two-sum']);
    expect(mockFetchResult).toHaveBeenCalledWith('/api/prep-plans', {
      method: 'POST',
      body: JSON.stringify({ title: 'New plan', itemIds: ['two-sum'] }),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data?.id).toBe('p1');
  });

  it('gets a prep plan by id', async () => {
    mockFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'p1', title: 'Plan' },
    });
    const result = await getPrepPlan('p1');
    expect(mockFetchResult).toHaveBeenCalledWith('/api/prep-plans/p1');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data?.title).toBe('Plan');
  });

  it('updates a prep plan', async () => {
    mockFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'p1', title: 'Updated' },
    });
    const result = await updatePrepPlan('p1', { title: 'Updated', itemIds: ['a', 'b'] });
    expect(mockFetchResult).toHaveBeenCalledWith('/api/prep-plans/p1', {
      method: 'PUT',
      body: JSON.stringify({ title: 'Updated', itemIds: ['a', 'b'] }),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data?.title).toBe('Updated');
  });

  it('deletes a prep plan', async () => {
    mockFetchResult.mockResolvedValue({ ok: true, status: 200, data: { ok: true } });
    const result = await deletePrepPlan('p1');
    expect(mockFetchResult).toHaveBeenCalledWith('/api/prep-plans/p1', { method: 'DELETE' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data?.ok).toBe(true);
  });

  // The id comes from a `#plan/<id>` link: a `..%2F` in it must not walk the
  // signed-in request onto another same-origin API path.
  it('keeps a crafted plan id inside its own path segment', async () => {
    mockFetchResult.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    const id = '../../admin/users?x=';
    await getPrepPlan(id);
    await refreshFreePracticePlan(id, []);
    await updatePrepPlan(id, { title: 't' });
    await deletePrepPlan(id);
    const paths = mockFetchResult.mock.calls.map(([path]) => path);
    expect(paths).toEqual([
      '/api/prep-plans/..%2F..%2Fadmin%2Fusers%3Fx%3D',
      '/api/prep-plans/..%2F..%2Fadmin%2Fusers%3Fx%3D/refresh-free-set',
      '/api/prep-plans/..%2F..%2Fadmin%2Fusers%3Fx%3D',
      '/api/prep-plans/..%2F..%2Fadmin%2Fusers%3Fx%3D',
    ]);
  });
});
