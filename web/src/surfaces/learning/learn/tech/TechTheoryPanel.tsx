import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Play,
  Sparkles,
} from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import {
  evaluateTechSkillAnswer,
  type SkillAnswerEvaluationResult,
} from '@/platform/api/techPrepApi';
import { TechPlanPending, TechProUpgradeBanner } from './TechSkillDrills';
import type { TechPrepController } from './useTechPrepController';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';

type DifficultyFilter = 'all' | 'core' | 'production' | 'staff';

const KIND_LABELS: Record<string, string> = {
  concept: 'Concept',
  tradeoff: 'Trade-off',
  pitfall: 'Pitfall',
  debugging: 'Debugging',
  system_design: 'System Design',
  resume_verify: 'Resume Verify',
};

export function TechTheoryPanel({
  skill,
  controller,
  resumeMatch,
  focusQuestionId,
}: {
  skill: TechSkillDef;
  controller: TechPrepController;
  resumeMatch?: ResumeSkillMatch | undefined;
  focusQuestionId?: string | undefined;
}) {
  const [depthMode, setDepthMode] = useState<'concise' | 'deep'>('concise');
  const [tier, setTier] = useState<DifficultyFilter>('all');
  const [drillOpen, setDrillOpen] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState<3 | 5 | 10>(5);
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [running, setRunning] = useState(false);
  const [promptIdx, setPromptIdx] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [rubricRevealed, setRubricRevealed] = useState(false);
  const [gradeSaved, setGradeSaved] = useState<'strong' | 'partial' | 'miss' | null>(null);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [draftById, setDraftById] = useState<Record<string, string>>({});
  const [evalById, setEvalById] = useState<Record<string, SkillAnswerEvaluationResult>>({});
  const [evalErrById, setEvalErrById] = useState<Record<string, string>>({});

  const structuredQuestions = useMemo(() => {
    if (skill.interviewQuestions?.length) return skill.interviewQuestions;
    return (skill.interviewAngles ?? []).map((a, idx) => ({
      id: `${skill.id}-angle-${idx}`,
      kind: 'concept' as const,
      difficulty: 'production' as const,
      question: a.prompt,
      whyAsked: `Verifies applied depth in ${skill.name}.`,
      keyPoints: (skill.reviewPoints ?? []).slice(0, 3).map((rp) => rp.point),
      conciseAnswer: a.notes ?? skill.summary,
      deepAnswer: a.notes ?? skill.summary,
      redFlags: [] as string[],
      followUps: [] as string[],
      source: 'derived' as const,
    }));
  }, [skill]);

  const visibleQuestions = useMemo(
    () =>
      tier === 'all'
        ? structuredQuestions
        : structuredQuestions.filter((q) => q.difficulty === tier),
    [structuredQuestions, tier],
  );

  const activePrompt = structuredQuestions[promptIdx % Math.max(1, structuredQuestions.length)];

  useEffect(() => {
    if (!focusQuestionId) return;
    const el = document.getElementById(`tech-q-${focusQuestionId}`);
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusQuestionId]);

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

  const practicedCount = useMemo(
    () => structuredQuestions.filter((q) => controller.isQuestionPracticed(skill.id, q.id)).length,
    [structuredQuestions, controller, skill.id],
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

  const runEvaluate = async (q: (typeof structuredQuestions)[number]) => {
    const answer = (draftById[q.id] ?? '').trim();
    if (!answer) return;
    setEvaluatingId(q.id);
    setEvalErrById((prev) => ({ ...prev, [q.id]: '' }));
    const res = await evaluateTechSkillAnswer({
      skillId: skill.id,
      questionId: q.id,
      kind: q.kind,
      question: q.question,
      keyPoints: [...q.keyPoints],
      modelAnswer: q.deepAnswer,
      answer,
    });
    setEvaluatingId(null);
    if (!res.ok) {
      setEvalErrById((prev) => ({ ...prev, [q.id]: res.error ?? 'Evaluation unavailable.' }));
      return;
    }
    if (!res.data) {
      setEvalErrById((prev) => ({ ...prev, [q.id]: 'Evaluation unavailable.' }));
      return;
    }
    setEvalById((prev) => ({ ...prev, [q.id]: res.data! }));
  };

  const formattedClock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-4">
      <div className="tech-subbar">
        <div>
          <p className="text-xs font-semibold text-ink">
            Structured Question Bank · {practicedCount}/{structuredQuestions.length} practiced
          </p>
          <p className="text-2xs text-ink3">
            Toggle 30s spoken answers vs deep dives, check red flags, or evaluate your own draft.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="tech-depth-pills" role="group" aria-label="Difficulty filter">
            {(['all', 'core', 'production', 'staff'] as DifficultyFilter[]).map((opt) => (
              <button
                key={opt}
                type="button"
                className={tier === opt ? 'is-active' : undefined}
                aria-pressed={tier === opt}
                onClick={() => setTier(opt)}
              >
                {opt === 'all' ? 'All' : opt[0]!.toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>
          <div className="tech-depth-pills" role="group" aria-label="Answer depth">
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
          {structuredQuestions.length > 0 ? (
            <button
              type="button"
              className={`tech-header-action ${drillOpen ? 'is-accent-active' : ''}`}
              onClick={() => setDrillOpen((open) => !open)}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {drillOpen ? 'Hide timer' : 'Timed drill'}
              {controller.proDrillsLocked ? <Lock className="h-3 w-3" aria-hidden /> : null}
            </button>
          ) : null}
        </div>
      </div>

      {resumeMatch?.evidence[0] ? (
        <div className="rounded-md border border-accent/30 bg-accent-bg px-3 py-2 text-xs text-ink2">
          <span className="font-semibold text-ink">From your parsed resume: </span>
          {resumeMatch.evidence[0].snippet}
        </div>
      ) : null}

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

          <p className="tech-drill-card__prompt">{activePrompt.question}</p>

          {controller.proDrillsLocked ? (
            <TechProUpgradeBanner
              title="Unlock Timed Interview Drills & Rubric History"
              detail="Run live timed scenario drills with self-grading rubrics and PostgreSQL attempt tracking across all 160 technologies."
              signedIn={controller.signedIn}
            />
          ) : !controller.canProDrills ? (
            <TechPlanPending controller={controller} />
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="tech-primary-btn" onClick={startTimedDrill}>
                  <Play className="h-3.5 w-3.5" aria-hidden />
                  {running ? 'Restart timer' : 'Start timed drill'}
                </button>
                {structuredQuestions.length > 1 ? (
                  <button
                    type="button"
                    className="tech-header-action"
                    onClick={() => {
                      setPromptIdx((i) => (i + 1) % structuredQuestions.length);
                      setRunning(false);
                      setSecondsLeft(durationMinutes * 60);
                      setDraftAnswer('');
                      setRubricRevealed(false);
                      setGradeSaved(null);
                    }}
                  >
                    Next prompt ({(promptIdx % structuredQuestions.length) + 1}/
                    {structuredQuestions.length})
                  </button>
                ) : null}
              </div>

              <textarea
                className="tech-drill-textarea"
                rows={4}
                value={draftAnswer}
                onChange={(e) => setDraftAnswer(e.target.value)}
                placeholder="Outline mechanism, trade-offs, failure modes, and a concrete production metric…"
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
                  <p className="text-xs font-semibold text-ink">Model Answer &amp; Rubric</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink2">
                    {activePrompt.deepAnswer}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-2xs font-medium text-ink3">Self-grade:</span>
                    {(['strong', 'partial', 'miss'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`tech-header-action ${gradeSaved === g ? 'is-accent-active' : ''}`}
                        onClick={() => gradeTimedDrill(g)}
                      >
                        {g === 'strong' ? 'Strong' : g === 'partial' ? 'Partial' : 'Missed'}
                      </button>
                    ))}
                    {gradeSaved ? (
                      <span className="text-2xs text-accent">
                        Logged to your readiness history.
                      </span>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : null}

      <div className="space-y-3">
        {visibleQuestions.map((q) => {
          const practiced = controller.isQuestionPracticed(skill.id, q.id);
          const packId = `interview:${skill.id}:${q.id}`;
          const inPack = packIds.has(packId);
          const evaluation = evalById[q.id];
          const evalErr = evalErrById[q.id];
          const focused = focusQuestionId === q.id;
          return (
            <article
              key={q.id}
              id={`tech-q-${q.id}`}
              className={`tech-wb-section space-y-2.5 ${focused ? 'border-accent/60' : ''}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="tech-facet tech-facet--compact">{q.difficulty}</span>
                  <span className="tech-facet tech-facet--compact">
                    {KIND_LABELS[q.kind] ?? q.kind}
                  </span>
                  {q.source === 'curated' ? (
                    <span className="tech-cmdk-badge is-accent">
                      <Sparkles className="mr-0.5 inline h-2.5 w-2.5" aria-hidden />
                      Curated
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={practiced}
                    onClick={() => controller.toggleQuestionPracticed(skill.id, q.id)}
                    className={`tech-header-action ${practiced ? 'is-accent-active' : ''}`}
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden />
                    {practiced ? 'Practiced' : 'Mark practiced'}
                  </button>
                  <button
                    type="button"
                    aria-pressed={inPack}
                    onClick={() =>
                      controller.toggleStudyPackItem({
                        id: packId,
                        skillId: skill.id,
                        kind: 'interview',
                        label: `${skill.name}: ${q.question.slice(0, 80)}`,
                      })
                    }
                    className={`tech-header-action ${inPack ? 'is-accent-active' : ''}`}
                  >
                    {inPack ? (
                      <Check className="h-3 w-3" aria-hidden />
                    ) : (
                      <BookmarkPlus className="h-3 w-3" aria-hidden />
                    )}
                    {inPack ? 'In pack' : '+ Pack'}
                  </button>
                </div>
              </div>

              <h4 className="m-0 text-sm font-semibold leading-snug text-ink">{q.question}</h4>
              <p className="m-0 text-2xs text-ink3">{q.whyAsked}</p>

              <div className="rounded border border-edge bg-panel2/40 p-2.5 text-xs leading-relaxed text-ink2">
                {depthMode === 'concise' ? q.conciseAnswer : q.deepAnswer}
              </div>

              {q.keyPoints.length > 0 ? (
                <ul className="grid gap-1 text-xs text-ink2 sm:grid-cols-2">
                  {q.keyPoints.map((kp) => (
                    <li key={kp} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-good" aria-hidden />
                      <span>{kp}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {q.redFlags.length > 0 ? (
                <p className="m-0 flex items-start gap-1.5 rounded border border-warn/25 bg-warn/5 px-2.5 py-1.5 text-2xs text-ink2">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-warn" aria-hidden />
                  <span>
                    <strong className="text-warn">Red flag:</strong> {q.redFlags.join(' · ')}
                  </span>
                </p>
              ) : null}

              <details className="rounded border border-edge/80 bg-panel px-2.5 py-2">
                <summary className="cursor-pointer text-2xs font-medium text-ink2">
                  Practice &amp; score your answer against the rubric
                </summary>
                <div className="mt-2 space-y-2">
                  <textarea
                    rows={3}
                    value={draftById[q.id] ?? ''}
                    onChange={(e) => setDraftById((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Draft your spoken response…"
                    className="tech-drill-textarea w-full"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={evaluatingId === q.id || !(draftById[q.id] ?? '').trim()}
                      onClick={() => void runEvaluate(q)}
                      className="tech-primary-btn disabled:opacity-50"
                    >
                      {evaluatingId === q.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                      ) : null}
                      Evaluate
                    </button>
                    {evalErr ? <span className="text-2xs text-bad">{evalErr}</span> : null}
                  </div>
                  {evaluation ? (
                    <div className="rounded border border-edge bg-panel2/60 p-2 text-xs">
                      <strong className="font-mono text-ink">{evaluation.score}/100</strong>{' '}
                      <span className="tech-cmdk-badge is-accent">{evaluation.verdict}</span>
                      <p className="mt-1 text-ink2">{evaluation.feedback}</p>
                    </div>
                  ) : null}
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </div>
  );
}
