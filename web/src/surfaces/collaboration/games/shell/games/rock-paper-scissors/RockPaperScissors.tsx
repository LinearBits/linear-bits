import { useRef } from 'react';
import { Confetti, CountdownRing } from '../../ui/effects';
import {
  ChoiceCard,
  GameArena,
  GameBody,
  ResultBanner,
  TouchButton,
  TurnBadge,
  WaitingForPeer,
} from '../../ui/gamesUi';
import { cn } from '@linearbits/shared/ui/cn';
import { CHOICES, NP_ROUNDS, outcome, WIN_TARGET, type Choice } from './logic';
import { Hand, Scoreboard, TauntBar } from './RpsParts';
import { COUNTDOWN_SECS, useRpsMatch } from './useRpsMatch';
import { EYEBROW, TILE } from '../shared/chrome';
import { SpectatorNote } from '../shared/GameChrome';
import { useAnnounceResult, useReclaimFocus } from '../shared/a11y';

export function RockPaperScissors() {
  const {
    strings,
    arcade,
    reduced,
    self,
    peer,
    connected,
    isSpectator,
    roster,
    isNPlayer,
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
  } = useRpsMatch();

  const revealing = phase === 'reveal';
  const myRoundPick = self ? roundPicks[self.id] : undefined;
  const peerRoundPick = peer ? roundPicks[peer.id] : undefined;
  const twoPlayerOutcome =
    !isNPlayer && myRoundPick && peerRoundPick ? outcome(myRoundPick, peerRoundPick) : null;
  const roundVerdict =
    twoPlayerOutcome === 'win'
      ? strings.youTakeIt
      : twoPlayerOutcome === 'lose'
        ? strings.theyGotYou
        : strings.tie;
  const winnerName = roster.find((r) => r.id === placements[0]?.id)?.name ?? strings.partner;
  const title = isSpectator
    ? strings.winnerIs(winnerName)
    : iWon
      ? isNPlayer
        ? strings.youWinField
        : strings.youWin
      : isNPlayer
        ? strings.placedNth(myPlacement ?? placements.length)
        : strings.peerWins(winnerName);
  useAnnounceResult(phase === 'over' ? title : revealing && twoPlayerOutcome ? roundVerdict : null);

  const choicesRef = useRef<HTMLDivElement>(null);
  const rematchRef = useRef<HTMLButtonElement>(null);
  useReclaimFocus(choicesRef, phase === 'pick' && !myPick && !isSpectator, round);
  useReclaimFocus(rematchRef, phase === 'over' && !isSpectator);

  if (!connected && !isSpectator) {
    return <WaitingForPeer message={arcade.waitingReconnect(peer?.name ?? strings.partner)} />;
  }

  const emojiFor = (c: Choice) => CHOICES.find((x) => x.id === c)?.emoji ?? '❔';
  const totalRounds = isNPlayer ? NP_ROUNDS : WIN_TARGET * 2 - 1;

  // ---- Match over ----------------------------------------------------------
  if (phase === 'over') {
    const detail = placements
      .map((p) => `${roster.find((r) => r.id === p.id)?.name ?? '?'} ${p.score}`)
      .join(' · ');
    return (
      <GameBody className="relative">
        <Confetti fire={fireConfetti} />
        <Scoreboard
          roster={roster}
          scores={scores}
          {...(self?.id !== undefined ? { selfId: self.id } : {})}
          taunts={{}}
          versusLabel={strings.versus}
        />
        <ResultBanner
          tone={isSpectator ? 'draw' : iWon ? 'win' : 'lose'}
          title={title}
          detail={detail}
        />
        {!isSpectator ? (
          <TouchButton
            ref={rematchRef}
            variant="primary"
            size="md"
            className="w-full"
            onClick={rematch}
          >
            {strings.rematch}
          </TouchButton>
        ) : (
          <SpectatorNote>{strings.spectating}</SpectatorNote>
        )}
      </GameBody>
    );
  }

  // ---- Live round ----------------------------------------------------------
  return (
    <GameBody className="relative gap-2.5">
      <Confetti fire={fireConfetti} />
      <Scoreboard
        roster={roster}
        scores={scores}
        {...(self?.id !== undefined ? { selfId: self.id } : {})}
        taunts={taunts}
        versusLabel={strings.versus}
      />
      <p className={cn('text-center', EYEBROW)}>
        {isNPlayer ? strings.fieldOf(roster.length, NP_ROUNDS) : strings.bestOf(WIN_TARGET)}
        {' · '}
        {strings.roundLabel(round + 1, totalRounds)}
      </p>

      <GameArena accent="#f59e0b">
        {isNPlayer ? (
          <div className="grid grid-cols-2 gap-2">
            {roster.map((p) => {
              const theirPick = roundPicks[p.id];
              const showFace = p.id === self?.id || revealing;
              return (
                <Hand
                  key={p.id}
                  label={p.id === self?.id ? strings.you : p.name}
                  emoji={
                    theirPick
                      ? showFace
                        ? emojiFor(theirPick)
                        : '🔒'
                      : phase === 'countdown'
                        ? '🔒'
                        : '❔'
                  }
                  locked={!!theirPick}
                  revealed={revealing}
                  {...(taunts[p.id] !== undefined ? { taunt: taunts[p.id] } : {})}
                  reduced={reduced}
                />
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Hand
              label={self?.name ?? strings.you}
              emoji={myPick ? emojiFor(myPick) : '⏳'}
              locked={!!myPick}
              revealed
              {...(self && taunts[self.id] !== undefined ? { taunt: taunts[self.id] } : {})}
              reduced={reduced}
            />
            <Hand
              label={peer?.name ?? strings.partner}
              emoji={peerRoundPick ? (revealing ? emojiFor(peerRoundPick) : '🔒') : '❔'}
              locked={!!peerRoundPick}
              revealed={revealing}
              {...(peer && taunts[peer.id] !== undefined ? { taunt: taunts[peer.id] } : {})}
              reduced={reduced}
            />
          </div>
        )}

        {phase === 'countdown' ? (
          <div className="flex flex-col items-center gap-1.5">
            <CountdownRing
              progress={count / COUNTDOWN_SECS}
              size={44}
              tone="accent"
              label={String(count)}
            />
            <TurnBadge tone="wait">{strings.getReady}</TurnBadge>
          </div>
        ) : revealing ? (
          <div className="flex flex-col items-center gap-2">
            {twoPlayerOutcome ? (
              <p
                className={cn(
                  'rounded-2xl border px-3 py-2 text-center text-sm font-black text-ink shadow-sm',
                  TILE,
                )}
              >
                {roundVerdict}
              </p>
            ) : (
              <p className="text-center text-sm font-bold text-ink2">
                {strings.roundLabel(round + 1, totalRounds)}
              </p>
            )}
            {!isSpectator ? (
              <TauntBar taunts={strings.taunts} onFling={flingTaunt} label={strings.sendTaunt} />
            ) : null}
          </div>
        ) : isSpectator ? (
          <div className="flex flex-col items-center gap-2">
            <TurnBadge tone="wait">{strings.spectating}</TurnBadge>
            <p className="text-xs font-semibold text-ink3">
              {strings.waitingField(Math.max(0, roster.length - lockedCount))}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <TurnBadge tone={myPick ? 'wait' : 'you'}>
              {myPick
                ? isNPlayer
                  ? strings.waitingField(roster.length - lockedCount)
                  : strings.lockedIn
                : strings.makeMove}
            </TurnBadge>
            <div ref={choicesRef} className="grid w-full grid-cols-3 gap-1.5">
              {CHOICES.map((c) => (
                <ChoiceCard
                  key={c.id}
                  selected={myPick === c.id}
                  disabled={!!myPick}
                  onClick={() => pick(c.id)}
                >
                  <span className="text-2xl leading-none">{c.emoji}</span>
                  <span className="text-[length:var(--fs-2xs)] font-black">
                    {strings.choiceLabel[c.id]}
                  </span>
                </ChoiceCard>
              ))}
            </div>
          </div>
        )}
      </GameArena>
    </GameBody>
  );
}
