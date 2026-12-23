/**
 * Records finished board-game rounds into local match history and, when the
 * platform is up, POSTs to `/api/matches` (same path as arcade games). Board
 * game ids are plain text on `matches.game_id` (no FK); catalog seed covers
 * leaderboard/daily surfaces.
 */
import { useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isPlatformConfigured } from '../../platform';
import { saveLocalMatch } from '../data/localHistory';
import { submitMatchResult } from '../data/db';
import { readLobbyPlayerName } from '../../store/games/lobbyPrefs';
import { useSeat } from './room';
import { useAuth } from '../auth';

export type BoardOutcome = 0 | 1 | 'draw' | 'tie' | null;

export function useBoardLocalMatch(
  gameId: string,
  opts: Readonly<{
    done: boolean;
    winner: BoardOutcome;
    /** Stable key per finished round so rematches don't double-count. */
    roundKey: string | number;
    myScore?: number;
    opponentScore?: number;
  }>,
): void {
  const runtime = useAppRuntime();
  const { mySeat: seatIndex, self: seatSelf, connected, players } = useSeat();
  const seatSelfName = seatSelf?.name;
  const seatSelfId = seatSelf?.id;
  const { userId, profile, isAnonymous } = useAuth();
  const reported = useRef<string | null>(null);

  useEffect(() => {
    if (!opts.done) return;
    if (opts.winner === null || opts.winner === 'draw' || opts.winner === 'tie') return;
    const key = `${gameId}:${opts.roundKey}`;
    if (reported.current === key) return;
    reported.current = key;

    // The saved and posted names stay the same in every arcade language.
    const recordedName = (seat: 0 | 1): string => {
      const peer = players[seat];
      if (!peer) return `Player ${seat + 1}`;
      if (peer.id === seatSelfId) return 'You';
      return peer.name || `Player ${seat + 1}`;
    };
    const mySeat: 0 | 1 = seatIndex ?? 0;
    const myName =
      seatSelfName?.trim() || readLobbyPlayerName() || (connected ? recordedName(mySeat) : 'You');
    const oppSeat: 0 | 1 = mySeat === 0 ? 1 : 0;
    const oppName = connected ? recordedName(oppSeat) : 'Opponent';
    const placement = opts.winner === mySeat ? 1 : 2;
    const myScore = opts.myScore ?? (placement === 1 ? 1 : 0);
    const oppScore = opts.opponentScore ?? (placement === 1 ? 0 : 1);

    saveLocalMatch({
      id: crypto.randomUUID(),
      gameId,
      date: new Date().toISOString(),
      myName,
      myScore,
      placement,
      totalPlayers: 2,
      opponents: [{ name: oppName, score: oppScore, placement: placement === 1 ? 2 : 1 }],
    });

    // Sync signed-in (or guest-session) board matches to profile match history.
    void (async () => {
      if (!(await isPlatformConfigured(runtime))) return;
      const reportId = `board:${gameId}`;
      await submitMatchResult({
        gameId: reportId,
        roomCode: null,
        mode: 'duel',
        participants: [
          {
            profileId: userId && !isAnonymous ? userId : null,
            displayName: myName,
            placement,
            score: myScore,
          },
          {
            profileId: null,
            displayName: oppName,
            placement: placement === 1 ? 2 : 1,
            score: oppScore,
          },
        ],
        metadata: {
          board: true,
          localGameId: gameId,
          avatarSeed: profile?.avatar_seed,
        },
      });
    })();
  }, [
    runtime,
    gameId,
    opts.done,
    opts.winner,
    opts.roundKey,
    opts.myScore,
    opts.opponentScore,
    seatIndex,
    seatSelfName,
    seatSelfId,
    connected,
    players,
    userId,
    isAnonymous,
    profile?.avatar_seed,
  ]);
}
