import { useEffect, useMemo, type CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { getDojoGame } from '@/content/dojo/dojoRegistry';
import { useDojoDialogSelector } from '@/store/dojo/dojoDialogStore';

/** Problem-specific display identity when many Dojos share one renderer. */
export interface DojoFrameIdentity {
  title: string;
  concept?: string | undefined;
  c1: string;
  c2: string;
  icon?: LucideIcon | undefined;
}

/**
 * The name and colours a game page wears. A per-problem instance of a game is
 * not in the catalog registry, so its name is the one the dialog was opened
 * with: the problem's own.
 */
export function useDojoFrameIdentity(gameId: string, identity?: DojoFrameIdentity) {
  const dialogOpen = useDojoDialogSelector((dialog) => dialog.open);
  const dialogIdentity = useDojoDialogSelector((dialog) => dialog.identity);
  const game = getDojoGame(gameId);
  const resolved = useMemo(
    () =>
      identity ??
      (!game && dialogIdentity?.title
        ? {
            title: dialogIdentity.title,
            ...(dialogIdentity.concept ? { concept: dialogIdentity.concept } : {}),
            c1: dialogIdentity.c1 ?? '#0ea5e9',
            c2: dialogIdentity.c2 ?? '#7c3aed',
          }
        : undefined),
    [identity, game, dialogIdentity],
  );
  return {
    dialogOpen,
    resolved,
    title: resolved?.title ?? game?.title ?? 'Algorithm Dojo',
    c1: resolved?.c1 ?? game?.c1,
    c2: resolved?.c2 ?? game?.c2,
  };
}

/** The game's two colours as the accent tokens its frame and boards read. */
export function dojoFrameToneStyle(
  c1: string | undefined,
  c2: string | undefined,
): CSSProperties | undefined {
  if (!c1 || !c2) return undefined;
  return {
    '--dojo-c1': c1,
    '--dojo-c2': c2,
    '--accent': c1,
    '--accent-contrast': '#fff',
    '--dojo-on-accent': '#fff',
    '--accent-bg': `color-mix(in srgb, ${c1} 16%, transparent)`,
    '--accentbg': `color-mix(in srgb, ${c1} 16%, transparent)`,
    '--ring': c1,
    '--edge-active': c1,
  } as CSSProperties;
}

/** Names the tab after the level on screen while the dialog is open. */
export function useDojoDocumentTitle(dialogOpen: boolean, documentTitle: string) {
  useEffect(() => {
    if (!dialogOpen) return;
    const restoredTitle = document.title;
    document.title = documentTitle;
    return () => {
      if (document.title === documentTitle) document.title = restoredTitle;
    };
  }, [dialogOpen, documentTitle]);
}
