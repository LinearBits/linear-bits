import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hapticError, hapticSuccess } from '@linearbits/shared/ui/haptic';
import { getArcadeStrings, useGamesLocale } from '../../locale';
import { useGameRoom, type Peer } from '../../net/useGameRoom';
import { useGameChannel } from '../../net/useGameChannel';
import { useMatchReporter } from '../../net/useMatchReporter';
import { usePrefersReducedMotion } from '../../ui/hooks';
import { usePlayCue } from '../../../lib/utils/audio';
import {
  addRoundScores,
  matchOver,
  matchPlacements,
  npMatchOver,
  outcome,
  scoreRound,
  type Choice,
} from './logic';
import { getRpsStrings } from './strings';

type RpsMsg =
  | { kind: 'pick'; round: number; choice: Choice }
  | { kind: 'taunt'; emoji: string }
  | { kind: 'rematch' };

type Phase = 'pick' | 'countdown' | 'reveal' | 'over';

/** Seconds the 3-2-1 countdown runs before hands are revealed. */
export const COUNTDOWN_SECS = 3;
/** How long the revealed hands linger before the next round. */
const REVEAL_MS = 2000;
/** How long a taunt bubble floats over an opponent. */
const TAUNT_MS = 1600;

/**
 * One Rock Paper Scissors match: every seat's relayed picks, the 3-2-1 reveal,
 * taunts, scoring, and the one-shot result report. Every client scores the same
 * relayed picks, so all of them agree without a host snapshot.
 */
export function useRpsMatch() {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const strings = useMemo(() => getRpsStrings(locale), [locale]);
  const arcade = useMemo(() => getArcadeStrings(locale), [locale]);
  const reduced = usePrefersReducedMotion();

  const { self, peer, players, connected, isSpectator } = useGameRoom();
  const { report } = useMatchReporter('rock-paper-scissors');

  // Everyone holding a player seat, in stable seat order.
  const roster = players;
  const isNPlayer = roster.length > 2;

  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>('pick');
  const [myPick, setMyPick] = useState<Choice | null>(null);
  // Picks collected per round, keyed by round then peer id — every client
  // computes identical scores from the same relayed picks.
  const [picksByRound, setPicksByRound] = useState<Record<number, Record<string, Choice>>>({});
  // Running totals keyed by peer id (used for both 2p and N-player).
  const [scores, setScores] = useState<Record<string, number>>({});
  // Countdown value that ticks 3 → 2 → 1 before a reveal.
  const [count, setCount] = useState(COUNTDOWN_SECS);
  // Transient taunt bubbles keyed by the peer who flung them.
  const [taunts, setTaunts] = useState<Record<string, string>>({});
  const [fireConfetti, setFireConfetti] = useState(false);
  // The seats as the last round ended: the result stays theirs if one of them leaves.
  const [finalRoster, setFinalRoster] = useState<Peer[] | null>(null);

  const reportedRef = useRef(false);
  const tauntTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const roundRef = useRef(round);
  roundRef.current = round;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const scoresRef = useRef(scores);
  scoresRef.current = scores;
  const rosterRef = useRef(roster);
  rosterRef.current = roster;
  const picksByRoundRef = useRef(picksByRound);
  picksByRoundRef.current = picksByRound;

  const resetMatch = useCallback(() => {
    Object.values(tauntTimers.current).forEach(clearTimeout);
    tauntTimers.current = {};
    setRound(0);
    setPhase('pick');
    setMyPick(null);
    setPicksByRound({});
    setScores({});
    setCount(COUNTDOWN_SECS);
    setTaunts({});
    setFireConfetti(false);
    setFinalRoster(null);
    reportedRef.current = false;
  }, []);

  // Clear any pending taunt timers on unmount.
  useEffect(() => {
    const timers = tauntTimers.current;
    return () => Object.values(timers).forEach(clearTimeout);
  }, []);

  const showTaunt = useCallback(
    (id: string, emoji: string) => {
      setTaunts((prev) => ({ ...prev, [id]: emoji }));
      playCue('reaction');
      clearTimeout(tauntTimers.current[id]);
      tauntTimers.current[id] = setTimeout(() => {
        setTaunts((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }, TAUNT_MS);
    },
    [playCue],
  );

  const send = useGameChannel<RpsMsg>((msg, fromId) => {
    if (msg.kind === 'pick') {
      if (phaseRef.current !== 'pick' || msg.round !== roundRef.current) return;
      if (!rosterRef.current.some((p) => p.id === fromId)) return;
      if (msg.choice !== 'rock' && msg.choice !== 'paper' && msg.choice !== 'scissors') return;
      setPicksByRound((prev) => {
        const existing = prev[msg.round] ?? {};
        if (fromId in existing) return prev;
        return {
          ...prev,
          [msg.round]: { ...existing, [fromId]: msg.choice },
        };
      });
    } else if (msg.kind === 'taunt') {
      showTaunt(fromId, msg.emoji);
    } else if (msg.kind === 'rematch') {
      resetMatch();
    }
  });

  // Reset locale mid-game like Mind Meld, keeping every client aligned.
  const prevLocaleRef = useRef(locale);
  useEffect(() => {
    if (prevLocaleRef.current === locale) return;
    prevLocaleRef.current = locale;
    if (round === 0 && myPick === null && phase === 'pick') return;
    resetMatch();
    send({ kind: 'rematch' });
  }, [locale, round, myPick, phase, resetMatch, send]);

  // Picks for the active round, and how many active players have locked in.
  const roundPicks = useMemo(() => picksByRound[round] ?? {}, [picksByRound, round]);
  const lockedCount = Object.keys(roundPicks).filter((id) =>
    roster.some((p) => p.id === id),
  ).length;
  const allLockedIn = roster.length >= 2 && lockedCount >= roster.length;

  // Once every seat has thrown, count down before revealing.
  useEffect(() => {
    if (phase !== 'pick' || !allLockedIn) return;
    setCount(COUNTDOWN_SECS);
    setPhase('countdown');
  }, [phase, allLockedIn]);

  // 3-2-1 countdown, then flip to reveal and score the round.
  useEffect(() => {
    if (phase !== 'countdown') return;
    playCue('countdown');
    let n = COUNTDOWN_SECS;
    const tick = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(tick);
        playCue('go');
        scoreThisRound();
        setPhase('reveal');
      } else {
        setCount(n);
        playCue('countdown');
      }
    }, 700);
    return () => clearInterval(tick);
    // scoreThisRound closes over current round/picks; re-run only on phase change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const scoreThisRound = useCallback(() => {
    const picks = picksByRoundRef.current[roundRef.current] ?? {};
    // Only score seats still present so a dropout can't skew the field.
    const active: Record<string, Choice> = {};
    for (const p of rosterRef.current) {
      const pick = picks[p.id];
      if (pick) active[p.id] = pick;
    }
    const roundPts = scoreRound(active);
    setScores((prev) => addRoundScores(prev, roundPts));
  }, []);

  // Feedback + auto-advance once a reveal has been shown for a beat.
  useEffect(() => {
    if (phase !== 'reveal') return;

    // Local win/lose feel for this round (2-player uses head-to-head outcome).
    if (self && peer && !isNPlayer) {
      const mine = roundPicks[self.id];
      const theirs = roundPicks[peer.id];
      if (mine && theirs) {
        const o = outcome(mine, theirs);
        if (o === 'win') hapticSuccess();
        else if (o === 'lose') hapticError();
      }
    }

    const t = setTimeout(() => {
      // Scored by seat, not by self and peer: a spectator holds neither seat.
      const [first, second] = rosterRef.current;
      const done = isNPlayer
        ? npMatchOver(roundRef.current + 1)
        : matchOver(
            scoresRef.current[first?.id ?? ''] ?? 0,
            scoresRef.current[second?.id ?? ''] ?? 0,
          );
      if (done) {
        setFinalRoster(rosterRef.current);
        setPhase('over');
      } else {
        setRound((r) => r + 1);
        setMyPick(null);
        setPhase('pick');
      }
    }, REVEAL_MS);
    return () => clearTimeout(t);
  }, [phase, self, peer, isNPlayer, roundPicks]);

  // Final placements + one-shot reporting + confetti on match over.
  const field = finalRoster ?? roster;
  const placements = useMemo(() => {
    const filled: Record<string, number> = {};
    for (const p of field) filled[p.id] = scores[p.id] ?? 0;
    return matchPlacements(filled);
  }, [field, scores]);

  const myPlacement = self ? (placements.find((p) => p.id === self.id)?.placement ?? null) : null;
  const iWon = myPlacement === 1;

  useEffect(() => {
    if (phase !== 'over') return;
    if (iWon && !isSpectator) {
      setFireConfetti(true);
      playCue('win');
      hapticSuccess();
    } else if (!isSpectator) {
      playCue('lose');
      hapticError();
    }
    if (reportedRef.current) return;
    reportedRef.current = true;
    void report(placements.map((p) => ({ peerId: p.id, placement: p.placement, score: p.score })));
  }, [phase, iWon, isSpectator, placements, report, playCue]);

  const pick = (c: Choice) => {
    if (isSpectator || myPick || phase !== 'pick' || !self) return;
    setMyPick(c);
    playCue('select');
    // Record locally too so single-client scoring never waits on our own relay.
    setPicksByRound((prev) => ({
      ...prev,
      [round]: { ...(prev[round] ?? {}), [self.id]: c },
    }));
    send({ kind: 'pick', round, choice: c });
  };

  const flingTaunt = (emoji: string) => {
    if (isSpectator || !self) return;
    showTaunt(self.id, emoji);
    send({ kind: 'taunt', emoji });
  };

  const rematch = () => {
    resetMatch();
    send({ kind: 'rematch' });
  };

  return {
    strings,
    arcade,
    reduced,
    self,
    peer,
    connected,
    isSpectator,
    roster: field,
    isNPlayer: field.length > 2,
    round,
    phase,
    myPick,
    scores,
    count,
    taunts,
    fireConfetti,
    roundPicks,
    lockedCount,
    placements,
    myPlacement,
    iWon,
    pick,
    flingTaunt,
    rematch,
  };
}
