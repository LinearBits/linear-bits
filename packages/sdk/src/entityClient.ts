import type {
  EntityApi,
  EntityListParams,
  EntityPage,
  ModuleStateStore,
  PlatformHost,
} from './host';
import type { EntityRecord } from './module';

export interface StateEntityApiOptions {
  /** Custom `host.state` key prefix; defaults to `entity:<entity>`. */
  readonly storageKey?: string | undefined;
}

function matchesFilter(record: EntityRecord, filter: Readonly<Record<string, unknown>>): boolean {
  return Object.entries(filter).every(([key, want]) => {
    const have = record[key];
    if (want && typeof want === 'object' && '$in' in want) {
      const list = (want as { $in?: unknown }).$in;
      return Array.isArray(list) && list.includes(have);
    }
    return have === want;
  });
}

function compareValues(a: unknown, b: unknown, desc: boolean): number {
  if (typeof a === 'number' && typeof b === 'number') {
    return desc ? b - a : a - b;
  }
  const x = String(a ?? '');
  const y = String(b ?? '');
  return desc ? y.localeCompare(x) : x.localeCompare(y);
}

/**
 * Applies `EntityListParams` (filtering, substring search, sort, and pagination)
 * to an in-memory array of entity records.
 */
export function queryEntityRecords<R extends EntityRecord>(
  records: readonly R[],
  params: EntityListParams = {},
): EntityPage<R> {
  const page = Math.max(1, params.page ?? 1);
  const size = Math.max(1, params.size ?? 25);
  const q = params.q?.trim().toLowerCase();
  const fields = params.searchFields;

  let matched = params.filter
    ? records.filter((record) => matchesFilter(record, params.filter ?? {}))
    : [...records];

  if (q) {
    matched = matched.filter((record) =>
      (fields?.length ? fields : Object.keys(record)).some((key) =>
        String(record[key] ?? '')
          .toLowerCase()
          .includes(q),
      ),
    );
  }

  if (params.sort) {
    const desc = params.sort.startsWith('-');
    const key = desc ? params.sort.slice(1) : params.sort;
    matched = [...matched].sort((a, b) => compareValues(a[key], b[key], desc));
  }

  const start = (page - 1) * size;
  return {
    items: matched.slice(start, start + size),
    total: matched.length,
    page,
    size,
    hasMore: start + size < matched.length,
  };
}

let fallbackCounter = 1;

function nextRecordId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}-${fallbackCounter++}`;
}

type AccountResetEventTarget = {
  addEventListener?: (type: string, listener: () => void) => void;
};

let accountScopeResetEpoch = 0;
let accountResetListenerInstalled = false;

function ensureAccountResetListener(): void {
  const target = globalThis as AccountResetEventTarget;
  if (accountResetListenerInstalled || typeof target.addEventListener !== 'function') {
    return;
  }
  accountResetListenerInstalled = true;
  target.addEventListener('linear:account-state-cleared', () => {
    accountScopeResetEpoch += 1;
  });
}

function createAbortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) return signal.reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function awaitWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(createAbortError(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

function mergeHydratedRecords<R extends EntityRecord>(
  remote: readonly R[],
  local: readonly R[],
  deletedLocally: ReadonlySet<string>,
): R[] {
  const byId = new Map<string, R>();
  for (const record of local) {
    if (typeof record.id === 'string' && record.id) {
      byId.set(record.id, record);
    }
  }
  for (const record of remote) {
    if (typeof record.id !== 'string' || !record.id) continue;
    const existing = byId.get(record.id);
    if (!existing) {
      // Removed here while the cloud was out of reach: it must not come back.
      if (deletedLocally.has(record.id)) continue;
      byId.set(record.id, record);
    } else {
      const localTs =
        typeof existing['updatedAt'] === 'string' ? Date.parse(existing['updatedAt']) : NaN;
      const remoteTs =
        typeof record['updatedAt'] === 'string' ? Date.parse(record['updatedAt']) : NaN;
      if (Number.isFinite(remoteTs) && (!Number.isFinite(localTs) || remoteTs > localTs)) {
        byId.set(record.id, record);
      }
    }
  }
  return [...byId.values()];
}

/**
 * Zero-boilerplate `EntityApi` backed by `host.state` (localStorage + automatic
 * PostgreSQL cloud sync when signed in). Ideal for personal modules and quick prototypes.
 */
export function createStateEntityApi<R extends EntityRecord = EntityRecord>(
  state: ModuleStateStore,
  entity: string,
  options: StateEntityApiOptions = {},
): EntityApi<R> {
  ensureAccountResetListener();
  const storageKey = options.storageKey ?? `entity:${entity}`;
  let hydrated = false;
  let dirtyLocal = false;
  // Ids removed while only local storage was written; cleared with dirtyLocal.
  const deletedLocally = new Set<string>();
  let lastAvailable = state.available;
  let lastScopeResetEpoch = accountScopeResetEpoch;
  let scopeGeneration = 0;
  let inFlight: Promise<R[]> | null = null;
  let mutationQueue: Promise<void> = Promise.resolve();

  const syncScope = (): void => {
    const availableNow = state.available;
    const epochNow = accountScopeResetEpoch;
    if (epochNow !== lastScopeResetEpoch) {
      lastScopeResetEpoch = epochNow;
      lastAvailable = availableNow;
      hydrated = false;
      dirtyLocal = false;
      deletedLocally.clear();
      inFlight = null;
      scopeGeneration += 1;
      return;
    }
    if (availableNow !== lastAvailable) {
      const wasAvailable = lastAvailable;
      lastAvailable = availableNow;
      hydrated = false;
      inFlight = null;
      scopeGeneration += 1;
      if (wasAvailable && !availableNow) {
        dirtyLocal = false;
        deletedLocally.clear();
      }
    }
  };

  const enqueueMutation = <T>(op: () => Promise<T>): Promise<T> => {
    const run = mutationQueue.then(op, op);
    mutationQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const ensureHydrated = async (signal?: AbortSignal, requireHydrated = false): Promise<R[]> => {
    syncScope();
    if (signal?.aborted) {
      throw createAbortError(signal);
    }
    if (!hydrated && state.available) {
      if (!inFlight) {
        const gen = scopeGeneration;
        // Never bind the shared hydration request to a single caller's AbortSignal:
        // one caller cancelling must not poison concurrent readers.
        const request = state
          .readCloud<R[]>(storageKey)
          .then((remote) => {
            syncScope();
            if (gen !== scopeGeneration || !state.available) {
              return state.getLocal<R[]>(storageKey, []);
            }
            const localNow = state.getLocal<R[]>(storageKey, []);
            if (Array.isArray(remote)) {
              hydrated = true;
            }
            if (dirtyLocal) {
              if (Array.isArray(remote)) {
                const merged = mergeHydratedRecords(remote, localNow, deletedLocally);
                state.setLocal(storageKey, merged);
                return merged;
              }
              return localNow;
            }
            if (Array.isArray(remote) && (remote.length > 0 || localNow.length === 0)) {
              state.setLocal(storageKey, remote);
              return remote;
            }
            return localNow;
          })
          .finally(() => {
            if (inFlight === request) {
              inFlight = null;
            }
          });
        // Prevent unhandledRejection if the sole caller aborts before a failing cloud read settles.
        void request.catch(() => {});
        inFlight = request;
      }
      try {
        return await awaitWithSignal(inFlight, signal);
      } catch (err) {
        if (signal?.aborted || requireHydrated) {
          throw err;
        }
        return state.getLocal<R[]>(storageKey, []);
      }
    }
    return state.getLocal<R[]>(storageKey, []);
  };

  const persist = async (next: R[], signal?: AbortSignal, removedId?: string): Promise<void> => {
    syncScope();
    const gen = scopeGeneration;
    if (!state.available) {
      state.setLocal(storageKey, next);
      dirtyLocal = true;
      if (removedId !== undefined) deletedLocally.add(removedId);
      return;
    }
    const persisted = await state.writeCloud(storageKey, next, signal);
    if (!persisted) {
      throw new Error(`Failed to persist ${entity} changes to cloud storage`);
    }
    syncScope();
    if (scopeGeneration !== gen || !state.available) {
      throw new Error(`${entity} session scope changed while persisting`);
    }
    state.setLocal(storageKey, next);
    dirtyLocal = false;
    deletedLocally.clear();
  };

  return {
    entity,
    async list(params: EntityListParams = {}): Promise<EntityPage<R>> {
      const records = await ensureHydrated(params.signal, false);
      return queryEntityRecords(records, params);
    },
    async get(id: string, signal?: AbortSignal): Promise<R> {
      const records = await ensureHydrated(signal, false);
      const hit = records.find((record) => record.id === id);
      if (!hit) {
        throw new Error(`${entity} ${id} not found`);
      }
      return hit;
    },
    async create(values: Readonly<Record<string, unknown>>): Promise<R> {
      return enqueueMutation(async () => {
        const records = await ensureHydrated(undefined, true);
        const now = new Date().toISOString();
        const rawId =
          typeof values.id === 'string' && values.id.trim()
            ? values.id.trim()
            : nextRecordId(entity);
        if (records.some((existing) => existing.id === rawId)) {
          throw new Error(`${entity} ${rawId} already exists`);
        }
        const record = {
          ...values,
          id: rawId,
          createdAt: values.createdAt ?? now,
          updatedAt: values.updatedAt ?? now,
        } as unknown as R;
        await persist([record, ...records]);
        return record;
      });
    },
    async update(
      id: string,
      values: Readonly<Record<string, unknown>>,
      expectedUpdatedAt?: string | undefined,
    ): Promise<R> {
      return enqueueMutation(async () => {
        const records = await ensureHydrated(undefined, true);
        const index = records.findIndex((record) => record.id === id);
        if (index < 0) {
          throw new Error(`${entity} ${id} not found`);
        }
        const existing = records[index]!;
        const existingUpdated = existing['updatedAt'];
        if (
          expectedUpdatedAt &&
          typeof existingUpdated === 'string' &&
          existingUpdated !== expectedUpdatedAt
        ) {
          throw new Error(`${entity} ${id} changed since it was opened; reload and try again`);
        }
        const updated = {
          ...existing,
          ...values,
          id,
          updatedAt: new Date().toISOString(),
        } as unknown as R;
        const next = [...records];
        next[index] = updated;
        await persist(next);
        return updated;
      });
    },
    async remove(id: string): Promise<void> {
      return enqueueMutation(async () => {
        const records = await ensureHydrated(undefined, true);
        const next = records.filter((record) => record.id !== id);
        if (next.length === records.length) {
          throw new Error(`${entity} ${id} not found`);
        }
        await persist(next, undefined, id);
      });
    },
  };
}

async function readApiError(res: Response): Promise<string> {
  if (res.status >= 500 && res.status !== 501) {
    return `Request failed (${res.status})`;
  }
  try {
    const body = (await res.json()) as {
      detail?: unknown;
      error?: unknown;
      message?: unknown;
      title?: unknown;
    } | null;
    if (body && typeof body === 'object') {
      for (const candidate of [body.detail, body.error, body.message, body.title]) {
        if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
      }
    }
  } catch {
    // Non-JSON response falls back to status text.
  }
  return res.statusText || `Request failed (${res.status})`;
}

/**
 * Smallest contract a Zod schema satisfies (`parse` throws on mismatch). Kept
 * structural so the SDK needs no zod dependency.
 */
export interface EntityResponseSchema<T> {
  parse(input: unknown): T;
}

export interface RestEntityApiOptions<R extends EntityRecord = EntityRecord> {
  /**
   * Validates every record the server returns (single records and each item of a
   * list). A body that fails rejects with an `EntityResponseError` instead of
   * reaching the table typed as `R` but shaped like anything. Write it loose so
   * unknown keys survive: the parsed record replaces the raw one.
   */
  readonly schema?: EntityResponseSchema<R> | undefined;
}

/** A 2xx body that did not match the entity's schema. Carries paths, never values. */
export class EntityResponseError extends Error {
  readonly code = 'invalid-response';
  readonly issues: string;

  constructor(entity: string, issues: string) {
    super(`${entity}: the server sent an unexpected response`);
    this.name = 'EntityResponseError';
    this.issues = issues;
  }
}

function describeSchemaIssues(error: unknown): string {
  const issues = (error as { issues?: unknown } | null)?.issues;
  if (Array.isArray(issues) && issues.length > 0) {
    return issues
      .slice(0, 5)
      .map((issue: { path?: unknown; code?: unknown }) => {
        const path = Array.isArray(issue.path) ? issue.path.map(String).join('.') : '';
        return `${path || '(root)'}:${typeof issue.code === 'string' ? issue.code : 'invalid'}`;
      })
      .join(', ');
  }
  return error instanceof Error ? error.name : 'invalid';
}

/**
 * REST `EntityApi` client speaking standard `GET/POST/PUT/DELETE` against a module
 * backend route (e.g. `createRestEntityApi(host.fetch, 'Note', '/api/ext/study-journal/notes')`).
 */
export function createRestEntityApi<R extends EntityRecord = EntityRecord>(
  fetchFn: PlatformHost['fetch'],
  entity: string,
  basePath: string,
): EntityApi<R>;
export function createRestEntityApi<R extends EntityRecord = EntityRecord>(
  fetchFn: PlatformHost['fetch'],
  entity: string,
  basePath: string,
  options: RestEntityApiOptions<R>,
): EntityApi<R>;
export function createRestEntityApi<R extends EntityRecord = EntityRecord>(
  fetchFn: PlatformHost['fetch'],
  entity: string,
  basePath: string,
  options: RestEntityApiOptions<R> = {},
): EntityApi<R> {
  const schema = options.schema;
  const checked = (value: unknown): R => {
    if (!schema) return value as R;
    try {
      return schema.parse(value);
    } catch (error) {
      throw new EntityResponseError(entity, describeSchemaIssues(error));
    }
  };
  const normalizedBase = basePath.replace(/\/+$/g, '');

  const jsonFetch = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const headers = new Headers(init?.headers);
    if (init?.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetchFn(path, { ...init, headers });
    if (!res.ok) {
      throw new Error(await readApiError(res));
    }
    if (res.status === 204) {
      return undefined as T;
    }
    const text = await res.text();
    if (!text.trim()) {
      throw new EntityResponseError(entity, 'body:empty');
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new EntityResponseError(entity, 'body:invalid_json');
    }
  };

  return {
    entity,
    async list(params: EntityListParams = {}): Promise<EntityPage<R>> {
      const qs = new URLSearchParams();
      if (params.page !== undefined) qs.set('page', String(params.page));
      if (params.size !== undefined) qs.set('size', String(params.size));
      if (params.q) qs.set('q', params.q);
      if (params.sort) qs.set('sort', params.sort);
      if (params.searchFields?.length) qs.set('searchFields', params.searchFields.join(','));
      if (params.fields?.length) qs.set('fields', params.fields.join(','));
      if (params.filter && Object.keys(params.filter).length > 0) {
        qs.set('filter', JSON.stringify(params.filter));
      }
      const query = qs.toString();
      const data = await jsonFetch<EntityPage<R> | R[]>(
        `${normalizedBase}${query ? `?${query}` : ''}`,
        params.signal ? { signal: params.signal } : undefined,
      );
      if (Array.isArray(data)) {
        return queryEntityRecords(data.map(checked), params);
      }
      if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
        throw new EntityResponseError(entity, 'items:invalid_type');
      }
      if (schema) {
        return { ...data, items: data.items.map(checked) };
      }
      return data;
    },
    async get(id: string, signal?: AbortSignal): Promise<R> {
      return checked(
        await jsonFetch<unknown>(
          `${normalizedBase}/${encodeURIComponent(id)}`,
          signal ? { signal } : undefined,
        ),
      );
    },
    async create(values: Readonly<Record<string, unknown>>): Promise<R> {
      return checked(
        await jsonFetch<unknown>(normalizedBase, {
          method: 'POST',
          body: JSON.stringify(values),
        }),
      );
    },
    async update(
      id: string,
      values: Readonly<Record<string, unknown>>,
      expectedUpdatedAt?: string | undefined,
    ): Promise<R> {
      const payload = expectedUpdatedAt ? { ...values, expectedUpdatedAt } : values;
      return checked(
        await jsonFetch<unknown>(`${normalizedBase}/${encodeURIComponent(id)}`, {
          method: 'PUT',
          ...(expectedUpdatedAt ? { headers: { 'If-Match': expectedUpdatedAt } } : {}),
          body: JSON.stringify(payload),
        }),
      );
    },
    async remove(id: string): Promise<void> {
      await jsonFetch<void>(`${normalizedBase}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}
