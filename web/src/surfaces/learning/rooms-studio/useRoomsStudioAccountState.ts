import { useCallback, useEffect, useRef, useState } from 'react';
import {
  mergeSettingsNamespace,
  putUserSettingsOnPageHide,
  type UserSettings,
} from '@/platform/api/userSettingsApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { userSettingsQuery } from '@/platform/api/queries/userSettingsQueries';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_NS } from '@/store/storageKeys';

export interface RoomsStudioAccountState {
  version: 1;
  quest: { contentVersion: string; completedCount: number };
  lastRoom: { palaceId: string; roomId: string } | null;
}

/** `local`: kept in this browser (guest, Free, or Pro on "keep on this device"). */
type SaveStatus =
  | 'temporary'
  | 'local'
  | 'loading'
  | 'saved'
  | 'saving'
  | 'load-error'
  | 'save-error';
const ROOM_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;

/**
 * The browser copy for learners whose progress does not reach the account,
 * tagged with whose it is so one browser never shows a record to anyone else.
 * Sign-out sets it aside with the rest of the account's local learning
 * (`accountCleanupGate`).
 */
export const ROOMS_STUDIO_LOCAL_KEY = `${STORAGE_NS}:rooms-studio`;

function readLocalState(
  owner: string,
  contentVersion: string,
  maxCount: number,
): RoomsStudioAccountState | null {
  const stored = readStorageJson<unknown>(ROOMS_STUDIO_LOCAL_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  const record = stored as { owner?: unknown; state?: unknown };
  if (record.owner !== owner) return null;
  return parseRoomsStudioAccountState(record.state, contentVersion, maxCount);
}

function writeLocalState(owner: string, state: RoomsStudioAccountState): void {
  writeStorageJson(ROOMS_STUDIO_LOCAL_KEY, { owner, state });
}

function emptyState(contentVersion: string): RoomsStudioAccountState {
  return { version: 1, quest: { contentVersion, completedCount: 0 }, lastRoom: null };
}

export function parseRoomsStudioAccountState(
  value: unknown,
  contentVersion: string,
  maxCount: number,
): RoomsStudioAccountState {
  const empty = emptyState(contentVersion);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return empty;
  const row = value as Record<string, unknown>;
  if (row.version !== 1) return empty;
  const quest = row.quest;
  if (quest && typeof quest === 'object' && !Array.isArray(quest)) {
    const progress = quest as Record<string, unknown>;
    if (
      progress.contentVersion === contentVersion &&
      typeof progress.completedCount === 'number' &&
      Number.isInteger(progress.completedCount)
    ) {
      empty.quest.completedCount = Math.max(0, Math.min(maxCount, progress.completedCount));
    }
  }
  const room = row.lastRoom;
  if (room && typeof room === 'object' && !Array.isArray(room)) {
    const selection = room as Record<string, unknown>;
    if (
      typeof selection.palaceId === 'string' &&
      ROOM_ID.test(selection.palaceId) &&
      typeof selection.roomId === 'string' &&
      ROOM_ID.test(selection.roomId)
    ) {
      empty.lastRoom = { palaceId: selection.palaceId, roomId: selection.roomId };
    }
  }
  return empty;
}

/**
 * The record a save writes: this tab's state over the one stored now. Another
 * tab or device may have opened more doors since this one loaded, and the
 * namespace is written whole, so the quest count never goes down. The room is
 * this tab's only when the learner chose one here.
 */
export function mergeRoomsStudioAccountState(
  stored: unknown,
  local: RoomsStudioAccountState,
  contentVersion: string,
  maxCount: number,
  keepLocalRoom: boolean,
): RoomsStudioAccountState {
  const saved = parseRoomsStudioAccountState(stored, contentVersion, maxCount);
  return {
    version: 1,
    quest: {
      contentVersion,
      completedCount: Math.min(
        maxCount,
        Math.max(saved.quest.completedCount, local.quest.completedCount),
      ),
    },
    lastRoom: keepLocalRoom ? local.lastRoom : (saved.lastRoom ?? local.lastRoom),
  };
}

export function useRoomsStudioAccountState(contentVersion: string, maxCount: number) {
  const auth = useAuthOptional();
  const access = usePersonalizationAccess();
  const identity = auth?.userId ?? auth?.profile?.id ?? null;
  const signedIn = Boolean(identity && !auth?.isAnonymous && !auth?.loading);
  // The account holds progress only when learning saves there (Pro, not "keep
  // on this device"); everyone else keeps it in this browser.
  const accountId = signedIn && access.savesToAccount && !access.planUnresolved ? identity : null;
  const audience =
    auth?.loading || access.planUnresolved
      ? null
      : accountId
        ? `pro:${accountId}`
        : signedIn
          ? `free:${identity}`
          : 'guest';
  const canSaveLocally = access.canSave;
  // A record this browser already holds opens with the page, not an effect later.
  const [initialLocal] = useState(() =>
    !accountId && audience && canSaveLocally
      ? readLocalState(audience, contentVersion, maxCount)
      : null,
  );
  const [state, setState] = useState(() => initialLocal ?? emptyState(contentVersion));
  const stateRef = useRef(state);
  const audienceRef = useRef(audience);
  const touchedProgressRef = useRef(false);
  const touchedRoomRef = useRef(false);
  const revisionRef = useRef(0);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [hydratedAudience, setHydratedAudience] = useState<string | null>(null);
  const hydratedAudienceRef = useRef<string | null>(null);
  const flushedRevisionRef = useRef(-1);
  const [hydrationVersion, setHydrationVersion] = useState(initialLocal ? 1 : 0);
  const [status, setStatus] = useState<SaveStatus>(
    accountId ? 'loading' : audience && canSaveLocally ? 'local' : 'temporary',
  );
  const [saveAttempt, setSaveAttempt] = useState(0);
  const recordShapeRef = useRef({ contentVersion, maxCount });
  recordShapeRef.current = { contentVersion, maxCount };
  /**
   * What this tab last read or wrote on the server: the stored quest count and
   * its settings revision. A page-hide save cannot read first, so it merges
   * against this and sends the revision, and a newer write elsewhere 409s.
   */
  const serverRecordRef = useRef<{ count: number; revision: number }>({ count: 0, revision: 0 });
  const noteServerRecord = useCallback((settings: UserSettings | null | undefined) => {
    if (!settings) return;
    const { contentVersion: version, maxCount: max } = recordShapeRef.current;
    serverRecordRef.current = {
      count: parseRoomsStudioAccountState(settings.roomsStudio, version, max).quest.completedCount,
      revision: settings.settingsRevisions?.roomsStudio ?? 0,
    };
  }, []);

  /** Read-modify-write against the stored record, with its revision (see mergeSettingsNamespace). */
  const writeMerged = useCallback(
    () =>
      mergeSettingsNamespace('roomsStudio', (current) =>
        mergeRoomsStudioAccountState(
          current,
          stateRef.current,
          recordShapeRef.current.contentVersion,
          recordShapeRef.current.maxCount,
          touchedRoomRef.current,
        ),
      ),
    [],
  );

  useEffect(() => {
    if (!audience || audienceRef.current === audience) return;
    const prevAudience = audienceRef.current;
    audienceRef.current = audience;
    const sameIdentityUpgrade =
      prevAudience === null || (accountId !== null && prevAudience === `free:${accountId}`);
    serverRecordRef.current = { count: 0, revision: 0 };
    if (!sameIdentityUpgrade) {
      const empty = emptyState(contentVersion);
      stateRef.current = empty;
      setState(empty);
      touchedProgressRef.current = false;
      touchedRoomRef.current = false;
      revisionRef.current = 0;
      setDirty(false);
      dirtyRef.current = false;
    } else if (accountId && (touchedProgressRef.current || touchedRoomRef.current)) {
      revisionRef.current += 1;
      dirtyRef.current = true;
      setDirty(true);
    }
    setHydratedAudience(null);
    hydratedAudienceRef.current = null;
    flushedRevisionRef.current = -1;
    if (accountId) {
      setStatus('loading');
      return;
    }
    if (!canSaveLocally) {
      setStatus('temporary');
      return;
    }
    // The browser copy, under whatever this visit already did before the
    // audience settled: the quest count never goes down.
    const local = readLocalState(audience, contentVersion, maxCount);
    const current = stateRef.current;
    const merged: RoomsStudioAccountState = {
      version: 1,
      quest: {
        contentVersion,
        completedCount: Math.max(
          local?.quest.completedCount ?? 0,
          touchedProgressRef.current ? current.quest.completedCount : 0,
        ),
      },
      lastRoom: touchedRoomRef.current ? current.lastRoom : (local?.lastRoom ?? null),
    };
    stateRef.current = merged;
    setState(merged);
    if (local) setHydrationVersion((version) => version + 1);
    if (touchedProgressRef.current || touchedRoomRef.current) writeLocalState(audience, merged);
    setStatus('local');
  }, [accountId, audience, canSaveLocally, contentVersion, maxCount]);

  // Hydrate from a read made after this screen mounted, never from a copy
  // cached before this tab's last save.
  const settingsRead = useAccountQuery(
    accountId && audience && hydratedAudience !== audience ? userSettingsQuery : null,
  );
  const settingsReady = settingsRead.isSuccess && settingsRead.isFetchedAfterMount;
  const settingsFailed = settingsRead.isError;
  const refetchSettings = settingsRead.refetch;
  const settings = settingsReady ? settingsRead.data : undefined;
  useEffect(() => {
    if (!accountId || !audience || audienceRef.current !== audience) return;
    if (hydratedAudience === audience) return;
    if (settingsFailed) {
      setStatus('load-error');
      return;
    }
    if (settings === undefined) {
      setStatus('loading');
      return;
    }
    noteServerRecord(settings);
    const saved = parseRoomsStudioAccountState(
      settings?.roomsStudio ?? null,
      contentVersion,
      maxCount,
    );
    // Progress this account kept in this browser before it saved to the
    // account (Free, or "keep on this device") joins the account record.
    const keptLocally =
      readLocalState(`free:${accountId}`, contentVersion, maxCount)?.quest.completedCount ?? 0;
    const importLocal = keptLocally > saved.quest.completedCount;
    const current = stateRef.current;
    const merged: RoomsStudioAccountState = {
      ...saved,
      quest: {
        contentVersion,
        completedCount: touchedProgressRef.current
          ? Math.max(saved.quest.completedCount, current.quest.completedCount, keptLocally)
          : Math.max(saved.quest.completedCount, keptLocally),
      },
      lastRoom: touchedRoomRef.current ? current.lastRoom : saved.lastRoom,
    };
    stateRef.current = merged;
    setState(merged);
    setHydratedAudience(audience);
    hydratedAudienceRef.current = audience;
    setHydrationVersion((version) => version + 1);
    setStatus(
      touchedProgressRef.current || touchedRoomRef.current || importLocal ? 'saving' : 'saved',
    );
    if (touchedProgressRef.current || touchedRoomRef.current || importLocal) {
      dirtyRef.current = true;
      setDirty(true);
    }
  }, [
    accountId,
    audience,
    contentVersion,
    hydratedAudience,
    maxCount,
    noteServerRecord,
    settings,
    settingsFailed,
  ]);

  useEffect(() => {
    if (!accountId || !audience || hydratedAudience !== audience || !dirty) return;
    const timer = window.setTimeout(() => {
      const revision = revisionRef.current;
      setStatus('saving');
      void writeMerged()
        .then((saved) => {
          if (audienceRef.current !== audience) return;
          if (!saved) {
            setStatus('save-error');
            return;
          }
          noteServerRecord(saved);
          // Another tab or device opened more doors: show them here too.
          const stored = parseRoomsStudioAccountState(saved.roomsStudio, contentVersion, maxCount);
          if (stored.quest.completedCount > stateRef.current.quest.completedCount) {
            const raised = { ...stateRef.current, quest: stored.quest };
            stateRef.current = raised;
            setState(raised);
          }
          if (revision === revisionRef.current) {
            dirtyRef.current = false;
            setDirty(false);
            setStatus('saved');
          }
        })
        .catch(() => {
          if (audienceRef.current === audience) setStatus('save-error');
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    accountId,
    audience,
    contentVersion,
    dirty,
    hydratedAudience,
    maxCount,
    noteServerRecord,
    saveAttempt,
    state,
    writeMerged,
  ]);

  const update = useCallback(
    (next: RoomsStudioAccountState, field: 'progress' | 'room') => {
      if (audienceRef.current !== audience) return;
      stateRef.current = next;
      setState(next);
      if (field === 'progress') touchedProgressRef.current = true;
      else touchedRoomRef.current = true;
      if (accountId) {
        revisionRef.current += 1;
        dirtyRef.current = true;
        setDirty(true);
        if (hydratedAudienceRef.current === audience) setStatus('saving');
      } else if (audience && canSaveLocally) {
        writeLocalState(audience, next);
      }
    },
    [accountId, audience, canSaveLocally],
  );

  const completeQuestRoom = useCallback(
    (count: number) => {
      if (!Number.isInteger(count) || count <= stateRef.current.quest.completedCount) return;
      update(
        {
          ...stateRef.current,
          quest: { contentVersion, completedCount: Math.min(maxCount, count) },
        },
        'progress',
      );
    },
    [contentVersion, maxCount, update],
  );

  const rememberRoom = useCallback(
    (palaceId: string, roomId: string) => {
      if (!ROOM_ID.test(palaceId) || !ROOM_ID.test(roomId)) return;
      const lastRoom = stateRef.current.lastRoom;
      if (lastRoom?.palaceId === palaceId && lastRoom.roomId === roomId) return;
      update({ ...stateRef.current, lastRoom: { palaceId, roomId } }, 'room');
    },
    [update],
  );

  const retry = useCallback(() => {
    if (status === 'load-error') void refetchSettings();
    if (status === 'save-error') setSaveAttempt((attempt) => attempt + 1);
  }, [refetchSettings, status]);

  useEffect(() => {
    /**
     * `leaving`: the page is hiding or unloading. A read-modify-write would GET
     * first and its PUT never go out, losing a door opened inside the save
     * debounce, so it sends one keepalive PUT merged against the last record
     * this tab saw, conditional on that record's revision.
     */
    const flush = (leaving: boolean) => {
      const active = audienceRef.current;
      if (
        !active?.startsWith('pro:') ||
        hydratedAudienceRef.current !== active ||
        !dirtyRef.current ||
        flushedRevisionRef.current === revisionRef.current
      )
        return;
      const flushedRev = revisionRef.current;
      flushedRevisionRef.current = flushedRev;
      const forget = () => {
        if (flushedRevisionRef.current === flushedRev) flushedRevisionRef.current = -1;
      };
      if (!leaving) {
        void writeMerged()
          .then((saved) => {
            if (saved) noteServerRecord(saved);
            else forget();
          })
          .catch(forget);
        return;
      }
      const { contentVersion: version, maxCount: max } = recordShapeRef.current;
      const server = serverRecordRef.current;
      const record = mergeRoomsStudioAccountState(
        { version: 1, quest: { contentVersion: version, completedCount: server.count } },
        stateRef.current,
        version,
        max,
        true,
      );
      void putUserSettingsOnPageHide({ roomsStudio: record }, { roomsStudio: server.revision })
        .then((result) => {
          if (result.ok) noteServerRecord(result.data);
          else forget();
        })
        .catch(forget);
    };
    const onPageHide = () => flush(true);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush(true);
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      flush(false);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [noteServerRecord, writeMerged]);

  const visible = audience && audienceRef.current === audience ? state : emptyState(contentVersion);
  return {
    completedCount: visible.quest.completedCount,
    lastRoom: visible.lastRoom,
    hydrationVersion,
    status:
      audience && audienceRef.current === audience
        ? status
        : audience && !accountId
          ? canSaveLocally
            ? 'local'
            : 'temporary'
          : 'loading',
    completeQuestRoom,
    rememberRoom,
    retry,
  };
}
