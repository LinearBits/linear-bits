import { createContext, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { RecallTimerStore } from './useCodeStudioTimer';
import type { EditorView } from '@codemirror/view';
import type { CodePiece } from '@/lib/code';
import type { CodeStudioPhase, EditorPrefs, loadReassembleProgress } from '@/store/user-prefs';
import type { StruggleSignal } from '@/domain/learn/struggleSignals';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import type { SolutionViewGate } from '@/surfaces/learning/learn/premium/solutionViewGate';

/**
 * Where the practice source stands for an open problem. `ready` also covers a
 * locked one: those panes draw their own lock, and a missing source there is
 * the paywall, not a failure.
 */
export type CodeStudioSourceState = 'ready' | 'loading' | 'failed';

export interface CodeStudioContentContextValue {
  variants: CodeVariant[];
  proSolutionLanguages?: string[];
  active: number;
  setActive: Dispatch<SetStateAction<number>>;
  code: CodeVariant | undefined;
  reference: string;
  /** Signed-in solution reveal consent + recorded `/solutions` payload state. */
  solutionView?: SolutionViewGate | undefined;
  /**
   * The provider withholds its children while this is `loading` or `failed`,
   * unless `keepPage` keeps the page up. Then every pane with nothing to show
   * asks here before claiming the problem has no solution.
   */
  sourceState: CodeStudioSourceState;
  /** Read the practice source again after it failed to load. */
  retrySource: () => void;
  hasReassemble: boolean;
  timeLabel: string | undefined;
  spaceLabel: string | undefined;
  /** This problem's current correct-answer streak. */
  streak: number;
  theme: 'dark' | 'light' | undefined;
}

export interface CodeStudioPhaseContextValue {
  phase: CodeStudioPhase;
  phaseSeq: CodeStudioPhase[];
  /** Human label of the phase that follows the current one (e.g. "Structure"). */
  nextLabel: string;
  goToPhase: (p: CodeStudioPhase) => void;
  /** Move to the next phase in the sequence (Skip / Continue). */
  advance: () => void;
  pieces: CodePiece[] | null;
  hasReassemble: boolean;
  phaseTransition: boolean;
  resetReassemble: () => void;
  reassembleKey: number;
  onReassembleComplete: (placed: CodePiece[], mistakes: number) => void;
  savedReassembleProgress: ReturnType<typeof loadReassembleProgress>;
  /** When set, the studio stays on this phase (standalone Structure panel). */
  phaseLocked: boolean;
  /** Current rule-based struggle assessment for the active attempt. */
  struggle: StruggleSignal;
  /** Record the deepest hint tier the learner has opened (0..MAX_HINT_LEVEL). */
  noteHintLevel: (level: number) => void;
}

export interface CodeStudioDraftContextValue {
  draft: string;
  persistDraft: (v: string) => void;
  blind: boolean;
  setBlind: Dispatch<SetStateAction<boolean>>;
  peek: boolean;
  setPeek: Dispatch<SetStateAction<boolean>>;
  timerRunning: boolean;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  score: number;
}

export interface CodeStudioEditorContextValue {
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  copied: boolean;
  copyRef: () => Promise<void>;
  draftViewRef: MutableRefObject<EditorView | null>;
  formatBothRef: MutableRefObject<(() => void) | null>;
  foldBothRef: MutableRefObject<{ collapse: () => void; expand: () => void } | null>;
}

export const CodeStudioContentContext = createContext<CodeStudioContentContextValue | null>(null);
export const CodeStudioPhaseContext = createContext<CodeStudioPhaseContextValue | null>(null);
export const CodeStudioDraftContext = createContext<CodeStudioDraftContextValue | null>(null);
export const CodeStudioEditorContext = createContext<CodeStudioEditorContextValue | null>(null);
/**
 * The recall stopwatch store. Seconds change every second while the timer runs,
 * so the store lives apart from the draft slice: only the leaf that prints the
 * label subscribes, not every editor reading the draft.
 */
export const CodeStudioClockContext = createContext<RecallTimerStore | null>(null);
/**
 * Item id of an enclosing shared CodeStudio provider. Surfaces that sit side by
 * side for one problem (the Understand book and the Run canvas above it) read
 * one studio state through it instead of each keeping their own variant pick,
 * draft machine, timer and source probes.
 */
export const SharedCodeStudioItemContext = createContext<string | null>(null);
