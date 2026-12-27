import { useEffect, useState } from 'react';
import { ClockIcon, PlayIcon } from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { InlineText } from './prep/InlineText';
import type { PrepQuestion } from './prep/prepQuestions';
import { TechPlanPending, TechProUpgradeBanner } from './TechSkillDrills';
import type { TechPrepController } from './useTechPrepController';

/** Answers against the clock, for people who already know the material. */
export function TechTimedDrill({
  skill,
  questions,
  controller,
}: {
  skill: TechSkillDef;
  questions: readonly PrepQuestion[];
  controller: TechPrepController;
}) {
  const [durationMinutes, setDurationMinutes] = useState<3 | 5 | 10>(5);
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  /** Length of the drill on the clock; the pills only choose the next one. */
  const [drillSeconds, setDrillSeconds] = useState(300);
  const [running, setRunning] = useState(false);
  const [promptIdx, setPromptIdx] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [rubricRevealed, setRubricRevealed] = useState(false);
  const [gradeSaved, setGradeSaved] = useState<'strong' | 'partial' | 'miss' | null>(null);
  const activePrompt = questions[promptIdx % Math.max(1, questions.length)];

  useEffect(() => {
    if (!running || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setRubricRevealed(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, secondsLeft]);

  const startTimedDrill = () => {
    setSecondsLeft(durationMinutes * 60);
    setDrillSeconds(durationMinutes * 60);
    setRunning(true);
    setDraftAnswer('');
    setRubricRevealed(false);
    setGradeSaved(null);
  };

  const gradeTimedDrill = (grade: 'strong' | 'partial' | 'miss') => {
    if (gradeSaved === grade) return;
    setGradeSaved(grade);
    setRunning(false);
    const score = grade === 'strong' ? 2 : grade === 'partial' ? 1 : 0;
    const elapsed = Math.max(1, drillSeconds - secondsLeft);
    controller.logDrillAttempt({
      skillId: skill.id,
      mode: 'timed_drill',
      score,
      total: 2,
      durationSeconds: elapsed,
    });
  };

  const formattedClock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  if (!activePrompt) return null;
  return (
    <section className="tech-drill-card" aria-label="Timed interview drill">
      <div className="tech-drill-card__head">
        <div>
          <span className="tech-drill-card__eyebrow">Timed Scenario Simulator</span>
          <h4 className="text-sm font-semibold text-ink">{skill.name} Interview Drill</h4>
        </div>
        <div className="flex items-center gap-2">
          {([3, 5, 10] as const).map((min) => (
            <button
              tabIndex={0}
              key={min}
              type="button"
              aria-pressed={durationMinutes === min}
              aria-label={`${min} minutes`}
              className={`tech-duration-pill ${durationMinutes === min ? 'is-active' : ''}`}
              onClick={() => {
                setDurationMinutes(min);
                // A finished drill keeps its clock: a grade, or a changed grade, logs the time it took.
                // The new length applies from the next Start.
                if (running || rubricRevealed) return;
                setSecondsLeft(min * 60);
                setDrillSeconds(min * 60);
              }}
            >
              {min}m
            </button>
          ))}
          <span className="tech-clock-badge" role="timer" aria-label="Time left">
            <ClockIcon className="h-3 w-3" aria-hidden />
            {formattedClock}
          </span>
        </div>
      </div>

      <p className="tech-drill-card__prompt">
        <InlineText text={activePrompt.question} />
      </p>

      {controller.proDrillsLocked ? (
        <TechProUpgradeBanner
          title="Unlock Timed Interview Drills & Rubric History"
          detail="Answer against a 3, 5 or 10 minute clock, compare with the model answer, and keep a history of your grades."
          signedIn={controller.signedIn}
        />
      ) : !controller.canProDrills ? (
        <TechPlanPending controller={controller} />
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              tabIndex={0}
              type="button"
              className="tech-primary-btn"
              onClick={startTimedDrill}
            >
              <PlayIcon className="h-3.5 w-3.5" aria-hidden />
              {running ? 'Restart timer' : 'Start timed drill'}
            </button>
            {questions.length > 1 ? (
              <button
                tabIndex={0}
                type="button"
                className="tech-header-action"
                onClick={() => {
                  setPromptIdx((i) => (i + 1) % questions.length);
                  setRunning(false);
                  setSecondsLeft(durationMinutes * 60);
                  setDrillSeconds(durationMinutes * 60);
                  setDraftAnswer('');
                  setRubricRevealed(false);
                  setGradeSaved(null);
                }}
              >
                Next prompt ({(promptIdx % questions.length) + 1}/{questions.length})
              </button>
            ) : null}
          </div>

          <textarea
            className="tech-drill-textarea"
            rows={4}
            aria-label="Your answer"
            value={draftAnswer}
            onChange={(e) => setDraftAnswer(e.target.value)}
            placeholder="How it works, the trade-offs, what goes wrong, and how you would measure it"
          />

          {!rubricRevealed ? (
            <button
              tabIndex={0}
              type="button"
              className="tech-header-action"
              onClick={() => {
                setRunning(false);
                setRubricRevealed(true);
              }}
            >
              Finish &amp; reveal rubric
            </button>
          ) : (
            <div className="tech-rubric-reveal">
              <p className="text-xs font-semibold text-ink">Model Answer &amp; Rubric</p>
              <p className="mt-1 text-xs leading-relaxed text-ink2">
                <InlineText text={activePrompt.detail ?? activePrompt.answer} />
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-2xs font-medium text-ink3">Self-grade:</span>
                {(['strong', 'partial', 'miss'] as const).map((g) => (
                  <button
                    tabIndex={0}
                    key={g}
                    type="button"
                    aria-pressed={gradeSaved === g}
                    className={`tech-header-action ${gradeSaved === g ? 'is-accent-active' : ''}`}
                    onClick={() => gradeTimedDrill(g)}
                  >
                    {g === 'strong' ? 'Strong' : g === 'partial' ? 'Partial' : 'Missed'}
                  </button>
                ))}
                {gradeSaved ? (
                  <span className="text-2xs text-accent">Logged to your readiness history.</span>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
