import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  recordTechPrepAttempt,
  saveTechPrepProfile,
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
  coalesceAccountTask,
  invalidateAccountQueries,
  readAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { COMPANY_LOOPS, PRINTABLE_PACKS, usePremiumFeature } from '../premium/premiumFeatures';
import {
  createSaveQueue,
  useAccountSave,
  type AccountSaveStatus,
  type SaveQueue,
} from './accountSaveMode';
import {
  claimGuestTechPrepCopy,
  copyFromServer,
  hasProfileWork,
  mergeTechPrepProfile,
  mergeTechPrepSkill,
  readTechPrepCopy,
  sameTechPrepProfile,
  sameTechPrepSkill,
  techPrepCopyKey,
  writeTechPrepCopy,
  type TechPrepDeviceCopy,
} from './techPrepDeviceCopy';
import {
  patchSavedState,
  putSkill,
  sendSkill,
  skillWith,
  withSkill,
  type SkillPatch,
} from './techPrepSavedState';
import { useViewerCopy } from './useViewerCopy';

export interface TechPrepController {
  readonly viewerScope: string;
  readonly categoryOrder: readonly string[];
  readonly studyPackItems: readonly TechStudyPackItem[];
  readonly skillStateById: ReadonlyMap<string, TechPrepSkillState>;
  readonly statsBySkill: Readonly<Record<string, TechPrepSkillStats>>;
  readonly signedIn: boolean;
  /** Work reaches the account: its saved state is loaded and nothing is left unsent. */
  readonly canSyncCloud: boolean;
  readonly canProDrills: boolean;
  /** Known to be withheld. Neither this nor `canProDrills` while the plan is unknown. */
  readonly proDrillsLocked: boolean;
  /** The plan read failed, so the drill gates have no answer until `recheckPlan`. */
  readonly planCheckFailed: boolean;
  readonly recheckPlan: () => Promise<unknown>;
  readonly canPrintPack: boolean;
  readonly printPackLocked: boolean;
  readonly saveStatus: AccountSaveStatus;
  /** This account keeps learning on the device by choice, not for lack of a plan. */
  readonly deviceOnly: boolean;
  /** Re-reads the plan or the saved state, then sends what is still on this device. */
  readonly retrySave: () => Promise<void>;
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

const PROFILE = ':profile';

const COPY_STORE = { key: techPrepCopyKey, read: readTechPrepCopy, write: writeTechPrepCopy };

/**
 * Manages Tech Hub mastery, bookmarks, custom category ordering, quiz stats,
 * and the cross-topic Study Pack cart.
 *
 * Guests, Free learners and anyone who keeps learning on the device work on
 * this browser's copy. Learners who save to their account work on the account's
 * state once it has loaded. Until then, and whenever a save fails, edits wait
 * in the device copy; it is merged up as soon as the account's state is known,
 * and each part leaves the device only after its own save succeeded.
 */
export function useTechPrepController(): TechPrepController {
  const account = useAccountSave();
  const { mode, accountId, signedIn, viewerKey, viewerScope, sessionReady, canAdopt, recheckPlan } =
    account;
  const drillsGate = usePremiumFeature(COMPANY_LOOPS);
  const printGate = usePremiumFeature(PRINTABLE_PACKS);
  const canProDrills = signedIn && drillsGate.allowed;
  const proDrillsLocked = !canProDrills && drillsGate.resolved && !account.planUnresolved;
  const canPrintPack = printGate.allowed;
  const printPackLocked = !canPrintPack && printGate.resolved && !account.planUnresolved;

  const savesToAccount = mode === 'account';
  const query = useMemo(() => (savesToAccount ? techPrepStateQuery() : null), [savesToAccount]);
  const { data: serverState, isError, refetch } = useAccountQuery(query);
  const ready = savesToAccount && sessionReady && serverState !== undefined;

  const { local, updateLocal, refreshLocal, syncRequest, requestSync } = useViewerCopy(
    viewerKey,
    COPY_STORE,
  );

  const [unsent, setUnsent] = useState<{ viewerScope: string; kind: 'unsent' | 'overflow' } | null>(
    null,
  );
  const queueRef = useRef<SaveQueue | null>(null);
  queueRef.current ??= createSaveQueue();
  const queue = queueRef.current;

  const uploadDeviceCopy = useCallback(async () => {
    const identity = currentAccountSession().identity;
    const departed = () => identity !== currentAccountSession().identity;
    const left: { kind: 'unsent' | 'overflow' | null } = { kind: null };

    const profileDone = await queue.run(PROFILE, async () => {
      const device = readTechPrepCopy(viewerKey).profile;
      const saved = readAccountQueryData(techPrepStateQuery())?.profile;
      if (departed() || !saved || !hasProfileWork(device)) return;
      const { profile, leftover } = mergeTechPrepProfile(saved, device);
      const newest = queue.watch(PROFILE);
      if (!sameTechPrepProfile(saved, profile)) {
        const res = await saveTechPrepProfile({
          categoryOrder: profile.categoryOrder,
          studyPackItems: profile.studyPackItems,
        });
        if (departed()) return;
        if (!res.ok || !res.data) {
          left.kind = 'unsent';
          return;
        }
        const next = res.data.profile;
        if (newest()) patchSavedState(identity, (state) => ({ ...state, profile: next }));
      }
      updateLocal((copy) =>
        JSON.stringify(copy.profile) === JSON.stringify(device)
          ? { ...copy, profile: leftover }
          : copy,
      );
    });
    if (!profileDone) left.kind = 'unsent';

    for (const skillId of Object.keys(readTechPrepCopy(viewerKey).skills)) {
      if (departed()) return;
      const done = await queue.run(skillId, async () => {
        const device = readTechPrepCopy(viewerKey).skills[skillId];
        const state = readAccountQueryData(techPrepStateQuery());
        if (departed() || !state || !device) return;
        const saved = state.skills.find((row) => row.skillId === skillId);
        const { skill, leftover } = mergeTechPrepSkill(saved, device);
        const newest = queue.watch(skillId);
        if (!sameTechPrepSkill(saved, skill)) {
          const res = await sendSkill(skill);
          if (departed()) return;
          if (!res.ok || !res.data) {
            left.kind = 'unsent';
            return;
          }
          const next = res.data.skill;
          if (newest()) patchSavedState(identity, (current) => withSkill(current, next));
        }
        if (leftover) left.kind ??= 'overflow';
        updateLocal((copy) =>
          JSON.stringify(copy.skills[skillId]) === JSON.stringify(device)
            ? putSkill(copy, skillId, leftover)
            : copy,
        );
      });
      if (!done) left.kind = 'unsent';
    }
    if (departed()) return;
    setUnsent(left.kind ? { viewerScope, kind: left.kind } : null);
  }, [queue, updateLocal, viewerKey, viewerScope]);

  useEffect(() => {
    if (!accountId || !canAdopt || (mode !== 'device' && mode !== 'account')) return;
    if (claimGuestTechPrepCopy(viewerKey)) refreshLocal();
    if (!ready) return;
    coalesceAccountTask(accountId, ['learning', 'tech-prep-upload'], uploadDeviceCopy, () => {
      refreshLocal();
      requestSync();
    });
  }, [
    accountId,
    canAdopt,
    mode,
    ready,
    refreshLocal,
    requestSync,
    syncRequest,
    uploadDeviceCopy,
    viewerKey,
  ]);

  // Leaving the account plan stops the server from returning the saved state,
  // so what it returned earlier in this session stays usable on the device.
  const lastSaved = useRef<{ viewerKey: string; state: TechPrepStatePayload } | null>(null);
  useEffect(() => {
    if (ready && serverState) {
      lastSaved.current = { viewerKey, state: serverState };
      return;
    }
    const last = lastSaved.current;
    if (last && last.viewerKey !== viewerKey) lastSaved.current = null;
    else if (last && mode === 'device') {
      lastSaved.current = null;
      updateLocal((copy) => copyFromServer(last.state, copy));
    }
  }, [mode, ready, serverState, updateLocal, viewerKey]);

  // Work still on the device shows over the loaded state until it is merged.
  const saved = ready ? serverState : undefined;
  const { categoryOrder, studyPackItems } = useMemo(
    () => (saved ? mergeTechPrepProfile(saved.profile, local.profile).profile : local.profile),
    [saved, local.profile],
  );

  const skillStateById = useMemo(() => {
    const map = new Map<string, TechPrepSkillState>();
    for (const row of saved?.skills ?? []) map.set(row.skillId, row);
    for (const [id, row] of Object.entries(local.skills)) {
      map.set(id, mergeTechPrepSkill(map.get(id), row).skill);
    }
    return map;
  }, [saved, local.skills]);

  const statsBySkill = useMemo(
    () => (saved ? { ...local.statsBySkill, ...saved.statsBySkill } : local.statsBySkill),
    [saved, local.statsBySkill],
  );

  const reportUnsent = useCallback(() => {
    setUnsent({ viewerScope, kind: 'unsent' });
    void invalidateAccountQueries(['learning', 'tech-prep']);
  }, [viewerScope]);

  const persistProfile = useCallback(
    (nextOrder: string[], nextPack: TechStudyPackItem[]) => {
      const next: TechPrepProfile = {
        categoryOrder: nextOrder,
        studyPackItems: nextPack,
        updatedAt: new Date().toISOString(),
      };
      if (!ready) {
        updateLocal((copy) => ({ ...copy, profile: next }));
        return;
      }
      const identity = currentAccountSession().identity;
      const before = readAccountQueryData(techPrepStateQuery())?.profile;
      const newest = queue.supersede(PROFILE);
      void cancelAccountQuery(identity, techPrepStateQuery());
      patchSavedState(identity, (state) => ({
        ...state,
        profile: { ...state.profile, categoryOrder: nextOrder, studyPackItems: nextPack },
      }));
      void queue.run(PROFILE, async () => {
        if (identity !== currentAccountSession().identity) return;
        const res = await saveTechPrepProfile({
          categoryOrder: nextOrder,
          studyPackItems: nextPack,
        });
        if (identity !== currentAccountSession().identity) return;
        if (!res.ok || !res.data) {
          if (newest()) updateLocal((copy) => ({ ...copy, profile: next }));
          reportUnsent();
          return;
        }
        const profile = res.data.profile;
        if (newest()) patchSavedState(identity, (state) => ({ ...state, profile }));
        updateLocal((copy) => ({
          ...copy,
          profile: before ? mergeTechPrepProfile(before, copy.profile).leftover : copy.profile,
        }));
      });
    },
    [queue, ready, reportUnsent, updateLocal],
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

  const commitSkill = useCallback(
    (
      next: TechPrepSkillState,
      send: () => ReturnType<typeof sendSkill>,
      afterSave: (
        copy: TechPrepDeviceCopy,
        before: TechPrepSkillState | undefined,
      ) => TechPrepDeviceCopy,
    ) => {
      const { skillId } = next;
      if (!ready) {
        updateLocal((copy) => putSkill(copy, skillId, next));
        return;
      }
      const identity = currentAccountSession().identity;
      const before = readAccountQueryData(techPrepStateQuery())?.skills.find(
        (row) => row.skillId === skillId,
      );
      const newest = queue.supersede(skillId);
      void cancelAccountQuery(identity, techPrepStateQuery());
      patchSavedState(identity, (state) => withSkill(state, next));
      void queue.run(skillId, async () => {
        if (identity !== currentAccountSession().identity) return;
        const res = await send();
        if (identity !== currentAccountSession().identity) return;
        if (!res.ok || !res.data) {
          if (newest()) updateLocal((copy) => putSkill(copy, skillId, next));
          reportUnsent();
          return;
        }
        const skill = res.data.skill;
        if (newest()) patchSavedState(identity, (state) => withSkill(state, skill));
        updateLocal((copy) => (copy.skills[skillId] ? afterSave(copy, before) : copy));
      });
    },
    [queue, ready, reportUnsent, updateLocal],
  );

  const persistSkill = useCallback(
    (skillId: string, patch: SkillPatch) => {
      const next = skillWith(skillId, skillStateById.get(skillId), patch);
      // The save carried the merged row, so only what never fitted stays here.
      commitSkill(
        next,
        () => sendSkill(next),
        (copy, before) => {
          const row = copy.skills[skillId];
          return row
            ? putSkill(copy, skillId, mergeTechPrepSkill(before ?? next, row).leftover)
            : copy;
        },
      );
    },
    [commitSkill, skillStateById],
  );

  const toggleQuestionPracticed = useCallback(
    (skillId: string, questionId: string) => {
      const existing = skillStateById.get(skillId);
      const current = existing?.practicedQuestionIds ?? [];
      const practiced = !current.includes(questionId);
      const toggle = (ids: string[]) =>
        practiced
          ? [...new Set([...ids, questionId])]
          : ids.filter((candidate) => candidate !== questionId);
      const next = skillWith(skillId, existing, {
        practicedQuestionIds: toggle(current),
        ...(practiced && (!existing || existing.mastery === 'not_started')
          ? { mastery: 'studying' as const }
          : {}),
      });
      // This route saves the one question, so other unsent work stays here.
      commitSkill(
        next,
        () => toggleTechPrepQuestion({ skillId, questionId, practiced }),
        (copy) => {
          const row = copy.skills[skillId];
          return row
            ? putSkill(copy, skillId, {
                ...row,
                practicedQuestionIds: toggle(row.practicedQuestionIds ?? []),
              })
            : copy;
        },
      );
    },
    [commitSkill, skillStateById],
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
      const existing = skillStateById.get(input.skillId);
      const nextSkill = skillWith(input.skillId, existing, {
        mastery:
          existing?.mastery === 'mastered' || (pct >= 85 && input.mode === 'quiz')
            ? 'mastered'
            : 'studying',
        flashcardsReviewed:
          (existing?.flashcardsReviewed ?? 0) + (input.mode === 'flashcard' ? input.total : 0),
        incidentsSolved:
          (existing?.incidentsSolved ?? 0) + (input.mode === 'incident' ? input.score : 0),
      });
      const withAttempt = (stats: TechPrepSkillStats | undefined): TechPrepSkillStats => ({
        skillId: input.skillId,
        attemptCount: (stats?.attemptCount ?? 0) + 1,
        bestScorePct: Math.max(stats?.bestScorePct ?? 0, pct),
        latestScorePct: pct,
        lastAttemptAt: nextSkill.updatedAt,
      });
      const keepOnDevice = () =>
        updateLocal((copy) => ({
          ...putSkill(copy, input.skillId, nextSkill),
          statsBySkill: {
            ...copy.statsBySkill,
            [input.skillId]: withAttempt(copy.statsBySkill[input.skillId]),
          },
        }));

      if (!savesToAccount || !sessionReady) {
        keepOnDevice();
        return;
      }
      if ((input.mode === 'timed_drill' || input.mode === 'incident') && proDrillsLocked) return;

      // An attempt only adds to the account, so it is safe before the saved state loads.
      const identity = currentAccountSession().identity;
      const newest = queue.supersede(input.skillId);
      if (ready) void cancelAccountQuery(identity, techPrepStateQuery());
      patchSavedState(identity, (state) => ({
        ...withSkill(state, nextSkill),
        statsBySkill: {
          ...state.statsBySkill,
          [input.skillId]: withAttempt(state.statsBySkill[input.skillId]),
        },
      }));
      void queue.run(input.skillId, async () => {
        if (identity !== currentAccountSession().identity) return;
        const res = await recordTechPrepAttempt(input);
        if (identity !== currentAccountSession().identity) return;
        if (!res.ok || !res.data) {
          if (newest()) keepOnDevice();
          reportUnsent();
          return;
        }
        const { attempt, stats, skill } = res.data;
        patchSavedState(identity, (state) => ({
          ...(skill && newest() ? withSkill(state, skill) : state),
          recentAttempts: [attempt, ...state.recentAttempts].slice(0, 200),
          statsBySkill: { ...state.statsBySkill, [input.skillId]: stats },
        }));
        if (readAccountQueryData(techPrepStateQuery()) === undefined) {
          void invalidateAccountQueries(['learning', 'tech-prep']);
        }
      });
    },
    [
      proDrillsLocked,
      queue,
      ready,
      reportUnsent,
      savesToAccount,
      sessionReady,
      skillStateById,
      updateLocal,
    ],
  );

  const retrySave = useCallback(async () => {
    if (mode !== 'account') {
      await recheckPlan();
      return;
    }
    const result = await refetch();
    if (result.isSuccess) requestSync();
  }, [mode, recheckPlan, refetch, requestSync]);

  let saveStatus: AccountSaveStatus = 'device';
  if (mode === 'checking') saveStatus = 'loading';
  else if (mode === 'unconfirmed') saveStatus = 'unconfirmed';
  else if (savesToAccount && !ready) saveStatus = isError ? 'error' : 'loading';
  else if (savesToAccount) {
    const waiting = hasProfileWork(local.profile) || Object.keys(local.skills).length > 0;
    saveStatus = unsent?.viewerScope === viewerScope ? unsent.kind : waiting ? 'loading' : 'saved';
  }

  return {
    viewerScope,
    categoryOrder,
    studyPackItems,
    skillStateById,
    statsBySkill,
    signedIn,
    canSyncCloud: saveStatus === 'saved',
    canProDrills,
    proDrillsLocked,
    planCheckFailed: account.planUnresolved && !account.planPending,
    recheckPlan,
    canPrintPack,
    printPackLocked,
    saveStatus,
    deviceOnly: account.deviceOnly,
    retrySave,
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
