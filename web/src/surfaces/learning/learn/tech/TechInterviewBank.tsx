import { isEditableTarget } from '@/lib/utils/keyboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { PracticePanel } from '@/hooks/techPrep/QuestionPractice';
import { useAppSearch } from '@/lib/navigation/useAppLocation';
import { controlOwnsPress } from './practiceKeys';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import type { TopicReviewCard } from '@/hooks/techPrep/topicReviewCards';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { AddToInterviewSet, InterviewerSet } from './InterviewerSet';
import { OralAnswerTimer } from './OralAnswerTimer';
import { TechAnswerScore } from './TechAnswerScore';
import { TechSkillIcon } from './TechSkillIcon';
import type { TechPrepController } from './useTechPrepController';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';

type DifficultyFilter = 'all' | 'core' | 'production' | 'staff';
type KindFilter =
  'all' | 'concept' | 'tradeoff' | 'pitfall' | 'debugging' | 'system_design' | 'resume_verify';
type SourceFilter = 'all' | 'curated';
type StatusFilter = 'all' | 'unpracticed' | 'practiced' | 'resume';

import {
  KIND_LABELS,
  flattenInterviewQuestions,
  type FlattenedInterviewQuestion,
} from './techInterviewQuestions';

/** Rows drawn at first; the list grows when J walks past the last one. */
const LIST_LIMIT = 120;

export function TechInterviewBank({
  skills,
  controller,
  resumeMatches,
  initialSkillIds,
  initialQuestionId,
  onSelectSkill,
  cards,
  onGrade,
}: {
  skills: readonly TechSkillDef[];
  controller: TechPrepController;
  resumeMatches: ReadonlyMap<string, ResumeSkillMatch>;
  initialSkillIds?: readonly string[] | undefined;
  initialQuestionId?: string | undefined;
  onSelectSkill: (skillId: string) => void;
  cards: Readonly<Record<string, TopicReviewCard>>;
  onGrade: (question: { id: string; skillId: string }, rating: TechPrepRating) => void;
}) {
  const allQuestions = useMemo(() => flattenInterviewQuestions(skills), [skills]);
  const [showFilters, setShowFilters] = useState(false);
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [skillFilter, setSkillFilter] = useState<string[]>(() => [...(initialSkillIds ?? [])]);
  const [selectedKey, setSelectedKey] = useState<string | null>(() => initialQuestionId ?? null);
  const params = new URLSearchParams(useAppSearch());
  const interviewer = params.get('interviewer') === '1';
  const review = params.get('review') === '1';
  const switchMode = (next: boolean) => {
    const selection = new URLSearchParams({ mode: 'questions' });
    if (skillFilter.length) selection.set('skills', skillFilter.join(','));
    if (active) selection.set('question', active.id);
    if (next) selection.set('interviewer', '1');
    pushAppUrl(pagePath('tech') + '?' + selection);
  };

  useEffect(() => {
    setSkillFilter([...(initialSkillIds ?? [])]);
    setSelectedKey(initialQuestionId ?? null);
  }, [initialSkillIds, initialQuestionId]);

  const skillSet = useMemo(() => new Set(skillFilter), [skillFilter]);

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return allQuestions.filter((item) => {
      if (skillSet.size > 0 && !skillSet.has(item.skill.id)) return false;
      if (difficulty !== 'all' && item.difficulty !== difficulty) return false;
      if (kind !== 'all' && item.kind !== kind) return false;
      if (source === 'curated' && item.source !== 'curated') return false;
      const practiced = controller.isQuestionPracticed(item.skill.id, item.id);
      if (status === 'practiced' && !practiced) return false;
      if (status === 'unpracticed' && practiced) return false;
      if (status === 'resume' && !resumeMatches.has(item.skill.id)) return false;
      if (terms.length) {
        const hay =
          `${item.skill.name} ${item.skill.id} ${item.question} ${item.conciseAnswer} ${item.kind}`.toLowerCase();
        if (!terms.every((term) => hay.includes(term))) return false;
      }
      return true;
    });
  }, [allQuestions, skillSet, difficulty, kind, source, status, query, controller, resumeMatches]);

  const resetFilters = () => {
    setQuery('');
    setDifficulty('all');
    setKind('all');
    setSource('all');
    setStatus('all');
    setSkillFilter([]);
  };
  const hasFilters =
    query ||
    difficulty !== 'all' ||
    kind !== 'all' ||
    source !== 'all' ||
    status !== 'all' ||
    skillFilter.length > 0;

  const active = filtered.find((f) => f.id === selectedKey) ?? filtered[0] ?? null;
  const activeIndex = active ? filtered.indexOf(active) : 0;
  const shownCount = Math.max(LIST_LIMIT, activeIndex + 1);
  const listRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (listRef.current?.contains(document.activeElement)) row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [active?.id]);

  useEffect(() => {
    if (interviewer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!active || filtered.length === 0) return;
      const idx = filtered.findIndex((x) => x.id === active.id);
      if (
        event.target instanceof HTMLElement &&
        listRef.current?.contains(event.target) &&
        ['Home', 'End', 'ArrowDown', 'ArrowUp'].includes(event.key)
      ) {
        event.preventDefault();
        const index =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? filtered.length - 1
              : Math.max(
                  0,
                  Math.min(filtered.length - 1, idx + (event.key === 'ArrowDown' ? 1 : -1)),
                );
        setSelectedKey(filtered[index]!.id);
      } else if (event.key === 'j' || event.key === 'J') {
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
      } else if (event.code === 'Space' && !controlOwnsPress(event.target)) {
        event.preventDefault();
        revealRef.current?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, filtered, controller, interviewer]);

  const curatedTotal = useMemo(
    () => allQuestions.filter((q) => q.source === 'curated').length,
    [allQuestions],
  );
  const practicedTotal = useMemo(
    () => allQuestions.filter((q) => controller.isQuestionPracticed(q.skill.id, q.id)).length,
    [allQuestions, controller],
  );

  const activePackId = active ? `interview:${active.skill.id}:${active.id}` : '';
  const activeInPack = active
    ? controller.studyPackItems.some((item) => item.id === activePackId)
    : false;
  const activeResumeMatch = active ? resumeMatches.get(active.skill.id) : undefined;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Interview mode">
        <button
          tabIndex={0}
          type="button"
          className={`tech-chip-btn ${interviewer ? '' : 'is-active'}`}
          aria-pressed={!interviewer}
          onClick={() => switchMode(false)}
        >
          Practice
        </button>
        <button
          tabIndex={0}
          type="button"
          className={`tech-chip-btn ${interviewer ? 'is-active' : ''}`}
          aria-pressed={interviewer}
          onClick={() => switchMode(true)}
        >
          Interviewer
        </button>
        {initialQuestionId && history.length > 1 && (
          <button
            tabIndex={0}
            type="button"
            className="ml-auto text-xs text-accent hover:underline"
            onClick={() => history.back()}
          >
            ← Back
          </button>
        )}
      </div>
      {interviewer ? (
        <InterviewerSet skillIds={skillFilter} questionId={initialQuestionId} />
      ) : (
        <>
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn md:!hidden"
            aria-expanded={showFilters}
            onClick={() => setShowFilters(!showFilters)}
          >
            {showFilters ? 'Hide filters' : 'Filter questions'} · {filtered.length}
          </button>
          <div className="tech-telemetry-strip !hidden md:!flex">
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

          <div
            className={`flex-wrap items-center gap-2 md:flex ${showFilters ? 'flex' : 'hidden'}`}
          >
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
                className="tech-filter-input w-full !pl-8"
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
            {hasFilters ? (
              <button tabIndex={0} type="button" className="tech-chip-btn" onClick={resetFilters}>
                Clear filters
              </button>
            ) : null}
          </div>

          <div className="tech-iq-workbench">
            <div
              ref={listRef}
              className="tech-iq-list"
              role="listbox"
              aria-label="Interview questions"
            >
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
                      tabIndex={selected ? 0 : -1}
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
                          <CircleIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 text-left">
                        <span className="mb-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-2xs font-semibold text-ink2">
                            {item.skill.name}
                          </span>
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
                  Select a question to practice.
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
                          <span className="tech-facet tech-facet--compact">
                            {active.difficulty}
                          </span>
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
                      <AddToInterviewSet skillId={active.skill.id} question={active} />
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

                  {activeResumeMatch?.evidence[0] ? (
                    <div className="rounded-md border border-accent/30 bg-accent-bg px-3 py-2 text-2xs text-ink2">
                      <span className="font-semibold text-ink">Your resume hook: </span>
                      {activeResumeMatch.evidence[0].snippet}
                    </div>
                  ) : null}

                  <OralAnswerTimer key={`oral:${active.id}`} />

                  <PracticePanel
                    key={controller.viewerScope + ':' + active.id}
                    scope={controller.viewerScope}
                    question={active}
                    skillId={active.skill.id}
                    card={cards[active.id]}
                    revealRef={revealRef}
                    review={review && initialQuestionId === active.id}
                    onGrade={(rating) =>
                      onGrade({ id: active.id, skillId: active.skill.id }, rating)
                    }
                    evaluate={(draft) => <AnswerCheck question={active} draft={draft} />}
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function AnswerCheck({ question, draft }: { question: FlattenedInterviewQuestion; draft: string }) {
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<SkillAnswerEvaluationResult | null>(null);
  const runEvaluation = async () => {
    if (!draft.trim() || evaluating) return;
    setEvaluating(true);
    setEvalError(null);
    const res = await evaluateTechSkillAnswer({
      skillId: question.skill.id,
      questionId: question.id,
      kind: question.kind,
      question: question.question,
      keyPoints: [...question.keyPoints],
      modelAnswer: question.deepAnswer,
      answer: draft.trim(),
    });
    setEvaluating(false);
    if (!res.ok || !res.data) {
      setEvalError((!res.ok && res.error) || 'Could not evaluate answer right now.');
      return;
    }
    setEvaluation(res.data);
  };
  return (
    <div>
      <div className="mt-2 flex items-center gap-2">
        <button
          tabIndex={0}
          type="button"
          disabled={evaluating || !draft.trim()}
          onClick={() => void runEvaluation()}
          className="tech-primary-btn disabled:opacity-50"
        >
          {evaluating ? <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden /> : null}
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
  );
}
