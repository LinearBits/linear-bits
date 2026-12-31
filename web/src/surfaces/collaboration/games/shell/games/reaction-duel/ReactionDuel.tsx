import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getArcadeStrings, useGamesLocale } from '../../locale';
import { useGameRoom } from '../../net/useGameRoom';
import { useGameChannel } from '../../net/useGameChannel';
import { useMatchReporter } from '../../net/useMatchReporter';
import { GameArena, GameBody, ResultBanner, TurnBadge, WaitingForPeer } from '../../ui/gamesUi';
import { usePrefersReducedMotion } from '../../ui/hooks';
import { usePlayCue } from '../../../lib/utils/audio';
import { hapticError, hapticSuccess } from '@linearbits/shared/ui/haptic';
import {
  FALSE_START,
  isFalseStart,
  matchOver,
  orderByScore,
  placementsByScore,
  resolveRound,
  WIN_TARGET,
} from './logic';
import { getReactionDuelStrings } from './strings';
import { useAnnounceResult } from '../shared/a11y';
import {
  Ladder,
  MatchOver,
  RoundTimes,
  TapZone,
  type ReactionPhase,
  type RoundResult,
} from './ReactionDuelParts';

/**
 * The host is authoritative: it arms each round, calls the green, gathers every
 * racer's tap time, resolves the round with the pure logic, then broadcasts the
 * outcome + running scores. Guests race locally and send their tap; spectators
 * simply render the broadcast state. This keeps 2-player play identical while
 * extending cleanly to an N-player "reaction ladder".
 */

type ReactionMsg =
  | { kind: 'go'; round: number }
  | { kind: 'tap'; round: number; ms: number }
  | { kind: 'result'; result: RoundResult }
  | { kind: 'rematch' };

const ARM_MIN_MS = 1200;
const ARM_MAX_MS = 3500;
const RESULT_MS = 2600;
// Soft ceiling for the "tap now" window, used to drive the countdown ring.
const GO_WINDOW_MS = 2000;

export function ReactionDuel() {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const t = useMemo(() => getReactionDuelStrings(locale), [locale]);
  const arcade = useMemo(() => getArcadeStrings(locale), [locale]);
  const reduced = usePrefersReducedMotion();

  const { self, peer, players, connected, isSpectator } = useGameRoom();
  const { report } = useMatchReporter('reaction-duel');
  const amHost = self?.role === 'host';

  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<ReactionPhase>('idle');
  const [myMs, setMyMs] = useState<number | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  // Full history of resolved rounds, so we can show per-round ms + score pips.
  const [results, setResults] = useState<RoundResult[]>([]);
  // The green-window countdown fraction (1 → 0) while phase === 'go'.
  const [goProgress, setGoProgress] = useState(1);

  const goTimeRef = useRef<number | null>(null);
  const armTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendRef = useRef<(msg: ReactionMsg) => void>(() => {});
  // Host-only: taps collected for the current round, keyed by peerId.
  const roundTapsRef = useRef<Record<string, number>>({});
  const reportedRef = useRef(false);

  const clearArmTimer = useCallback(() => {
    if (armTimerRef.current) {
      clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
  }, []);

  const myId = self?.id ?? '';
  const currentResult = results.find((r) => r.round === round) ?? null;

  // The host arms the round: schedule green, then broadcast 'go'.
  const armRound = useCallback(
    (r: number) => {
      clearArmTimer();
      goTimeRef.current = null;
      roundTapsRef.current = {};
      setPhase('armed');
      const delay = ARM_MIN_MS + Math.random() * (ARM_MAX_MS - ARM_MIN_MS);
      armTimerRef.current = setTimeout(() => {
        goTimeRef.current = performance.now();
        setPhase((p) => (p === 'armed' ? 'go' : p));
        playCue('go');
        sendRef.current({ kind: 'go', round: r });
      }, delay);
    },
    [clearArmTimer, playCue],
  );

  const resetMatch = useCallback(() => {
    clearArmTimer();
    goTimeRef.current = null;
    roundTapsRef.current = {};
    reportedRef.current = false;
    setRound(0);
    setMyMs(null);
    setScores({});
    setResults([]);
    setPhase('idle');
  }, [clearArmTimer]);

  // Host-only: once every active player has tapped, resolve + broadcast.
  const maybeResolve = useCallback(
    (r: number) => {
      if (!amHost) return;
      const activeIds = players.map((p) => p.id);
      const taps = roundTapsRef.current;
      if (activeIds.some((id) => taps[id] === undefined)) return; // still waiting

      const { winnerId } = resolveRound(taps);
      const nextScores: Record<string, number> = { ...scores };
      if (winnerId) nextScores[winnerId] = (nextScores[winnerId] ?? 0) + 1;
      const over = matchOver(...Object.values(nextScores));

      const result: RoundResult = {
        round: r,
        taps: { ...taps },
        winnerId,
        scores: nextScores,
        over,
      };
      setResults((prev) => [...prev.filter((x) => x.round !== r), result]);
      setScores(nextScores);
      setPhase('result');
      sendRef.current({ kind: 'result', result });
    },
    [amHost, players, scores],
  );

  const send = useGameChannel<ReactionMsg>((msg, fromId) => {
    if (msg.kind === 'go') {
      // Everyone flips to green when the host says so, for the current round only.
      if (msg.round !== round) return;
      goTimeRef.current = performance.now();
      playCue('go');
      setPhase((p) => (p === 'armed' || p === 'idle' ? 'go' : p));
    } else if (msg.kind === 'tap') {
      // Host tallies remote taps toward the round it is running.
      if (!amHost) return;
      if (msg.round !== round) return;
      if (!players.some((p) => p.id === fromId)) return;
      if (typeof msg.ms !== 'number' || !Number.isFinite(msg.ms) || msg.ms < 0) return;
      if (fromId in roundTapsRef.current) return;
      roundTapsRef.current = { ...roundTapsRef.current, [fromId]: msg.ms };
      maybeResolve(msg.round);
    } else if (msg.kind === 'result') {
      // Guests + spectators adopt the host's authoritative outcome.
      if (amHost) return;
      const r = msg.result;
      setResults((prev) => [...prev.filter((x) => x.round !== r.round), r]);
      setScores(r.scores);
      setPhase('result');
    } else if (msg.kind === 'rematch') {
      resetMatch();
    }
  });
  sendRef.current = send;

  // Host arms whenever it is idle at the start of a round (initial + rematch).
  useEffect(() => {
    if (connected && amHost && !isSpectator && phase === 'idle') armRound(round);
  }, [connected, amHost, isSpectator, phase, round, armRound]);

  // If a racer leaves mid-round, re-check resolution against the remaining field.
  useEffect(() => {
    if (!amHost) return;
    if (phase !== 'armed' && phase !== 'go' && phase !== 'tapped') return;
    if (players.length === 0) return;
    maybeResolve(round);
  }, [amHost, phase, players, round, maybeResolve]);

  const tap = () => {
    if (isSpectator) return;
    if (phase !== 'armed' && phase !== 'go') return;
    const ms =
      phase === 'go' && goTimeRef.current != null
        ? performance.now() - goTimeRef.current
        : FALSE_START;
    setMyMs(ms);
    setPhase('tapped');

    if (isFalseStart(ms)) {
      playCue('error');
      if (!reduced) hapticError();
    } else {
      playCue('select');
    }

    if (amHost) {
      // The host records its own tap locally and checks for resolution.
      roundTapsRef.current = { ...roundTapsRef.current, [myId]: ms };
      maybeResolve(round);
    } else {
      send({ kind: 'tap', round, ms });
    }
  };

  // Drive the green-window countdown ring while waiting for this client's tap.
  useEffect(() => {
    if (phase !== 'go' || reduced) {
      setGoProgress(1);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const frac = Math.max(0, 1 - (performance.now() - start) / GO_WINDOW_MS);
      setGoProgress(frac);
      if (frac > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, round, reduced]);

  // React to a resolved round: play cues, then advance or finish.
  useEffect(() => {
    if (phase !== 'result' || !currentResult) return;
    const iWon = currentResult.winnerId === myId;
    if (!isSpectator) {
      if (currentResult.over) {
        // Final-round cue is handled by the 'over' effect below.
      } else if (iWon) {
        playCue('win');
      } else if (currentResult.winnerId) {
        playCue('lose');
      } else {
        playCue('draw');
      }
    }

    const timer = setTimeout(() => {
      if (currentResult.over) {
        setPhase('over');
      } else {
        const next = round + 1;
        setRound(next);
        setMyMs(null);
        goTimeRef.current = null;
        roundTapsRef.current = {};
        // Host re-arms; everyone else waits for the next 'go'.
        if (amHost && !isSpectator) armRound(next);
        else setPhase('idle');
      }
    }, RESULT_MS);
    return () => clearTimeout(timer);
  }, [phase, currentResult, myId, round, amHost, isSpectator, armRound, playCue]);

  // On match over: celebratory cue/haptic for players, and host reports once.
  const iAmMatchWinner = useMemo(() => {
    if (phase !== 'over') return false;
    const top = Math.max(0, ...Object.values(scores));
    return top > 0 && scores[myId] === top;
  }, [phase, scores, myId]);

  useEffect(() => {
    if (phase !== 'over') return;
    if (!isSpectator) {
      if (iAmMatchWinner) {
        playCue('win');
        if (!reduced) hapticSuccess();
      } else {
        playCue('lose');
        if (!reduced) hapticError();
      }
    }
    if (amHost && !reportedRef.current) {
      reportedRef.current = true;
      const filled: Record<string, number> = {};
      for (const p of players) filled[p.id] = scores[p.id] ?? 0;
      const places = placementsByScore(filled);
      void report(
        players.map((p) => ({
          peerId: p.id,
          placement: places[p.id] ?? players.length,
          score: filled[p.id],
        })),
      );
    }
  }, [phase, isSpectator, iAmMatchWinner, reduced, amHost, players, scores, report, playCue]);

  // Clean up any pending arm timer on unmount.
  useEffect(() => clearArmTimer, [clearArmTimer]);

  const rematch = () => {
    resetMatch();
    send({ kind: 'rematch' });
  };

  const winnerName = currentResult?.winnerId
    ? (players.find((p) => p.id === currentResult.winnerId)?.name ?? t.partner)
    : null;
  const iWonRound = currentResult?.winnerId === myId;
  const showResult = phase === 'result' && !!currentResult;
  const roundTitle = isSpectator
    ? winnerName
      ? t.peerWins(winnerName)
      : t.deadHeat
    : iWonRound
      ? t.youTookIt
      : winnerName
        ? t.peerWasFaster(winnerName)
        : t.deadHeat;
  useAnnounceResult(showResult ? roundTitle : null);

  if (!connected && !isSpectator) {
    return <WaitingForPeer message={arcade.waitingReconnect(peer?.name ?? t.partner)} />;
  }

  const nPlayer = players.length > 2;

  // ---- End of match ---------------------------------------------------------
  if (phase === 'over') {
    return (
      <MatchOver
        players={players}
        scores={scores}
        results={results}
        myId={myId}
        isSpectator={isSpectator}
        celebrate={iAmMatchWinner}
        strings={t}
        onRematch={rematch}
      />
    );
  }

  // ---- In-progress view -----------------------------------------------------
  const ordered = orderByScore(players, scores, myId);

  return (
    <GameBody>
      <Ladder ordered={ordered} scores={scores} myId={myId} nPlayer={nPlayer} strings={t} />
      <p className="text-center text-xs font-black uppercase tracking-[0.18em] text-ink3">
        {isSpectator
          ? t.liveRound(round + 1)
          : `${t.firstTo(WIN_TARGET)} · ${nPlayer ? t.fastestWins : t.tapWhenGreen}`}
      </p>

      <GameArena accent="#10b981">
        <TapZone
          phase={phase}
          myMs={myMs}
          goProgress={goProgress}
          isSpectator={isSpectator}
          reduced={reduced}
          onTap={tap}
          strings={t}
        />
      </GameArena>

      {showResult ? (
        <ResultBanner
          tone={
            isSpectator ? 'draw' : iWonRound ? 'win' : currentResult!.winnerId ? 'lose' : 'draw'
          }
          title={roundTitle}
          detail={<RoundTimes result={currentResult!} players={players} myId={myId} strings={t} />}
        />
      ) : (
        <div className="flex justify-center">
          <TurnBadge tone={phase === 'go' ? 'you' : 'wait'}>
            {isSpectator
              ? t.racersReady(players.length)
              : phase === 'go'
                ? t.goTap
                : phase === 'tapped'
                  ? nPlayer
                    ? t.waitingForYou
                    : t.waitingForPeer(peer?.name ?? t.partner)
                  : t.getReady}
          </TurnBadge>
        </div>
      )}
    </GameBody>
  );
}
