import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { boardLocalOwner, ownedStorageKey, useBoardLocalOwner } from '../board/boardLocalOwner';
import { readPlayerName, subscribePlayerName } from './playerName';
import { pokerStrings } from './strings';
import { resetRound, type PokerState, type VoteMetadata } from './logic';
import { SOLO_STORAGE_KEY, readStoredSoloState } from './pokerSoloStorage';
import { LOCAL_SELF_ID } from './pokerTypes';

export interface UsePokerSoloStateOptions {
  readonly solo: boolean;
  readonly roomPlayers: readonly { id: string; name: string; role: string | null }[];
}

export function usePokerSoloState({ solo, roomPlayers }: UsePokerSoloStateOptions) {
  useBoardLocalOwner();
  const owner = boardLocalOwner();
  const [localPoker, setLocalPokerState] = useState<PokerState>(readStoredSoloState);
  const soloOwnerRef = useRef(owner);

  const setLocalPoker = useCallback((next: PokerState) => {
    setLocalPokerState(next);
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

  return {
    owner,
    soloOwnerRef,
    localPoker,
    setLocalPokerState,
    setLocalPoker,
    localName,
    setLocalName,
    players,
  };
}

export interface UsePokerSoloResetEffectsOptions {
  readonly owner: string;
  readonly solo: boolean;
  readonly soloOwnerRef: MutableRefObject<string>;
  readonly stateRef: MutableRefObject<PokerState>;
  readonly hostOwns: MutableRefObject<boolean>;
  readonly committed: MutableRefObject<Set<string>>;
  readonly collected: MutableRefObject<Map<string, string>>;
  readonly collectedMetadata: MutableRefObject<Map<string, VoteMetadata>>;
  readonly collecting: MutableRefObject<boolean>;
  readonly collectTimer: MutableRefObject<number | null>;
  readonly setLocalPokerState: (next: PokerState) => void;
  readonly setLocalPoker: (next: PokerState) => void;
  readonly setLocalName: (name: string) => void;
  readonly clearRevealTimer: () => void;
}

export function usePokerSoloResetEffects({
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
}: UsePokerSoloResetEffectsOptions): void {
  const clearTransient = useCallback(() => {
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
  }, [
    hostOwns,
    committed,
    collected,
    collectedMetadata,
    collecting,
    collectTimer,
    clearRevealTimer,
  ]);

  useEffect(() => {
    if (soloOwnerRef.current === owner) return;
    soloOwnerRef.current = owner;
    const fresh = readStoredSoloState();
    setLocalPokerState(fresh);
    if (solo) {
      stateRef.current = fresh;
      clearTransient();
    }
  }, [owner, solo, soloOwnerRef, stateRef, setLocalPokerState, clearTransient]);

  const wasSolo = useRef(solo);
  useEffect(() => {
    if (solo && !wasSolo.current) {
      const adopted = resetRound(stateRef.current);
      stateRef.current = adopted;
      setLocalPoker(adopted);
      setLocalName(readPlayerName());
      clearTransient();
    }
    wasSolo.current = solo;
  }, [solo, stateRef, setLocalPoker, setLocalName, clearTransient]);
}
