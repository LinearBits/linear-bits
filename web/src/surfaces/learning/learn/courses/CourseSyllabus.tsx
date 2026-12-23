import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CircleIcon,
  CircleCheckIcon,
  CircleDotIcon,
  LayoutGridIcon,
  ListIcon,
  LockIcon,
  PlayIcon,
  RotateCcwIcon,
  SparklesIcon,
} from 'lucide-react';
import type { Course, Difficulty } from '@/content/types';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import { microCodingLogo } from '@/content/microCodingLogos';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { ContentLockChip } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import type { MapCardData } from '@/domain/learn/mapTypes';
import {
  KIND_LABEL,
  MATERIAL_META,
  MaterialMeter,
  ProgressBar,
  ProgressRing,
  StatePill,
} from './courseVisuals';
import {
  MATERIAL_OF_KIND,
  MATERIAL_ORDER,
  formatMinutes,
  primaryStep,
  type CourseSummary,
  type MaterialKind,
} from './coursesDashboardModel';
import { CourseMatches, CourseSearch, useCourseSearch } from './CourseSearch';
import { useSyllabusLayout } from './useSyllabusLayout';
import './courses-dashboard.css';

const COLLAPSE_AT = 8;
const DIFFICULTIES: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

type MaterialFilter = 'all' | MaterialKind;
type DifficultyFilter = 'all' | Difficulty;
interface SyllabusSection {
  id: string;
  index: number;
  title: string;
  summary: string;
  cards: MapCardData[];
  required: number;
  done: number;
  optional: boolean;
}

function isRequiredCard(card: MapCardData): boolean {
  return isRequiredCurriculumItem({
    requiredForCompletion: card.requiredForCompletion ?? true,
    curriculumRole: card.curriculumRole ?? 'core',
  });
}

function isDone(card: MapCardData): boolean {
  return card.completed === true || card.status === 'mastered';
}

/** Done and not due for review — what "Hide finished" hides. */
function isFinished(card: MapCardData): boolean {
  return isDone(card) && card.status !== 'review-due';
}

function materialOf(card: MapCardData): MaterialKind {
  return MATERIAL_OF_KIND[card.kind ?? 'problem'];
}

function isPrereqLocked(card: MapCardData): boolean {
  return card.status === 'locked' && !card.paywallLocked;
}

function StatusGlyph({ card, size = 15 }: { card: MapCardData; size?: number }) {
  if (card.status === 'review-due') return <RotateCcwIcon size={size} aria-hidden="true" />;
  if (isDone(card)) return <CircleCheckIcon size={size} aria-hidden="true" />;
  if (card.status === 'locked') return <LockIcon size={size - 1} aria-hidden="true" />;
  if (card.status === 'in-progress') return <CircleDotIcon size={size} aria-hidden="true" />;
  return <CircleIcon size={size} aria-hidden="true" />;
}

function statusWord(card: MapCardData): string {
  if (card.status === 'review-due') return 'review due';
  if (isDone(card)) return 'done';
  if (card.paywallLocked) return 'locked by plan';
  if (card.status === 'locked') return 'locked';
  if (card.status === 'in-progress') return 'in progress';
  return 'not started';
}

function cardLabel(card: MapCardData, lockLabel?: string): string {
  // A plan lock's reason (sign in, token, Pro) lives in the shared map label;
  // the lock chip itself is hidden from screen readers.
  if (card.paywallLocked && lockLabel) return lockLabel;
  return [
    card.title,
    KIND_LABEL[card.kind ?? 'problem'],
    statusWord(card),
    card.difficulty ?? null,
    card.beacon ? 'up next' : null,
    isPrereqLocked(card) && card.blockedBy?.length
      ? `unlocks after ${card.blockedBy.join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/** Stable sort into Learn → Practice → Check, keeping catalog order inside each. */
function byMaterial(cards: readonly MapCardData[]): MapCardData[] {
  return MATERIAL_ORDER.flatMap((kind) => cards.filter((card) => materialOf(card) === kind));
}

function ctaFor(card: MapCardData, verb: string): string {
  if (card.status === 'review-due') return 'Review';
  return isDone(card) ? 'Revisit' : verb;
}

export interface CourseSyllabusProps {
  course: Course;
  summary: CourseSummary;
  /** Item cards from buildCourseGraph — the status every course surface agrees on. */
  cards: readonly MapCardData[];
  trackId?: string;
  trackTitle?: string;
  backLabel: string;
  onBack: () => void;
  onOpenCard: (card: MapCardData) => void;
  /** Course-level actions (free room, credential, board, discussion). */
  actions?: ReactNode;
  /** refId → the map's accessible name, which carries the plan-lock reason. */
  lockLabels?: ReadonlyMap<string, string>;
  /** Every topic of this topic's course, in path order, to move between them. */
  courseTopics?: readonly { id: string; title: string }[];
  onOpenTopic?: (topicId: string) => void;
  chapterId?: string | null;
  onSelectChapter?: (chapterId: string) => void;
}

/**
 * The one course page: every section in order, each split into Learn →
 * Practice → Check, drawn as illustrated cards (or a dense list), with one
 * obvious next step and filters for material, difficulty and finished work.
 */
export function CourseSyllabus({
  course,
  summary,
  cards,
  trackTitle,
  backLabel,
  onBack,
  onOpenCard,
  actions,
  lockLabels,
  courseTopics,
  onOpenTopic,
  chapterId,
  onSelectChapter,
}: CourseSyllabusProps) {
  const [material, setMaterial] = useState<MaterialFilter>('all');
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all');
  const [hideDone, setHideDone] = useState(false);
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useSyllabusLayout();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const searchControls = useCourseSearch();
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastChapterJump = useRef<string | null>(null);
  // A new topic starts with clean filters and at the top, without remounting:
  // the topic chip that was just pressed keeps keyboard focus.
  const [shownCourseId, setShownCourseId] = useState(course.id);
  if (shownCourseId !== course.id) {
    setShownCourseId(course.id);
    setMaterial('all');
    setDifficulty('all');
    setHideDone(false);
    setQuery('');
    setExpanded(new Set());
  }
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [course.id]);

  const sections = useMemo<SyllabusSection[]>(() => {
    const byRef = new Map(cards.map((card) => [card.refId, card]));
    return course.topics
      .map((topic, index) => {
        const topicCards = topic.items.flatMap((item) => {
          const card = byRef.get(item.id);
          return card ? [card] : [];
        });
        const required = topicCards.filter(isRequiredCard);
        return {
          id: topic.id,
          index: index + 1,
          title: topic.title,
          summary: topic.summary?.trim() ?? '',
          cards: topicCards,
          required: required.length,
          done: required.filter(isDone).length,
          optional: topicCards.length > 0 && required.length === 0,
        };
      })
      .filter((section) => section.cards.length > 0);
  }, [course.topics, cards]);

  const search = query.trim().toLowerCase();
  const matchesByChapter = useMemo(
    () =>
      new Map(
        sections.map((section) => {
          const chapterMatches =
            !search || `${section.title} ${section.summary}`.toLowerCase().includes(search);
          const matches = chapterMatches
            ? section.cards
            : section.cards.filter((card) => card.title.toLowerCase().includes(search));
          return [section.id, matches];
        }),
      ),
    [search, sections],
  );

  // Each material chip counts what it would show with the other filters kept.
  const materialCounts = useMemo(() => {
    const counts: Record<MaterialFilter, number> = { all: 0, learn: 0, practice: 0, check: 0 };
    for (const matches of matchesByChapter.values()) {
      for (const card of matches) {
        if (difficulty !== 'all' && card.difficulty !== difficulty) continue;
        if (hideDone && isFinished(card)) continue;
        counts.all += 1;
        counts[materialOf(card)] += 1;
      }
    }
    return counts;
  }, [matchesByChapter, difficulty, hideDone]);

  const difficulties = useMemo(
    () => DIFFICULTIES.filter((level) => cards.some((card) => card.difficulty === level)),
    [cards],
  );

  const step = primaryStep(summary);
  const nextCard = useMemo(
    () => (step ? cards.find((card) => card.refId === step.id) : undefined),
    [cards, step],
  );
  // No step to open but work remains: say what is in the way.
  const blockedCard = useMemo(
    () =>
      nextCard || summary.state === 'completed'
        ? undefined
        : cards.find((card) => isRequiredCard(card) && !isDone(card) && card.status === 'locked'),
    [cards, nextCard, summary.state],
  );

  const Logo = microCodingLogo(course.id);
  const Icon = courseIcon(course.icon);
  const filtered = material !== 'all' || difficulty !== 'all' || hideDone || Boolean(search);

  const clearFilters = () => {
    setMaterial('all');
    setDifficulty('all');
    setHideDone(false);
    setQuery('');
  };

  const scrollToChapter = useCallback((sectionId: string) => {
    const container = scrollRef.current;
    const target = container?.ownerDocument.getElementById(`section-${sectionId}`);
    if (!target || !container?.contains(target)) return;
    target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!chapterId) {
      lastChapterJump.current = null;
      return;
    }
    const key = `${course.id}/${chapterId}`;
    if (lastChapterJump.current === key || !sections.some(({ id }) => id === chapterId)) return;
    lastChapterJump.current = key;
    scrollToChapter(chapterId);
  }, [course.id, chapterId, sections, scrollToChapter]);

  const jumpTo = (sectionId: string) => {
    lastChapterJump.current = `${course.id}/${sectionId}`;
    onSelectChapter?.(sectionId);
    const section = sections.find((entry) => entry.id === sectionId);
    if (section && visibleCards(section).length === 0) {
      // The filters hide that section; show everything, then go there.
      clearFilters();
      requestAnimationFrame(() => scrollToChapter(sectionId));
      return;
    }
    scrollToChapter(sectionId);
  };

  const visibleCards = (section: SyllabusSection) =>
    (matchesByChapter.get(section.id) ?? []).filter(
      (card) =>
        (material === 'all' || materialOf(card) === material) &&
        (difficulty === 'all' || card.difficulty === difficulty) &&
        (!hideDone || !isFinished(card)),
    );

  // Escape leaves the course, as the board used to. Only while focus is on this
  // page, so a dialog above it keeps Escape for itself.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const target = event.target;
    // Portaled popups (discussion, unlock) bubble through React but are not in this DOM.
    if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
    if (target.closest('input, select, textarea, [role="dialog"], dialog')) return;
    onBack();
  };

  return (
    <div
      ref={scrollRef}
      className="course-syllabus"
      data-testid="course-syllabus"
      onKeyDown={onKeyDown}
    >
      <div className="course-syllabus__inner">
        <header className="syllabus-hero">
          <div className="syllabus-hero__nav">
            <button tabIndex={0} type="button" className="courses-link" onClick={onBack}>
              <ArrowLeftIcon size={14} aria-hidden="true" />
              {backLabel}
            </button>
            {actions ? <div className="syllabus-hero__extra">{actions}</div> : null}
          </div>
          <div className="syllabus-hero__main">
            <span className="courses-glyph courses-glyph--xl" aria-hidden="true">
              {Logo ? <Logo className="courses-glyph__logo" /> : <Icon size={28} />}
            </span>
            <div className="syllabus-hero__titles">
              <p className="courses-dash__eyebrow">
                {trackTitle ?? 'Course'} ·{' '}
                {summary.format === 'guided' ? 'Guided course' : 'Practice set'}
              </p>
              <h1 className="syllabus-hero__title">{course.title}</h1>
              {summary.summary ? <p className="syllabus-hero__summary">{summary.summary}</p> : null}
            </div>
            <ProgressRing value={summary.progress} size={64} />
          </div>
          {courseTopics && courseTopics.length > 1 && onOpenTopic ? (
            <nav
              className="syllabus-topics"
              aria-label={`Topics in ${trackTitle ?? 'this course'}`}
            >
              {courseTopics.map((topic, index) => (
                <button
                  tabIndex={0}
                  key={topic.id}
                  type="button"
                  className="syllabus-topics__chip"
                  aria-current={topic.id === course.id ? 'page' : undefined}
                  onClick={() => {
                    if (topic.id !== course.id) onOpenTopic(topic.id);
                  }}
                >
                  <span className="syllabus-topics__index">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {topic.title}
                </button>
              ))}
            </nav>
          ) : null}
          <div className="syllabus-hero__row">
            <div className="syllabus-hero__facts">
              <StatePill state={summary.state} />
              <span>{countLabel(summary.sections, 'section')}</span>
              <span>
                {summary.requiredTotal > 0
                  ? `${summary.requiredDone} of ${summary.requiredTotal} required steps`
                  : 'Extra practice'}
              </span>
              {summary.minutesLeft && summary.state !== 'completed' ? (
                <span>About {formatMinutes(summary.minutesLeft)} left</span>
              ) : null}
            </div>
            <div className="syllabus-hero__materials">
              {MATERIAL_ORDER.map((kind) => (
                <MaterialMeter key={kind} kind={kind} tally={summary.materials[kind]} />
              ))}
            </div>
          </div>
          {nextCard ? (
            <div className="syllabus-hero__actions">
              <button
                tabIndex={0}
                type="button"
                className="courses-btn courses-btn--primary"
                onClick={() => onOpenCard(nextCard)}
              >
                {summary.state === 'review-due' ? (
                  <RotateCcwIcon size={14} aria-hidden="true" />
                ) : (
                  <PlayIcon size={14} aria-hidden="true" />
                )}
                <span>
                  {step === summary.review
                    ? 'Review'
                    : summary.state === 'not-started'
                      ? 'Start'
                      : 'Resume'}
                  : <span className="syllabus-hero__next">{nextCard.title}</span>
                </span>
              </button>
            </div>
          ) : summary.state === 'completed' ? (
            <div className="syllabus-hero__actions">
              <span className="syllabus-hero__done">
                <SparklesIcon size={14} aria-hidden="true" />
                Course complete
              </span>
            </div>
          ) : blockedCard ? (
            <div className="syllabus-hero__actions">
              <p className="syllabus-hero__blocked">
                <LockIcon size={13} aria-hidden="true" />
                {blockedCard.paywallLocked
                  ? `Your next step, ${blockedCard.title}, needs a plan upgrade.`
                  : blockedCard.blockedBy?.length
                    ? `${blockedCard.title} unlocks after ${blockedCard.blockedBy.join(', ')}.`
                    : `${blockedCard.title} is locked for now.`}
              </p>
              {blockedCard.paywallLocked ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="courses-btn"
                  onClick={() => onOpenCard(blockedCard)}
                >
                  See how to unlock
                </button>
              ) : null}
            </div>
          ) : null}
        </header>

        <div className="syllabus-layout">
          <nav className="syllabus-outline" aria-label="Sections">
            <p className="syllabus-outline__label">Sections</p>
            <ol>
              {sections.map((section) => (
                <li key={section.id}>
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn(
                      'syllabus-outline__item',
                      section.required > 0 && section.done >= section.required && 'is-done',
                      (chapterId ?? nextCard?.topicId) === section.id && 'is-current',
                    )}
                    aria-current={chapterId === section.id ? 'location' : undefined}
                    onClick={() => jumpTo(section.id)}
                  >
                    <span className="syllabus-outline__index">
                      {String(section.index).padStart(2, '0')}
                    </span>
                    <span className="syllabus-outline__title">{section.title}</span>
                    <span className="syllabus-outline__count">
                      {section.optional ? 'Extra' : `${section.done}/${section.required}`}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <div className="syllabus-main">
            <CourseSearch
              controls={searchControls}
              label="Search chapters and lessons"
              query={query}
              onChange={setQuery}
            />
            <div
              className="courses-toolbar syllabus-toolbar"
              role="toolbar"
              aria-label="Filter material"
            >
              <div className="courses-chips" role="group" aria-label="Material">
                {(['all', ...MATERIAL_ORDER] as MaterialFilter[]).map((id) => {
                  const { icon: MIcon, label } =
                    id === 'all' ? { icon: LayoutGridIcon, label: 'All' } : MATERIAL_META[id];
                  return (
                    <button
                      tabIndex={0}
                      key={id}
                      type="button"
                      className="courses-chip"
                      aria-pressed={material === id}
                      disabled={id !== 'all' && materialCounts[id] === 0}
                      onClick={() => setMaterial(id)}
                    >
                      <MIcon size={12} aria-hidden="true" />
                      {label}
                      <span className="courses-chip__count">{materialCounts[id]}</span>
                    </button>
                  );
                })}
              </div>
              <div className="courses-toolbar__end">
                <label className="courses-select syllabus-jump">
                  <span className="sr-only">Jump to section</span>
                  <select
                    value=""
                    onChange={(event) => {
                      if (event.target.value) jumpTo(event.target.value);
                    }}
                  >
                    <option value="">Jump to section</option>
                    {sections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {String(section.index).padStart(2, '0')} · {section.title}
                      </option>
                    ))}
                  </select>
                </label>
                {difficulties.length ? (
                  <label className="courses-select">
                    <span className="sr-only">Difficulty</span>
                    <select
                      value={difficulty}
                      onChange={(event) => setDifficulty(event.target.value as DifficultyFilter)}
                    >
                      <option value="all">Any difficulty</option>
                      {difficulties.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className="courses-toggle">
                  <input
                    type="checkbox"
                    checked={hideDone}
                    onChange={(event) => setHideDone(event.target.checked)}
                  />
                  Hide finished
                </label>
                <div className="courses-segment" role="group" aria-label="Layout">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={layout === 'cards'}
                    aria-label="Cards"
                    title="Cards"
                    onClick={() => setLayout('cards')}
                  >
                    <LayoutGridIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={layout === 'list'}
                    aria-label="List"
                    title="List"
                    onClick={() => setLayout('list')}
                  >
                    <ListIcon size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <CourseMatches
              filtered={filtered}
              count={materialCounts[material]}
              item="item"
              controls={searchControls}
              onReset={clearFilters}
            />
            {sections.map((section) => {
              const visible = visibleCards(section);
              if (!visible.length) return null;
              const isOpen = expanded.has(section.id) || visible.length <= COLLAPSE_AT;
              const shown = isOpen ? visible : visible.slice(0, COLLAPSE_AT);
              return (
                <section
                  key={section.id}
                  className={cn(
                    'syllabus-section',
                    section.optional && 'syllabus-section--optional',
                  )}
                  data-section-id={section.id}
                  id={`section-${section.id}`}
                  tabIndex={-1}
                  aria-labelledby={`syllabus-${section.id}`}
                >
                  <header className="syllabus-section__head">
                    <span className="syllabus-section__index" aria-hidden="true">
                      {String(section.index).padStart(2, '0')}
                    </span>
                    <div className="syllabus-section__titles">
                      <h2 id={`syllabus-${section.id}`}>{section.title}</h2>
                      {section.summary ? <p>{section.summary}</p> : null}
                    </div>
                    {section.optional ? (
                      <span className="syllabus-tag">Extra practice</span>
                    ) : (
                      <span className="syllabus-section__progress">
                        <span>
                          {section.done}/{section.required}
                        </span>
                        <ProgressBar
                          value={section.required ? section.done / section.required : 0}
                        />
                      </span>
                    )}
                  </header>
                  {layout === 'cards' ? (
                    // One grid per section keeps it compact; the cards still run
                    // Learn → Practice → Check and each names its material.
                    <ol className="syllabus-cards">
                      {byMaterial(shown).map((card) => (
                        <SyllabusCard
                          key={card.refId}
                          card={card}
                          label={cardLabel(card, lockLabels?.get(card.refId))}
                          material={materialOf(card)}
                          inOptionalSection={section.optional}
                          onOpen={onOpenCard}
                        />
                      ))}
                    </ol>
                  ) : (
                    MATERIAL_ORDER.map((kind) => {
                      const group = shown.filter((card) => materialOf(card) === kind);
                      if (!group.length) return null;
                      const meta = MATERIAL_META[kind];
                      const KIcon = meta.icon;
                      return (
                        <div key={kind} className={cn('syllabus-group', `syllabus-group--${kind}`)}>
                          <p className="syllabus-group__label">
                            <KIcon size={12} aria-hidden="true" />
                            {meta.label}
                            <span className="syllabus-group__count">{group.length}</span>
                          </p>
                          <ol className="syllabus-rows">
                            {group.map((card) => (
                              <SyllabusRow
                                key={card.refId}
                                card={card}
                                label={cardLabel(card, lockLabels?.get(card.refId))}
                                verb={meta.verb}
                                inOptionalSection={section.optional}
                                onOpen={onOpenCard}
                              />
                            ))}
                          </ol>
                        </div>
                      );
                    })
                  )}
                  {!isOpen ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="courses-link syllabus-section__more"
                      onClick={() => setExpanded((prev) => new Set(prev).add(section.id))}
                    >
                      Show all {visible.length}
                      <ArrowRightIcon size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                </section>
              );
            })}
            {sections.length === 0 ? (
              <div className="courses-empty">
                <p>This course has no published material yet.</p>
              </div>
            ) : null}
            {filtered && materialCounts[material] === 0 ? (
              <div className="courses-empty">
                <p>Nothing left here with these filters.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ItemViewProps {
  card: MapCardData;
  /** Accessible name, built once by the page. */
  label: string;
  verb: string;
  /** The section header already says "Extra practice"; a tag on every item is noise. */
  inOptionalSection: boolean;
  onOpen: (card: MapCardData) => void;
}

function ItemTags({ card, inOptionalSection }: Pick<ItemViewProps, 'card' | 'inOptionalSection'>) {
  return (
    <>
      {card.beacon ? <span className="syllabus-tag syllabus-tag--next">Up next</span> : null}
      {!isRequiredCard(card) && !inOptionalSection ? (
        <span className="syllabus-tag">Optional</span>
      ) : null}
    </>
  );
}

function ItemMeta({ card }: { card: MapCardData }) {
  const blocked = isPrereqLocked(card) && card.blockedBy?.length;
  if (!card.difficulty && !card.meta && !blocked) return null;
  return (
    <span className="syllabus-row__meta">
      {card.difficulty ? (
        <span className={cn('syllabus-diff', `syllabus-diff--${card.difficulty.toLowerCase()}`)}>
          {card.difficulty}
        </span>
      ) : null}
      {card.meta ? <span>{card.meta}</span> : null}
      {blocked ? <span>After {card.blockedBy?.join(', ')}</span> : null}
    </span>
  );
}

/** Memoized: a large section re-renders on every filter toggle and progress tick. */
const SyllabusCard = memo(function SyllabusCard({
  card,
  label,
  material,
  inOptionalSection,
  onOpen,
}: Omit<ItemViewProps, 'verb'> & { material: MaterialKind }) {
  const locked = isPrereqLocked(card);
  const meta = MATERIAL_META[material];
  const MIcon = meta.icon;
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        className={cn(
          'syllabus-card',
          `syllabus-card--${card.status}`,
          isDone(card) && 'is-done',
          card.beacon && 'is-next',
          card.active && 'is-active',
        )}
        data-material={material}
        // Still focusable, so keyboard and screen-reader users hear what unlocks it.
        aria-disabled={locked || undefined}
        onClick={() => {
          if (!locked) onOpen(card);
        }}
        aria-label={label}
      >
        <span className="syllabus-card__head">
          <span className="syllabus-card__kind">
            <MIcon size={12} aria-hidden="true" />
            {meta.label}
          </span>
          {card.sequence ? (
            <span className="syllabus-card__index">
              {String(card.sequence.index).padStart(2, '0')}
            </span>
          ) : null}
          <span className="syllabus-card__status">
            <StatusGlyph card={card} size={13} />
          </span>
        </span>
        <span className="syllabus-card__body">
          <span className="syllabus-card__title">{card.title}</span>
          <span className="syllabus-card__tags">
            <ItemTags card={card} inOptionalSection={inOptionalSection} />
          </span>
          <ItemMeta card={card} />
          <span className="syllabus-card__foot">
            {card.paywallLocked ? (
              <ContentLockChip unlock={card.unlock} itemKind={card.kind} />
            ) : null}
            {!locked ? (
              <span className="syllabus-card__cta" aria-hidden="true">
                {ctaFor(card, meta.verb)}
                <ArrowRightIcon size={12} />
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
});

function SyllabusRow({ card, label, verb, inOptionalSection, onOpen }: ItemViewProps) {
  const locked = isPrereqLocked(card);
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        className={cn(
          'syllabus-row',
          `syllabus-row--${card.status}`,
          isDone(card) && 'is-done',
          card.beacon && 'is-next',
          card.active && 'is-active',
        )}
        // Still focusable, so keyboard and screen-reader users hear what unlocks it.
        aria-disabled={locked || undefined}
        onClick={() => {
          if (!locked) onOpen(card);
        }}
        aria-label={label}
      >
        <span className="syllabus-row__status">
          <StatusGlyph card={card} />
        </span>
        <span className="syllabus-row__body">
          <span className="syllabus-row__title">
            {card.title}
            <ItemTags card={card} inOptionalSection={inOptionalSection} />
          </span>
          <ItemMeta card={card} />
        </span>
        {card.paywallLocked ? (
          <ContentLockChip
            unlock={card.unlock}
            itemKind={card.kind}
            className="syllabus-row__lock"
          />
        ) : null}
        {!locked ? (
          <span className="syllabus-row__cta" aria-hidden="true">
            {ctaFor(card, verb)}
            <ArrowRightIcon size={12} />
          </span>
        ) : null}
      </button>
    </li>
  );
}
