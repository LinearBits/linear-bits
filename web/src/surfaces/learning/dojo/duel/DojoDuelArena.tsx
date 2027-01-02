import { useState, useEffect, useRef } from 'react';
import { SwordsIcon, TrophyIcon, RotateCcwIcon, FlameIcon, ZapIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CtaLink } from '@/surfaces/marketing/home/landingLinks';
import { FREE_ROOM_HREF, requestWelcomeDock } from '@/surfaces/account/onboarding/freeRoom';
import { useOptionalWorkspaceNavigation } from '@/store/workspace/useWorkspace';
import { isEditableTarget } from '@/lib/utils/keyboard';
import {
  recordDojoDuelResult,
  useDojoDuelStats,
  type DuelDifficultyTier,
} from '@/store/persistence/dojoDuelStats';
import { DUEL_ROUNDS, type DuelRound } from './duelQuestionBank';
import './dojoDuel.css';

export { DUEL_ROUNDS, type DuelRound };

const TIER_CONFIG: Readonly<
  Record<
    DuelDifficultyTier,
    { readonly label: string; readonly hitThreshold: number; readonly botPoints: number }
  >
> = {
  chill: { label: 'Chill Bot', hitThreshold: 0.62, botPoints: 60 },
  interview: { label: 'Interview Bar', hitThreshold: 0.45, botPoints: 75 },
  staff: { label: 'Staff Speedrun', hitThreshold: 0.25, botPoints: 95 },
};

/**
 * The results card's offer: the free room (Two Sum with its welcome dock), the
 * one entry every first-visit CTA shares now that `/start` only forwards there.
 * The old link promised a "14-Day Memory Room Sprint" through `?pace=sprint`,
 * which nothing reads. `ref=dojo_duel` stays as the duel's source tag.
 */
export const DUEL_ROOM_CTA_HREF = `${FREE_ROOM_HREF}&ref=dojo_duel`;

const DUEL_SECONDS = 30;
const DUEL_MS = DUEL_SECONDS * 1000;
const DUEL_TICK_MS = 250;

function isPageHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

export function DojoDuelArena({ embedded = false }: { readonly embedded?: boolean } = {}) {
  const runtime = useAppRuntime();
  const duelStats = useDojoDuelStats();
  const [tier, setTier] = useState<DuelDifficultyTier>('interview');
  const [roundIndex, setRoundIndex] = useState(0);
  const [playerScore, setPlayerScore] = useState(0);
  const [opponentScore, setOpponentScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(DUEL_SECONDS);
  const [duelEnded, setDuelEnded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [missed, setMissed] = useState<ReadonlySet<string>>(() => new Set());
  const [missedCount, setMissedCount] = useState(0);
  const [reactionSamples, setReactionSamples] = useState<number[]>([]);
  const [newBestBadge, setNewBestBadge] = useState(false);
  const [lastAnswer, setLastAnswer] = useState<{
    pattern: string;
    answer: string;
    correct: boolean;
    reactionMs: number;
  } | null>(null);
  const [pageHidden, setPageHidden] = useState(isPageHidden);

  const navigation = useOptionalWorkspaceNavigation();
  /** Time left while the clock is stopped; `deadlineRef` while it runs. */
  const remainingMsRef = useRef(DUEL_MS);
  const deadlineRef = useRef(0);
  const botSecondsRef = useRef(0);
  const questionStartRef = useRef(performance.now());
  const recordedEndRef = useRef(false);

  const round = DUEL_ROUNDS[roundIndex % DUEL_ROUNDS.length]!;
  const tierSpec = TIER_CONFIG[tier];

  useEffect(() => {
    const onVisibility = () => setPageHidden(isPageHidden());
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Countdown clock, stopped while the tab is hidden. Time left is read off a
  // deadline, so pausing and resuming never loses the part-second played.
  useEffect(() => {
    if (duelEnded || pageHidden || paused) return;
    deadlineRef.current = performance.now() + remainingMsRef.current;
    let timer = 0;
    const tick = () => {
      const remaining = Math.max(0, deadlineRef.current - performance.now());
      // The bot answers once per second played, but not on the expiry second.
      const played = Math.min(DUEL_SECONDS - 1, Math.floor((DUEL_MS - remaining) / 1000));
      let botPoints = 0;
      while (botSecondsRef.current < played) {
        botSecondsRef.current += 1;
        if (Math.random() > tierSpec.hitThreshold) botPoints += tierSpec.botPoints;
      }
      if (botPoints > 0) setOpponentScore((s) => s + botPoints);
      setSecondsLeft(Math.ceil(remaining / 1000));
      if (remaining <= 0) {
        window.clearInterval(timer);
        setDuelEnded(true);
      }
    };
    timer = window.setInterval(tick, DUEL_TICK_MS);
    return () => {
      window.clearInterval(timer);
      remainingMsRef.current = Math.max(0, deadlineRef.current - performance.now());
    };
  }, [duelEnded, pageHidden, paused, tierSpec.botPoints, tierSpec.hitThreshold]);

  const avgReactionMs =
    reactionSamples.length > 0
      ? Math.round(reactionSamples.reduce((a, b) => a + b, 0) / reactionSamples.length)
      : null;

  useEffect(() => {
    if (!duelEnded || recordedEndRef.current) return;
    recordedEndRef.current = true;
    const { isNewBestScore } = recordDojoDuelResult({
      score: playerScore,
      maxStreak,
      won: playerScore > opponentScore,
      avgReactionMs,
    });
    setNewBestBadge(isNewBestScore);
  }, [avgReactionMs, duelEnded, maxStreak, opponentScore, playerScore]);

  const handleChoice = (choice: 'A' | 'B') => {
    if (duelEnded || pageHidden || paused || performance.now() >= deadlineRef.current) return;

    const now = performance.now();
    const reactionMs = Math.max(50, Math.round(now - questionStartRef.current));
    questionStartRef.current = now;
    setReactionSamples((prev) => [...prev, reactionMs]);

    const isCorrect = choice === round.correctChoice;
    if (isCorrect) {
      const multiplier = 1 + streak * 0.2;
      const points = Math.round(100 * multiplier);
      setPlayerScore((s) => s + points);
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setMaxStreak((best) => Math.max(best, nextStreak));
    } else {
      setStreak(0);
      setMissed((prev) => new Set(prev).add(round.id));
      setMissedCount((count) => count + 1);
    }

    setLastAnswer({
      pattern: round.pattern,
      answer: choice === 'A' ? round.choiceA : round.choiceB,
      correct: isCorrect,
      reactionMs,
    });
    setRoundIndex((i) => i + 1);
  };

  const handleChoiceRef = useRef(handleChoice);
  handleChoiceRef.current = handleChoice;

  useEffect(() => {
    if (duelEnded || paused || pageHidden) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      const k = e.key.toLowerCase();
      const choice = k === 'a' || k === '1' ? 'A' : k === 'b' || k === '2' ? 'B' : null;
      if (!choice) return;
      e.preventDefault();
      handleChoiceRef.current(choice);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duelEnded, paused, pageHidden]);

  const handleRestart = () => {
    remainingMsRef.current = DUEL_MS;
    botSecondsRef.current = 0;
    questionStartRef.current = performance.now();
    recordedEndRef.current = false;
    setRoundIndex(0);
    setPlayerScore(0);
    setOpponentScore(0);
    setStreak(0);
    setMaxStreak(0);
    setSecondsLeft(DUEL_SECONDS);
    setDuelEnded(false);
    setPaused(false);
    setMissed(new Set());
    setMissedCount(0);
    setReactionSamples([]);
    setNewBestBadge(false);
    setLastAnswer(null);
  };

  // Equal scores are a draw, not a win: `>=` crowned the player on every tie.
  const outcome =
    playerScore > opponentScore ? 'win' : playerScore < opponentScore ? 'loss' : 'draw';
  const playerWon = outcome === 'win';
  const share =
    playerScore + opponentScore ? (100 * playerScore) / (playerScore + opponentScore) : 50;

  return (
    <div className="duel-page">
      <header className="duel-header">
        <div className="duel-header__inner">
          {!embedded ? (
            <div className="duel-brand">
              <SwordsIcon className="w-5 h-5 text-accent" />
              <h1 className="m-0 text-inherit font-inherit">Dojo Duel</h1>
            </div>
          ) : null}

          <div className="duel-timer">
            <span className="duel-timer__lbl">{paused ? 'Paused' : 'Time Remaining'}</span>
            <span
              className={`duel-timer__val ${secondsLeft <= 5 ? 'is-danger' : ''}`}
              aria-live={secondsLeft <= 5 ? 'polite' : undefined}
            >
              {secondsLeft}s
            </span>
          </div>

          {!duelEnded ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => setPaused((value) => !value)}
              className="min-h-11 rounded-lg border border-edge bg-panel px-3 text-sm font-medium text-ink hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
          ) : null}

          <div className="duel-streak">
            <FlameIcon className="w-4 h-4 text-warn" />
            <span>{streak}x Combo</span>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-ink2">
            <span className="sr-only">Bot difficulty tier</span>
            <select
              aria-label="Bot difficulty tier"
              value={tier}
              onChange={(event) => setTier(event.target.value as DuelDifficultyTier)}
              className="h-9 rounded-lg border border-edge bg-panel px-2 text-xs font-medium text-ink"
            >
              {(Object.entries(TIER_CONFIG) as [DuelDifficultyTier, { label: string }][]).map(
                ([id, cfg]) => (
                  <option key={id} value={id}>
                    {cfg.label}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>

        {/* Solo play: the other column is a bot, not another learner. */}
        <div className="duel-scoreboard">
          <div className="duel-fighter duel-fighter--player">
            <span className="duel-fighter__name">You</span>
            <span className="duel-fighter__score">{playerScore} pts</span>
          </div>

          <div
            className="duel-score-bar-track"
            role="progressbar"
            aria-label="Your share of total duel points"
            aria-valuenow={Math.round(share)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="duel-score-bar-fill" style={{ width: `${share}%` }} />
          </div>

          <div className="duel-fighter duel-fighter--opponent">
            <span className="duel-fighter__name">Practice Bot</span>
            <span className="duel-fighter__score">{opponentScore} pts</span>
          </div>
        </div>

        <p className="duel-mode">
          Solo practice against a bot that answers at random. {DUEL_ROUNDS.length}-question bank
          {duelStats.bestScore > 0 ? ` · Personal best: ${duelStats.bestScore}` : ''}.
        </p>
      </header>

      <div className="duel-arena">
        {paused ? (
          <p role="status" className="py-8 text-center text-ink2">
            Resume to see the next question.
          </p>
        ) : !duelEnded ? (
          <div className="duel-card">
            {lastAnswer && (
              <div
                role="status"
                className={`duel-verdict-flash flex flex-wrap items-center justify-between gap-2 ${lastAnswer.correct ? 'is-hit' : 'is-miss'}`}
              >
                <span>
                  Previous answer ({lastAnswer.pattern}, {lastAnswer.answer}){' '}
                  {lastAnswer.correct ? '✓ Correct!' : '✗ Incorrect!'}
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-xs tabular-nums">
                  <ZapIcon className="inline size-3" aria-hidden="true" />
                  {(lastAnswer.reactionMs / 1000).toFixed(1)}s{' '}
                  {lastAnswer.reactionMs < 2500
                    ? '(Fast)'
                    : lastAnswer.reactionMs <= 5000
                      ? '(Steady)'
                      : '(Hesitated)'}
                </span>
              </div>
            )}

            <div className="duel-card__top">
              <span className="duel-pattern-badge">{round.pattern}</span>
              <span className="duel-room-badge">
                🏛️ {round.roomName} · {round.guide}
              </span>
            </div>

            <h2 className="duel-prompt">{round.prompt}</h2>

            <div className="duel-code-box">
              <code>{round.codeSnippet}</code>
            </div>

            <div className="duel-choice-grid">
              <button
                tabIndex={0}
                type="button"
                className="duel-choice-btn duel-choice-btn--a"
                aria-keyshortcuts="a 1"
                onClick={() => handleChoice('A')}
              >
                <span className="duel-choice-tag">Option A</span>
                <span className="duel-choice-code">{round.choiceA}</span>
              </button>

              <button
                tabIndex={0}
                type="button"
                className="duel-choice-btn duel-choice-btn--b"
                aria-keyshortcuts="b 2"
                onClick={() => handleChoice('B')}
              >
                <span className="duel-choice-tag">Option B</span>
                <span className="duel-choice-code">{round.choiceB}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="duel-results">
            <div className="duel-results__hero">
              <TrophyIcon className={`w-16 h-16 ${playerWon ? 'text-warn' : 'text-ink3'}`} />
              <h2 className="duel-results__title">
                {outcome === 'win'
                  ? 'Victory! You Beat the Bot!'
                  : outcome === 'draw'
                    ? 'Draw! Dead Even With the Bot!'
                    : 'Defeat! The Bot Out-Scored You!'}
              </h2>
              <p className="duel-results__subtitle">
                Final Score: You {playerScore} pts vs Bot {opponentScore} pts
              </p>
              {roundIndex > 0 ? (
                <p className="mt-2 text-sm text-ink2">
                  {roundIndex} answered ·{' '}
                  {Math.round(((roundIndex - missedCount) / roundIndex) * 100)}% correct
                </p>
              ) : null}
              {avgReactionMs !== null || newBestBadge || duelStats.bestScore > 0 ? (
                <p className="mt-1 font-mono text-xs tabular-nums text-ink3">
                  {newBestBadge ? 'New personal best! · ' : ''}
                  Personal best: {duelStats.bestScore} · Max streak:{' '}
                  {Math.max(maxStreak, duelStats.bestStreak)}x
                  {avgReactionMs !== null
                    ? ` · Avg speed: ${(avgReactionMs / 1000).toFixed(1)}s/q`
                    : ''}
                </p>
              ) : null}
            </div>

            {missed.size > 0 ? (
              <section className="space-y-2 rounded-xl border border-edge bg-panel p-4 text-ink">
                <h3 className="font-semibold">Review missed questions</h3>
                {DUEL_ROUNDS.filter((item) => missed.has(item.id)).map((item) => (
                  <details key={item.id} className="border-t border-edge pt-2 text-sm">
                    <summary className="cursor-pointer py-1">{item.pattern}</summary>
                    <p className="py-2 text-ink2">{item.prompt}</p>
                    <code className="text-accent">
                      {item.correctChoice === 'A' ? item.choiceA : item.choiceB}
                    </code>
                  </details>
                ))}
              </section>
            ) : null}

            <div className="duel-results__cta-card">
              <h3>Try a problem at your own pace</h3>
              <p>Explore the Two Sum room, then explain the solution without a timer.</p>

              <div className="duel-actions">
                <CtaLink
                  href={DUEL_ROOM_CTA_HREF}
                  className="duel-action-btn duel-action-btn--primary"
                  ariaLabel="Walk your first memory room free"
                  {...(navigation
                    ? {
                        onClick: () => {
                          requestWelcomeDock(runtime);
                          navigation.navigateToAppUrl(DUEL_ROOM_CTA_HREF);
                        },
                      }
                    : {})}
                >
                  Walk Your First Memory Room Free →
                </CtaLink>

                <button
                  tabIndex={0}
                  type="button"
                  className="duel-action-btn duel-action-btn--restart"
                  onClick={handleRestart}
                >
                  <RotateCcwIcon className="w-4 h-4" />
                  <span>Rematch</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
