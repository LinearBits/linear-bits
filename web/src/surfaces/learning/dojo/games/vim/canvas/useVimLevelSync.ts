import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { parseVimHash, subscribeAppUrl, writeVimHash } from '@/lib/navigation';
import {
  getDojoDialogState,
  isDojoDialogGameSession,
  setDojoDialogLevel,
  subscribeDojoDialog,
} from '@/store/dojo/dojoDialogStore';
import {
  firstIncompleteLevelId,
  isLevelUnlocked,
  readVimProgress,
  type VimProgress,
} from '@/store/vim/vimProgress';

export interface VimLevelSyncOptions {
  levelIds: readonly string[];
  hasLevel: (id: string) => boolean;
  readProgress?: () => VimProgress;
}

const VIM_GAME_ID = 'vim';

/** Resolve the playable Vim level from dialog state or the URL hash. */
function resolveVimLevelFromHash(opts: VimLevelSyncOptions, runtime: AppRuntime): string {
  const read = opts.readProgress ?? readVimProgress;
  const fallback = () => firstIncompleteLevelId(opts.levelIds, read()) ?? opts.levelIds[0]!;
  const dialog = getDojoDialogState(runtime);
  if (dialog.open && dialog.mode === 'game' && dialog.gameId === VIM_GAME_ID) {
    const id = dialog.levelId;
    if (!id || !opts.hasLevel(id)) return fallback();
    const index = opts.levelIds.indexOf(id);
    return isLevelUnlocked(opts.levelIds, index, read()) ? id : fallback();
  }
  if (typeof location === 'undefined') return fallback();
  const parsed = parseVimHash(location.hash, location.pathname);
  const id = parsed?.levelId;
  if (!id || !opts.hasLevel(id)) return fallback();
  const index = opts.levelIds.indexOf(id);
  if (!isLevelUnlocked(opts.levelIds, index, read())) return fallback();
  return id;
}

/**
 * Keeps Vim `levelId` in sync with the dialog store and/or URL hash and gates
 * `selectLevel` behind unlock checks.
 */
export function useVimLevelSync(opts: VimLevelSyncOptions): {
  levelId: string;
  selectLevel: (id: string) => void;
} {
  const runtime = useAppRuntime();
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const [levelId, setLevelId] = useState(() => resolveVimLevelFromHash(opts, runtime));

  useEffect(() => {
    const sync = () => {
      const current = optsRef.current;
      const next = resolveVimLevelFromHash(current, runtime);
      setLevelId((prev) => (prev === next ? prev : next));
      if (isDojoDialogGameSession(VIM_GAME_ID, runtime)) {
        const dialog = getDojoDialogState(runtime);
        if (dialog.levelId !== next) setDojoDialogLevel(next, runtime);
        return;
      }
      if (typeof location === 'undefined') return;
      const parsed = parseVimHash(location.hash, location.pathname);
      if (parsed && parsed.levelId !== next) {
        writeVimHash({ levelId: next }, { replace: true });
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
  }, [runtime]);

  const selectLevel = useCallback(
    (id: string) => {
      const current = optsRef.current;
      if (!current.hasLevel(id)) return;
      const read = current.readProgress ?? readVimProgress;
      const index = current.levelIds.indexOf(id);
      if (!isLevelUnlocked(current.levelIds, index, read())) return;
      setLevelId(id);
      if (isDojoDialogGameSession(VIM_GAME_ID, runtime)) {
        setDojoDialogLevel(id, runtime);
        return;
      }
      writeVimHash({ levelId: id });
    },
    [runtime],
  );

  return { levelId, selectLevel };
}
