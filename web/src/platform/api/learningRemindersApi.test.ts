import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult }));

import {
  getLearningReminderPreferences,
  putLearningReminderPreferences,
  type LearningReminderPreferences,
} from './learningRemindersApi';

const preferences: LearningReminderPreferences = {
  optedIn: true,
  cadence: 'weekly',
  timezone: 'America/Chicago',
  quietHoursStart: '',
  quietHoursEnd: '',
};

describe('learning reminder preferences API', () => {
  beforeEach(() => {
    platformFetchResult.mockReset().mockResolvedValue({
      ok: true,
      status: 200,
      data: preferences,
    });
  });

  it('loads the signed-in learner preferences without browser caching', async () => {
    await expect(getLearningReminderPreferences()).resolves.toMatchObject({ ok: true });

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning-reminders/preferences', {
      cache: 'no-store',
    });
  });

  it('saves the complete preference contract with PUT', async () => {
    await expect(putLearningReminderPreferences(preferences)).resolves.toMatchObject({ ok: true });

    expect(platformFetchResult).toHaveBeenCalledWith('/api/learning-reminders/preferences', {
      method: 'PUT',
      body: JSON.stringify(preferences),
    });
  });
});
