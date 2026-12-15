import { useCallback, useMemo, useState } from 'react';
import { useEntitlements } from '@/hooks/useEntitlements';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { currentAccountSession } from '@/lib/session/accountSession';
import { useAuthOptional } from '@/platform/session/authContext';
import { accountStandingKey } from '@/platform/session/accountStanding';
import {
  saveCompanyLoopProgress,
  type CompanyInterviewPlaybook,
  type CompanyLoopLevel,
  type CompanyLoopProgress,
  type CompanyLoopsPayload,
} from '@/platform/api/companyLoopsApi';
import { companyLoopsQuery } from '@/platform/api/queries/companyLoopsQueries';
import {
  cancelAccountQuery,
  invalidateAccountQueries,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';

type LocalLoopMap = Record<string, CompanyLoopProgress>;

function localStorageKey(viewerKey: string): string {
  return `linear-pad:company-loops:v1:${viewerKey}`;
}

function readLocalLoops(viewerKey: string): LocalLoopMap {
  try {
    const raw = safeLocalStorage()?.getItem(localStorageKey(viewerKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LocalLoopMap | null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalLoops(viewerKey: string, map: LocalLoopMap): void {
  try {
    safeLocalStorage()?.setItem(localStorageKey(viewerKey), JSON.stringify(map));
  } catch {
    // Ignore blocked storage; in-memory state still updates.
  }
}

export interface CompanyLoopsController {
  readonly viewerScope: string;
  readonly playbooks: readonly CompanyInterviewPlaybook[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly refetch: () => void;
  readonly hasProLoops: boolean;
  readonly canSyncCloud: boolean;
  readonly signedIn: boolean;
  readonly progressFor: (companyId: string) => CompanyLoopProgress | undefined;
  readonly setTargetLevel: (companyId: string, level: CompanyLoopLevel) => void;
  readonly toggleRoundCompleted: (
    companyId: string,
    roundId: string,
    activeLevel: CompanyLoopLevel,
  ) => void;
  readonly saveNotes: (companyId: string, notes: string, activeLevel: CompanyLoopLevel) => void;
}

export function useCompanyLoopsController(options?: { enabled?: boolean }): CompanyLoopsController {
  const enabled = options?.enabled ?? true;
  const auth = useAuthOptional();
  const { can } = useEntitlements();

  const accountId =
    auth && !auth.isAnonymous ? (auth.profile?.id ?? auth.userId ?? null) : null;
  const signedIn = Boolean(accountId);
  const viewerKey = accountId ? `account:${accountId}` : 'guest';
  const viewerScope = `${viewerKey}:${auth?.identityEpoch ?? 0}`;
  const standingKey = accountStandingKey(auth?.profile ?? null);
  const canSyncCloud = signedIn && can('personalization');

  const query = useMemo(
    () => (enabled ? companyLoopsQuery(standingKey) : null),
    [enabled, standingKey],
  );
  const { data, isLoading, isError, refetch } = useAccountQuery(query);

  const [localState, setLocalState] = useState<{ viewerKey: string; map: LocalLoopMap }>(() => ({
    viewerKey,
    map: readLocalLoops(viewerKey),
  }));
  const localMap =
    localState.viewerKey === viewerKey ? localState.map : readLocalLoops(viewerKey);

  // Authoritative server entitlement wins once the payload has loaded.
  const hasProLoops =
    data !== undefined ? data.hasProLoops : Boolean(signedIn && can('premium_content'));

  const progressFor = useCallback(
    (companyId: string): CompanyLoopProgress | undefined => {
      if (canSyncCloud) {
        return data?.progress?.[companyId];
      }
      return localMap[companyId];
    },
    [canSyncCloud, data, localMap],
  );

  const unlockedRoundIdsFor = useCallback(
    (companyId: string): Set<string> | null => {
      const pb = data?.playbooks.find((item) => item.companyId === companyId);
      if (!pb) return null;
      const set = new Set<string>();
      for (const r of pb.rounds) {
        if (!r.locked) set.add(r.id);
      }
      return set;
    },
    [data],
  );

  const persistProgress = useCallback(
    (companyId: string, rawNext: CompanyLoopProgress) => {
      const allowedRounds = unlockedRoundIdsFor(companyId);
      const next: CompanyLoopProgress = {
        ...rawNext,
        targetLevel: !hasProLoops ? 'junior' : rawNext.targetLevel,
        completedRoundIds: allowedRounds
          ? rawNext.completedRoundIds.filter((id) => allowedRounds.has(id))
          : rawNext.completedRoundIds,
      };

      if (!canSyncCloud) {
        setLocalState((prev) => {
          const base = prev.viewerKey === viewerKey ? prev.map : readLocalLoops(viewerKey);
          const updated = { ...base, [companyId]: next };
          writeLocalLoops(viewerKey, updated);
          return { viewerKey, map: updated };
        });
        return;
      }

      const identity = currentAccountSession().identity;
      const writeQuery = query ?? companyLoopsQuery(standingKey);
      const fallbackPlaybooks = data?.playbooks ?? [];
      void cancelAccountQuery(identity, writeQuery);
      setAccountQueryData<CompanyLoopsPayload>(identity, writeQuery, (prev) => {
        const base: CompanyLoopsPayload = prev ?? {
          playbooks: fallbackPlaybooks,
          progress: {},
          hasProLoops,
        };
        return { ...base, progress: { ...base.progress, [companyId]: next } };
      });
      void saveCompanyLoopProgress(companyId, {
        targetLevel: next.targetLevel,
        completedRoundIds: next.completedRoundIds,
        notes: next.notes,
      }).then((res) => {
        if (!res.ok || !res.data) {
          if (identity === currentAccountSession().identity) {
            void invalidateAccountQueries(['learning', 'company-loops']);
          }
          return;
        }
        const saved = res.data.progress;
        setAccountQueryData<CompanyLoopsPayload>(identity, writeQuery, (prev) => {
          const base: CompanyLoopsPayload = prev ?? {
            playbooks: fallbackPlaybooks,
            progress: {},
            hasProLoops,
          };
          return { ...base, progress: { ...base.progress, [companyId]: saved } };
        });
      });
    },
    [canSyncCloud, data, hasProLoops, query, standingKey, unlockedRoundIdsFor, viewerKey],
  );

  const setTargetLevel = useCallback(
    (companyId: string, level: CompanyLoopLevel) => {
      if ((level === 'mid' || level === 'senior') && !hasProLoops) return;
      const existing = progressFor(companyId);
      persistProgress(companyId, {
        companyId,
        targetLevel: level,
        completedRoundIds: existing?.completedRoundIds ?? [],
        notes: existing?.notes ?? '',
        updatedAt: new Date().toISOString(),
      });
    },
    [hasProLoops, persistProgress, progressFor],
  );

  const toggleRoundCompleted = useCallback(
    (companyId: string, roundId: string, activeLevel: CompanyLoopLevel) => {
      if ((activeLevel === 'mid' || activeLevel === 'senior') && !hasProLoops) return;
      const existing = progressFor(companyId);
      const current = existing?.completedRoundIds ?? [];
      const nextIds = current.includes(roundId)
        ? current.filter((id) => id !== roundId)
        : [...current, roundId];
      persistProgress(companyId, {
        companyId,
        targetLevel: hasProLoops ? activeLevel : 'junior',
        completedRoundIds: nextIds,
        notes: existing?.notes ?? '',
        updatedAt: new Date().toISOString(),
      });
    },
    [hasProLoops, persistProgress, progressFor],
  );

  const saveNotes = useCallback(
    (companyId: string, notes: string, activeLevel: CompanyLoopLevel) => {
      const existing = progressFor(companyId);
      persistProgress(companyId, {
        companyId,
        targetLevel: hasProLoops ? (existing?.targetLevel ?? activeLevel) : 'junior',
        completedRoundIds: existing?.completedRoundIds ?? [],
        notes,
        updatedAt: new Date().toISOString(),
      });
    },
    [hasProLoops, persistProgress, progressFor],
  );

  return {
    viewerScope,
    playbooks: data?.playbooks ?? [],
    loading: isLoading,
    error: isError,
    refetch: () => void refetch(),
    hasProLoops,
    canSyncCloud,
    signedIn,
    progressFor,
    setTargetLevel,
    toggleRoundCompleted,
    saveNotes,
  };
}
