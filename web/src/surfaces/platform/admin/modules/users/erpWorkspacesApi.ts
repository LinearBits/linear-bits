import { platformFetchStatus } from '@linearbits/shared/api/client';

export interface UserErpWorkspace {
  readonly tenantId: string;
  readonly tenantName: string;
  readonly role: string;
  readonly companies: readonly { readonly id: string; readonly name: string }[];
  readonly lastLaunchedAt: string;
}

export interface UserErpInvitation {
  readonly invitationId: string;
  readonly tenantName: string;
  readonly companyName: string;
  readonly role: string;
  readonly expiresAt: string;
}

type UserErpWorkspacesResult =
  | {
      ok: true;
      data: {
        workspaces: UserErpWorkspace[];
        pendingInvitations: UserErpInvitation[];
        /** False: ERP matches members by verified email, so this account matches none. */
        emailVerified: boolean;
      };
    }
  | { ok: false; status: number; error: string };

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.map(record).filter((r): r is Record<string, unknown> => r !== null)
    : [];
}

/** The ERP workspaces a LinearBits account belongs to, and invitations waiting for it. */
export async function fetchUserErpWorkspaces(profileId: string): Promise<UserErpWorkspacesResult> {
  const res = await platformFetchStatus<unknown>(
    `/api/erp/admin/users/${encodeURIComponent(profileId)}/workspaces`,
  );
  if (!res.ok) return res;
  const body = record(res.data);
  const workspaces = rows(body?.['workspaces'])
    .map((w) => ({
      tenantId: text(w['tenantId']),
      tenantName: text(w['tenantName']) || text(w['tenantId']),
      role: text(w['role']),
      companies: rows(w['companies'])
        .map((c) => ({ id: text(c['id']), name: text(c['name']) }))
        .filter((c) => c.id || c.name),
      lastLaunchedAt: text(w['lastLaunchedAt']),
    }))
    .filter((w) => w.tenantId);
  const pendingInvitations = rows(body?.['pendingInvitations'] ?? body?.['invitations'])
    .map((i) => ({
      invitationId: text(i['invitationId']) || text(i['id']),
      tenantName: text(i['tenantName']),
      companyName: text(i['companyName']),
      role: text(i['role']),
      expiresAt: text(i['expiresAt']),
    }))
    .filter((i) => i.invitationId);
  return {
    ok: true,
    data: { workspaces, pendingInvitations, emailVerified: body?.['emailVerified'] !== false },
  };
}
