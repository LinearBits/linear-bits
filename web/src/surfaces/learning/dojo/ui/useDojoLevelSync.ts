import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { parseDojoHash, subscribeAppUrl, writeDojoHash } from '@/lib/navigation';
import {
  getDojoDialogState,
  isDojoDialogGameSession,
  setDojoDialogLevel,
  subscribeDojoDialog,
} from '@/store/dojo/dojoDialogStore';
import { isDojoLevelUnlocked, type DojoProgress } from '@/store/dojo/dojoProgress';

export interface DojoLevelSyncOptions {
  gameId: string;
  levelIds: readonly string[];
  hasLevel: (id: string) => boolean;
  readProgress: () => DojoProgress;
  firstIncomplete: (levelIds: readonly string[], progress: DojoProgress) => string | null;
}

function fallbackLevel(opts: DojoLevelSyncOptions): string {
  return opts.firstIncomplete(opts.levelIds, opts.readProgress()) ?? opts.levelIds[0]!;
}

function unlockCheckedLevel(opts: DojoLevelSyncOptions, id: string | undefined): string | null {
  if (!id || !opts.hasLevel(id)) return null;
  const index = opts.levelIds.indexOf(id);
  if (!isDojoLevelUnlocked(opts.levelIds, index, opts.readProgress())) return null;
  return id;
}

/** Resolve the playable level from dialog state or URL hash, then first incomplete. */
function resolveDojoLevelFromHash(opts: DojoLevelSyncOptions, runtime: AppRuntime): string {
  const dialog = getDojoDialogState(runtime);
  if (dialog.open && dialog.mode === 'game' && dialog.gameId === opts.gameId) {
    return unlockCheckedLevel(opts, dialog.levelId) ?? fallbackLevel(opts);
  }
  if (typeof location === 'undefined') return fallbackLevel(opts);
  const parsed = parseDojoHash(location.hash, location.pathname);
  if (parsed?.gameId && parsed.gameId !== opts.gameId) return fallbackLevel(opts);
  return unlockCheckedLevel(opts, parsed?.levelId) ?? fallbackLevel(opts);
}

/**
 * Keeps dojo `levelId` in sync with the dialog store and/or URL hash
 * (Back/Forward, deep links) and gates `selectLevel` behind unlock checks.
 */
export function useDojoLevelSync(opts: DojoLevelSyncOptions): {
  levelId: string;
  selectLevel: (id: string) => void;
} {
  const runtime = useAppRuntime();
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const pendingUserLevelRef = useRef<string | null>(null);

  const [levelId, setLevelId] = useState(() => resolveDojoLevelFromHash(opts, runtime));

  useEffect(() => {
    const sync = () => {
      const current = optsRef.current;
      const next = resolveDojoLevelFromHash(current, runtime);
      setLevelId((prev) => (prev === next ? prev : next));
      if (isDojoDialogGameSession(current.gameId, runtime)) {
        const dialog = getDojoDialogState(runtime);
        if (dialog.levelId !== next) setDojoDialogLevel(next, runtime);
        if (typeof location !== 'undefined') {
          const parsed = parseDojoHash(location.hash, location.pathname);
          const userSelected = pendingUserLevelRef.current === next;
          if (parsed?.gameId === current.gameId && parsed.levelId !== next) {
            if (userSelected) pendingUserLevelRef.current = null;
            writeDojoHash({ gameId: current.gameId, levelId: next }, { replace: !userSelected });
          } else if (userSelected) {
            pendingUserLevelRef.current = null;
          }
        }
        return;
      }
      if (typeof location === 'undefined') return;
      const parsed = parseDojoHash(location.hash, location.pathname);
      if (parsed?.gameId === current.gameId && parsed.levelId !== next) {
        writeDojoHash({ gameId: current.gameId, levelId: next }, { replace: true });
      }
    };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    const unsubscribeUrl = subscribeAppUrl(sync);
    const unsubscribeDialog = subscribeDojoDialog(sync, runtime);
    sync();
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
      unsubscribeUrl();
      unsubscribeDialog();
    };
  }, [opts.gameId, runtime]);

  const selectLevel = useCallback(
    (id: string) => {
      const current = optsRef.current;
      if (!current.hasLevel(id)) return;
      const index = current.levelIds.indexOf(id);
      if (!isDojoLevelUnlocked(current.levelIds, index, current.readProgress())) return;
      setLevelId(id);
      if (isDojoDialogGameSession(current.gameId, runtime)) {
        pendingUserLevelRef.current = id;
        const dialog = getDojoDialogState(runtime);
        if (dialog.levelId !== id) {
          setDojoDialogLevel(id, runtime);
        } else if (typeof location !== 'undefined') {
          const parsed = parseDojoHash(location.hash, location.pathname);
          if (parsed?.gameId === current.gameId && parsed.levelId !== id) {
            writeDojoHash({ gameId: current.gameId, levelId: id });
          }
          pendingUserLevelRef.current = null;
        }
        return;
      }
      writeDojoHash({ gameId: current.gameId, levelId: id });
    },
    [runtime],
  );

  return { levelId, selectLevel };
}
