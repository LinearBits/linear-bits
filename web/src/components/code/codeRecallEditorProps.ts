import type { MutableRefObject, ReactNode } from 'react';
import type { EditorView } from '@codemirror/view';
import type { RecallLineHeight } from '@/lib/editor/recallEditorTheme';
import type { RecallRunLock } from './RecallRunBar';

export interface CodeRecallEditorProps {
  /**
   * Forwarded to the run bar: one call per settled run, so a shell host holding
   * the wallet can repaint the balance and answer a refusal with the right
   * dialog rather than letting it print as program output.
   */
  onRunSettled?: (result: import('@/lib/run').RunResult) => void;
  /**
   * Asked before a sandbox run. False stops the click — the host's wallet
   * check — so an empty balance never reaches the runner.
   */
  beforeRun?: () => boolean;
  /** Disables the recall Run control while the wallet has not answered. */
  runHoldReason?: string;
  /** The host's Pro lock for Run, set only once the plan holds it. */
  runLock?: RecallRunLock;
  /** Problem id sent with runs so the server enforces its problem lock. */
  runProblemId?: string;
  /** Signed-in account a run is bought for. */
  runExpectedProfileId?: string;
  reference: string;
  draft: string;
  lang?: string;
  dark?: boolean;
  themeKey?: string;
  vim?: boolean;
  wrap?: boolean;
  /** Disable auto-closing brackets/quotes while strict recall resets on mismatch. */
  strictRecall?: boolean;
  /** Hide the reference pane (blind mode). */
  hideLeft?: boolean;
  /** Temporarily show reference while in blind mode (peek). */
  peekLeft?: boolean;
  splitPct?: number;
  onSplitPctChange?: (pct: number) => void;
  /**
   * Fires with the typed value on every edit. May return a corrected value (e.g. strict
   * recall's reset-to-empty) — the editor resyncs to it immediately rather than waiting for
   * the `draft` prop to change, since an external state update to the same value (two resets
   * in a row) can be a React same-value no-op that never re-renders this component.
   */
  onDraftChange: (value: string) => string | void;
  /** Show per-line status dots in both gutters. */
  lineStatusGutter?: boolean;
  /** Wash mismatched / extra draft lines and tint completed reference lines. */
  highlightChanges?: boolean;
  /** When false, indentation / whitespace differences count as mismatches. */
  ignoreWhitespace?: boolean;
  /** Keep the reference pane scrolled to the line being typed. */
  followTyping?: boolean;
  /** Link manual scrolling between the panes line-by-line. */
  syncScroll?: boolean;
  /** Project the attempt caret onto the aligned reference line as a live shadow pointer. */
  linkedCursor?: boolean;
  /** Denser pane chrome (labels + editor padding). */
  compact?: boolean;
  fontSize?: number;
  lineHeight?: RecallLineHeight;
  showLineNumbers?: boolean;
  /** Run + progress strip in the attempt header (on by default). */
  showRunBar?: boolean;
  /**
   * Replaces the run bar — and with it the only way to execute anything from
   * this editor — when practice is withheld. Typing stays free, so the panes
   * are untouched. The host decides; this component owns no access rules.
   */
  practiceLockedNotice?: ReactNode;
  /**
   * Shown under the panes WITHOUT withholding the run bar — for a refusal the
   * host has to explain (an empty wallet) while Run itself stays where it was,
   * because the very next click may be allowed again.
   */
  runNotice?: ReactNode;
  /** Editor controls rendered inside the run bar (blind/peek/vim/menus). */
  runBarControls?: ReactNode;
  /** Overall line-match score shown in the run bar. */
  scorePct?: number;
  /** Receives the editable draft editor view for toolbar format/align actions. */
  draftViewRef?: MutableRefObject<EditorView | null>;
  /** Formats both reference + draft panes with matching spacing. */
  formatBothRef?: MutableRefObject<(() => void) | null>;
  /** Collapse / expand top-level sections in both panes. */
  foldBothRef?: MutableRefObject<{
    collapse: () => void;
    expand: () => void;
  } | null>;
  /** Focus the draft pane once on mount (so entering Recall is type-ready). */
  autoFocusDraft?: boolean;
  className?: string;
}
