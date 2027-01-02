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
import {
  buildMemberListsByItem,
  EMPTY_MEMBER_INDEX,
  EMPTY_STUDY_LIST_IDS,
  exportStudyListJson,
  isValidColor,
  LOCAL_STORAGE_KEY,
  makeLocalId,
  MAX_ITEMS_PER_LIST,
  MAX_LOCAL_LISTS,
  normalizeIds,
  normalizeRecord,
  parseStudyListJson,
  readLocalLists,
  setsEqual,
  STUDY_LIST_COLORS,
  writeLocalLists,
} from './studyListsStorage';

export {
  EMPTY_STUDY_LIST_IDS,
  exportStudyListJson,
  parseStudyListJson,
  STUDY_LIST_COLORS,
  type StudyListColor,
  type StudyListRecord,
};
export type StudyList = StudyListRecord;

export interface StudyListsState {
  readonly lists: readonly StudyListRecord[];
  readonly hydrated: boolean;
  readonly syncing: boolean;
  readonly source: 'local' | 'cloud';
  readonly ownerKey: string;
  readonly requestEpoch: number;
  readonly memberListsByItem: ReadonlyMap<string, ReadonlySet<string>>;
}

interface InternalStudyListsState extends StudyListsState {
  readonly itemToggleGen: Readonly<Record<string, number>>;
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

function loadInitialState(): InternalStudyListsState {
  const lists = readLocalLists();
  return {
    lists,
    hydrated: false,
    syncing: false,
    source: 'local',
    ownerKey: 'guest',
    requestEpoch: 0,
    memberListsByItem: buildMemberListsByItem(lists),
    itemToggleGen: {},
  };
}

const store = createSyncStore<InternalStudyListsState>(
  LOCAL_STORAGE_KEY,
  loadInitialState,
  (next) => {
    if (next.source === 'local' && !isAccountMarksSyncActive()) {
      writeLocalLists(next.lists);
    }
  },
);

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
    itemToggleGen: {},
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
        itemToggleGen: {},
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
      itemToggleGen: {},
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

function applyItemDeltaAtEpoch(
  listId: string,
  itemId: string,
  present: boolean,
  epochBefore: number,
  preferredIndex?: number,
  serverUpdatedAt?: string,
  bumpToggleKey?: string,
): StudyListRecord | null {
  let updated: StudyListRecord | null = null;
  store.update((prev) => {
    if (prev.requestEpoch !== epochBefore) return prev;
    const lists = prev.lists.map((l) => {
      if (l.id !== listId) return l;
      const hasNow = l.itemIds.includes(itemId);
      let itemIds = l.itemIds;
      if (present && !hasNow) {
        if (l.itemIds.length < MAX_ITEMS_PER_LIST) {
          const idx =
            preferredIndex !== undefined
              ? Math.min(Math.max(0, preferredIndex), l.itemIds.length)
              : l.itemIds.length;
          itemIds = [...l.itemIds.slice(0, idx), itemId, ...l.itemIds.slice(idx)];
        }
      } else if (!present && hasNow) {
        itemIds = l.itemIds.filter((id) => id !== itemId);
      }
      const next: StudyListRecord = {
        ...l,
        ...(serverUpdatedAt !== undefined ? { updatedAt: serverUpdatedAt } : {}),
        itemIds,
      };
      updated = next;
      return next;
    });
    return {
      ...prev,
      lists,
      memberListsByItem: buildMemberListsByItem(lists, prev.memberListsByItem),
      itemToggleGen: bumpToggleKey
        ? {
            ...prev.itemToggleGen,
            [bumpToggleKey]: (prev.itemToggleGen[bumpToggleKey] ?? 0) + 1,
          }
        : prev.itemToggleGen,
    };
  });
  return updated;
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

  const priorIndex = existing.itemIds.indexOf(itemId);
  const has = priorIndex !== -1;
  const shouldAdd = action === 'add' || (action === 'toggle' && !has);
  const shouldRemove = action === 'remove' || (action === 'toggle' && has);
  let nextPresent = has;
  if (shouldAdd && !has) {
    if (existing.itemIds.length >= MAX_ITEMS_PER_LIST) return existing;
    nextPresent = true;
  } else if (shouldRemove && has) {
    nextPresent = false;
  }

  const epochBefore = store.get().requestEpoch;
  const toggleKey = `${epochBefore}:${listId}:${itemId}`;
  const optimistic =
    applyItemDeltaAtEpoch(
      listId,
      itemId,
      nextPresent,
      epochBefore,
      priorIndex >= 0 ? priorIndex : undefined,
      new Date().toISOString(),
      toggleKey,
    ) ?? existing;
  const gen = store.get().itemToggleGen[toggleKey] ?? 0;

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
    const isLatest = store.get().itemToggleGen[toggleKey] === gen;
    if (!res.ok || !res.data?.list) {
      if (isLatest) {
        applyItemDeltaAtEpoch(
          listId,
          itemId,
          has,
          epochBefore,
          priorIndex >= 0 ? priorIndex : undefined,
        );
      }
      return null;
    }
    const server = normalizeRecord(res.data.list);
    if (!isLatest) {
      return server;
    }
    const serverHas = server.itemIds.includes(itemId);
    const serverIndex = server.itemIds.indexOf(itemId);
    return (
      applyItemDeltaAtEpoch(
        listId,
        itemId,
        serverHas,
        epochBefore,
        serverIndex >= 0 ? serverIndex : undefined,
        server.updatedAt,
      ) ?? server
    );
  }
  return optimistic;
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
    itemToggleGen: {},
  }));
}
