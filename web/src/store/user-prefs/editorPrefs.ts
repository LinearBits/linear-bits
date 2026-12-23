import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { clampCodeSplitPct } from '@/lib/editor/resizeSplit';
import {
  clampRecallFontSize,
  isRecallLineHeight,
  RECALL_FONT_DEFAULT,
  type RecallLineHeight,
} from '@/lib/editor/recallEditorSettings';

export interface EditorPrefs {
  vim: boolean;
  wrap: boolean;
  /** Run studio: format after a paste and when an edited editor loses focus. */
  autoFormat: boolean;
  splitPct: number;
  /** Icon-only recall toolbar with editor toggles in the overflow menu. */
  recallCompact: boolean;
  /** Show per-line status dots in the recall editor gutters. */
  lineStatusGutter: boolean;
  /** Keep the reference pane scrolled to the line being typed. */
  followTyping: boolean;
  /** Link manual scrolling between the reference and attempt panes. */
  syncScroll: boolean;
  /** Project the attempt caret onto the reference pane as a live shadow pointer. */
  linkedCursor: boolean;
  /** Show the recall footer/toolbar chrome (collapsible from the "Your attempt" header). */
  recallFooterOpen: boolean;
  /** Recall editor font size in px. */
  fontSize: number;
  /** Recall editor line height preset. */
  lineHeight: RecallLineHeight;
  /** Show line numbers in the recall editor panes. */
  showLineNumbers: boolean;
  /** Wash mismatched / extra / unwritten lines in the recall panes. */
  highlightChanges: boolean;
  /** Ignore leading/trailing whitespace and indentation when diffing the recall attempt. */
  recallIgnoreWhitespace: boolean;
  /** Strict recall: reset the attempt to empty on any typing mistake (reset-on-mistake mode). */
  strictRecall: boolean;
}

const KEY = STORAGE_KEYS.EDITOR_PREFS;
const DEFAULTS: Readonly<EditorPrefs> = {
  vim: false,
  wrap: false,
  autoFormat: true,
  splitPct: 50,
  recallCompact: true,
  lineStatusGutter: true,
  followTyping: true,
  syncScroll: true,
  linkedCursor: true,
  recallFooterOpen: true,
  fontSize: RECALL_FONT_DEFAULT,
  lineHeight: 'normal',
  showLineNumbers: true,
  highlightChanges: true,
  recallIgnoreWhitespace: true,
  strictRecall: false,
};

interface SessionEditorPrefsState {
  prefs: EditorPrefs;
  listeners: Set<() => void>;
}

const SESSION_EDITOR_PREFS_TOKEN = createRuntimeToken<SessionEditorPrefsState>(
  'store/editorPrefs/session',
);

function getSessionEditorPrefsState(runtime: AppRuntime): SessionEditorPrefsState {
  return runtime.get(SESSION_EDITOR_PREFS_TOKEN, () => ({
    prefs: { ...DEFAULTS },
    listeners: new Set(),
  }));
}

function booleanPref(value: unknown, fallback: boolean): boolean {
  return value === undefined ? fallback : value === true;
}

function numberPref(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizePrefs(data: Partial<EditorPrefs> | null | undefined): EditorPrefs {
  if (!data) return { ...DEFAULTS };
  return {
    vim: booleanPref(data.vim, DEFAULTS.vim),
    wrap: booleanPref(data.wrap, DEFAULTS.wrap),
    autoFormat: booleanPref(data.autoFormat, DEFAULTS.autoFormat),
    splitPct: clampCodeSplitPct(numberPref(data.splitPct, DEFAULTS.splitPct)),
    recallCompact: booleanPref(data.recallCompact, DEFAULTS.recallCompact),
    lineStatusGutter: booleanPref(data.lineStatusGutter, DEFAULTS.lineStatusGutter),
    followTyping: booleanPref(data.followTyping, DEFAULTS.followTyping),
    syncScroll: booleanPref(data.syncScroll, DEFAULTS.syncScroll),
    linkedCursor: booleanPref(data.linkedCursor, DEFAULTS.linkedCursor),
    recallFooterOpen: booleanPref(data.recallFooterOpen, DEFAULTS.recallFooterOpen),
    fontSize: clampRecallFontSize(numberPref(data.fontSize, DEFAULTS.fontSize)),
    lineHeight: isRecallLineHeight(data.lineHeight) ? data.lineHeight : DEFAULTS.lineHeight,
    showLineNumbers: booleanPref(data.showLineNumbers, DEFAULTS.showLineNumbers),
    highlightChanges: booleanPref(data.highlightChanges, DEFAULTS.highlightChanges),
    recallIgnoreWhitespace: booleanPref(
      data.recallIgnoreWhitespace,
      DEFAULTS.recallIgnoreWhitespace,
    ),
    strictRecall: booleanPref(data.strictRecall, DEFAULTS.strictRecall),
  };
}

function load(): EditorPrefs {
  const data = readStorageJson(
    KEY,
    null as Partial<EditorPrefs> | null,
    (value): value is Partial<EditorPrefs> => {
      return value !== null && typeof value === 'object';
    },
  );
  return normalizePrefs(data);
}

const store = createSyncStore<EditorPrefs>(KEY, load);

export function loadEditorPrefs(): EditorPrefs {
  return store.get();
}

export function useEditorPrefs(
  saveDefaults = true,
): [EditorPrefs, (patch: Partial<EditorPrefs>) => void] {
  const runtime = useAppRuntime();
  const session = getSessionEditorPrefsState(runtime);
  const persisted = store.use();
  const subscribeSession = useCallback(
    (listener: () => void) => {
      session.listeners.add(listener);
      return () => session.listeners.delete(listener);
    },
    [session],
  );
  const getSessionSnapshot = useCallback(() => session.prefs, [session]);
  const temporary = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => DEFAULTS);
  const set = useCallback(
    (patch: Partial<EditorPrefs>) => {
      if (saveDefaults) {
        store.set(normalizePrefs({ ...store.get(), ...patch }));
      } else {
        session.prefs = normalizePrefs({ ...session.prefs, ...patch });
        for (const listener of session.listeners) listener();
      }
    },
    [saveDefaults, session],
  );
  return [saveDefaults ? persisted : temporary, set];
}
