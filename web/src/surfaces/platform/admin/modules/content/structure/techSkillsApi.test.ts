import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  createTechSkill,
  deleteTechSkill,
  deleteTechSkillCategory,
  fetchTechSkillsCatalog,
  updateTechSkill,
  upsertTechSkillCategory,
  type TechSkillWrite,
} from './techSkillsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
  platformFetchStatus: vi.fn(),
}));

const skill: TechSkillWrite = {
  id: 'go',
  name: 'Go',
  lexiconName: 'Golang',
  kind: 'language',
  categoryIds: ['backend'],
  aliases: ['golang'],
  summary: 'A compiled language.',
  description: '',
  whenToUse: ['Services'],
  whenNot: [],
  pitfalls: [],
  interviewAngles: [],
  cheatSheet: [],
  docsUrl: '',
  usageExamples: [],
  reviewPoints: [],
  related: [],
  icon: '',
  sortOrder: 3,
};

beforeEach(() => {
  vi.mocked(platformFetchStatus).mockResolvedValue({
    ok: true,
    status: 200,
    data: { categories: [], skills: [] },
  });
  vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: { ok: true } });
});

describe('techSkillsApi', () => {
  it('reads the catalog past the browser cache', async () => {
    await expect(fetchTechSkillsCatalog()).resolves.toEqual({
      ok: true,
      status: 200,
      data: { categories: [], skills: [] },
    });
    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/tech-skills', {
      cache: 'no-store',
    });
  });

  it('hands admin catalog failures back instead of throwing them away', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'catalog unavailable',
    });
    const res = await fetchTechSkillsCatalog();
    expect(res.ok).toBe(false);
    expect(res.status).toBe(503);
  });

  it('rejects malformed success data instead of showing an empty editor', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { categories: [], skills: null } as never,
    });
    expect(await fetchTechSkillsCatalog()).toEqual({
      ok: false,
      status: 200,
      error: 'Tech skills catalog response is invalid.',
    });
  });

  it('sends the whole skill on create and on edit', async () => {
    await createTechSkill(skill);
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/tech-skills', {
      method: 'POST',
      body: JSON.stringify(skill),
    });

    await updateTechSkill('c++', skill);
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/tech-skills/c%2B%2B', {
      method: 'PUT',
      body: JSON.stringify(skill),
    });
  });

  it('posts a new category and puts an existing one', async () => {
    const body = { id: 'backend', title: 'Backend', summary: '', icon: '', sortOrder: 1 };
    await upsertTechSkillCategory(body);
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/tech-skills/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    await upsertTechSkillCategory(body, 'back end');
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/tech-skills/categories/back%20end', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  });

  it('encodes the id on both delete routes', async () => {
    await deleteTechSkill('c++');
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/tech-skills/c%2B%2B', {
      method: 'DELETE',
    });

    await deleteTechSkillCategory('back end');
    expect(platformAuthRequest).toHaveBeenLastCalledWith('/api/tech-skills/categories/back%20end', {
      method: 'DELETE',
    });
  });
});
