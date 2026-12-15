import { useMemo } from 'react';
import type { SessionMeta } from '@/lib/session';
import { useWorkspaceNavigation } from '@/store/workspace';
import { workspaceSessionMeta } from '@/lib/session';

import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
/**
 * Merges workspace navigation with optional collab room session metadata.
 * Use inside the canvas collab tree for interview/collab-aware session kind.
 */
export function useWorkspaceSession(): SessionMeta {
  const { mode, problemFocused } = useWorkspaceNavigation();
  const collab = useCanvasCollabOptional();
  return useMemo(
    () =>
      workspaceSessionMeta({
        mode,
        problemFocused,
        ...(collab?.session !== undefined ? { collabSession: collab.session } : {}),
      }),
    [mode, problemFocused, collab?.session],
  );
}
