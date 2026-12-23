import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
const LAUNCH_PERSIST_DELAY_MS = 250;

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

export type StudioOverlay = 'settings' | 'shortcuts' | 'end' | null;

interface StudioState {
  stageMode: boolean;
  debriefMode: boolean;
  practiceMode: boolean;
  practiceConfig: InterviewLaunchConfig | null;
  lastSavedAt: number | null;
  saveError: string | null;
  boardSaveError: string | null;
  activeCue: QuestionCue | null;
  overlay: StudioOverlay;
  layoutPrefs: StudioLayoutPrefs;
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

function initialStudioState(): StudioState {
  const storedLaunch = loadLaunchConfig();
  return {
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
}

interface StudioStoreRecord {
  state: StudioState;
  readonly listeners: Set<() => void>;
  pendingLaunch: { config: InterviewLaunchConfig; room: string | null } | null;
  launchTimer: ReturnType<typeof setTimeout> | null;
  liveRubric: readonly RubricCriterion[] | null;
}

const STUDIO_STORE_TOKEN = createRuntimeToken<StudioStoreRecord>('store/interview/studioStore');

function emit(rec: StudioStoreRecord): void {
  for (const listener of [...rec.listeners]) listener();
}

function patch(rec: StudioStoreRecord, partial: Partial<StudioState>): void {
  rec.state = { ...rec.state, ...partial };
  emit(rec);
}

function cancelPendingLaunchPersist(rec: StudioStoreRecord): void {
  rec.pendingLaunch = null;
  if (rec.launchTimer != null) {
    clearTimeout(rec.launchTimer);
    rec.launchTimer = null;
  }
}

function persistLaunchConfig(
  rec: StudioStoreRecord,
  config: InterviewLaunchConfig | null,
  room: string | null,
): void {
  cancelPendingLaunchPersist(rec);
  const store = safeSessionStorage();
  if (!store) return;
  try {
    if (!config) store.removeItem(STUDIO_LAUNCH_STORAGE_KEY);
    else store.setItem(STUDIO_LAUNCH_STORAGE_KEY, JSON.stringify({ room, config }));
  } catch {
    /* session storage may be unavailable */
  }
}

function flushLaunch(rec: StudioStoreRecord): void {
  const pending = rec.pendingLaunch;
  if (!pending) return;
  persistLaunchConfig(rec, pending.config, pending.room);
}

function persistLaunchConfigSoon(
  rec: StudioStoreRecord,
  config: InterviewLaunchConfig,
  room: string | null,
): void {
  rec.pendingLaunch = { config, room };
  if (rec.launchTimer == null) {
    rec.launchTimer = setTimeout(() => flushLaunch(rec), LAUNCH_PERSIST_DELAY_MS);
  }
}

function resetStudioAccountState(rec: StudioStoreRecord): void {
  cancelPendingLaunchPersist(rec);
  rec.liveRubric = null;
  rec.state = {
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
  emit(rec);
}

function recordOf(runtime: AppRuntime): StudioStoreRecord {
  return runtime.get(STUDIO_STORE_TOKEN, (rt) => {
    const rec: StudioStoreRecord = {
      state: initialStudioState(),
      listeners: new Set(),
      pendingLaunch: null,
      launchTimer: null,
      liveRubric: null,
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => flushLaunch(rec));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushLaunch(rec);
      });
    }
    const reset = () => resetStudioAccountState(rec);
    rt.onAccountReset(reset);
    registerAccountSessionReset(reset);
    onAccountStateCleared(reset);
    return rec;
  });
}

export function flushStudioLaunchConfig(runtime: AppRuntime = currentAppRuntime()): void {
  flushLaunch(recordOf(runtime));
}

export function getStudioState(runtime: AppRuntime = currentAppRuntime()): StudioState {
  return recordOf(runtime).state;
}

export function setStageMode(on: boolean, runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  patch(rec, { stageMode: on, debriefMode: on ? false : rec.state.debriefMode });
}

export function setDebriefMode(on: boolean, runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  patch(
    rec,
    on
      ? { debriefMode: true, stageMode: false, activeCue: null }
      : { debriefMode: false, stageMode: rec.state.stageMode },
  );
}

export function startPractice(
  config: InterviewLaunchConfig,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  patch(recordOf(runtime), {
    practiceMode: true,
    practiceConfig: config,
    debriefMode: false,
    stageMode: false,
    activeCue: null,
  });
}

export function endPractice(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  if (!rec.state.practiceMode) return;
  patch(rec, { debriefMode: true, stageMode: false, activeCue: null });
}

export function exitPractice(runtime: AppRuntime = currentAppRuntime()): void {
  patch(recordOf(runtime), {
    practiceMode: false,
    practiceConfig: null,
    debriefMode: false,
    stageMode: false,
    activeCue: null,
  });
}

export function setPrepFocus(focus: PrepFocus, runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  if (rec.state.prepFocus === focus) return;
  patch(rec, { prepFocus: focus });
  try {
    safeLocalStorage()?.setItem(PREP_FOCUS_KEY, focus);
  } catch {
    /* ignore quota */
  }
}

export function markStudioSaved(at = Date.now(), runtime: AppRuntime = currentAppRuntime()): void {
  patch(recordOf(runtime), { lastSavedAt: at, saveError: null });
}

export function resetStudioSaveState(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  if (rec.state.lastSavedAt == null && rec.state.saveError == null) return;
  patch(rec, { lastSavedAt: null, saveError: null });
}

export function markStudioSaveError(msg: string, runtime: AppRuntime = currentAppRuntime()): void {
  patch(recordOf(runtime), { saveError: msg });
}

export function markBoardSaveError(msg: string, runtime: AppRuntime = currentAppRuntime()): void {
  patch(recordOf(runtime), { boardSaveError: msg });
}

export function clearBoardSaveError(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  if (rec.state.boardSaveError == null) return;
  patch(rec, { boardSaveError: null });
}

export function publishStudioRubric(
  rubric: readonly RubricCriterion[] | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  recordOf(runtime).liveRubric = rubric;
}

export function readStudioRubric(
  runtime: AppRuntime = currentAppRuntime(),
): readonly RubricCriterion[] | null {
  return recordOf(runtime).liveRubric;
}

export function setActiveCue(
  cue: QuestionCue | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  patch(recordOf(runtime), { activeCue: cue });
}

export function setStudioOverlay(
  overlay: StudioOverlay,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  patch(recordOf(runtime), { overlay });
}

export function toggleStudioOverlay(
  overlay: Exclude<StudioOverlay, null>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  patch(rec, { overlay: rec.state.overlay === overlay ? null : overlay });
}

export function markCueAsked(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  if (!rec.state.activeCue) return;
  patch(rec, { activeCue: { ...rec.state.activeCue, asked: true } });
}

export function setStudioLaunchConfig(
  config: InterviewLaunchConfig | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  patch(rec, { launchConfig: config, launchRoom: null });
  persistLaunchConfig(rec, config, null);
}

export function scopeStudioLaunchConfig(
  room: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  if (!rec.state.launchConfig || !room || rec.state.launchRoom === room) return;
  patch(rec, { launchRoom: room });
  persistLaunchConfig(rec, rec.state.launchConfig, room);
}

export function patchStudioLaunchConfig(
  partial: Partial<Pick<InterviewLaunchConfig, 'brief' | 'questions' | 'notes' | 'rubric'>>,
  runtime: AppRuntime = currentAppRuntime(),
): InterviewLaunchConfig | null {
  const rec = recordOf(runtime);
  if (!rec.state.launchConfig) return null;
  const next: InterviewLaunchConfig = { ...rec.state.launchConfig, ...partial };
  patch(rec, { launchConfig: next });
  persistLaunchConfigSoon(rec, next, rec.state.launchRoom);
  return next;
}

export function saveLayoutPrefs(
  prefs: Partial<StudioLayoutPrefs>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const rec = recordOf(runtime);
  const next = { ...rec.state.layoutPrefs, ...prefs };
  patch(rec, { layoutPrefs: next });
  try {
    safeLocalStorage()?.setItem(LAYOUT_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}

export function resetLayoutPrefs(runtime: AppRuntime = currentAppRuntime()): void {
  const rec = recordOf(runtime);
  const next = defaultPrefs();
  patch(rec, { layoutPrefs: next });
  try {
    safeLocalStorage()?.setItem(LAYOUT_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}

function subscribeStudio(rec: StudioStoreRecord, l: () => void): () => void {
  rec.listeners.add(l);
  return () => {
    rec.listeners.delete(l);
  };
}

export function useStudioField<K extends keyof StudioState>(key: K): StudioState[K] {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribeStudio(rec, l), [rec]);
  const read = useCallback(() => rec.state[key], [key, rec]);
  return useSyncExternalStore(subscribe, read, read);
}

export function useStudioLaunchDurationMinutes(): number | null {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const subscribe = useCallback((l: () => void) => subscribeStudio(rec, l), [rec]);
  const read = useCallback(
    () => (rec.state.launchConfig ? rec.state.launchConfig.durationMinutes : null),
    [rec],
  );
  return useSyncExternalStore(subscribe, read, read);
}
