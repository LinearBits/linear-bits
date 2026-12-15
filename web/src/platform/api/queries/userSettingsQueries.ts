/** The account's synced settings document (`/api/user-settings`). */
import { getUserSettings, type UserSettings } from '../userSettingsApi';
import { accountQuery, PlatformQueryError, type AccountQuery } from '../query/accountQuery';

/**
 * The stored settings, or null when the account has none yet (404). Always
 * stale: `getUserSettings` keeps its own short cache that a settings write
 * invalidates, so a screen that hydrates from it reads after it mounts.
 */
export const userSettingsQuery: AccountQuery<UserSettings | null> = accountQuery(
  ['account', 'user-settings'],
  async () => {
    const result = await getUserSettings();
    if (result.ok) return result.data;
    if (result.status === 404) return null;
    throw new PlatformQueryError(result);
  },
  { staleTime: 0 },
);
