import { useEffect, useRef } from 'react';
import { EyeIcon, LockIcon } from 'lucide-react';
import {
  GameBody,
  GameArena,
  ResultBanner,
  TouchButton,
  TurnBadge,
  WaitingForPeer,
} from '../../ui/gamesUi';
import { Confetti, CountdownRing } from '../../ui/effects';
import { usePrefersReducedMotion } from '../../ui/hooks';
import { usePlayCue } from '../../../lib/utils/audio';
import { hapticError, hapticSuccess } from '@linearbits/shared/ui/haptic';
import { clampNumber, decideWinner, MAX_NUMBER, MIN_NUMBER } from './logic';
import type { NumberDuelStrings } from './strings';
import {
  ND_TOTAL_ROUNDS,
  ND_TURN_SECONDS,
  useNumberDuelGame,
  type Attempt,
} from './useNumberDuelGame';
import { useCountdown } from '../../engine';
import { EYEBROW } from '../shared/chrome';
import { useAnnounceResult, useReclaimFocus } from '../shared/a11y';
import {
  Dial,
  GuessLog,
  HeatStrip,
  PhaseHeader,
  RangeTrack,
  RoundRecap,
  SpectatorSeat,
  WaitState,
} from './NumberDuelParts';
import { Scoreboard } from './NumberDuelScoreboard';

export function NumberDuel() {
  const vm = useNumberDuelGame();
  const {
    strings,
    arcade,
    connected,
    isSpectator,
    amHost,
    amKeeper,
    meName,
    peerName,
    round,
    phase,
    secret,
    num,
    setNum,
    attempts,
    pending,
    counts,
    fireConfetti,
    setFireConfetti,
    myCount,
    peerCount,
    lockSecret,
    submitGuess,
    rematch,
    spectatorSnapshot,
  } = vm;

  if (!connected && !isSpectator) {
    return <WaitingForPeer message={arcade.waitingReconnect(peerName)} />;
  }

  if (isSpectator) {
    return <SpectatorView strings={strings} snapshot={spectatorSnapshot} />;
  }

  const showScoreboard = phase !== 'over';
  const showPhaseHeader = phase !== 'over' && phase !== 'roundResult';

  return (
    <GameBody className="relative gap-3">
      <Confetti fire={fireConfetti} />

      {showScoreboard ? (
        <Scoreboard
          meName={meName}
          peerName={peerName}
          {...(myCount !== undefined ? { myCount } : {})}
          {...(peerCount !== undefined ? { peerCount } : {})}
          myGuessing={!amKeeper && phase !== 'waitingKeeper' && phase !== 'setup'}
          peerGuessing={amKeeper && phase === 'watching'}
          round={round}
          total={ND_TOTAL_ROUNDS}
          liveLabel={strings.live}
          versusLabel={strings.versus}
        />
      ) : null}

      {showPhaseHeader ? (
        <PhaseHeader
          round={round}
          total={ND_TOTAL_ROUNDS}
          amKeeper={amKeeper}
          peerName={peerName}
          phase={phase}
          strings={strings}
        />
      ) : null}

      {phase === 'setup' && (
        <GameArena accent="#6366f1">
          <Dial
            value={num}
            onChange={setNum}
            onCommit={lockSecret}
            label={strings.pickSecret}
            strings={strings}
          />
          <TouchButton
            variant="primary"
            size="md"
            className="w-full"
            icon={<LockIcon aria-hidden="true" className="h-4 w-4" />}
            onClick={lockSecret}
          >
            {strings.lockItIn}
          </TouchButton>
        </GameArena>
      )}

      {phase === 'waitingKeeper' && (
        <WaitState text={strings.keeperThinking(peerName, MIN_NUMBER, MAX_NUMBER)} />
      )}

      {phase === 'watching' && (
        <GameArena accent="#6366f1">
          <div className="flex items-center justify-between gap-2">
            <span className={EYEBROW}>{strings.yourSecret}</span>
            <span className="rounded-full border border-indigo-300/45 bg-indigo-50/85 px-3 py-1 font-mono text-lg font-black tabular-nums text-indigo-700 shadow-sm dark:border-indigo-300/20 dark:bg-indigo-300/10 dark:text-indigo-100">
              {secret}
            </span>
          </div>
          <p className="text-center text-xs font-semibold text-ink2">
            {strings.peerIsGuessing(peerName, attempts.length)}
          </p>
          <RangeTrack attempts={attempts} />
          <GuessLog attempts={attempts} strings={strings} />
        </GameArena>
      )}

      {phase === 'guessing' && (
        <GuessingArena
          num={num}
          onChange={setNum}
          onSubmit={submitGuess}
          pending={pending}
          attempts={attempts}
          strings={strings}
        />
      )}

      {phase === 'roundResult' && (
        <RoundRecap
          justGuessed={!amKeeper}
          {...(counts[round as 1 | 2] !== undefined ? { count: counts[round as 1 | 2] } : {})}
          peerName={peerName}
          strings={strings}
        />
      )}

      {phase === 'over' && (
        <Over
          amHost={amHost}
          counts={counts}
          peerName={peerName}
          onRematch={rematch}
          onWinFlourish={() => setFireConfetti(true)}
          strings={strings}
        />
      )}
    </GameBody>
  );
}

function GuessingArena({
  num,
  onChange,
  onSubmit,
  pending,
  attempts,
  strings,
}: {
  num: number;
  onChange: (n: number) => void;
  onSubmit: () => void;
  pending: boolean;
  attempts: Attempt[];
  strings: NumberDuelStrings;
}) {
  const reduced = usePrefersReducedMotion();
  const { remaining, progress } = useCountdown(ND_TURN_SECONDS, {
    resetKey: attempts.length,
    skip: reduced,
    onExpire: onSubmit,
  });

  const last = attempts[attempts.length - 1] ?? null;
  const timerTone = remaining <= 5 ? 'bad' : remaining <= 12 ? 'accent' : 'good';

  return (
    <GameArena accent="#6366f1">
      <div className="flex items-center justify-between gap-2">
        <span className={EYEBROW}>{strings.yourGuess}</span>
        {!reduced ? (
          <CountdownRing progress={progress} size={36} tone={timerTone} label={String(remaining)} />
        ) : (
          <span className="rounded-full bg-ink/5 px-2 py-1 font-mono text-xs font-black tabular-nums text-ink3">
            {strings.shortSeconds(remaining)}
          </span>
        )}
      </div>

      <RangeTrack attempts={attempts} dialed={clampNumber(num)} />
      <Dial
        value={num}
        onChange={onChange}
        onCommit={onSubmit}
        focusKey={attempts.length}
        strings={strings}
      />

      {last && last.result !== 'correct' ? <HeatStrip attempt={last} strings={strings} /> : null}
      <GuessLog attempts={attempts} strings={strings} />

      <TouchButton variant="primary" size="md" className="w-full" busy={pending} onClick={onSubmit}>
        {pending ? strings.checking : strings.guessCta(clampNumber(num))}
      </TouchButton>
    </GameArena>
  );
}

function Over({
  amHost,
  counts,
  peerName,
  onRematch,
  onWinFlourish,
  strings,
}: {
  amHost: boolean;
  counts: { 1?: number; 2?: number };
  peerName: string;
  onRematch: () => void;
  onWinFlourish: () => void;
  strings: NumberDuelStrings;
}) {
  const hostCount = counts[2] ?? 0;
  const guestCount = counts[1] ?? 0;
  const myCount = amHost ? hostCount : guestCount;
  const peerCount = amHost ? guestCount : hostCount;
  const winner = decideWinner(hostCount, guestCount);
  const tone = winner === 'draw' ? 'draw' : winner === (amHost ? 'host' : 'guest') ? 'win' : 'lose';
  const title =
    tone === 'win' ? strings.youWin : tone === 'lose' ? strings.peerWins(peerName) : strings.tie;
  const rematchRef = useRef<HTMLButtonElement>(null);
  const playCue = usePlayCue();
  useAnnounceResult(title);
  useReclaimFocus(rematchRef, true);

  useEffect(() => {
    if (tone === 'win') {
      onWinFlourish();
      playCue('win');
      hapticSuccess();
    } else if (tone === 'lose') {
      playCue('lose');
      hapticError();
    } else {
      playCue('draw');
    }
    // One flourish when the result screen mounts, not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <ResultBanner
        tone={tone}
        title={title}
        detail={strings.matchSummary(myCount, peerCount, peerName)}
      />
      <TouchButton
        ref={rematchRef}
        variant="primary"
        size="md"
        className="w-full"
        onClick={onRematch}
      >
        {strings.playAgain}
      </TouchButton>
    </div>
  );
}

function SpectatorView({
  snapshot,
  strings,
}: {
  snapshot: ReturnType<typeof useNumberDuelGame>['spectatorSnapshot'];
  strings: NumberDuelStrings;
}) {
  return (
    <GameBody className="gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <TurnBadge tone="wait">
          <EyeIcon aria-hidden="true" className="h-3.5 w-3.5" /> {strings.spectating}
        </TurnBadge>
        {snapshot ? (
          <span className={EYEBROW}>{strings.roundOf(snapshot.round, ND_TOTAL_ROUNDS)}</span>
        ) : null}
      </div>

      {!snapshot ? (
        <WaitState text={strings.keeperThinking(strings.partner, MIN_NUMBER, MAX_NUMBER)} />
      ) : (
        <GameArena accent="#6366f1">
          <div className="grid grid-cols-2 gap-2">
            <SpectatorSeat name={snapshot.keeperName} sub={strings.spectatorSecretHidden} />
            <SpectatorSeat
              name={snapshot.guesserName}
              sub={strings.guessCount(snapshot.attempts.length)}
              accent
            />
          </div>
          <RangeTrack attempts={snapshot.attempts} />
          <GuessLog attempts={snapshot.attempts} strings={strings} />
        </GameArena>
      )}
    </GameBody>
  );
}
