// Tech encyclopedia — a browsable Full-Stack Tech Prep Hub and reader for the
// Tech Skills Knowledge Base.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { seoRoute } from '@/lib/seo';
import { buildTechSeo } from './techSeo';
import { pullTechSkills, type ApiTechSkillCatalog } from '@/platform/api/contentApi';
import {
  setLiveTechSkills,
  useLiveTechSkills,
  type TechSkillsPayload,
} from '@/content/techSkillsLive';
import { enrichTechSkillWithAuthoredExtras } from '@/content/techSkillExtras';
import type { TechSkillDef, TechSkillKind, TechSkillRelationKind } from '@/content/techSkills.data';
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
import { type EncyclopediaHubMode } from './TechEncyclopediaTools';
import { EncyclopediaHubHome, groupByCategory } from './EncyclopediaHubHome';
import { TechReaderToolbar } from './TechReaderToolbar';
import { TechSkillDetail, useTechCopy } from './TechSkillDetail';
import { TechStudyPackDrawer } from './TechStudyPackDrawer';
import { TechCommandPalette } from './TechCommandPalette';
import { useResumeSkillOverlay } from './useResumeSkillOverlay';
import { normalizeTechSkillTab, type TechSkillTabId } from './techPrepModel';
import { useTechPrepController } from './useTechPrepController';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import './techEncyclopedia.css';
import './techNotebook.css';

function readTechSkillTab(): TechSkillTabId {
  if (typeof location === 'undefined') return 'guide';
  return normalizeTechSkillTab(new URLSearchParams(location.search).get('tab'));
}

function webDocsUrl(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function apiToPayload(api: ApiTechSkillCatalog): TechSkillsPayload {
  return {
    categories: api.categories.map((c) => ({
      id: c.id,
      title: c.title,
      summary: c.summary ?? '',
      icon: c.icon ?? '',
    })),
    skills: api.skills
      .map((s) => ({
        id: s.id,
        name: s.name,
        lexiconName: s.lexiconName ?? '',
        kind: (s.kind || 'skill') as TechSkillKind,
        categoryIds: s.categoryIds ?? [],
        aliases: s.aliases ?? [],
        summary: s.summary,
        description: s.description ?? '',
        whenToUse: s.whenToUse ?? [],
        whenNot: s.whenNot ?? [],
        pitfalls: s.pitfalls ?? [],
        interviewAngles: s.interviewAngles ?? [],
        ...(s.interviewQuestions?.length ? { interviewQuestions: s.interviewQuestions } : {}),
        ...(s.resumeSignals ? { resumeSignals: s.resumeSignals } : {}),
        cheatSheet: s.cheatSheet ?? [],
        docsUrl: webDocsUrl(s.docsUrl),
        usageExamples: s.usageExamples ?? [],
        reviewPoints: s.reviewPoints ?? [],
        productionChecklist: s.productionChecklist ?? [],
        ...(s.scaleProfile ? { scaleProfile: s.scaleProfile } : {}),
        ...(s.incidentPlaybooks?.length ? { incidentPlaybooks: s.incidentPlaybooks } : {}),
        ...(s.courseLinks?.length ? { courseLinks: s.courseLinks } : {}),
        related: (s.related ?? []).map((r) => ({
          toId: r.toId,
          kind: r.kind as TechSkillRelationKind,
        })),
        icon: s.icon ?? '',
      }))
      .map((s) => enrichTechSkillWithAuthoredExtras(s)),
  };
}

function useTechSkillsCatalog(): {
  payload: TechSkillsPayload;
  catalogError: string | null;
  hydrating: boolean;
} {
  const payload = useLiveTechSkills();
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [hydrating, setHydrating] = useState(true);
  useEffect(() => {
    let cancelled = false;
    setCatalogError(null);
    void pullTechSkills().then((result) => {
      if (cancelled) return;
      setHydrating(false);
      if (!result.ok) {
        setLiveTechSkills(null);
        setCatalogError(result.error ?? 'Live knowledge base unavailable.');
        return;
      }
      if (
        !result.data ||
        !Array.isArray(result.data.skills) ||
        !Array.isArray(result.data.categories)
      ) {
        setLiveTechSkills(null);
        setCatalogError('The knowledge base returned an invalid catalog.');
        return;
      }
      setLiveTechSkills(apiToPayload(result.data));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return { payload, catalogError, hydrating };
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
  if (typeof location === 'undefined') return 'browse';
  const raw = new URLSearchParams(location.search).get('mode');
  if (
    raw === 'questions' ||
    raw === 'compare' ||
    raw === 'stacks' ||
    raw === 'roadmaps' ||
    raw === 'adr'
  ) {
    return raw;
  }
  return 'browse';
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

function readFocusQuestionParam(): string | undefined {
  if (typeof location === 'undefined') return undefined;
  return (new URLSearchParams(location.search).get('question') ?? '').trim() || undefined;
}

export function TechEncyclopediaPage() {
  const { payload, catalogError, hydrating } = useTechSkillsCatalog();
  const { skills, categories } = payload;
  const controller = useTechPrepController();
  const resumeOverlay = useResumeSkillOverlay(skills);
  const { copy } = useTechCopy();
  const [query, setQuery] = useState(readTechSearchQuery);
  const [kindFilter, setKindFilter] = useState<TechKindFilter>('all');
  const [resumeLensActive, setResumeLensActive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null | undefined>(readTechSkillId);
  const [activeTab, setActiveTab] = useState<TechSkillTabId>(readTechSkillTab);
  const [hubMode, setHubMode] = useState<EncyclopediaHubMode>(readHubMode);
  const [initialBankSkills, setInitialBankSkills] = useState<string[]>(readModeSkillsParam);
  const [focusQuestionId, setFocusQuestionId] = useState<string | undefined>(
    readFocusQuestionParam,
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [compactHub, setCompactHub] = useState(false);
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
      setFocusQuestionId(readFocusQuestionParam());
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
      const params = new URLSearchParams(location.search);
      params.delete('tab');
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
    params.delete('tab');
    params.delete('question');
    if (mode === 'browse') params.delete('mode');
    else params.set('mode', mode);
    if (filterSkills?.length) params.set('skills', filterSkills.join(','));
    else if (mode !== 'questions') params.delete('skills');
    const search = params.toString();
    pushAppUrl(`${pagePath('tech')}${search ? `?${search}` : ''}`);
  }, []);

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
        <Loader2 className="h-5 w-5 animate-spin text-ink3" aria-hidden />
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
        <TechReaderToolbar
          title="Encyclopedia"
          skillSelected={Boolean(selected)}
          skillCount={skills.length}
          categoryCount={categories.length}
          questionCount={totalQuestions}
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
          />
          <div
            id="tech-skill-reader"
            className={cn('tech-encyclopedia-reader', compactReader ? 'block' : 'hidden lg:block')}
            {...tourAnchor(TOUR_ANCHORS.techReader)}
          >
            <div
              ref={readerScrollRef}
              className="tech-encyclopedia-reader__scroll"
              role="region"
              tabIndex={-1}
              aria-label={selected ? `${selected.name} reader` : 'Topic overview'}
            >
              <div className="tech-encyclopedia-reader__body">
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
                    resumeMatch={resumeOverlay.matchedBySkillId.get(selected.id)}
                    focusQuestionId={focusQuestionId}
                    onSelectRelated={select}
                    onOpenHubMode={(mode) => openHubMode(mode)}
                  />
                ) : (
                  <EncyclopediaHubHome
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
                    onSelect={select}
                    onOpenStudyPack={() => setStudyPackOpen(true)}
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
