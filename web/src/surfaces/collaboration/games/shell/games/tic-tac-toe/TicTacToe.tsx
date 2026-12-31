import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EyeIcon } from 'lucide-react';
import { getArcadeStrings, useGamesLocale } from '../../locale';
import { useGameRoom } from '../../net/useGameRoom';
import { useGameChannel } from '../../net/useGameChannel';
import { useMatchReporter } from '../../net/useMatchReporter';
import { usePublishState } from '@linearbits/realtime';
import { mergeNestedRoomState, useSharedStateRef } from '../../net/nestedRoomState';
import {
  GameArena,
  GameBody,
  ResultBanner,
  TouchButton,
  TurnBadge,
  WaitingForPeer,
} from '../../ui/gamesUi';
import { Confetti, CountdownRing } from '../../ui/effects';
import { usePrefersReducedMotion } from '../../ui/hooks';
import { usePlayCue } from '../../../lib/utils/audio';
import { hapticError, hapticSuccess } from '@linearbits/shared/ui/haptic';
import { announce } from '@linearbits/sdk/ui';
import {
  autoMoveIndex,
  currentMark,
  emptyBoard,
  isFull,
  winner,
  winningLine,
  type Board,
  type Mark,
} from './logic';
import { getTicTacToeStrings } from './strings';
import { Cell, Scoreboard, WinningStroke } from './TicTacToeBoard';
import { useAnnounceResult, useReclaimFocus } from '../shared/a11y';

// `gen` is a match-generation counter: it bumps on every rematch so a move
// that was in flight when the board reset is recognised as stale and dropped.
type TttMsg = { kind: 'move'; index: number; gen: number } | { kind: 'rematch'; gen: number };

/** Host-authoritative snapshot mirrored into shared room state for spectators + late joiners. */
type TttShared = { ttt?: { board: Board; gen: number } };

/** Seconds a player has to move before their turn auto-skips. */
const TURN_SECONDS = 15;

export function TicTacToe() {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const strings = useMemo(() => getTicTacToeStrings(locale), [locale]);
  const arcade = useMemo(() => getArcadeStrings(locale), [locale]);
  const { self, peer, players, connected, isSpectator, sharedState, publishState, role } =
    useGameRoom();
  const sharedStateRef = useSharedStateRef(sharedState);
  const { report } = useMatchReporter('tic-tac-toe');
  const reduced = usePrefersReducedMotion();

  const myMark: Mark = self?.role === 'host' ? 'X' : 'O';

  const [board, setBoard] = useState<Board>(emptyBoard);
  const boardRef = useRef(board);
  boardRef.current = board;
  const [tally, setTally] = useState({ me: 0, peer: 0, draws: 0 });
  const [gen, setGen] = useState(0);
  // Index most recently placed (for the pop-in animation) and whether it was auto-played.
  const [lastPlaced, setLastPlaced] = useState<number | null>(null);

  const win = winner(board);
  const line = winningLine(board);
  const full = isFull(board);
  const over = win !== null || full;
  const turn = currentMark(board);
  const myTurn = !over && !isSpectator && turn === myMark;

  const scoreBoard = useCallback((finished: Board, mark: Mark) => {
    const w = winner(finished);
    if (w) {
      setTally((t) => (w === mark ? { ...t, me: t.me + 1 } : { ...t, peer: t.peer + 1 }));
    } else if (isFull(finished)) {
      setTally((t) => ({ ...t, draws: t.draws + 1 }));
    }
  }, []);

  // Host mirrors the board into shared state so spectators (and anyone who joins
  // mid-match) render the live game without needing the relayed move history.
  const publishBoard = useCallback(
    (nextBoard: Board, nextGen: number) => {
      if (role !== 'host') return;
      publishState(
        mergeNestedRoomState(sharedStateRef.current, 'ttt', { board: nextBoard, gen: nextGen }),
      );
    },
    [role, publishState, sharedStateRef],
  );

  const send = useGameChannel<TttMsg>((msg, fromId) => {
    if (!players.some((p) => p.id === fromId)) return;
    if (msg.kind === 'rematch') {
      if (!Number.isInteger(msg.gen)) return;
      const fresh = emptyBoard();
      setGen(msg.gen);
      boardRef.current = fresh;
      setBoard(fresh);
      setLastPlaced(null);
      return;
    }
    // Drop moves from a previous match generation (e.g. one in flight at rematch).
    if (msg.gen !== gen) return;
    const prev = boardRef.current;
    const peerMark: Mark = myMark === 'X' ? 'O' : 'X';
    // Validate the relayed move is well-formed and legal for the peer to make:
    // in range, on an empty cell, game not over, and actually the peer's turn.
    if (!Number.isInteger(msg.index) || msg.index < 0 || msg.index > 8) return;
    if (prev[msg.index] || winner(prev)) return;
    if (currentMark(prev) !== peerMark) return;
    const next = [...prev];
    next[msg.index] = peerMark;
    boardRef.current = next;
    setBoard(next);
    scoreBoard(next, myMark);
    setLastPlaced(msg.index);
    playCue('select');
  });

  const commitMove = useCallback(
    (index: number) => {
      const prev = boardRef.current;
      if (winner(prev) || prev[index] || currentMark(prev) !== myMark) return;
      const next = [...prev];
      next[index] = myMark;
      boardRef.current = next;
      setBoard(next);
      scoreBoard(next, myMark);
      setLastPlaced(index);
      playCue('select');
      hapticSuccess();
      send({ kind: 'move', index, gen });
    },
    [myMark, scoreBoard, gen, playCue, send],
  );

  const play = (index: number) => {
    if (!myTurn || board[index]) return;
    commitMove(index);
  };

  const rematch = () => {
    const nextGen = gen + 1;
    const fresh = emptyBoard();
    setGen(nextGen);
    boardRef.current = fresh;
    setBoard(fresh);
    setLastPlaced(null);
    playCue('click');
    publishBoard(fresh, nextGen);
    send({ kind: 'rematch', gen: nextGen });
  };

  // --- Spectator sync: follow the host's mirrored board straight from shared state. ---
  const specShared = (sharedState as TttShared | null)?.ttt ?? null;
  useEffect(() => {
    if (!isSpectator || !specShared) return;
    setBoard(specShared.board);
    setGen(specShared.gen);
  }, [isSpectator, specShared]);

  // Host mirrors the live board into shared state whenever it changes, so
  // spectators and late joiners stay in sync. usePublishState owns the
  // effect + loop-safe ref handling.
  usePublishState(role === 'host', [board, gen], () => publishBoard(board, gen));

  // --- Per-turn countdown timer (players only). Auto-plays the lowest empty
  //     cell if the local player lets their clock run out, keeping play moving
  //     without stalling the match. Deterministic so the relayed move is legal. ---
  const [remaining, setRemaining] = useState(TURN_SECONDS);
  const commitRef = useRef(commitMove);
  commitRef.current = commitMove;
  const stringsRef = useRef(strings);
  stringsRef.current = strings;

  useEffect(() => {
    if (isSpectator || over) return;
    // Reset the clock at the start of each turn / whenever the board advances.
    setRemaining(TURN_SECONDS);
    if (!myTurn) return;
    const started = Date.now();
    const id = window.setInterval(() => {
      const left = TURN_SECONDS - Math.floor((Date.now() - started) / 1000);
      if (left <= 0) {
        window.clearInterval(id);
        setRemaining(0);
        const idx = autoMoveIndex(boardRef.current);
        if (idx >= 0) {
          commitRef.current(idx);
          announce(stringsRef.current.autoPlaced);
        }
      } else {
        setRemaining(left);
        if (left <= 3) playCue('tick');
      }
    }, 250);
    return () => window.clearInterval(id);
    // Re-arm whenever the turn flips or the board count changes.
  }, [isSpectator, over, myTurn, playCue, turn]);

  const peerMark = lastPlaced === null ? null : (board[lastPlaced] ?? null);
  const peerMove =
    lastPlaced !== null && peerMark !== null && peerMark !== myMark
      ? strings.cellLabel(lastPlaced, peerMark)
      : null;

  // A move that ends the match is read with the result below, in one announcement.
  const spokenMoveRef = useRef<string | null>(null);
  useEffect(() => {
    if (isSpectator || over || lastPlaced === null || peerMove === null) return;
    const key = `${gen}:${lastPlaced}`;
    if (spokenMoveRef.current === key) return;
    spokenMoveRef.current = key;
    announce(peerMove);
  }, [isSpectator, over, lastPlaced, peerMove, gen]);

  // --- End-of-match effects: sound, haptics, confetti (fired once per settled board). ---
  const iWon = win === myMark;
  const [confetti, setConfetti] = useState(false);
  const endHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!over) {
      endHandledRef.current = null;
      setConfetti(false);
      return;
    }
    // Key the one-shot by generation + outcome so a rematch re-arms it.
    const key = `${gen}:${win ?? 'draw'}`;
    if (endHandledRef.current === key) return;
    endHandledRef.current = key;
    if (isSpectator) {
      playCue('win');
      return;
    }
    if (win) {
      if (iWon) {
        playCue('win');
        hapticSuccess();
        setConfetti(true);
      } else {
        playCue('lose');
        hapticError();
      }
    } else {
      playCue('draw');
    }
  }, [over, win, gen, iWon, isSpectator, playCue]);

  // --- Match reporting: host writes the finished duel exactly once per generation. ---
  const reportedRef = useRef<number | null>(null);
  useEffect(() => {
    if (!over || reportedRef.current === gen) return;
    const host = players.find((p) => p.role === 'host');
    const guest = players.find((p) => p.role === 'guest');
    if (!host || !guest) return; // need both seats filled to record a duel
    reportedRef.current = gen;
    const hostWon = win === 'X';
    const guestWon = win === 'O';
    void report([
      { peerId: host.id, placement: win ? (hostWon ? 1 : 2) : 1 },
      { peerId: guest.id, placement: win ? (guestWon ? 1 : 2) : 1 },
    ]);
  }, [over, gen, win, players, report]);

  const meName = self?.name ?? strings.you;
  const peerName = peer?.name ?? strings.partner;
  const resultTitle = win ? (iWon ? strings.youWin : strings.peerWins(peerName)) : strings.draw;
  useAnnounceResult(
    over && !isSpectator ? (peerMove ? `${peerMove}. ${resultTitle}` : resultTitle) : null,
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const rematchRef = useRef<HTMLButtonElement>(null);
  useReclaimFocus(gridRef, myTurn);
  useReclaimFocus(rematchRef, over && !isSpectator);

  if (!connected && !isSpectator) {
    return <WaitingForPeer message={arcade.waitingReconnect(peerName)} />;
  }

  const turnName = turn === myMark ? meName : peerName;
  const timerProgress = TURN_SECONDS > 0 ? remaining / TURN_SECONDS : 0;
  const timerTone = remaining <= 3 ? 'bad' : remaining <= 6 ? 'accent' : 'good';

  return (
    <GameBody>
      <Scoreboard
        me={meName}
        peer={peerName}
        myMark={myMark}
        myScore={tally.me}
        peerScore={tally.peer}
        draws={tally.draws}
        drawsLabel={strings.draws}
        isSpectator={isSpectator}
      />

      {isSpectator ? (
        <div className="flex justify-center">
          <TurnBadge tone="wait">
            <EyeIcon aria-hidden="true" className="h-3.5 w-3.5" /> {strings.watching}
          </TurnBadge>
        </div>
      ) : over ? (
        <ResultBanner
          tone={win ? (iWon ? 'win' : 'lose') : 'draw'}
          title={resultTitle}
          detail={win ? strings.completesLine(win) : strings.boardFull}
        />
      ) : (
        <div className="flex items-center justify-center gap-2">
          <CountdownRing
            progress={timerProgress}
            tone={myTurn ? timerTone : 'accent'}
            size={36}
            label={String(remaining)}
          />
          <TurnBadge tone={myTurn ? 'you' : 'peer'}>
            {myTurn ? strings.yourMove(myMark) : strings.peerMove(peerName, turn)}
          </TurnBadge>
        </div>
      )}

      {/* Spectator turn hint sits below the watching badge. */}
      {isSpectator && !over && (
        <div className="flex justify-center">
          <TurnBadge tone="peer">{strings.spectatorTurn(turnName, turn)}</TurnBadge>
        </div>
      )}

      <div className="relative">
        <GameArena accent="#0ea5e9" className="p-3">
          <div
            ref={gridRef}
            className="grid grid-cols-3 gap-2 rounded-[1.35rem] bg-ink/5 p-2 shadow-inner"
            role="group"
            aria-label={strings.boardLabel}
          >
            {board.map((cell, i) => (
              <Cell
                key={i}
                mark={cell}
                label={strings.cellLabel(i, cell)}
                highlighted={line !== null && line.includes(i)}
                justPlaced={lastPlaced === i}
                disabled={!myTurn || cell !== null}
                reduced={reduced}
                onClick={() => play(i)}
              />
            ))}
          </div>
          {line && <WinningStroke line={line} reduced={reduced} />}
        </GameArena>
        <Confetti fire={confetti} />
      </div>

      {over && !isSpectator && (
        <TouchButton
          ref={rematchRef}
          variant="primary"
          size="md"
          className="w-full"
          onClick={rematch}
        >
          {strings.playAgain}
        </TouchButton>
      )}
    </GameBody>
  );
}
