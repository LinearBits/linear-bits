import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  archiveAdminPlanTemplate,
  createAdminPlanTemplate,
  deleteAdminPlanTemplate,
  fetchAdminPlanTemplate,
  fetchAdminPlanTemplates,
  publishAdminPlanTemplate,
  reorderAdminPlanTemplates,
  restoreAdminPlanTemplate,
  updateAdminPlanTemplate,
  type AdminPlanTemplate,
} from './planTemplatesApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
  requireDocument: vi.fn((result: unknown) => result),
}));

const template = {
  id: 'graphs',
  title: 'Graphs',
  version: 4,
} as AdminPlanTemplate;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(platformFetchStatus).mockResolvedValue({
    ok: true,
    status: 200,
    data: { rows: [template], total: 1 },
  });
  vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: template });
});

describe('planTemplatesApi', () => {
  it('uses the purpose-built aggregate read routes', async () => {
    await expect(fetchAdminPlanTemplates()).resolves.toEqual([template]);
    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/plan-templates');

    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: template,
    });
    await fetchAdminPlanTemplate('graphs / advanced');
    expect(platformFetchStatus).toHaveBeenLastCalledWith(
      '/api/admin/plan-templates/graphs%20%2F%20advanced',
    );
  });

  it('carries the optimistic revision on every mutation', async () => {
    const write = {
      title: 'Graphs',
      tagline: '',
      icon: 'Network',
      accent: null,
      targetMinutes: null,
      sortOrder: 10,
      itemIds: ['bfs'],
      expectedVersion: 4,
    };
    await updateAdminPlanTemplate('graphs', write);
    await publishAdminPlanTemplate('graphs', 4);
    await archiveAdminPlanTemplate('graphs', 4);
    await restoreAdminPlanTemplate('graphs', 4);
    await deleteAdminPlanTemplate('graphs', 4);

    expect(platformAuthRequest).toHaveBeenNthCalledWith(
      1,
      '/api/admin/plan-templates/graphs',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify(write) }),
    );
    for (const [call, action] of [
      [2, 'publish'],
      [3, 'archive'],
      [4, 'restore'],
    ] as const) {
      expect(platformAuthRequest).toHaveBeenNthCalledWith(
        call,
        `/api/admin/plan-templates/graphs/${action}`,
        expect.objectContaining({ body: JSON.stringify({ expectedVersion: 4 }) }),
      );
    }
    expect(platformAuthRequest).toHaveBeenNthCalledWith(
      5,
      '/api/admin/plan-templates/graphs',
      expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ expectedVersion: 4 }) }),
    );
  });

  it('creates drafts and reorders the complete versioned list', async () => {
    const write = {
      id: 'graphs',
      title: 'Graphs',
      tagline: '',
      icon: 'Network',
      accent: null,
      targetMinutes: 60,
      sortOrder: 0,
      itemIds: ['bfs'],
    };
    await createAdminPlanTemplate(write);
    await reorderAdminPlanTemplates([template, { ...template, id: 'trees', version: 8 }]);

    expect(platformAuthRequest).toHaveBeenNthCalledWith(
      1,
      '/api/admin/plan-templates',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(write) }),
    );
    expect(platformAuthRequest).toHaveBeenNthCalledWith(
      2,
      '/api/admin/plan-templates/order',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          items: [
            { id: 'graphs', version: 4 },
            { id: 'trees', version: 8 },
          ],
        }),
      }),
    );
  });
});
