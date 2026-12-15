import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';

export type AdminCredential = {
  id: string;
  profile_id: string;
  holder_email: string;
  holder_name: string;
  subject_kind: string;
  subject_id: string;
  content_version: string;
  status: 'issued' | 'revoked';
  public_slug: string;
  signing_key_id: string;
  issued_at: string;
  revoked_at?: string;
  revocation_reason?: string;
};

export async function listAdminCredentials(params: {
  query?: string;
  status?: 'issued' | 'revoked';
  profileId?: string;
  start: number;
  end: number;
}): Promise<{ rows: AdminCredential[]; total: number }> {
  const query = new URLSearchParams({
    _start: String(params.start),
    _end: String(params.end),
  });
  if (params.query) query.set('q', params.query);
  if (params.status) query.set('status', params.status);
  if (params.profileId) query.set('profile_id', params.profileId);
  const res = await platformFetchStatus<{ rows: AdminCredential[]; total: number }>(
    `/api/admin/credentials?${query}`,
  );
  if (!res.ok) throw new Error(res.error);
  return { rows: res.data.rows ?? [], total: res.data.total ?? 0 };
}

export function revokeAdminCredential(id: string, reason: string) {
  return platformAuthRequest<AdminCredential>(
    `/api/admin/credentials/${encodeURIComponent(id)}/revoke`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  );
}
