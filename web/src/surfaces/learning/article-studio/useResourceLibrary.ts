import { useEffect, useRef, useState } from 'react';
import {
  accountQuery,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { memberStudioDocumentsQuery } from '@/platform/api/queries/articleStudioQueries';
import { FREE_RESOURCES, type FreeResource } from './freeResources';
import {
  type ResourcePersistence,
  cachedResourceLibrary,
  loadResourceLibrary,
  rememberResourceLibrary,
  saveStudioResource,
  seedResourceLibrary,
} from './resourceLibrary';
import { mergeLoadedRecords } from './mergeLoadedRecords';
import {
  cachedMemberCreativeDocuments,
  memberCreativeDocumentsOf,
} from './memberCreativeDocuments';
import { type ResourceSync, draftFromResource } from './resourceDraft';

interface SyncedResourceLibrary {
  resources: FreeResource[];
  persisted: ResourcePersistence;
  /** When this sync finished: the library folds in each sync once. */
  listedAt: number;
}

/**
 * The studio's shared library as the server holds it: seeded with the
 * defaults on first use, and with the links saved only in this browser (the
 * server was unreachable) sent up again. A failure is the studio being offline.
 */
async function syncResourceLibrary(signal: AbortSignal): Promise<SyncedResourceLibrary> {
  const remote = await loadResourceLibrary(signal);
  if (!remote.ok) throw new Error('Could not reach the studio database.');
  // A library closed before its list arrived writes nothing.
  signal.throwIfAborted();
  let snapshot = remote.snapshot;
  if (!snapshot.seededAt) {
    const seeded = await seedResourceLibrary(FREE_RESOURCES);
    if (!seeded.ok) throw new Error(seeded.error);
    signal.throwIfAborted();
    snapshot = seeded.snapshot;
  }
  const pending = cachedResourceLibrary().filter((item) => item.id.startsWith('local-'));
  let next = snapshot.resources;
  if (pending.length > 0) {
    const settled = await Promise.all(
      pending.map(async (item) => ({
        item,
        saved: await saveStudioResource(draftFromResource(item)),
      })),
    );
    const byId = new Map(next.map((row) => [row.id, row]));
    for (const { item, saved } of settled) {
      if (saved.ok) {
        byId.delete(item.id);
        byId.set(saved.resource.id, saved.resource);
      } else if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
    next = [...byId.values()];
  }
  return { resources: next, persisted: snapshot.persisted, listedAt: Date.now() };
}

/** Synced again on every open, as each sync may carry links saved here offline. */
function resourceLibraryQuery(): AccountQuery<SyncedResourceLibrary> {
  return accountQuery(['learning', 'article-resource-library'], syncResourceLibrary, {
    staleTime: 0,
  });
}

function initialLibraryState(memberAccountId: string | null | undefined): {
  resources: FreeResource[];
  privateIds: Set<string>;
} {
  if (memberAccountId) {
    const cached = cachedMemberCreativeDocuments<FreeResource>(memberAccountId, 'resource');
    return {
      resources: [...FREE_RESOURCES, ...cached],
      privateIds: new Set(cached.map((item) => item.id)),
    };
  }
  return {
    resources: cachedResourceLibrary(),
    privateIds: new Set(),
  };
}

/**
 * The resource library's links and where they are saved. It opens on the
 * cached copy, then loads the saved library: a member's private links over
 * the defaults, or the studio's shared library (seeded on first use, with
 * links saved only in this browser sent up again).
 */
export function useResourceLibrary(memberAccountId: string | null | undefined) {
  const initial = initialLibraryState(memberAccountId);
  const openedWith = useRef<FreeResource[]>(initial.resources);
  const prevAccountRef = useRef<string | null | undefined>(memberAccountId);
  const appliedListRef = useRef<number | null>(null);
  const [resources, setResources] = useState<FreeResource[]>(initial.resources);
  const [privateIds, setPrivateIds] = useState<Set<string>>(() => initial.privateIds);
  const [sync, setSync] = useState<ResourceSync>('loading');

  useEffect(() => {
    if (prevAccountRef.current === memberAccountId) return;
    prevAccountRef.current = memberAccountId;
    const nextInitial = initialLibraryState(memberAccountId);
    openedWith.current = nextInitial.resources;
    setResources(nextInitial.resources);
    setPrivateIds(nextInitial.privateIds);
    setSync('loading');
  }, [memberAccountId]);

  // Only a list read since this library opened counts: the cached one is what it opened on.
  const member = useAccountQuery(
    memberAccountId ? memberStudioDocumentsQuery(memberAccountId, 'resource') : null,
  );
  const memberList = member.isFetchedAfterMount ? member.data : undefined;
  const memberFailed = member.isFetchedAfterMount && member.isError;
  useEffect(() => {
    // A save or delete updates the list without a new read; the page applied it already.
    if (!memberList?.listedAt || memberList.listedAt === appliedListRef.current) return;
    appliedListRef.current = memberList.listedAt;
    const remote = memberCreativeDocumentsOf<FreeResource>(memberList);
    setPrivateIds(new Set(remote.map((item) => item.id)));
    const byId = new Map(FREE_RESOURCES.map((item) => [item.id, item]));
    for (const item of remote) byId.set(item.id, item);
    setResources([...byId.values()]);
    setSync('database');
  }, [memberList]);

  const library = useAccountQuery(memberAccountId ? null : resourceLibraryQuery());
  const libraryList = library.isFetchedAfterMount ? library.data : undefined;
  const libraryFailed = library.isFetchedAfterMount && library.isError;
  useEffect(() => {
    if (!libraryList || libraryList.listedAt === appliedListRef.current) return;
    appliedListRef.current = libraryList.listedAt;
    // Links added, edited or removed while the library loaded stay as the
    // user left them; the loaded copy fills in everything else.
    setResources((current) => {
      const merged = mergeLoadedRecords(
        openedWith.current,
        current,
        libraryList.resources,
        (item) => item.id,
      );
      rememberResourceLibrary(merged);
      return merged;
    });
    setSync(libraryList.persisted);
  }, [libraryList]);

  const failed = memberAccountId ? memberFailed : libraryFailed;
  useEffect(() => {
    if (failed) setSync('offline');
  }, [failed]);

  return { resources, setResources, privateIds, setPrivateIds, sync, setSync } as const;
}
