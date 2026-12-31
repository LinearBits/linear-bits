import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ArrowRightIcon, LayoutGridIcon, ListIcon } from 'lucide-react';
import type { Course } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import type { MapCardData } from '@/domain/learn/mapTypes';
import { MATERIAL_META, ProgressBar } from './courseVisuals';
import { MATERIAL_ORDER, primaryStep, type CourseSummary } from './coursesDashboardModel';
import { CourseMatches, CourseSearch, useCourseSearch } from './CourseSearch';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { useAppLink } from '@/hooks/useAppLink';
import { CourseSectionPath } from '@/components/shared/CourseSectionPath';
import { CourseSyllabusHero } from './CourseSyllabusHero';
import {
  COLLAPSE_AT,
  DIFFICULTIES,
  SyllabusCard,
  SyllabusRow,
  byMaterial,
  cardLabel,
  isDone,
  isFinished,
  isRequiredCard,
  materialOf,
  type DifficultyFilter,
  type MaterialFilter,
  type SyllabusSection,
} from './courseSyllabusItems';
import { useSyllabusLayout } from './useSyllabusLayout';
import './courses-dashboard.css';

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
  const [focus, setFocus] = useState<'all' | 'required' | 'review'>('all');
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useSyllabusLayout();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const searchControls = useCourseSearch();
  const appLink = useAppLink();
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastChapterJump = useRef<string | null>(null);
  const [visibleSectionId, setVisibleSectionId] = useState<string | null | undefined>();
  // A new topic starts with clean filters and at the top, without remounting:
  // the topic chip that was just pressed keeps keyboard focus.
  const [shownCourseId, setShownCourseId] = useState(course.id);
  if (shownCourseId !== course.id) {
    setShownCourseId(course.id);
    setMaterial('all');
    setDifficulty('all');
    setHideDone(false);
    setFocus('all');
    setQuery('');
    setExpanded(new Set());
    setVisibleSectionId(undefined);
  }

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
          const matches = section.cards.filter((card) => {
            if (!chapterMatches && !card.title.toLowerCase().includes(search)) return false;
            if (focus === 'required' && !isRequiredCard(card)) return false;
            if (focus === 'review' && card.status !== 'review-due') return false;
            if (difficulty !== 'all' && card.difficulty !== difficulty) return false;
            return !hideDone || !isFinished(card);
          });
          return [section.id, matches];
        }),
      ),
    [search, sections, focus, difficulty, hideDone],
  );

  // Each material chip counts what it would show with the other filters kept.
  const materialCounts = useMemo(() => {
    const counts: Record<MaterialFilter, number> = { all: 0, learn: 0, practice: 0, check: 0 };
    for (const matches of matchesByChapter.values()) {
      for (const card of matches) {
        counts.all += 1;
        counts[materialOf(card)] += 1;
      }
    }
    return counts;
  }, [matchesByChapter]);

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

  const filtered =
    material !== 'all' || difficulty !== 'all' || focus !== 'all' || hideDone || Boolean(search);

  const clearFilters = () => {
    setFocus('all');
    setMaterial('all');
    setDifficulty('all');
    setHideDone(false);
    setQuery('');
  };

  const scrollToChapter = useCallback((sectionId: string, behavior: ScrollBehavior = 'smooth') => {
    const container = scrollRef.current;
    const target = container?.ownerDocument.getElementById(`section-${sectionId}`);
    if (!target || !container?.contains(target)) return;
    target.scrollIntoView?.({
      behavior: readReducedMotion() ? 'instant' : behavior,
      block: 'start',
    });
    target.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!chapterId) {
      if (lastChapterJump.current !== course.id) scrollRef.current?.scrollTo?.({ top: 0 });
      lastChapterJump.current = course.id;
      return;
    }
    const key = `${course.id}/${chapterId}`;
    if (lastChapterJump.current === key || !sections.some(({ id }) => id === chapterId)) return;
    lastChapterJump.current = key;
    scrollToChapter(chapterId, 'instant');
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

  const visibleByChapter = useMemo(() => {
    if (material === 'all') return matchesByChapter;
    return new Map(
      Array.from(matchesByChapter, ([id, entries]) => [
        id,
        entries.filter((card) => materialOf(card) === material),
      ]),
    );
  }, [matchesByChapter, material]);
  const visibleCards = (section: SyllabusSection) => visibleByChapter.get(section.id) ?? [];

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-section-id]'));
    if (!targets.length) {
      setVisibleSectionId(null);
      return;
    }
    let frame: number | undefined;
    const updateLocation = () => {
      frame = undefined;
      const height = root.clientHeight;
      if (!height) return;
      const top = root.getBoundingClientRect().top + Math.min(120, Math.round(height / 3));
      const first = targets.find((target) => target.getBoundingClientRect().bottom > top);
      setVisibleSectionId(
        first && first.getBoundingClientRect().top < top + height / 2
          ? first.dataset.sectionId
          : null,
      );
    };
    function scheduleUpdate() {
      frame ??= requestAnimationFrame(updateLocation);
    }
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
    observer?.observe(root);
    if (root.lastElementChild) observer?.observe(root.lastElementChild);
    root.addEventListener('scroll', scheduleUpdate, { passive: true });
    updateLocation();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      root.removeEventListener('scroll', scheduleUpdate);
      observer?.disconnect();
    };
  }, [visibleByChapter]);
  const currentSectionId = visibleSectionId === undefined ? chapterId : visibleSectionId;
  const longSections = sections.filter((section) => visibleCards(section).length > COLLAPSE_AT);
  const allExpanded = longSections.every((section) => expanded.has(section.id));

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
      <CourseSectionPath
        appLink={appLink}
        course={course}
        section={sections.find((section) => section.id === currentSectionId)}
        inSyllabus
        onCourse={() => scrollRef.current?.scrollTo({ top: 0 })}
      />
      <div className="course-syllabus__inner">
        <CourseSyllabusHero
          course={course}
          summary={summary}
          trackTitle={trackTitle}
          backLabel={backLabel}
          onBack={onBack}
          onOpenCard={onOpenCard}
          actions={actions}
          courseTopics={courseTopics}
          onOpenTopic={onOpenTopic}
          step={step}
          nextCard={nextCard}
          blockedCard={blockedCard}
        />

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
                      disabled={id !== 'all' && materialCounts[id] === 0 && material !== id}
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
                <label className="courses-select">
                  <span className="sr-only">Study focus</span>
                  <select
                    value={focus}
                    onChange={(event) => setFocus(event.target.value as typeof focus)}
                  >
                    <option value="all">All work</option>
                    <option value="required">Required only</option>
                    <option value="review">Review due</option>
                  </select>
                </label>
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
            {longSections.length > 0 ? (
              <button
                tabIndex={0}
                type="button"
                className="courses-link"
                onClick={() =>
                  setExpanded(allExpanded ? new Set() : new Set(longSections.map(({ id }) => id)))
                }
              >
                {allExpanded ? 'Collapse all chapters' : 'Expand all chapters'}
              </button>
            ) : null}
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
                  {visible.length > COLLAPSE_AT ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="courses-link syllabus-section__more"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpanded((prev) => {
                          const next = new Set(prev);
                          if (isOpen) next.delete(section.id);
                          else next.add(section.id);
                          return next;
                        })
                      }
                    >
                      {isOpen ? 'Show fewer' : `Show all ${visible.length}`}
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
