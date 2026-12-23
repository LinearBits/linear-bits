import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  getInterviewSession,
  type InterviewQuestion,
  type InterviewSession,
  type Recommendation,
  type RubricCriterion,
  type UpdateInterviewPatch,
} from '@/platform/api/interviewApi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import type { InterviewBrief, InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import type { InterviewSettings } from '@/lib/session';
import {
  getRecording,
  hydrateTimeline,
  serializeTimeline,
  subscribeTimeline,
  type TimelineEvent,
} from './sessionTimeline';
import {
  markStudioSaveError,
  patchStudioLaunchConfig,
  publishStudioRubric,
  resetStudioSaveState,
  scopeStudioLaunchConfig,
  setActiveCue,
  setDebriefMode,
  useStudioField,
} from './studioStore';
import {
  clearDebriefSession,
  retainDebriefSession,
  useDebriefSessionId,
} from '@/store/interview/debriefSession';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { takeStudioSessionSeed } from './studioSessionSeed';
import { hasPatchFields } from './drainSafePatch';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import { noteInterviewVersion } from '@/platform/api/interviewVersions';
import {
  EMPTY_SESSION_DOC,
  rebaseSessionEdits,
  sessionDocOf,
  type SessionDoc,
} from './logic/sessionMerge';
import {
  StudioSaveStatusContext,
  StudioSessionActionsContext,
  StudioSessionContext,
  StudioSessionDataContext,
  StudioSessionMetaContext,
  type StudioSaveStatus,
  type StudioSessionActions,
  type StudioSessionData,
  type StudioSessionHydrate,
  type StudioSessionMeta,
} from './studioSessionContext';
import {
  PATCH_MAX_WAIT_MS,
  PROMPT_TIMELINE_KINDS,
  PROMPT_TIMELINE_SAVE_MS,
  TIMELINE_SAVE_MS,
  executeStudioSessionFlush,
  persistLeftEdits,
} from './studioSessionPersistence';

export {
  useHasStudioSessionProvider,
  useStudioSaveStatus,
  useStudioSession,
  useStudioSessionActions,
  useStudioSessionData,
  useStudioSessionMeta,
  type StudioSaveStatus,
  type StudioSessionActions,
  type StudioSessionData,
  type StudioSessionHydrate,
  type StudioSessionMeta,
} from './studioSessionContext';

/**
 * Single hydrate source for host interview widgets — kills N× getInterviewSession races.
 */
export function StudioSessionProvider({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const launchConfig = useStudioField('launchConfig');
  const launchRoom = useStudioField('launchRoom');
  const debriefMode = useStudioField('debriefMode');
  const room = collab.room ?? null;
  const scopedLaunchConfig =
    launchConfig && (!launchRoom || launchRoom === room) ? launchConfig : null;
  const studyBoard = collab.session.boardPurpose === 'study';
  const liveSessionId = studyBoard ? null : (collab.session.sessionId ?? null);
  const retainedSessionId = useDebriefSessionId();
  const debriefActive =
    !studyBoard && debriefMode && !collab.isCollaborating && retainedSessionId != null;
  const sessionId = liveSessionId ?? (debriefActive ? retainedSessionId : null);
  const canPersist = collab.isHost || debriefActive;
  const [loading, setLoading] = useState(false);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveStatus, setSaveStatus] = useState<StudioSaveStatus>('idle');
  useEffect(() => {
    setSaveStatus('idle');
  }, [sessionId]);
  const [brief, setBrief] = useState<Partial<InterviewBrief> | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [notes, setNotes] = useState('');
  const [rubric, setRubric] = useState<RubricCriterion[]>([]);
  useEffect(() => {
    publishStudioRubric(rubric, runtime);
  }, [rubric, runtime]);
  useEffect(() => () => publishStudioRubric(null, runtime), [runtime]);
  const [recommendation, setRecommendation] = useState<Recommendation>('');
  const [canvas, setCanvas] = useState<unknown>(null);
  const [guestLinkEnabled, setGuestLinkEnabled] = useState(true);
  const [status, setStatus] = useState<'active' | 'ended'>('active');
  const [settings, setSettings] = useState<InterviewSettings | null>(null);
  const persistTimer = useRef<number | null>(null);
  const persistDueAt = useRef(0);
  const burstStartedAt = useRef<number | null>(null);
  const pending = useRef<UpdateInterviewPatch>({});
  const flushRef = useRef<(opts?: { keepalive?: boolean }) => void>(() => {});
  const liveSessionIdRef = useRef(sessionId);
  liveSessionIdRef.current = sessionId;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const hydrated = sessionId == null || hydratedId === sessionId;
  const hydratedRef = useRef(hydrated);
  hydratedRef.current = hydrated;
  const hydratedIdRef = useRef(hydratedId);
  hydratedIdRef.current = hydratedId;
  const readGeneration = useRef(0);
  const applyingRead = useRef(false);
  const baseRef = useRef<SessionDoc>(EMPTY_SESSION_DOC);
  const conflictRebases = useRef(0);
  const inFlightRef = useRef<object | null>(null);
  const deferredFlush = useRef(false);
  const drainHeld = useRef<UpdateInterviewPatch>({});
  const drainHeldTimer = useRef<number | null>(null);
  const clearDrainHeld = useCallback(() => {
    if (drainHeldTimer.current != null) window.clearTimeout(drainHeldTimer.current);
    drainHeldTimer.current = null;
    drainHeld.current = {};
  }, []);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setPersistTimer = useCallback((delayMs: number) => {
    if (persistTimer.current != null) window.clearTimeout(persistTimer.current);
    persistDueAt.current = Date.now() + delayMs;
    persistTimer.current = window.setTimeout(() => flushRef.current(), delayMs);
  }, []);
  const armPersistBy = useCallback(
    (delayMs: number) => {
      if (persistTimer.current != null && persistDueAt.current <= Date.now() + delayMs) return;
      setPersistTimer(delayMs);
    },
    [setPersistTimer],
  );

  const applySession = useCallback(
    (s: InterviewSession) => {
      applyingRead.current = true;
      setBrief(s.brief && typeof s.brief === 'object' ? s.brief : null);
      setQuestions(Array.isArray(s.questions) ? s.questions : []);
      notesRef.current = s.notes ?? '';
      setNotes(s.notes ?? '');
      setRubric(Array.isArray(s.rubric) ? s.rubric : []);
      setRecommendation(s.recommendation ?? '');
      setCanvas(s.canvas ?? null);
      setGuestLinkEnabled(s.guestLinkEnabled !== false);
      setStatus(s.status === 'ended' ? 'ended' : 'active');
      setSettings(s.settings ?? null);
      try {
        hydrateTimeline(
          Array.isArray(s.timeline) ? s.timeline : [],
          {
            recording: getRecording(runtime),
            sessionId: s.id,
          },
          runtime,
        );
      } finally {
        applyingRead.current = false;
      }
    },
    [runtime],
  );

  const applyLocal = useCallback(
    (partial: UpdateInterviewPatch) => {
      if (partial.questions) setQuestions(partial.questions);
      if (partial.brief) setBrief(partial.brief);
      if (partial.notes != null) {
        notesRef.current = partial.notes;
        setNotes(partial.notes);
      }
      if (partial.rubric) setRubric(partial.rubric);
      if (partial.recommendation != null) setRecommendation(partial.recommendation);
      if (partial.canvas !== undefined) setCanvas(partial.canvas);
      if (partial.guestLinkEnabled != null) setGuestLinkEnabled(partial.guestLinkEnabled);
      if (partial.timeline)
        hydrateTimeline(partial.timeline, { recording: getRecording(runtime) }, runtime);
    },
    [runtime],
  );

  const selfPatchedConfigRef = useRef<InterviewLaunchConfig | null>(null);
  const scopedLaunchConfigRef = useRef(scopedLaunchConfig);
  scopedLaunchConfigRef.current = scopedLaunchConfig;

  useEffect(() => {
    if (!scopedLaunchConfig) return;
    if (
      scopedLaunchConfig !== selfPatchedConfigRef.current &&
      (!sessionId || hydratedIdRef.current !== sessionId)
    ) {
      setBrief(scopedLaunchConfig.brief);
      setQuestions(scopedLaunchConfig.questions);
      notesRef.current = scopedLaunchConfig.notes;
      setNotes(scopedLaunchConfig.notes);
      setRubric(scopedLaunchConfig.rubric);
      setRecommendation('');
      baseRef.current = {
        ...baseRef.current,
        brief: scopedLaunchConfig.brief,
        questions: scopedLaunchConfig.questions,
        notes: scopedLaunchConfig.notes,
        rubric: scopedLaunchConfig.rubric,
        recommendation: '',
      };
    }
    scopeStudioLaunchConfig(room, runtime);
  }, [room, runtime, scopedLaunchConfig, sessionId]);

  useEffect(() => {
    if (collab.isHost && liveSessionId) retainDebriefSession(liveSessionId, runtime);
  }, [collab.isHost, liveSessionId, runtime]);

  const prevIdentityEpochRef = useRef(collab.identityEpoch);
  useEffect(() => {
    if (prevIdentityEpochRef.current === collab.identityEpoch) return;
    prevIdentityEpochRef.current = collab.identityEpoch;
    clearDebriefSession(runtime);
    setDebriefMode(false, runtime);
  }, [collab.identityEpoch, runtime]);

  const practiceMode = useStudioField('practiceMode');
  useEffect(() => {
    if (status === 'ended' && collab.isHost && !practiceMode) setDebriefMode(true, runtime);
  }, [status, collab.isHost, practiceMode, runtime]);

  const refresh = useCallback(async () => {
    if (!sessionId || !canPersist) return;
    const generation = (readGeneration.current += 1);
    setLoading(true);
    try {
      const seeded = takeStudioSessionSeed(sessionId, runtime);
      const result = seeded
        ? { ok: true as const, status: 200, data: seeded }
        : await getInterviewSession(sessionId);
      if (generation !== readGeneration.current) return;
      if (result.ok && result.data) {
        const server = sessionDocOf(result.data);
        applySession(result.data);
        const queued = pending.current;
        const hasQueued = Object.keys(queued).length > 0;
        if (hasQueued) {
          const rebased = rebaseSessionEdits(baseRef.current, queued, server);
          pending.current = rebased;
          applyLocal(rebased);
        }
        baseRef.current = server;
        noteInterviewVersion(sessionId, result.data.updatedAt, runtime);
        setHydratedId(sessionId);
        setLoadError(false);
        if (hasQueued) {
          hydratedRef.current = true;
          setPersistTimer(0);
        }
      } else {
        setLoadError(true);
        setSaveStatus('error');
        markStudioSaveError('Could not load this session', runtime);
      }
    } finally {
      if (generation === readGeneration.current) setLoading(false);
    }
  }, [sessionId, canPersist, applySession, applyLocal, runtime, setPersistTimer]);

  useEffect(() => {
    setHydratedId(null);
    setLoadError(false);
    setSettings(null);
    const seed = scopedLaunchConfigRef.current;
    setBrief(seed?.brief ?? null);
    setQuestions(seed?.questions ?? []);
    notesRef.current = seed?.notes ?? '';
    setNotes(seed?.notes ?? '');
    setRubric(seed?.rubric ?? []);
    setRecommendation('');
    setCanvas(null);
    setGuestLinkEnabled(true);
    setStatus('active');
    baseRef.current = {
      ...EMPTY_SESSION_DOC,
      brief: seed?.brief ?? null,
      questions: seed?.questions ?? [],
      notes: seed?.notes ?? '',
      rubric: seed?.rubric ?? [],
    };
    conflictRebases.current = 0;
    inFlightRef.current = null;
    deferredFlush.current = false;
    clearDrainHeld();
    resetStudioSaveState(runtime);
    setActiveCue(null, runtime);
    pending.current = {};
    burstStartedAt.current = null;
    if (persistTimer.current != null) {
      window.clearTimeout(persistTimer.current);
      persistTimer.current = null;
    }
  }, [sessionId, clearDrainHeld, runtime]);

  useEffect(() => {
    const leaving = sessionId;
    return () => {
      if (!leaving || !canPersist) return;
      const body = { ...drainHeld.current, ...pending.current };
      clearDrainHeld();
      if (Object.keys(body).length === 0) return;
      pending.current = {};
      void persistLeftEdits(
        leaving,
        body,
        baseRef.current,
        hydratedIdRef.current !== leaving,
        0,
        runtime,
      );
    };
  }, [sessionId, canPersist, clearDrainHeld, runtime]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  flushRef.current = (opts) =>
    executeStudioSessionFlush({
      sessionId,
      canPersist,
      opts,
      runtime,
      persistTimer,
      burstStartedAt,
      hydratedRef,
      inFlightRef,
      deferredFlush,
      pending,
      baseRef,
      liveSessionIdRef,
      mountedRef,
      conflictRebases,
      drainHeld,
      drainHeldTimer,
      setSaveStatus,
      setPersistTimer,
      refresh,
    });

  useEffect(
    () => () => {
      if (persistTimer.current != null) window.clearTimeout(persistTimer.current);
      if (drainHeldTimer.current != null) window.clearTimeout(drainHeldTimer.current);
      flushRef.current();
    },
    [],
  );

  useEffect(() => {
    if (!sessionId || !canPersist) return;
    let last: TimelineEvent[] | null = null;
    return subscribeTimeline(() => {
      const next = serializeTimeline(runtime);
      if (next === last) return;
      last = next;
      if (applyingRead.current) return;
      pending.current = { ...pending.current, timeline: next };
      const newest = next[next.length - 1];
      armPersistBy(
        !newest || PROMPT_TIMELINE_KINDS.has(newest.kind)
          ? PROMPT_TIMELINE_SAVE_MS
          : TIMELINE_SAVE_MS,
      );
    });
  }, [sessionId, canPersist, armPersistBy, runtime]);

  useEffect(() => {
    if (!sessionId || !canPersist) return;
    return onPageHidden(() => {
      if (hasPatchFields(drainHeld.current)) {
        pending.current = { ...drainHeld.current, ...pending.current };
        clearDrainHeld();
      }
      if (Object.keys(pending.current).length === 0) return;
      flushRef.current({ keepalive: true });
    });
  }, [sessionId, canPersist, clearDrainHeld]);

  const patch = useCallback(
    (partial: UpdateInterviewPatch, debounceMs = 800) => {
      if (!launchRoom || launchRoom === room) {
        selfPatchedConfigRef.current = patchStudioLaunchConfig(
          {
            ...(partial.brief ? { brief: partial.brief } : {}),
            ...(partial.questions ? { questions: partial.questions } : {}),
            ...(partial.notes != null ? { notes: partial.notes } : {}),
            ...(partial.rubric ? { rubric: partial.rubric } : {}),
          },
          runtime,
        );
      }
      applyLocal(partial);
      if (!sessionId || !canPersist) return;
      pending.current = { ...pending.current, ...partial };
      if (debounceMs <= 0) {
        flushRef.current();
        return;
      }
      const now = Date.now();
      burstStartedAt.current ??= now;
      setPersistTimer(
        Math.min(debounceMs, Math.max(0, burstStartedAt.current + PATCH_MAX_WAIT_MS - now)),
      );
    },
    [sessionId, canPersist, launchRoom, room, applyLocal, setPersistTimer, runtime],
  );

  const getNotes = useCallback(() => notesRef.current, []);
  const canvasRef = useRef(canvas);
  canvasRef.current = canvas;
  const getCanvas = useCallback(() => canvasRef.current, []);

  const value = useMemo<StudioSessionHydrate>(
    () => ({
      sessionId,
      loading,
      hydrated,
      loadError,
      saveStatus,
      brief,
      questions,
      notes,
      rubric,
      recommendation,
      canvas,
      guestLinkEnabled,
      status,
      settings,
      setQuestions,
      setNotes,
      setRubric,
      setRecommendation,
      setGuestLinkEnabled,
      setStatus,
      patch,
      refresh,
      getNotes,
      getCanvas,
    }),
    [
      sessionId,
      loading,
      hydrated,
      loadError,
      saveStatus,
      brief,
      questions,
      notes,
      rubric,
      recommendation,
      canvas,
      guestLinkEnabled,
      status,
      settings,
      patch,
      refresh,
      getNotes,
      getCanvas,
    ],
  );

  const actions = useMemo<StudioSessionActions>(
    () => ({
      sessionId,
      setQuestions,
      setNotes,
      setRubric,
      setRecommendation,
      setGuestLinkEnabled,
      setStatus,
      patch,
      refresh,
      getNotes,
      getCanvas,
    }),
    [sessionId, patch, refresh, getNotes, getCanvas],
  );
  const meta = useMemo<StudioSessionMeta>(
    () => ({ ...actions, loading, hydrated, loadError }),
    [actions, loading, hydrated, loadError],
  );
  const data = useMemo<StudioSessionData>(
    () => ({
      brief,
      questions,
      rubric,
      recommendation,
      canvas,
      guestLinkEnabled,
      status,
      settings,
    }),
    [brief, questions, rubric, recommendation, canvas, guestLinkEnabled, status, settings],
  );

  return (
    <StudioSessionContext.Provider value={value}>
      <StudioSessionActionsContext.Provider value={actions}>
        <StudioSessionMetaContext.Provider value={meta}>
          <StudioSessionDataContext.Provider value={data}>
            <StudioSaveStatusContext.Provider value={saveStatus}>
              {children}
            </StudioSaveStatusContext.Provider>
          </StudioSessionDataContext.Provider>
        </StudioSessionMetaContext.Provider>
      </StudioSessionActionsContext.Provider>
    </StudioSessionContext.Provider>
  );
}
