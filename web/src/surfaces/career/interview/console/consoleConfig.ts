/**
 * Interview console configuration — the single grouped surface for everything
 * customizable about the console: which scorecard template, which analysis
 * engine, and which feature modules are enabled. Persisted locally and exposed
 * through a tiny useSyncExternalStore slice (mirrors studioStore's shape).
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { DEFAULT_ANALYSIS_PROVIDER_ID } from './analysis/analysisProvider';
import { DEFAULT_RUBRIC_TEMPLATE_ID } from './logic/rubricTemplates';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readStored, writeStored } from '@/lib/persistence/studioStorage';

const CONFIG_KEY = STORAGE_KEYS.INTERVIEW_CONSOLE_CONFIG;

export type FeatureKey =
  | 'resumeAnalysis'
  | 'questionExtraction'
  | 'questionLibrary'
  | 'followUps'
  | 'coverage'
  | 'scorecardTemplates'
  | 'timestampedNotes'
  | 'debrief'
  | 'timeboxing'
  | 'templates'
  | 'audioRecording'
  | 'quickNotes'
  | 'nextQuestion'
  | 'agendaPacing'
  | 'coverageNudge'
  | 'recordingLibrary'
  | 'noteThreads'
  | 'practiceMode';

export type FeatureGroup =
  | 'Prep & Intelligence'
  | 'Question Toolkit'
  | 'Evaluation'
  | 'Recording & Capture'
  | 'Pacing & Config';

export interface FeatureMeta {
  key: FeatureKey;
  label: string;
  description: string;
  group: FeatureGroup;
}

/** Grouped catalog of the console features — drives the settings UI and keeps groups clear. */
export const FEATURE_CATALOG: FeatureMeta[] = [
  {
    key: 'resumeAnalysis',
    label: 'JD insights',
    description: 'Offline analysis of a pasted job description — gaps, probes, and highlights.',
    group: 'Prep & Intelligence',
  },
  {
    key: 'questionExtraction',
    label: 'Question extraction',
    description: 'Generate probing questions from the pasted job description.',
    group: 'Prep & Intelligence',
  },
  {
    key: 'questionLibrary',
    label: 'Question library',
    description: 'Searchable, categorized bank of curated interview questions.',
    group: 'Question Toolkit',
  },
  {
    key: 'followUps',
    label: 'Follow-up suggestions',
    description: 'Sharper probes for the active question.',
    group: 'Question Toolkit',
  },
  {
    key: 'coverage',
    label: 'Coverage tracker',
    description: 'Planned-vs-asked and per-category coverage.',
    group: 'Question Toolkit',
  },
  {
    key: 'nextQuestion',
    label: 'Next-question cue',
    description:
      'One-click suggestion for the next unasked question, weighted toward uncovered categories.',
    group: 'Question Toolkit',
  },
  {
    key: 'scorecardTemplates',
    label: 'Scorecard templates',
    description: 'Weighted rubric templates with a live overall score + recommendation.',
    group: 'Evaluation',
  },
  {
    key: 'timestampedNotes',
    label: 'Timestamped notes',
    description: 'Notes anchored to the timeline beat + active question, with tags.',
    group: 'Evaluation',
  },
  {
    key: 'noteThreads',
    label: 'Question note threads',
    description: 'Notes grouped under the question they answer.',
    group: 'Evaluation',
  },
  {
    key: 'debrief',
    label: 'Evaluation summary',
    description: 'One-click structured markdown debrief.',
    group: 'Evaluation',
  },
  {
    key: 'audioRecording',
    label: 'Audio recording',
    description:
      'Record your microphone with pause/resume, live level meter, playback, and download.',
    group: 'Recording & Capture',
  },
  {
    key: 'quickNotes',
    label: 'Quick capture',
    description: 'Jot a timestamped private note from the header without leaving the flow.',
    group: 'Recording & Capture',
  },
  {
    key: 'recordingLibrary',
    label: 'Recording library',
    description: 'Saved audio takes per session, ready to revisit.',
    group: 'Recording & Capture',
  },
  {
    key: 'timeboxing',
    label: 'Section timeboxing',
    description: 'Per-agenda-section budgets with over-time alerts.',
    group: 'Pacing & Config',
  },
  {
    key: 'agendaPacing',
    label: 'Agenda pacing',
    description: 'Live current-section tracker with an over-time warning while the clock runs.',
    group: 'Pacing & Config',
  },
  {
    key: 'coverageNudge',
    label: 'Coverage nudges',
    description: 'Late-session reminder when a planned question category is still untouched.',
    group: 'Pacing & Config',
  },
  {
    key: 'practiceMode',
    label: 'Practice mode',
    description: 'Solo mock-interview run-through of the full loop.',
    group: 'Pacing & Config',
  },
  {
    key: 'templates',
    label: 'Console profiles',
    description: 'Save/load the whole console setup as a named profile.',
    group: 'Pacing & Config',
  },
];

const FEATURE_KEYS = FEATURE_CATALOG.map((f) => f.key);

export interface InterviewConsoleConfig {
  rubricTemplateId: string;
  analysisProviderId: string;
  features: Record<FeatureKey, boolean>;
}

function allFeatures(enabled: boolean): Record<FeatureKey, boolean> {
  return FEATURE_KEYS.reduce(
    (acc, key) => {
      acc[key] = enabled;
      return acc;
    },
    {} as Record<FeatureKey, boolean>,
  );
}

export function defaultConsoleConfig(): InterviewConsoleConfig {
  return {
    rubricTemplateId: DEFAULT_RUBRIC_TEMPLATE_ID,
    analysisProviderId: DEFAULT_ANALYSIS_PROVIDER_ID,
    features: allFeatures(true),
  };
}

/** Coerce partial/untrusted stored data into a complete config (never throws). */
export function normalizeConsoleConfig(raw: unknown): InterviewConsoleConfig {
  const base = defaultConsoleConfig();
  if (!raw || typeof raw !== 'object') return base;
  const input = raw as Partial<InterviewConsoleConfig>;
  const features = { ...base.features };
  if (input.features && typeof input.features === 'object') {
    for (const key of FEATURE_KEYS) {
      const v = (input.features as Record<string, unknown>)[key];
      if (typeof v === 'boolean') features[key] = v;
    }
  }
  return {
    rubricTemplateId:
      typeof input.rubricTemplateId === 'string' ? input.rubricTemplateId : base.rubricTemplateId,
    analysisProviderId:
      typeof input.analysisProviderId === 'string'
        ? input.analysisProviderId
        : base.analysisProviderId,
    features,
  };
}

interface ConsoleConfigStore {
  state: InterviewConsoleConfig;
  listeners: Set<() => void>;
}

const CONSOLE_CONFIG_TOKEN = createRuntimeToken<ConsoleConfigStore>('career/console-config');

function readInitialConsoleConfig(): InterviewConsoleConfig {
  return typeof window !== 'undefined'
    ? readStored('local', CONFIG_KEY, (raw) => normalizeConsoleConfig(raw), defaultConsoleConfig)
    : defaultConsoleConfig();
}

function configStoreOf(runtime: AppRuntime): ConsoleConfigStore {
  return runtime.get(CONSOLE_CONFIG_TOKEN, (rt) => {
    const store: ConsoleConfigStore = { state: readInitialConsoleConfig(), listeners: new Set() };
    const reset = () => {
      store.state = defaultConsoleConfig();
      store.listeners.forEach((l) => l());
    };
    registerAccountSessionReset(reset);
    onAccountStateCleared(reset);
    rt.onAccountReset(reset);
    return store;
  });
}

function persistConfig(state: InterviewConsoleConfig) {
  writeStored('local', CONFIG_KEY, state);
}

export function getConsoleConfig(
  runtime: AppRuntime = currentAppRuntime(),
): InterviewConsoleConfig {
  return configStoreOf(runtime).state;
}

export function setConsoleConfig(
  next: InterviewConsoleConfig,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const normalized = normalizeConsoleConfig(next);
  const store = configStoreOf(runtime);
  store.state = normalized;
  persistConfig(normalized);
  store.listeners.forEach((l) => l());
}

export function patchConsoleConfig(
  partial: Partial<InterviewConsoleConfig>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const base = getConsoleConfig(runtime);
  setConsoleConfig(
    { ...base, ...partial, features: { ...base.features, ...partial.features } },
    runtime,
  );
}

export function setFeatureEnabled(
  key: FeatureKey,
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const base = getConsoleConfig(runtime);
  patchConsoleConfig({ features: { ...base.features, [key]: enabled } }, runtime);
}

export function resetConsoleConfig(runtime: AppRuntime = currentAppRuntime()): void {
  setConsoleConfig(defaultConsoleConfig(), runtime);
}

export function useConsoleConfig(): InterviewConsoleConfig {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (l: () => void) => {
      const { listeners } = configStoreOf(runtime);
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    [runtime],
  );
  const read = useCallback(() => configStoreOf(runtime).state, [runtime]);
  return useSyncExternalStore(subscribe, read, defaultConsoleConfig);
}

/** Convenience hook: is a given feature turned on? */
export function useFeatureEnabled(key: FeatureKey): boolean {
  return useConsoleConfig().features[key] !== false;
}
