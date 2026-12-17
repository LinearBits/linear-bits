import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Item } from '@/content';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import type { RunResult } from '@/lib/run';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import type { EditorPrefs } from '@/store/user-prefs';
import type { DebugSessionState } from './useDebugSession';
import type { RunTestCase, SuiteReport } from './runStudioShared';
import type { useRunStudioAccess } from './useRunStudioAccess';
import type { useRunStudioActions } from './useRunStudioActions';
import type { TrustedVerificationState } from './useRunStudioController';
import type { useRunStudioDerivedState } from './useRunStudioDerivedState';

export type PreparedProgramState =
  { ok: true; program: { entrypoint: string; harness: string } } | { ok: false; error: string };

export type ParsedInputState = { ok: true; value: unknown } | { ok: false; error: string };

export interface RunStudioStateValue {
  readonly item: Item;
  readonly lang: string;
  readonly theme: 'dark' | 'light' | undefined;
  readonly themePreset: string;
  readonly reference: string;
  readonly variants: CodeVariant[];
  readonly proSolutionLanguages: readonly string[] | undefined;
  readonly active: number;
  readonly running: boolean;
  readonly result: RunResult | null;
  readonly access: ReturnType<typeof useRunStudioAccess>;
  readonly draft: string;
  readonly starterAvailable: boolean;
  readonly independentMode: boolean;
  readonly testCases: RunTestCase[];
  readonly caseId: string;
  readonly selectedCase: RunTestCase | null;
  readonly selectedInputText: string;
  readonly parsedInput: ParsedInputState;
  readonly prepared: PreparedProgramState;
  readonly editorPrefs: EditorPrefs;
  readonly timerRunning: boolean;
  readonly timerLabel: string;
  readonly passedCaseIds: ReadonlySet<string>;
  readonly suiteRunning: boolean;
  readonly suiteReport: SuiteReport | null;
  readonly verificationState: TrustedVerificationState;
  readonly history: RunHistoryEntry[];
  readonly debugSession: DebugSessionState;
  readonly derived: ReturnType<typeof useRunStudioDerivedState>;
}

export interface RunStudioActionsValue {
  readonly setActive: (index: number) => void;
  readonly clear: () => void;
  readonly onCodeChange: (next: string) => void;
  readonly onCustomChange: (next: string) => void;
  readonly onLabPick: (value: unknown) => void;
  readonly selectCase: (id: string) => void;
  readonly markReferenceRevealed: () => void;
  readonly trackedResetToSolution: () => void;
  readonly startIndependentAttempt: () => void;
  readonly setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  readonly setTimerRunning: (running: boolean) => void;
  readonly onClearHistory: () => void;
  readonly clearSuiteReport: () => void;
  readonly cancelSuite: () => void;
  readonly guardedTriggerRunAll: () => void;
  readonly guardedSubmit: () => void;
  readonly promptRunLock: () => void;
  readonly promptDebugLock: () => void;
  readonly setWarning: (warning: string | null) => void;
  readonly actions: ReturnType<typeof useRunStudioActions>;
}

const RunStudioStateContext = createContext<RunStudioStateValue | null>(null);
const RunStudioActionsContext = createContext<RunStudioActionsValue | null>(null);

export function RunStudioProvider({
  state,
  actions,
  children,
}: {
  readonly state: RunStudioStateValue;
  readonly actions: RunStudioActionsValue;
  readonly children: ReactNode;
}) {
  const memoActions = useMemo(() => actions, [actions]);
  return (
    <RunStudioActionsContext.Provider value={memoActions}>
      <RunStudioStateContext.Provider value={state}>{children}</RunStudioStateContext.Provider>
    </RunStudioActionsContext.Provider>
  );
}

export function useRunStudioState(): RunStudioStateValue {
  const ctx = useContext(RunStudioStateContext);
  if (!ctx) throw new Error('useRunStudioState must be used within RunStudioProvider');
  return ctx;
}

export function useRunStudioActionsContext(): RunStudioActionsValue {
  const ctx = useContext(RunStudioActionsContext);
  if (!ctx) throw new Error('useRunStudioActionsContext must be used within RunStudioProvider');
  return ctx;
}
