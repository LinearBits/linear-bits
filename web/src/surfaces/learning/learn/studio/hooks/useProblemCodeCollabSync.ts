import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  useCanvasCollabOptional,
  useCanvasSubDocsOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { EditorPayload } from '@/surfaces/collaboration/collab/protocol/subdocProtocol';

const noopSubscribe = () => () => {};
const getNullPayload = (): EditorPayload | undefined => undefined;

/**
 * Continuous live code synchronization for Problem Studio (`CodeStudio`) while
 * a collaboration session is active. Preserves pure solo behavior outside a room.
 */
export function useProblemCodeCollabSync({
  itemId,
  language,
  draft,
  enabled,
  onRemoteDraft,
}: {
  itemId: string;
  language: string;
  draft: string;
  enabled: boolean;
  onRemoteDraft: (next: string) => void;
}) {
  const collab = useCanvasCollabOptional();
  const subDocs = useCanvasSubDocsOptional();
  const isCollaborating = Boolean(collab?.isCollaborating);
  const active = Boolean(enabled && isCollaborating && subDocs && itemId);
  const readOnly = Boolean(
    collab?.role === 'spectator' || collab?.session?.interviewRuntime?.locked,
  );
  const nodeId = `problem-code:${itemId}`;

  const subscribe = subDocs && active ? subDocs.subscribeSubDocs : noopSubscribe;
  const getSnapshot = useCallback((): EditorPayload | undefined => {
    if (!active || !subDocs) return undefined;
    const entry = subDocs.getSubDocs()[nodeId];
    if (!entry || entry.kind !== 'collab-code') return undefined;
    return entry.payload as EditorPayload;
  }, [active, subDocs, nodeId]);

  const remotePayload = useSyncExternalStore(subscribe, getSnapshot, getNullPayload);

  const lastLocalRef = useRef(draft);
  const seededRoomRef = useRef<string | null>(null);
  const onRemoteRef = useRef(onRemoteDraft);
  onRemoteRef.current = onRemoteDraft;

  // Apply remote code changes when a collaborator types in the same problem.
  useEffect(() => {
    if (!active || !remotePayload || typeof remotePayload.text !== 'string') return;
    if (remotePayload.text === lastLocalRef.current) return;
    lastLocalRef.current = remotePayload.text;
    onRemoteRef.current(remotePayload.text);
  }, [active, remotePayload]);

  // Seed initial host/local non-empty draft once when entering a room if empty remotely.
  useEffect(() => {
    if (!active || !subDocs || readOnly || !collab?.room) return;
    if (seededRoomRef.current === `${collab.room}:${nodeId}`) return;
    if (remotePayload !== undefined) {
      seededRoomRef.current = `${collab.room}:${nodeId}`;
      return;
    }
    if (draft.trim().length > 0 && collab.isHost) {
      seededRoomRef.current = `${collab.room}:${nodeId}`;
      lastLocalRef.current = draft;
      subDocs.updateSubDocPayload(nodeId, 'collab-code', () => ({
        language,
        text: draft,
      }));
    }
  }, [
    active,
    subDocs,
    readOnly,
    collab?.room,
    collab?.isHost,
    nodeId,
    remotePayload,
    draft,
    language,
  ]);

  // Push local keystrokes into the room's shared Yjs subdoc map.
  const broadcastDraft = useCallback(
    (nextDraft: string) => {
      lastLocalRef.current = nextDraft;
      if (!active || !subDocs || readOnly) return;
      subDocs.updateSubDocPayload(nodeId, 'collab-code', (prev) => ({
        language:
          prev && 'language' in prev && typeof prev.language === 'string' && prev.language
            ? prev.language
            : language,
        text: nextDraft,
      }));
    },
    [active, subDocs, readOnly, nodeId, language],
  );

  return {
    isCollaborating: active,
    readOnly,
    broadcastDraft,
  };
}
