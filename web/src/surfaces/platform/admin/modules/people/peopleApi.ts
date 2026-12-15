import { platformFetchStatus } from '@linearbits/shared/api/client';
import {
  parsePeopleEmployers,
  parsePeoplePresence,
  type PeopleEmployer,
  type PeoplePresence,
} from '@/platform/api/peopleApi';

export interface PersonErpAccount {
  readonly erpUserId: string;
  readonly tenantId: string;
  readonly tenantName: string;
  readonly status: string;
  /** How the ERP account was matched: the profile link, or the verified email. */
  readonly linkSource: string;
  readonly employeeId: string;
  readonly customerId: string;
}

export interface PersonRow {
  readonly profileId: string;
  readonly displayName: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly accountStatus: string;
  readonly createdAt: string;
  readonly employers: readonly PeopleEmployer[];
  /** Null when this reader may not see ERP accounts, or the ERP is not served. */
  readonly erpAccounts: readonly PersonErpAccount[] | null;
}

interface PeoplePage {
  readonly rows: readonly PersonRow[];
  /** Empty when there is no further page. */
  readonly nextCursor: string;
  readonly erpVisible: boolean;
}

interface PersonDetail {
  readonly person: PersonRow;
  readonly presence: PeoplePresence;
  readonly erpVisible: boolean;
}

type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

type Row = Record<string, unknown>;

function record(value: unknown): Row | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseErpAccounts(value: unknown): PersonErpAccount[] | null {
  if (!Array.isArray(value)) return null;
  return value
    .map(record)
    .filter((a): a is Row => a !== null)
    .map((a) => ({
      erpUserId: text(a['erpUserId']),
      tenantId: text(a['tenantId']),
      tenantName: text(a['tenantName']) || text(a['tenantId']),
      status: text(a['status']),
      linkSource: text(a['linkSource']),
      employeeId: text(a['employeeId']),
      customerId: text(a['customerId']),
    }))
    .filter((a) => a.erpUserId || a.tenantId);
}

function parsePersonRow(value: unknown): PersonRow | null {
  const row = record(value);
  const profileId = text(row?.['profileId']);
  if (!row || !profileId) return null;
  return {
    profileId,
    displayName: text(row['displayName']),
    email: text(row['email']),
    emailVerified: row['emailVerified'] === true,
    accountStatus: text(row['accountStatus']) || 'active',
    createdAt: text(row['createdAt']),
    employers: parsePeopleEmployers(row['employers']),
    erpAccounts: parseErpAccounts(row['erpAccounts']),
  };
}

/** One page of the People directory, newest accounts first (keyset on `cursor`). */
export async function fetchPeoplePage({
  q = '',
  cursor = '',
  limit,
}: {
  q?: string;
  cursor?: string;
  limit?: number;
}): Promise<Result<PeoplePage>> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (cursor) params.set('cursor', cursor);
  if (limit) params.set('limit', String(limit));
  const qs = params.toString();
  const res = await platformFetchStatus<unknown>(`/api/admin/people${qs ? `?${qs}` : ''}`);
  if (!res.ok) return res;
  const body = record(res.data);
  const rows = Array.isArray(body?.['rows'])
    ? (body['rows'] as unknown[]).map(parsePersonRow).filter((r): r is PersonRow => r !== null)
    : [];
  return {
    ok: true,
    data: {
      rows,
      nextCursor: text(body?.['nextCursor']),
      erpVisible: body?.['erpVisible'] === true,
    },
  };
}

/** One account's directory row and its presence across Learn, Jobs and the ERP. */
export async function fetchPersonDetail(profileId: string): Promise<Result<PersonDetail>> {
  const res = await platformFetchStatus<unknown>(
    `/api/admin/people/${encodeURIComponent(profileId)}`,
  );
  if (!res.ok) return res;
  const body = record(res.data);
  const person = parsePersonRow(body?.['person']);
  if (!person) return { ok: false, status: 502, error: 'The account came back unreadable.' };
  return {
    ok: true,
    data: {
      person,
      presence: parsePeoplePresence(body?.['presence']),
      erpVisible: body?.['erpVisible'] === true,
    },
  };
}
