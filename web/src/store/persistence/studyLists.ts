import { canonicalItemId } from '@/lib/content/itemAliases';
import { currentAccountSession, registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import {
  createStudyListApi,
  deleteStudyListApi,
  fetchStudyLists,
  mutateStudyListItemApi,
  updateStudyListApi,
  type CreateStudyListInput,
  type StudyListColor,
  type StudyListRecord,
  type UpdateStudyListInput,
} from '@/platform/api/studyListsApi';
import { createSyncStore } from '@/store/createSyncStore';
import { isAccountMarksSyncActive } from '@/store/persistence/sync/syncSession';

export type { StudyListColor, StudyListRecord };
export type StudyList = StudyListRecord;

export const STUDY_LIST_COLORS: readonly { id: StudyListColor; label: string; dot: string }[] = [
  { id: 'blue', label: 'Blue', dot: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', dot: '#10b981' },
  { id: 'amber', label: 'Amber', dot: '#f59e0b' },
  { id: 'rose', label: 'Rose', dot: '#f43f5e' },
  { id: 'violet', label: 'Violet', dot: '#8b5cf6' },
  { id: 'slate', label: 'Slate', dot: '#64748b' },
];

const LOCAL_STORAGE_KEY = 'linear-pad:study-lists:v1';
const MAX_LOCAL_LISTS = 40;
const MAX_ITEMS_PER_LIST = 250;

export const EMPTY_STUDY_LIST_IDS: ReadonlySet<string> = Object.freeze(new Set<string>());
const EMPTY_MEMBER_INDEX: ReadonlyMap<string, ReadonlySet<string>> = Object.freeze(
  new Map<string, ReadonlySet<string>>(),
);

export interface StudyListsState {
  readonly lists: readonly StudyListRecord[];
  readonly hydrated: boolean;
  readonly syncing: boolean;
  readonly source: 'local' | 'cloud';
  readonly ownerKey: string;
  readonly requestEpoch: number;
  readonly memberListsByItem: ReadonlyMap<string, ReadonlySet<string>>;
}

function normalizeIds(ids: readonly string[] | undefined): string[] {
  if (!ids?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = canonicalItemId(raw.trim());
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_ITEMS_PER_LIST) break;
  }
  return out;
}

function isValidColor(c: unknown): c is StudyListColor {
  return (
    c === 'blue' ||
    c === 'emerald' ||
    c === 'amber' ||
    c === 'rose' ||
    c === 'violet' ||
    c === 'slate'
  );
}

function normalizeRecord(raw: StudyListRecord): StudyListRecord {
  return {
    id: String(raw.id),
    title: String(raw.title).trim().slice(0, 80) || 'Untitled list',
    description: String(raw.description ?? '')
      .trim()
      .slice(0, 400),
    color: isValidColor(raw.color) ? raw.color : 'blue',
    itemIds: normalizeIds(raw.itemIds),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

function readLocalLists(): StudyListRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is StudyListRecord =>
        Boolean(entry && typeof entry === 'object' && 'id' in entry && 'title' in entry),
      )
      .slice(0, MAX_LOCAL_LISTS)
      .map(normalizeRecord);
  } catch {
    return [];
  }
}

function writeLocalLists(lists: readonly StudyListRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(lists));
  } catch {
    // Ignore quota errors in private browsing.
  }
}

function makeLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `local-list-${crypto.randomUUID()}`;
  }
  return `local-list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const id of a) {
    if (!b.has(id)) return false;
  }
  return true;
}

function buildMemberListsByItem(
  lists: readonly StudyListRecord[],
  prev?: ReadonlyMap<string, ReadonlySet<string>>,
): ReadonlyMap<string, ReadonlySet<string>> {
  if (lists.length === 0) return EMPTY_MEMBER_INDEX;
  const next = new Map<string, ReadonlySet<string>>();
  for (const list of lists) {
    for (const itemId of list.itemIds) {
      let set = next.get(itemId) as Set<string> | undefined;
      if (!set) {
        set = new Set<string>();
        next.set(itemId, set);
      }
      set.add(list.id);
    }
  }
  if (prev && prev.size > 0) {
    for (const [itemId, set] of next) {
      const prevSet = prev.get(itemId);
      if (prevSet && setsEqual(prevSet, set)) {
        next.set(itemId, prevSet);
      }
    }
  }
  return next;
}

function resolveActiveOwnerKey(requestedOwnerKey?: string): string {
  if (requestedOwnerKey === 'guest') return 'guest';
  if (requestedOwnerKey) return requestedOwnerKey;
  const session = currentAccountSession();
  if (session.accountId) return `${session.accountId}:${session.identityEpoch}`;
  return isAccountMarksSyncActive() ? 'cloud' : 'guest';
}

function isOwnerStillActive(targetOwner: string): boolean {
  if (!isAccountMarksSyncActive() || targetOwner === 'guest') return false;
  const session = currentAccountSession();
  if (session.accountId !== null && targetOwner !== 'cloud') {
    const ownerAccountId = targetOwner.split(':')[0];
    if (ownerAccountId !== session.accountId) return false;
  }
  return true;
}

function loadInitialState(): StudyListsState {
  const lists = readLocalLists();
  return {
    lists,
    hydrated: false,
    syncing: false,
    source: 'local',
    ownerKey: 'guest',
    requestEpoch: 0,
    memberListsByItem: buildMemberListsByItem(lists),
  };
}

const store = createSyncStore<StudyListsState>(LOCAL_STORAGE_KEY, loadInitialState, (next) => {
  if (next.source === 'local' && !isAccountMarksSyncActive()) {
    writeLocalLists(next.lists);
  }
});

function resetStudyListsAccountState(): void {
  const lists = readLocalLists();
  store.update((prev) => ({
    lists,
    hydrated: false,
    syncing: false,
    source: 'local',
    ownerKey: 'guest',
    requestEpoch: prev.requestEpoch + 1,
    memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
  }));
}

registerAccountSessionReset(resetStudyListsAccountState);
onAccountStateCleared(resetStudyListsAccountState);

/** Pull server lists for signed-in accounts (free for every signed-in tier). */
export async function syncStudyLists(force = false, requestedOwnerKey?: string): Promise<void> {
  const current = store.get();
  if (!isAccountMarksSyncActive() || requestedOwnerKey === 'guest') {
    if (!current.hydrated || current.source !== 'local' || current.ownerKey !== 'guest') {
      const lists = readLocalLists();
      store.update((prev) => ({
        lists,
        hydrated: true,
        syncing: false,
        source: 'local',
        ownerKey: 'guest',
        requestEpoch: prev.requestEpoch + 1,
        memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
      }));
    }
    return;
  }

  const targetOwner = resolveActiveOwnerKey(requestedOwnerKey);
  if (
    current.hydrated &&
    current.source === 'cloud' &&
    current.ownerKey === targetOwner &&
    !force
  ) {
    return;
  }
  if (current.syncing && current.ownerKey === targetOwner && !force) return;

  let epoch = 0;
  store.update((prev) => {
    epoch = prev.requestEpoch + 1;
    const keepCurrentLists = prev.source === 'cloud' && prev.ownerKey === targetOwner;
    const lists = keepCurrentLists ? prev.lists : [];
    return {
      lists,
      hydrated: keepCurrentLists ? prev.hydrated : false,
      syncing: true,
      source: 'cloud',
      ownerKey: targetOwner,
      requestEpoch: epoch,
      memberListsByItem: keepCurrentLists ? prev.memberListsByItem : EMPTY_MEMBER_INDEX,
    };
  });

  try {
    const res = await fetchStudyLists();
    const latest = store.get();
    if (
      latest.requestEpoch !== epoch ||
      latest.ownerKey !== targetOwner ||
      !isOwnerStillActive(targetOwner)
    ) {
      return;
    }
    if (res.ok && res.data?.lists) {
      const remote = res.data.lists.map(normalizeRecord);
      store.update((prev) => {
        if (prev.requestEpoch !== epoch || prev.ownerKey !== targetOwner) return prev;
        return {
          ...prev,
          lists: remote,
          hydrated: true,
          syncing: false,
          source: 'cloud',
          memberListsByItem: buildMemberListsByItem(remote, prev.memberListsByItem),
        };
      });
    } else {
      store.update((prev) => {
        if (prev.requestEpoch !== epoch || prev.ownerKey !== targetOwner) return prev;
        return { ...prev, hydrated: true, syncing: false };
      });
    }
  } catch {
    store.update((prev) => {
      if (prev.requestEpoch !== epoch || prev.ownerKey !== targetOwner) return prev;
      return { ...prev, hydrated: true, syncing: false };
    });
  }
}

export async function createStudyList(
  input: CreateStudyListInput,
): Promise<StudyListRecord | null> {
  const title = input.title.trim().slice(0, 80);
  if (!title) return null;
  const description = (input.description ?? '').trim().slice(0, 400);
  const color: StudyListColor = isValidColor(input.color) ? input.color : 'blue';
  const itemIds = normalizeIds(input.itemIds);
  const now = new Date().toISOString();

  if (isAccountMarksSyncActive()) {
    const epochBefore = store.get().requestEpoch;
    const targetOwner = resolveActiveOwnerKey();
    let res: Awaited<ReturnType<typeof createStudyListApi>>;
    try {
      res = await createStudyListApi({ title, description, color, itemIds });
    } catch {
      return null;
    }
    if (store.get().requestEpoch !== epochBefore || !isOwnerStillActive(targetOwner)) {
      return null;
    }
    if (!res.ok || !res.data?.list) {
      return null;
    }
    const created = normalizeRecord(res.data.list);
    store.update((prev) => {
      if (prev.requestEpoch !== epochBefore) return prev;
      const baseLists = prev.source === 'cloud' ? prev.lists : [];
      const lists = [created, ...baseLists.filter((l) => l.id !== created.id)];
      return {
        ...prev,
        lists,
        hydrated: true,
        source: 'cloud',
        ownerKey: prev.ownerKey === 'guest' ? targetOwner : prev.ownerKey,
        memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
      };
    });
    return created;
  }

  if (store.get().lists.length >= MAX_LOCAL_LISTS) return null;
  const created: StudyListRecord = {
    id: makeLocalId(),
    title,
    description,
    color,
    itemIds,
    createdAt: now,
    updatedAt: now,
  };
  store.update((prev) => {
    const lists = [created, ...prev.lists];
    return {
      ...prev,
      lists,
      hydrated: true,
      memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
    };
  });
  return created;
}

function replaceListAtEpoch(id: string, next: StudyListRecord, epochBefore: number): void {
  store.update((prev) => {
    if (prev.requestEpoch !== epochBefore) return prev;
    const lists = prev.lists.map((l) => (l.id === id ? next : l));
    return {
      ...prev,
      lists,
      memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
    };
  });
}

export async function updateStudyList(
  id: string,
  patch: UpdateStudyListInput,
): Promise<StudyListRecord | null> {
  const existing = store.get().lists.find((l) => l.id === id);
  if (!existing) return null;
  const nextLocal: StudyListRecord = normalizeRecord({
    ...existing,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.color !== undefined ? { color: patch.color } : {}),
    ...(patch.itemIds !== undefined ? { itemIds: patch.itemIds } : {}),
    updatedAt: new Date().toISOString(),
  });
  const epochBefore = store.get().requestEpoch;
  replaceListAtEpoch(id, nextLocal, epochBefore);

  if (isAccountMarksSyncActive() && !id.startsWith('local-list-')) {
    const targetOwner = resolveActiveOwnerKey();
    let res: Awaited<ReturnType<typeof updateStudyListApi>>;
    try {
      res = await updateStudyListApi(id, patch);
    } catch {
      res = { ok: false, status: 0, error: 'Could not update study list.' };
    }
    if (store.get().requestEpoch !== epochBefore || !isOwnerStillActive(targetOwner)) {
      return null;
    }
    if (!res.ok || !res.data?.list) {
      replaceListAtEpoch(id, existing, epochBefore);
      return null;
    }
    const server = normalizeRecord(res.data.list);
    replaceListAtEpoch(id, server, epochBefore);
    return server;
  }
  return nextLocal;
}

export async function deleteStudyList(id: string): Promise<boolean> {
  const snapshot = store.get();
  const existingIndex = snapshot.lists.findIndex((l) => l.id === id);
  if (existingIndex === -1) return false;
  const existing = snapshot.lists[existingIndex]!;
  const epochBefore = snapshot.requestEpoch;
  store.update((prev) => {
    const lists = prev.lists.filter((l) => l.id !== id);
    return {
      ...prev,
      lists,
      memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
    };
  });
  if (isAccountMarksSyncActive() && !id.startsWith('local-list-')) {
    const targetOwner = resolveActiveOwnerKey();
    let res: Awaited<ReturnType<typeof deleteStudyListApi>>;
    try {
      res = await deleteStudyListApi(id);
    } catch {
      res = { ok: false, status: 0, error: 'Could not delete study list.' };
    }
    if (store.get().requestEpoch !== epochBefore || !isOwnerStillActive(targetOwner)) {
      return false;
    }
    if (!res.ok) {
      store.update((prev) => {
        if (prev.requestEpoch !== epochBefore || prev.lists.some((l) => l.id === id)) return prev;
        const lists = [...prev.lists];
        lists.splice(Math.min(existingIndex, lists.length), 0, existing);
        return {
          ...prev,
          lists,
          memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
        };
      });
      return false;
    }
  }
  return true;
}

export async function toggleStudyListItem(
  listId: string,
  rawItemId: string,
  action: 'add' | 'remove' | 'toggle' = 'toggle',
): Promise<StudyListRecord | null> {
  const itemId = canonicalItemId(rawItemId.trim());
  if (!itemId) return null;
  const existing = store.get().lists.find((l) => l.id === listId);
  if (!existing) return null;

  const has = existing.itemIds.includes(itemId);
  const shouldAdd = action === 'add' || (action === 'toggle' && !has);
  const shouldRemove = action === 'remove' || (action === 'toggle' && has);
  let nextIds = existing.itemIds;
  if (shouldAdd && !has) {
    if (existing.itemIds.length >= MAX_ITEMS_PER_LIST) return existing;
    nextIds = [...existing.itemIds, itemId];
  } else if (shouldRemove && has) {
    nextIds = existing.itemIds.filter((id) => id !== itemId);
  }

  const optimistic: StudyListRecord = {
    ...existing,
    itemIds: nextIds,
    updatedAt: new Date().toISOString(),
  };
  const epochBefore = store.get().requestEpoch;
  replaceListAtEpoch(listId, optimistic, epochBefore);

  if (isAccountMarksSyncActive() && !listId.startsWith('local-list-')) {
    const targetOwner = resolveActiveOwnerKey();
    let res: Awaited<ReturnType<typeof mutateStudyListItemApi>>;
    try {
      res = await mutateStudyListItemApi(listId, itemId, action);
    } catch {
      res = { ok: false, status: 0, error: 'Could not update study list.' };
    }
    if (store.get().requestEpoch !== epochBefore || !isOwnerStillActive(targetOwner)) {
      return null;
    }
    if (!res.ok || !res.data?.list) {
      replaceListAtEpoch(listId, existing, epochBefore);
      return null;
    }
    const server = normalizeRecord(res.data.list);
    replaceListAtEpoch(listId, server, epochBefore);
    return server;
  }
  return optimistic;
}

/** Serialize a list into a compact JSON string for sharing/importing. */
export function exportStudyListJson(list: StudyListRecord): string {
  return JSON.stringify(
    {
      format: 'linearbits-study-list-v1',
      title: list.title,
      description: list.description,
      color: list.color,
      itemIds: list.itemIds,
    },
    null,
    2,
  );
}

export function parseStudyListJson(raw: string): CreateStudyListInput | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data.title !== 'string' || !Array.isArray(data.itemIds)) return null;
    const itemIds = normalizeIds(data.itemIds.filter((v): v is string => typeof v === 'string'));
    const title = data.title.trim().slice(0, 80);
    if (!title) return null;
    return {
      title,
      description:
        typeof data.description === 'string' ? data.description.trim().slice(0, 400) : '',
      color: isValidColor(data.color) ? data.color : 'blue',
      itemIds,
    };
  } catch {
    return null;
  }
}

export function useStudyLists(): StudyListsState {
  return store.use();
}

/**
 * Subscribe in O(1) to only the set of custom study-list IDs containing `canonicalId`.
 * Untouched problem rows keep their snapshot identity and skip re-rendering.
 */
export function useStudyListMemberIds(
  canonicalId: string,
  preindexed?: ReadonlySet<string>,
): ReadonlySet<string> {
  return store.useSelector(
    (state) => preindexed ?? state.memberListsByItem.get(canonicalId) ?? EMPTY_STUDY_LIST_IDS,
    setsEqual,
  );
}

export function getStudyListsSnapshot(): StudyListsState {
  return store.get();
}

/** Test-only helper to reset the singleton store cleanly between Vitest specs. */
export function resetStudyListsForTests(): void {
  store.update((prev) => ({
    lists: [],
    hydrated: false,
    syncing: false,
    source: 'local',
    ownerKey: 'guest',
    requestEpoch: prev.requestEpoch + 1,
    memberListsByItem: EMPTY_MEMBER_INDEX,
  }));
}
