/**
 * Memory Match — classic concentration on the game canvas. Tap to flip cards;
 * matches stay up (and keep your turn in 2-player mode), misses flip back.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { PartyPopperIcon, ShuffleIcon, UsersIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../../locale';
import {
  Confetti,
  GameBoard,
  GameToolbar,
  PLAYER_COLORS,
  TOOL_BTN,
  WIN_BTN,
  WinCard,
} from '../gameCanvas';
import { MuteToggle, SizeSelect, useGameMute } from '../gameControls';
import { formatTime, playMiss, playSnap, playTick, playWin, recordScore } from '../lib';
import { useGameNightChannel, useSeat } from '../room';
import { useBoardLocalMatch } from '../useBoardLocalMatch';
import {
  CARD_GAP,
  CARD_H,
  CARD_W,
  freshState,
  MEMORY_MARGIN,
  memoryNodes,
  matchWinner,
  resumeGame,
  settleFlips,
  type MemoryProgress,
  type MemoryState,
} from './memoryLib';
import { memoryNodeTypes } from './memoryNodes';

const SIZES = [
  { id: '6', level: 'cozy', pairs: 6, cols: 4 },
  { id: '10', level: 'family', pairs: 10, cols: 5 },
] as const;

function MemoryBoard() {
  const t = useArcadeStrings().puzzle;
  const sizeOptions = useMemo(
    () => SIZES.map((s) => ({ ...s, label: `${t.levels[s.level]} · ${t.pairs(s.pairs)}` })),
    [t],
  );
  const [size, setSize] = useState<(typeof SIZES)[number]>(SIZES[0]);
  const [players, setPlayers] = useState<1 | 2>(2);
  const [gs, setGs] = useState<MemoryState>(() => freshState(SIZES[0].pairs));
  const [fitKey, setFitKey] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const { muted, mutedRef, toggleMute } = useGameMute();
  const [newBest, setNewBest] = useState(false);

  const gsRef = useRef(gs);
  gsRef.current = gs;
  // Sync the ref immediately so two taps in the same frame see each other.
  const commit = useCallback((next: MemoryState) => {
    gsRef.current = next;
    setGs(next);
  }, []);
  const lockRef = useRef(false);
  const flipTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const seat = useSeat();
  const seatRef = useRef(seat);
  seatRef.current = seat;
  const tapRef = useRef<(id: string, remote?: boolean) => void>(() => {});

  const memoryWinner = matchWinner(gs, players);

  useBoardLocalMatch('memory', {
    done: gs.done && memoryWinner !== null && memoryWinner !== 'tie',
    winner: memoryWinner === 0 || memoryWinner === 1 ? memoryWinner : null,
    roundKey: `${gs.moves}-${gs.scores[0]}-${gs.scores[1]}`,
    myScore: gs.scores[seat.mySeat ?? 0] ?? 0,
    opponentScore: gs.scores[(seat.mySeat ?? 0) === 0 ? 1 : 0] ?? 0,
  });

  const sendMsg = useGameNightChannel<
    | { k: 'flip'; id: string }
    | ({ k: 'deck'; faces: string[]; pairs: number } & Partial<MemoryProgress>)
  >('mem', (msg) => {
    if (msg.k === 'flip') {
      tapRef.current(msg.id, true);
      return;
    }
    const next = SIZES.find((s) => s.pairs === msg.pairs) ?? SIZES[0];
    setSize(next);
    setPlayers(2);
    if (flipTimerRef.current != null) window.clearTimeout(flipTimerRef.current);
    flipTimerRef.current = null;
    lockRef.current = false;
    startedAtRef.current = null;
    setElapsed(0);
    setNewBest(false);
    setFitKey((k) => k + 1);
    const dealt = freshState(
      msg.pairs,
      msg.faces.map((face, i) => ({ id: `card-${i}`, face })),
    );
    commit(resumeGame(dealt, msg));
  });

  const rows = Math.ceil((size.pairs * 2) / size.cols);
  const boardW = size.cols * CARD_W + (size.cols - 1) * CARD_GAP + MEMORY_MARGIN * 2;
  const boardH = rows * CARD_H + (rows - 1) * CARD_GAP + MEMORY_MARGIN * 2;

  const reset = useCallback(
    (pairs: number) => {
      if (flipTimerRef.current != null) {
        window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
      }
      lockRef.current = false;
      startedAtRef.current = null;
      const next = freshState(pairs);
      commit(next);
      setElapsed(0);
      setNewBest(false);
      setFitKey((k) => k + 1);
      if (seatRef.current.connected) {
        sendMsg({ k: 'deck', faces: next.deck.map((c) => c.face), pairs });
      }
    },
    [commit, sendMsg],
  );

  // When a friend joins mid-game, the host pushes the deck and the pairs already found, so both
  // sides play the same game. A card left turned goes back first; a finished game is dealt
  // again, so it is not recorded as the friend's result.
  const wasConnectedRef = useRef(false);
  useEffect(() => {
    if (seat.connected && !wasConnectedRef.current && seat.isHost) {
      setPlayers(2);
      const s = settleFlips(gsRef.current);
      if (s.done) reset(s.deck.length / 2);
      else {
        if (flipTimerRef.current != null) window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
        lockRef.current = false;
        commit(s);
        sendMsg({
          k: 'deck',
          faces: s.deck.map((c) => c.face),
          pairs: s.deck.length / 2,
          matched: s.matched,
          turn: s.turn,
          moves: s.moves,
        });
      }
    }
    wasConnectedRef.current = seat.connected;
  }, [commit, reset, seat.connected, seat.isHost, sendMsg]);

  useEffect(
    () => () => {
      if (flipTimerRef.current != null) window.clearTimeout(flipTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (gs.done || gs.moves === 0) return;
    const t = window.setInterval(() => {
      if (startedAtRef.current != null) setElapsed(Date.now() - startedAtRef.current);
    }, 500);
    return () => window.clearInterval(t);
  }, [gs.done, gs.moves]);

  const tap = useCallback(
    (id: string, remote = false) => {
      const s = gsRef.current;
      if (s.done || lockRef.current) return;
      if (s.up.includes(id) || s.matched[id] !== undefined) return;
      // In a room, seat 0 (host) is P1 and seat 1 is P2 — wait for your turn.
      if (!remote && seatRef.current.connected && seatRef.current.mySeat !== s.turn) return;
      // Reject inbound flips that arrive during MY turn (stale or spoofed frames).
      if (remote && seatRef.current.connected && seatRef.current.mySeat === s.turn) return;
      if (!remote && seatRef.current.connected) sendMsg({ k: 'flip', id });
      startedAtRef.current ??= Date.now();
      if (!mutedRef.current) playTick();

      if (s.up.length === 0) {
        commit({ ...s, up: [id] });
        return;
      }
      const first = s.up[0];
      if (!first) return;
      const a = s.deck.find((c) => c.id === first);
      const b = s.deck.find((c) => c.id === id);
      if (!a || !b) return;
      const moves = s.moves + 1;

      if (a.face === b.face) {
        const matched = { ...s.matched, [first]: s.turn, [id]: s.turn };
        const scores: [number, number] = [...s.scores];
        scores[s.turn] += 1;
        const done = Object.keys(matched).length === s.deck.length;
        commit({ ...s, up: [], matched, scores, moves, done });
        if (!mutedRef.current) (done ? playWin : playSnap)();
        if (done) {
          const ms = startedAtRef.current != null ? Date.now() - startedAtRef.current : 0;
          setElapsed(ms);
          if (players === 1) setNewBest(recordScore(`memory:${s.deck.length / 2}`, { ms, moves }));
        }
      } else {
        commit({ ...s, up: [first, id], moves });
        lockRef.current = true;
        flipTimerRef.current = window.setTimeout(() => {
          flipTimerRef.current = null;
          lockRef.current = false;
          if (!mutedRef.current) playMiss();
          const cur = gsRef.current;
          commit({ ...cur, up: [], turn: cur.turn === 0 ? 1 : 0 });
        }, 900);
      }
    },
    [commit, mutedRef, players, sendMsg],
  );
  tapRef.current = tap;

  const nodes = useMemo(() => memoryNodes(gs, size.cols), [gs, size.cols]);

  const winner = memoryWinner;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GameToolbar
        status={
          players === 2 ? (
            <div className="flex items-center gap-2">
              {([0, 1] as const).map((p) => (
                <span
                  key={p}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
                    gs.turn === p && !gs.done
                      ? 'border-accent/60 bg-accent/10 text-ink'
                      : 'border-edge text-ink3',
                  )}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: PLAYER_COLORS[p] }}
                  />
                  {seat.connected ? seat.seatName(p) : t.playerShort(p + 1)} · {gs.scores[p]}
                </span>
              ))}
              {seat.connected && !gs.done ? (
                <span className="text-xs text-ink3">
                  {gs.turn === seat.mySeat ? t.yourTurn : t.playersTurn(seat.seatName(gs.turn))}
                </span>
              ) : null}
            </div>
          ) : (
            <span className="text-xs tabular-nums text-ink3">
              {formatTime(elapsed)} · {t.flips(gs.moves)}
            </span>
          )
        }
        controls={
          <>
            <SizeSelect
              label={t.boardSize}
              value={size.id}
              options={sizeOptions}
              onChange={(next) => {
                setSize(next);
                reset(next.pairs);
              }}
            />
            {!seat.connected ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  setPlayers((p) => (p === 1 ? 2 : 1));
                  reset(size.pairs);
                }}
                className={TOOL_BTN}
              >
                <UsersIcon className="h-3.5 w-3.5" />
                {t.players(players)}
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              onClick={() => reset(size.pairs)}
              className={TOOL_BTN}
            >
              <ShuffleIcon className="h-3.5 w-3.5" />
              {t.restart}
            </button>
            <MuteToggle muted={muted} onToggle={toggleMute} />
          </>
        }
      />

      <GameBoard
        boardW={boardW}
        boardH={boardH}
        fitKey={fitKey}
        flowProps={{
          nodes,
          nodeTypes: memoryNodeTypes,
          nodesDraggable: false,
          onNodeClick: (_e, node) => tap(node.id),
        }}
      >
        <Confetti active={gs.done} />
        {gs.done ? (
          <WinCard
            icon={<PartyPopperIcon />}
            title={
              players === 1
                ? t.memoryDone
                : winner === 'tie'
                  ? t.tie
                  : seat.connected
                    ? winner === seat.mySeat
                      ? t.youWin
                      : t.playerWins(seat.seatName(winner as 0 | 1))
                    : t.playerWins(t.player((winner as number) + 1))
            }
            subtitle={
              players === 1
                ? `${formatTime(elapsed)} · ${t.flips(gs.moves)}`
                : `${gs.scores[0]} – ${gs.scores[1]} · ${t.flips(gs.moves)}`
            }
            badge={newBest && players === 1 ? t.newBestTime : undefined}
          >
            <button
              tabIndex={0}
              type="button"
              onClick={() => reset(size.pairs)}
              className={WIN_BTN}
            >
              <ShuffleIcon className="h-4 w-4" />
              {t.playAgain}
            </button>
          </WinCard>
        ) : null}
      </GameBoard>
    </div>
  );
}

export function MemoryGame() {
  return (
    <ReactFlowProvider>
      <MemoryBoard />
    </ReactFlowProvider>
  );
}
