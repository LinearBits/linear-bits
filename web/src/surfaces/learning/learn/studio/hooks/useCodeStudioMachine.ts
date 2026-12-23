import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { type CodePiece } from '@/lib/code';
import {
  clearReassembleProgress,
  loadPhase,
  loadReassembleProgress,
  nextPhase,
  savePhase,
  type CodeStudioPhase,
  type PhaseAvailability,
} from '@/store/user-prefs';
import { usePhaseTransition } from './usePhaseTransition';
import { loadPersistedDraft, savePersistedDraft } from '@/store/persistence/draftPersistence';
import { cancelPersistedDraftWrite } from '@/store/persistence/persistedDraftWriteQueue';
import {
  loadTemporaryCodeDraft,
  saveTemporaryCodeDraft,
} from '@/store/persistence/temporaryCodeDrafts';
import { useProgressPort } from '@/store/study';
import { detectStruggle, NO_STRUGGLE, type StruggleSignal } from '@/domain/learn/struggleSignals';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';

/** Reassemble attempts with more than this many misplacements count as a failure. */
const REASSEMBLE_FAILURE_MISTAKES = 3;

/**
 * The Code Studio phase state machine (Structure → Recall), extracted from
 * CodeStudioProvider. Owns the phase, the working draft, the reassemble key and the
 * cross-fade transition; drives persistence and progress; and coordinates the recall
 * stopwatch via the setters passed in.
 */
export function useCodeStudioMachine({
  itemId,
  active,
  av,
  draftKey,
  variantKey,
  phaseLock,
  skillIds,
  contentVersion,
  setTimerRunning,
  setTimerSec,
}: {
  itemId: string;
  active: number;
  av: PhaseAvailability;
  draftKey: string;
  /** Variant identity (`language:method`) the phase and puzzle progress are stored under. */
  variantKey: string;
  phaseLock?: CodeStudioPhase;
  /** Skills this item exercises — attached to emitted practice events. */
  skillIds?: string[];
  /** Item content version — practice events require it; struggle telemetry is skipped without it. */
  contentVersion?: string;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  setTimerSec: Dispatch<SetStateAction<number>>;
}) {
  const runtime = useAppRuntime();
  const { recordAttempt } = useProgressPort();
  // Drafts, phases and attempts are kept in this browser for guests and Free;
  // learning events reach the account record only with Pro.
  const { canMark, canSave, needsSignIn } = usePersonalizationAccess();
  const auth = useAuthOptional();
  const ownerId = auth?.userId ?? auth?.profile?.id ?? null;
  const { scheduleTransition, clearTransition } = usePhaseTransition();
  const [phaseTransition, setPhaseTransition] = useState(false);
  const [reassembleKey, setReassembleKey] = useState(0);

  // --- Struggle detection (rule-based; emits 'practice' telemetry) ---
  const [struggle, setStruggle] = useState<StruggleSignal>(NO_STRUGGLE);
  const consecutiveFailuresRef = useRef(0);
  const hintLevelRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const attemptStartRef = useRef(Date.now());
  const pendingDraftRef = useRef('');
  const draftFrameRef = useRef(0);
  // Dedupe practice emissions: one per (item|attempt|failure-count) so a lingering
  // struggle state doesn't spam the queue on every re-render.
  const emittedStruggleRef = useRef<string>('');

  const noteActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  const emitStruggleEvent = useCallback(
    (signal: StruggleSignal, idleMs: number) => {
      // contentVersion is required by the learning-event contract; skip telemetry
      // (but still surface the nudge) when we don't have it.
      if (!canMark || !contentVersion) return;
      const key = `${itemId}|${active}|${consecutiveFailuresRef.current}|${signal.intervention}`;
      if (emittedStruggleRef.current === key) return;
      emittedStruggleRef.current = key;
      recordLearningEvent({
        itemId,
        skillIds: skillIds ?? [],
        source: 'practice',
        contentVersion,
        correct: false,
        hintLevelReached: hintLevelRef.current,
        testRunCount: consecutiveFailuresRef.current,
        idleMs: Math.round(idleMs),
        policyVersion: 'struggle-detect-v1',
      });
    },
    [active, canMark, contentVersion, itemId, skillIds],
  );

  const evaluateStruggle = useCallback(() => {
    const now = Date.now();
    const idleMs = now - lastActivityRef.current;
    const signal = detectStruggle({
      hintLevelReached: hintLevelRef.current,
      consecutiveFailures: consecutiveFailuresRef.current,
      idleMs,
      timeOnTaskMs: now - attemptStartRef.current,
    });
    setStruggle(signal);
    if (signal.struggling) emitStruggleEvent(signal, idleMs);
    return signal;
  }, [emitStruggleEvent]);

  /** Record the highest hint tier the learner has opened (0..3). */
  const noteHintLevel = useCallback(
    (level: number) => {
      if (level > hintLevelRef.current) hintLevelRef.current = level;
      // Evaluate BEFORE stamping: `evaluateStruggle` measures idle time as
      // `now - lastActivity`, so stamping first made every reading ~0ms and the
      // idle branch of the nudge unreachable.
      evaluateStruggle();
      noteActivity();
    },
    [evaluateStruggle, noteActivity],
  );

  /** Feed a graded canonical run outcome; failures accumulate, a pass resets. */
  const noteRunOutcome = useCallback(
    (passed: boolean) => {
      consecutiveFailuresRef.current = passed ? 0 : consecutiveFailuresRef.current + 1;
      const signal = evaluateStruggle();
      noteActivity();
      if (passed) setStruggle(NO_STRUGGLE);
      return signal;
    },
    [evaluateStruggle, noteActivity],
  );

  const [phase, setPhase] = useState<CodeStudioPhase>(
    () => phaseLock ?? loadPhase(itemId, variantKey, av, canSave, runtime),
  );
  const avRef = useRef(av);
  avRef.current = av;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const loadDraft = useCallback(
    (opts?: { itemSwitch?: boolean }) =>
      canSave ? loadPersistedDraft(draftKey, opts) : loadTemporaryCodeDraft(draftKey, runtime),
    [canSave, draftKey, runtime],
  );

  const [draft, setDraft] = useState<string>(() => loadDraft());
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const signedInRef = useRef(!needsSignIn);
  signedInRef.current = !needsSignIn;
  const ownerRef = useRef(ownerId);
  ownerRef.current = ownerId;
  /**
   * The attempt whose saving access lapsed while its account stayed signed in:
   * a failed /api/billing/me read or an unverified session drops canMark with
   * nobody leaving. Its work rides the temporary store until access returns.
   */
  const lapseRef = useRef<{ attemptKey: string; ownerId: string | null } | null>(null);

  // Reset the machine only on a genuine item/attempt/lock SWITCH — not on the
  // initial mount (the useState initializers above already loaded the draft and
  // phase). `av` is read for the latest value inside but is intentionally
  // omitted from the deps.
  //
  // A key change after mount always restores the stored draft, even when it is
  // only the async variant/auth resolution of the first load: restoring is the
  // side that never loses an attempt.
  const resetKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const attemptKey = `${itemId}|${active}|${draftKey}|${variantKey}|${phaseLock ?? ''}`;
    const key = `${attemptKey}|${canSave}`;
    clearTransition();
    setPhaseTransition(false);
    if (resetKeyRef.current !== null && resetKeyRef.current !== key) {
      // What the editor shows: a keystroke still waiting on its frame is newer.
      const onScreen = draftFrameRef.current ? pendingDraftRef.current : draftRef.current;
      // A keystroke's queued frame would land the previous item's text here.
      if (draftFrameRef.current) {
        window.cancelAnimationFrame(draftFrameRef.current);
        draftFrameRef.current = 0;
      }
      // Saving access lapsed on this same attempt while still signed in. Swapping
      // to the temporary store's empty slot wiped the editor and dropped Recall
      // back to Structure; keep the attempt and its phase, held in that store.
      if (!canSave && signedInRef.current && resetKeyRef.current === `${attemptKey}|true`) {
        saveTemporaryCodeDraft(draftKey, onScreen, runtime);
        if (!phaseLock) savePhase(itemId, variantKey, phaseRef.current, false, runtime);
        lapseRef.current = { attemptKey, ownerId: ownerRef.current };
        setDraft(onScreen);
        resetKeyRef.current = key;
        return;
      }
      const lapse = lapseRef.current;
      lapseRef.current = null;
      // Access came back for that account: what it typed meanwhile is its newest
      // work, so it replaces the copy saved before the lapse instead of losing.
      if (
        canSave &&
        lapse?.attemptKey === attemptKey &&
        lapse.ownerId === ownerRef.current &&
        resetKeyRef.current === `${attemptKey}|false`
      ) {
        if (onScreen !== loadPersistedDraft(draftKey, { itemSwitch: true })) {
          savePersistedDraft(draftKey, onScreen);
        }
        saveTemporaryCodeDraft(draftKey, '', runtime);
        if (!phaseLock) savePhase(itemId, variantKey, phaseRef.current, true, runtime);
        setDraft(onScreen);
        resetKeyRef.current = key;
        return;
      }
      // Signing in from the dialog keeps the page: carry the guest's typed
      // attempt (and the phase it is in) into the account's empty slot instead
      // of swapping it for nothing. An account draft that already exists wins.
      const guestDraft =
        canSave && resetKeyRef.current === `${attemptKey}|false`
          ? loadTemporaryCodeDraft(draftKey, runtime)
          : '';
      if (guestDraft && !loadPersistedDraft(draftKey, { itemSwitch: true })) {
        savePersistedDraft(draftKey, guestDraft);
        saveTemporaryCodeDraft(draftKey, '', runtime);
        if (!phaseLock) savePhase(itemId, variantKey, phaseRef.current, true, runtime);
        setDraft(guestDraft);
        resetKeyRef.current = key;
        return;
      }
      setDraft(loadDraft({ itemSwitch: true }));
      setPhase(phaseLock ?? loadPhase(itemId, variantKey, avRef.current, canSave, runtime));
      // Struggle state is per-attempt: reset counters so a new item starts clean.
      consecutiveFailuresRef.current = 0;
      hintLevelRef.current = 0;
      lastActivityRef.current = Date.now();
      attemptStartRef.current = Date.now();
      emittedStruggleRef.current = '';
      setStruggle(NO_STRUGGLE);
    }
    resetKeyRef.current = key;
  }, [
    loadDraft,
    itemId,
    active,
    draftKey,
    variantKey,
    clearTransition,
    phaseLock,
    canSave,
    runtime,
  ]);

  // Signing out while an attempt is held through a lapse leaves no key change to
  // reset on, and that account's code must not stay up (or carry into the next).
  useEffect(() => {
    if (!needsSignIn || !lapseRef.current) return;
    lapseRef.current = null;
    saveTemporaryCodeDraft(draftKey, '', runtime);
    setDraft('');
  }, [needsSignIn, draftKey, runtime]);

  // Only remount Structure when the item/attempt changes.
  useEffect(() => {
    setReassembleKey((k) => k + 1);
  }, [itemId, active, variantKey]);

  const persistDraft = useCallback(
    (v: string) => {
      if (canSave) savePersistedDraft(draftKey, v);
      else saveTemporaryCodeDraft(draftKey, v, runtime);
      noteActivity();
      pendingDraftRef.current = v;
      if (draftFrameRef.current !== 0) return;
      draftFrameRef.current = window.requestAnimationFrame(() => {
        draftFrameRef.current = 0;
        setDraft(pendingDraftRef.current);
      });
    },
    [canSave, draftKey, noteActivity, runtime],
  );

  useEffect(
    () => () => {
      if (draftFrameRef.current) window.cancelAnimationFrame(draftFrameRef.current);
    },
    [],
  );

  // Reconcile the shared draft key across tabs/windows: another document editing the
  // same attempt writes localStorage and fires a `storage` event here (never in the
  // writing document), so we adopt its value instead of clobbering it on the next save.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!canSave) return;
      if (e.key !== draftKey) return;
      if (e.storageArea && e.storageArea !== globalThis.localStorage) return;
      const next = e.newValue ?? '';
      // This tab's own queued write is older than what the other tab just saved;
      // letting it flush would overwrite that save with the text we now replace.
      cancelPersistedDraftWrite(draftKey);
      if (draftFrameRef.current) {
        window.cancelAnimationFrame(draftFrameRef.current);
        draftFrameRef.current = 0;
      }
      pendingDraftRef.current = next;
      setDraft((cur) => (cur === next ? cur : next));
    };
    globalThis.addEventListener('storage', onStorage);
    return () => globalThis.removeEventListener('storage', onStorage);
  }, [canSave, draftKey]);

  const enterRecall = useCallback(
    (startTimer = true) => {
      setPhaseTransition(true);
      // Resume, don't wipe: keep any in-progress/saved attempt. The only intentional wipe is
      // the explicit "Clear draft" action (⌘⌥⌫ / Session menu). Wiping here silently destroyed
      // typed recall on every re-entry (data loss).
      savePhase(itemId, variantKey, 'recall', canSave, runtime);
      clearReassembleProgress(itemId, variantKey, canSave, runtime);
      scheduleTransition(() => {
        setPhase('recall');
        setPhaseTransition(false);
        if (startTimer) setTimerRunning(true);
      });
    },
    [itemId, variantKey, canSave, runtime, scheduleTransition, setTimerRunning],
  );

  /** Animated, persisted jump to any phase (stepper navigation). */
  const goToPhase = useCallback(
    (target: CodeStudioPhase) => {
      if (phaseLock) return;
      if (target === phase) return;
      // Re-entering recall via the stepper resumes the saved attempt (no wipe) — data loss fix.
      setPhaseTransition(true);
      savePhase(itemId, variantKey, target, canSave, runtime);
      if (target !== 'recall') {
        setTimerRunning(false);
        setTimerSec(0);
      }
      scheduleTransition(() => {
        setPhase(target);
        setPhaseTransition(false);
      });
    },
    [
      phaseLock,
      phase,
      itemId,
      variantKey,
      canSave,
      runtime,
      scheduleTransition,
      setTimerRunning,
      setTimerSec,
    ],
  );

  /** Skip / continue to the next phase in the sequence. */
  const advance = useCallback(() => {
    if (phaseLock) return;
    const target = nextPhase(phase, av);
    if (target === phase) return;
    if (target === 'recall') enterRecall(false);
    else goToPhase(target);
  }, [phaseLock, phase, av, enterRecall, goToPhase]);

  const resetReassemble = useCallback(() => {
    clearReassembleProgress(itemId, variantKey, canSave, runtime);
    savePhase(itemId, variantKey, 'reassemble', canSave, runtime);
    setPhase('reassemble');
    setReassembleKey((k) => k + 1);
    setTimerRunning(false);
    setTimerSec(0);
  }, [itemId, variantKey, canSave, runtime, setTimerRunning, setTimerSec]);

  const onReassembleComplete = useCallback(
    (_placed: CodePiece[], mistakes: number) => {
      const passed = mistakes <= REASSEMBLE_FAILURE_MISTAKES;
      if (canSave) recordAttempt(itemId, passed);
      // A high-mistake reassemble is a struggle signal; a clean one clears it.
      noteRunOutcome(passed);
      if (phaseLock === 'reassemble') return;
      enterRecall(true);
    },
    [canSave, enterRecall, itemId, phaseLock, recordAttempt, noteRunOutcome],
  );

  const savedReassembleProgress = useMemo(() => {
    void reassembleKey;
    return phase === 'reassemble'
      ? loadReassembleProgress(itemId, variantKey, canSave, runtime)
      : null;
  }, [phase, itemId, variantKey, reassembleKey, canSave, runtime]);

  return {
    phase,
    draft,
    persistDraft,
    phaseTransition,
    reassembleKey,
    goToPhase,
    advance,
    resetReassemble,
    onReassembleComplete,
    savedReassembleProgress,
    struggle,
    noteHintLevel,
    noteRunOutcome,
  };
}
