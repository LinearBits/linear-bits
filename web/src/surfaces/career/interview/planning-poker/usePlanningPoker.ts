/**
 * Planning Poker orchestration.
 *
 * The host owns `PokerState` and publishes it as the room's shared state
 * (nested under `RoomState.poker`; `RoomState.tool = 'planning-poker'` marks the
 * room as a tools room). Voting is host-authoritative and uses the commit-reveal
 * scheme in `pokerProtocol.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGameRoom } from '@/surfaces/collaboration/realtime';
import { peerColor } from './peerColor';
import { playCue } from './chrome';
import { deckCards, deckIsNumeric } from './decks';
import {
  activeStory as selectActiveStory,
  computeStats,
  initialPokerState,
  isPokerState,
  localizePokerClock,
  resetRound,
  reveal,
  sessionProgress,
  setRevealAt,
  setVotedIds,
  stampServerClock,
  type PokerState,
  type VoteConfidence,
  type VoteMetadata,
} from './logic';
import { usePokerFrames, type PokerFrameSender } from './pokerProtocol';
import {
  COLLECT_TIMEOUT_MS,
  LOCAL_SELF_ID,
  REVEAL_COUNTDOWN_MS,
  REVEAL_RESYNC_GRACE_MS,
  TO_HOST,
  type PlanningPokerVM,
  type PokerParticipant,
  type PokerRoomState,
} from './pokerTypes';
import { handleIncomingPokerFrame } from './pokerFrameHandler';
import { usePokerHostActions } from './usePokerHostActions';
import { usePokerSoloResetEffects, usePokerSoloState } from './usePokerSoloState';

export { REVEAL_COUNTDOWN_MS, type PlanningPokerVM, type PokerParticipant } from './pokerTypes';

export function usePlanningPoker(): PlanningPokerVM {
  const {
    sharedState,
    publishState,
    role,
    isSpectator: roomIsSpectator,
    players: roomPlayers,
    spectators,
    self,
    room,
    connected,
    subscribeState,
    serverClockOffset,
  } = useGameRoom();
  const locale = 'en';

  const solo = self === null;
  const isHost = solo || role === 'host';
  const isSpectator = solo ? false : roomIsSpectator;
  const selfId = solo ? LOCAL_SELF_ID : self.id;

  const {
    owner,
    soloOwnerRef,
    localPoker,
    setLocalPokerState,
    setLocalPoker,
    localName,
    setLocalName,
    players,
  } = usePokerSoloState({ solo, roomPlayers });

  const ss = sharedState as PokerRoomState | null;
  const roomPoker = !solo && isPokerState(ss?.poker) ? ss!.poker : null;

  const hostOwns = useRef(false);
  if (!isHost) hostOwns.current = false;

  const ownsRoomClock = role === 'host' && hostOwns.current;
  const localizedRoomPoker = useMemo(
    () =>
      roomPoker && !ownsRoomClock ? localizePokerClock(roomPoker, serverClockOffset()) : roomPoker,
    [roomPoker, ownsRoomClock, serverClockOffset],
  );
  const shared: PokerState = solo ? localPoker : (localizedRoomPoker ?? initialPokerState());

  const stateRef = useRef<PokerState>(solo || isPokerState(ss?.poker) ? shared : localPoker);

  const committed = useRef(new Set<string>());
  const collected = useRef(new Map<string, string>());
  const collectedMetadata = useRef(new Map<string, VoteMetadata>());
  const collecting = useRef(false);
  const collectTimer = useRef<number | null>(null);
  const revealTimer = useRef<number | null>(null);
  const clearRevealTimer = useCallback(() => {
    if (revealTimer.current != null) {
      window.clearTimeout(revealTimer.current);
      revealTimer.current = null;
    }
  }, []);

  usePokerSoloResetEffects({
    owner,
    solo,
    soloOwnerRef,
    stateRef,
    hostOwns,
    committed,
    collected,
    collectedMetadata,
    collecting,
    collectTimer,
    setLocalPokerState,
    setLocalPoker,
    setLocalName,
    clearRevealTimer,
  });

  if (!isHost) stateRef.current = shared;
  else if (!solo && !hostOwns.current && localizedRoomPoker) stateRef.current = localizedRoomPoker;

  const latestShared = useRef<unknown>(sharedState);
  latestShared.current = sharedState;
  useEffect(
    () =>
      subscribeState((next) => {
        latestShared.current = next;
      }),
    [subscribeState],
  );
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;
  const isSpectatorRef = useRef(isSpectator);
  isSpectatorRef.current = isSpectator;

  const seated = useMemo(() => new Set(players.map((p) => p.id)), [players]);
  const seatedRef = useRef(seated);
  seatedRef.current = seated;
  const hostIdRef = useRef<string | null>(null);
  hostIdRef.current = players.find((p) => p.role === 'host')?.id ?? null;

  const [myVote, setMyVote] = useState<string | null>(null);
  const myVoteRef = useRef<string | null>(null);
  myVoteRef.current = myVote;

  const [myConfidence, setMyConfidence] = useState<VoteConfidence>('high');
  const myConfidenceRef = useRef<VoteConfidence>('high');
  myConfidenceRef.current = myConfidence;

  const [myNote, setMyNote] = useState<string>('');
  const myNoteRef = useRef<string>('');
  myNoteRef.current = myNote;

  const [nudgeToast, setNudgeToast] = useState<string | null>(null);
  const nudgeToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const kept = selfId ? (stateRef.current.votes[selfId] ?? null) : null;
    const keptNote = kept && selfId ? (stateRef.current.voteMetadata?.[selfId]?.note ?? '') : '';
    setMyVote(kept);
    myVoteRef.current = kept;
    setMyNote(keptNote);
    myNoteRef.current = keptNote;
  }, [shared.round, solo, selfId, owner]);
  useEffect(() => {
    if (shared.phase === 'revealed' && selfId) {
      setMyVote(shared.votes[selfId] ?? null);
    }
  }, [shared.phase, shared.votes, selfId]);

  const soloRef = useRef(solo);
  soloRef.current = solo;

  const publishPoker = useCallback(
    (next: PokerState) => {
      if (soloRef.current) {
        setLocalPoker(next);
        return;
      }
      const base =
        latestShared.current && typeof latestShared.current === 'object'
          ? (latestShared.current as object)
          : {};
      publishState({ ...base, tool: 'planning-poker', locale, poker: next });
    },
    [publishState, locale, setLocalPoker],
  );

  const commit = useCallback(
    (proposed: PokerState) => {
      const prev = stateRef.current;
      if (proposed === prev) return;
      const next = soloRef.current
        ? proposed
        : stampServerClock(proposed, prev, serverClockOffset());
      if (next.round !== prev.round) {
        committed.current.clear();
        collected.current.clear();
        collecting.current = false;
        if (collectTimer.current != null) {
          window.clearTimeout(collectTimer.current);
          collectTimer.current = null;
        }
        clearRevealTimer();
      }
      stateRef.current = next;
      hostOwns.current = true;
      publishPoker(next);
    },
    [publishPoker, clearRevealTimer, serverClockOffset],
  );

  const syncVotedIds = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'voting') return;
    const ids = [...committed.current].filter((id) => seatedRef.current.has(id));
    const same = ids.length === st.votedIds.length && ids.every((id) => st.votedIds.includes(id));
    return same ? st : setVotedIds(st, ids);
  }, []);

  const finishCollect = useCallback(() => {
    if (collectTimer.current != null) {
      window.clearTimeout(collectTimer.current);
      collectTimer.current = null;
    }
    collecting.current = false;
    const st = stateRef.current;
    if (st.phase === 'revealed') return;
    const tally: Record<string, string> = {};
    const metaTally: Record<string, VoteMetadata> = {};
    for (const [id, face] of collected.current) {
      if (seatedRef.current.has(id)) {
        tally[id] = face;
        const meta = collectedMetadata.current.get(id);
        if (meta) metaTally[id] = meta;
      }
    }
    for (const id of committed.current) {
      const kept = st.votes[id];
      if (tally[id] !== undefined || kept === undefined || !seatedRef.current.has(id)) continue;
      tally[id] = kept;
      const meta = st.voteMetadata?.[id];
      if (meta) metaTally[id] = meta;
    }
    collected.current = new Map();
    collectedMetadata.current = new Map();
    commit(reveal(st, tally, metaTally));
  }, [commit]);

  const tryFinishCollect = useCallback(() => {
    if (!collecting.current) return;
    const need = [...committed.current].filter((id) => seatedRef.current.has(id));
    if (need.every((id) => collected.current.has(id))) finishCollect();
  }, [finishCollect]);

  const sendRef = useRef<PokerFrameSender>(() => {});

  const startCollect = useCallback(() => {
    if (!isHostRef.current) return;
    const st = stateRef.current;
    if (st.phase !== 'voting' || collecting.current) return;
    if (st.revealAt == null) {
      commit(setRevealAt(st, Date.now() + COLLECT_TIMEOUT_MS));
    }
    collecting.current = true;
    collected.current = new Map();
    collectedMetadata.current = new Map();
    if (selfId && myVoteRef.current) {
      collected.current.set(selfId, myVoteRef.current);
      collectedMetadata.current.set(selfId, {
        confidence: myConfidenceRef.current,
        ...(myNoteRef.current ? { note: myNoteRef.current } : {}),
      });
    }
    sendRef.current({ __poker: 'collect', round: st.round });
    if (collectTimer.current != null) window.clearTimeout(collectTimer.current);
    collectTimer.current = window.setTimeout(finishCollect, COLLECT_TIMEOUT_MS);
    tryFinishCollect();
  }, [selfId, commit, finishCollect, tryFinishCollect]);

  const beginReveal = useCallback(() => {
    if (!isHostRef.current) return;
    const st = stateRef.current;
    if (st.phase !== 'voting' || collecting.current) return;
    if (st.revealAt != null) return;
    const hasVotes = [...committed.current].some((id) => seatedRef.current.has(id));
    if (st.revealFlair !== false && hasVotes) {
      commit(setRevealAt(st, Date.now() + REVEAL_COUNTDOWN_MS));
      clearRevealTimer();
      revealTimer.current = window.setTimeout(() => startCollect(), REVEAL_COUNTDOWN_MS + 30);
    } else {
      startCollect();
    }
  }, [commit, startCollect, clearRevealTimer]);

  const doReveal = useCallback(() => {
    if (!isHostRef.current) return;
    if (stateRef.current.phase !== 'voting') return;
    beginReveal();
  }, [beginReveal]);

  const afterLockChange = useCallback(() => {
    const next = syncVotedIds();
    if (next) commit(next);
    const st = stateRef.current;
    if (
      st.autoReveal &&
      !collecting.current &&
      st.phase === 'voting' &&
      st.revealAt == null &&
      seatedRef.current.size > 0 &&
      [...seatedRef.current].every((id) => committed.current.has(id))
    ) {
      beginReveal();
    }
  }, [syncVotedIds, commit, beginReveal]);

  const sendFrame = usePokerFrames((frame, fromId) =>
    handleIncomingPokerFrame(frame, fromId, {
      selfId,
      isHostRef,
      stateRef,
      seatedRef,
      hostIdRef,
      committed,
      collected,
      collectedMetadata,
      collecting,
      collectTimer,
      sendRef,
      myVoteRef,
      myConfidenceRef,
      myNoteRef,
      nudgeToastTimerRef,
      setMyVote,
      setNudgeToast,
      afterLockChange,
      finishCollect,
      tryFinishCollect,
    }),
  );
  sendRef.current = sendFrame;

  useEffect(() => {
    if (solo || !isHost || !room || !connected || self === null) return;
    if (ss?.tool === 'planning-poker' && isPokerState(ss.poker)) return;
    commit(resetRound(stateRef.current));
  }, [solo, isHost, room, connected, self, commit, ss]);

  useEffect(() => {
    if (solo || !isHost) return;
    const st = stateRef.current;
    if (st.phase !== 'voting') return;
    if (myVoteRef.current && selfId) committed.current.add(selfId);
    sendRef.current({ __poker: 'resync', round: st.round });
    const ids = [...committed.current].filter((id) => seatedRef.current.has(id));
    const same = ids.length === st.votedIds.length && ids.every((id) => st.votedIds.includes(id));
    if (!same) commit(setVotedIds(st, ids));
  }, [solo, isHost, selfId, commit]);

  useEffect(() => {
    if (!isHost) return;
    for (const id of committed.current) {
      if (!seated.has(id)) committed.current.delete(id);
    }
    for (const id of collected.current.keys()) {
      if (!seated.has(id)) collected.current.delete(id);
    }
    afterLockChange();
    tryFinishCollect();
  }, [isHost, seated, afterLockChange, tryFinishCollect]);

  useEffect(() => {
    if (!isHost || shared.phase !== 'voting') return;
    const ends = shared.timerEndsAt;
    if (!ends) return;
    const ms = ends - Date.now();
    if (ms <= 0) {
      doReveal();
      return;
    }
    const id = window.setTimeout(() => doReveal(), ms + 30);
    return () => window.clearTimeout(id);
  }, [isHost, shared.timerEndsAt, shared.phase, doReveal]);

  useEffect(() => {
    if (!isHost || shared.phase !== 'voting') return;
    const at = shared.revealAt;
    if (!at) return;
    const ms = at - Date.now();
    const id = window.setTimeout(() => startCollect(), Math.max(ms + 30, REVEAL_RESYNC_GRACE_MS));
    return () => window.clearTimeout(id);
  }, [isHost, shared.revealAt, shared.phase, startCollect]);

  useEffect(
    () => () => {
      if (collectTimer.current != null) window.clearTimeout(collectTimer.current);
      if (revealTimer.current != null) window.clearTimeout(revealTimer.current);
      if (nudgeToastTimerRef.current != null) window.clearTimeout(nudgeToastTimerRef.current);
    },
    [],
  );

  const castVote = useCallback(
    (face: string, confidence?: VoteConfidence, note?: string) => {
      if (isSpectatorRef.current || !selfId) return;
      const st = stateRef.current;
      if (st.phase !== 'voting') return;
      if (st.revealAt != null && st.revealAt > Date.now()) return;
      if (!isHostRef.current && st.revealAt != null && myVoteRef.current != null) return;
      const faces = deckCards(st.deckId, st.customCards);
      if (!faces.includes(face)) return;

      setMyVote(face);
      myVoteRef.current = face;
      if (confidence) {
        setMyConfidence(confidence);
        myConfidenceRef.current = confidence;
      }
      if (note !== undefined) {
        setMyNote(note);
        myNoteRef.current = note;
      }

      playCue('lock');

      if (isHostRef.current) {
        const firstLock = !committed.current.has(selfId);
        if (firstLock) committed.current.add(selfId);
        if (collecting.current) {
          collected.current.set(selfId, face);
          collectedMetadata.current.set(selfId, {
            confidence: myConfidenceRef.current,
            ...(myNoteRef.current ? { note: myNoteRef.current } : {}),
          });
          if (firstLock) afterLockChange();
          tryFinishCollect();
        } else if (firstLock) {
          afterLockChange();
        }
      } else {
        sendRef.current({ __poker: 'lock', round: stateRef.current.round }, TO_HOST);
      }
    },
    [selfId, afterLockChange, tryFinishCollect],
  );

  const clearVote = useCallback(() => {
    if (isSpectatorRef.current || !selfId) return;
    const st = stateRef.current;
    if (st.phase !== 'voting') return;
    if (st.revealAt != null && st.revealAt > Date.now()) return;
    setMyVote(null);
    myVoteRef.current = null;
    playCue('pick');
    if (isHostRef.current) {
      if (committed.current.delete(selfId)) {
        collected.current.delete(selfId);
        collectedMetadata.current.delete(selfId);
        afterLockChange();
      }
    } else {
      sendRef.current({ __poker: 'unlock', round: stateRef.current.round }, TO_HOST);
    }
  }, [selfId, afterLockChange]);

  const hostActions = usePokerHostActions({
    isHostRef,
    stateRef,
    committed,
    sendRef,
    localName,
    nudgeToastTimerRef,
    setNudgeToast,
    commit,
    afterLockChange,
  });

  const votedIds = useMemo(() => {
    const s = new Set(shared.votedIds);
    if (myVote && selfId) s.add(selfId);
    return s;
  }, [shared.votedIds, myVote, selfId]);

  const toParticipant = useCallback(
    (p: { id: string; name: string; role: string | null }, watcher = false): PokerParticipant => {
      const meta = shared.voteMetadata?.[p.id];
      return {
        id: p.id,
        name: p.name || 'Player',
        color: peerColor(p.id),
        isSelf: p.id === selfId,
        isHost: p.role === 'host',
        voted: watcher ? false : votedIds.has(p.id),
        vote: !watcher && shared.phase === 'revealed' ? (shared.votes[p.id] ?? null) : null,
        ...(meta?.confidence ? { confidence: meta.confidence } : {}),
        ...(meta?.note ? { note: meta.note } : {}),
      };
    },
    [selfId, votedIds, shared.phase, shared.votes, shared.voteMetadata],
  );

  const participants = useMemo(
    () => players.map((p) => toParticipant(p)),
    [players, toParticipant],
  );
  const spectatorList = useMemo(
    () => spectators.map((p) => toParticipant(p, true)),
    [spectators, toParticipant],
  );

  const stats = useMemo(
    () =>
      shared.phase === 'revealed'
        ? computeStats(shared.votes, shared.deckId, shared.customCards, seated, shared.voteMetadata)
        : null,
    [shared.phase, shared.votes, shared.deckId, shared.customCards, seated, shared.voteMetadata],
  );

  const cards = useMemo(
    () => deckCards(shared.deckId, shared.customCards),
    [shared.deckId, shared.customCards],
  );
  const numericDeck = deckIsNumeric(shared.deckId, shared.customCards);
  const votedCount = players.filter((p) => votedIds.has(p.id)).length;
  const seatedCount = players.length;

  return {
    ready: true,
    isHost,
    isSpectator,
    solo,
    selfId,
    deckId: shared.deckId,
    cards,
    customCards: shared.customCards,
    numericDeck,
    stories: shared.stories,
    activeStory: selectActiveStory(shared),
    progress: sessionProgress(shared),
    phase: shared.phase,
    round: shared.round,
    myVote,
    myConfidence,
    setMyConfidence,
    myNote,
    setMyNote,
    nudgeToast,
    votedCount,
    seatedCount,
    participants,
    spectators: spectatorList,
    stats,
    timerEndsAt: shared.timerEndsAt ?? null,
    timerDurationMs: shared.timerDurationMs ?? null,
    autoReveal: shared.autoReveal,
    revealAt: shared.revealAt ?? null,
    countingDown: shared.phase === 'voting' && shared.revealAt != null,
    revealFlair: shared.revealFlair !== false,
    castVote,
    clearVote,
    reveal: doReveal,
    ...hostActions,
  };
}
