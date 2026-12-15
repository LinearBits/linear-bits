/**
 * Prep draft store — the single InterviewPrepDraft that every prep canvas card
 * edits. Extracted from StudioPrepState's local useState so N panels stay in
 * sync. Canvas geometry is deliberately NOT here — the launch pipeline never
 * learns the canvas existed.
 */
import { useSyncExternalStore } from 'react';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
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
  // Destructure the override keys out so invalid shapes can't ride the spread.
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

let state: PrepStoreState = { draft: loadDraft(), unconfirmed: [] };

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// The brief fields persist per keystroke and each write stringifies the whole
// draft. Coalesce them like studioStore's launch-config writes; the tab-hide
// hooks below flush what is pending.
const PERSIST_DELAY_MS = 400;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
/** The stored string when the pending batch began, to detect a write from elsewhere. */
let storedAtArm: string | null = null;

function readStoredRaw(): string | null {
  try {
    return safeLocalStorage()?.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function cancelPersist() {
  if (persistTimer == null) return;
  clearTimeout(persistTimer);
  persistTimer = null;
}

function writeDraft() {
  try {
    safeLocalStorage()?.setItem(INTERVIEW_PREP_STORAGE_KEY, JSON.stringify(state.draft));
  } catch {
    /* storage may be unavailable */
  }
}

function persist() {
  if (persistTimer != null) return;
  storedAtArm = readStoredRaw();
  persistTimer = setTimeout(flushPrepDraft, PERSIST_DELAY_MS);
}

function flushPrepDraft() {
  if (persistTimer == null) return;
  cancelPersist();
  // A same-tab hand-off (the Hub writes this key, then navigates here) that
  // landed after these edits began is the newer draft, exactly as it was when
  // every edit wrote immediately.
  if (readStoredRaw() !== storedAtArm) return;
  writeDraft();
}

onPageHidden(flushPrepDraft);

function setState(partial: Partial<PrepStoreState>) {
  state = { ...state, ...partial };
  emit();
}

/** Multi-tab sync: adopt external writes to the prep key from another tab. */
function onStorage(event: StorageEvent) {
  if (event.key !== INTERVIEW_PREP_STORAGE_KEY) return;
  cancelPersist();
  if (event.newValue == null) {
    cachedConfig = null;
    cachedFor = null;
    setState({ draft: defaultInterviewPrepDraft(), unconfirmed: [] });
    return;
  }
  try {
    setState({ draft: normalizePrepDraft(JSON.parse(event.newValue)), unconfirmed: [] });
  } catch {
    /* ignore malformed external writes */
  }
}

function resetPrepDraftInMemory(): void {
  cancelPersist();
  cachedConfig = null;
  cachedFor = null;
  setState({ draft: defaultInterviewPrepDraft(), unconfirmed: [] });
}

registerAccountSessionReset(resetPrepDraftInMemory);
onAccountStateCleared(resetPrepDraftInMemory);

let storageListenerArmed = false;

function subscribePrepDraft(listener: () => void): () => void {
  if (!storageListenerArmed && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
    storageListenerArmed = true;
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPrepDraft(): InterviewPrepDraft {
  return state.draft;
}

export function getPrepUnconfirmed(): UnconfirmedField[] {
  return state.unconfirmed;
}

/** Derived launch config, cached per draft identity so snapshots stay stable. */
let cachedConfig: InterviewLaunchConfig | null = null;
let cachedFor: InterviewPrepDraft | null = null;

export function getPrepConfig(): InterviewLaunchConfig {
  const draft = state.draft;
  if (cachedConfig && cachedFor === draft) return cachedConfig;
  const next = buildInterviewLaunchConfig(draft);
  cachedConfig =
    cachedConfig && cachedFor ? keepUnchangedParts(cachedConfig, cachedFor, next, draft) : next;
  cachedFor = draft;
  return cachedConfig;
}

/**
 * A brief keystroke only changes the title and brief strings. Keep the bank,
 * rubric and agenda from the previous build while the draft fields they derive
 * from are the same references, so selectors on those parts do not re-render.
 */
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

/**
 * Re-read the persisted draft on SPA navigation into prep mode (the 'storage'
 * event only fires across tabs, not within the same tab).
 */
export function reloadPrepDraftFromStorage(): void {
  flushPrepDraft();
  setState({ draft: loadDraft(), unconfirmed: [] });
}

export function setPrepDraft(draft: InterviewPrepDraft): void {
  setState({ draft: normalizePrepDraft(draft) });
  persist();
}

export function updatePrepDraft<K extends keyof InterviewPrepDraft>(
  key: K,
  value: InterviewPrepDraft[K],
): void {
  const unconfirmed = state.unconfirmed.filter((field) => field !== key);
  setState({ draft: { ...state.draft, [key]: value }, unconfirmed });
  persist();
}

export function togglePrepFocus(focus: InterviewFocus): void {
  const current = state.draft.focus;
  const selected = current.includes(focus);
  if (selected && current.length === 1) return;
  const next = selected ? current.filter((item) => item !== focus) : [...current, focus];
  setState({
    draft: { ...state.draft, focus: next },
    unconfirmed: state.unconfirmed.filter((field) => field !== 'focus'),
  });
  persist();
}

export function patchPrepSetting(key: keyof InterviewPrepDraft['settings'], value: boolean): void {
  setState({
    draft: { ...state.draft, settings: { ...state.draft.settings, [key]: value } },
  });
  persist();
}

/**
 * Back to defaults. The prep panel's Reset keeps the link to a booking's saved
 * draft board (`keepBoard`): dropping it made the next launch spend a second
 * board. Account cleanup clears everything.
 */
export function resetPrepDraft(opts?: { keepBoard?: boolean }): void {
  const board = opts?.keepBoard ? state.draft.sessionId : undefined;
  setState({
    draft: { ...defaultInterviewPrepDraft(), ...(board ? { sessionId: board } : {}) },
    unconfirmed: [],
  });
  // Account cleanup resets through here to overwrite a candidate's name on a
  // shared browser, so this write must not wait behind a batch.
  cancelPersist();
  writeDraft();
}

/** Snap an arbitrary duration onto the closest prep-supported step. */
export function nearestPrepDuration(minutes: number): (typeof DURATIONS)[number] {
  return DURATIONS.reduce((best, step) =>
    Math.abs(step - minutes) < Math.abs(best - minutes) ? step : best,
  );
}

/**
 * Apply a console profile's plan (duration + focus) into the draft so applying
 * a profile is genuinely one-click setup. Invalid focus values are dropped; an
 * empty focus keeps the current selection (the draft never loses its last one).
 */
export function applyPrepPlan(plan: { durationMinutes: number; focus: InterviewFocus[] }): void {
  const focus = plan.focus.filter((item) => FOCUS_VALUES.includes(item));
  setState({
    draft: {
      ...state.draft,
      durationMinutes: nearestPrepDuration(plan.durationMinutes),
      ...(focus.length > 0 ? { focus } : {}),
    },
    unconfirmed: state.unconfirmed.filter((field) => field !== 'focus'),
  });
  persist();
}

/* ── Detach & edit (agenda / question bank) ──────────────────────────────── */

export function isAgendaDetached(): boolean {
  return !!state.draft.agendaOverride && state.draft.agendaOverride.length > 0;
}

export function isQuestionsDetached(): boolean {
  return state.draft.questionsOverride != null;
}

/** Fork the current generated agenda into an editable override. */
export function detachAgenda(): void {
  if (isAgendaDetached()) return;
  updatePrepDraft(
    'agendaOverride',
    getPrepConfig().brief.agenda.map((item) => ({ ...item })),
  );
}

export function setAgendaOverride(items: InterviewAgendaItem[]): void {
  updatePrepDraft('agendaOverride', items);
}

/** Discard the fork and return to the auto-generated run of show. */
export function resyncAgenda(): void {
  const draft = { ...state.draft };
  delete draft.agendaOverride;
  setState({ draft });
  persist();
}

/** Fork the current generated bank into an editable override. */
export function detachQuestions(): void {
  if (isQuestionsDetached()) return;
  updatePrepDraft(
    'questionsOverride',
    getPrepConfig().questions.map((question) => ({ ...question })),
  );
}

export function setQuestionsOverride(items: InterviewLaunchQuestion[]): void {
  updatePrepDraft('questionsOverride', items);
}

export function resyncQuestions(): void {
  const draft = { ...state.draft };
  delete draft.questionsOverride;
  setState({ draft });
  persist();
}

/* ── JD autofill support (set by prepAutofill, cleared on edit) ──────────── */

export function markPrepUnconfirmed(fields: UnconfirmedField[]): void {
  setState({ unconfirmed: [...new Set([...state.unconfirmed, ...fields])] });
}

export function confirmPrepAutofill(): void {
  setState({ unconfirmed: [] });
}

/* ── Readiness (drives the header chips + Session launch panel) ──────────── */

export interface PrepReadinessItem {
  id: string;
  label: string;
  detail: string;
  done: boolean;
  /** Prep channel to pan to when the chip is clicked. */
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

/* ── Hooks ───────────────────────────────────────────────────────────────── */

export function usePrepDraft(): InterviewPrepDraft {
  return useSyncExternalStore(subscribePrepDraft, getPrepDraft, getPrepDraft);
}

export function usePrepConfig(): InterviewLaunchConfig {
  return useSyncExternalStore(subscribePrepDraft, getPrepConfig, getPrepConfig);
}

/** One draft field, so a keystroke in another field does not re-render the caller. */
export function usePrepDraftField<K extends keyof InterviewPrepDraft>(
  key: K,
): InterviewPrepDraft[K] {
  const read = () => state.draft[key];
  return useSyncExternalStore(subscribePrepDraft, read, read);
}

/** One launch-config part; `questions` and `durationMinutes` hold still across brief keystrokes. */
export function usePrepConfigField<K extends keyof InterviewLaunchConfig>(
  key: K,
): InterviewLaunchConfig[K] {
  const read = () => getPrepConfig()[key];
  return useSyncExternalStore(subscribePrepDraft, read, read);
}

export function usePrepUnconfirmed(): UnconfirmedField[] {
  return useSyncExternalStore(subscribePrepDraft, getPrepUnconfirmed, getPrepUnconfirmed);
}

/** Test hook — reset module state between specs. */
export function __resetPrepStoreForTests(): void {
  cancelPersist();
  state = { draft: defaultInterviewPrepDraft(), unconfirmed: [] };
  cachedConfig = null;
  cachedFor = null;
  try {
    safeLocalStorage()?.removeItem(INTERVIEW_PREP_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  emit();
}
