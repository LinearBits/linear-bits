import { useCallback, useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { pullAdminCatalogShared } from '../contentSelection';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { fetchFreeSet, type FreeSetSettings } from './freeSetApi';
import { EMPTY_RULES, withRuleDefaults } from './freeSetRules';

const EMPTY_SETTINGS: FreeSetSettings = {
  enabled: false,
  guestTasteCount: 0,
  templateId: '',
  rules: EMPTY_RULES,
  keepStarterProblems: false,
};

export interface FreeSetModel {
  loading: boolean;
  loaded: boolean;
  loadError: string;
  policyVersion: string;
  active: boolean;
  settings: FreeSetSettings;
  itemIds: string[];
  resolvedCount: number;
  titleById: ReadonlyMap<string, string>;
  catalogLoaded: boolean;
  courses: ApiContentCourse[];
  activate: () => void;
  reload: () => void;
}

const EMPTY_ITEM_IDS: string[] = [];
const EMPTY_COURSES: ApiContentCourse[] = [];

export function useFreeSetModel(): FreeSetModel {
  const runtime = useAppRuntime();
  const [active, setActive] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const query = useAccountQuery(
    active
      ? accountQuery(
          ['admin', 'content', 'free-set', attempt],
          async () => {
            const [set, catalog] = await Promise.allSettled([
              fetchFreeSet(),
              pullAdminCatalogShared(runtime, { reuseSettled: true }),
            ]);
            const courses = catalog.status === 'fulfilled' ? catalog.value : null;
            if (set.status === 'fulfilled' && set.value.ok) {
              return {
                loaded: true,
                loadError: '',
                policy: set.value.data,
                courses,
              };
            }
            return {
              loaded: false,
              loadError:
                set.status === 'fulfilled' && !set.value.ok
                  ? set.value.error
                  : 'Free Practice policy unavailable',
              policy: null,
              courses,
            };
          },
          { staleTime: 0 },
        )
      : null,
  );

  const loading = !active || query.isFetching || query.isPending;
  const loaded = query.data?.loaded ?? false;
  const loadError = query.data?.loadError ?? '';
  const policy = query.data?.policy ?? null;
  const settings = useMemo(
    () => (policy ? withRuleDefaults(policy.settings) : EMPTY_SETTINGS),
    [policy],
  );
  const itemIds = policy?.itemIds ?? EMPTY_ITEM_IDS;
  const resolvedCount = policy?.resolvedCount ?? 0;
  const policyVersion = policy?.policyVersion ?? '';
  const policyActive = policy?.active ?? false;
  const courses = query.data?.courses ?? null;

  const titleById = useMemo(() => {
    const titles = new Map<string, string>();
    for (const course of courses ?? []) {
      for (const topic of course.topics ?? []) {
        for (const item of topic.items ?? []) titles.set(item.id, item.title);
      }
    }
    return titles;
  }, [courses]);

  const activate = useCallback(() => setActive(true), []);
  const reload = useCallback(() => setAttempt((current) => current + 1), []);

  return useMemo(
    () => ({
      loading,
      loaded,
      loadError,
      policyVersion,
      active: policyActive,
      settings,
      itemIds,
      resolvedCount,
      titleById,
      catalogLoaded: courses !== null,
      courses: courses ?? EMPTY_COURSES,
      activate,
      reload,
    }),
    [
      loading,
      loaded,
      loadError,
      policyVersion,
      policyActive,
      settings,
      itemIds,
      resolvedCount,
      titleById,
      courses,
      activate,
      reload,
    ],
  );
}
