import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { playCue } from './chrome';
import type { PokerDeckId } from './decks';
import {
  MAX_STORIES,
  acceptEstimateAndAdvance,
  acceptRevealedEstimate,
  addStories,
  addStory,
  duplicateStory,
  removeStory,
  renameStory,
  reorderStory,
  resetRound,
  revoteOutliers,
  setActiveStory,
  setAutoReveal,
  setDeck,
  setEstimate,
  setRevealFlair,
  setStoryNotes,
  setStoryPriority,
  setTimer,
  type PokerState,
  type PokerStoryPriority,
} from './logic';
import type { PokerFrameSender } from './pokerProtocol';

export function usePokerHostActions({
  isHostRef,
  stateRef,
  committed,
  sendRef,
  localName,
  nudgeToastTimerRef,
  setNudgeToast,
  commit,
  afterLockChange,
}: {
  isHostRef: MutableRefObject<boolean>;
  stateRef: MutableRefObject<PokerState>;
  committed: MutableRefObject<Set<string>>;
  sendRef: MutableRefObject<PokerFrameSender>;
  localName: string;
  nudgeToastTimerRef: MutableRefObject<number | null>;
  setNudgeToast: Dispatch<SetStateAction<string | null>>;
  commit: (proposed: PokerState) => void;
  afterLockChange: () => void;
}) {
  const hostAction = useCallback(
    (fn: (st: PokerState) => PokerState) => {
      if (!isHostRef.current) return;
      commit(fn(stateRef.current));
    },
    [commit, isHostRef, stateRef],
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
  }, [isHostRef, localName, sendRef, stateRef]);

  const doRevoteOutliers = useCallback(
    (outlierIds: string[]) => {
      if (!isHostRef.current) return;
      const st = stateRef.current;
      if (st.phase !== 'revealed') return;
      const next = revoteOutliers(st, outlierIds);
      commit(next);
      for (const id of next.votedIds) committed.current.add(id);
      sendRef.current({
        __poker: 'revote_outliers',
        round: next.round,
        outlierPeerIds: outlierIds,
      });
    },
    [commit, committed, isHostRef, sendRef, stateRef],
  );

  const noteBacklogFull = useCallback(() => {
    setNudgeToast(`The backlog holds ${MAX_STORIES} stories — the rest were not added.`);
    if (nudgeToastTimerRef.current != null) window.clearTimeout(nudgeToastTimerRef.current);
    nudgeToastTimerRef.current = window.setTimeout(() => setNudgeToast(null), 4000);
  }, [nudgeToastTimerRef, setNudgeToast]);

  const doAddStory = useCallback(
    (title: string, priority?: PokerStoryPriority) => {
      if (isHostRef.current && stateRef.current.stories.length >= MAX_STORIES) noteBacklogFull();
      hostAction((st) => addStory(st, title, priority));
    },
    [hostAction, isHostRef, noteBacklogFull, stateRef],
  );

  const doAddStories = useCallback(
    (titles: string[]) => {
      if (isHostRef.current && stateRef.current.stories.length + titles.length > MAX_STORIES) {
        noteBacklogFull();
      }
      hostAction((st) => addStories(st, titles));
    },
    [hostAction, isHostRef, noteBacklogFull, stateRef],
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

  return {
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
