import type { Profile } from '@linearbits/shared/api/types';
import { listAdminUsers, type AdminUserListParams } from '@linearbits/shared/api/adminUsersApi';
import { resolveAdminRole } from '@linearbits/shared/permissions';
import type { CsvColumn } from '@admin/lib/csv';

/** Most rows one export walks. Past this the operator narrows the filter. */
export const USERS_EXPORT_CAP = 5000;
/** The list endpoint's own per-request ceiling. */
const EXPORT_PAGE = 200;

export const USERS_CSV_COLUMNS: readonly CsvColumn<Profile>[] = [
  { header: 'id', value: (u) => u.id },
  { header: 'email', value: (u) => u.email ?? '' },
  { header: 'display_name', value: (u) => u.display_name },
  { header: 'plan_id', value: (u) => u.plan_id ?? 'free' },
  { header: 'subscription_status', value: (u) => u.subscription_status ?? '' },
  { header: 'account_status', value: (u) => u.account_status ?? 'active' },
  { header: 'admin_role', value: (u) => resolveAdminRole(u) ?? '' },
  { header: 'xp', value: (u) => u.xp ?? 0 },
  { header: 'level', value: (u) => u.level ?? 0 },
  { header: 'created_at', value: (u) => u.created_at ?? '' },
];

/**
 * Walks the filtered directory page by page up to `cap` rows. `capped` says
 * whether rows past the cap were left behind.
 */
export async function collectUsersForExport(
  params: AdminUserListParams,
  cap = USERS_EXPORT_CAP,
  list: typeof listAdminUsers = listAdminUsers,
): Promise<{ rows: Profile[]; total: number; capped: boolean }> {
  const rows: Profile[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += EXPORT_PAGE) {
    const end = Math.min(start + EXPORT_PAGE, cap);
    const page = await list({ ...params, start, end });
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length < end - start || rows.length >= total) break;
  }
  const kept = rows.slice(0, cap);
  return { rows: kept, total, capped: total > kept.length };
}
