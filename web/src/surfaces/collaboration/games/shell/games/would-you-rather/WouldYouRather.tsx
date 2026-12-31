import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { usePlayCue } from '../../../lib/utils/audio';
import { hapticError, hapticSuccess } from '@linearbits/shared/ui/haptic';
import { SpectatorNote, SummaryCue } from '../shared/GameChrome';
import { useDeadlineCountdown } from '../shared/deadline';
import { MATCH_TONE } from '../shared/chrome';
import { useAnnounceResult, useReclaimFocus } from '../shared/a11y';
import { getArcadeStrings, useGamesLocale } from '../../locale';
import { useGameRoom } from '../../net/useGameRoom';
import { useGameChannel } from '../../net/useGameChannel';
import { useMatchReporter } from '../../net/useMatchReporter';
import { usePublishState } from '@linearbits/realtime';
import {
  mergeNestedRoomState,
  useAdoptNestedState,
  useSharedStateRef,
} from '../../net/nestedRoomState';
import { Confetti } from '../../ui/effects';
import { usePrefersReducedMotion } from '../../ui/hooks';
import {
  GameArena,
  GameBody,
  ResultBanner,
  RoundProgress,
  TouchButton,
  WaitingForPeer,
} from '../../ui/gamesUi';
import {
  ROUND_MS,
  REVEAL_MS,
  freshState,
  startGame,
  isMatch,
  computeRoundDeltas,
  applyDeltas,
  compatLabel,
  isWyrState,
  matchedSoFar,
  type WyrChoice,
  type WyrState,
} from './logic';
import type { WyrCategory } from './prompts';
import { getWouldYouRatherStrings } from './strings';
import {
  CategoryPicker,
  HeartMeter,
  PickingPanel,
  RevealPanel,
  ScoreBoard,
} from './WouldYouRatherParts';

type WyrMsg =
  | { kind: 'answer'; round: number; choice: WyrChoice }
  | { kind: 'rematch' }
  | { kind: 'start'; seed: number; categories: WyrCategory[] };

const WYR_STATE_KEY = 'wyr';

export function WouldYouRather() {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const s = useMemo(() => getWouldYouRatherStrings(locale), [locale]);
  const arcade = useMemo(() => getArcadeStrings(locale), [locale]);
  const { self, peer, players, connected, role, isSpectator, publishState, sharedState } =
    useGameRoom();
  const { report } = useMatchReporter('would-you-rather');
  const isHost = role === 'host';
  const reduced = usePrefersReducedMotion();

  const [state, setState] = useState<WyrState>(freshState);
  const sharedStateRef = useSharedStateRef(sharedState);

  useAdoptNestedState(sharedState, WYR_STATE_KEY, isWyrState, setState, isHost);

  usePublishState(isHost, [state], () => {
    publishState(mergeNestedRoomState(sharedStateRef.current, WYR_STATE_KEY, state));
  });

  const recordAnswer = useCallback((round: number, peerId: string, choice: WyrChoice) => {
    setState((prev) => {
      if (prev.phase !== 'picking' || round !== prev.round) return prev;
      const row = prev.answers[round] ?? {};
      if (peerId in row) return prev;
      return { ...prev, answers: { ...prev.answers, [round]: { ...row, [peerId]: choice } } };
    });
  }, []);

  const send = useGameChannel<WyrMsg>((msg, fromId) => {
    if (msg.kind === 'answer') {
      if (!isHost) return;
      if (!players.some((p) => p.id === fromId)) return;
      if (msg.choice !== 'a' && msg.choice !== 'b') return;
      recordAnswer(msg.round, fromId, msg.choice);
    } else if (msg.kind === 'rematch') {
      if (!isHost) setState(freshState());
    } else if (msg.kind === 'start') {
      if (!isHost) {
        setState((prev) => ({
          ...prev,
          ...startGame(msg.categories, msg.seed),
        }));
      }
    }
  });

  // --- Host: open a deadline when we enter the picking phase ---
  useEffect(() => {
    if (!isHost) return;
    setState((prev) => {
      if (prev.phase !== 'picking' || prev.deadline !== null) return prev;
      return { ...prev, deadline: Date.now() + ROUND_MS };
    });
  }, [isHost, state.phase, state.round]);

  // --- Host: advance round when everyone answered or time runs out ---
  useEffect(() => {
    if (!isHost) return;
    const playerIds = players.map((p) => p.id);
    const tryAdvance = () => {
      setState((prev) => {
        if (prev.phase !== 'picking') return prev;
        const row = prev.answers[prev.round] ?? {};
        const everyone = playerIds.length > 0 && playerIds.every((id) => id in row);
        const expired = prev.deadline !== null && Date.now() >= prev.deadline;
        if (!everyone && !expired) return prev;
        const deltas = computeRoundDeltas(row, playerIds);
        const newScores = applyDeltas(prev.scores, deltas);
        return { ...prev, phase: 'reveal', deadline: null, scores: newScores };
      });
    };
    tryAdvance();
    const id = setInterval(tryAdvance, 200);
    return () => clearInterval(id);
  }, [isHost, state.phase, players]);

  // --- Host: hold reveal then advance or end ---
  useEffect(() => {
    if (!isHost || state.phase !== 'reveal') return;
    const t = setTimeout(() => {
      setState((prev) => {
        if (prev.phase !== 'reveal') return prev;
        if (prev.round + 1 >= prev.prompts.length) {
          return { ...prev, phase: 'over' };
        }
        return { ...prev, round: prev.round + 1, phase: 'picking', deadline: null };
      });
    }, REVEAL_MS);
    return () => clearTimeout(t);
  }, [isHost, state.phase, state.round]);

  // --- Countdown ring (all clients derive from shared deadline) ---
  const { progress: timerProgress, secondsLeft } = useDeadlineCountdown(
    state.deadline,
    state.phase === 'picking',
    ROUND_MS,
  );

  // --- Sound + haptic on reveal ---
  const revealedRef = useRef(-1);
  useEffect(() => {
    if (state.phase !== 'reveal' || revealedRef.current === state.round) return;
    revealedRef.current = state.round;
    const playerIds = players.map((p) => p.id);
    const row = state.answers[state.round] ?? {};
    if (isMatch(row, playerIds)) {
      playCue('select');
      hapticSuccess();
    } else {
      playCue('tick');
      hapticError();
    }
  }, [state, players, playCue]);
  useEffect(() => {
    if (state.phase === 'picking') revealedRef.current = -1;
  }, [state.phase]);

  // --- Derived ---
  const myId = self?.id ?? '';
  const myPick =
    myId && state.phase !== 'category-pick'
      ? ((state.answers[state.round] ?? {})[myId] ?? null)
      : null;

  const matchCount = useMemo(
    () =>
      matchedSoFar(
        state,
        players.map((p) => p.id),
      ),
    [state, players],
  );

  // --- Match reporting ---
  const reportedRef = useRef(false);
  useEffect(() => {
    if (state.phase !== 'over') {
      reportedRef.current = false;
      return;
    }
    if (reportedRef.current) return;
    reportedRef.current = true;
    const sorted = [...players].sort(
      (a, b) => (state.scores[b.id] ?? 0) - (state.scores[a.id] ?? 0),
    );
    let placement = 0;
    let prevScore: number | null = null;
    void report(
      sorted.map((p, index) => {
        const score = state.scores[p.id] ?? 0;
        if (score !== prevScore) {
          placement = index + 1;
          prevScore = score;
        }
        return { peerId: p.id, placement, score };
      }),
    );
  }, [state.phase, state.scores, players, report]);

  // --- Rematch ---
  const rematch = () => {
    if (!isHost) return;
    playCue('click');
    const next = freshState();
    setState(next);
    send({ kind: 'rematch' });
  };

  const total = state.prompts.length;
  useAnnounceResult(state.phase === 'over' ? s.finalTitle(matchCount, total) : null);
  const rematchRef = useRef<HTMLButtonElement>(null);
  useReclaimFocus(rematchRef, state.phase === 'over' && isHost);

  if (!connected && !isSpectator) {
    return <WaitingForPeer message={arcade.waitingReconnect(peer?.name ?? s.partner)} />;
  }

  // ---- Category picker (host only at game start) ----
  if (state.phase === 'category-pick') {
    return (
      <CategoryPicker
        strings={s}
        isHost={isHost}
        onStart={(cats) => {
          const seed = Date.now() & 0xffffffff;
          const partial = startGame(cats, seed);
          setState((prev) => ({ ...prev, ...partial }));
          send({ kind: 'start', seed, categories: cats });
        }}
      />
    );
  }

  const prompt = state.prompts[state.round];
  const playerIds = players.map((p) => p.id);

  // ---- End screen ----
  if (state.phase === 'over') {
    const ratio = total > 0 ? matchCount / total : 0;
    const label = compatLabel(matchCount, total);
    return (
      <GameBody>
        <Confetti fire={ratio >= 0.75} />
        <SummaryCue ratio={ratio} winAt={0.75} reduced={reduced} />
        <HeartMeter matched={matchCount} total={total} label={s.matchesOf(matchCount, total)} />
        <ResultBanner
          tone={ratio >= 0.75 ? 'win' : ratio >= 0.5 ? 'draw' : 'lose'}
          title={s.finalTitle(matchCount, total)}
          detail={s.compat[label]}
        />
        <ScoreBoard players={players} scores={state.scores} title={s.scoreLabel} />
        {isHost ? (
          <TouchButton
            ref={rematchRef}
            variant="primary"
            size="md"
            className="w-full"
            onClick={rematch}
          >
            {s.playAgain}
          </TouchButton>
        ) : (
          <SpectatorNote large>{s.spectatorWaiting}</SpectatorNote>
        )}
      </GameBody>
    );
  }

  if (!prompt) return null;

  const row = state.answers[state.round] ?? {};
  const showReveal = state.phase === 'reveal';

  return (
    <GameBody>
      <RoundProgress
        current={state.round + 1}
        total={state.prompts.length}
        badge={
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 font-mono text-[length:var(--fs-2xs)] font-black',
              MATCH_TONE,
            )}
          >
            {s.matchCount(matchCount)}
          </span>
        }
      />

      <GameArena accent="#e879a0">
        <div className="rounded-[1.35rem] border border-pink-300/35 bg-gradient-to-br from-pink-50/95 via-panel/78 to-cyan-50/75 p-4 text-center shadow-sm dark:border-pink-300/20 dark:from-pink-300/10 dark:to-cyan-300/10">
          <p className="mb-2 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.22em] text-pink-700 dark:text-pink-100">
            {s.wouldYouRather}
          </p>
          <p className="text-base font-black leading-snug text-ink">{prompt.a}</p>
          <div className="my-3 flex items-center gap-2">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-pink-300/70 rtl:bg-gradient-to-l" />
            <span className="rounded-full bg-panel/80 px-2 py-0.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide text-ink3 shadow-sm">
              {s.orLabel}
            </span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-cyan-300/70 rtl:bg-gradient-to-r" />
          </div>
          <p className="text-base font-black leading-snug text-ink">{prompt.b}</p>
        </div>

        {showReveal ? (
          <RevealPanel strings={s} players={players} row={row} prompt={prompt} reduced={reduced} />
        ) : (
          <PickingPanel
            strings={s}
            isSpectator={isSpectator}
            myPick={myPick}
            timerProgress={timerProgress}
            secondsLeft={secondsLeft}
            peerName={peer?.name ?? s.partner}
            answeredCount={Object.keys(row).filter((id) => playerIds.includes(id)).length}
            total={players.length}
            prompt={prompt}
            onPick={(choice) => {
              if (isSpectator || myPick !== null || state.phase !== 'picking') return;
              playCue('click');
              if (isHost) {
                recordAnswer(state.round, myId, choice);
              } else {
                setState((prev) => {
                  if (prev.phase !== 'picking') return prev;
                  const r = prev.answers[prev.round] ?? {};
                  return {
                    ...prev,
                    answers: { ...prev.answers, [prev.round]: { ...r, [myId]: choice } },
                  };
                });
                send({ kind: 'answer', round: state.round, choice });
              }
            }}
          />
        )}
      </GameArena>
    </GameBody>
  );
}
