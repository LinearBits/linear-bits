import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  readDraftJson,
  scheduleDraftJsonWrite,
} from '@/store/persistence/persistedDraftWriteQueue';
import { recordRunStudioDraft } from '@/store/persistence/codeDrafts';
import { formatRunnableInput } from '@/lib/run';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import { useAuthOptional } from '@/platform/session/authContext';
import { guestSignInsFromThisPage } from '@/hooks/guestMigrationGate';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { CUSTOM_CASE_ID, type RunTestCase } from './runStudioShared';
import { starterStubFor } from './starterStub';
import {
  invalidateRunRecallAttempt,
  isRunRecallAttemptEventFor,
  readRunRecallAttempt,
  RUN_RECALL_ATTEMPT_EVENT,
  startFreshRunRecallAttempt,
} from '@/store/study/runRecallAttempt';

const isString = (value: unknown): value is string => typeof value === 'string';
const isNullableString = (value: unknown): value is string | null =>
  value === null || isString(value);

/**
 * Drafts for viewers who cannot save yet (identity settling, a read-only staff view): they
 * outlive a problem switch, not a reload or the account leaving. Guests and Free save like Pro.
 */
const temporaryRunDrafts = accountScopedMap<string, string>();
const temporaryRunInputs = accountScopedMap<string, string>();
/** Unsaved run buffers kept for this visit. Older problems drop out so a long session cannot retain every solution. */
export const TEMPORARY_RUN_LIMIT = 24;
const temporaryKey = (ownerKey: string, key: string): string => JSON.stringify([ownerKey, key]);

function rememberTemporary(map: Map<string, string>, key: string, value: string): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > TEMPORARY_RUN_LIMIT) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/** Test hook: the maps are module-level and would otherwise leak between cases. */
export function clearTemporaryRunStoresForTests(): void {
  temporaryRunDrafts.clear();
  temporaryRunInputs.clear();
}

function readStoredDraft(draftKey: string, canSave: boolean, ownerKey: string): string | null {
  if (!canSave) return temporaryRunDrafts.get(temporaryKey(ownerKey, draftKey)) ?? null;
  return readDraftJson<string | null>(draftKey, null, isNullableString);
}

function readStoredInput(
  key: string,
  canSave: boolean,
  ownerKey: string,
  fallback: string,
): string {
  if (!canSave) return temporaryRunInputs.get(temporaryKey(ownerKey, key)) ?? fallback;
  return readDraftJson<string>(key, fallback, isString);
}

/** Storage events carry the raw serialized value; the draft key holds a JSON string. */
function decodeDraftValue(raw: string): string | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isString(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export interface RunStudioDraftSideEffects {
  invalidateSuiteEvidence: () => void;
  debugInvalidate: () => void;
  debugReset: () => void;
  clear: () => void;
}

export interface UseRunStudioDraftOptions {
  itemId: string;
  methodKey: string;
  reference: string;
  /** Decides whether a signature stub can be derived for "Start fresh". */
  lang: string;
  inputId: string;
  setInputId: (id: string) => void;
  testCases: RunTestCase[];
  sideEffectsRef: MutableRefObject<RunStudioDraftSideEffects>;
  setTimerRunning: (running: boolean) => void;
  setTimerSec: (sec: number) => void;
  /** Extra UI resets when the solution method / storage keys change. */
  onMethodKeyChange?: () => void;
  /** Called after draft or testcase input mutations (e.g. clear run warnings). */
  onDraftActivity?: () => void;
  /** A fresh recall attempt began: answer-bearing assists must close. */
  onFreshAttempt?: () => void;
  /**
   * `usePersonalizationAccess().canSave`: true saves in this browser (and the
   * account with Pro). False keeps the draft for this visit only. Defaults to true.
   */
  canSave?: boolean;
  /** Synthesized function skeleton used when `reference` is empty (e.g. read-tier preview). */
  fallbackStarter?: string;
}

export function useRunStudioDraft({
  itemId,
  methodKey,
  reference,
  lang,
  inputId,
  setInputId,
  testCases,
  sideEffectsRef,
  setTimerRunning,
  setTimerSec,
  onMethodKeyChange,
  onDraftActivity,
  onFreshAttempt,
  canSave = true,
  fallbackStarter = '',
}: UseRunStudioDraftOptions) {
  const auth = useAuthOptional();
  const ownerKey = JSON.stringify(auth?.profile?.id ?? null);
  const ownerIsGuestRef = useRef(false);
  ownerIsGuestRef.current = !auth?.profile || auth.isAnonymous === true;
  const currentOwnerRef = useRef(ownerKey);
  currentOwnerRef.current = ownerKey;
  const [stateOwnerKey, setStateOwnerKey] = useState(ownerKey);
  const ownerChanged = stateOwnerKey !== ownerKey;
  const draftKey = useMemo(
    () => STORAGE_KEYS.RUN_RECALL_DRAFT(itemId, methodKey),
    [itemId, methodKey],
  );
  const attemptKey = useMemo(
    () => STORAGE_KEYS.RUN_RECALL_ATTEMPT(itemId, methodKey),
    [itemId, methodKey],
  );
  const customInputKey = useMemo(
    () => STORAGE_KEYS.RUN_STDIN(itemId, methodKey),
    [itemId, methodKey],
  );
  const initialCaseId = testCases.some((testCase) => testCase.id === inputId)
    ? inputId
    : (testCases[0]?.id ?? CUSTOM_CASE_ID);

  const starter = useMemo(
    () => (reference.trim() ? starterStubFor(reference, lang) : fallbackStarter),
    [fallbackStarter, lang, reference],
  );
  // Eligibility is intentionally not restored. A server/local draft is useful
  // continuity, but only Start recall in this document can make it mastery-safe.
  const [recallEligible, setRecallEligible] = useState(false);
  const [draft, setDraft] = useState<string>(
    () =>
      // Read inside the initializer: in the hook body these parsed the stored
      // draft on every keystroke only for React to discard the result.
      readStoredDraft(draftKey, canSave, ownerKey) ?? starter,
  );
  const independentMode = !ownerChanged && recallEligible;
  const independentModeRef = useRef(independentMode);
  const freshAttemptIdRef = useRef<string | null>(null);
  const [caseId, setCaseId] = useState(initialCaseId);
  const [customText, setCustomText] = useState<string>(() =>
    readStoredInput(
      customInputKey,
      canSave,
      ownerKey,
      testCases[0] ? formatRunnableInput(testCases[0].input) : '',
    ),
  );

  // Case metadata can arrive after the editor mounts; it must not reset an active run.
  const testCasesRef = useRef(testCases);
  testCasesRef.current = testCases;
  const previousOwnerRef = useRef(ownerKey);
  const setInputIdRef = useRef(setInputId);
  setInputIdRef.current = setInputId;
  const draftRef = useRef(draft);
  const visibleDraft = ownerChanged ? starter : draft;
  const visibleCustomText = ownerChanged
    ? testCases[0]
      ? formatRunnableInput(testCases[0].input)
      : ''
    : customText;
  draftRef.current = visibleDraft;
  const customTextRef = useRef(visibleCustomText);
  customTextRef.current = visibleCustomText;
  independentModeRef.current = independentMode;
  // Edits since the buffers were last loaded from (or written to) their store.
  const draftDirtyRef = useRef(false);
  const customDirtyRef = useRef(false);
  const loadedRef = useRef<{
    identity: string;
    canSave: boolean;
    owner: string;
    guest: boolean;
    scope: string;
    signIns: number;
  } | null>(null);
  // The guest buffer carried into the account, until the learner edits it.
  const carriedGuestDraftRef = useRef<string | null>(null);

  useEffect(() => {
    const identity = JSON.stringify([ownerKey, itemId, methodKey, lang, reference]);
    const scope = JSON.stringify([itemId, methodKey, lang, reference]);
    const previous = loadedRef.current;
    const ownerIsGuest = ownerIsGuestRef.current;
    const signIns = guestSignInsFromThisPage();
    loadedRef.current = {
      identity,
      canSave,
      owner: ownerKey,
      guest: ownerIsGuest,
      scope,
      signIns,
    };
    if (previous && previous.identity === identity && previous.canSave !== canSave) {
      // Only the store changed (access resolved or lapsed mid-visit): same
      // learner, same attempt. Re-reading would swap work typed into the old
      // store for the new store's copy, or for the starter stub. Keep what is
      // on screen and move it across — unless nothing was typed and the account
      // store has its own copy to restore.
      if (!canSave || draftDirtyRef.current) {
        const value = draftRef.current;
        if (canSave) {
          scheduleDraftJsonWrite(draftKey, value);
          if (value !== carriedGuestDraftRef.current) recordRunStudioDraft(draftKey, value);
        } else {
          rememberTemporary(temporaryRunDrafts, temporaryKey(ownerKey, draftKey), value);
        }
        draftDirtyRef.current = false;
      } else {
        const stored = readStoredDraft(draftKey, canSave, ownerKey) ?? starter;
        if (stored !== draftRef.current) {
          freshAttemptIdRef.current = null;
          setRecallEligible(false);
          independentModeRef.current = false;
          setDraft(stored);
          onDraftActivity?.();
          sideEffectsRef.current.invalidateSuiteEvidence();
          sideEffectsRef.current.debugInvalidate();
          sideEffectsRef.current.clear();
        }
      }
      if (!canSave || customDirtyRef.current) {
        const value = customTextRef.current;
        if (canSave) scheduleDraftJsonWrite(customInputKey, value);
        else rememberTemporary(temporaryRunInputs, temporaryKey(ownerKey, customInputKey), value);
        customDirtyRef.current = false;
      } else {
        setCustomText(
          readStoredInput(
            customInputKey,
            canSave,
            ownerKey,
            testCasesRef.current[0] ? formatRunnableInput(testCasesRef.current[0].input) : '',
          ),
        );
      }
      return;
    }
    draftDirtyRef.current = false;
    customDirtyRef.current = false;
    const switchedOwner = previousOwnerRef.current !== ownerKey;
    previousOwnerRef.current = ownerKey;
    const nextRecall = readStoredDraft(draftKey, canSave, ownerKey);
    const nextStarter = starter;
    // Signing in from this page keeps the page: the guest's unsaved buffer
    // moves into the account instead of being swapped for the starter. A draft
    // the account already holds wins, and account-to-account never carries.
    // Only a sign-in made here carries: another tab's sign-in on a shared
    // browser may be a different person.
    const guestOwner =
      previous &&
      previous.guest &&
      !ownerIsGuest &&
      previous.owner !== ownerKey &&
      previous.scope === scope &&
      signIns > previous.signIns
        ? previous.owner
        : null;
    const guestDraft =
      guestOwner !== null
        ? (temporaryRunDrafts.get(temporaryKey(guestOwner, draftKey)) ?? null)
        : null;
    const guestCustom =
      guestOwner !== null
        ? (temporaryRunInputs.get(temporaryKey(guestOwner, customInputKey)) ?? null)
        : null;
    if (guestOwner !== null) {
      temporaryRunDrafts.delete(temporaryKey(guestOwner, draftKey));
      temporaryRunInputs.delete(temporaryKey(guestOwner, customInputKey));
    }
    const carryGuestDraft =
      guestDraft !== null &&
      guestDraft.trim() !== '' &&
      guestDraft !== nextStarter &&
      nextRecall === null;
    const nextDraft = carryGuestDraft ? guestDraft : (nextRecall ?? nextStarter);
    carriedGuestDraftRef.current = carryGuestDraft ? guestDraft : null;
    if (carryGuestDraft) {
      // Local only: stamping the synced row would make it newer than a draft the
      // account keeps on the server, and the hydrate merge would drop that one.
      if (canSave) {
        scheduleDraftJsonWrite(draftKey, guestDraft);
      } else {
        rememberTemporary(temporaryRunDrafts, temporaryKey(ownerKey, draftKey), guestDraft);
        // Access may still be resolving: carry it into the account store then,
        // unless that store turns out to hold this account's own draft.
        draftDirtyRef.current =
          readDraftJson<string | null>(draftKey, null, isNullableString) === null;
      }
    }
    // Restored work is never eligible.
    readRunRecallAttempt(itemId, methodKey);
    freshAttemptIdRef.current = null;
    setDraft(nextDraft);
    setRecallEligible(false);
    independentModeRef.current = false;
    const accountCustom = canSave
      ? readDraftJson<string | null>(customInputKey, null, isNullableString)
      : (temporaryRunInputs.get(temporaryKey(ownerKey, customInputKey)) ?? null);
    if (guestCustom !== null && accountCustom === null) {
      if (canSave) scheduleDraftJsonWrite(customInputKey, guestCustom);
      else
        rememberTemporary(temporaryRunInputs, temporaryKey(ownerKey, customInputKey), guestCustom);
      customDirtyRef.current =
        !canSave && readDraftJson<string | null>(customInputKey, null, isNullableString) === null;
      setCustomText(guestCustom);
    } else {
      setCustomText(
        readStoredInput(
          customInputKey,
          canSave,
          ownerKey,
          testCasesRef.current[0] ? formatRunnableInput(testCasesRef.current[0].input) : '',
        ),
      );
    }
    if (switchedOwner) {
      const firstCaseId = testCasesRef.current[0]?.id ?? CUSTOM_CASE_ID;
      setCaseId(firstCaseId);
      setInputIdRef.current(firstCaseId);
    }
    setStateOwnerKey(ownerKey);
    onMethodKeyChange?.();
    onDraftActivity?.();
    sideEffectsRef.current.debugReset();
    sideEffectsRef.current.invalidateSuiteEvidence();
    sideEffectsRef.current.clear();
  }, [
    canSave,
    customInputKey,
    draftKey,
    attemptKey,
    itemId,
    lang,
    methodKey,
    ownerKey,
    onDraftActivity,
    onMethodKeyChange,
    reference,
    sideEffectsRef,
    starter,
  ]);

  useEffect(() => {
    if (caseId === CUSTOM_CASE_ID) return;
    if (testCases.some((testCase) => testCase.id === inputId)) setCaseId(inputId);
  }, [caseId, inputId, testCases]);

  const visibleCaseId = ownerChanged ? initialCaseId : caseId;
  const selectedCase = testCases.find((testCase) => testCase.id === visibleCaseId) ?? null;

  /**
   * The buffer is the learner's real solution, so it rides the same /api/drafts
   * channel recall drafts use — a cleared buffer is mirrored as `{code: ''}` so
   * the clear stays durable across devices rather than being resurrected by a pull.
   */
  const persistDraft = useCallback(
    (value: string) => {
      if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
      carriedGuestDraftRef.current = null;
      // Coalesced, like the recall editor: `onCodeChange` fires per keystroke and
      // a synchronous localStorage write is a main-thread, disk-backed write —
      // single-digit ms on a multi-KB solution buffer, spent from the input
      // latency budget. `readDraftJson` serves the queued value meanwhile.
      draftDirtyRef.current = true;
      if (!canSave) {
        rememberTemporary(temporaryRunDrafts, temporaryKey(ownerKey, draftKey), value);
        return;
      }
      scheduleDraftJsonWrite(draftKey, value);
      recordRunStudioDraft(draftKey, value);
    },
    [canSave, draftKey, ownerChanged, ownerKey],
  );

  const persistCustomText = useCallback(
    (value: string) => {
      if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
      customDirtyRef.current = true;
      if (canSave) scheduleDraftJsonWrite(customInputKey, value);
      else rememberTemporary(temporaryRunInputs, temporaryKey(ownerKey, customInputKey), value);
    },
    [canSave, customInputKey, ownerChanged, ownerKey],
  );

  /**
   * A draft pulled from the server lands on the storage key under a mounted editor,
   * which would otherwise keep its stale buffer and push it back over the newer one.
   * Adopting it is a code change like any other, so the evidence earned by the code
   * it replaces has to go with it.
   */
  useEffect(() => {
    if (!canSave) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== draftKey) return;
      const next = event.newValue === null ? starter : decodeDraftValue(event.newValue);
      if (next === null || draftRef.current === next) return;
      // A buffer adopted from sync/another document is restored work, not a
      // fresh attempt created here. Never let code arrival grant eligibility.
      freshAttemptIdRef.current = null;
      setRecallEligible(false);
      independentModeRef.current = false;
      setDraft(next);
      onDraftActivity?.();
      sideEffectsRef.current.invalidateSuiteEvidence();
      sideEffectsRef.current.debugInvalidate();
      sideEffectsRef.current.clear();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [canSave, draftKey, lang, onDraftActivity, reference, sideEffectsRef, starter]);

  useEffect(() => {
    const onAttemptChanged = (event: Event) => {
      if (!isRunRecallAttemptEventFor(event, attemptKey)) return;
      const state = readRunRecallAttempt(itemId, methodKey);
      const eligible = state?.eligible === true && state.attemptId === freshAttemptIdRef.current;
      setRecallEligible(eligible);
      independentModeRef.current = eligible;
      if (!eligible) sideEffectsRef.current.invalidateSuiteEvidence();
    };
    window.addEventListener('storage', onAttemptChanged);
    window.addEventListener(RUN_RECALL_ATTEMPT_EVENT, onAttemptChanged);
    return () => {
      window.removeEventListener('storage', onAttemptChanged);
      window.removeEventListener(RUN_RECALL_ATTEMPT_EVENT, onAttemptChanged);
    };
  }, [attemptKey, itemId, methodKey, sideEffectsRef]);

  const onCodeChange = useCallback(
    (value: string) => {
      if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
      setDraft(value);
      persistDraft(value);
      onDraftActivity?.();
      sideEffectsRef.current.invalidateSuiteEvidence();
      sideEffectsRef.current.debugInvalidate();
      sideEffectsRef.current.clear();
    },
    [onDraftActivity, ownerChanged, ownerKey, persistDraft, sideEffectsRef],
  );

  const onCustomChange = useCallback(
    (value: string) => {
      if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
      setCustomText(value);
      persistCustomText(value);
      onDraftActivity?.();
      sideEffectsRef.current.invalidateSuiteEvidence();
      sideEffectsRef.current.debugInvalidate();
      sideEffectsRef.current.clear();
    },
    [onDraftActivity, ownerChanged, ownerKey, persistCustomText, sideEffectsRef],
  );

  const selectCase = useCallback(
    (nextId: string) => {
      if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
      if (nextId === CUSTOM_CASE_ID) {
        if (!customText.trim() && selectedCase) {
          const seed = formatRunnableInput(selectedCase.input);
          setCustomText(seed);
          persistCustomText(seed);
        }
        setCaseId(CUSTOM_CASE_ID);
        setInputId(CUSTOM_CASE_ID);
      } else {
        setCaseId(nextId);
        setInputId(nextId);
      }
      onDraftActivity?.();
      sideEffectsRef.current.debugInvalidate();
      sideEffectsRef.current.clear();
    },
    [
      customText,
      onDraftActivity,
      ownerChanged,
      ownerKey,
      persistCustomText,
      selectedCase,
      setInputId,
      sideEffectsRef,
    ],
  );

  const onLabPick = useCallback(
    (value: unknown) => {
      if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
      const text = formatRunnableInput(value);
      setCustomText(text);
      persistCustomText(text);
      setCaseId(CUSTOM_CASE_ID);
      setInputId(CUSTOM_CASE_ID);
      onDraftActivity?.();
      sideEffectsRef.current.debugInvalidate();
      sideEffectsRef.current.clear();
    },
    [onDraftActivity, ownerChanged, ownerKey, persistCustomText, setInputId, sideEffectsRef],
  );

  const resetRecallToStarter = useCallback(() => {
    if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
    const next = starter;
    setDraft(next);
    persistDraft(next);
    const attempt = next ? startFreshRunRecallAttempt(itemId, methodKey) : null;
    freshAttemptIdRef.current = attempt?.attemptId ?? null;
    const eligible = attempt !== null;
    setRecallEligible(eligible);
    independentModeRef.current = eligible;
    onFreshAttempt?.();
    onDraftActivity?.();
    sideEffectsRef.current.invalidateSuiteEvidence();
    setTimerRunning(false);
    setTimerSec(0);
    sideEffectsRef.current.debugInvalidate();
    sideEffectsRef.current.clear();
  }, [
    itemId,
    methodKey,
    onDraftActivity,
    onFreshAttempt,
    ownerChanged,
    ownerKey,
    persistDraft,
    setTimerRunning,
    setTimerSec,
    sideEffectsRef,
    starter,
  ]);

  const startRecallAttempt = useCallback(() => {
    if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
    if (
      draftRef.current.trim() &&
      draftRef.current !== reference &&
      !window.confirm('Start fresh and replace the current editor draft?')
    ) {
      return;
    }
    const stub = starter;
    setDraft(stub);
    persistDraft(stub);
    const attempt = stub ? startFreshRunRecallAttempt(itemId, methodKey) : null;
    freshAttemptIdRef.current = attempt?.attemptId ?? null;
    const eligible = attempt !== null;
    setRecallEligible(eligible);
    independentModeRef.current = eligible;
    onFreshAttempt?.();
    onDraftActivity?.();
    sideEffectsRef.current.invalidateSuiteEvidence();
    setTimerSec(0);
    setTimerRunning(true);
    sideEffectsRef.current.debugInvalidate();
    sideEffectsRef.current.clear();
  }, [
    itemId,
    methodKey,
    onDraftActivity,
    onFreshAttempt,
    ownerChanged,
    ownerKey,
    persistDraft,
    reference,
    setTimerRunning,
    setTimerSec,
    sideEffectsRef,
    starter,
  ]);

  const markReferenceRevealed = useCallback(() => {
    if (ownerChanged || currentOwnerRef.current !== ownerKey) return;
    invalidateRunRecallAttempt(itemId, methodKey, 'reference');
    setRecallEligible(false);
    independentModeRef.current = false;
    sideEffectsRef.current.invalidateSuiteEvidence();
  }, [itemId, methodKey, ownerChanged, ownerKey, sideEffectsRef]);

  return {
    draft: visibleDraft,
    draftRef,
    starterAvailable: starter !== '',
    independentMode,
    independentModeRef,
    caseId: visibleCaseId,
    customText: visibleCustomText,
    selectedCase,
    onCodeChange,
    onCustomChange,
    selectCase,
    onLabPick,
    resetRecallToStarter,
    startRecallAttempt,
    markReferenceRevealed,
    resetToSolution: resetRecallToStarter,
    startIndependentAttempt: startRecallAttempt,
  };
}
