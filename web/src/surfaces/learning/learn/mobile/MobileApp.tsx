import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Layers3Icon, MoonIcon, SparklesIcon, SunIcon } from 'lucide-react';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { GlobalCodeLanguageSelect } from '@/shell/chrome/GlobalCodeLanguageSelect';
import { InstallAppBanner } from './install/InstallAppBanner';
import { usePwaInstall } from './install/usePwaInstall';
import { topicForCategory, trackForCategory } from '@/content/browse';
import type { Catalog } from '@/content/catalog';
import { useLiveCatalog } from '@/content/catalogLive';
import { categoryIdFromBrowseTopic, type TrackId } from '@/content/taxonomy';
import type { Topic } from '@/content/types';
import type { PatternQuestSummary } from '@/content/patternQuests/fromApi';
import { useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import { PlanProvider } from '@/surfaces/learning/learn/plans/PlanContext';
import { MobileBrowse } from './MobileBrowse';
import { isMobileHash, parseMobileHash, subscribeAppUrl, writeMobileHash } from '@/lib/navigation';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import './mobile.css';

// mobile.css leans on the legacy `--ink` / `--panel` aliases that live only in
// deferred theme.css; a cold visit to /learn/mobile (the PWA start_url) never
// mounts a surface that loads it, so ask for it here or cards render bare.
void ensureThemeShellCssLoaded();

const MobileDeck = lazy(() =>
  import('./deck/MobileDeck').then((module) => ({ default: module.MobileDeck })),
);
const PatternQuestPicker = lazy(() =>
  import('./quest/PatternQuestPicker').then((module) => ({
    default: module.PatternQuestPicker,
  })),
);
const PatternQuestSessionGate = lazy(() =>
  import('./quest/PatternQuestSessionGate').then((module) => ({
    default: module.PatternQuestSessionGate,
  })),
);

interface DeckTarget {
  topic: Topic;
  startItemId?: string;
  initialPIdx?: number;
  initialCIdx?: number;
}

type QuestMode = { kind: 'picker' } | { kind: 'session'; topicId: string; sessionKey: number };

function resolveTopic(
  parsed: ReturnType<typeof parseMobileHash>,
  liveCatalog: Catalog,
): Topic | undefined {
  if (!parsed) return undefined;
  if (parsed.categoryId) return topicForCategory(parsed.categoryId, liveCatalog);
  if (parsed.topicId) {
    if (parsed.topicId.startsWith('browse-')) {
      const catId = categoryIdFromBrowseTopic(parsed.topicId);
      return catId ? topicForCategory(catId, liveCatalog) : undefined;
    }
    return liveCatalog.getTopic(parsed.topicId);
  }
  return undefined;
}

function targetFromParsed(
  parsed: ReturnType<typeof parseMobileHash>,
  liveCatalog: Catalog,
): DeckTarget | null {
  if (parsed?.quest) return null;
  if (!parsed?.itemId && !parsed?.categoryId && !parsed?.topicId) return null;
  const topic = resolveTopic(parsed, liveCatalog);
  if (!topic) return null;
  if (parsed.itemId) return { topic, startItemId: parsed.itemId };
  return { topic };
}

function questFromParsed(parsed: ReturnType<typeof parseMobileHash>): QuestMode | null {
  if (!parsed?.quest) return null;
  if (parsed.questTopicId?.trim()) {
    return { kind: 'session', topicId: parsed.questTopicId, sessionKey: 0 };
  }
  return { kind: 'picker' };
}

function targetFromHash(liveCatalog: Catalog): DeckTarget | null {
  if (typeof location === 'undefined') return null;
  return targetFromParsed(parseMobileHash(location.hash, location.pathname), liveCatalog);
}

function questFromHash(): QuestMode | null {
  if (typeof location === 'undefined') return null;
  return questFromParsed(parseMobileHash(location.hash, location.pathname));
}

function selectionFromParsed(parsed: ReturnType<typeof parseMobileHash>): {
  trackId: TrackId | null;
  categoryId: string | null;
} {
  const categoryId = parsed?.categoryId ?? null;
  return {
    trackId: parsed?.trackId ?? (categoryId ? (trackForCategory(categoryId)?.id ?? null) : null),
    categoryId,
  };
}

/**
 * Mobile Mode — a full-screen, story-style swipe deck for drilling problems.
 * Reached via `route === 'mobile'`; renders a centred phone column on desktop so
 * it's usable (and testable) at any width.
 */
export function MobileApp() {
  return (
    <PlanProvider>
      <MobileAppBody />
    </PlanProvider>
  );
}

function MobileAppBody() {
  const { theme, setTheme, density } = useWorkspaceAppearance();
  const {
    activeTopicId,
    setActiveTopicId,
    activeTrackId,
    setActiveTrackId,
    activeCategoryId,
    setActiveCategoryId,
  } = useWorkspaceNavigation();

  // Subscribing (rather than reading the `catalog` proxy) is what lets the
  // deep-link effect below re-run when the API catalog replaces the static seed.
  const liveCatalog = useLiveCatalog();

  const installState = usePwaInstall();
  const [installDismissed, setInstallDismissed] = useState(false);

  const [questMode, setQuestMode] = useState<QuestMode | null>(() => questFromHash());
  const [target, setTarget] = useState<DeckTarget | null>(() => {
    if (questFromHash()) return null;
    const fromHash = targetFromHash(liveCatalog);
    if (fromHash) return fromHash;
    if (activeTopicId) {
      const t = resolveTopic({ topicId: activeTopicId }, liveCatalog);
      if (t) return { topic: t };
    }
    return null;
  });

  useEffect(() => {
    const parsed = parseMobileHash(location.hash, location.pathname);
    if (!parsed || parsed.quest) return;
    const selection = selectionFromParsed(parsed);
    setActiveTrackId(selection.trackId);
    setActiveCategoryId(selection.categoryId);
  }, [setActiveTrackId, setActiveCategoryId]);

  // The deck's canonical URL is the category hash exitDeck rewrites in place,
  // so an in-app exit leaves the hash resolvable. Remember it and have the
  // re-resolve effect skip it, or every exit would immediately reopen the deck.
  const exitedHashRef = useRef<string | null>(null);
  const exitingDeckRef = useRef(false);

  // On a cold load the API catalog has not arrived yet, so the hash resolves to
  // no topic and the deep link silently degrades to browse home. Re-resolve once
  // the catalog swaps in — liveCatalog is what makes this effect re-run.
  useEffect(() => {
    if (target || questMode) return;
    if (location.hash === exitedHashRef.current) return;
    const parsed = parseMobileHash(location.hash, location.pathname);
    const resolved = targetFromParsed(parsed, liveCatalog);
    if (!resolved) return;
    const selection = selectionFromParsed(parsed);
    setActiveTrackId(selection.trackId);
    setActiveCategoryId(selection.categoryId);
    setActiveTopicId(resolved.topic.id);
    setTarget(resolved);
  }, [liveCatalog, target, questMode, setActiveTopicId, setActiveTrackId, setActiveCategoryId]);

  useEffect(() => {
    const syncFromHash = () => {
      // writeMobileHash notifies app-URL subscribers synchronously. When an
      // item deep link is collapsed back to its category on exit, ignore that
      // one notification or it will deal the category again before exitDeck
      // can record the canonical hash below.
      if (exitingDeckRef.current) return;
      // A real hash change ends the "just exited" window — deep links and
      // browser navigation to the same category must open the deck again.
      if (exitedHashRef.current !== null) {
        if (location.hash === exitedHashRef.current) return;
        exitedHashRef.current = null;
      }
      const parsed = parseMobileHash(location.hash, location.pathname);
      const quest = questFromParsed(parsed);
      if (quest) {
        setTarget(null);
        setActiveTopicId(null);
        setQuestMode((prev) => {
          if (
            quest.kind === 'session' &&
            prev?.kind === 'session' &&
            prev.topicId === quest.topicId
          ) {
            return prev;
          }
          return quest;
        });
        return;
      }
      setQuestMode(null);
      const fromHash = targetFromParsed(parsed, liveCatalog);
      if (fromHash) {
        const selection = selectionFromParsed(parsed);
        setActiveTrackId(selection.trackId);
        setActiveCategoryId(selection.categoryId);
        setActiveTopicId(fromHash.topic.id);
        // An item-less hash is a prefix of the open deck's state (pick() writes
        // track/category only) — replacing the target would remount the deck
        // mid-session and rebuild it.
        setTarget((prev) => {
          if (
            prev &&
            prev.topic.id === fromHash.topic.id &&
            (fromHash.startItemId === undefined || fromHash.startItemId === prev.startItemId)
          ) {
            return prev;
          }
          return fromHash;
        });
        return;
      }
      if (parsed && (parsed.trackId || parsed.categoryId)) {
        const selection = selectionFromParsed(parsed);
        setTarget(null);
        setActiveTrackId(selection.trackId);
        setActiveCategoryId(selection.categoryId);
        setActiveTopicId(null);
      } else if (isMobileHash(location.hash, location.pathname)) {
        setActiveTopicId(null);
        setActiveTrackId(null);
        setActiveCategoryId(null);
        setTarget(null);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    const unsubscribe = subscribeAppUrl(syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
      unsubscribe();
    };
  }, [liveCatalog, setActiveTopicId, setActiveTrackId, setActiveCategoryId]);

  // The hash deliberately carries NO item segment: the deck never rewrites the
  // URL as the learner advances, so a frozen `/item/X` would rewind a reload
  // (or PWA tab restore) to the entry problem and clobber the saved session.
  // The tapped problem still seeds the deck via `startItemId` state; reloads
  // resume from the session instead. Incoming `/item/X` deep links keep working
  // — they are parsed, just never written.
  const pick = (topic: Topic, startItemId?: string, initialPIdx?: number, initialCIdx?: number) => {
    setQuestMode(null);
    setActiveTopicId(topic.id);
    const catId = categoryIdFromBrowseTopic(topic.id);
    if (catId) {
      setActiveCategoryId(catId);
      const track = activeTrackId ?? trackForCategory(catId)?.id;
      if (track) setActiveTrackId(track);
      writeMobileHash(
        {
          ...(track ? { trackId: track } : {}),
          categoryId: catId,
        },
        { replace: false },
      );
    } else {
      writeMobileHash({ topicId: topic.id }, { replace: false });
    }
    setTarget({
      topic,
      ...(startItemId !== undefined ? { startItemId } : {}),
      ...(initialPIdx !== undefined ? { initialPIdx } : {}),
      ...(initialCIdx !== undefined ? { initialCIdx } : {}),
    });
  };

  const exitDeck = () => {
    setActiveTopicId(null);
    setTarget(null);
    const catId = activeCategoryId;
    const track = activeTrackId;
    exitingDeckRef.current = true;
    try {
      writeMobileHash(
        catId && track ? { trackId: track, categoryId: catId } : track ? { trackId: track } : null,
        { replace: true },
      );
      exitedHashRef.current = location.hash;
    } finally {
      exitingDeckRef.current = false;
    }
  };

  /** Straight back to the mobile browse home, from any internal page. */
  const goMobileHome = () => {
    setQuestMode(null);
    setTarget(null);
    setActiveTopicId(null);
    setActiveTrackId(null);
    setActiveCategoryId(null);
    writeMobileHash(null, { replace: false });
  };

  const openPatternQuest = () => {
    setTarget(null);
    setActiveTopicId(null);
    setQuestMode({ kind: 'picker' });
    writeMobileHash({ quest: true }, { replace: false });
  };

  const pickQuest = (quest: PatternQuestSummary) => {
    setQuestMode({ kind: 'session', topicId: quest.topicId, sessionKey: Date.now() });
    writeMobileHash({ quest: true, questTopicId: quest.topicId }, { replace: false });
  };

  const exitQuest = () => {
    setQuestMode(null);
    writeMobileHash(null, { replace: true });
  };

  const backToQuestPicker = () => {
    setQuestMode({ kind: 'picker' });
    writeMobileHash({ quest: true }, { replace: true });
  };

  const retryQuest = (topicId: string) => {
    setQuestMode({ kind: 'session', topicId, sessionKey: Date.now() });
    writeMobileHash({ quest: true, questTopicId: topicId }, { replace: true });
  };

  const goTopic = (topicId: string) => {
    const catId = categoryIdFromBrowseTopic(topicId);
    const t = catId ? topicForCategory(catId, liveCatalog) : liveCatalog.getTopic(topicId);
    if (t) {
      setQuestMode(null);
      setActiveTopicId(topicId);
      setTarget({ topic: t, initialPIdx: 0, initialCIdx: 0 });
      if (catId) {
        const track = activeTrackId ?? trackForCategory(catId)?.id;
        setActiveCategoryId(catId);
        if (track) setActiveTrackId(track);
        writeMobileHash(
          { ...(track ? { trackId: track } : {}), categoryId: catId },
          { replace: false },
        );
      } else {
        setActiveTrackId(null);
        setActiveCategoryId(null);
        writeMobileHash({ topicId }, { replace: false });
      }
    }
  };

  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const ThemeBtn = (
    <button
      tabIndex={0}
      type="button"
      aria-label={`Switch to ${nextTheme} theme`}
      onClick={() => setTheme(nextTheme)}
      className="mobile-header__control border border-edge"
    >
      {theme === 'dark' ? (
        <MoonIcon className="size-5" aria-hidden />
      ) : (
        <SunIcon className="size-5" aria-hidden />
      )}
    </button>
  );

  const isBrowseHome = !questMode && !target;
  const browseTitle = questMode ? 'Pattern quest' : 'Swipe practice';

  useAppHeader({
    title: browseTitle,
    variant: target || questMode?.kind === 'session' ? 'none' : 'full',
  });

  const browseToolbar = (
    <header className="z-10 flex min-h-12 shrink-0 items-center justify-between gap-4 border-b border-edge bg-[var(--surface-glass)] px-3 py-1 backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
        {questMode ? (
          <SparklesIcon className="size-5 shrink-0 text-accent" aria-hidden />
        ) : (
          <Layers3Icon className="size-5 shrink-0 text-accent" aria-hidden />
        )}
        <span>{browseTitle}</span>
      </div>
      <GlobalCodeLanguageSelect />
    </header>
  );

  return (
    <div
      data-density={density}
      data-surface="mobile"
      className="mobile-app-shell relative isolate flex h-full w-full justify-center overflow-clip bg-bg text-ink"
      aria-label="Mobile swipe practice"
    >
      <div aria-hidden className="app-hero-glow app-hero-glow--mobile -z-10" />
      <div
        className={`mobile-frame relative flex h-full w-full flex-col overflow-hidden border-edge bg-[var(--surface-glass)] shadow-[0_0_80px_hsl(0_0%_0%_/_0.22)] backdrop-blur sm:border-x ${isBrowseHome ? 'max-w-[1180px]' : 'max-w-[480px]'}`}
      >
        {questMode?.kind === 'session' ? (
          <Suspense
            fallback={
              <div className="grid h-full place-items-center text-sm text-ink3" role="status">
                Preparing pattern quest…
              </div>
            }
          >
            <PatternQuestSessionGate
              topicId={questMode.topicId}
              sessionKey={questMode.sessionKey}
              onExit={backToQuestPicker}
              onHome={goMobileHome}
              onRetry={() => retryQuest(questMode.topicId)}
            />
          </Suspense>
        ) : questMode?.kind === 'picker' ? (
          <>
            {browseToolbar}
            <Suspense
              fallback={
                <div className="grid h-full place-items-center text-sm text-ink3" role="status">
                  Loading pattern quests…
                </div>
              }
            >
              <PatternQuestPicker onPick={pickQuest} onBack={exitQuest} />
            </Suspense>
          </>
        ) : target ? (
          <Suspense
            fallback={
              <div
                className="grid h-full place-items-center px-6 text-center text-sm text-ink3"
                role="status"
                aria-live="polite"
              >
                Preparing swipe practice…
              </div>
            }
          >
            <MobileDeck
              key={`${target.topic.id}:${target.startItemId ?? ''}:${target.initialPIdx ?? ''}:${target.initialCIdx ?? ''}`}
              topic={target.topic}
              {...(target.startItemId !== undefined ? { startItemId: target.startItemId } : {})}
              {...(target.initialPIdx !== undefined ? { initialPIdx: target.initialPIdx } : {})}
              {...(target.initialCIdx !== undefined ? { initialCIdx: target.initialCIdx } : {})}
              onExit={exitDeck}
              onHome={goMobileHome}
              onGoTopic={goTopic}
              headerRight={ThemeBtn}
            />
          </Suspense>
        ) : (
          <>
            {browseToolbar}
            {!installDismissed && (
              <InstallAppBanner state={installState} onDismiss={() => setInstallDismissed(true)} />
            )}
            <MobileBrowse onPick={pick} onOpenPatternQuest={openPatternQuest} />
          </>
        )}
      </div>
    </div>
  );
}
