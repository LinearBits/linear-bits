import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isCandidateRole } from '../protocol/subdocPermissions';
import type { Peer, Role } from '@/surfaces/collaboration/realtime';
import type { SessionMeta } from '@/lib/session';
import {
  CANDIDATE_ACTIVITY_TAG,
  type CandidateActivityKind,
  type HostCandidateActivity,
} from '../protocol/candidateActivityProtocol';

const ACTIVITY_COALESCE_MS = 1200;
const MAX_ACTIVITY_ENTRIES = 200;
const MAX_COALESCED_ACTIVITY_KEYS = 256;

let aseq = 0;
const aid = () => `a${Date.now().toString(36)}${(aseq++).toString(36)}`;

interface HostActivityOptions {
  isHost: boolean;
  isCollaborating: boolean;
  role: Role | null;
  /** Read at call time so a roster change does not recreate the append callbacks. */
  rosterRef: { current: { playerById: ReadonlyMap<string, Peer> } };
  sessionMetaRef: { current: SessionMeta };
  send: (op: Record<string, unknown>, opts?: { to?: 'host' }) => void;
}

/**
 * The host's interview timeline: the privacy-safe candidate activity signal
 * (kind and node id only, never content).
 */
export function useHostActivityState({
  isHost,
  isCollaborating,
  role,
  rosterRef,
  sessionMetaRef,
  send,
}: HostActivityOptions) {
  const [hostCandidateActivity, setHostCandidateActivity] = useState<HostCandidateActivity[]>([]);
  const lastCandidateActivity = useRef(new Map<string, number>());

  const resetHostActivity = useCallback(() => {
    setHostCandidateActivity([]);
    lastCandidateActivity.current.clear();
  }, []);

  useEffect(() => {
    if (!isCollaborating) resetHostActivity();
  }, [isCollaborating, resetHostActivity]);

  const appendCandidateActivity = useCallback(
    (fromId: string, kind: CandidateActivityKind, nodeId?: string) => {
      if (!isHost || !isCollaborating || sessionMetaRef.current.kind !== 'interview') return;
      const peer = rosterRef.current.playerById.get(fromId);
      if (!peer || !isCandidateRole(peer.role)) return;
      const entry: HostCandidateActivity = {
        id: aid(),
        peerId: fromId,
        peerName: peer.name?.trim() || 'Candidate',
        kind,
        at: Date.now(),
        ...(nodeId ? { nodeId } : {}),
      };
      setHostCandidateActivity((current) => [...current.slice(-(MAX_ACTIVITY_ENTRIES - 1)), entry]);
    },
    [isHost, isCollaborating, rosterRef, sessionMetaRef],
  );

  const broadcastCandidateActivity = useCallback(
    (kind: CandidateActivityKind, nodeId?: string) => {
      if (!isCollaborating || !isCandidateRole(role) || sessionMetaRef.current.kind !== 'interview')
        return;
      const key = `${kind}:${nodeId ?? ''}`;
      const now = Date.now();
      const recent = lastCandidateActivity.current;
      const last = recent.get(key);
      if (last !== undefined && now - last < ACTIVITY_COALESCE_MS) return;
      for (const [staleKey, at] of recent) {
        if (now - at >= ACTIVITY_COALESCE_MS) recent.delete(staleKey);
      }
      recent.set(key, now);
      while (recent.size > MAX_COALESCED_ACTIVITY_KEYS) {
        recent.delete(recent.keys().next().value!);
      }
      // Only the host's timeline reads these; other peers must not see them.
      send({ [CANDIDATE_ACTIVITY_TAG]: kind, ...(nodeId ? { nodeId } : {}) }, { to: 'host' });
    },
    [send, role, isCollaborating, sessionMetaRef],
  );

  // Memoized so the provider's context value stays referentially stable.
  return useMemo(
    () => ({
      hostCandidateActivity,
      appendCandidateActivity,
      broadcastCandidateActivity,
      resetHostActivity,
    }),
    [hostCandidateActivity, appendCandidateActivity, broadcastCandidateActivity, resetHostActivity],
  );
}
