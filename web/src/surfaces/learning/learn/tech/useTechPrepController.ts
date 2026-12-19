import { useCallback, useMemo, useState } from 'react';
import { useEntitlements } from '@/hooks/useEntitlements';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { currentAccountSession } from '@/lib/session/accountSession';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  recordTechPrepAttempt,
  saveTechPrepProfile,
  saveTechPrepSkillState,
  toggleTechPrepQuestion,
  type RecordTechPrepAttemptInput,
  type TechPrepMastery,
  type TechPrepProfile,
  type TechPrepSkillState,
  type TechPrepSkillStats,
  type TechPrepStatePayload,
  type TechStudyPackItem,
} from '@/platform/api/techPrepApi';
import { techPrepStateQuery } from '@/platform/api/queries/techPrepQueries';
import {
  cancelAccountQuery,
  invalidateAccountQueries,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';

interface LocalTechPrepSnapshot {
  profile: TechPrepProfile;
  skills: Record<string, TechPrepSkillState>;
  statsBySkill: Record<string, TechPrepSkillStats>;
}

const EMPTY_LOCAL: LocalTechPrepSnapshot = {
  profile: { categoryOrder: [], studyPackItems: [] },
  skills: {},
  statsBySkill: {},
};

const EMPTY_SERVER_PAYLOAD: TechPrepStatePayload = {
  profile: { categoryOrder: [], studyPackItems: [] },
  skills: [],
  recentAttempts: [],
  statsBySkill: {},
};

function storageKeyForViewer(viewerKey: string): string {
  return `linear-pad:tech-prep:v1:${viewerKey}`;
}

function readLocalSnapshot(viewerKey: string): LocalTechPrepSnapshot {
  try {
    const raw = safeLocalStorage()?.getItem(storageKeyForViewer(viewerKey));
    if (!raw) return EMPTY_LOCAL;
    const parsed = JSON.parse(raw) as Partial<LocalTechPrepSnapshot> | null;
    if (!parsed || typeof parsed !== 'object') return EMPTY_LOCAL;
    return {
      profile: {
        categoryOrder: Array.isArray(parsed.profile?.categoryOrder)
          ? parsed.profile.categoryOrder.filter((v): v is string => typeof v === 'string')
          : [],
        studyPackItems: Array.isArray(parsed.profile?.studyPackItems)
          ? parsed.profile.studyPackItems.filter(
              (item): item is TechStudyPackItem =>
                Boolean(item) &&
                typeof item.id === 'string' &&
                typeof item.skillId === 'string' &&
                typeof item.label === 'string',
            )
          : [],
      },
      skills:
        parsed.skills && typeof parsed.skills === 'object'
          ? (parsed.skills as Record<string, TechPrepSkillState>)
          : {},
      statsBySkill:
        parsed.statsBySkill && typeof parsed.statsBySkill === 'object'
          ? (parsed.statsBySkill as Record<string, TechPrepSkillStats>)
          : {},
    };
  } catch {
    return EMPTY_LOCAL;
  }
}

function writeLocalSnapshot(viewerKey: string, snapshot: LocalTechPrepSnapshot): void {
  try {
    safeLocalStorage()?.setItem(storageKeyForViewer(viewerKey), JSON.stringify(snapshot));
  } catch {
    // Ignore private-browsing quota failures; in-memory state still updates.
  }
}

export interface TechPrepController {
  readonly viewerScope: string;
  readonly categoryOrder: readonly string[];
  readonly studyPackItems: readonly TechStudyPackItem[];
  readonly skillStateById: ReadonlyMap<string, TechPrepSkillState>;
  readonly statsBySkill: Readonly<Record<string, TechPrepSkillStats>>;
  readonly signedIn: boolean;
  readonly canSyncCloud: boolean;
  readonly canProDrills: boolean;
  readonly canPrintPack: boolean;
  readonly setCategoryOrder: (nextOrder: string[]) => void;
  readonly setSkillMastery: (skillId: string, mastery: TechPrepMastery) => void;
  readonly toggleSkillStar: (skillId: string) => void;
  readonly saveSkillNotes: (skillId: string, notes: string) => void;
  readonly practicedQuestionIds: ReadonlySet<string>;
  readonly isQuestionPracticed: (skillId: string, questionId: string) => boolean;
  readonly toggleQuestionPracticed: (skillId: string, questionId: string) => void;
  readonly toggleStudyPackItem: (item: TechStudyPackItem) => boolean;
  readonly removeStudyPackItem: (itemId: string) => void;
  readonly clearStudyPack: () => void;
  readonly logDrillAttempt: (input: RecordTechPrepAttemptInput) => void;
}

/**
 * Manages Tech Hub mastery, bookmarks, custom category ordering, quiz stats,
 * and the cross-topic Study Pack cart.
 *
 * Guests & Free learners keep full local reactivity under their viewer scope;
 * Pro learners (`personalization`) automatically hydrate from and sync through
 * `/api/learning/tech-prep/*` backed by PostgreSQL.
 */
export function useTechPrepController(): TechPrepController {
  const auth = useAuthOptional();
  const { can } = useEntitlements();

  const accountId = auth && !auth.isAnonymous ? (auth.profile?.id ?? auth.userId ?? null) : null;
  const signedIn = Boolean(accountId);
  const viewerKey = accountId ? `account:${accountId}` : 'guest';
  const viewerScope = `${viewerKey}:${auth?.identityEpoch ?? 0}`;
  const canSyncCloud = signedIn && can('personalization');
  const canProDrills = signedIn && can('company_loops');
  const canPrintPack = can('printable_packs');

  const query = useMemo(() => (canSyncCloud ? techPrepStateQuery() : null), [canSyncCloud]);
  const { data: serverState } = useAccountQuery(query);

  const [localState, setLocalState] = useState<{
    viewerKey: string;
    snapshot: LocalTechPrepSnapshot;
  }>(() => ({ viewerKey, snapshot: readLocalSnapshot(viewerKey) }));

  const local =
    localState.viewerKey === viewerKey ? localState.snapshot : readLocalSnapshot(viewerKey);

  // When cloud sync is active (`personalization`), PostgreSQL state is the sole
  // source of truth once hydrated — never bleed stale local browser buckets back
  // into a signed-in Pro/Starter account or across account switches.
  const categoryOrder = useMemo(() => {
    if (canSyncCloud) {
      return serverState?.profile.categoryOrder ?? EMPTY_LOCAL.profile.categoryOrder;
    }
    return local.profile.categoryOrder;
  }, [canSyncCloud, serverState, local.profile.categoryOrder]);

  const studyPackItems = useMemo(() => {
    if (canSyncCloud) {
      return serverState?.profile.studyPackItems ?? EMPTY_LOCAL.profile.studyPackItems;
    }
    return local.profile.studyPackItems;
  }, [canSyncCloud, serverState, local.profile.studyPackItems]);

  const skillStateById = useMemo(() => {
    const map = new Map<string, TechPrepSkillState>();
    if (canSyncCloud) {
      for (const row of serverState?.skills ?? []) {
        map.set(row.skillId, row);
      }
      return map;
    }
    for (const [id, row] of Object.entries(local.skills)) {
      map.set(id, row);
    }
    return map;
  }, [canSyncCloud, serverState, local.skills]);

  const statsBySkill = useMemo(() => {
    if (canSyncCloud) {
      return serverState?.statsBySkill ?? EMPTY_LOCAL.statsBySkill;
    }
    return local.statsBySkill;
  }, [canSyncCloud, serverState, local.statsBySkill]);

  const updateLocal = useCallback(
    (updater: (prev: LocalTechPrepSnapshot) => LocalTechPrepSnapshot) => {
      setLocalState((prev) => {
        const base = prev.viewerKey === viewerKey ? prev.snapshot : readLocalSnapshot(viewerKey);
        const next = updater(base);
        writeLocalSnapshot(viewerKey, next);
        return { viewerKey, snapshot: next };
      });
    },
    [viewerKey],
  );

  const persistProfile = useCallback(
    (nextOrder: string[], nextPack: TechStudyPackItem[]) => {
      if (!canSyncCloud) {
        updateLocal((prev) => ({
          ...prev,
          profile: { categoryOrder: nextOrder, studyPackItems: nextPack },
        }));
        return;
      }
      const identity = currentAccountSession().identity;
      const q = techPrepStateQuery();
      void cancelAccountQuery(identity, q);
      setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
        const base = prev ?? EMPTY_SERVER_PAYLOAD;
        return {
          ...base,
          profile: { ...base.profile, categoryOrder: nextOrder, studyPackItems: nextPack },
        };
      });
      void saveTechPrepProfile({ categoryOrder: nextOrder, studyPackItems: nextPack }).then(
        (res) => {
          if (!res.ok || !res.data) {
            if (identity === currentAccountSession().identity) {
              void invalidateAccountQueries(['learning', 'tech-prep']);
            }
            return;
          }
          const savedProfile = res.data.profile;
          setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => ({
            ...(prev ?? EMPTY_SERVER_PAYLOAD),
            profile: savedProfile,
          }));
        },
      );
    },
    [canSyncCloud, updateLocal],
  );

  const practicedQuestionIds = useMemo(() => {
    const out = new Set<string>();
    for (const st of skillStateById.values()) {
      for (const qid of st.practicedQuestionIds ?? []) {
        if (qid) out.add(qid);
      }
    }
    return out;
  }, [skillStateById]);

  const isQuestionPracticed = useCallback(
    (skillId: string, questionId: string) => {
      const st = skillStateById.get(skillId);
      return Boolean(st?.practicedQuestionIds?.includes(questionId));
    },
    [skillStateById],
  );

  const persistSkill = useCallback(
    (
      skillId: string,
      patch: Partial<
        Pick<
          TechPrepSkillState,
          | 'mastery'
          | 'starred'
          | 'flashcardsReviewed'
          | 'incidentsSolved'
          | 'practicedQuestionIds'
          | 'notes'
        >
      >,
    ) => {
      const existing = skillStateById.get(skillId);
      const next: TechPrepSkillState = {
        skillId,
        mastery: patch.mastery ?? existing?.mastery ?? 'not_started',
        starred: patch.starred ?? existing?.starred ?? false,
        flashcardsReviewed: patch.flashcardsReviewed ?? existing?.flashcardsReviewed ?? 0,
        incidentsSolved: patch.incidentsSolved ?? existing?.incidentsSolved ?? 0,
        practicedQuestionIds: patch.practicedQuestionIds ?? existing?.practicedQuestionIds ?? [],
        notes: patch.notes ?? existing?.notes ?? '',
        updatedAt: new Date().toISOString(),
      };
      if (!canSyncCloud) {
        updateLocal((prev) => ({
          ...prev,
          skills: { ...prev.skills, [skillId]: next },
        }));
        return;
      }
      const identity = currentAccountSession().identity;
      const q = techPrepStateQuery();
      void cancelAccountQuery(identity, q);
      setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
        const base = prev ?? EMPTY_SERVER_PAYLOAD;
        const others = base.skills.filter((s) => s.skillId !== skillId);
        return { ...base, skills: [next, ...others] };
      });
      void saveTechPrepSkillState(skillId, {
        mastery: next.mastery,
        starred: next.starred,
        flashcardsReviewed: next.flashcardsReviewed,
        incidentsSolved: next.incidentsSolved,
        practicedQuestionIds: next.practicedQuestionIds ?? [],
        notes: next.notes,
      }).then((res) => {
        if (!res.ok || !res.data) {
          if (identity === currentAccountSession().identity) {
            void invalidateAccountQueries(['learning', 'tech-prep']);
          }
          return;
        }
        const savedSkill = res.data.skill;
        setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
          const base = prev ?? EMPTY_SERVER_PAYLOAD;
          const others = base.skills.filter((s) => s.skillId !== skillId);
          return { ...base, skills: [savedSkill, ...others] };
        });
      });
    },
    [canSyncCloud, skillStateById, updateLocal],
  );

  const toggleQuestionPracticed = useCallback(
    (skillId: string, questionId: string) => {
      const existing = skillStateById.get(skillId);
      const current = existing?.practicedQuestionIds ?? [];
      const already = current.includes(questionId);
      const nextPracticed = !already;
      const nextIds = nextPracticed
        ? [...current, questionId]
        : current.filter((id) => id !== questionId);
      const nextSkill: TechPrepSkillState = {
        skillId,
        mastery:
          nextPracticed && (!existing || existing.mastery === 'not_started')
            ? 'studying'
            : (existing?.mastery ?? 'not_started'),
        starred: existing?.starred ?? false,
        flashcardsReviewed: existing?.flashcardsReviewed ?? 0,
        incidentsSolved: existing?.incidentsSolved ?? 0,
        practicedQuestionIds: nextIds,
        notes: existing?.notes ?? '',
        updatedAt: new Date().toISOString(),
      };
      if (!canSyncCloud) {
        updateLocal((prev) => ({
          ...prev,
          skills: { ...prev.skills, [skillId]: nextSkill },
        }));
        return;
      }
      const identity = currentAccountSession().identity;
      const q = techPrepStateQuery();
      void cancelAccountQuery(identity, q);
      setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
        const base = prev ?? EMPTY_SERVER_PAYLOAD;
        const others = base.skills.filter((s) => s.skillId !== skillId);
        return { ...base, skills: [nextSkill, ...others] };
      });
      void toggleTechPrepQuestion({ skillId, questionId, practiced: nextPracticed }).then((res) => {
        if (!res.ok || !res.data) {
          if (identity === currentAccountSession().identity) {
            void invalidateAccountQueries(['learning', 'tech-prep']);
          }
          return;
        }
        const savedSkill = res.data.skill;
        setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
          const base = prev ?? EMPTY_SERVER_PAYLOAD;
          const others = base.skills.filter((s) => s.skillId !== skillId);
          return { ...base, skills: [savedSkill, ...others] };
        });
      });
    },
    [canSyncCloud, skillStateById, updateLocal],
  );

  const setCategoryOrder = useCallback(
    (nextOrder: string[]) => {
      persistProfile(nextOrder, [...studyPackItems]);
    },
    [persistProfile, studyPackItems],
  );

  const setSkillMastery = useCallback(
    (skillId: string, mastery: TechPrepMastery) => {
      persistSkill(skillId, { mastery });
    },
    [persistSkill],
  );

  const toggleSkillStar = useCallback(
    (skillId: string) => {
      const currentlyStarred = skillStateById.get(skillId)?.starred ?? false;
      persistSkill(skillId, { starred: !currentlyStarred });
    },
    [persistSkill, skillStateById],
  );

  const saveSkillNotes = useCallback(
    (skillId: string, notes: string) => {
      persistSkill(skillId, { notes });
    },
    [persistSkill],
  );

  const toggleStudyPackItem = useCallback(
    (item: TechStudyPackItem): boolean => {
      const exists = studyPackItems.some((existing) => existing.id === item.id);
      const next = exists
        ? studyPackItems.filter((existing) => existing.id !== item.id)
        : [...studyPackItems, item];
      persistProfile([...categoryOrder], next);
      return !exists;
    },
    [categoryOrder, persistProfile, studyPackItems],
  );

  const removeStudyPackItem = useCallback(
    (itemId: string) => {
      const next = studyPackItems.filter((item) => item.id !== itemId);
      persistProfile([...categoryOrder], next);
    },
    [categoryOrder, persistProfile, studyPackItems],
  );

  const clearStudyPack = useCallback(() => {
    persistProfile([...categoryOrder], []);
  }, [categoryOrder, persistProfile]);

  const logDrillAttempt = useCallback(
    (input: RecordTechPrepAttemptInput) => {
      const pct = input.total > 0 ? Math.round((input.score * 100) / input.total) : 0;
      const now = new Date().toISOString();
      const computeNextSkill = (prevSkill: TechPrepSkillState | undefined): TechPrepSkillState => ({
        skillId: input.skillId,
        mastery:
          prevSkill?.mastery === 'mastered'
            ? 'mastered'
            : pct >= 85 && input.mode === 'quiz'
              ? 'mastered'
              : 'studying',
        starred: prevSkill?.starred ?? false,
        flashcardsReviewed:
          (prevSkill?.flashcardsReviewed ?? 0) + (input.mode === 'flashcard' ? input.total : 0),
        incidentsSolved:
          (prevSkill?.incidentsSolved ?? 0) + (input.mode === 'incident' ? input.score : 0),
        practicedQuestionIds: prevSkill?.practicedQuestionIds ?? [],
        notes: prevSkill?.notes ?? '',
        updatedAt: now,
      });

      if (!canSyncCloud) {
        updateLocal((prev) => {
          const prevStats = prev.statsBySkill[input.skillId];
          const nextStats: TechPrepSkillStats = {
            skillId: input.skillId,
            attemptCount: (prevStats?.attemptCount ?? 0) + 1,
            bestScorePct: Math.max(prevStats?.bestScorePct ?? 0, pct),
            latestScorePct: pct,
            lastAttemptAt: now,
          };
          return {
            ...prev,
            skills: {
              ...prev.skills,
              [input.skillId]: computeNextSkill(prev.skills[input.skillId]),
            },
            statsBySkill: { ...prev.statsBySkill, [input.skillId]: nextStats },
          };
        });
        return;
      }

      if ((input.mode === 'timed_drill' || input.mode === 'incident') && !canProDrills) return;
      const identity = currentAccountSession().identity;
      const q = techPrepStateQuery();
      void cancelAccountQuery(identity, q);
      setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
        const base = prev ?? EMPTY_SERVER_PAYLOAD;
        const prevStats = base.statsBySkill[input.skillId];
        const optimisticStats: TechPrepSkillStats = {
          skillId: input.skillId,
          attemptCount: (prevStats?.attemptCount ?? 0) + 1,
          bestScorePct: Math.max(prevStats?.bestScorePct ?? 0, pct),
          latestScorePct: pct,
          lastAttemptAt: now,
        };
        const prevSkill = base.skills.find((s) => s.skillId === input.skillId);
        const others = base.skills.filter((s) => s.skillId !== input.skillId);
        return {
          ...base,
          skills: [computeNextSkill(prevSkill), ...others],
          statsBySkill: { ...base.statsBySkill, [input.skillId]: optimisticStats },
        };
      });
      void recordTechPrepAttempt(input).then((res) => {
        if (!res.ok || !res.data) {
          if (identity === currentAccountSession().identity) {
            void invalidateAccountQueries(['learning', 'tech-prep']);
          }
          return;
        }
        const { attempt, stats, skill: savedSkill } = res.data;
        setAccountQueryData<TechPrepStatePayload>(identity, q, (prev) => {
          const base = prev ?? EMPTY_SERVER_PAYLOAD;
          const nextSkills = savedSkill
            ? [savedSkill, ...base.skills.filter((s) => s.skillId !== input.skillId)]
            : base.skills;
          return {
            ...base,
            skills: nextSkills,
            recentAttempts: [attempt, ...base.recentAttempts].slice(0, 200),
            statsBySkill: { ...base.statsBySkill, [input.skillId]: stats },
          };
        });
      });
    },
    [canProDrills, canSyncCloud, updateLocal],
  );

  return {
    viewerScope,
    categoryOrder,
    studyPackItems,
    skillStateById,
    statsBySkill,
    signedIn,
    canSyncCloud,
    canProDrills,
    canPrintPack,
    setCategoryOrder,
    setSkillMastery,
    toggleSkillStar,
    saveSkillNotes,
    practicedQuestionIds,
    isQuestionPracticed,
    toggleQuestionPracticed,
    toggleStudyPackItem,
    removeStudyPackItem,
    clearStudyPack,
    logDrillAttempt,
  };
}
