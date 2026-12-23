import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { playCue } from './chrome';
import { deckCards } from './decks';
import type { PokerState, VoteConfidence, VoteMetadata } from './logic';
import type { PokerFrame, PokerFrameSender } from './pokerProtocol';
import { COLLECT_TIMEOUT_MS, TO_HOST } from './pokerTypes';

export function handleIncomingPokerFrame(
  frame: PokerFrame,
  fromId: string,
  {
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
  }: {
    selfId: string | null;
    isHostRef: MutableRefObject<boolean>;
    stateRef: MutableRefObject<PokerState>;
    seatedRef: MutableRefObject<Set<string>>;
    hostIdRef: MutableRefObject<string | null>;
    committed: MutableRefObject<Set<string>>;
    collected: MutableRefObject<Map<string, string>>;
    collectedMetadata: MutableRefObject<Map<string, VoteMetadata>>;
    collecting: MutableRefObject<boolean>;
    collectTimer: MutableRefObject<number | null>;
    sendRef: MutableRefObject<PokerFrameSender>;
    myVoteRef: MutableRefObject<string | null>;
    myConfidenceRef: MutableRefObject<VoteConfidence>;
    myNoteRef: MutableRefObject<string>;
    nudgeToastTimerRef: MutableRefObject<number | null>;
    setMyVote: Dispatch<SetStateAction<string | null>>;
    setNudgeToast: Dispatch<SetStateAction<string | null>>;
    afterLockChange: () => void;
    finishCollect: () => void;
    tryFinishCollect: () => void;
  },
) {
  const st = stateRef.current;
  if (frame.round !== st.round) return;
  if (isHostRef.current) {
    if (!seatedRef.current.has(fromId)) return;
    switch (frame.__poker) {
      case 'lock':
        if (!committed.current.has(fromId)) {
          committed.current.add(fromId);
          afterLockChange();
          if (collecting.current) {
            sendRef.current({ __poker: 'collect', round: st.round });
            if (collectTimer.current != null) window.clearTimeout(collectTimer.current);
            collectTimer.current = window.setTimeout(finishCollect, COLLECT_TIMEOUT_MS);
          }
        }
        break;
      case 'unlock':
        if (committed.current.delete(fromId)) {
          collected.current.delete(fromId);
          collectedMetadata.current.delete(fromId);
          afterLockChange();
          tryFinishCollect();
        }
        break;
      case 'reveal': {
        if (!collecting.current) return;
        if (!committed.current.has(fromId)) return;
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
    }
  } else {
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
}
