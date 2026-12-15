import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getInterviewSession,
  saveInterviewSessionPatch,
  type InterviewQuestion,
  type InterviewSession,
  type Recommendation,
  type RubricCriterion,
  type UpdateInterviewPatch,
} from '@/platform/api/interviewApi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { syncFailure } from '@/lib/network/syncResult';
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
  markStudioSaved,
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
import { takeStudioSessionSeed } from './studioSessionSeed';
import { hasPatchFields, holdsForegroundFields, splitDrainSafePatch } from './drainSafePatch';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import { pushAppToast } from '@/lib/hooks/toastBridge';
import { latestInterviewVersion, noteInterviewVersion } from '@/platform/api/interviewVersions';
import {
  EMPTY_SESSION_DOC,
  isSessionVersionConflict,
  rebaseSessionEdits,
  sessionDocFields,
  sessionDocOf,
  type SessionDoc,
} from './logic/sessionMerge';

export type StudioSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface StudioSessionHydrate {
  sessionId: string | null;
  loading: boolean;
  /** True once this exact session has been read back from the server (or when
   *  there is no session to read). Panels must not treat empty state as real
   *  content, and nothing may be persisted, until this flips. */
  hydrated: boolean;
  /** The read failed — the panels are showing emptiness, not an empty session. */
  loadError: boolean;
  saveStatus: StudioSaveStatus;
  brief: Partial<InterviewBrief> | null;
  questions: InterviewQuestion[];
  notes: string;
  rubric: RubricCriterion[];
  recommendation: Recommendation;
  canvas: unknown;
  guestLinkEnabled: boolean;
  status: 'active' | 'ended';
  /** Candidate-permission settings as last read back; null until hydrated or when the server has none. */
  settings: InterviewSettings | null;
  setQuestions: (q: InterviewQuestion[]) => void;
  setNotes: (n: string) => void;
  setRubric: (r: RubricCriterion[]) => void;
  setRecommendation: (r: Recommendation) => void;
  setGuestLinkEnabled: (v: boolean) => void;
  setStatus: (s: 'active' | 'ended') => void;
  /** Debounced REST patch (default 800ms). Pass 0 to flush immediately. */
  patch: (partial: UpdateInterviewPatch, debounceMs?: number) => void;
  refresh: () => Promise<void>;
  /** Latest notes without subscribing to them — for code that reads notes only on an action. */
  getNotes: () => string;
  /** The session's stored canvas as last read, without subscribing (see `getNotes`). */
  getCanvas: () => unknown;
}

/** The session id and actions: unchanged until the session or room changes. */
export type StudioSessionActions = Pick<
  StudioSessionHydrate,
  | 'sessionId'
  | 'setQuestions'
  | 'setNotes'
  | 'setRubric'
  | 'setRecommendation'
  | 'setGuestLinkEnabled'
  | 'setStatus'
  | 'patch'
  | 'refresh'
  | 'getNotes'
  | 'getCanvas'
>;

/**
 * Ids, load flags and actions — no document content. `saveStatus` lives in its
 * own context ({@link useStudioSaveStatus}): it flips twice per PATCH and only
 * the save chips show it.
 */
export type StudioSessionMeta = StudioSessionActions &
  Pick<StudioSessionHydrate, 'loading' | 'hydrated' | 'loadError'>;

/** Document content minus `notes`, which changes on every Notes keystroke. */
export type StudioSessionData = Pick<
  StudioSessionHydrate,
  | 'brief'
  | 'questions'
  | 'rubric'
  | 'recommendation'
  | 'canvas'
  | 'guestLinkEnabled'
  | 'status'
  | 'settings'
>;

const StudioSessionContext = createContext<StudioSessionHydrate | null>(null);
const StudioSessionActionsContext = createContext<StudioSessionActions | null>(null);
const StudioSessionMetaContext = createContext<StudioSessionMeta | null>(null);
const StudioSessionDataContext = createContext<StudioSessionData | null>(null);
const StudioSaveStatusContext = createContext<StudioSaveStatus | null>(null);

/** Backoff for a failed session PATCH so re-queued panel edits still reach the server. */
const RETRY_SAVE_MS = 4000;
/** Longest a debounced edit waits while keystrokes keep restarting the debounce. */
const PATCH_MAX_WAIT_MS = 5000;
/**
 * Background cadence for timeline-only saves. Candidate activity lands every
 * couple of seconds for the whole interview and each save carries the whole
 * log, so routine beats ride the next save instead of forcing their own;
 * host beats, an edit, page hide and unmount all flush sooner.
 */
const TIMELINE_SAVE_MS = 20_000;
/** Beats the host made on purpose: persist promptly, like an edit. */
const PROMPT_TIMELINE_KINDS = new Set<TimelineEvent['kind']>(['session', 'marker']);
const PROMPT_TIMELINE_SAVE_MS = 1200;
/** Rebase rounds in a row that may each meet a newer copy before the save reports an error. */
const MAX_CONFLICT_REBASES = 3;
/** Retry schedule for edits whose session the host has left (switched away, closed the console). */
const LEFT_SAVE_BACKOFF_MS = [0, 2000, 5000, 15_000];
const LEFT_SAVE_DROPPED = 'Your last interview edits could not be saved — check your connection.';
/**
 * While the `interview` release flag drains the product the server still
 * writes the debrief (notes, rubric, recommendation) but answers 503 for any
 * PATCH that also carries another field. The API client reports every 5xx with
 * the same generic message, so a drain cannot be told from an ordinary outage:
 * on any 503 the debrief goes again on its own, and the other fields wait
 * apart, offered again on the drain's own Retry-After cadence — never dropped.
 */
const DRAIN_HELD_RETRY_MS = 60_000;
const DRAIN_HELD_ERROR =
  'Notes, rubric and recommendation are saved; other session changes have not saved yet and will retry.';

/**
 * Deliver edits for a session the console no longer shows. The leave and
 * unmount flushes used to be one fire-and-forget PATCH: offline, or still
 * waiting on a slow first read, the host's last notes vanished without a word.
 * This retries with backoff, rebases onto a fresh read whenever the edits
 * were never built on a read copy (never hydrated) or another copy saved
 * first, and tells the host when the edits are finally lost.
 */
async function persistLeftEdits(
  sessionId: string,
  edits: UpdateInterviewPatch,
  base: SessionDoc,
  needsRead: boolean,
  fromAttempt = 0,
): Promise<void> {
  let body = edits;
  let known = base;
  let read = needsRead;
  /**
   * Fields a 503 refused beside the debrief, set aside so the debrief lands
   * first. A 503 may be the release-flag drain or an ordinary outage (the API
   * client cannot tell them apart), so they are sent next, never dropped.
   */
  let deferred: UpdateInterviewPatch = {};
  for (let attempt = fromAttempt; attempt < LEFT_SAVE_BACKOFF_MS.length; attempt++) {
    const delay = LEFT_SAVE_BACKOFF_MS[attempt] ?? 0;
    if (delay > 0) await new Promise((resolve) => window.setTimeout(resolve, delay));
    try {
      if (read) {
        const current = await getInterviewSession(sessionId);
        if (!current.ok || !current.data) {
          if (current.ok || !syncFailure(current.status).retryable) break;
          continue;
        }
        const server = sessionDocOf(current.data);
        body = rebaseSessionEdits(known, body, server);
        known = server;
        noteInterviewVersion(sessionId, current.data.updatedAt);
        read = false;
      }
      const expected = latestInterviewVersion(sessionId);
      const result = await saveInterviewSessionPatch(
        sessionId,
        expected ? { ...body, expectedUpdatedAt: expected } : body,
      );
      if (result.ok) {
        if (!hasPatchFields(deferred)) return;
        // The debrief landed: the fields set aside go next, on a fresh run of
        // the same backoff (at most once — what is deferred never splits again).
        body = deferred;
        deferred = {};
        attempt = 0;
        continue;
      }
      if (isSessionVersionConflict(result)) {
        read = true;
        continue;
      }
      // A draining server refuses the whole PATCH for one field it no longer
      // writes: send the debrief on its own first, and the rest after it.
      const split = result.status === 503 ? splitDrainSafePatch(body) : null;
      if (split && hasPatchFields(split.safe) && hasPatchFields(split.held)) {
        deferred = { ...split.held, ...deferred };
        body = split.safe;
        continue;
      }
      if (!syncFailure(result.status).retryable) break;
    } catch {
      // A thrown request is a network failure: try again on the schedule.
    }
  }
  pushAppToast(LEFT_SAVE_DROPPED, 'bad');
}

const EMPTY_HYDRATE: StudioSessionHydrate = {
  sessionId: null,
  loading: false,
  // No provider (practice, solo prep) means nothing to hydrate — stay inert so
  // the guards below never gate a surface that has no server session at all.
  hydrated: true,
  loadError: false,
  saveStatus: 'idle',
  brief: null,
  questions: [],
  notes: '',
  rubric: [],
  recommendation: '',
  canvas: null,
  guestLinkEnabled: true,
  status: 'active',
  settings: null,
  setQuestions: () => undefined,
  setNotes: () => undefined,
  setRubric: () => undefined,
  setRecommendation: () => undefined,
  setGuestLinkEnabled: () => undefined,
  setStatus: () => undefined,
  patch: () => undefined,
  refresh: async () => undefined,
  getNotes: () => '',
  getCanvas: () => null,
};

/**
 * Single hydrate source for host interview widgets — kills N× getInterviewSession races.
 */
export function StudioSessionProvider({ children }: { children: ReactNode }) {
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
  // Debrief keeps the ended session hydrated + persisting: ending the interview
  // leaves the room (collab resets to solo), but the evaluation panels must
  // stay editable against the durable session instead of going read-only.
  const debriefActive =
    !studyBoard && debriefMode && !collab.isCollaborating && retainedSessionId != null;
  const sessionId = liveSessionId ?? (debriefActive ? retainedSessionId : null);
  const canPersist = collab.isHost || debriefActive;
  const [loading, setLoading] = useState(false);
  // A failed (or merely unfinished) hydrate used to leave every panel empty AND
  // writable: the first keystroke queued a PATCH assembled from that emptiness
  // and wrote it over the host's real notes, questions and rubric. Persisting is
  // now gated on having read this exact session back; editing stays open so the
  // host is never frozen, and queued edits are held rather than dropped.
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveStatus, setSaveStatus] = useState<StudioSaveStatus>('idle');
  // The provider is not keyed by session: a save still "Saving…" in the
  // session the host just left stayed on the new one for good.
  useEffect(() => {
    setSaveStatus('idle');
  }, [sessionId]);
  const [brief, setBrief] = useState<Partial<InterviewBrief> | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [notes, setNotes] = useState('');
  const [rubric, setRubric] = useState<RubricCriterion[]>([]);
  useEffect(() => {
    publishStudioRubric(rubric);
  }, [rubric]);
  useEffect(() => () => publishStudioRubric(null), []);
  const [recommendation, setRecommendation] = useState<Recommendation>('');
  const [canvas, setCanvas] = useState<unknown>(null);
  const [guestLinkEnabled, setGuestLinkEnabled] = useState(true);
  const [status, setStatus] = useState<'active' | 'ended'>('active');
  const [settings, setSettings] = useState<InterviewSettings | null>(null);
  const persistTimer = useRef<number | null>(null);
  /** When the armed `persistTimer` fires (epoch ms). */
  const persistDueAt = useRef(0);
  /** When the oldest debounced edit not yet flushed was queued (epoch ms). */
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
  /** Bumped per read so only the newest response is allowed to apply. */
  const readGeneration = useRef(0);
  /** True while `applySession` runs, so the timeline store's echo is not queued. */
  const applyingRead = useRef(false);
  /** The server's copy of the session document as this tab last knew it — what queued edits were built on. */
  const baseRef = useRef<SessionDoc>(EMPTY_SESSION_DOC);
  const conflictRebases = useRef(0);
  /** The PATCH (or conflict rebase) in flight; the next flush waits for it. */
  const inFlightRef = useRef<object | null>(null);
  const deferredFlush = useRef(false);
  /**
   * Fields a 503 refused beside edits a draining server still takes (see
   * DRAIN_HELD_RETRY_MS). Kept out of `pending`, so they stop sinking every
   * later notes save, and merged back on `drainHeldTimer`.
   */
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

  /** (Re)arm the shared persist timer; replaces any armed one. */
  const setPersistTimer = useCallback((delayMs: number) => {
    if (persistTimer.current != null) window.clearTimeout(persistTimer.current);
    persistDueAt.current = Date.now() + delayMs;
    persistTimer.current = window.setTimeout(() => flushRef.current(), delayMs);
  }, []);
  /** Arm the persist timer unless one already fires at least as soon. */
  const armPersistBy = useCallback(
    (delayMs: number) => {
      if (persistTimer.current != null && persistDueAt.current <= Date.now() + delayMs) return;
      setPersistTimer(delayMs);
    },
    [setPersistTimer],
  );

  const applySession = useCallback((s: InterviewSession) => {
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
      // Keep the recorder's state: the first read lands after auto-record has
      // started, and a bare hydrate switched it off for the whole interview.
      hydrateTimeline(Array.isArray(s.timeline) ? s.timeline : [], {
        recording: getRecording(),
        sessionId: s.id,
      });
    } finally {
      applyingRead.current = false;
    }
  }, []);

  /** Fold a patch into local state — shared by `patch` and the post-hydrate replay. */
  const applyLocal = useCallback((partial: UpdateInterviewPatch) => {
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
    if (partial.timeline) hydrateTimeline(partial.timeline, { recording: getRecording() });
  }, []);

  /** The launch config our own `patch` last wrote, so its echo is not taken for a new launch. */
  const selfPatchedConfigRef = useRef<InterviewLaunchConfig | null>(null);
  const scopedLaunchConfigRef = useRef(scopedLaunchConfig);
  scopedLaunchConfigRef.current = scopedLaunchConfig;

  useEffect(() => {
    if (!scopedLaunchConfig) return;
    // `patch` mirrors each edit into the launch config, which comes straight
    // back here as a new object. Re-seeding from that echo wiped
    // `recommendation` after every rubric save — and the next score edit then
    // PATCHed the '' to the server.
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
    scopeStudioLaunchConfig(room);
  }, [room, scopedLaunchConfig, sessionId]);

  // Remember the host's durable session so debrief survives leaving the room.
  useEffect(() => {
    if (collab.isHost && liveSessionId) retainDebriefSession(liveSessionId);
  }, [collab.isHost, liveSessionId]);

  const prevIdentityEpochRef = useRef(collab.identityEpoch);
  useEffect(() => {
    if (prevIdentityEpochRef.current === collab.identityEpoch) return;
    prevIdentityEpochRef.current = collab.identityEpoch;
    clearDebriefSession();
    setDebriefMode(false);
  }, [collab.identityEpoch]);

  // A reload of an ended interview's URL rejoined the hub as "Live · Host" with
  // the clock at full and no debrief: the end flow sets debrief mode, but a
  // fresh tab only has the session read to go on.
  const practiceMode = useStudioField('practiceMode');
  useEffect(() => {
    if (status === 'ended' && collab.isHost && !practiceMode) setDebriefMode(true);
  }, [status, collab.isHost, practiceMode]);

  const refresh = useCallback(async () => {
    if (!sessionId || !canPersist) return;
    // Only the newest read may land. Two can overlap (a Retry during the first,
    // or a session swap), and without this the older response wins by arriving
    // last: it applies the wrong session's data and stamps `hydratedId` with an
    // id that is no longer current, wedging the console unhydrated for good.
    const generation = (readGeneration.current += 1);
    setLoading(true);
    try {
      // A resume flow that just read this session hands it over instead of
      // making us fetch the whole row (board included) a second time.
      const seeded = takeStudioSessionSeed(sessionId);
      const result = seeded
        ? { ok: true as const, status: 200, data: seeded }
        : await getInterviewSession(sessionId);
      if (generation !== readGeneration.current) return;
      if (result.ok && result.data) {
        const server = sessionDocOf(result.data);
        applySession(result.data);
        // Queued edits were built on an older copy: the empty panels shown
        // before the first read, or the copy a refused (409) save was built on.
        // Panels write whole fields, so replaying them as they are wiped the
        // server's scores and notes. Rebased, they keep what the host changed
        // and take everything else from what just landed.
        const queued = pending.current;
        const hasQueued = Object.keys(queued).length > 0;
        if (hasQueued) {
          const rebased = rebaseSessionEdits(baseRef.current, queued, server);
          pending.current = rebased;
          applyLocal(rebased);
        }
        baseRef.current = server;
        // Sent as `expectedUpdatedAt` (with every later same-tab ack, see
        // interviewVersions) so a stale write is refused, not applied.
        noteInterviewVersion(sessionId, result.data.updatedAt);
        setHydratedId(sessionId);
        setLoadError(false);
        if (hasQueued) {
          // Set the ref before scheduling — the flush would otherwise run
          // against a `hydrated` that has not re-rendered yet and bail.
          hydratedRef.current = true;
          setPersistTimer(0);
        }
      } else {
        // Without this the panels stayed empty and looked like a blank session,
        // so the host could not tell their notes simply had not loaded.
        setLoadError(true);
        setSaveStatus('error');
        markStudioSaveError('Could not load this session');
      }
    } finally {
      if (generation === readGeneration.current) setLoading(false);
    }
  }, [sessionId, canPersist, applySession, applyLocal, setPersistTimer]);

  // A different session has to prove itself before anything is written to it.
  // Declared above the refresh effect so a session swap resets before the read.
  useEffect(() => {
    setHydratedId(null);
    setLoadError(false);
    setSettings(null);
    // So is the document on screen. Kept, the outgoing interview's notes,
    // questions and rubric stayed up under the next one until its read landed
    // (for good, if it failed) — and an edit made meanwhile was built from
    // them, queued against the new session and replayed into it on hydrate.
    // A launch config for this room is the only content the new one starts with.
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
    // The save stamp and error in the studio store belong to the session that
    // produced them; carried over, the strip read "Saved 10:42" for a session
    // that had never been written.
    resetStudioSaveState();
    // So is the cued question: another room's cue must not link this one's notes.
    setActiveCue(null);
    // The queue is per-session. Edits typed against the previous interview were
    // never destined for this one, and the replay-on-hydrate below would post
    // them into it — writing one candidate's notes onto another's session. The
    // outgoing session gets one last flush (see the cleanup below); whatever is
    // still queued after that belongs to nobody and is dropped.
    pending.current = {};
    burstStartedAt.current = null;
    if (persistTimer.current != null) {
      window.clearTimeout(persistTimer.current);
      persistTimer.current = null;
    }
  }, [sessionId, clearDrainHeld]);

  // Flush to the session we are LEAVING (or unmounting from), using the id
  // captured in this closure — `flushRef` always targets the current one, which
  // by cleanup time is the new session. Runs before the effect above resets for
  // the incoming id. `hydratedIdRef` still describes the LEAVING session here:
  // edits it never read back are rebased onto a fresh read rather than dropped.
  useEffect(() => {
    const leaving = sessionId;
    return () => {
      if (!leaving || !canPersist) return;
      // Held drain-refused fields are older than anything still queued.
      const body = { ...drainHeld.current, ...pending.current };
      clearDrainHeld();
      if (Object.keys(body).length === 0) return;
      pending.current = {};
      void persistLeftEdits(leaving, body, baseRef.current, hydratedIdRef.current !== leaving);
    };
  }, [sessionId, canPersist, clearDrainHeld]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /**
   * Move a refused batch's non-debrief fields to `drainHeld` and its debrief
   * back to `pending`. False when the batch holds nothing a draining server
   * refuses (a debrief-only 503 is an ordinary outage; it retries as before).
   */
  const holdDrainRefused = (body: UpdateInterviewPatch): boolean => {
    const { safe, held } = splitDrainSafePatch(body);
    if (!hasPatchFields(held)) return false;
    pending.current = { ...safe, ...pending.current };
    drainHeld.current = { ...drainHeld.current, ...held };
    if (drainHeldTimer.current == null) {
      drainHeldTimer.current = window.setTimeout(() => {
        drainHeldTimer.current = null;
        if (!hasPatchFields(drainHeld.current)) return;
        pending.current = { ...drainHeld.current, ...pending.current };
        drainHeld.current = {};
        setPersistTimer(0);
      }, DRAIN_HELD_RETRY_MS);
    }
    return true;
  };

  flushRef.current = (opts) => {
    if (persistTimer.current != null) window.clearTimeout(persistTimer.current);
    persistTimer.current = null;
    burstStartedAt.current = null;
    // Nothing may be written to a session we have not read back — see the
    // hydrate comment above. Bail before draining `pending` so the host's edits
    // are held and go out with the first flush after hydration lands.
    if (!hydratedRef.current) return;
    // One write at a time: a second PATCH sent while the first is out carries
    // the same expected version and would be refused as a conflict with our own
    // save. It goes as soon as the first answers; a page-hide flush cannot wait.
    if (inFlightRef.current && !opts?.keepalive) {
      deferredFlush.current = true;
      return;
    }
    const body = pending.current;
    pending.current = {};
    if (!sessionId || !canPersist || Object.keys(body).length === 0) return;
    // A timeline-only save is background bookkeeping: flipping the chips to
    // "Saving…" and back for it re-rendered every save-status reader each time.
    const background = Object.keys(body).every((k) => k === 'timeline');
    if (!background) setSaveStatus('saving');
    const expected = latestInterviewVersion(sessionId);
    const baseAtSend = baseRef.current;
    const token = {};
    inFlightRef.current = token;
    // A failed PATCH used to drop the batch outright: the notes, questions,
    // rubric and timeline in it existed only in this tab's memory, and the next
    // edit sent a patch that no longer mentioned them. Put them back so a retry
    // still carries them, letting edits made during the request win.
    const failed = (status: number) => {
      pending.current = { ...body, ...pending.current };
      setSaveStatus('error');
      markStudioSaveError('Session save failed');
      // Only back off for transient failures — an expired cookie or a deleted
      // session (401/403/404) would otherwise re-PATCH every 4s forever. The
      // batch stays in `pending`, so the host's next edit retries it.
      if (syncFailure(status).retryable && persistTimer.current == null) {
        setPersistTimer(RETRY_SAVE_MS);
      }
    };
    const settled = (r: {
      ok: boolean;
      status: number;
      error?: string;
      updatedAt?: string | undefined;
    }) => {
      if (inFlightRef.current === token) inFlightRef.current = null;
      // The host left this session (or closed the console) while the save was
      // out. `pending` belongs to whatever is open now, so the batch must not
      // go back there — but it still has to land, so it retries on its own.
      if (liveSessionIdRef.current !== sessionId || !mountedRef.current) {
        if (r.ok) return;
        const conflict = isSessionVersionConflict(r);
        if (conflict || syncFailure(r.status).retryable) {
          void persistLeftEdits(sessionId, body, baseAtSend, conflict, 1);
        } else {
          pushAppToast(LEFT_SAVE_DROPPED, 'bad');
        }
        return;
      }
      if (r.ok) {
        conflictRebases.current = 0;
        noteInterviewVersion(sessionId, r.updatedAt);
        baseRef.current = { ...baseRef.current, ...sessionDocFields(body) };
        markStudioSaved();
        if (holdsForegroundFields(drainHeld.current)) {
          // The debrief landed, but changes a draining server refused still wait.
          setSaveStatus('error');
          markStudioSaveError(DRAIN_HELD_ERROR);
        } else {
          setSaveStatus(background ? (s) => (s === 'error' ? 'saved' : s) : 'saved');
        }
      } else if (r.status === 503 && holdDrainRefused(body)) {
        // The server may be draining the product, which refuses a whole PATCH
        // for any field but the debrief: the debrief goes again on its own now,
        // and the rest waits apart (an ordinary outage costs one more request).
        deferredFlush.current = false;
        if (Object.keys(pending.current).length > 0) {
          setPersistTimer(0);
        } else {
          setSaveStatus('error');
          markStudioSaveError(DRAIN_HELD_ERROR);
        }
        return;
      } else if (isSessionVersionConflict(r) && conflictRebases.current < MAX_CONFLICT_REBASES) {
        // Another tab or device saved since our copy: refetch, rebase this
        // batch (and anything typed since) onto it, and send that instead.
        conflictRebases.current += 1;
        pending.current = { ...body, ...pending.current };
        inFlightRef.current = token;
        void refresh().finally(() => {
          if (inFlightRef.current === token) inFlightRef.current = null;
          deferredFlush.current = false;
          // A rebased batch is already armed; one whose read failed retries.
          if (persistTimer.current == null && Object.keys(pending.current).length > 0) {
            setPersistTimer(RETRY_SAVE_MS);
          }
        });
        return;
      } else {
        // Out of rebase rounds: report it and wait for the host's next edit,
        // which starts a fresh round, rather than spin against a busy session.
        if (isSessionVersionConflict(r)) conflictRebases.current = 0;
        failed(r.status);
      }
      if (deferredFlush.current && persistTimer.current == null) setPersistTimer(0);
      deferredFlush.current = false;
    };
    void saveInterviewSessionPatch(
      sessionId,
      expected ? { ...body, expectedUpdatedAt: expected } : body,
      opts,
    )
      .then((r) => settled(r.ok ? { ok: true, status: r.status, updatedAt: r.data?.updatedAt } : r))
      .catch(() => settled({ ok: false, status: 0 }));
  };

  useEffect(
    () => () => {
      if (persistTimer.current != null) window.clearTimeout(persistTimer.current);
      if (drainHeldTimer.current != null) window.clearTimeout(drainHeldTimer.current);
      flushRef.current();
    },
    [],
  );

  // Timeline persist when events change while recording/hosting.
  useEffect(() => {
    if (!sessionId || !canPersist) return;
    let last: TimelineEvent[] | null = null;
    return subscribeTimeline(() => {
      const next = serializeTimeline();
      // A recording-flag emit leaves the log itself untouched: nothing to save.
      if (next === last) return;
      last = next;
      // `applySession` hydrates the timeline store, which emits: the echo of our
      // own read is not an edit worth PATCHing straight back.
      if (applyingRead.current) return;
      pending.current = { ...pending.current, timeline: next };
      const newest = next[next.length - 1];
      armPersistBy(
        !newest || PROMPT_TIMELINE_KINDS.has(newest.kind)
          ? PROMPT_TIMELINE_SAVE_MS
          : TIMELINE_SAVE_MS,
      );
    });
  }, [sessionId, canPersist, armPersistBy]);

  // The throttled timeline (and any debounced edit) must not die with the tab.
  useEffect(() => {
    if (!sessionId || !canPersist) return;
    return onPageHidden(() => {
      // Fields a 503 set aside wait up to a minute for their retry; a tab
      // closing in that window would take them with it.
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
        selfPatchedConfigRef.current = patchStudioLaunchConfig({
          ...(partial.brief ? { brief: partial.brief } : {}),
          ...(partial.questions ? { questions: partial.questions } : {}),
          ...(partial.notes != null ? { notes: partial.notes } : {}),
          ...(partial.rubric ? { rubric: partial.rubric } : {}),
        });
      }
      applyLocal(partial);
      if (!sessionId || !canPersist) return;
      pending.current = { ...pending.current, ...partial };
      if (debounceMs <= 0) {
        flushRef.current();
        return;
      }
      // Each keystroke pushes the debounce back; a long unbroken burst still
      // flushes once its first edit has waited PATCH_MAX_WAIT_MS.
      const now = Date.now();
      burstStartedAt.current ??= now;
      setPersistTimer(
        Math.min(debounceMs, Math.max(0, burstStartedAt.current + PATCH_MAX_WAIT_MS - now)),
      );
    },
    [sessionId, canPersist, launchRoom, room, applyLocal, setPersistTimer],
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

  // Narrow views of the same state for consumers that never read `notes`: the
  // full value above changes on every Notes keystroke and re-rendered all of them.
  // `saveStatus` has a context of its own because every PATCH flips it twice.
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

export function useStudioSession(): StudioSessionHydrate {
  return useContext(StudioSessionContext) ?? EMPTY_HYDRATE;
}

export function useStudioSessionActions(): StudioSessionActions {
  return useContext(StudioSessionActionsContext) ?? EMPTY_HYDRATE;
}

export function useStudioSessionMeta(): StudioSessionMeta {
  return useContext(StudioSessionMetaContext) ?? EMPTY_HYDRATE;
}

export function useStudioSessionData(): StudioSessionData {
  return useContext(StudioSessionDataContext) ?? EMPTY_HYDRATE;
}

/** Whether a provider is mounted above — surfaces outside it (the HUD) have no hydrated session to read. */
export function useHasStudioSessionProvider(): boolean {
  return useContext(StudioSessionMetaContext) != null;
}

export function useStudioSaveStatus(): StudioSaveStatus {
  return useContext(StudioSaveStatusContext) ?? 'idle';
}
