import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readLatestJobsResume } from './jobsResumes';

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn() }));
vi.mock('@/platform/api/resumesApi', () => ({
  listResumeRecords: api.list,
  getResumeRecord: api.get,
}));
vi.mock('./learnResumeAdapter', () => ({ toLearnResumeMapping: () => ({}) }));
vi.mock('./resumeGrade', () => ({ calculateClientAtsScore: () => ({ overallScore: 70 }) }));

beforeEach(() => {
  api.list.mockReset();
  api.get.mockReset();
});

describe('readLatestJobsResume', () => {
  it('throws on a failed read instead of answering "no résumé"', async () => {
    api.list.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await expect(readLatestJobsResume()).rejects.toThrow();

    api.list.mockResolvedValueOnce({ ok: true, data: [{ id: 'r-1', updatedAt: '2026-12-01' }] });
    api.get.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await expect(readLatestJobsResume()).rejects.toThrow();
  });

  it('answers the newest résumé, or null when there is none', async () => {
    api.list.mockResolvedValueOnce({
      ok: true,
      data: [
        { id: 'r-old', updatedAt: '2026-11-01' },
        { id: 'r-1', updatedAt: '2026-12-01' },
      ],
    });
    api.get.mockResolvedValue({ ok: true, data: { id: 'r-1', title: 'Backend', mapping: {} } });
    expect(await readLatestJobsResume()).toMatchObject({ id: 'r-1', title: 'Backend' });
    expect(api.get).toHaveBeenCalledWith('r-1');

    api.list.mockResolvedValueOnce({ ok: true, data: [] });
    expect(await readLatestJobsResume()).toBeNull();
  });
});
