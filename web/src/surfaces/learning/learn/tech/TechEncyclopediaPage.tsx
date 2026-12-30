// Tech encyclopedia — a browsable Full-Stack Tech Prep Hub and reader for the
// Tech Skills Knowledge Base.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2Icon } from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { seoRoute } from '@/lib/seo';
import { buildTechSeo } from './techSeo';
import type { TechSkillDef } from '@/content/techSkills.data';
import {
  decodeRoutePart,
  pagePath,
  pathnameRest,
  pushAppUrl,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import { searchWithoutShareParams } from '@/lib/navigation/shareQuery';
import { cn } from '@/lib/utils/cn';
import { searchSkills } from './techSearch';
import { TechSkillTree, type TechKindFilter } from './TechSkillTree';
import { useTechReaderNavigation } from './useTechReaderNavigation';
import { normalizeHubMode, type EncyclopediaHubMode } from './TechHubModeBar';
import { EncyclopediaHubHome } from './EncyclopediaHubHome';
import { groupByCategory } from './techPrepModel';
import { TechReaderToolbar } from './TechReaderToolbar';
import { TechSkillDetail, useTechCopy } from './TechSkillDetail';
import { TechStudyPackDrawer } from './TechStudyPackDrawer';
import { TechCommandPalette } from './TechCommandPalette';
import { useResumeSkillOverlay } from './useResumeSkillOverlay';
import { normalizeTechSkillTab, type TechSkillTabId } from './techPrepModel';
import { AccountSaveNotice } from './AccountSaveNotice';
import { useTechPrepController } from './useTechPrepController';
import { dueByTopic, type PrepQuestion } from './prep/prepQuestions';
import { prepHomeHref, prepRunHref, readPrepRun, type PrepRun } from './prep/prepRoute';
import { topicGuideSummary } from './prep/topicGuides';
import { useTopicReviews } from './prep/useTopicReviews';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { useTechSkillsCatalog } from './useTechSkillsCatalog';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import './techEncyclopedia.css';
import './techNotebook.css';
import './prep/topicPrep.css';

/** Query parameters that only a practice session reads. */
const PREP_PARAMS = ['run', 'n', 'level'] as const;

function readTechSkillTab(): TechSkillTabId {
  if (typeof location === 'undefined') return 'guide';
  return normalizeTechSkillTab(new URLSearchParams(location.search).get('tab'));
}

export function readTechSearchQuery(): string {
  if (typeof location === 'undefined') return '';
  return (new URLSearchParams(location.search).get('q') ?? '').trim().slice(0, 80);
}

export function readTechSkillId(): string | null | undefined {
  if (typeof location === 'undefined') return null;
  const rest = pathnameRest(location.pathname);
  const parts = rest.split('/');
  if (parts[0] !== 'learn' || parts[1] !== 'tech') return null;
  if (parts.length === 2) return null;
  if (parts.length !== 3 || !parts[2]) return undefined;
  return decodeRoutePart(parts[2]) || undefined;
}

function detailDepth(): number {
  const depth: unknown =
    typeof history === 'undefined' ? undefined : history.state?.techDetailDepth;
  return typeof depth === 'number' && Number.isSafeInteger(depth) && depth > 0 ? depth : 0;
}

function readHubMode(): EncyclopediaHubMode {
  return normalizeHubMode(
    typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('mode'),
  );
}

function readModeSkillsParam(): string[] {
  if (typeof location === 'undefined') return [];
  const raw = (new URLSearchParams(location.search).get('skills') ?? '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function readFocusParam(name: 'question' | 'concept'): string | undefined {
  if (typeof location === 'undefined') return undefined;
  return (new URLSearchParams(location.search).get(name) ?? '').trim() || undefined;
}

function readPrepRunParam(): PrepRun | null {
  return typeof location === 'undefined' ? null : readPrepRun(location.search);
}

export function TechEncyclopediaPage() {
  const controller = useTechPrepController();
  const reviews = useTopicReviews();
  const { payload, catalogError, hydrating } = useTechSkillsCatalog(controller);
  const { skills, categories } = payload;
  const resumeOverlay = useResumeSkillOverlay(skills);
  const { copy } = useTechCopy();
  const [query, setQuery] = useState(readTechSearchQuery);
  const [kindFilter, setKindFilter] = useState<TechKindFilter>('all');
  const [resumeLensActive, setResumeLensActive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null | undefined>(readTechSkillId);
  const [activeTab, setActiveTab] = useState<TechSkillTabId>(readTechSkillTab);
  const [hubMode, setHubMode] = useState<EncyclopediaHubMode>(readHubMode);
  const [initialBankSkills, setInitialBankSkills] = useState<string[]>(readModeSkillsParam);
  const [focusQuestionId, setFocusQuestionId] = useState(() => readFocusParam('question'));
  const [focusConceptId, setFocusConceptId] = useState(() => readFocusParam('concept'));
  const [prepRun, setPrepRun] = useState(readPrepRunParam);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [compactHub, setCompactHub] = useState(true);
  const [compactIndexFor, setCompactIndexFor] = useState<string>();
  const [studyPackOpen, setStudyPackOpen] = useState(false);
  const resumeSkillIds = useMemo(
    () => new Set(resumeOverlay.matchedBySkillId.keys()),
    [resumeOverlay.matchedBySkillId],
  );
  const totalQuestions = useMemo(
    () =>
      skills.reduce(
        (sum, s) => sum + (s.interviewQuestions?.length ?? s.interviewAngles?.length ?? 0),
        0,
      ),
    [skills],
  );
  const guideCount = useMemo(
    () => skills.filter((skill) => topicGuideSummary(skill.id)).length,
    [skills],
  );
  const lastViewerScopeRef = useRef(controller.viewerScope);
  useEffect(() => {
    if (lastViewerScopeRef.current !== controller.viewerScope) {
      lastViewerScopeRef.current = controller.viewerScope;
      setStudyPackOpen(false);
    }
  }, [controller.viewerScope]);
  const skillById = useMemo(() => new Map(skills.map((skill) => [skill.id, skill])), [skills]);
  const selected = typeof selectedId === 'string' ? skillById.get(selectedId) : undefined;
  const compactReader = selected ? compactIndexFor !== selected.id : compactHub;
  const revealIndex = useCallback(() => {
    setRailCollapsed(false);
    if (selected) setCompactIndexFor(selected.id);
    else setCompactHub(false);
  }, [selected]);
  const { readerScrollRef, searchRef, navigationFocus } = useTechReaderNavigation({
    selectedId,
    compactReader,
    studyPackOpen,
    revealIndex,
  });
  const resolvingSkill = Boolean(typeof selectedId === 'string' && !selected && hydrating);
  const missingSkill =
    selectedId === undefined ||
    Boolean(typeof selectedId === 'string' && !selected && !hydrating && !catalogError);

  usePageSeo(
    useMemo(
      () =>
        missingSkill
          ? { title: 'Page not found · LinearBits', robots: 'noindex,nofollow' as const }
          : catalogError
            ? {
                title: 'Tech Encyclopedia unavailable · LinearBits',
                robots: 'noindex,nofollow' as const,
              }
            : hydrating && skills.length === 0
              ? {
                  // Keep any server-rendered metadata intact during initial hydration.
                  enabled: false,
                  title: 'Tech Encyclopedia · LinearBits',
                  robots: 'noindex,nofollow' as const,
                }
              : buildTechSeo({
                  origin: publicAppUrl(),
                  route: seoRoute('learn-tech'),
                  skills,
                  categories,
                  selectedId: typeof selectedId === 'string' ? selectedId : '',
                }),
      [skills, categories, selectedId, missingSkill, catalogError, hydrating],
    ),
  );

  useEffect(() => {
    const onGlobalKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    const sync = () => {
      setSelectedId(readTechSkillId());
      setActiveTab(readTechSkillTab());
      setHubMode(readHubMode());
      setInitialBankSkills(readModeSkillsParam());
      setFocusQuestionId(readFocusParam('question'));
      setFocusConceptId(readFocusParam('concept'));
      setPrepRun(readPrepRunParam());
      const nextQuery = readTechSearchQuery();
      setQuery((current) => (current.trim() === nextQuery ? current : nextQuery));
    };
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  const dueBySkillId = useMemo(
    () => new Map(dueByTopic(reviews.cards, skillById).map(({ skill, due }) => [skill.id, due])),
    [reviews.cards, skillById],
  );
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const filtered = useMemo(() => {
    const base = searchSkills(skills, query, kindFilter);
    if (resumeLensActive && resumeSkillIds.size > 0) {
      return base.filter((s) => resumeSkillIds.has(s.id));
    }
    return base;
  }, [skills, query, kindFilter, resumeLensActive, resumeSkillIds]);
  const grouped = useMemo(() => groupByCategory(filtered, categories), [filtered, categories]);

  const readingOrder = useMemo(() => {
    const seen = new Set<string>();
    const order: TechSkillDef[] = [];
    for (const group of grouped) {
      for (const item of group.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        order.push(item);
      }
    }
    return order;
  }, [grouped]);

  const updateTab = useCallback((nextTab: TechSkillTabId) => {
    setActiveTab(nextTab);
    if (typeof location === 'undefined') return;
    const params = new URLSearchParams(location.search);
    if (nextTab === 'guide') params.delete('tab');
    else params.set('tab', nextTab);
    const search = params.toString();
    replaceAppUrl(`${location.pathname}${search ? `?${search}` : ''}${location.hash}`);
  }, []);

  const select = useCallback(
    (id: string) => {
      setCompactIndexFor(undefined);
      const previousId = readTechSkillId();
      if (previousId !== id || !compactReader) navigationFocus.current = 'reader';
      if (previousId === id) return;
      const depth = detailDepth();
      const nextDepth = previousId === null ? 1 : depth > 0 ? depth + 1 : 0;
      setSelectedId(id);
      setActiveTab('guide');
      setFocusConceptId(undefined);
      const params = new URLSearchParams(location.search);
      for (const name of ['tab', 'concept', ...PREP_PARAMS]) params.delete(name);
      const search = params.toString();
      pushAppUrl(`${pagePath('tech')}/${encodeURIComponent(id)}${search ? `?${search}` : ''}`, {
        techDetailDepth: nextDepth,
      });
    },
    [compactReader, navigationFocus],
  );

  const updateQuery = (value: string) => {
    const next = value.slice(0, 80);
    setQuery(next);
    const params = new URLSearchParams(location.search);
    if (next.trim()) params.set('q', next.trim());
    else params.delete('q');
    const search = params.toString();
    replaceAppUrl(`${location.pathname}${search ? `?${search}` : ''}${location.hash}`);
  };

  const clearSelection = () => {
    navigationFocus.current = 'index';
    setSelectedId(null);
    const depth = detailDepth();
    if (depth > 0 && typeof history !== 'undefined') {
      history.go(-depth);
      return;
    }
    if (typeof location !== 'undefined') {
      const params = new URLSearchParams(searchWithoutShareParams(location.search));
      if (query.trim()) params.set('q', query.trim());
      const search = params.toString();
      replaceAppUrl(`${pagePath('tech')}${search ? `?${search}` : ''}`);
    }
  };

  const openHubMode = useCallback((mode: EncyclopediaHubMode, filterSkills?: string[]) => {
    setSelectedId(null);
    setHubMode(mode);
    setFocusQuestionId(undefined);
    if (filterSkills) setInitialBankSkills(filterSkills);
    if (typeof location === 'undefined') return;
    const params = new URLSearchParams(searchWithoutShareParams(location.search));
    for (const name of ['tab', 'question', 'concept', 'review', 'interviewer', ...PREP_PARAMS])
      params.delete(name);
    setPrepRun(null);
    if (mode === 'browse') params.delete('mode');
    else params.set('mode', mode);
    if (filterSkills?.length) params.set('skills', filterSkills.join(','));
    else if (mode !== 'questions') params.delete('skills');
    const search = params.toString();
    pushAppUrl(`${pagePath('tech')}${search ? `?${search}` : ''}`);
  }, []);

  const startPrep = useCallback((run: PrepRun) => pushAppUrl(prepRunHref(run)), []);
  const exitPrep = useCallback(
    () => replaceAppUrl(prepHomeHref(prepRun?.kind === 'set' ? prepRun.skillIds : [])),
    [prepRun],
  );
  const openConcept = useCallback((skillId: string, conceptId: string) => {
    setCompactIndexFor(undefined);
    pushAppUrl(
      `${pagePath('tech')}/${encodeURIComponent(skillId)}?concept=${encodeURIComponent(conceptId)}`,
    );
  }, []);

  const { grade } = reviews;
  const { isQuestionPracticed, toggleQuestionPracticed } = controller;
  const gradeQuestion = useCallback(
    (question: Pick<PrepQuestion, 'id' | 'skillId'>, rating: TechPrepRating) => {
      grade(question, rating);
      if (!isQuestionPracticed(question.skillId, question.id)) {
        toggleQuestionPracticed(question.skillId, question.id);
      }
    },
    [grade, isQuestionPracticed, toggleQuestionPracticed],
  );

  const openQuestionInSkill = useCallback((skillId: string, questionId: string) => {
    setCompactIndexFor(undefined);
    setSelectedId(skillId);
    setActiveTab('theory');
    setFocusQuestionId(questionId);
    const params = new URLSearchParams(location.search);
    params.set('tab', 'theory');
    params.set('question', questionId);
    const search = params.toString();
    pushAppUrl(`${pagePath('tech')}/${encodeURIComponent(skillId)}?${search}`);
  }, []);

  const resetFilters = () => {
    updateQuery('');
    setKindFilter('all');
    setResumeLensActive(false);
    searchRef.current?.focus?.();
  };

  if (resolvingSkill || (hydrating && skills.length === 0)) {
    return (
      <div
        className="flex h-full w-full items-center justify-center bg-bg"
        role="status"
        aria-label="Loading encyclopedia entry"
      >
        <Loader2Icon className="h-5 w-5 animate-spin text-ink3" aria-hidden />
      </div>
    );
  }

  if (missingSkill) {
    return <NotFoundPanel message="This encyclopedia entry does not exist." />;
  }

  return (
    <div
      className="flex h-full w-full flex-col overflow-clip bg-studio text-ink"
      data-surface="tech"
    >
      <section
        aria-labelledby="tech-encyclopedia-title"
        className="flex min-h-0 flex-1 flex-col overflow-clip"
      >
        {catalogError ? (
          <p role="status" className="tech-catalog-notice">
            The knowledge base is unavailable. Try again later.
          </p>
        ) : null}
        <AccountSaveNotice
          status={reviews.saveStatus === 'unsent' ? 'unsent' : controller.saveStatus}
          onRetry={async () => {
            await Promise.all([controller.retrySave(), reviews.retrySave()]);
          }}
        />
        <TechReaderToolbar
          title="Encyclopedia"
          skillSelected={Boolean(selected)}
          skillCount={skills.length}
          guideCount={guideCount}
          filteredSkillCount={filtered.length}
          compactReader={compactReader}
          railCollapsed={railCollapsed}
          studyPackCount={controller.studyPackItems.length}
          resumeLensActive={resumeLensActive}
          resumeMatchCount={resumeSkillIds.size}
          resumes={resumeOverlay.resumes}
          selectedResumeId={resumeOverlay.selectedResumeId}
          onSelectResume={resumeOverlay.setSelectedResumeId}
          onToggleResumeLens={() => setResumeLensActive((v) => !v)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onClearSelection={clearSelection}
          onShowIndex={() => (selected ? setCompactIndexFor(selected.id) : setCompactHub(false))}
          onShowReader={() => (selected ? setCompactIndexFor(undefined) : setCompactHub(true))}
          onToggleIndex={() => setRailCollapsed((collapsed) => !collapsed)}
          onOpenStudyPack={() => setStudyPackOpen(true)}
        />
        <div
          className={cn(
            'tech-encyclopedia-shell',
            railCollapsed && 'tech-encyclopedia-shell--rail-collapsed',
          )}
        >
          <TechSkillTree
            className={cn(
              compactReader ? 'hidden' : 'flex',
              railCollapsed ? 'lg:hidden' : 'lg:flex',
            )}
            groups={grouped}
            skillCount={filtered.length}
            categoryCount={categories.length}
            query={query}
            onQueryChange={updateQuery}
            kindFilter={kindFilter}
            onKindFilterChange={setKindFilter}
            selectedId={typeof selectedId === 'string' ? selectedId : ''}
            onSelect={select}
            onResetFilters={resetFilters}
            searchRef={searchRef}
            resumeSkillIds={resumeSkillIds}
            dueBySkillId={dueBySkillId}
          />
          <div
            id="tech-skill-reader"
            className={cn('tech-encyclopedia-reader', compactReader ? 'block' : 'hidden lg:block')}
          >
            <div
              ref={readerScrollRef}
              className="tech-encyclopedia-reader__scroll"
              role="region"
              tabIndex={-1}
              aria-label={selected ? `${selected.name} reader` : 'Topic overview'}
            >
              <div
                className={cn(
                  'tech-encyclopedia-reader__body',
                  hubMode === 'questions' && !selected && 'tech-encyclopedia-reader__body--bank',
                )}
              >
                {selected ? (
                  <TechSkillDetail
                    key={`${controller.viewerScope}:${selected.id}`}
                    skill={selected}
                    allSkills={skills}
                    categoryById={categoryById}
                    skillById={skillById}
                    readingOrder={readingOrder}
                    scrollRef={readerScrollRef}
                    activeTab={activeTab}
                    onTabChange={updateTab}
                    controller={controller}
                    cards={reviews.cards}
                    onGrade={gradeQuestion}
                    onStartPrep={startPrep}
                    resumeMatch={resumeOverlay.matchedBySkillId.get(selected.id)}
                    focusQuestionId={focusQuestionId}
                    focusConceptId={focusConceptId}
                    onSelectRelated={select}
                    onOpenHubMode={(mode) => openHubMode(mode)}
                  />
                ) : (
                  <EncyclopediaHubHome
                    browseSkills={filtered}
                    skills={skills}
                    categories={categories}
                    questionCount={totalQuestions}
                    hubMode={hubMode}
                    onHubModeChange={(next) => openHubMode(next)}
                    controller={controller}
                    resumeMatches={resumeOverlay.matchedBySkillId}
                    resumeSkillIds={resumeSkillIds}
                    initialBankSkills={initialBankSkills}
                    initialQuestionId={focusQuestionId}
                    skillById={skillById}
                    cards={reviews.cards}
                    cardsSettled={reviews.settled}
                    prepRun={prepRun}
                    onGrade={gradeQuestion}
                    onStartPrep={startPrep}
                    onExitPrep={exitPrep}
                    onOpenConcept={openConcept}
                    onSelect={select}
                    onOpenInterviewBank={(skillIds) => openHubMode('questions', skillIds)}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      <TechStudyPackDrawer
        open={studyPackOpen}
        onClose={() => setStudyPackOpen(false)}
        skillById={skillById}
        controller={controller}
        onCopy={copy}
        onSelectSkill={select}
      />
      <TechCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        skills={skills}
        resumeSkillIds={resumeSkillIds}
        onSelectSkill={select}
        onOpenQuestion={openQuestionInSkill}
        onSwitchMode={(mode) => openHubMode(mode)}
      />
    </div>
  );
}
