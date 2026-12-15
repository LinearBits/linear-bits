import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());
const platformSyncRequest = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformFetchResult, platformSyncRequest }));

import { completeEnrollment, pushEnrollments } from './learningApi';

const timestamp = '2026-10-06T10:00:00.000Z';
const saved = {
  courseId: 'course-one',
  enrolledAt: timestamp,
  updatedAt: timestamp,
  progress: 0,
};

describe('enrollment server acknowledgements', () => {
  beforeEach(() => {
    platformFetchResult.mockReset();
    platformSyncRequest.mockReset();
  });

  it('uses the server row after a push strips client completion', async () => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { enrollments: [saved] },
    });

    const result = await pushEnrollments([{ ...saved, progress: 1, completedAt: timestamp }]);
    expect(result).toMatchObject({ ok: true, value: [saved] });
  });

  it.each([
    undefined,
    { enrollments: [] },
    { enrollments: [{ ...saved, courseId: 'other-course' }] },
    { enrollments: [{ ...saved, progress: Number.NaN }] },
  ])('rejects incomplete or foreign push acknowledgements: %j', async (value) => {
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value,
    });

    await expect(pushEnrollments([saved])).resolves.toMatchObject({ ok: false, status: 502 });
  });

  it('accepts a server-verified course completion', async () => {
    const completed = { ...saved, progress: 1, completedAt: timestamp };
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { enrollment: completed },
    });

    await expect(completeEnrollment(saved.courseId)).resolves.toMatchObject({
      ok: true,
      data: completed,
    });
  });

  it.each([
    { ...saved, progress: 1 },
    { ...saved, progress: 1, completedAt: 'invalid' },
    { ...saved, progress: 0, completedAt: timestamp },
    { ...saved, courseId: 'other-course', progress: 1, completedAt: timestamp },
  ])('rejects an unverified completion response: %j', async (enrollment) => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: { enrollment } });

    await expect(completeEnrollment(saved.courseId)).resolves.toMatchObject({
      ok: false,
      status: 502,
    });
  });
});
