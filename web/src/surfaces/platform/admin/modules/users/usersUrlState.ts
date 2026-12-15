import type { AdminUserListParams, AdminUserSort } from '@linearbits/shared/api/adminUsersApi';
import type { AdminTableSort } from '@admin/shell/AdminTable';

/**
 * The Accounts directory keeps its filters, sort, page and open account in the
 * URL so a view can be shared, reloaded, and deep-linked from other modules
 * (`/users?open=<profileId>` from the audit log and the command palette).
 *
 *   q             email / display-name substring, or an exact profile id
 *   plan          plan_id
 *   status        account_status (active | suspended)
 *   staff=1       admins & staff only
 *   joined_after  YYYY-MM-DD, inclusive
 *   joined_before YYYY-MM-DD, inclusive
 *   sort, dir     server sort (created_at | email | display_name, asc | desc)
 *   page          1-based; omitted on the first page
 *   open          the profile id in the account workspace
 */
export const USERS_PAGE_SIZE = 50;

export type AccountFilterValues = {
  q: string;
  plan: string;
  accountStatus: string;
  adminsOnly: boolean;
  joinedAfter: string;
  joinedBefore: string;
};

export const EMPTY_ACCOUNT_FILTERS: AccountFilterValues = {
  q: '',
  plan: '',
  accountStatus: '',
  adminsOnly: false,
  joinedAfter: '',
  joinedBefore: '',
};

export type UsersSort = { sort: AdminUserSort; dir: 'asc' | 'desc' };

const SORTS: readonly AdminUserSort[] = ['created_at', 'email', 'display_name'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const validDate = (raw: string | null) => (raw && DATE.test(raw) ? raw : '');

export function filtersFromParams(params: URLSearchParams): AccountFilterValues {
  const status = params.get('status') ?? '';
  return {
    // `email` is the pre-search spelling; old links still land on the account.
    q: (params.get('q') ?? params.get('email') ?? '').trim(),
    plan: params.get('plan') ?? '',
    accountStatus: status === 'active' || status === 'suspended' ? status : '',
    adminsOnly: params.get('staff') === '1',
    joinedAfter: validDate(params.get('joined_after')),
    joinedBefore: validDate(params.get('joined_before')),
  };
}

/** The URL patch for applying `filters`; null deletes a key. */
export function filtersToPatch(filters: AccountFilterValues): Record<string, string | null> {
  return {
    q: filters.q.trim() || null,
    email: null,
    plan: filters.plan || null,
    status: filters.accountStatus || null,
    staff: filters.adminsOnly ? '1' : null,
    joined_after: validDate(filters.joinedAfter) || null,
    joined_before: validDate(filters.joinedBefore) || null,
  };
}

export function sortFromParams(params: URLSearchParams): UsersSort | null {
  const sort = params.get('sort') as AdminUserSort | null;
  if (!sort || !SORTS.includes(sort)) return null;
  const rawDir = params.get('dir');
  const dir =
    rawDir === 'asc' || rawDir === 'desc' ? rawDir : sort === 'created_at' ? 'desc' : 'asc';
  return { sort, dir };
}

export function sortToPatch(sort: UsersSort | null): Record<string, string | null> {
  return sort ? { sort: sort.sort, dir: sort.dir } : { sort: null, dir: null };
}

/** 0-based page index from the 1-based `page` param. */
export function pageFromParams(params: URLSearchParams): number {
  const n = Number(params.get('page'));
  return Number.isSafeInteger(n) && n > 1 ? n - 1 : 0;
}

const TABLE_COLUMN_FOR_SORT: Partial<Record<AdminUserSort, string>> = {
  display_name: 'user',
  created_at: 'joined',
};
const SORT_FOR_TABLE_COLUMN: Record<string, AdminUserSort> = {
  user: 'display_name',
  joined: 'created_at',
};

export function tableSortFor(sort: UsersSort | null): AdminTableSort | null {
  const id = sort ? TABLE_COLUMN_FOR_SORT[sort.sort] : undefined;
  return sort && id ? { id, direction: sort.dir } : null;
}

export function sortForTable(next: AdminTableSort | null): UsersSort | null {
  const sort = next ? SORT_FOR_TABLE_COLUMN[next.id] : undefined;
  return next && sort ? { sort, dir: next.direction } : null;
}

/** The list request for a filter + sort, without paging. */
export function listParamsFor(
  filters: AccountFilterValues,
  sort: UsersSort | null,
): AdminUserListParams {
  return {
    ...(filters.q ? { q: filters.q } : {}),
    ...(filters.plan ? { plan_id: filters.plan } : {}),
    ...(filters.accountStatus
      ? { account_status: filters.accountStatus as 'active' | 'suspended' }
      : {}),
    ...(filters.adminsOnly ? { is_admin: true } : {}),
    ...(filters.joinedAfter ? { joined_after: filters.joinedAfter } : {}),
    ...(filters.joinedBefore ? { joined_before: filters.joinedBefore } : {}),
    ...(sort ? { sort: sort.sort, dir: sort.dir } : {}),
  };
}

export function filterSummary(filters: AccountFilterValues): string {
  const joined =
    filters.joinedAfter && filters.joinedBefore
      ? `joined ${filters.joinedAfter} – ${filters.joinedBefore}`
      : filters.joinedAfter
        ? `joined from ${filters.joinedAfter}`
        : filters.joinedBefore
          ? `joined through ${filters.joinedBefore}`
          : '';
  return [
    filters.q ? `search “${filters.q}”` : '',
    filters.plan ? `plan ${filters.plan}` : '',
    filters.accountStatus ? `${filters.accountStatus} accounts` : '',
    filters.adminsOnly ? 'admins & staff' : '',
    joined,
  ]
    .filter(Boolean)
    .join(' + ');
}

/** Count for the Filters button: the popover's fields, not the search box. */
export function popoverFilterCount(filters: AccountFilterValues): number {
  return [
    filters.plan,
    filters.accountStatus,
    filters.adminsOnly ? 'staff' : '',
    filters.joinedAfter || filters.joinedBefore ? 'joined' : '',
  ].filter(Boolean).length;
}

export const SORT_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '', label: 'Newest first' },
  { value: 'created_at:asc', label: 'Oldest first' },
  { value: 'display_name:asc', label: 'Name A–Z' },
  { value: 'display_name:desc', label: 'Name Z–A' },
  { value: 'email:asc', label: 'Email A–Z' },
  { value: 'email:desc', label: 'Email Z–A' },
];

export function sortOptionValue(sort: UsersSort | null): string {
  if (!sort || (sort.sort === 'created_at' && sort.dir === 'desc')) return '';
  return `${sort.sort}:${sort.dir}`;
}

export function sortFromOption(value: string): UsersSort | null {
  const [sort, dir] = value.split(':');
  if (!sort || !SORTS.includes(sort as AdminUserSort)) return null;
  return { sort: sort as AdminUserSort, dir: dir === 'desc' ? 'desc' : 'asc' };
}

/** Whether applying `patch` (and dropping `page`) would change the URL. */
export function patchChangesParams(
  current: URLSearchParams,
  patch: Record<string, string | null>,
  resetPage: boolean,
): boolean {
  if (resetPage && current.has('page')) return true;
  return Object.entries(patch).some(([key, value]) =>
    value ? current.get(key) !== value : current.has(key),
  );
}
