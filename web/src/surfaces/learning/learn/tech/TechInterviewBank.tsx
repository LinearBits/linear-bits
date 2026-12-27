import { isEditableTarget } from '@/lib/utils/keyboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  BookmarkPlusIcon,
  CheckIcon,
  CheckCircle2Icon,
  CircleIcon,
  FileTextIcon,
  Loader2Icon,
  MessageSquareTextIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import {
  evaluateTechSkillAnswer,
  type SkillAnswerEvaluationResult,
} from '@/platform/api/techPrepApi';
import { controlOwnsPress } from './practiceKeys';
import { TechAnswerScore } from './TechAnswerScore';
import { TechSkillIcon } from './TechSkillIcon';
import type { TechPrepController } from './useTechPrepController';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';

type DifficultyFilter = 'all' | 'core' | 'production' | 'staff';
type KindFilter =
  'all' | 'concept' | 'tradeoff' | 'pitfall' | 'debugging' | 'system_design' | 'resume_verify';
type SourceFilter = 'all' | 'curated';
type StatusFilter = 'all' | 'unpracticed' | 'practiced' | 'resume';

import { KIND_LABELS, flattenInterviewQuestions } from './techInterviewQuestions';

/** Rows drawn at first; the list grows when J walks past the last one. */
const LIST_LIMIT = 120;

export function TechInterviewBank({
  skills,
  controller,
  resumeMatches,
  initialSkillIds,
  initialQuestionId,
  onSelectSkill,
}: {
  skills: readonly TechSkillDef[];
  controller: TechPrepController;
  resumeMatches: ReadonlyMap<string, ResumeSkillMatch>;
  initialSkillIds?: readonly string[] | undefined;
  initialQuestionId?: string | undefined;
  onSelectSkill: (skillId: string) => void;
}) {
  const allQuestions = useMemo(() => flattenInterviewQuestions(skills), [skills]);
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [skillFilter, setSkillFilter] = useState<string[]>(() => [...(initialSkillIds ?? [])]);
  const [selectedKey, setSelectedKey] = useState<string | null>(() => initialQuestionId ?? null);
  const [depthMode, setDepthMode] = useState<'concise' | 'deep'>('concise');
  const [answerVisible, setAnswerVisible] = useState(true);
  const [draft, setDraft] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<SkillAnswerEvaluationResult | null>(null);

  useEffect(() => {
    if (initialSkillIds?.length) setSkillFilter([...initialSkillIds]);
  }, [initialSkillIds]);

  const skillSet = useMemo(() => new Set(skillFilter), [skillFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allQuestions.filter((item) => {
      if (skillSet.size > 0 && !skillSet.has(item.skill.id)) return false;
      if (difficulty !== 'all' && item.difficulty !== difficulty) return false;
      if (kind !== 'all' && item.kind !== kind) return false;
      if (source === 'curated' && item.source !== 'curated') return false;
      const practiced = controller.isQuestionPracticed(item.skill.id, item.id);
      if (status === 'practiced' && !practiced) return false;
      if (status === 'unpracticed' && practiced) return false;
      if (status === 'resume' && !resumeMatches.has(item.skill.id)) return false;
      if (q) {
        const hay =
          `${item.skill.name} ${item.skill.id} ${item.question} ${item.conciseAnswer} ${item.kind}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allQuestions, skillSet, difficulty, kind, source, status, query, controller, resumeMatches]);

  const active = filtered.find((f) => f.id === selectedKey) ?? filtered[0] ?? null;
  const activeIndex = active ? filtered.indexOf(active) : 0;
  const shownCount = Math.max(LIST_LIMIT, activeIndex + 1);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [active?.id]);

  useEffect(() => {
    setDraft('');
    setEvaluation(null);
    setEvalError(null);
  }, [active?.id]);

  // Keyboard-first navigation: j/k next/prev question, m mark practiced, space toggle answer
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!active || filtered.length === 0) return;
      const idx = filtered.findIndex((x) => x.id === active.id);
      if (event.key === 'j' || event.key === 'J') {
        event.preventDefault();
        const next = filtered[Math.min(filtered.length - 1, idx + 1)];
        if (next) setSelectedKey(next.id);
      } else if (event.key === 'k' || event.key === 'K') {
        event.preventDefault();
        const prev = filtered[Math.max(0, idx - 1)];
        if (prev) setSelectedKey(prev.id);
      } else if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        controller.toggleQuestionPracticed(active.skill.id, active.id);
      } else if (event.code === 'Space') {
        // Space on a focused control presses that control.
        if (controlOwnsPress(event.target)) return;
        event.preventDefault();
        setAnswerVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, filtered, controller]);

  const curatedTotal = useMemo(
    () => allQuestions.filter((q) => q.source === 'curated').length,
    [allQuestions],
  );
  const practicedTotal = useMemo(
    () => allQuestions.filter((q) => controller.isQuestionPracticed(q.skill.id, q.id)).length,
    [allQuestions, controller],
  );

  const evaluationSeq = useRef(0);
  useEffect(
    () => () => {
      evaluationSeq.current += 1;
      setEvaluating(false);
    },
    [active?.id],
  );
  const runEvaluation = async () => {
    if (!active || !draft.trim() || evaluating) return;
    const seq = ++evaluationSeq.current;
    setEvaluating(true);
    setEvalError(null);
    const res = await evaluateTechSkillAnswer({
      skillId: active.skill.id,
      questionId: active.id,
      kind: active.kind,
      question: active.question,
      keyPoints: [...active.keyPoints],
      modelAnswer: active.deepAnswer,
      answer: draft.trim(),
    });
    // The learner moved to another question while this one was being graded.
    if (seq !== evaluationSeq.current) return;
    setEvaluating(false);
    if (!res.ok) {
      setEvalError(res.error ?? 'Could not evaluate answer right now.');
      return;
    }
    if (!res.data) {
      setEvalError('Could not evaluate answer right now.');
      return;
    }
    setEvaluation(res.data);
  };

  const activePracticed = active
    ? controller.isQuestionPracticed(active.skill.id, active.id)
    : false;
  const activePackId = active ? `interview:${active.skill.id}:${active.id}` : '';
  const activeInPack = active
    ? controller.studyPackItems.some((item) => item.id === activePackId)
    : false;
  const activeResumeMatch = active ? resumeMatches.get(active.skill.id) : undefined;

  return (
    <div className="space-y-3">
      <div className="tech-telemetry-strip">
        <div className="tech-telemetry-item">
          <span className="tech-telemetry-item__label">Total bank</span>
          <span className="tech-telemetry-item__val">{allQuestions.length}</span>
        </div>
        <div className="tech-telemetry-item">
          <span className="tech-telemetry-item__label">Curated deep</span>
          <span className="tech-telemetry-item__val">{curatedTotal}</span>
        </div>
        <div className="tech-telemetry-item">
          <span className="tech-telemetry-item__label">Practiced</span>
          <span className="tech-telemetry-item__val">{practicedTotal}</span>
        </div>
        <div className="tech-telemetry-item">
          <span className="tech-telemetry-item__label">Matching</span>
          <span className="tech-telemetry-item__val">{filtered.length}</span>
        </div>
        <span className="ml-auto hidden font-mono text-2xs text-ink3 lg:inline">
          <kbd>J</kbd>/<kbd>K</kbd> move · <kbd>Space</kbd> answer · <kbd>M</kbd> practiced
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <SearchIcon
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter questions"
            placeholder="Filter questions by skill, mechanism, or pitfall…"
            className="tech-filter-input w-full pl-8"
          />
        </label>

        <select
          aria-label="Difficulty"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value as DifficultyFilter)}
          className="tech-filter-select"
        >
          <option value="all">All tiers</option>
          <option value="core">Core</option>
          <option value="production">Production</option>
          <option value="staff">Staff</option>
        </select>

        <select
          aria-label="Question type"
          value={kind}
          onChange={(e) => setKind(e.target.value as KindFilter)}
          className="tech-filter-select"
        >
          <option value="all">All kinds</option>
          <option value="concept">Concept</option>
          <option value="tradeoff">Trade-off</option>
          <option value="pitfall">Pitfall</option>
          <option value="debugging">Debugging</option>
          <option value="system_design">System Design</option>
          <option value="resume_verify">Resume Verify</option>
        </select>

        <button
          tabIndex={0}
          type="button"
          aria-pressed={source === 'curated'}
          onClick={() => setSource((s) => (s === 'curated' ? 'all' : 'curated'))}
          className={`tech-chip-btn ${source === 'curated' ? 'is-active' : ''}`}
        >
          <SparklesIcon className="h-3 w-3" aria-hidden />
          Curated
        </button>

        {(
          [
            'all',
            'unpracticed',
            'practiced',
            ...(resumeMatches.size > 0 ? ['resume'] : []),
          ] as StatusFilter[]
        ).map((st) => (
          <button
            tabIndex={0}
            key={st}
            type="button"
            aria-pressed={status === st}
            onClick={() => setStatus(st)}
            className={`tech-chip-btn ${status === st ? 'is-active' : ''}`}
          >
            {st === 'all'
              ? 'All'
              : st === 'resume'
                ? 'On my resume'
                : st === 'practiced'
                  ? 'Practiced'
                  : 'Unpracticed'}
          </button>
        ))}

        {skillFilter.length > 0 ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => setSkillFilter([])}
            className="tech-chip-btn is-active"
          >
            Filtered: {skillFilter.slice(0, 3).join(', ')}
            {skillFilter.length > 3 ? ` +${skillFilter.length - 3}` : ''}
            <XIcon className="h-3 w-3" aria-hidden />
          </button>
        ) : null}
      </div>

      <div className="tech-iq-workbench">
        <div ref={listRef} className="tech-iq-list" role="listbox" aria-label="Interview questions">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-ink3">
              No interview questions match the current filters.
            </p>
          ) : (
            filtered.slice(0, shownCount).map((item) => {
              const selected = active?.id === item.id;
              const practiced = controller.isQuestionPracticed(item.skill.id, item.id);
              const onResume = resumeMatches.has(item.skill.id);
              return (
                <button
                  tabIndex={0}
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`tech-iq-row ${selected ? 'is-active' : ''}`}
                  onClick={() => setSelectedKey(item.id)}
                >
                  <span className="mt-0.5 shrink-0">
                    {practiced ? (
                      <CheckCircle2Icon className="h-3.5 w-3.5 text-good" aria-hidden />
                    ) : (
                      <CircleIcon className="h-3.5 w-3.5 text-ink3/50" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="mb-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-2xs font-semibold text-ink2">{item.skill.name}</span>
                      <span className="tech-facet tech-facet--compact">{item.difficulty}</span>
                      <span className="tech-facet tech-facet--compact">
                        {KIND_LABELS[item.kind] ?? item.kind}
                      </span>
                      {item.source === 'curated' ? (
                        <span className="tech-cmdk-badge is-accent">Curated</span>
                      ) : null}
                      {onResume ? (
                        <FileTextIcon
                          className="h-2.5 w-2.5 text-accent"
                          aria-label="On your resume"
                        />
                      ) : null}
                    </span>
                    <span className="line-clamp-2 text-xs leading-snug text-ink">
                      {item.question}
                    </span>
                  </span>
                </button>
              );
            })
          )}
          {filtered.length > shownCount ? (
            <p className="border-t border-edge px-3 py-2 text-center font-mono text-2xs text-ink3">
              Showing first {shownCount} of {filtered.length} — narrow filters to focus.
            </p>
          ) : null}
        </div>

        <div className="tech-iq-detail">
          {!active ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center p-6 text-center text-xs text-ink3">
              <MessageSquareTextIcon className="mb-2 h-6 w-6 opacity-50" aria-hidden />
              Select a question to inspect the rubric, model answer, and evaluator.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-edge pb-3">
                <div className="flex items-center gap-2">
                  <TechSkillIcon
                    skillId={active.skill.id}
                    lucideName={active.skill.icon}
                    size="sm"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => onSelectSkill(active.skill.id)}
                        className="text-xs font-semibold text-accent hover:underline"
                      >
                        {active.skill.name} →
                      </button>
                      <span className="tech-facet tech-facet--compact">{active.difficulty}</span>
                      <span className="tech-facet tech-facet--compact">
                        {KIND_LABELS[active.kind] ?? active.kind}
                      </span>
                      {active.source === 'curated' ? (
                        <span className="tech-cmdk-badge is-accent">Curated</span>
                      ) : null}
                    </div>
                    {active.roles.length > 0 ? (
                      <p className="mt-0.5 text-2xs text-ink3">{active.roles.join(' · ')}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={activePracticed}
                    onClick={() => controller.toggleQuestionPracticed(active.skill.id, active.id)}
                    className={`tech-header-action ${activePracticed ? 'is-accent-active' : ''}`}
                  >
                    <CheckCircle2Icon className="h-3 w-3" aria-hidden />
                    {activePracticed ? 'Practiced' : 'Mark practiced'}
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={activeInPack}
                    onClick={() =>
                      controller.toggleStudyPackItem({
                        id: activePackId,
                        skillId: active.skill.id,
                        kind: 'interview',
                        label: `${active.skill.name}: ${active.question.slice(0, 80)}`,
                      })
                    }
                    className={`tech-header-action ${activeInPack ? 'is-accent-active' : ''}`}
                  >
                    {activeInPack ? (
                      <CheckIcon className="h-3 w-3" aria-hidden />
                    ) : (
                      <BookmarkPlusIcon className="h-3 w-3" aria-hidden />
                    )}
                    {activeInPack ? 'In pack' : '+ Pack'}
                  </button>
                </div>
              </div>

              <div>
                <h3 className="m-0 text-sm font-semibold leading-snug text-ink">
                  {active.question}
                </h3>
                <p className="mt-1.5 text-xs text-ink3">{active.whyAsked}</p>
              </div>

              {activeResumeMatch?.evidence[0] ? (
                <div className="rounded-md border border-accent/30 bg-accent-bg px-3 py-2 text-2xs text-ink2">
                  <span className="font-semibold text-ink">Your resume hook: </span>
                  {activeResumeMatch.evidence[0].snippet}
                </div>
              ) : null}

              <div className="rounded-md border border-edge bg-panel2/40 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-2xs font-semibold uppercase tracking-wide text-ink3">
                    Model Answer
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="tech-depth-pills">
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={depthMode === 'concise'}
                        className={depthMode === 'concise' ? 'is-active' : undefined}
                        onClick={() => setDepthMode('concise')}
                      >
                        30s TL;DR
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={depthMode === 'deep'}
                        className={depthMode === 'deep' ? 'is-active' : undefined}
                        onClick={() => setDepthMode('deep')}
                      >
                        Deep Dive
                      </button>
                    </div>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setAnswerVisible((v) => !v)}
                      className="tech-chip-btn"
                    >
                      {answerVisible ? 'Hide' : 'Reveal'}
                    </button>
                  </div>
                </div>
                {answerVisible ? (
                  <p className="m-0 text-xs leading-relaxed text-ink2">
                    {depthMode === 'concise' ? active.conciseAnswer : active.deepAnswer}
                  </p>
                ) : (
                  <p className="m-0 text-xs italic text-ink3">
                    Answer hidden — draft your response below or press Space to reveal.
                  </p>
                )}
              </div>

              {active.keyPoints.length > 0 ? (
                <div>
                  <h4 className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-ink3">
                    Rubric checkpoints
                  </h4>
                  <ul className="space-y-1">
                    {active.keyPoints.map((kp) => (
                      <li key={kp} className="flex items-start gap-1.5 text-xs text-ink2">
                        <CheckCircle2Icon
                          className="mt-0.5 h-3 w-3 shrink-0 text-good"
                          aria-hidden
                        />
                        <span>{kp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {active.redFlags.length > 0 ? (
                <div className="rounded-md border border-warn/30 bg-warn/5 p-3">
                  <h4 className="mb-1 flex items-center gap-1 text-2xs font-semibold uppercase tracking-wide text-warn">
                    <AlertTriangleIcon className="h-3 w-3" aria-hidden />
                    Interviewer red flags
                  </h4>
                  <ul className="space-y-1 text-xs text-ink2">
                    {active.redFlags.map((rf) => (
                      <li key={rf}>• {rf}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {active.followUps.length > 0 ? (
                <div>
                  <h4 className="mb-1 text-2xs font-semibold uppercase tracking-wide text-ink3">
                    Likely follow-ups
                  </h4>
                  <ul className="space-y-1 text-xs text-ink2">
                    {active.followUps.map((fu) => (
                      <li key={fu}>→ {fu}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="rounded-md border border-edge bg-panel p-3">
                <label className="mb-1.5 block text-2xs font-semibold uppercase tracking-wide text-ink3">
                  Practice &amp; Check Against Rubric
                </label>
                <textarea
                  rows={3}
                  aria-label="Your practice answer"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Draft your spoken answer — include invariants, trade-offs, failure modes, and a concrete metric…"
                  className="tech-drill-textarea w-full"
                />
                <div className="mt-2 flex items-center gap-2">
                  <button
                    tabIndex={0}
                    type="button"
                    disabled={evaluating || !draft.trim()}
                    onClick={() => void runEvaluation()}
                    className="tech-primary-btn disabled:opacity-50"
                  >
                    {evaluating ? (
                      <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden />
                    ) : null}
                    Evaluate answer
                  </button>
                  {evalError ? (
                    <span role="alert" className="text-2xs text-bad">
                      {evalError}
                    </span>
                  ) : null}
                </div>
                {evaluation ? <TechAnswerScore evaluation={evaluation} /> : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
