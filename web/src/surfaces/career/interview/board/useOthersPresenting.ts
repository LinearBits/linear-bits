import { useEffect, useMemo, useState } from 'react';
import type * as Y from 'yjs';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { boardSharePolicyOf } from './boardSharePolicy';
import {
  audienceMode,
  observeLive,
  presenterIds,
  readLive,
  type PresentLive,
} from './ideaBoardPresentLive';
import { useOptedOutShow } from './useBoardAudience';

/**
 * Whether this screen follows someone else's show, so the audience banner
 * (`IdeaBoardAudience`) leads: the follow banners step aside for it.
 */
export function useOthersPresenting(doc: Y.Doc | null): boolean {
  const collab = useCanvasCollabOptional();
  const selfId = collab?.self?.id ?? '';
  const guestsMayPresent = boardSharePolicyOf(collab?.session).guestAccess === 'edit';
  const playerKey = presenterIds(collab?.players ?? [], guestsMayPresent).join('\n');
  const optedOut = useOptedOutShow(doc);
  const [live, setLive] = useState<PresentLive | null>(() => readLive(doc));
  useEffect(() => {
    if (!doc) {
      setLive(null);
      return;
    }
    const refresh = () => setLive(readLive(doc));
    refresh();
    return observeLive(doc, refresh);
  }, [doc]);
  return useMemo(
    () =>
      audienceMode({
        live,
        selfId,
        roster: new Set(playerKey ? playerKey.split('\n') : []),
        presenting: false,
        optedOut,
      }) === 'follow',
    [live, selfId, playerKey, optedOut],
  );
}
