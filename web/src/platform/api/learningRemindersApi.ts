import { platformFetchResult, type PlatformResult } from './platformClient';

export type LearningReminderCadence = 'daily' | 'weekly';

export interface LearningReminderPreferences {
  optedIn: boolean;
  cadence: LearningReminderCadence;
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
}

const PREFERENCES_PATH = '/api/learning-reminders/preferences';

export function getLearningReminderPreferences(): Promise<
  PlatformResult<LearningReminderPreferences>
> {
  return platformFetchResult<LearningReminderPreferences>(PREFERENCES_PATH, {
    cache: 'no-store',
  });
}

export function putLearningReminderPreferences(
  preferences: LearningReminderPreferences,
): Promise<PlatformResult<LearningReminderPreferences>> {
  return platformFetchResult<LearningReminderPreferences>(PREFERENCES_PATH, {
    method: 'PUT',
    body: JSON.stringify(preferences),
  });
}
