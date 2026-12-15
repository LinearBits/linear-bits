/**
 * Planning Poker orchestration.
 *
 * The host owns `PokerState` and publishes it as the room's shared state
 * (nested under `RoomState.poker`; `RoomState.tool = 'planning-poker'` marks the
 * room as a tools room). Voting is host-authoritative and uses the commit-reveal
 * scheme in `pokerProtocol.ts`: during voting only *who* locked a vote is
 * published (`votedIds`) — values never touch the wire. On reveal the host
 * broadcasts `collect`, gathers each voter's `face`, folds them into
 * `PokerState.votes`, and flips to `revealed`. A host reload rebuilds its lost
 * lock set via `resync` so `votedIds` never claims voters it can't reveal.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGameRoom } from '@/surfaces/collaboration/realtime';
import { boardLocalOwner, ownedStorageKey, useBoardLocalOwner } from '../board/boardLocalOwner';
import { peerColor } from './peerColor';
import { readPlayerName, subscribePlayerName } from './playerName';
import { pokerStrings } from './strings';
import { playCue } from './chrome';
import { deckCards, deckIsNumeric, type PokerDeckId } from './decks';
import {
  activeStory as selectActiveStory,
  acceptEstimateAndAdvance,
  acceptRevealedEstimate,
  addStories,
  addStory,
  computeStats,
  duplicateStory,
  initialPokerState,
  isPokerState,
  localizePokerClock,
  MAX_STORIES,
  removeStory,
  renameStory,
  reorderStory,
  resetRound,
  reveal,
  revoteOutliers,
  sessionProgress,
  setActiveStory,
  setAutoReveal,
  setDeck,
  setEstimate,
  setRevealAt,
  setRevealFlair,
  setStoryNotes,
  setStoryPriority,
  setTimer,
  setVotedIds,
  stampServerClock,
  type PokerState,
  type PokerStats,
  type PokerStory,
  type PokerStoryPriority,
  type VoteConfidence,
  type VoteMetadata,
} from './logic';
import { usePokerFrames, type PokerFrameSender } from './pokerProtocol';

type PokerRoomState = { tool?: string; poker?: unknown };

const COLLECT_TIMEOUT_MS = 1200;
/** Voter → host frames never fan out to the room: a value must not reach a peer early. */
const TO_HOST = { to: 'host' } as const;
/** Length of the synchronized 3·2·1 reveal flourish. */
export const REVEAL_COUNTDOWN_MS = 2600;
/**
 * Floor for the reveal-recovery timer. A host that reloads in the last moments
 * of a countdown has an empty `committed` set until the `resync` round-trip
 * completes; firing the collect immediately would reveal an empty round and drop
 * the guests' in-flight votes. Waiting at least this long lets resync heal first.
 */
const REVEAL_RESYNC_GRACE_MS = 500;

export interface PokerParticipant {
  id: string;
  name: string;
  color: string;
  isSelf: boolean;
  isHost: boolean;
  voted: boolean;
  /** Revealed face — null while voting or if they didn't vote. */
  vote: string | null;
  /** Revealed confidence level. */
  confidence?: VoteConfidence | undefined;
  /** Revealed reasoning note. */
  note?: string | undefined;
}

export interface PlanningPokerVM {
  ready: boolean;
  isHost: boolean;
  isSpectator: boolean;
  /** No live room — the whole session runs locally until one starts. */
  solo: boolean;
  selfId: string | null;

  deckId: PokerDeckId;
  cards: string[];
  customCards: string[] | undefined;
  numericDeck: boolean;

  stories: PokerStory[];
  activeStory: PokerStory | null;
  progress: { done: number; total: number };

  phase: 'voting' | 'revealed';
  round: number;
  myVote: string | null;
  myConfidence: VoteConfidence;
  setMyConfidence: (confidence: VoteConfidence) => void;
  myNote: string;
  setMyNote: (note: string) => void;
  nudgeToast: string | null;
  votedCount: number;
  seatedCount: number;

  participants: PokerParticipant[];
  spectators: PokerParticipant[];

  stats: PokerStats | null;

  timerEndsAt: number | null;
  /** Length the running countdown started with; null for a timer from an older host. */
  timerDurationMs: number | null;
  autoReveal: boolean;
  /** Wall-clock ms the synchronized reveal lands; null when not counting down. */
  revealAt: number | null;
  /** Room is mid-flourish — hands are locked, reveal is imminent. */
  countingDown: boolean;
  /** Host preference: play the 3·2·1 flourish before revealing. */
  revealFlair: boolean;

  // ── Actions (guarded — no-ops when not permitted) ──
  castVote: (face: string, confidence?: VoteConfidence, note?: string) => void;
  clearVote: () => void;
  reveal: () => void;
  reset: () => void;
  nudgeRemaining: () => void;
  revoteOutliers: (outlierIds: string[]) => void;
  addStory: (title: string, priority?: PokerStoryPriority) => void;
  addStories: (titles: string[]) => void;
  removeStory: (id: string) => void;
  renameStory: (id: string, title: string) => void;
  setStoryNotes: (id: string, notes: string) => void;
  setStoryPriority: (id: string, priority?: PokerStoryPriority) => void;
  reorderStory: (id: string, direction: 'up' | 'down') => void;
  duplicateStory: (id: string) => void;
  selectStory: (id: string) => void;
  setEstimate: (id: string, estimate: string | null) => void;
  acceptEstimate: (value: string) => void;
  acceptAndNext: (value: string, nextStoryId: string) => void;
  setDeck: (deckId: PokerDeckId, customCards?: string[]) => void;
  startTimer: (seconds: number) => void;
  cancelTimer: () => void;
  setAutoReveal: (on: boolean) => void;
  setRevealFlair: (on: boolean) => void;
}

const LOCAL_SELF_ID = 'poker-local-self';
/** A guest's solo session; an account's is this key tagged with its id (`boardLocalOwner`). */
const SOLO_STORAGE_KEY = 'linear-pad:poker-solo';

function readStoredSoloState(): PokerState {
  try {
    const raw = localStorage.getItem(ownedStorageKey(SOLO_STORAGE_KEY));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    // A persisted reveal countdown / timer has no meaning after a reload — the
    // in-memory vote (myVote / committed) is gone, so honouring `revealAt` would
    // auto-reveal an empty round. Drop both so we resume in plain voting.
    if (isPokerState(parsed)) return { ...parsed, revealAt: null, timerEndsAt: null };
  } catch {
    // fall through to a fresh session
  }
  return initialPokerState();
}

export function usePlanningPoker(): PlanningPokerVM {
  const {
    sharedState,
    publishState,
    role,
    isSpectator: roomIsSpectator,
    players: roomPlayers,
    spectators,
    self,
    subscribeState,
    serverClockOffset,
  } = useGameRoom();
  const locale = 'en';

  // Solo mode: no seat in a live room (yet) — the session runs entirely locally
  // so the tool opens instantly, and seeds the room the moment one starts.
  const solo = self === null;
  const isHost = solo || role === 'host';
  const isSpectator = solo ? false : roomIsSpectator;
  const selfId = solo ? LOCAL_SELF_ID : self.id;

  // The solo session is saved in this browser per account (`boardLocalOwner`):
  // another account, or a guest after one, gets its own, never the last one's.
  useBoardLocalOwner();
  const owner = boardLocalOwner();
  const [localPoker, setLocalPokerState] = useState<PokerState>(readStoredSoloState);
  /** Whose solo session `localPoker` is. */
  const soloOwnerRef = useRef(owner);
  const setLocalPoker = useCallback((next: PokerState) => {
    setLocalPokerState(next);
    // A write that lands after the account changed is the last owner's: never
    // saved under the next one's key.
    if (soloOwnerRef.current !== boardLocalOwner()) return;
    try {
      localStorage.setItem(ownedStorageKey(SOLO_STORAGE_KEY), JSON.stringify(next));
    } catch {
      // persistence is best-effort
    }
  }, []);
  const [localName, setLocalName] = useState(() => readPlayerName());
  useEffect(() => subscribePlayerName(() => setLocalName(readPlayerName())), []);
  const players = useMemo(
    () =>
      solo
        ? [{ id: LOCAL_SELF_ID, name: localName || pokerStrings.you, role: 'host' }]
        : roomPlayers,
    [solo, localName, roomPlayers],
  );

  const ss = sharedState as PokerRoomState | null;
  const roomPoker = !solo && isPokerState(ss?.poker) ? ss!.poker : null;

  // Until the host commits something itself, the room's published state is the
  // authority — mirror it. Without this, a host that rejoins a session in
  // progress (reload, promotion) would clobber the live room with its stale
  // local snapshot on its first action.
  const hostOwns = useRef(false);
  // A host demoted in place (a relay blip let the hub promote someone else)
  // mirrors that host's room from here: promoted again later, it must read
  // the room's instants on its own clock until it commits, like any new host.
  if (!isHost) hostOwns.current = false;

  // Only a host that wrote the room's state reads its instants as they are. A
  // guest reads the host's timer and reveal instants on its own clock: the
  // host's wall clock is not this device's, so they come back through the
  // server-time copies the host publishes beside them. So does a guest just
  // promoted to host: until its first commit the instants are still the last
  // host's, and its auto-reveal fired early or late by the clock difference.
  const ownsRoomClock = role === 'host' && hostOwns.current;
  const localizedRoomPoker = useMemo(
    () =>
      roomPoker && !ownsRoomClock ? localizePokerClock(roomPoker, serverClockOffset()) : roomPoker,
    [roomPoker, ownsRoomClock, serverClockOffset],
  );
  const shared: PokerState = solo ? localPoker : (localizedRoomPoker ?? initialPokerState());

  // Host owns `stateRef`; guests mirror shared state into it each render. A
  // host that mounts into a room with no poker state yet (e.g. remounted
  // mid-handshake) recovers the persisted solo session rather than seeding
  // the room from an empty snapshot.
  const stateRef = useRef<PokerState>(solo || isPokerState(ss?.poker) ? shared : localPoker);

  // Host-private state: who has locked a vote this round, and — only during the
  // brief reveal "collect" — the gathered values. Never published verbatim.
  const committed = useRef(new Set<string>());
  const collected = useRef(new Map<string, string>());
  const collectedMetadata = useRef(new Map<string, VoteMetadata>());
  const collecting = useRef(false);
  const collectTimer = useRef<number | null>(null);
  // Fires the actual reveal once the 3·2·1 flourish lands.
  const revealTimer = useRef<number | null>(null);
  const clearRevealTimer = useCallback(() => {
    if (revealTimer.current != null) {
      window.clearTimeout(revealTimer.current);
      revealTimer.current = null;
    }
  }, []);

  // Dropping out of a live room adopts its last snapshot as the solo session
  // (fresh voting round, backlog kept): leaving a session never loses work,
  // and the next session seeds from exactly what's on screen. The collect
  // machinery is torn down here too — commit()'s round-change cleanup is
  // bypassed on this path, and a stray collect timer firing later would
  // reveal the fresh solo round as empty.
  // Another account (or a guest after one) took over this browser: the solo
  // session in memory was the last owner's. Load this owner's instead.
  if (soloOwnerRef.current !== owner) {
    soloOwnerRef.current = owner;
    const fresh = readStoredSoloState();
    setLocalPokerState(fresh);
    if (solo) {
      stateRef.current = fresh;
      hostOwns.current = false;
      committed.current.clear();
      collected.current.clear();
      collectedMetadata.current.clear();
      collecting.current = false;
      if (collectTimer.current != null) {
        window.clearTimeout(collectTimer.current);
        collectTimer.current = null;
      }
      clearRevealTimer();
    }
  }

  const wasSolo = useRef(solo);
  if (solo && !wasSolo.current) {
    const adopted = resetRound(stateRef.current);
    stateRef.current = adopted;
    setLocalPoker(adopted);
    setLocalName(readPlayerName());
    hostOwns.current = false;
    committed.current.clear();
    collected.current.clear();
    collectedMetadata.current.clear();
    collecting.current = false;
    if (collectTimer.current != null) {
      window.clearTimeout(collectTimer.current);
      collectTimer.current = null;
    }
    clearRevealTimer();
  }
  wasSolo.current = solo;

  if (!isHost) stateRef.current = shared;
  else if (!solo && !hostOwns.current && localizedRoomPoker) stateRef.current = localizedRoomPoker;

  // Latest shared envelope, kept fresh outside the render cycle (as the toolkit
  // store does): a poker commit that lands before React re-renders must not
  // publish a stale base over the toolkit tree another frame just changed.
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

  // A local selection only makes sense for the current round — or session: a
  // stale solo pick must not leak into a live room (or vice versa) when the
  // round numbers happen to collide. The one card that carries over is a vote
  // a "revote outliers" round kept in play: it is still this voter's pick, and
  // dropping it here meant the voter never answered the next collect.
  useEffect(() => {
    const kept = selfId ? (stateRef.current.votes[selfId] ?? null) : null;
    const keptNote = kept && selfId ? (stateRef.current.voteMetadata?.[selfId]?.note ?? '') : '';
    setMyVote(kept);
    myVoteRef.current = kept;
    setMyNote(keptNote);
    myNoteRef.current = keptNote;
  }, [shared.round, solo, selfId, owner]);
  // When the host reveals, reconcile the self highlight with the authoritative face.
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

  /** Host-only state commit. Advances the ref synchronously for burst safety. */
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

  /** Publish `votedIds` from the private lock set. */
  const syncVotedIds = useCallback(() => {
    const st = stateRef.current;
    if (st.phase !== 'voting') return;
    const ids = [...committed.current].filter((id) => seatedRef.current.has(id));
    const same = ids.length === st.votedIds.length && ids.every((id) => st.votedIds.includes(id));
    return same ? st : setVotedIds(st, ids);
  }, []);

  // ── Reveal (collect values, then publish) ──
  // ── Reveal (collect values, then publish) ──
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
    // A card kept by a revote round whose voter did not answer the collect (a
    // reload in between) is still that voter's estimate.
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
    // Nobody locked (e.g. the timer expired with no votes, or every voter
    // left): nothing will ever arrive, so finish now instead of waiting out
    // the collect timeout for the same empty reveal.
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

  /**
   * Reveal, optionally behind the synchronized 3·2·1 flourish. With votes on the
   * table and the flair enabled, arm `revealAt` so every client counts down in
   * lockstep; the actual collect fires when it lands. Otherwise reveal at once.
   */
  const beginReveal = useCallback(() => {
    if (!isHostRef.current) return;
    const st = stateRef.current;
    if (st.phase !== 'voting' || collecting.current) return;
    // Any armed `revealAt` means the reveal is already in flight — counting down,
    // or in the brief tail before `startCollect` fires. Never re-arm (that would
    // restart the flourish); the recovery effect owns firing the collect.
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

  /** Recompute + publish votedIds, then auto-reveal if everyone has locked. */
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

  // ── Relay frames: host folds locks/reveals; guests answer host broadcasts. ──
  const sendFrame = usePokerFrames((frame, fromId) => {
    const st = stateRef.current;
    if (frame.round !== st.round) return;
    if (isHostRef.current) {
      if (!seatedRef.current.has(fromId)) return;
      switch (frame.__poker) {
        case 'lock':
          if (!committed.current.has(fromId)) {
            committed.current.add(fromId);
            afterLockChange();
            // If someone locks *during* the reveal collect, they missed the
            // one-shot `collect`. Re-broadcast it (and re-arm the collect
            // window) so their value is included instead of dropped when the
            // original timeout fires first.
            if (collecting.current) {
              sendRef.current({ __poker: 'collect', round: st.round });
              if (collectTimer.current != null) window.clearTimeout(collectTimer.current);
              collectTimer.current = window.setTimeout(finishCollect, COLLECT_TIMEOUT_MS);
            }
          }
          break;
        case 'unlock':
          if (committed.current.delete(fromId)) {
            // A retraction mid-collect also withdraws the gathered value.
            collected.current.delete(fromId);
            collectedMetadata.current.delete(fromId);
            afterLockChange();
            tryFinishCollect();
          }
          break;
        case 'reveal': {
          if (!collecting.current) return;
          // Only fold faces that exist in the current deck — a hostile peer
          // must not be able to publish arbitrary strings to the whole room.
          const faces = deckCards(st.deckId, st.customCards);
          if (!faces.includes(frame.face)) return;
          collected.current.set(fromId, frame.face);
          if (frame.confidence || frame.note) {
            collectedMetadata.current.set(fromId, {
              ...(frame.confidence ? { confidence: frame.confidence } : {}),
              ...(frame.note ? { note: frame.note } : {}),
            });
          }
          tryFinishCollect();
          break;
        }
        // host originates resync/collect; ignore its own echoes
      }
    } else {
      // Only honour host-originated broadcasts (avoid peer spoofing a reveal).
      if (fromId !== hostIdRef.current) return;
      if (frame.__poker === 'resync') {
        if (myVoteRef.current) sendRef.current({ __poker: 'lock', round: st.round }, TO_HOST);
      } else if (frame.__poker === 'collect') {
        if (myVoteRef.current) {
          sendRef.current(
            {
              __poker: 'reveal',
              round: st.round,
              face: myVoteRef.current,
              confidence: myConfidenceRef.current,
              ...(myNoteRef.current ? { note: myNoteRef.current } : {}),
            },
            TO_HOST,
          );
        }
      } else if (frame.__poker === 'nudge') {
        if (!myVoteRef.current) {
          playCue('nudge');
          navigator.vibrate?.(25);
          const msg = frame.fromName
            ? `${frame.fromName} nudged the room to vote!`
            : 'Facilitator is waiting on your vote!';
          setNudgeToast(msg);
          if (nudgeToastTimerRef.current != null) window.clearTimeout(nudgeToastTimerRef.current);
          nudgeToastTimerRef.current = window.setTimeout(() => setNudgeToast(null), 3500);
        }
      } else if (frame.__poker === 'revote_outliers') {
        if (selfId && frame.outlierPeerIds.includes(selfId)) {
          setMyVote(null);
          myVoteRef.current = null;
          playCue('pick');
          setNudgeToast('Your estimate was an outlier — revote opened for team discussion!');
          if (nudgeToastTimerRef.current != null) window.clearTimeout(nudgeToastTimerRef.current);
          nudgeToastTimerRef.current = window.setTimeout(() => setNudgeToast(null), 4000);
        }
      }
    }
  });
  sendRef.current = sendFrame;

  // Establish the tools surface so guests + reloads see Planning Poker. A
  // solo-built session seeds the fresh room — backlog and deck carry over,
  // votes reset (peers couldn't have voted yet). Re-runs on every shared-state
  // change so a host reconnecting into a room whose state was cleared (e.g.
  // the server dropped it while the room sat empty) re-publishes the session
  // from its own snapshot instead of leaving the room stateless.
  useEffect(() => {
    if (solo || !isHost) return;
    if (ss?.tool === 'planning-poker' && isPokerState(ss.poker)) return;
    commit(resetRound(stateRef.current));
  }, [solo, isHost, commit, ss]);

  // On becoming host (incl. a reload that reclaims the seat, or a promotion
  // after the old host left), rebuild the lost lock set: our own standing vote
  // re-enters `committed` directly (the relay never echoes our old `lock`
  // back), and locked voters re-send `lock` in response to `resync`. Anything
  // in `votedIds` we can't back with a value is dropped first; guests then
  // re-populate their own entries via their `resync` replies.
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

  // Host prunes locks/values when a seated player leaves, then re-evaluates the
  // round: a departing non-voter can complete an auto-reveal, and a departing
  // voter can complete an in-flight collect — neither should wait on a timeout.
  useEffect(() => {
    if (!isHost) return;
    for (const id of committed.current) {
      if (!seated.has(id)) committed.current.delete(id);
    }
    for (const id of [...collected.current.keys()]) {
      if (!seated.has(id)) collected.current.delete(id);
    }
    afterLockChange();
    tryFinishCollect();
  }, [isHost, seated, afterLockChange, tryFinishCollect]);

  // Host reveals automatically when the shared countdown expires.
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

  // Host fires the collect when the reveal flourish lands. `beginReveal` arms a
  // direct timer for the common case; this recovers it after a host reload that
  // rejoins mid-countdown (the in-memory timer is gone but `revealAt` persists).
  useEffect(() => {
    if (!isHost || shared.phase !== 'voting') return;
    const at = shared.revealAt;
    if (!at) return;
    // In the common case `beginReveal`'s direct timer fires first and this is a
    // redundant no-op (idempotent via `collecting`). It only governs after a
    // host reload — where the grace floor gives `resync` time to rebuild votes.
    const ms = at - Date.now();
    const id = window.setTimeout(() => startCollect(), Math.max(ms + 30, REVEAL_RESYNC_GRACE_MS));
    return () => window.clearTimeout(id);
  }, [isHost, shared.revealAt, shared.phase, startCollect]);

  // Clear pending collect / reveal / toast timers on unmount.
  useEffect(
    () => () => {
      if (collectTimer.current != null) window.clearTimeout(collectTimer.current);
      if (revealTimer.current != null) window.clearTimeout(revealTimer.current);
      if (nudgeToastTimerRef.current != null) window.clearTimeout(nudgeToastTimerRef.current);
    },
    [],
  );

  // ── Actions ──
  const castVote = useCallback(
    (face: string, confidence?: VoteConfidence, note?: string) => {
      if (isSpectatorRef.current || !selfId) return;
      const st = stateRef.current;
      if (st.phase !== 'voting') return;
      if (st.revealAt != null && st.revealAt > Date.now()) return; // locked mid-flourish
      // Once the reveal's collect is under way a guest's card is already on its
      // way to the host; a re-pick here never reached the reveal, and the
      // highlight jumped back to the old face afterwards. A first lock still
      // goes through (the host re-broadcasts the collect for it).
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
          // Host knows its own value directly — seed it so a mid-collect vote
          // (or re-vote) is counted and the reveal can finish immediately.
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
    if (st.revealAt != null && st.revealAt > Date.now()) return; // locked mid-flourish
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

  const hostAction = useCallback(
    (fn: (st: PokerState) => PokerState) => {
      if (!isHostRef.current) return;
      commit(fn(stateRef.current));
    },
    [commit],
  );

  const reset = useCallback(() => hostAction(resetRound), [hostAction]);

  const doNudgeRemaining = useCallback(() => {
    if (!isHostRef.current) return;
    playCue('nudge');
    sendRef.current({
      __poker: 'nudge',
      round: stateRef.current.round,
      fromName: localName || 'Facilitator',
    });
  }, [localName]);

  const doRevoteOutliers = useCallback(
    (outlierIds: string[]) => {
      if (!isHostRef.current) return;
      const st = stateRef.current;
      if (st.phase !== 'revealed') return;
      const next = revoteOutliers(st, outlierIds);
      commit(next);
      // commit() emptied the lock set for the new round, but everyone outside
      // the outliers is still locked on the card the round kept: without this
      // the next lock recomputed `votedIds` without them and the reveal
      // dropped their votes.
      for (const id of next.votedIds) committed.current.add(id);
      sendRef.current({
        __poker: 'revote_outliers',
        round: next.round,
        outlierPeerIds: outlierIds,
      });
    },
    [commit],
  );

  const noteBacklogFull = useCallback(() => {
    setNudgeToast(`The backlog holds ${MAX_STORIES} stories — the rest were not added.`);
    if (nudgeToastTimerRef.current != null) window.clearTimeout(nudgeToastTimerRef.current);
    nudgeToastTimerRef.current = window.setTimeout(() => setNudgeToast(null), 4000);
  }, []);
  const doAddStory = useCallback(
    (title: string, priority?: PokerStoryPriority) => {
      if (isHostRef.current && stateRef.current.stories.length >= MAX_STORIES) noteBacklogFull();
      hostAction((st) => addStory(st, title, priority));
    },
    [hostAction, noteBacklogFull],
  );
  const doAddStories = useCallback(
    (titles: string[]) => {
      if (isHostRef.current && stateRef.current.stories.length + titles.length > MAX_STORIES) {
        noteBacklogFull();
      }
      hostAction((st) => addStories(st, titles));
    },
    [hostAction, noteBacklogFull],
  );
  const doRemoveStory = useCallback(
    (id: string) => hostAction((st) => removeStory(st, id)),
    [hostAction],
  );
  const doSetStoryNotes = useCallback(
    (id: string, notes: string) => hostAction((st) => setStoryNotes(st, id, notes)),
    [hostAction],
  );
  const doSetStoryPriority = useCallback(
    (id: string, priority?: PokerStoryPriority) =>
      hostAction((st) => setStoryPriority(st, id, priority)),
    [hostAction],
  );
  const doReorderStory = useCallback(
    (id: string, direction: 'up' | 'down') => hostAction((st) => reorderStory(st, id, direction)),
    [hostAction],
  );
  const doDuplicateStory = useCallback(
    (id: string) => hostAction((st) => duplicateStory(st, id)),
    [hostAction],
  );
  const doRenameStory = useCallback(
    (id: string, title: string) => hostAction((st) => renameStory(st, id, title)),
    [hostAction],
  );
  const selectStory = useCallback(
    (id: string) => hostAction((st) => setActiveStory(st, id)),
    [hostAction],
  );
  const doSetEstimate = useCallback(
    (id: string, estimate: string | null) => hostAction((st) => setEstimate(st, id, estimate)),
    [hostAction],
  );
  const acceptEstimate = useCallback(
    (value: string) => hostAction((st) => acceptRevealedEstimate(st, value)),
    [hostAction],
  );
  const acceptAndNext = useCallback(
    (value: string, nextStoryId: string) =>
      hostAction((st) => acceptEstimateAndAdvance(st, value, nextStoryId)),
    [hostAction],
  );
  const doSetDeck = useCallback(
    (deckId: PokerDeckId, customCards?: string[]) =>
      hostAction((st) => setDeck(st, deckId, customCards)),
    [hostAction],
  );
  const startTimer = useCallback(
    (seconds: number) =>
      hostAction((st) =>
        st.phase === 'voting' ? setTimer(st, Date.now() + seconds * 1000, seconds * 1000) : st,
      ),
    [hostAction],
  );
  const cancelTimer = useCallback(() => hostAction((st) => setTimer(st, null)), [hostAction]);
  const doSetAutoReveal = useCallback(
    (on: boolean) => {
      hostAction((st) => setAutoReveal(st, on));
      if (on) afterLockChange();
    },
    [hostAction, afterLockChange],
  );
  const doSetRevealFlair = useCallback(
    (on: boolean) => hostAction((st) => setRevealFlair(st, on)),
    [hostAction],
  );

  // ── Derived view-model ──
  const votedIds = useMemo(() => {
    const s = new Set(shared.votedIds);
    if (myVote && selfId) s.add(selfId); // instant self feedback before the host round-trip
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
    reset,
    nudgeRemaining: doNudgeRemaining,
    revoteOutliers: doRevoteOutliers,
    addStory: doAddStory,
    addStories: doAddStories,
    removeStory: doRemoveStory,
    renameStory: doRenameStory,
    setStoryNotes: doSetStoryNotes,
    setStoryPriority: doSetStoryPriority,
    reorderStory: doReorderStory,
    duplicateStory: doDuplicateStory,
    selectStory,
    setEstimate: doSetEstimate,
    acceptEstimate,
    acceptAndNext,
    setDeck: doSetDeck,
    startTimer,
    cancelTimer,
    setAutoReveal: doSetAutoReveal,
    setRevealFlair: doSetRevealFlair,
  };
}
