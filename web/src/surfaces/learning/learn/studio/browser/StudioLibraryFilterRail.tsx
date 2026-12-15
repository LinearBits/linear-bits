import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { subscribeViewportRaf } from '@/lib/performance/animationFrameScheduler';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Search as SearchIcon, X } from 'lucide-react';
import { CompanyAvatar, companyLogoUrl } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany } from '@/content/interviewCompanies';
import { microCodingLogo } from '@/content/microCodingLogos';
import {
  getAllCategories,
  getCategoriesForTrack,
  useContentTracks,
  type BrowseTrack,
  type TrackId,
} from '@/content/taxonomy';
import type { Difficulty } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { useWorkspaceNavigation } from '@/store/workspace';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { KindMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { LibraryFilterGlyph, type LibraryGlyphId } from './LibraryFilterGlyph';
import {
  GALLERY_DIFFICULTY_FACETS,
  GALLERY_GAME_FACETS,
  GALLERY_KIND_FACETS,
  GALLERY_STATUS_FACETS,
  galleryCompanyLabel,
  libraryActiveFilterCount,
  type GalleryFacets,
  type GalleryKindFacet,
} from '@/store/study/studioGalleryFacets';
import type { LibraryFacetCounts } from '@/store/study/studioLibraryRows';

/** Matches the single-column breakpoint in `studio-gallery.css`. */
export const STUDIO_GALLERY_COMPACT_QUERY = '(max-width: 800px)';

/** Companies listed before "Show all". */
const COMPANY_PREVIEW = 6;
/** A list longer than this gets its own find box. */
const FIND_THRESHOLD = 8;

const KIND_TABS = GALLERY_KIND_FACETS.filter(
  (entry): entry is { id: Exclude<GalleryKindFacet, 'all'>; label: string } => entry.id !== 'all',
);
/** Room the phone sheet keeps below itself inside the library frame. */
const SHEET_MARGIN_PX = 14;
const SHEET_MIN_PX = 160;

const DIFFICULTY_LEVEL: Readonly<Record<Difficulty, 1 | 2 | 3>> = { Easy: 1, Medium: 2, Hard: 3 };

/** The sidebar's own course mark: a brand logo for the micro-coding tracks, else its icon. */
function CourseMark({ course }: { course: BrowseTrack }) {
  const Logo = microCodingLogo(course.id);
  if (Logo) return <Logo className="studio-gallery-rail__course-mark" />;
  const Icon = courseIcon(course.icon);
  return <Icon className="studio-gallery-rail__course-mark" strokeWidth={1.85} aria-hidden />;
}

/** The logo the table's company tags use; a plain dot for a company without one. */
function CompanyMark({ id }: { id: string }) {
  const company = getInterviewCompany(id);
  if (!company || !companyLogoUrl(company.id)) {
    return <span className="studio-gallery-rail__dot" aria-hidden />;
  }
  return <CompanyAvatar company={company} className="studio-gallery-rail__logo" />;
}

/** Shown, not spoken in the name: the control points at it with `aria-describedby`. */
function Count({ n, id }: { n: number | undefined; id?: string | undefined }) {
  if (n == null) return null;
  return (
    <span id={id} className={cn('studio-gallery-facet__n', n === 0 && 'is-zero')} aria-hidden>
      {n}
    </span>
  );
}

function Option({
  pressed,
  onClick,
  mark,
  count,
  tone,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  /** A filter glyph id, or any mark (a logo) drawn in its place. */
  mark: LibraryGlyphId | ReactNode;
  count?: number | undefined;
  tone?: 'solved' | 'attempted' | undefined;
  children: ReactNode;
}) {
  const countId = useId();
  return (
    <button
      type="button"
      className={cn('studio-gallery-rail__option', tone && `is-${tone}`)}
      data-empty={count === 0 ? 'true' : undefined}
      aria-pressed={pressed}
      aria-describedby={count == null ? undefined : countId}
      onClick={onClick}
    >
      {typeof mark === 'string' ? (
        <LibraryFilterGlyph id={mark as LibraryGlyphId} className="studio-gallery-rail__mark" />
      ) : (
        mark
      )}
      <span className="studio-gallery-rail__option-label">{children}</span>
      <Count n={count} id={countId} />
    </button>
  );
}

function Segment({
  pressed,
  onClick,
  mark,
  label,
  count,
}: {
  pressed: boolean;
  onClick: () => void;
  mark: ReactNode;
  label: string;
  count: number | undefined;
}) {
  const countId = useId();
  return (
    <button
      type="button"
      className="studio-gallery-rail__segment"
      aria-pressed={pressed}
      aria-describedby={count == null ? undefined : countId}
      onClick={onClick}
    >
      <span className="studio-gallery-rail__segment-head">
        {mark}
        <span className="studio-gallery-rail__segment-label">{label}</span>
      </span>
      <Count n={count} id={countId} />
    </button>
  );
}

function DifficultyTile({
  difficulty,
  pressed,
  onClick,
  count,
}: {
  difficulty: Difficulty;
  pressed: boolean;
  onClick: () => void;
  count: number | undefined;
}) {
  const countId = useId();
  return (
    <button
      type="button"
      className={cn('studio-gallery-rail__tile', `is-${difficulty.toLowerCase()}`)}
      data-empty={count === 0 ? 'true' : undefined}
      aria-pressed={pressed}
      aria-describedby={count == null ? undefined : countId}
      onClick={onClick}
    >
      <span className="studio-gallery-rail__tile-label">
        <LibraryFilterGlyph
          id="difficulty"
          level={DIFFICULTY_LEVEL[difficulty]}
          className="studio-gallery-rail__tile-glyph"
        />
        {difficulty}
      </span>
      <Count n={count} id={countId} />
    </button>
  );
}

function ActiveBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="studio-gallery-rail__badge">
      {count}
      <span className="sr-only"> active</span>
    </span>
  );
}

function Section({
  title,
  glyph,
  action,
  children,
}: {
  title: string;
  glyph: LibraryGlyphId;
  action?: ReactNode;
  children: (labelId: string) => ReactNode;
}) {
  const labelId = useId();
  return (
    <section className="studio-gallery-rail__section">
      <div className="studio-gallery-rail__section-head">
        <h2 id={labelId} className="studio-gallery-rail__label">
          <LibraryFilterGlyph id={glyph} className="studio-gallery-rail__label-glyph" />
          {title}
        </h2>
        {action}
      </div>
      {children(labelId)}
    </section>
  );
}

function FindBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="studio-gallery-rail__find">
      <SearchIcon className="studio-gallery-rail__find-icon" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Not every browser empties a search field on Escape; do it here, and
          // claim the key so the phone sheet stays open until a second press.
          if (event.key !== 'Escape' || !value) return;
          event.preventDefault();
          onChange('');
        }}
        placeholder={label}
        aria-label={label}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={`Clear ${label.toLowerCase()}`}
          className="studio-gallery-rail__find-clear"
        >
          <X className="h-3 w-3" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

/**
 * One control per question the learner asks of the library: what kind, how
 * far along, how hard, which course, which company, which game. Its counts
 * follow the search, so it re-renders as results change; the Type switch and
 * the course tree read the course/topic scope and hold still while typing.
 */
export const StudioLibraryFilterRail = memo(function StudioLibraryFilterRail({
  hasQuery,
  trackId,
  categoryId,
  onPickCourse,
  onPickTopic,
  facets,
  onFacetsChange,
  effectiveKind,
  onClearFilters,
  counts,
  gameFacet = false,
  collapsed = false,
  onToggleCollapsed,
}: {
  hasQuery: boolean;
  trackId: TrackId | null;
  categoryId: string | null;
  onPickCourse: (trackId: TrackId | null) => void;
  onPickTopic: (categoryId: string) => void;
  facets: GalleryFacets;
  onFacetsChange: (facets: GalleryFacets) => void;
  effectiveKind: GalleryKindFacet;
  onClearFilters: () => void;
  counts?: LibraryFacetCounts | undefined;
  /** Offer the Game Dojo filter (the dojo feature is on). */
  gameFacet?: boolean | undefined;
  collapsed?: boolean | undefined;
  onToggleCollapsed?: (() => void) | undefined;
}) {
  const compact = useMediaQuery(STUDIO_GALLERY_COMPACT_QUERY);
  const { enterCourseMap } = useWorkspaceNavigation();
  const courses = useContentTracks();
  const bodyId = useId();
  const railRef = useRef<HTMLElement>(null);
  const sheetToggleRef = useRef<HTMLButtonElement>(null);
  const refocusToggle = useRef(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMax, setSheetMax] = useState<number | null>(null);
  const [topicQuery, setTopicQuery] = useState('');
  const [companyQuery, setCompanyQuery] = useState('');
  const [allCompanies, setAllCompanies] = useState(false);
  const topicNeedle = topicQuery.trim().toLocaleLowerCase();
  const companyNeedle = companyQuery.trim().toLocaleLowerCase();

  useEffect(() => {
    setTopicQuery('');
  }, [trackId]);
  // A company search typed for one scope would silently filter the next one.
  useEffect(() => {
    setCompanyQuery('');
    setAllCompanies(false);
  }, [trackId, categoryId]);

  // Collapse and expand swap the whole rail; keep the keyboard on its toggle.
  useEffect(() => {
    if (!refocusToggle.current) return;
    refocusToggle.current = false;
    railRef.current?.querySelector<HTMLElement>('[data-rail-toggle]')?.focus();
  }, [collapsed]);
  const toggleCollapsed = () => {
    refocusToggle.current = true;
    onToggleCollapsed?.();
  };

  // The phone sheet floats over the table. It never outlives the phone layout.
  useEffect(() => {
    if (!compact) setSheetOpen(false);
  }, [compact]);
  const sheetShown = compact && sheetOpen;
  const closeSheet = (refocus: boolean) => {
    setSheetOpen(false);
    if (refocus) sheetToggleRef.current?.focus();
  };
  useEffect(() => {
    if (!sheetShown) return;
    const onPointer = (event: PointerEvent) => {
      if (!railRef.current?.contains(event.target as Node)) setSheetOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Escape in a filled find box clears that box first.
      if (event.target instanceof HTMLInputElement && event.target.value) return;
      setSheetOpen(false);
      sheetToggleRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [sheetShown]);
  // The library frame clips its overflow, so the sheet fits the room below the
  // Filters bar instead of running past the frame on a short screen.
  useLayoutEffect(() => {
    if (!sheetShown) return;
    const measure = () => {
      const rail = railRef.current;
      if (!rail) return;
      const frame = rail.closest('.studio-gallery-shell') ?? document.documentElement;
      const room =
        frame.getBoundingClientRect().bottom -
        rail.getBoundingClientRect().bottom -
        SHEET_MARGIN_PX;
      setSheetMax(Math.max(SHEET_MIN_PX, Math.floor(room)));
    };
    measure();
    return subscribeViewportRaf(measure);
  }, [sheetShown]);

  const activeCount = libraryActiveFilterCount(facets, trackId, categoryId);
  const canReset = hasQuery || activeCount > 0;
  const set = (patch: Partial<GalleryFacets>) => onFacetsChange({ ...facets, ...patch });

  // A kind switch earns its place only when the scope holds two kinds. It reads
  // the scope, not the chips, so picking Hard does not make it vanish.
  const kindTabs = KIND_TABS.filter(
    (tab) => (counts?.kindInScope[tab.id] ?? 0) > 0 || effectiveKind === tab.id,
  );
  const showKinds = kindTabs.length > 1;

  const topicCount = useMemo(() => {
    void courses;
    return getAllCategories().length;
  }, [courses]);
  const branches = useMemo(
    () =>
      courses
        .map((course) => {
          const topics = getCategoriesForTrack(course.id);
          const courseHit = !topicNeedle || course.title.toLocaleLowerCase().includes(topicNeedle);
          const visible = courseHit
            ? topics
            : topics.filter((topic) => topic.title.toLocaleLowerCase().includes(topicNeedle));
          return { course, topics: visible, courseHit };
        })
        .filter((branch) => branch.courseHit || branch.topics.length > 0),
    [courses, topicNeedle],
  );

  const companies = useMemo(() => counts?.companies ?? [], [counts]);
  const showCompany = companies.length > 0 || facets.company !== null;
  const companyFind = companies.length > FIND_THRESHOLD;
  // The search applies only while its box is on screen to be cleared.
  const companySearch = companyFind ? companyNeedle : '';
  const companyList = useMemo(() => {
    // A picked company outside this scope stays listed (count 0) so it can be undone.
    const rows =
      facets.company && !companies.some((company) => company.id === facets.company)
        ? [
            ...companies,
            { id: facets.company, name: galleryCompanyLabel(facets.company), count: 0 },
          ]
        : companies;
    if (companySearch) {
      return {
        shown: rows.filter((company) => company.name.toLocaleLowerCase().includes(companySearch)),
        hidden: 0,
        total: rows.length,
      };
    }
    const preview = rows.slice(0, COMPANY_PREVIEW);
    const picked = rows.find((company) => company.id === facets.company);
    const short = picked && !preview.includes(picked) ? [...preview, picked] : preview;
    return {
      shown: allCompanies ? rows : short,
      hidden: rows.length - short.length,
      total: rows.length,
    };
  }, [allCompanies, companies, companySearch, facets.company]);

  const gameRows = counts ? counts.game.unplayed + counts.game.playing + counts.game.cleared : 0;
  const showGame = gameFacet && (gameRows > 0 || facets.game !== 'all');

  if (collapsed && !compact) {
    return (
      <aside
        ref={railRef}
        className="studio-gallery-rail is-collapsed"
        aria-label="Library filters"
        data-testid="studio-gallery-facets"
        {...tourAnchor(TOUR_ANCHORS.libraryFilters)}
      >
        <button
          type="button"
          onClick={toggleCollapsed}
          data-rail-toggle
          className="studio-gallery-rail__icon-btn studio-gallery-rail__expand"
          aria-label={activeCount > 0 ? `Expand filters, ${activeCount} active` : 'Expand filters'}
          title="Show filters"
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden />
          {activeCount > 0 ? (
            <span className="studio-gallery-rail__badge is-floating" aria-hidden>
              {activeCount}
            </span>
          ) : null}
        </button>
      </aside>
    );
  }

  const bodyOpen = !compact || sheetOpen;
  const sheetStyle =
    sheetShown && sheetMax !== null
      ? ({ '--rail-sheet-max': `${sheetMax}px` } as CSSProperties)
      : undefined;

  return (
    <aside
      ref={railRef}
      className={cn('studio-gallery-rail', compact && 'is-compact')}
      aria-label="Library filters"
      data-testid="studio-gallery-facets"
      {...tourAnchor(TOUR_ANCHORS.libraryFilters)}
    >
      <div className="studio-gallery-rail__head">
        {compact ? (
          <button
            ref={sheetToggleRef}
            type="button"
            className="studio-gallery-rail__title is-toggle"
            aria-expanded={sheetOpen}
            aria-controls={sheetOpen ? bodyId : undefined}
            onClick={() => setSheetOpen((open) => !open)}
          >
            <LibraryFilterGlyph id="filters" className="studio-gallery-rail__title-glyph" />
            Filters
            <ActiveBadge count={activeCount} />
            <ChevronDown
              className={cn('studio-gallery-rail__caret', sheetOpen && 'is-open')}
              aria-hidden
            />
          </button>
        ) : (
          <p className="studio-gallery-rail__title">
            <LibraryFilterGlyph id="filters" className="studio-gallery-rail__title-glyph" />
            Filters
            <ActiveBadge count={activeCount} />
          </p>
        )}
        {canReset ? (
          <button
            type="button"
            className="studio-gallery-rail__reset"
            onClick={() => {
              setTopicQuery('');
              setCompanyQuery('');
              setAllCompanies(false);
              onClearFilters();
            }}
            title="Clear every filter and the search"
          >
            Reset
          </button>
        ) : null}
        {onToggleCollapsed && !compact ? (
          <button
            type="button"
            className="studio-gallery-rail__icon-btn"
            onClick={toggleCollapsed}
            data-rail-toggle
            aria-label="Collapse filters"
            title="Hide filters"
          >
            <PanelLeftClose className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </div>

      {sheetShown ? (
        <div
          className="studio-gallery-rail__backdrop"
          aria-hidden
          onClick={() => closeSheet(false)}
        />
      ) : null}
      {bodyOpen ? (
        <div className="studio-gallery-rail__body" id={bodyId} style={sheetStyle}>
          {showKinds ? (
            <div className="studio-gallery-rail__segmented" role="group" aria-label="Type">
              {kindTabs.map((tab) => (
                <Segment
                  key={tab.id}
                  pressed={effectiveKind === tab.id}
                  onClick={() => set({ kind: tab.id })}
                  mark={
                    tab.id === 'quiz' ? (
                      <LibraryFilterGlyph id="quiz" className="studio-gallery-rail__segment-mark" />
                    ) : (
                      <KindMark
                        kind={tab.id}
                        size={14}
                        className="studio-gallery-rail__segment-mark"
                      />
                    )
                  }
                  label={tab.label}
                  count={counts?.kind[tab.id]}
                />
              ))}
              <Segment
                pressed={effectiveKind === 'all'}
                onClick={() => set({ kind: 'all' })}
                mark={<LibraryFilterGlyph id="all" className="studio-gallery-rail__segment-mark" />}
                label="All"
                count={
                  counts ? counts.kind.problem + counts.kind.reading + counts.kind.quiz : undefined
                }
              />
            </div>
          ) : null}

          <Section title="Status" glyph="progress">
            {(labelId) => (
              <div className="studio-gallery-rail__options" role="group" aria-labelledby={labelId}>
                {GALLERY_STATUS_FACETS.map((entry) => (
                  <Option
                    key={entry.id}
                    mark={entry.id}
                    tone={
                      entry.id === 'solved'
                        ? 'solved'
                        : entry.id === 'attempted'
                          ? 'attempted'
                          : undefined
                    }
                    pressed={facets.status === entry.id}
                    count={counts?.status[entry.id]}
                    onClick={() => set({ status: facets.status === entry.id ? 'all' : entry.id })}
                  >
                    {entry.label}
                  </Option>
                ))}
                <span className="studio-gallery-rail__rule" aria-hidden />
                <Option
                  mark="saved"
                  pressed={facets.saved}
                  count={counts?.saved}
                  onClick={() => set({ saved: !facets.saved })}
                >
                  Saved
                </Option>
              </div>
            )}
          </Section>

          <Section title="Difficulty" glyph="difficulty">
            {(labelId) => (
              <div className="studio-gallery-rail__tiles" role="group" aria-labelledby={labelId}>
                {GALLERY_DIFFICULTY_FACETS.map((difficulty) => (
                  <DifficultyTile
                    key={difficulty}
                    difficulty={difficulty}
                    pressed={facets.difficulty === difficulty}
                    count={counts?.difficulty[difficulty]}
                    onClick={() =>
                      set({ difficulty: facets.difficulty === difficulty ? null : difficulty })
                    }
                  />
                ))}
              </div>
            )}
          </Section>

          <Section
            title="Course"
            glyph="course"
            action={
              <button
                type="button"
                className="studio-gallery-rail__link"
                onClick={() => (trackId ? enterCourseMap(trackId) : enterCourseMap())}
                aria-label="Course map"
                title={trackId ? 'Open this course on the map' : 'Open the course map'}
              >
                <LibraryFilterGlyph id="map" className="studio-gallery-rail__link-glyph" />
                Map
              </button>
            }
          >
            {(labelId) => (
              <>
                {topicCount > FIND_THRESHOLD ? (
                  <FindBox value={topicQuery} onChange={setTopicQuery} label="Find topic" />
                ) : null}
                <div className="studio-gallery-rail__tree" role="group" aria-labelledby={labelId}>
                  {branches.map(({ course, topics }) => {
                    const active = trackId === course.id;
                    const open = topicNeedle ? topics.length > 0 : active;
                    return (
                      <div key={course.id} className="studio-gallery-rail__branch">
                        <button
                          type="button"
                          className="studio-gallery-rail__option is-course"
                          aria-pressed={active && !categoryId}
                          data-trail={active && categoryId ? 'true' : undefined}
                          onClick={() => onPickCourse(active && !categoryId ? null : course.id)}
                        >
                          <CourseMark course={course} />
                          <span className="studio-gallery-rail__option-label">{course.title}</span>
                          <ChevronDown
                            className={cn('studio-gallery-rail__caret', open && 'is-open')}
                            aria-hidden
                          />
                        </button>
                        {open ? (
                          <div className="studio-gallery-rail__children">
                            {topics.map((topic) => (
                              <button
                                key={topic.id}
                                type="button"
                                className="studio-gallery-rail__option is-topic"
                                aria-pressed={categoryId === topic.id}
                                onClick={() =>
                                  categoryId === topic.id
                                    ? onPickCourse(trackId)
                                    : onPickTopic(topic.id)
                                }
                              >
                                <span className="studio-gallery-rail__option-label">
                                  {topic.title}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  {topicNeedle && branches.length === 0 ? (
                    <p className="studio-gallery-rail__empty">No topic matches</p>
                  ) : null}
                </div>
              </>
            )}
          </Section>

          {showCompany ? (
            <Section title="Company" glyph="company">
              {(labelId) => (
                <>
                  {companyFind ? (
                    <FindBox value={companyQuery} onChange={setCompanyQuery} label="Find company" />
                  ) : null}
                  <div
                    className="studio-gallery-rail__options"
                    role="group"
                    aria-labelledby={labelId}
                  >
                    {companyList.shown.map((company) => (
                      <Option
                        key={company.id}
                        mark={<CompanyMark id={company.id} />}
                        pressed={facets.company === company.id}
                        count={company.count}
                        onClick={() =>
                          set({ company: facets.company === company.id ? null : company.id })
                        }
                      >
                        {company.name}
                      </Option>
                    ))}
                    {companySearch && companyList.shown.length === 0 ? (
                      <p className="studio-gallery-rail__empty">No company matches</p>
                    ) : null}
                  </div>
                  {!companySearch && companyList.hidden > 0 ? (
                    <button
                      type="button"
                      className="studio-gallery-rail__more"
                      aria-expanded={allCompanies}
                      onClick={() => setAllCompanies((value) => !value)}
                    >
                      {allCompanies ? 'Show fewer' : `Show all ${companyList.total}`}
                    </button>
                  ) : null}
                </>
              )}
            </Section>
          ) : null}

          {showGame ? (
            <Section title="Game Dojo" glyph="game">
              {(labelId) => (
                <div
                  className="studio-gallery-rail__options"
                  role="group"
                  aria-labelledby={labelId}
                >
                  {GALLERY_GAME_FACETS.map((entry) => (
                    <Option
                      key={entry.id}
                      mark={entry.id}
                      pressed={facets.game === entry.id}
                      count={counts?.game[entry.id]}
                      onClick={() => set({ game: facets.game === entry.id ? 'all' : entry.id })}
                    >
                      {entry.label}
                    </Option>
                  ))}
                </div>
              )}
            </Section>
          ) : null}

          {compact ? (
            <button
              type="button"
              className="studio-gallery-rail__done"
              onClick={() => closeSheet(true)}
            >
              Done
            </button>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
});
