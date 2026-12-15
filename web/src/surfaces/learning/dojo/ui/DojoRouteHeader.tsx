import { useCallback } from 'react';
import { AppHeaderActions, useAppHeader } from '@/shell/AppHeaderContext';
import { AddToBoardButton } from '@/components/shared/surfaceSlots';
import { useOptionalDojoShell } from '@/store/dojo/dojoShell';
import { getDojoGame } from '@/content/dojo/dojoRegistry';
import { DOJO_HUB_TITLE } from '@/surfaces/learning/dojo/dojoHubCopy';
import type { DojoFrameIdentity } from './DojoLevelsSidebar';

/** App header only when not inside the dialog overlay (dialog has its own chrome). */
export function DojoRouteHeader({
  gameId,
  identity,
}: {
  gameId: string;
  identity?: DojoFrameIdentity | undefined;
}) {
  const shell = useOptionalDojoShell();
  const enterDojo = shell?.enterDojo;
  const game = getDojoGame(gameId);
  const onBack = useCallback(() => {
    enterDojo?.();
  }, [enterDojo]);
  useAppHeader({
    title: identity?.title ?? game?.title ?? 'Dojo',
    ...(enterDojo ? { onBack } : {}),
    backLabel: `Back to ${DOJO_HUB_TITLE}`,
    variant: 'compact',
  });
  return (
    <AppHeaderActions>
      <AddToBoardButton
        compact
        entity={{ kind: 'app', type: 'game', id: gameId, title: game?.title ?? identity?.title }}
      />
    </AppHeaderActions>
  );
}
