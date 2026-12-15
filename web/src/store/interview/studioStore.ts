import { useSyncExternalStore } from 'react';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { PREP_FOCUS_ORDER, type PrepFocus } from '@/lib/canvas/consoleChannels';
import type { StudioLayoutPrefs } from './studioApi';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import type { RubricCriterion } from '@/platform/api/interviewApi';
import { safeLocalStorage, safeSessionStorage } from '@/lib/persistence/safeStorage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const LAYOUT_KEY = STORAGE_KEYS.INTERVIEW_STUDIO_LAYOUT;
const PREP_FOCUS_KEY = STORAGE_KEYS.INTERVIEW_STUDIO_PREP_FOCUS;
export const STUDIO_LAUNCH_STORAGE_KEY = STORAGE_KEYS.INTERVIEW_STUDIO_LAUNCH;

interface StoredLaunchConfig {
  room: string | null;
  config: InterviewLaunchConfig;
}

export interface QuestionCue {
  id: string;
  text: string;
  at: number;
  asked: boolean;
}

/** Exclusive console overlay (sheet/dialog) — one open at a time keeps focus obvious. */
export type StudioOverlay = 'settings' | 'shortcuts' | 'end' | null;

interface StudioState {
  stageMode: boolean;
  debriefMode: boolean;
  /**
   * Solo practice run: a candidate-perspective mock interview with no room and
   * no relay. Kept separate from a live session so chrome can label the run
   * "Practice" and the console can flip to the live channel set without a
   * collab connection. Stays true through the practice debrief.
   */
  practiceMode: boolean;
  /** The launch config snapshot driving the active practice run (cues + clock). */
  practiceConfig: InterviewLaunchConfig | null;
  lastSavedAt: number | null;
  saveError: string | null;
  /**
   * Whiteboard persistence failure. Its own slot, not `saveError`: the board hook
   * and the session provider save on independent schedules, so sharing one slot
   * meant either side's success wiped the other side's live error.
   */
  boardSaveError: string | null;
  activeCue: QuestionCue | null;
  overlay: StudioOverlay;
  layoutPrefs: StudioLayoutPrefs;
  /** Which prep lane is on the board — setup keeps the grid to 2–3 cards. */
  prepFocus: PrepFocus;
  launchConfig: InterviewLaunchConfig | null;
  launchRoom: string | null;
}

const defaultPrefs = (): StudioLayoutPrefs => ({
  preset: 'auto',
  mutedChannels: [],
  maximizedKind: null,
});

function loadPrefs(): StudioLayoutPrefs {
  const store = safeLocalStorage();
  if (!store) return defaultPrefs();
  try {
    const raw = store.getItem(LAYOUT_KEY);
    if (!raw) return defaultPrefs();
    const parsed = JSON.parse(raw) as Partial<StudioLayoutPrefs>;
    return {
      preset: parsed.preset ?? 'auto',
      mutedChannels: Array.isArray(parsed.mutedChannels) ? parsed.mutedChannels : [],
      maximizedKind: parsed.maximizedKind ?? null,
    };
  } catch {
    return defaultPrefs();
  }
}

function loadPrepFocus(): PrepFocus {
  const store = safeLocalStorage();
  if (!store) return 'setup';
  try {
    const raw = store.getItem(PREP_FOCUS_KEY);
    return PREP_FOCUS_ORDER.includes(raw as PrepFocus) ? (raw as PrepFocus) : 'setup';
  } catch {
    return 'setup';
  }
}

function loadLaunchConfig(): StoredLaunchConfig | null {
  const store = safeSessionStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(STUDIO_LAUNCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLaunchConfig>;
    const config = parsed.config;
    if (
      !config ||
      typeof config !== 'object' ||
      !config.brief ||
      !Array.isArray(config.questions) ||
      !Array.isArray(config.rubric) ||
      typeof config.notes !== 'string'
    ) {
      return null;
    }
    return {
      room: typeof parsed.room === 'string' ? parsed.room : null,
      config,
    };
  } catch {
    return null;
  }
}

// Notes patches arrive per keystroke, and each write stringifies the whole
// launch config. Coalesce them; the tab-hide hooks below flush what is pending.
const LAUNCH_PERSIST_DELAY_MS = 250;
let pendingLaunch: { config: InterviewLaunchConfig; room: string | null } | null = null;
let launchTimer: ReturnType<typeof setTimeout> | null = null;

function persistLaunchConfig(config: InterviewLaunchConfig | null, room: string | null) {
  pendingLaunch = null;
  if (launchTimer != null) {
    clearTimeout(launchTimer);
    launchTimer = null;
  }
  const store = safeSessionStorage();
  if (!store) return;
  try {
    if (!config) store.removeItem(STUDIO_LAUNCH_STORAGE_KEY);
    else store.setItem(STUDIO_LAUNCH_STORAGE_KEY, JSON.stringify({ room, config }));
  } catch {
    /* session storage may be unavailable */
  }
}

function persistLaunchConfigSoon(config: InterviewLaunchConfig, room: string | null) {
  pendingLaunch = { config, room };
  if (launchTimer == null) {
    launchTimer = setTimeout(flushStudioLaunchConfig, LAUNCH_PERSIST_DELAY_MS);
  }
}

/** Write a coalesced launch-config patch now. No-op when nothing is pending. */
export function flushStudioLaunchConfig() {
  const pending = pendingLaunch;
  if (!pending) return;
  persistLaunchConfig(pending.config, pending.room);
}

function cancelPendingLaunchPersist() {
  pendingLaunch = null;
  if (launchTimer != null) {
    clearTimeout(launchTimer);
    launchTimer = null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushStudioLaunchConfig);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushStudioLaunchConfig();
  });
}

// Loaders below return their own fallbacks when storage is denied, so this
// module-scope read never touches the throwing global getter directly.
const storedLaunch = loadLaunchConfig();

let state: StudioState = {
  stageMode: false,
  debriefMode: false,
  practiceMode: false,
  practiceConfig: null,
  lastSavedAt: null,
  saveError: null,
  boardSaveError: null,
  activeCue: null,
  overlay: null,
  layoutPrefs: loadPrefs(),
  prepFocus: loadPrepFocus(),
  launchConfig: storedLaunch?.config ?? null,
  launchRoom: storedLaunch?.room ?? null,
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribeStudio(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getStudioState(): StudioState {
  return state;
}

function patch(partial: Partial<StudioState>) {
  state = { ...state, ...partial };
  emit();
}

export function setStageMode(on: boolean) {
  patch({ stageMode: on, debriefMode: on ? false : state.debriefMode });
}

export function setDebriefMode(on: boolean) {
  // A cued question belongs to the live interview: carried into the debrief it
  // reappeared on the next session and linked that session's quick notes to it.
  patch(
    on
      ? { debriefMode: true, stageMode: false, activeCue: null }
      : { debriefMode: false, stageMode: state.stageMode },
  );
}

/**
 * Begin a solo practice run from a launch config. Clears any lingering debrief
 * / stage state so the run starts clean; the run stays flagged until the
 * candidate exits, spanning both the live-style phase and its debrief.
 */
export function startPractice(config: InterviewLaunchConfig) {
  patch({
    practiceMode: true,
    practiceConfig: config,
    debriefMode: false,
    stageMode: false,
    activeCue: null,
  });
}

/**
 * Finish a practice run — hand off to the debrief surface for self-scoring
 * while keeping practiceMode true so chrome stays labelled and the host-tool
 * gate stays open (a practice run has no durable session id to lean on).
 */
export function endPractice() {
  if (!state.practiceMode) return;
  patch({ debriefMode: true, stageMode: false, activeCue: null });
}

/** Leave practice entirely and return the console to its prep phase. */
export function exitPractice() {
  patch({
    practiceMode: false,
    practiceConfig: null,
    debriefMode: false,
    stageMode: false,
    activeCue: null,
  });
}

export function setPrepFocus(focus: PrepFocus) {
  if (state.prepFocus === focus) return;
  patch({ prepFocus: focus });
  try {
    safeLocalStorage()?.setItem(PREP_FOCUS_KEY, focus);
  } catch {
    /* ignore quota */
  }
}

export function markStudioSaved(at = Date.now()) {
  patch({ lastSavedAt: at, saveError: null });
}

/** A different session: the previous one's save stamp and error are not its own. */
export function resetStudioSaveState() {
  if (state.lastSavedAt == null && state.saveError == null) return;
  patch({ lastSavedAt: null, saveError: null });
}

export function markStudioSaveError(msg: string) {
  patch({ saveError: msg });
}

export function markBoardSaveError(msg: string) {
  patch({ boardSaveError: msg });
}

export function clearBoardSaveError() {
  if (state.boardSaveError == null) return;
  patch({ boardSaveError: null });
}

/**
 * The studio session's rubric as last rendered, for code that runs outside
 * React (a board card's "Import scorecard score"). Null with no session.
 */
let liveRubric: readonly RubricCriterion[] | null = null;
export function publishStudioRubric(rubric: readonly RubricCriterion[] | null) {
  liveRubric = rubric;
}
export function readStudioRubric(): readonly RubricCriterion[] | null {
  return liveRubric;
}

export function setActiveCue(cue: QuestionCue | null) {
  patch({ activeCue: cue });
}

export function setStudioOverlay(overlay: StudioOverlay) {
  patch({ overlay });
}

export function toggleStudioOverlay(overlay: Exclude<StudioOverlay, null>) {
  patch({ overlay: state.overlay === overlay ? null : overlay });
}

export function markCueAsked() {
  if (!state.activeCue) return;
  patch({ activeCue: { ...state.activeCue, asked: true } });
}

export function setStudioLaunchConfig(config: InterviewLaunchConfig | null) {
  patch({ launchConfig: config, launchRoom: null });
  persistLaunchConfig(config, null);
}

export function scopeStudioLaunchConfig(room: string | null) {
  if (!state.launchConfig || !room || state.launchRoom === room) return;
  patch({ launchRoom: room });
  persistLaunchConfig(state.launchConfig, room);
}

/** Returns the config it stored (null when there is none), so the caller can recognise its own echo. */
export function patchStudioLaunchConfig(
  partial: Partial<Pick<InterviewLaunchConfig, 'brief' | 'questions' | 'notes' | 'rubric'>>,
): InterviewLaunchConfig | null {
  if (!state.launchConfig) return null;
  const next: InterviewLaunchConfig = { ...state.launchConfig, ...partial };
  patch({ launchConfig: next });
  persistLaunchConfigSoon(next, state.launchRoom);
  return next;
}

export function saveLayoutPrefs(prefs: Partial<StudioLayoutPrefs>) {
  const next = { ...state.layoutPrefs, ...prefs };
  patch({ layoutPrefs: next });
  try {
    safeLocalStorage()?.setItem(LAYOUT_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}

export function resetLayoutPrefs() {
  const next = defaultPrefs();
  patch({ layoutPrefs: next });
  try {
    safeLocalStorage()?.setItem(LAYOUT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

function resetStudioAccountState() {
  cancelPendingLaunchPersist();
  state = {
    stageMode: false,
    debriefMode: false,
    practiceMode: false,
    practiceConfig: null,
    lastSavedAt: null,
    saveError: null,
    boardSaveError: null,
    activeCue: null,
    overlay: null,
    layoutPrefs: defaultPrefs(),
    prepFocus: 'setup',
    launchConfig: null,
    launchRoom: null,
  };
  emit();
}

registerAccountSessionReset(resetStudioAccountState);
onAccountStateCleared(resetStudioAccountState);

/**
 * Subscribe to one field. `patch` replaces the whole state on every write — a
 * save stamp after each session PATCH, a cue, an overlay toggle — so whole-store
 * readers re-rendered on writes they never read. Every field is a primitive or
 * an object `patch` carries over untouched, so Object.is equality is enough.
 */
export function useStudioField<K extends keyof StudioState>(key: K): StudioState[K] {
  const read = () => state[key];
  return useSyncExternalStore(subscribeStudio, read, read);
}

const readLaunchDurationMinutes = () =>
  state.launchConfig ? state.launchConfig.durationMinutes : null;

/** The launch config's duration alone — the config object is rewritten on every Notes keystroke. */
export function useStudioLaunchDurationMinutes(): number | null {
  return useSyncExternalStore(
    subscribeStudio,
    readLaunchDurationMinutes,
    readLaunchDurationMinutes,
  );
}
