/**
 * The hub's social layer: guests' suggestion votes (folded by the host into
 * shared room state), the hot pulse on a freshly suggested card, and which
 * peers are browsing which card in their swipe deck.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { usePlayCue } from '../../lib/utils/audio';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { getGame } from '../registry';
import { localizedGameMeta } from '../gameMeta';
import { useToast } from '../ui/Toast';
import { patchRoomState, type RoomState } from '../room/roomState';
import { groupWatchersByGame, useHubFrames, type HubWatcher } from './hubPresence';
import { applySuggestVote, countVotesByGame, parseVotes, pruneVotes, votesEqual } from './hubVotes';

const HOT_PULSE_MS = 2800;

interface HubSuggestions {
  readonly votesByGame: Record<string, number>;
  readonly watchersByGame: Record<string, HubWatcher[]>;
  readonly hotGameId: string | null;
  /** A guest's suggestion: relayed to the room and pulsed locally. */
  readonly suggest: (gameId: string) => void;
  /** Broadcasts the card centred in your deck (null when you leave it). */
  readonly sendFocus: (gameId: string | null) => void;
}

/**
 * `ssRef` is the hub's live room-state ref: a burst of suggests advances it
 * synchronously so each folds onto the last instead of the pre-render snapshot.
 */
export function useHubSuggestions(
  ssRef: MutableRefObject<unknown>,
  isHost: boolean,
): HubSuggestions {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const { sharedState, publishState, players, spectators, self } = useGameRoom();
  const { push } = useToast();
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

  const [hotGameId, setHotGameId] = useState<string | null>(null);
  const hotTimer = useRef<number | null>(null);
  const markHot = useCallback((id: string) => {
    setHotGameId(id);
    if (hotTimer.current != null) window.clearTimeout(hotTimer.current);
    hotTimer.current = window.setTimeout(() => setHotGameId(null), HOT_PULSE_MS);
  }, []);
  useEffect(
    () => () => {
      if (hotTimer.current != null) window.clearTimeout(hotTimer.current);
    },
    [],
  );

  const names = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of [...players, ...spectators]) m.set(p.id, p.name || 'Player');
    return m;
  }, [players, spectators]);
  const playerIds = useMemo(() => new Set(players.map((p) => p.id)), [players]);
  const playerIdsRef = useRef(playerIds);
  playerIdsRef.current = playerIds;

  const votesValue = (sharedState as RoomState | null)?.votes;
  const votesByGame = useMemo(
    () => countVotesByGame(parseVotes(votesValue), playerIds),
    [votesValue, playerIds],
  );

  // Host prunes votes when a voter leaves their seat.
  useEffect(() => {
    if (!isHost) return;
    const cur = parseVotes((ssRef.current as RoomState | null)?.votes);
    const pruned = pruneVotes(cur, playerIds);
    if (!votesEqual(pruned, cur)) {
      publishState(patchRoomState(ssRef.current, { votes: pruned }));
    }
  }, [isHost, playerIds, publishState, ssRef]);

  const [focusByPeer, setFocusByPeer] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    // Drop focus chips for peers who left.
    setFocusByPeer((cur) => {
      let changed = false;
      const next = new Map(cur);
      for (const id of next.keys()) {
        if (!names.has(id)) {
          next.delete(id);
          changed = true;
        }
      }
      return changed ? next : cur;
    });
  }, [names]);
  const watchersByGame = useMemo(
    () => groupWatchersByGame(focusByPeer, self?.id, names),
    [focusByPeer, names, self],
  );

  const sendFrame = useHubFrames((frame, fromId) => {
    if (frame.__hub === 'suggest') {
      if (fromId === self?.id) return;
      const game = getGame(frame.game);
      if (!game) return;
      markHot(game.id);
      playCue('click');
      push(t.hub.suggested(names.get(fromId) ?? 'Player', localizedGameMeta(game, locale).title));
      if (isHostRef.current && playerIdsRef.current.has(fromId)) {
        const cur = parseVotes((ssRef.current as RoomState | null)?.votes);
        const next = patchRoomState(ssRef.current, {
          votes: applySuggestVote(cur, game.id, fromId),
        });
        ssRef.current = next;
        publishState(next);
      }
      return;
    }
    if (frame.__hub === 'focus') {
      setFocusByPeer((cur) => {
        const next = new Map(cur);
        if (frame.game) next.set(fromId, frame.game);
        else next.delete(fromId);
        return next;
      });
    }
  });

  const suggest = useCallback(
    (gameId: string) => {
      sendFrame({ __hub: 'suggest', game: gameId });
      markHot(gameId);
    },
    [sendFrame, markHot],
  );
  const sendFocus = useCallback(
    (gameId: string | null) => sendFrame({ __hub: 'focus', game: gameId }),
    [sendFrame],
  );

  return { votesByGame, watchersByGame, hotGameId, suggest, sendFocus };
}
