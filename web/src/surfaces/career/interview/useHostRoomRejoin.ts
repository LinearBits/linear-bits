import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getInterviewSession,
  type BoardPurpose,
  type InterviewSummary,
} from '@/platform/api/interviewApi';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { LIVE_QUERY } from '@/platform/api/query/liveQuery';
import { readHostInterviewSession } from '@/surfaces/collaboration/collab/state/hostSessionStore';
import { findActiveHostedInterview } from '@/hooks/interviewSession';

export type GuestGatePhase =
  'inactive' | 'loading' | 'name' | 'waiting' | 'closed' | 'denied' | 'error';

export interface HostRejoinApi {
  joinSession: (room: string) => void;
  resumeInterviewSession: (row: InterviewSummary) => void;
  setSessionIdentity: (identity: { guestToken?: string }) => void;
  setPhase: (phase: GuestGatePhase) => void;
  setPurpose: (purpose: BoardPurpose) => void;
}

/**
 * One host join per room. A later `closed` — including the seat being taken by
 * a newer tab — must not open another socket: that socket evicts the newer
 * one, which joins again, and the board reloads on every swap.
 *
 * The guard is dropped only when this attempt is cancelled before it opens a
 * socket (auth still settling, strict mode). After the socket is open the room
 * stays claimed for this mount.
 */
export function useHostRoomRejoin(input: {
  enabled: boolean;
  linkRoom: string | null;
  isCollaborating: boolean;
  status: string;
  seatReplaced: boolean;
  authLoading: boolean;
  attempt: number;
  api: HostRejoinApi;
}): void {
  const { enabled, linkRoom, isCollaborating, status, seatReplaced, authLoading, attempt, api } =
    input;
  const runtime = useAppRuntime();
  const openedRoomRef = useRef<string | null>(null);
  const replacedRef = useRef(seatReplaced);
  replacedRef.current = seatReplaced;
  const apiRef = useRef(api);
  apiRef.current = api;
  const canCheck = Boolean(
    enabled &&
    linkRoom &&
    !isCollaborating &&
    !authLoading &&
    !seatReplaced &&
    (status === 'idle' || status === 'closed') &&
    openedRoomRef.current !== linkRoom,
  );
  const hasStoredHost = Boolean(linkRoom && readHostInterviewSession(linkRoom)?.sessionId);
  const lookupQuery = useQuery(
    {
      queryKey: ['account', 'host-room-rejoin', linkRoom, attempt],
      enabled: canCheck && !hasStoredHost,
      ...LIVE_QUERY,
      queryFn: async () => {
        const row = await findActiveHostedInterview(linkRoom!);
        if (!row) return { kind: 'direct' as const };
        const result = await getInterviewSession(row.id);
        if (!result.ok || !result.data) throw new Error('Could not load this interview.');
        return { kind: 'session' as const, row, saved: result.data };
      },
    },
    runtime.queryClient,
  );

  const checkingRef = useRef(false);
  useEffect(() => {
    if (!canCheck || !linkRoom) {
      if (checkingRef.current) apiRef.current.setPhase('inactive');
      checkingRef.current = false;
      return;
    }
    checkingRef.current = false;
    if (hasStoredHost) {
      openedRoomRef.current = linkRoom;
      apiRef.current.joinSession(linkRoom);
      return;
    }
    const { joinSession, resumeInterviewSession, setSessionIdentity, setPhase, setPurpose } =
      apiRef.current;
    if (lookupQuery.isFetching) {
      checkingRef.current = true;
      setPhase('loading');
      return;
    }
    if (lookupQuery.isError) {
      if (!replacedRef.current) setPhase('error');
      return;
    }
    if (!lookupQuery.data) return;
    if (replacedRef.current) {
      setPhase('inactive');
      return;
    }
    if (lookupQuery.data.kind === 'direct') {
      setPhase('inactive');
      openedRoomRef.current = linkRoom;
      joinSession(linkRoom);
      return;
    }
    const { row, saved } = lookupQuery.data;
    setPurpose(saved.purpose === 'study' ? 'study' : 'interview');
    const savedRoom = saved.roomCode;
    if (
      !savedRoom ||
      saved.status !== 'active' ||
      savedRoom.toUpperCase() !== linkRoom.toUpperCase()
    ) {
      setPhase('closed');
      return;
    }
    setPhase('inactive');
    openedRoomRef.current = linkRoom;
    resumeInterviewSession({
      ...row,
      roomCode: savedRoom,
      ...(saved.purpose ? { purpose: saved.purpose } : {}),
    });
    setSessionIdentity({ guestToken: saved.guestToken });
  }, [
    canCheck,
    hasStoredHost,
    linkRoom,
    lookupQuery.data,
    lookupQuery.dataUpdatedAt,
    lookupQuery.isError,
    lookupQuery.isFetching,
  ]);
}
