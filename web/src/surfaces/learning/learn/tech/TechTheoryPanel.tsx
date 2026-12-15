import { useEffect, useMemo, useState } from 'react';
import { Clock, Lock, Play } from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { TechInterviewQuestion, type TheoryDepthMode } from './TechInterviewQuestion';
import { TechProUpgradeBanner } from './TechSkillDrills';
import type { TechPrepController } from './useTechPrepController';

export function TechTheoryPanel({
  skill,
  controller,
}: {
  skill: TechSkillDef;
  controller: TechPrepController;
}) {
  const [depthMode, setDepthMode] = useState<TheoryDepthMode>('concise');
  const [drillOpen, setDrillOpen] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState<3 | 5 | 10>(5);
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [running, setRunning] = useState(false);
  const [promptIdx, setPromptIdx] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [rubricRevealed, setRubricRevealed] = useState(false);
  const [gradeSaved, setGradeSaved] = useState<'strong' | 'partial' | 'miss' | null>(null);

  const prompts = skill.interviewAngles ?? [];
  const activePrompt = prompts[promptIdx % Math.max(1, prompts.length)];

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

  const packIds = useMemo(
    () => new Set(controller.studyPackItems.map((i) => i.id)),
    [controller.studyPackItems],
  );

  const startTimedDrill = () => {
    setDrillOpen(true);
    setSecondsLeft(durationMinutes * 60);
    setRunning(true);
    setDraftAnswer('');
    setRubricRevealed(false);
    setGradeSaved(null);
  };

  const gradeTimedDrill = (grade: 'strong' | 'partial' | 'miss') => {
    setGradeSaved(grade);
    setRunning(false);
    const score = grade === 'strong' ? 2 : grade === 'partial' ? 1 : 0;
    const elapsed = Math.max(1, durationMinutes * 60 - secondsLeft);
    controller.logDrillAttempt({
      skillId: skill.id,
      mode: 'timed_drill',
      score,
      total: 2,
      durationSeconds: elapsed,
    });
  };

  const formattedClock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      <div className="tech-subbar">
        <div>
          <p className="text-xs font-semibold text-ink">Interview Answer Depth</p>
          <p className="text-2xs text-ink3">
            Switch between 30-second spoken-interview bullets and full architectural deep dives.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="tech-depth-pills" role="group" aria-label="Global theory answer depth">
            <button
              type="button"
              className={depthMode === 'concise' ? 'is-active' : undefined}
              aria-pressed={depthMode === 'concise'}
              onClick={() => setDepthMode('concise')}
            >
              30s TL;DR
            </button>
            <button
              type="button"
              className={depthMode === 'deep' ? 'is-active' : undefined}
              aria-pressed={depthMode === 'deep'}
              onClick={() => setDepthMode('deep')}
            >
              Deep dive
            </button>
          </div>
          {prompts.length > 0 ? (
            <button
              type="button"
              className={`tech-header-action ${drillOpen ? 'is-accent-active' : ''}`}
              onClick={() => setDrillOpen((open) => !open)}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {drillOpen ? 'Hide timed drill' : 'Timed rubric drill'}
              {!controller.canProDrills ? <Lock className="h-3 w-3" aria-hidden /> : null}
            </button>
          ) : null}
        </div>
      </div>

      {drillOpen && activePrompt ? (
        <section className="tech-drill-card" aria-label="Timed interview drill">
          <div className="tech-drill-card__head">
            <div>
              <span className="tech-drill-card__eyebrow">Timed Scenario Simulator</span>
              <h4 className="text-sm font-semibold text-ink">{skill.name} Interview Drill</h4>
            </div>
            <div className="flex items-center gap-2">
              {([3, 5, 10] as const).map((min) => (
                <button
                  key={min}
                  type="button"
                  className={`tech-duration-pill ${durationMinutes === min ? 'is-active' : ''}`}
                  onClick={() => {
                    setDurationMinutes(min);
                    if (!running) setSecondsLeft(min * 60);
                  }}
                >
                  {min}m
                </button>
              ))}
              <span className="tech-clock-badge" aria-live="polite">
                <Clock className="h-3 w-3" aria-hidden />
                {formattedClock}
              </span>
            </div>
          </div>

          <p className="tech-drill-card__prompt">{activePrompt.prompt}</p>

          {!controller.canProDrills ? (
            <TechProUpgradeBanner
              title="Unlock Timed Interview Drills & Rubric History"
              detail="Run live timed scenario drills with self-grading rubrics and PostgreSQL attempt tracking across all 160 technologies."
              signedIn={controller.signedIn}
            />
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="tech-primary-btn" onClick={startTimedDrill}>
                  <Play className="h-3.5 w-3.5" aria-hidden />
                  {running ? 'Restart timer' : 'Start timed drill'}
                </button>
                {prompts.length > 1 ? (
                  <button
                    type="button"
                    className="tech-header-action"
                    onClick={() => {
                      setPromptIdx((i) => (i + 1) % prompts.length);
                      setRunning(false);
                      setSecondsLeft(durationMinutes * 60);
                      setDraftAnswer('');
                      setRubricRevealed(false);
                      setGradeSaved(null);
                    }}
                  >
                    Next prompt ({(promptIdx % prompts.length) + 1}/{prompts.length})
                  </button>
                ) : null}
              </div>

              <textarea
                className="tech-drill-textarea"
                rows={4}
                value={draftAnswer}
                onChange={(e) => setDraftAnswer(e.target.value)}
                placeholder="Outline your mechanism, production trade-offs, failure modes, and concrete example before time expires…"
              />

              {!rubricRevealed ? (
                <button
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
                  <p className="text-xs font-semibold text-ink">Evaluation guidance</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink2">
                    {activePrompt.notes ?? 'Verify mechanism, example, and failure boundary.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-2xs uppercase tracking-wide text-ink3">
                      Grade your recall:
                    </span>
                    <button
                      type="button"
                      className={`tech-grade-btn ${gradeSaved === 'strong' ? 'is-selected' : ''}`}
                      onClick={() => gradeTimedDrill('strong')}
                    >
                      Strong (2/2)
                    </button>
                    <button
                      type="button"
                      className={`tech-grade-btn ${gradeSaved === 'partial' ? 'is-selected' : ''}`}
                      onClick={() => gradeTimedDrill('partial')}
                    >
                      Partial (1/2)
                    </button>
                    <button
                      type="button"
                      className={`tech-grade-btn ${gradeSaved === 'miss' ? 'is-selected' : ''}`}
                      onClick={() => gradeTimedDrill('miss')}
                    >
                      Needs work (0/2)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : null}

      {prompts.length > 0 ? (
        <ul className="space-y-2.5">
          {prompts.map((angle, idx) => {
            const packId = `interview:${skill.id}:${idx}`;
            return (
              <TechInterviewQuestion
                key={`${skill.id}:${angle.prompt}`}
                prompt={angle.prompt}
                notes={angle.notes}
                depthMode={depthMode}
                inStudyPack={packIds.has(packId)}
                onToggleStudyPack={() =>
                  controller.toggleStudyPackItem({
                    id: packId,
                    skillId: skill.id,
                    kind: 'interview',
                    label: angle.prompt,
                  })
                }
              />
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-ink3">No interview questions authored for this entry yet.</p>
      )}
    </div>
  );
}
