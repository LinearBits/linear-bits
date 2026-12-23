import { useEffect } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { readCurrentPage, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { parseDojoHash } from '@/lib/navigation/dojoRoute';
import {
  closeOverlay,
  openOverlay,
  readOverlayParam,
  updateOverlay,
} from '@/lib/navigation/overlayRoute';
import { closeDojo, getDojoDialogState, openDojo, subscribeDojoDialog } from './dojoDialogStore';

/** The hub routes its games in the hash (`#g/{game}/{level}`); `?game=` is every other page's. */
function onDojoHub(): boolean {
  return readCurrentPage() === 'dojo';
}

/** Address bar → dialog: boot with `?game=`, Back over the dialog, Forward onto it. */
function syncDojoDialogFromUrl(runtime: AppRuntime): void {
  if (typeof location === 'undefined') return;
  const dialog = getDojoDialogState(runtime);
  if (onDojoHub()) {
    // Carried in from another page: the hub's hash is the only game route here.
    if (readOverlayParam('game')) {
      updateOverlay({ game: null, level: null });
      return;
    }
    const hashGameId = parseDojoHash(location.hash)?.gameId;
    if (dialog.open && dialog.gameId !== hashGameId) closeDojo(runtime);
    return;
  }
  const gameId = readOverlayParam('game');
  if (gameId) {
    const levelId = readOverlayParam('level');
    if (dialog.open && dialog.gameId === gameId && (dialog.levelId ?? null) === levelId) return;
    const identity = dialog.gameId === gameId ? dialog.identity : undefined;
    openDojo(
      { gameId, ...(levelId ? { levelId } : {}), ...(identity ? { identity } : {}) },
      runtime,
    );
    return;
  }
  if (dialog.open) closeDojo(runtime);
}

/** Dialog → address bar: opening pushes `?game=`, levels replace `&level=`, closing pops. */
function syncUrlFromDojoDialog(runtime: AppRuntime): void {
  if (typeof location === 'undefined' || onDojoHub()) return;
  const dialog = getDojoDialogState(runtime);
  const urlGame = readOverlayParam('game');
  if (!dialog.open || dialog.mode !== 'game' || !dialog.gameId) {
    if (urlGame) closeOverlay('game');
    return;
  }
  const level = dialog.levelId ?? null;
  if (urlGame === dialog.gameId) {
    if (readOverlayParam('level') !== level) updateOverlay({ level });
    return;
  }
  openOverlay('game', dialog.gameId, { level });
}

/**
 * Keeps the off-hub Game Dojo dialog in the URL so a refresh reopens the game
 * at its level. Mounted with the app chrome, ahead of the lazily loaded host.
 */
export function useDojoDialogUrlSync(): void {
  const runtime = useAppRuntime();
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUrl = () => syncDojoDialogFromUrl(runtime);
    const onDialog = () => syncUrlFromDojoDialog(runtime);
    window.addEventListener('popstate', onUrl);
    const unsubscribeUrl = subscribeAppUrl(onUrl);
    const unsubscribeDialog = subscribeDojoDialog(onDialog, runtime);
    onUrl();
    return () => {
      window.removeEventListener('popstate', onUrl);
      unsubscribeUrl();
      unsubscribeDialog();
    };
  }, [runtime]);
}
