import { useCallback, useMemo } from 'react';
import {
  writeAppUrl,
  pushAppUrl,
  replaceAppUrl,
  pagePath,
  getHashBody,
  buildAppUrl,
} from '@/lib/navigation/appRoute';
import {
  calendlyHashBody,
  interviewsSchedulingPath,
  parseCalendlyHash,
} from '@/lib/navigation/calendlyRoute';
import { writeDojoHash } from '@/lib/navigation/dojoRoute';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { memoryRoomsHashBody } from '@/lib/navigation/memoryRoomsRoute';
import { takeKeepPlansHash } from '@/lib/navigation/plansRoute';
import { getGamesUrl } from '@/lib/appUrls';
import { writeMobileHash } from '@/lib/navigation/mobileRoute';
import { searchForAppPage } from '@/lib/navigation/shareQuery';
import type { TrackId } from '@/content/browse';
import type { CanvasMode } from '@/core/types';
import type { AppRoute, HubPage } from './workspace';

function cleanRouteParam(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

type LearnFamilySetters = {
  leaveStudioContext: () => void;
  setActiveTrackId: (id: TrackId | null) => void;
  setActiveCategoryId: (id: string | null) => void;
  setActiveTopicId: (id: string | null) => void;
  setMode: (mode: CanvasMode) => void;
  setHubPage: (page: HubPage) => void;
  setRoute: (route: AppRoute) => void;
};

/** Hub, rooms, maps, dojo, and admin hops that do not open a catalog item. */
export function useLearnFamilyEnters({
  leaveStudioContext,
  setActiveTrackId,
  setActiveCategoryId,
  setActiveTopicId,
  setMode,
  setHubPage,
  setRoute,
}: LearnFamilySetters) {
  const enterMobile = useCallback(
    (categoryId?: string, itemId?: string) => {
      const cleanCategoryId = cleanRouteParam(categoryId);
      const cleanItemId = cleanRouteParam(itemId);
      leaveStudioContext();
      setActiveCategoryId(cleanCategoryId ?? null);
      setActiveTopicId(cleanCategoryId ? `browse-${cleanCategoryId}` : null);
      setRoute('mobile');
      writeMobileHash(
        cleanCategoryId
          ? { categoryId: cleanCategoryId, ...(cleanItemId ? { itemId: cleanItemId } : {}) }
          : null,
        { replace: false },
      );
    },
    [leaveStudioContext, setActiveCategoryId, setActiveTopicId, setRoute],
  );

  const enterVim = useCallback(
    (levelId?: string) => {
      const clean = cleanRouteParam(levelId);
      leaveStudioContext();
      setRoute('dojo');
      writeDojoHash({ gameId: 'vim', levelId: clean });
    },
    [leaveStudioContext, setRoute],
  );

  const enterDojo = useCallback(
    (gameId?: string, levelId?: string) => {
      const cleanGameId = cleanRouteParam(gameId);
      const cleanLevelId = cleanRouteParam(levelId);
      leaveStudioContext();
      setRoute('dojo');
      writeDojoHash(cleanGameId ? { gameId: cleanGameId, levelId: cleanLevelId } : {});
    },
    [leaveStudioContext, setRoute],
  );

  const enterGames = useCallback(
    (roomCode?: string) => {
      const target = getGamesUrl(cleanRouteParam(roomCode));
      if (!target) {
        enterDojo();
        return;
      }
      window.location.assign(target);
    },
    [enterDojo],
  );

  const enterInterviews = useCallback(
    (opts?: { replace?: boolean } | unknown) => {
      leaveStudioContext();
      setMode('learn');
      setRoute('interviews');
      const replace =
        typeof opts === 'object' &&
        opts !== null &&
        (opts as { replace?: unknown }).replace === true;
      writeAppUrl('interviews', '', { replace });
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const enterCalendly = useCallback(
    (opts?: { replace?: boolean } | unknown) => {
      leaveStudioContext();
      setMode('learn');
      setRoute('interviews');
      const replace =
        typeof opts === 'object' &&
        opts !== null &&
        (opts as { replace?: unknown }).replace === true;
      const url = interviewsSchedulingPath();
      if (replace) replaceAppUrl(url);
      else pushAppUrl(url);
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const enterCertifications = useCallback(
    (opts?: { replace?: boolean } | unknown) => {
      leaveStudioContext();
      setMode('learn');
      setRoute('certifications');
      const replace =
        typeof opts === 'object' &&
        opts !== null &&
        (opts as { replace?: unknown }).replace === true;
      writeAppUrl('certifications', '', { replace });
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const enterLearn = useCallback(
    (tab?: string | null | unknown, opts?: { replace?: boolean } | unknown) => {
      // Handlers pass `enterLearn` straight to onClick, so the second slot can be
      // anything; only an explicit `{ replace: true }` turns the push into a replace.
      const replace =
        typeof opts === 'object' &&
        opts !== null &&
        (opts as { replace?: unknown }).replace === true;
      if (typeof tab === 'string') {
        const clean = tab.toLowerCase();
        if (clean === 'collaboration' || clean.startsWith('collaboration/')) {
          enterInterviews({ replace });
          return;
        }
        if (clean === 'scheduling' || clean.startsWith('scheduling/')) {
          const rest = clean.slice('scheduling'.length).replace(/^\//, '');
          const schedulingPath = interviewsSchedulingPath();
          const target = parseCalendlyHash(rest ? `#${rest}` : '', schedulingPath);
          const hash =
            target && !(target.tab === 'events' && !target.bookingId)
              ? calendlyHashBody(target)
              : '';
          leaveStudioContext();
          setMode('learn');
          setRoute('interviews');
          const url = `${schedulingPath}${hash ? `#${hash}` : ''}`;
          if (replace) replaceAppUrl(url);
          else pushAppUrl(url);
          return;
        }
        if (clean === 'certifications' || clean.startsWith('certifications/')) {
          enterCertifications({ replace });
          return;
        }
      }
      leaveStudioContext();
      setActiveTrackId(null);
      setActiveCategoryId(null);
      setMode('learn');
      setHubPage('dashboard');
      setRoute('learn');
      const hash = typeof tab === 'string' && tab && tab !== 'overview' ? tab : '';
      writeAppUrl('learn', hash, { replace });
    },
    [
      enterCertifications,
      enterInterviews,
      leaveStudioContext,
      setActiveTrackId,
      setActiveCategoryId,
      setMode,
      setHubPage,
      setRoute,
    ],
  );

  const enterScenes = useCallback(
    (problemId?: string | null) => {
      leaveStudioContext();
      setMode('learn');
      setRoute('learn-memory');
      if (typeof location === 'undefined') return;
      const body = memoryRoomsHashBody(problemId ? { problemId, view: 'room' } : { view: 'room' });
      const search = searchForAppPage(location.search, 'learn-memory');
      pushAppUrl(`${memoryHubPath('rooms')}${search}${body ? `#${body}` : ''}`);
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const enterMemoryRooms = useCallback(
    (problemId?: string | null, opts?: { replace?: boolean }) => {
      leaveStudioContext();
      setMode('learn');
      setRoute('learn-memory');
      if (typeof location === 'undefined') return;
      const body = memoryRoomsHashBody({ problemId: problemId ?? undefined, view: 'room' });
      const search = searchForAppPage(location.search, 'learn-memory');
      const target = `${memoryHubPath('rooms')}${search}${body ? `#${body}` : ''}`;
      if (opts?.replace === true) replaceAppUrl(target);
      else pushAppUrl(target);
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const enterPlans = useCallback(() => {
    leaveStudioContext();
    setActiveTrackId(null);
    setActiveCategoryId(null);
    setActiveTopicId(null);
    setMode('learn');
    setHubPage('plans');
    setRoute('plans');
    const hashBody =
      takeKeepPlansHash() && typeof location !== 'undefined' ? getHashBody(location.hash) : '';
    writeAppUrl('plans', hashBody, { replace: false });
  }, [
    leaveStudioContext,
    setActiveTrackId,
    setActiveCategoryId,
    setActiveTopicId,
    setMode,
    setHubPage,
    setRoute,
  ]);

  const enterMindMaps = useCallback(
    (tabId?: string) => {
      const clean = cleanRouteParam(tabId);
      leaveStudioContext();
      setMode('learn');
      setRoute('learn-memory');
      if (typeof location === 'undefined') return;
      const sub = clean ? `/${encodeURIComponent(clean)}` : '';
      pushAppUrl(
        `${memoryHubPath('recall')}${sub}${searchForAppPage(location.search, 'learn-memory')}`,
      );
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const enterTech = useCallback(
    (skillId?: string) => {
      const clean = cleanRouteParam(skillId);
      leaveStudioContext();
      setRoute('tech');
      if (typeof location === 'undefined') return;
      const sub = clean ? `/${encodeURIComponent(clean)}` : '';
      pushAppUrl(`${pagePath('tech')}${sub}${searchForAppPage(location.search, 'tech')}`);
    },
    [leaveStudioContext, setRoute],
  );

  const enterExperiments = useCallback(
    (section?: string) => {
      const clean = cleanRouteParam(section);
      leaveStudioContext();
      setRoute('experiments');
      if (clean && typeof location !== 'undefined') {
        const sectionPath = clean.split('/').filter(Boolean).map(encodeURIComponent).join('/');
        pushAppUrl(
          `${pagePath('experiments')}/${sectionPath}${searchForAppPage(location.search, 'experiments')}`,
        );
      } else {
        writeAppUrl('experiments', '', { replace: false });
      }
    },
    [leaveStudioContext, setRoute],
  );

  const enterOnboarding = useCallback(
    (step?: string) => {
      const clean = cleanRouteParam(step);
      leaveStudioContext();
      setRoute('onboarding');
      writeAppUrl('onboarding', clean ?? '', { replace: false });
    },
    [leaveStudioContext, setRoute],
  );

  const enterAdmin = useCallback(() => {
    leaveStudioContext();
    if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
      window.location.assign(buildAppUrl('admin'));
      return;
    }
    setRoute('admin');
    writeAppUrl('admin', '', { replace: false });
  }, [leaveStudioContext, setRoute]);

  return useMemo(
    () => ({
      enterAdmin,
      enterCalendly,
      enterCertifications,
      enterDojo,
      enterExperiments,
      enterGames,
      enterInterviews,
      enterLearn,
      enterMemoryRooms,
      enterMindMaps,
      enterMobile,
      enterOnboarding,
      enterPlans,
      enterScenes,
      enterTech,
      enterVim,
    }),
    [
      enterAdmin,
      enterCalendly,
      enterCertifications,
      enterDojo,
      enterExperiments,
      enterGames,
      enterInterviews,
      enterLearn,
      enterMemoryRooms,
      enterMindMaps,
      enterMobile,
      enterOnboarding,
      enterPlans,
      enterScenes,
      enterTech,
      enterVim,
    ],
  );
}
