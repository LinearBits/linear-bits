/**
 * Prep draft store — the single InterviewPrepDraft that every prep canvas card
 * edits. Extracted from StudioPrepState's local useState so N panels stay in
 * sync. Canvas geometry is deliberately NOT here — the launch pipeline never
 * learns the canvas existed.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import {
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
  INTERVIEW_PREP_STORAGE_KEY,
  type InterviewAgendaItem,
  type InterviewFocus,
  type InterviewLaunchConfig,
  type InterviewLaunchQuestion,
  type InterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import { countLabel } from '@/lib/utils/plural';

const DURATIONS = [30, 45, 60, 90] as const;
export const PREP_DURATIONS = DURATIONS;

/** Brief fields auto-filled from a dropped JD, awaiting the host's review. */
export type UnconfirmedField = 'role' | 'company' | 'objective' | 'focus';

interface PrepStoreState {
  draft: InterviewPrepDraft;
  /** Fields populated by JD autofill and not yet touched by the host. */
  unconfirmed: UnconfirmedField[];
}

const FOCUS_VALUES: InterviewFocus[] = ['coding', 'system-design', 'behavioral'];
const PERSIST_DELAY_MS = 400;

function validAgendaOverride(raw: unknown): InterviewAgendaItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw.filter(
    (item): item is InterviewAgendaItem =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as InterviewAgendaItem).id === 'string' &&
      typeof (item as InterviewAgendaItem).label === 'string' &&
      typeof (item as InterviewAgendaItem).minutes === 'number' &&
      (item as InterviewAgendaItem).minutes > 0,
  );
  return items.length > 0 ? items : undefined;
}

function validQuestionsOverride(raw: unknown): InterviewLaunchQuestion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter(
    (item): item is InterviewLaunchQuestion =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as InterviewLaunchQuestion).id === 'string' &&
      typeof (item as InterviewLaunchQuestion).text === 'string',
  );
}

/** Coerce partial/untrusted stored data into a complete draft (never throws). */
export function normalizePrepDraft(raw: unknown): InterviewPrepDraft {
  const fallback = defaultInterviewPrepDraft();
  if (!raw || typeof raw !== 'object') return fallback;
  const saved = raw as Partial<InterviewPrepDraft>;
  const focus = Array.isArray(saved.focus)
    ? saved.focus.filter((item): item is InterviewFocus =>
        FOCUS_VALUES.includes(item as InterviewFocus),
      )
    : fallback.focus;
  const agendaOverride = validAgendaOverride(saved.agendaOverride);
  const questionsOverride = validQuestionsOverride(saved.questionsOverride);
  const { agendaOverride: _a, questionsOverride: _q, sessionId: _s, ...rest } = saved;
  const sessionId =
    typeof saved.sessionId === 'string' && saved.sessionId.trim() ? saved.sessionId.trim() : '';
  return {
    ...fallback,
    ...rest,
    durationMinutes: DURATIONS.includes(saved.durationMinutes as (typeof DURATIONS)[number])
      ? saved.durationMinutes!
      : fallback.durationMinutes,
    focus: focus.length > 0 ? focus : fallback.focus,
    settings: { ...fallback.settings, ...saved.settings },
    ...(agendaOverride ? { agendaOverride } : {}),
    ...(questionsOverride ? { questionsOverride } : {}),
    ...(sessionId ? { sessionId } : {}),
  };
}

function loadDraft(): InterviewPrepDraft {
  const store = safeLocalStorage();
  if (!store) return defaultInterviewPrepDraft();
  try {
    const raw = store.getItem(INTERVIEW_PREP_STORAGE_KEY);
    if (!raw) return defaultInterviewPrepDraft();
    return normalizePrepDraft(JSON.parse(raw));
  } catch {
    return defaultInterviewPrepDraft();
  }
}

function readStoredRaw(): string | null {
  try {
    return safeLocalStorage()?.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

interface PrepDraftStoreRecord {
  state: PrepStoreState;
  readonly listeners: Set<() => void>;
  persistTimer: ReturnType<typeof setTimeout> | null;
  storedAtArm: string | null;
  storageListenerArmed: boolean;
  cachedConfig: InterviewLaunchConfig | null;
  cachedFor: InterviewPrepDraft | null;
}

const PREP_DRAFT_STORE_TOKEN = createRuntimeToken<PrepDraftStoreRecord>(
  'store/interview/prepDraftStore',
);

function emit(rec: PrepDraftStoreRecord): void {
  for (const listener of [...rec.listeners]) listener();
}

function setState(rec: PrepDraftStoreRecord, partial: Partial<PrepStoreState>): void {
  rec.state = { ...rec.state, ...partial };
  emit(rec);
}

function cancelPersist(rec: PrepDraftStoreRecord): void {
  if (rec.persistTimer == null) return;
  clearTimeout(rec.persistTimer);
  rec.persistTimer = null;
}

function writeDraft(rec: PrepDraftStoreRecord): void {
  try {
    safeLocalStorage()?.setItem(INTERVIEW_PREP_STORAGE_KEY, JSON.stringify(rec.state.draft));
  } catch {
    /* storage may be unavailable */
  }
}

function flushPrepDraft(rec: PrepDraftStoreRecord): void {
  if (rec.persistTimer == null) return;
  cancelPersist(rec);
  if (readStoredRaw() !== rec.storedAtArm) return;
  writeDraft(rec);
}

function persist(rec: PrepDraftStoreRecord): void {
  if (rec.persistTimer != null) return;
  rec.storedAtArm = readStoredRaw();
  rec.persistTimer = setTimeout(() => flushPrepDraft(rec), PERSIST_DELAY_MS);
}

function clearPersistedDraft(): void {
  try {
    safeLocalStorage()?.removeItem(INTERVIEW_PREP_STORAGE_KEY);
  } catch (error) {
    console.warn('[interview] could not clear persisted prep draft:', error);
  }
}

function resetInMemory(rec: PrepDraftStoreRecord): void {
  cancelPersist(rec);
  clearPersistedDraft();
  rec.storedAtArm = null;
  rec.cachedConfig = null;
  rec.cachedFor = null;
  setState(rec, { draft: defaultInterviewPrepDraft(), unconfirmed: [] });
}

function recordOf(runtime: AppRuntime): PrepDraftStoreRecord {
  return runtime.get(PREP_DRAFT_STORE_TOKEN, (rt) => {
    const rec: PrepDraftStoreRecord = {
      state: { draft: loadDraft(), unconfirmed: [] },
      listeners: new Set(),
      persistTimer: null,
      storedAtArm: null,
      storageListenerArmed: false,
      cachedConfig: null,
      cachedFor: null,
    };
    onPageHidden(() => flushPrepDraft(rec));
    rt.onAccountReset(() => resetInMemory(rec));
    onAccountStateCleared(() => resetInMemory(rec));
    return rec;
  });
}

function subscribePrepDraft(rec: PrepDraftStoreRecord, listener: () => void): () => void {
  if (!rec.storageListenerArmed && typeof window !== 'undefined') {
    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key !== INTERVIEW_PREP_STORAGE_KEY) return;
      cancelPersist(rec);
      if (event.newValue == null) {
        rec.cachedConfig = null;
        rec.cachedFor = null;
        setState(rec, { draft: defaultInterviewPrepDraft(), unconfirmed: [] });
        return;
      }
      try {
        setState(rec, { draft: normalizePrepDraft(JSON.parse(event.newValue)), unconfirmed: [] });
      } catch {
        /* ignore malformed external writes */
      }
    });
    rec.storageListenerArmed = true;
  }
  rec.listeners.add(listener);
  return () => {
    rec.listeners.delete(listener);
  };
}

export function getPrepDraft(runtime: AppRuntime = currentAppRuntime()): InterviewPrepDraft {
  return recordOf(runtime).state.draft;
}

export function getPrepUnconfirmed(runtime: AppRuntime = currentAppRuntime()): UnconfirmedField[] {
  return recordOf(runtime).state.unconfirmed;
}

function keepUnchangedParts(
  prev: InterviewLaunchConfig,
  before: InterviewPrepDraft,
  next: InterviewLaunchConfig,
  draft: InterviewPrepDraft,
): InterviewLaunchConfig {
  if (before.focus !== draft.focus) return next;
  const sameAgenda =
    before.agendaOverride === draft.agendaOverride &&
    before.durationMinutes === draft.durationMinutes;
  return {
    ...next,
    questions:
      before.questionsOverride === draft.questionsOverride ? prev.questions : next.questions,
    rubric: prev.rubric,
    brief: {
      ...next.brief,
      focus: prev.brief.focus,
      agenda: sameAgenda ? prev.brief.agenda : next.brief.agenda,
    },
  };
}

export function getPrepConfig(runtime: AppRuntime = currentAppRuntime()): InterviewLaunchConfig {
  const rec = recordOf(runtime);
  const draft = rec.state.draft;
  if (rec.cachedConfig && rec.cachedFor === draft) return rec.cachedConfig;
  const next = buildInterviewLaunchConfig(draft);
  rec.cachedConfig =
    rec.cachedConfig && rec.cachedFor
      ? keepUnchangedParts(rec.cachedConfig, rec.cachedFor, next, draft)
      : next;
  rec.cachedFor = draft;
  return rec.cachedConfig;
}

export function reloadPrepDraftFromStorage(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  flushPrepDraft(rec);
  setState(rec, { draft: loadDraft(), unconfirmed: [] });
}

export function setPrepDraft(
  draft: InterviewPrepDraft,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  setState(rec, { draft: normalizePrepDraft(draft) });
  persist(rec);
}

export function updatePrepDraft<K extends keyof InterviewPrepDraft>(
  key: K,
  value: InterviewPrepDraft[K],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  const unconfirmed = rec.state.unconfirmed.filter((field) => field !== key);
  setState(rec, { draft: { ...rec.state.draft, [key]: value }, unconfirmed });
  persist(rec);
}

export function togglePrepFocus(
  focus: InterviewFocus,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  const current = rec.state.draft.focus;
  const selected = current.includes(focus);
  if (selected && current.length === 1) return;
  const next = selected ? current.filter((item) => item !== focus) : [...current, focus];
  setState(rec, {
    draft: { ...rec.state.draft, focus: next },
    unconfirmed: rec.state.unconfirmed.filter((field) => field !== 'focus'),
  });
  persist(rec);
}

export function patchPrepSetting(
  key: keyof InterviewPrepDraft['settings'],
  value: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  setState(rec, {
    draft: { ...rec.state.draft, settings: { ...rec.state.draft.settings, [key]: value } },
  });
  persist(rec);
}

export function resetPrepDraft(
  opts?: { keepBoard?: boolean },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  const board = opts?.keepBoard ? rec.state.draft.sessionId : undefined;
  setState(rec, {
    draft: { ...defaultInterviewPrepDraft(), ...(board ? { sessionId: board } : {}) },
    unconfirmed: [],
  });
  cancelPersist(rec);
  writeDraft(rec);
}

export function nearestPrepDuration(minutes: number): (typeof DURATIONS)[number] {
  return DURATIONS.reduce((best, step) =>
    Math.abs(step - minutes) < Math.abs(best - minutes) ? step : best,
  );
}

export function applyPrepPlan(
  plan: { durationMinutes: number; focus: InterviewFocus[] },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  const focus = plan.focus.filter((item) => FOCUS_VALUES.includes(item));
  setState(rec, {
    draft: {
      ...rec.state.draft,
      durationMinutes: nearestPrepDuration(plan.durationMinutes),
      ...(focus.length > 0 ? { focus } : {}),
    },
    unconfirmed: rec.state.unconfirmed.filter((field) => field !== 'focus'),
  });
  persist(rec);
}

export function isAgendaDetached(runtime: AppRuntime = currentAppRuntime()): boolean {
  const draft = getPrepDraft(runtime);
  return !!draft.agendaOverride && draft.agendaOverride.length > 0;
}

export function isQuestionsDetached(runtime: AppRuntime = currentAppRuntime()): boolean {
  return getPrepDraft(runtime).questionsOverride != null;
}

export function detachAgenda(runtime: AppRuntime = currentAppRuntime()): void {
  if (isAgendaDetached(runtime)) return;
  updatePrepDraft(
    'agendaOverride',
    getPrepConfig(runtime).brief.agenda.map((item) => ({ ...item })),
    runtime,
  );
}

export function setAgendaOverride(
  items: InterviewAgendaItem[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  updatePrepDraft('agendaOverride', items, runtime);
}

export function resyncAgenda(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  const draft = { ...rec.state.draft };
  delete draft.agendaOverride;
  setState(rec, { draft });
  persist(rec);
}

export function detachQuestions(runtime: AppRuntime = currentAppRuntime()): void {
  if (isQuestionsDetached(runtime)) return;
  updatePrepDraft(
    'questionsOverride',
    getPrepConfig(runtime).questions.map((question) => ({ ...question })),
    runtime,
  );
}

export function setQuestionsOverride(
  items: InterviewLaunchQuestion[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  updatePrepDraft('questionsOverride', items, runtime);
}

export function resyncQuestions(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  const draft = { ...rec.state.draft };
  delete draft.questionsOverride;
  setState(rec, { draft });
  persist(rec);
}

export function markPrepUnconfirmed(
  fields: UnconfirmedField[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  setState(rec, { unconfirmed: [...new Set([...rec.state.unconfirmed, ...fields])] });
}

export function confirmPrepAutofill(runtime: AppRuntime = currentAppRuntime()): void {
  setState(recordOf(runtime), { unconfirmed: [] });
}

export interface PrepReadinessItem {
  id: string;
  label: string;
  detail: string;
  done: boolean;
  panelKind: string;
}

export function computePrepReadiness(
  draft: InterviewPrepDraft,
  config: InterviewLaunchConfig,
): PrepReadinessItem[] {
  return [
    {
      id: 'role',
      label: 'Role context',
      detail: draft.role.trim() || 'Add the role being evaluated',
      done: draft.role.trim().length > 0,
      panelKind: 'prep-brief',
    },
    {
      id: 'objective',
      label: 'Decision objective',
      detail: draft.objective.trim() || 'Define the decision this room supports',
      done: draft.objective.trim().length > 0,
      panelKind: 'prep-brief',
    },
    {
      id: 'questions',
      label: 'Question bank',
      detail: `${countLabel(config.questions.length, 'prompt')} ready`,
      done: config.questions.length >= 3,
      panelKind: 'prep-questions',
    },
    {
      id: 'rubric',
      label: 'Structured scorecard',
      detail: `${config.rubric.length} evidence-based criteria`,
      done: config.rubric.length >= 4,
      panelKind: 'prep-loop',
    },
    {
      id: 'safe-defaults',
      label: 'Candidate-safe defaults',
      detail:
        draft.settings.hideHints && draft.settings.hideSolutions
          ? 'Hints and solutions stay private'
          : 'Review visibility controls',
      done: draft.settings.hideHints && draft.settings.hideSolutions,
      panelKind: 'prep-defaults',
    },
  ];
}

export function usePrepDraft(): InterviewPrepDraft {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribePrepDraft(rec, l), [rec]);
  const read = useCallback(() => rec.state.draft, [rec]);
  return useSyncExternalStore(subscribe, read, read);
}

export function usePrepConfig(): InterviewLaunchConfig {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribePrepDraft(rec, l), [rec]);
  const read = useCallback(() => getPrepConfig(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

export function usePrepDraftField<K extends keyof InterviewPrepDraft>(
  key: K,
): InterviewPrepDraft[K] {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribePrepDraft(rec, l), [rec]);
  const read = useCallback(() => rec.state.draft[key], [key, rec]);
  return useSyncExternalStore(subscribe, read, read);
}

export function usePrepConfigField<K extends keyof InterviewLaunchConfig>(
  key: K,
): InterviewLaunchConfig[K] {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribePrepDraft(rec, l), [rec]);
  const read = useCallback(() => getPrepConfig(runtime)[key], [key, runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

export function usePrepUnconfirmed(): UnconfirmedField[] {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribePrepDraft(rec, l), [rec]);
  const read = useCallback(() => rec.state.unconfirmed, [rec]);
  return useSyncExternalStore(subscribe, read, read);
}

export function __resetPrepStoreForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  cancelPersist(rec);
  rec.state = { draft: defaultInterviewPrepDraft(), unconfirmed: [] };
  rec.cachedConfig = null;
  rec.cachedFor = null;
  try {
    safeLocalStorage()?.removeItem(INTERVIEW_PREP_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  emit(rec);
}
