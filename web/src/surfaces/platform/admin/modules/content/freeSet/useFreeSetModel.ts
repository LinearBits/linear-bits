import { useCallback, useEffect, useMemo, useState } from 'react';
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

export function useFreeSetModel(): FreeSetModel {
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [policyVersion, setPolicyVersion] = useState('');
  const [policyActive, setPolicyActive] = useState(false);
  const [settings, setSettings] = useState<FreeSetSettings>(EMPTY_SETTINGS);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [courses, setCourses] = useState<ApiContentCourse[] | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setLoading(true);
    void Promise.allSettled([fetchFreeSet(), pullAdminCatalogShared({ reuseSettled: true })]).then(
      ([set, catalog]) => {
        if (cancelled) return;
        if (set.status === 'fulfilled' && set.value.ok) {
          const policy = set.value.data;
          setSettings(withRuleDefaults(policy.settings));
          setItemIds(policy.itemIds);
          setResolvedCount(policy.resolvedCount);
          setPolicyVersion(policy.policyVersion);
          setPolicyActive(policy.active);
          setLoaded(true);
          setLoadError('');
        } else {
          setLoaded(false);
          setLoadError(
            set.status === 'fulfilled' && !set.value.ok
              ? set.value.error
              : 'Free Practice policy unavailable',
          );
        }
        setCourses(catalog.status === 'fulfilled' ? catalog.value : null);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [active, attempt]);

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
      courses: courses ?? [],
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
