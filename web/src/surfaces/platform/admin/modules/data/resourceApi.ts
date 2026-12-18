import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';

type FieldType =
  | 'text'
  | 'int'
  | 'bool'
  | 'timestamptz'
  | 'date'
  | 'uuid'
  | 'jsonb'
  | 'text[]'
  | 'bigint';

export interface ResourceField {
  name: string;
  type: FieldType;
  editable: boolean;
  required: boolean;
  enum?: string[];
  help?: string;
  /** Target resource for foreign-key drill-through. */
  ref?: string;
  /** Masked in list/detail; value fetched via reveal. */
  sensitive?: boolean;
  /** Omitted from the list projection (shown in the detail sheet). */
  heavy?: boolean;
}

export interface ResourceMeta {
  name: string;
  label: string;
  group: string;
  icon: string;
  description?: string;
  pk: string;
  pkType: FieldType;
  fields: ResourceField[];
  searchable: string[];
  defaultSort: string;
  defaultOrder: string;
  readOnly: boolean;
  mutationMode?: 'read_only' | 'domain_only' | 'generic_safe';
  managedBy?: string;
  canCreate: boolean;
  canImport?: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export type ResourceRow = Record<string, unknown>;

export function resourceMutationMode(
  meta: Pick<ResourceMeta, 'mutationMode' | 'readOnly'>,
): NonNullable<ResourceMeta['mutationMode']> {
  return meta.mutationMode ?? (meta.readOnly ? 'read_only' : 'generic_safe');
}

export interface ListParams {
  start?: number;
  end?: number;
  q?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  filters?: Record<string, string>;
}

function normalizeResourceMeta(raw: ResourceMeta): ResourceMeta {
  return {
    ...raw,
    fields: Array.isArray(raw.fields) ? raw.fields : [],
    searchable: Array.isArray(raw.searchable) ? raw.searchable : [],
    defaultSort: raw.defaultSort ?? raw.pk ?? '',
    defaultOrder: raw.defaultOrder === 'asc' ? 'asc' : 'desc',
    label: raw.label || raw.name || 'Records',
    mutationMode: resourceMutationMode(raw),
  };
}

export async function fetchResourceCatalog(): Promise<ResourceMeta[]> {
  const res = await platformFetchStatus<{ resources: ResourceMeta[] }>('/api/admin/resources');
  if (!res.ok) throw new Error(res.error);
  if (!Array.isArray(res.data?.resources)) {
    throw new Error('Incomplete resource catalog response');
  }
  return res.data.resources.map(normalizeResourceMeta);
}

export async function listResource(
  name: string,
  params: ListParams = {},
): Promise<{ rows: ResourceRow[]; total: number }> {
  const qs = new URLSearchParams();
  qs.set('_start', String(params.start ?? 0));
  qs.set('_end', String(params.end ?? 50));
  if (params.q) qs.set('q', params.q);
  if (params.sort) qs.set('_sort', params.sort);
  if (params.order) qs.set('_order', params.order);
  for (const [k, v] of Object.entries(params.filters ?? {})) {
    if (v !== '') qs.set(k, v);
  }
  const res = await platformFetchStatus<{ rows: ResourceRow[]; total: number }>(
    `/api/admin/resources/${name}?${qs.toString()}`,
  );
  if (!res.ok) throw new Error(res.error);
  if (
    !Array.isArray(res.data?.rows) ||
    typeof res.data.total !== 'number' ||
    !Number.isSafeInteger(res.data.total) ||
    res.data.total < 0
  ) {
    throw new Error('Incomplete resource list response');
  }
  return { rows: res.data.rows, total: res.data.total };
}

export async function getResource(name: string, id: string): Promise<ResourceRow> {
  const res = await platformFetchStatus<ResourceRow>(
    `/api/admin/resources/${name}/${encodeURIComponent(id)}`,
  );
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

export function createResource(name: string, body: Record<string, unknown>) {
  return platformAuthRequest<ResourceRow>(`/api/admin/resources/${name}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateResource(name: string, id: string, body: Record<string, unknown>) {
  return platformAuthRequest<ResourceRow>(
    `/api/admin/resources/${name}/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  );
}

export function deleteResource(name: string, id: string) {
  return platformAuthRequest<null>(`/api/admin/resources/${name}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function bulkDeleteResource(name: string, ids: string[]) {
  return platformAuthRequest<{ deleted: number }>(`/api/admin/resources/${name}/bulk`, {
    method: 'POST',
    body: JSON.stringify({ op: 'delete', ids }),
  });
}

export function bulkCreateResource(name: string, rows: ResourceRow[]) {
  return platformAuthRequest<{ created: number }>(`/api/admin/resources/${name}/bulk`, {
    method: 'POST',
    body: JSON.stringify({ op: 'create', rows }),
  });
}

/** Fetch the unmasked value of a sensitive field (audited server-side). */
export function revealField(name: string, id: string, field: string) {
  return platformFetchStatus<{ value: unknown }>(
    `/api/admin/resources/${name}/${encodeURIComponent(id)}/reveal/${encodeURIComponent(field)}`,
  );
}

export interface ResourceExportAudit {
  format: 'csv' | 'json';
  rows: number;
  q?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  filters?: Record<string, string>;
}

/**
 * Record a console export in the admin audit log. The file is assembled in the
 * browser, so this is the only trace the server gets: throws when the row was
 * not written, and the caller must not produce the file.
 */
export async function recordResourceExport(name: string, audit: ResourceExportAudit) {
  const res = await platformAuthRequest<{ ok: boolean }>(`/api/admin/resources/${name}/exports`, {
    method: 'POST',
    body: JSON.stringify(audit),
  });
  if (!res.ok) throw new Error(res.error || 'Could not record the export');
}

/** The primary-key value of a row, coerced to a string for URL use. */
export function rowKey(meta: ResourceMeta, row: ResourceRow): string {
  const v = row[meta.pk];
  return v == null ? '' : String(v);
}
