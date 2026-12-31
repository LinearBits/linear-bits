import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Confetti, CountdownRing } from '../../ui/effects';
import { usePrefersReducedMotion } from '../../ui/hooks';
import {
  ChoiceCard,
  GameArena,
  GameBody,
  ResultBanner,
  TouchButton,
  TurnBadge,
  WaitingForPeer,
} from '../../ui/gamesUi';
import { usePlayCue } from '../../../lib/utils/audio';
import { hapticSuccess } from '@linearbits/shared/ui/haptic';
import { SpectatorNote, SummaryCue } from '../shared/GameChrome';
import { useAnnounceResult, useReclaimFocus } from '../shared/a11y';
import { useDeadlineCountdown } from '../shared/deadline';
import {
  compatibilityKey,
  compatibilityKeyFromRatio,
  freshMeldState,
  groupSyncPercent,
  isMeldState,
  matchedRounds,
  revealedRoundRows,
  roundPicks,
  roundSynced,
  type MeldChoice,
  type MeldState,
} from './logic';
import { HistoryList, Progress, PromptCard, ReadOnlyOptions, RevealGrid } from './MindMeldParts';
import { getMeldPrompts } from './prompts';
import { getMindMeldStrings } from './strings';

/** Wire messages. Players relay picks; the host relays a rematch reset. */
type MeldMsg = { kind: 'answer'; round: number; choice: MeldChoice } | { kind: 'rematch' };

/** Nested under room shared state so we keep game/started/locale metadata. */
const MELD_STATE_KEY = 'meld';

const REVEAL_MS = 2200;
const ROUND_MS = 12000;

export function MindMeld() {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const strings = useMemo(() => getMindMeldStrings(locale), [locale]);
  const arcade = useMemo(() => getArcadeStrings(locale), [locale]);
  const prompts = useMemo(() => getMeldPrompts(locale), [locale]);
  const total = prompts.length;

  const { self, peer, players, connected, role, isSpectator, publishState, sharedState } =
    useGameRoom();
  const { report } = useMatchReporter('mind-meld');

  const isHost = role === 'host';
  const isGroup = players.length > 2;

  // The host owns `state` locally and publishes it; guests/spectators read it
  // from sharedState. publishState also updates the host's own copy, so a single
  // `state` value is the source of truth on every client.
  const [state, setState] = useState<MeldState>(freshMeldState);
  const sharedStateRef = useSharedStateRef(sharedState);

  useAdoptNestedState(sharedState, MELD_STATE_KEY, isMeldState, setState, isHost);

  usePublishState(isHost, [state], () => {
    publishState(mergeNestedRoomState(sharedStateRef.current, MELD_STATE_KEY, state));
  });

  const resetMatch = useCallback(() => {
    setState(freshMeldState());
  }, []);

  // Record a pick. Host applies it straight to authoritative state; guests relay
  // it up and optimistically show their own selection.
  const recordAnswer = useCallback((round: number, peerId: string, choice: MeldChoice) => {
    setState((prev) => {
      if (prev.phase !== 'answer' || round !== prev.round) return prev;
      const row = prev.answers[round] ?? {};
      if (peerId in row) return prev; // one pick per player per round
      const next: MeldState = {
        ...prev,
        answers: { ...prev.answers, [round]: { ...row, [peerId]: choice } },
      };
      return next;
    });
  }, []);

  const send = useGameChannel<MeldMsg>((msg, fromId) => {
    if (msg.kind === 'answer') {
      if (!isHost) return;
      if (!players.some((p) => p.id === fromId)) return;
      if (msg.choice !== 0 && msg.choice !== 1) return;
      recordAnswer(msg.round, fromId, msg.choice);
    } else if (msg.kind === 'rematch') {
      // Non-hosts follow the host's reset even before its state echo lands.
      if (!isHost) setState(freshMeldState());
    }
  });

  // Reset when locale changes mid-game so prompt text stays aligned with round
  // state. Only the host re-broadcasts, to avoid a reset storm.
  const prevLocaleRef = useRef(locale);
  useEffect(() => {
    if (prevLocaleRef.current === locale) return;
    prevLocaleRef.current = locale;
    const untouched =
      state.round === 0 && state.phase === 'answer' && Object.keys(state.answers).length === 0;
    if (untouched) return;
    if (isHost) {
      resetMatch();
      send({ kind: 'rematch' });
    }
  }, [locale, state, isHost, resetMatch, send]);

  const myId = self?.id ?? '';
  const myPick: MeldChoice | null =
    myId && myId in (state.answers[state.round] ?? {})
      ? (state.answers[state.round]?.[myId] ?? null)
      : null;

  // --- Host: open a fresh answer window whenever we enter the answer phase.
  useEffect(() => {
    if (!isHost) return;
    setState((prev) => {
      if (prev.phase !== 'answer' || prev.deadline !== null) return prev;
      return { ...prev, deadline: Date.now() + ROUND_MS };
    });
  }, [isHost, state.phase, state.round]);

  // --- Host: flip to reveal once every player has answered, or when time runs out.
  useEffect(() => {
    if (!isHost) return;
    const tryAdvance = () => {
      setState((prev) => {
        if (prev.phase !== 'answer') return prev;
        const row = prev.answers[prev.round] ?? {};
        const everyone = players.length > 0 && players.every((p) => p.id in row);
        const expired = prev.deadline !== null && Date.now() >= prev.deadline;
        if (!everyone && !expired) return prev;
        return { ...prev, phase: 'reveal', deadline: null };
      });
    };
    tryAdvance();
    const id = setInterval(tryAdvance, 250);
    return () => clearInterval(id);
  }, [isHost, state.phase, players]);

  // --- Host: hold the reveal for a beat, then advance or end the match.
  useEffect(() => {
    if (!isHost || state.phase !== 'reveal') return;
    const t = setTimeout(() => {
      setState((prev) => {
        if (prev.phase !== 'reveal') return prev;
        if (prev.round + 1 >= total) {
          return { ...prev, phase: 'over', deadline: null };
        }
        return { ...prev, round: prev.round + 1, phase: 'answer', deadline: null };
      });
    }, REVEAL_MS);
    return () => clearTimeout(t);
  }, [isHost, state.phase, state.round, total]);

  // --- Countdown ring progress (all clients derive it from the shared deadline).
  const { progress: timerProgress, secondsLeft } = useDeadlineCountdown(
    state.deadline,
    state.phase === 'answer',
    ROUND_MS,
  );

  // --- Per-round sound + haptic feedback on reveal (fires once per round).
  const revealedRoundRef = useRef(-1);
  useEffect(() => {
    if (state.phase !== 'reveal' || revealedRoundRef.current === state.round) return;
    revealedRoundRef.current = state.round;
    if (roundSynced(roundPicks(state, state.round, players), isGroup)) {
      playCue('select');
      hapticSuccess();
    } else {
      playCue('tick');
    }
  }, [state, players, isGroup, playCue]);
  // Re-arm the reveal detector when a new answer window opens.
  useEffect(() => {
    if (state.phase === 'answer') revealedRoundRef.current = -1;
  }, [state.phase]);

  // --- Scores. Two-player keeps the original matched-count; groups use sync %.
  const matchedCount = useMemo(() => matchedRounds(state, players, total), [state, players, total]);

  const revealedRounds = useMemo(
    () => revealedRoundRows(state, players, total),
    [state, players, total],
  );

  const syncPercent = useMemo(() => groupSyncPercent(revealedRounds), [revealedRounds]);

  // History of in-sync prompts (matched in 2-player, high plurality in groups).
  const history = useMemo(
    () =>
      revealedRounds.flatMap((picks, r) =>
        roundSynced(picks, isGroup) ? [{ round: r, label: prompts[r]?.q ?? '' }] : [],
      ),
    [revealedRounds, prompts, isGroup],
  );

  const answer = (c: MeldChoice) => {
    if (isSpectator || myPick !== null || state.phase !== 'answer') return;
    playCue('click');
    if (isHost) {
      recordAnswer(state.round, myId, c);
    } else {
      // Optimistically show our own pick, then let the host's echo confirm it.
      setState((prev) => {
        if (prev.phase !== 'answer') return prev;
        const row = prev.answers[prev.round] ?? {};
        return { ...prev, answers: { ...prev.answers, [prev.round]: { ...row, [myId]: c } } };
      });
      send({ kind: 'answer', round: state.round, choice: c });
    }
  };

  const rematch = () => {
    if (!isHost) return;
    playCue('click');
    resetMatch();
    send({ kind: 'rematch' });
  };

  // --- Match reporting (cooperative): report once when the match ends.
  const reportedRef = useRef(false);
  useEffect(() => {
    if (state.phase !== 'over') {
      reportedRef.current = false;
      return;
    }
    if (reportedRef.current) return;
    reportedRef.current = true;
    const finalSync = isGroup
      ? syncPercent
      : total > 0
        ? Math.round((matchedCount / total) * 100)
        : 0;
    // Cooperative: everyone shares placement 1, scored by the group's sync %.
    void report(
      players.map((p) => ({ peerId: p.id, placement: 1, score: finalSync })),
      { metadata: { sync: finalSync } },
    );
  }, [state.phase, isGroup, syncPercent, matchedCount, total, players, report]);

  const reduced = usePrefersReducedMotion();

  const ratio = isGroup ? syncPercent / 100 : total > 0 ? matchedCount / total : 0;
  const summaryTitle = isGroup
    ? strings.groupSyncTitle(Math.round(ratio * 100))
    : strings.inSyncTitle(matchedCount, total);
  useAnnounceResult(state.phase === 'over' ? summaryTitle : null);

  const myPickOpen = state.phase === 'answer' && myPick === null && !isSpectator;
  const optionsRef = useRef<HTMLDivElement>(null);
  const rematchRef = useRef<HTMLButtonElement>(null);
  useReclaimFocus(optionsRef, myPickOpen, state.round);
  useReclaimFocus(rematchRef, state.phase === 'over' && isHost);

  if (!connected && !isSpectator) {
    return <WaitingForPeer message={arcade.waitingReconnect(peer?.name ?? strings.partner)} />;
  }

  const peerName = peer?.name ?? strings.partner;

  // ---- End-of-match summary. ----
  if (state.phase === 'over') {
    const labelKey = isGroup
      ? compatibilityKeyFromRatio(ratio)
      : compatibilityKey(matchedCount, total);
    return (
      <GameBody>
        <Confetti fire={ratio >= 0.8} />
        <SummaryCue ratio={ratio} winAt={0.8} reduced={reduced} />
        <Progress
          state={state}
          total={total}
          isGroup={isGroup}
          matchedCount={matchedCount}
          syncPercent={syncPercent}
          strings={strings}
        />
        <ResultBanner
          tone={ratio >= 0.8 ? 'win' : ratio >= 0.5 ? 'draw' : 'lose'}
          title={summaryTitle}
          detail={strings.compatibility[labelKey]}
        />
        <HistoryList history={history} strings={strings} />
        {isHost ? (
          <TouchButton
            ref={rematchRef}
            variant="primary"
            size="md"
            className="w-full"
            onClick={rematch}
          >
            {strings.playAgain}
          </TouchButton>
        ) : (
          <SpectatorNote large>{strings.spectatorWaiting}</SpectatorNote>
        )}
      </GameBody>
    );
  }

  const prompt = prompts[state.round];
  if (!prompt) return null;
  const options: { choice: MeldChoice; label: string }[] = [
    { choice: 0, label: prompt.a },
    { choice: 1, label: prompt.b },
  ];

  const picks = roundPicks(state, state.round, players);
  const answeredCount = picks.filter((p) => p !== null).length;

  // Spectators (and any non-answering view) get a clean read-only reveal grid.
  const showReveal = state.phase === 'reveal';

  return (
    <GameBody className="relative">
      <Progress
        state={state}
        total={total}
        isGroup={isGroup}
        matchedCount={matchedCount}
        syncPercent={syncPercent}
        strings={strings}
      />

      <GameArena accent="#8b5cf6">
        <PromptCard question={prompt.q} hint={strings.thisOrThat} />

        {showReveal ? (
          <RevealGrid
            players={players}
            picks={picks}
            prompt={prompt}
            isGroup={isGroup}
            reduced={reduced}
            strings={strings}
          />
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="flex w-full items-center justify-between px-0.5">
              <CountdownRing
                progress={timerProgress}
                size={36}
                tone={secondsLeft <= 3 ? 'bad' : 'accent'}
                label={String(secondsLeft)}
              />
              {isSpectator ? (
                <TurnBadge tone="wait">
                  {isGroup ? strings.answered(answeredCount, players.length) : strings.spectating}
                </TurnBadge>
              ) : (
                <TurnBadge tone={myPick !== null ? 'wait' : 'you'}>
                  {myPick !== null
                    ? isGroup
                      ? strings.answered(answeredCount, players.length)
                      : strings.waitingFor(peerName)
                    : strings.pickTogether}
                </TurnBadge>
              )}
            </div>

            {isSpectator ? (
              <ReadOnlyOptions options={options} />
            ) : (
              <div ref={optionsRef} className="grid w-full grid-cols-2 gap-2">
                {options.map((o) => (
                  <ChoiceCard
                    key={o.choice}
                    selected={myPick === o.choice}
                    disabled={myPick !== null}
                    onClick={() => answer(o.choice)}
                  >
                    <span className="text-xs font-black leading-tight">{o.label}</span>
                  </ChoiceCard>
                ))}
              </div>
            )}
          </div>
        )}
      </GameArena>
    </GameBody>
  );
}
