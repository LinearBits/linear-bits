import {
  platformAuthRequest,
  requireDocument,
  requireWriteDocument,
} from '@linearbits/shared/api/client';
import { type Profile } from '@linearbits/shared/api/types';
import { adminModuleDescriptor } from '@linearbits/shared/adminModuleCatalog';
import { normalizeAdminModuleGrants, type AdminModuleGrants } from '@linearbits/shared/permissions';

/** One staff member as the access grid sees them. */
export type AdminAccessRow = {
  id: string;
  email?: string;
  display_name: string;
  admin_role: string;
  admin_modules: Record<string, string>;
  /** Active and not anonymous — a suspended operator still holds their role. */
  account_ready: boolean;
  created_at?: string;
};

export type AdminAccessPolicy = {
  allowed_domains: string[];
  modules: string[];
  admins: AdminAccessRow[];
};

export async function fetchAccessPolicy() {
  const res = await platformAuthRequest<AdminAccessPolicy>('/api/admin/access', { method: 'GET' });
  const checked = requireDocument(res, ['allowed_domains', 'modules', 'admins']);
  if (!checked.ok) return checked;
  if (
    !Array.isArray(checked.data.allowed_domains) ||
    !Array.isArray(checked.data.modules) ||
    !Array.isArray(checked.data.admins)
  ) {
    return {
      ok: false as const,
      status: checked.status,
      error: 'Admin access response is invalid.',
    };
  }
  return checked;
}

/** Save role and grants together and require both fields in the server echo. */
export async function saveAdminAccess(
  profileId: string,
  role: string,
  grants: AdminModuleGrants,
): Promise<{ ok: true; data: Profile } | { ok: false; error: string }> {
  const res = await platformAuthRequest<Profile>(
    `/api/admin/users/${encodeURIComponent(profileId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        admin_role: role,
        admin_modules: grants,
      }),
    },
  );
  const checked = requireWriteDocument(res, ['id', 'admin_role', 'admin_modules']);
  if (!checked.ok) return checked;
  const expectedGrants = role === 'admin' ? grants : {};
  const savedGrants = checked.data.admin_modules as Record<string, unknown> | null;
  if (
    checked.data.id !== profileId ||
    checked.data.admin_role !== role ||
    !savedGrants ||
    typeof savedGrants !== 'object' ||
    Array.isArray(savedGrants) ||
    Object.keys(savedGrants).length !== Object.keys(expectedGrants).length ||
    Object.entries(expectedGrants).some(([moduleId, level]) => savedGrants[moduleId] !== level)
  ) {
    return { ok: false, error: 'Admin access update response is invalid.' };
  }
  return checked;
}

export function grantsOf(row: AdminAccessRow): AdminModuleGrants {
  const grants = normalizeAdminModuleGrants(row.admin_modules);
  for (const id of Object.keys(grants) as Array<keyof AdminModuleGrants>) {
    if (adminModuleDescriptor(id)?.ownerOnly) delete grants[id];
  }
  return grants;
}

/** One `role_change` audit row for a profile, as the audit list returns it. */
export type RoleChangeEntry = {
  id: number;
  actor_email: string | null;
  action: string;
  record_id: string | null;
  summary: string | null;
  created_at: string;
};

const ROLE_HISTORY_LIMIT = 20;

/**
 * Newest-first role and module-grant changes recorded against one profile.
 * The server filters by `record_id`; the client re-checks it so an older API
 * that ignored the parameter can never show another person's history.
 */
export async function fetchRoleHistory(
  profileId: string,
): Promise<{ ok: true; rows: RoleChangeEntry[]; total: number } | { ok: false; error: string }> {
  const params = new URLSearchParams({
    resource: 'profiles',
    action: 'role_change',
    record_id: profileId,
    _start: '0',
    _end: String(ROLE_HISTORY_LIMIT),
  });
  const res = await platformAuthRequest<{ rows: RoleChangeEntry[] | null; total: number }>(
    `/api/admin/audit?${params.toString()}`,
    { method: 'GET' },
  );
  const checked = requireDocument(res, ['rows']);
  if (!checked.ok) return { ok: false, error: checked.error };
  const rows = (Array.isArray(checked.data.rows) ? checked.data.rows : []).filter(
    (row) => row.record_id === profileId && row.action === 'role_change',
  );
  const total = typeof checked.data.total === 'number' ? checked.data.total : rows.length;
  return { ok: true, rows, total };
}

/** The Audit log module, filtered to what this person did in the console. */
export function auditActivityHref(email: string): string {
  return `/admin/audit?${new URLSearchParams({ actor_email: email }).toString()}`;
}
