/**
 * Connect Four — tap a column, the disc drops in with a bounce; first to four
 * in a row takes the round. Rounds tally into a running match score, and the
 * loser starts the next round.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider, type Node, type NodeProps } from '@xyflow/react';
import { RotateCcwIcon, TrophyIcon } from 'lucide-react';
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
import { MuteToggle, useGameMute } from '../gameControls';
import { playMiss, playPlop, playWin } from '../lib';
import { useGameNightChannel, useSeat } from '../room';
import { useBoardLocalMatch } from '../useBoardLocalMatch';

const COLS = 7;
const ROWS = 6;
const CELL = 110;
const DISC = 94;
const FRAME_X = 45;
const FRAME_Y = 150;
const BOARD_W = COLS * CELL + FRAME_X * 2;
const BOARD_H = FRAME_Y + ROWS * CELL + 45;

const discX = (col: number) => FRAME_X + col * CELL + (CELL - DISC) / 2;
const discY = (rowFromBottom: number) =>
  FRAME_Y + (ROWS - 1 - rowFromBottom) * CELL + (CELL - DISC) / 2;

type DiscData = { player: 0 | 1; fall: number; win: boolean };

function DiscNode({ data }: NodeProps<Node<DiscData, 'disc'>>) {
  return (
    <div
      style={{
        width: DISC,
        height: DISC,
        background: `radial-gradient(circle at 32% 30%, color-mix(in srgb, ${PLAYER_COLORS[data.player]} 55%, white), ${PLAYER_COLORS[data.player]})`,
        ['--fall' as string]: `-${data.fall}px`,
      }}
      className={cn(
        'gn-disc rounded-full border border-black/20 shadow-theme-md',
        data.win && 'gn-disc-win',
      )}
    />
  );
}

function FrameNode() {
  return (
    <div
      style={{ width: COLS * CELL, height: ROWS * CELL }}
      className="grid grid-cols-7 rounded-2xl border border-edge bg-panel2 shadow-theme-md"
    >
      {Array.from({ length: COLS * ROWS }, (_, i) => (
        <span key={i} className="grid place-items-center" style={{ width: CELL, height: CELL }}>
          <span
            className="rounded-full bg-bg shadow-[inset_0_2px_6px_rgba(0,0,0,0.35)]"
            style={{ width: DISC, height: DISC }}
          />
        </span>
      ))}
    </div>
  );
}

function StripNode() {
  return (
    <div
      style={{ width: CELL, height: FRAME_Y + ROWS * CELL - 20 }}
      className="cursor-pointer rounded-xl transition-colors hover:bg-accent/10"
    />
  );
}

const nodeTypes = { disc: DiscNode, frame: FrameNode, strip: StripNode };

interface DiscPlaced {
  id: string;
  col: number;
  row: number;
  player: 0 | 1;
}

interface C4State {
  grid: (0 | 1 | null)[][];
  discs: DiscPlaced[];
  turn: 0 | 1;
  winner: 0 | 1 | 'draw' | null;
  winCells: string[];
  scores: [number, number];
  round: number;
}

function freshRound(prev?: C4State): C4State {
  const round = prev ? prev.round + 1 : 1;
  return {
    grid: Array.from({ length: COLS }, () => Array<0 | 1 | null>(ROWS).fill(null)),
    discs: [],
    // Loser of the last round starts; alternate on a draw.
    turn: prev ? (prev.winner === 0 ? 1 : prev.winner === 1 ? 0 : ((round % 2) as 0 | 1)) : 0,
    winner: null,
    winCells: [],
    scores: prev ? prev.scores : [0, 0],
    round,
  };
}

type FourMsg =
  | { k: 'drop'; col: number }
  | { k: 'match' }
  | { k: 'round' }
  | { k: 'board'; round: number; scores: [number, number]; first: 0 | 1; cols: number[] };

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

function findWin(grid: (0 | 1 | null)[][], col: number, row: number): string[] {
  const player = grid[col]?.[row];
  if (player == null) return [];
  for (const [dc, dr] of DIRS) {
    const cells: string[] = [`${col}-${row}`];
    for (const sign of [1, -1]) {
      let c = col + dc * sign;
      let r = row + dr * sign;
      while (c >= 0 && c < COLS && r >= 0 && r < ROWS && grid[c]?.[r] === player) {
        cells.push(`${c}-${r}`);
        c += dc * sign;
        r += dr * sign;
      }
    }
    if (cells.length >= 4) return cells;
  }
  return [];
}

/** The round after the player to move drops in `col`; null when the column is full or it is over. */
function placeDisc(s: C4State, col: number): C4State | null {
  const grid = s.grid.map((c) => [...c]);
  const column = grid[col];
  const row = column && s.winner === null ? column.indexOf(null) : -1;
  if (!column || row < 0) return null;
  column[row] = s.turn;
  const winCells = findWin(grid, col, row);
  const full = grid.every((c) => c.every((cell) => cell !== null));
  const winner: C4State['winner'] = winCells.length > 0 ? s.turn : full ? 'draw' : null;
  const scores: [number, number] = [...s.scores];
  if (winner === 0 || winner === 1) scores[winner] += 1;
  return {
    ...s,
    grid,
    discs: [...s.discs, { id: `disc-${s.round}-${s.discs.length}`, col, row, player: s.turn }],
    turn: s.turn === 0 ? 1 : 0,
    winner,
    winCells,
    scores,
  };
}

/** The round a host describes to a friend who joins, its moves replayed so the board is legal. */
function replayRound(msg: Extract<FourMsg, { k: 'board' }>): C4State | null {
  const scores = [Number(msg.scores?.[0]), Number(msg.scores?.[1])] as [number, number];
  if (!Number.isSafeInteger(msg.round) || !scores.every(Number.isSafeInteger)) return null;
  if (!Array.isArray(msg.cols)) return null;
  let s: C4State = { ...freshRound(), round: msg.round, turn: msg.first === 1 ? 1 : 0 };
  for (const col of msg.cols.slice(0, COLS * ROWS)) s = placeDisc(s, col) ?? s;
  return { ...s, scores };
}

function ConnectFourBoard() {
  const t = useArcadeStrings().puzzle;
  const [gs, setGs] = useState<C4State>(() => freshRound());
  const { muted, mutedRef, toggleMute } = useGameMute();
  const gsRef = useRef(gs);
  gsRef.current = gs;
  // Sync the ref immediately so two taps in the same frame see each other.
  const commit = useCallback((next: C4State) => {
    gsRef.current = next;
    setGs(next);
  }, []);
  const seat = useSeat();
  const seatRef = useRef(seat);
  seatRef.current = seat;

  useBoardLocalMatch('four', {
    done: gs.winner === 0 || gs.winner === 1,
    winner: gs.winner === 0 || gs.winner === 1 ? gs.winner : null,
    roundKey: gs.round,
    myScore: gs.scores[seat.mySeat ?? 0] ?? 0,
    opponentScore: gs.scores[(seat.mySeat ?? 0) === 0 ? 1 : 0] ?? 0,
  });

  const dropRef = useRef<(col: number, remote?: boolean) => void>(() => {});
  const sendMsg = useGameNightChannel<FourMsg>('four', (msg) => {
    if (msg.k === 'drop') dropRef.current(msg.col, true);
    else if (msg.k === 'match') commit(freshRound());
    else if (msg.k === 'round') commit(freshRound(gsRef.current));
    else if (msg.k === 'board') commit(replayRound(msg) ?? gsRef.current);
  });

  // The host may have played alone while waiting: a friend who joins is sent that board, so
  // both sides play the same position. A round already won moves on first, so it is not
  // recorded as the friend's result.
  const wasConnectedRef = useRef(false);
  useEffect(() => {
    if (seat.connected && !wasConnectedRef.current && seat.isHost) {
      const s = gsRef.current.winner === null ? gsRef.current : freshRound(gsRef.current);
      commit(s);
      sendMsg({
        k: 'board',
        round: s.round,
        scores: s.scores,
        first: s.discs[0]?.player ?? s.turn,
        cols: s.discs.map((disc) => disc.col),
      });
    }
    wasConnectedRef.current = seat.connected;
  }, [commit, seat.connected, seat.isHost, sendMsg]);

  const drop = useCallback(
    (col: number, remote = false) => {
      const s = gsRef.current;
      if (s.winner !== null) return;
      // In a room, seat 0 (host) plays P1 and seat 1 plays P2 — wait for your turn.
      if (!remote && seatRef.current.connected && seatRef.current.mySeat !== s.turn) {
        if (!mutedRef.current) playMiss();
        return;
      }
      // Reject inbound moves that arrive during MY turn (stale or spoofed frames).
      if (remote && seatRef.current.connected && seatRef.current.mySeat === s.turn) return;
      if (!remote && seatRef.current.connected) sendMsg({ k: 'drop', col });
      if (!s.grid[col]) return;
      const next = placeDisc(s, col);
      if (!next) {
        if (!mutedRef.current) playMiss();
        return;
      }
      commit(next);
      if (!mutedRef.current) {
        if (next.winner === 0 || next.winner === 1) playWin();
        else playPlop();
      }
    },
    [commit, mutedRef, sendMsg],
  );
  dropRef.current = drop;

  const nodes = useMemo<Node[]>(() => {
    const out: Node[] = [
      {
        id: 'frame',
        type: 'frame',
        position: { x: FRAME_X, y: FRAME_Y },
        width: COLS * CELL,
        height: ROWS * CELL,
        draggable: false,
        zIndex: 1,
        data: {},
      },
      ...Array.from({ length: COLS }, (_, col) => ({
        id: `col-${col}`,
        type: 'strip' as const,
        position: { x: FRAME_X + col * CELL, y: 20 },
        width: CELL,
        height: FRAME_Y + ROWS * CELL - 20,
        draggable: false,
        zIndex: 10,
        data: {},
      })),
      ...gs.discs.map((d) => ({
        id: d.id,
        type: 'disc' as const,
        position: { x: discX(d.col), y: discY(d.row) },
        width: DISC,
        height: DISC,
        draggable: false,
        zIndex: 5,
        data: {
          player: d.player,
          fall: discY(d.row) - 10,
          win: gs.winCells.includes(`${d.col}-${d.row}`),
        },
      })),
    ];
    return out;
  }, [gs.discs, gs.winCells]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GameToolbar
        status={
          <div className="flex items-center gap-2">
            {([0, 1] as const).map((p) => (
              <span
                key={p}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
                  gs.turn === p && gs.winner === null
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
            <span className="text-xs text-ink3">
              {t.round(gs.round)}
              {gs.winner === null
                ? ` · ${
                    seat.connected
                      ? gs.turn === seat.mySeat
                        ? t.yourMove
                        : t.toMove(seat.seatName(gs.turn))
                      : t.toMove(t.playerShort(gs.turn + 1))
                  }`
                : ''}
            </span>
          </div>
        }
        controls={
          <>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                commit(freshRound());
                if (seatRef.current.connected) sendMsg({ k: 'match' });
              }}
              className={TOOL_BTN}
            >
              <RotateCcwIcon className="h-3.5 w-3.5" />
              {t.newMatch}
            </button>
            <MuteToggle muted={muted} onToggle={toggleMute} />
          </>
        }
      />

      <GameBoard
        boardW={BOARD_W}
        boardH={BOARD_H}
        flowProps={{
          nodes,
          nodeTypes,
          nodesDraggable: false,
          onNodeClick: (_e, node) => {
            if (node.id.startsWith('col-')) drop(Number(node.id.slice(4)));
          },
        }}
      >
        <Confetti active={gs.winner === 0 || gs.winner === 1} />
        {gs.winner !== null ? (
          <WinCard
            icon={<TrophyIcon />}
            title={gs.winner === 'draw' ? t.draw : t.takesRound(t.player(gs.winner + 1))}
            subtitle={t.matchScore(gs.scores[0], gs.scores[1])}
          >
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                commit(freshRound(gsRef.current));
                if (seatRef.current.connected) sendMsg({ k: 'round' });
              }}
              className={WIN_BTN}
            >
              {t.nextRound}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                commit(freshRound());
                if (seatRef.current.connected) sendMsg({ k: 'match' });
              }}
              className={TOOL_BTN}
            >
              {t.resetMatch}
            </button>
          </WinCard>
        ) : null}
      </GameBoard>
    </div>
  );
}

export function ConnectFourGame() {
  return (
    <ReactFlowProvider>
      <ConnectFourBoard />
    </ReactFlowProvider>
  );
}
