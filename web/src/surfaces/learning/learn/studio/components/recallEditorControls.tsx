import { chordHint } from '@/lib/utils/keyboard';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { EditorView } from '@codemirror/view';
import {
  AlignCenterHorizontalIcon,
  AlignVerticalSpaceAroundIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CircleDotIcon,
  HashIcon,
  HighlighterIcon,
  Link2Icon,
  LocateFixedIcon,
  Minimize2Icon,
  MousePointer2Icon,
  PilcrowIcon,
  RotateCcwIcon,
  SplitSquareHorizontalIcon,
  TargetIcon,
  TextQuoteIcon,
  TimerIcon,
  WrapTextIcon,
} from 'lucide-react';
import { alignSelection, autoSelectAndIndent, formatDocument } from '@/lib/editor/codeFormat';
import { collapseSections, expandSections } from '@/lib/editor/codeFold';
import {
  cycleRecallLineHeight,
  recallLineHeightLabel,
  RECALL_FONT_DEFAULT,
} from '@/lib/editor/recallEditorSettings';
import type { PanelHeaderMenuItem } from '@/surfaces/collaboration/canvas';
import type { ToastApi } from '@/shell/ToastProvider';
import type { EditorPrefs } from '@/store/user-prefs';
import { CLEAR_DRAFT_CHORD_LABEL, clearRecallDraft } from '../hooks/useCodeStudioRecallShortcuts';

export type RecallEditorMenuItem = PanelHeaderMenuItem & { active?: boolean };

const MENU_ICON_CLASS = 'recall-menu-icon h-3.5 w-3.5';

export type RecallMenuContext = {
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  draftViewRef?: MutableRefObject<EditorView | null>;
  formatBothRef?: MutableRefObject<(() => void) | null>;
  foldBothRef?: MutableRefObject<{ collapse: () => void; expand: () => void } | null>;
  lang?: string;
  timerRunning?: boolean;
  setTimerRunning?: Dispatch<SetStateAction<boolean>>;
  timerLabel?: string;
  persistDraft?: (v: string) => void;
  /** Offers Undo after Clear draft. */
  pushToast?: ToastApi['push'];
  /** The host's live `persistDraft`, so Undo never lands in a later attempt. */
  currentPersistDraft?: () => ((v: string) => void) | undefined;
};

function draftView(ctx: RecallMenuContext): EditorView | null {
  return ctx.draftViewRef?.current ?? null;
}

/** Format + fold actions for the Format dropdown. */
export function formatMenuItems(ctx: RecallMenuContext): RecallEditorMenuItem[] {
  const { formatBothRef, foldBothRef, lang } = ctx;
  return [
    {
      label: `Format both panes (${chordHint('⌘⇧F')})`,
      icon: <TextQuoteIcon className={MENU_ICON_CLASS} />,
      onClick: () => {
        const formatBoth = formatBothRef?.current;
        const view = draftView(ctx);
        if (formatBoth) formatBoth();
        else if (view) formatDocument(view);
      },
    },
    {
      label: `Auto-select and indent (${chordHint('⌘⇧I')})`,
      icon: <AlignVerticalSpaceAroundIcon className={MENU_ICON_CLASS} />,
      onClick: () => {
        const view = draftView(ctx);
        if (view) autoSelectAndIndent(view);
      },
    },
    {
      label: `Align selection on = (${chordHint('⌘⌥A')})`,
      icon: <AlignCenterHorizontalIcon className={MENU_ICON_CLASS} />,
      onClick: () => {
        const view = draftView(ctx);
        if (view) alignSelection(view);
      },
    },
    {
      label: `Collapse sections (${chordHint('⌘⌥[')})`,
      icon: <ChevronsDownUpIcon className={MENU_ICON_CLASS} />,
      onClick: () => {
        const foldBoth = foldBothRef?.current;
        const view = draftView(ctx);
        if (foldBoth) foldBoth.collapse();
        else if (view) collapseSections(view, lang);
      },
    },
    {
      label: `Expand all sections (${chordHint('⌘⌥]')})`,
      icon: <ChevronsUpDownIcon className={MENU_ICON_CLASS} />,
      onClick: () => {
        const foldBoth = foldBothRef?.current;
        const view = draftView(ctx);
        if (foldBoth) foldBoth.expand();
        else if (view) expandSections(view);
      },
    },
  ];
}

/** Typography + chrome density for the Display dropdown. */
export function displayMenuItems(ctx: RecallMenuContext): RecallEditorMenuItem[] {
  const { editorPrefs, setEditorPrefs } = ctx;
  return [
    {
      label: `Line height: ${recallLineHeightLabel(editorPrefs.lineHeight)}`,
      icon: <AlignVerticalSpaceAroundIcon className={MENU_ICON_CLASS} />,
      active: editorPrefs.lineHeight !== 'normal',
      onClick: () =>
        setEditorPrefs({
          lineHeight: cycleRecallLineHeight(editorPrefs.lineHeight),
        }),
    },
    {
      label:
        editorPrefs.recallCompact !== false ? 'Spacious editor chrome' : 'Compact editor chrome',
      icon: <Minimize2Icon className={MENU_ICON_CLASS} />,
      active: editorPrefs.recallCompact !== false,
      onClick: () =>
        setEditorPrefs({ recallCompact: editorPrefs.recallCompact !== false ? false : true }),
    },
  ];
}

/** Pane comparison + sync toggles for the Compare dropdown. */
export function diffMenuItems(ctx: RecallMenuContext): RecallEditorMenuItem[] {
  const { editorPrefs, setEditorPrefs } = ctx;
  return [
    {
      label: editorPrefs.followTyping
        ? 'Reference follows my typing'
        : 'Reference follows my typing: off',
      icon: <LocateFixedIcon className={MENU_ICON_CLASS} />,
      active: editorPrefs.followTyping,
      onClick: () => setEditorPrefs({ followTyping: !editorPrefs.followTyping }),
    },
    {
      label: editorPrefs.syncScroll ? 'Linked scrolling' : 'Linked scrolling: off',
      icon: <Link2Icon className={MENU_ICON_CLASS} />,
      active: editorPrefs.syncScroll,
      onClick: () => setEditorPrefs({ syncScroll: !editorPrefs.syncScroll }),
    },
    {
      label: editorPrefs.linkedCursor ? 'Linked cursor' : 'Linked cursor: off',
      icon: <MousePointer2Icon className={MENU_ICON_CLASS} />,
      active: editorPrefs.linkedCursor,
      onClick: () => setEditorPrefs({ linkedCursor: !editorPrefs.linkedCursor }),
    },
    {
      label: editorPrefs.highlightChanges ? 'Hide mismatch highlights' : 'Show mismatch highlights',
      icon: <HighlighterIcon className={MENU_ICON_CLASS} />,
      active: editorPrefs.highlightChanges,
      onClick: () => setEditorPrefs({ highlightChanges: !editorPrefs.highlightChanges }),
    },
    {
      label: editorPrefs.lineStatusGutter ? 'Hide line status dots' : 'Show line status dots',
      icon: <CircleDotIcon className={MENU_ICON_CLASS} />,
      active: editorPrefs.lineStatusGutter,
      onClick: () => setEditorPrefs({ lineStatusGutter: !editorPrefs.lineStatusGutter }),
    },
    {
      label: editorPrefs.wrap ? 'Disable soft-wrap' : 'Enable soft-wrap',
      icon: <WrapTextIcon className={MENU_ICON_CLASS} />,
      active: editorPrefs.wrap,
      onClick: () => setEditorPrefs({ wrap: !editorPrefs.wrap }),
    },
    {
      label: editorPrefs.showLineNumbers
        ? 'Hide reference line numbers'
        : 'Show reference line numbers',
      icon: <HashIcon className={MENU_ICON_CLASS} />,
      active: editorPrefs.showLineNumbers,
      onClick: () => setEditorPrefs({ showLineNumbers: !editorPrefs.showLineNumbers }),
    },
    {
      label: editorPrefs.recallIgnoreWhitespace
        ? 'Include whitespace in comparison'
        : 'Ignore whitespace',
      icon: <PilcrowIcon className={MENU_ICON_CLASS} />,
      active: !editorPrefs.recallIgnoreWhitespace,
      onClick: () =>
        setEditorPrefs({ recallIgnoreWhitespace: !editorPrefs.recallIgnoreWhitespace }),
    },
    {
      label: 'Reset split to 50/50',
      icon: <SplitSquareHorizontalIcon className={MENU_ICON_CLASS} />,
      onClick: () => setEditorPrefs({ splitPct: 50 }),
    },
  ];
}

/** Session controls for the Session dropdown. */
export function sessionMenuItems(ctx: RecallMenuContext): RecallEditorMenuItem[] {
  const {
    editorPrefs,
    setEditorPrefs,
    timerRunning,
    setTimerRunning,
    timerLabel,
    persistDraft,
    pushToast,
    currentPersistDraft,
  } = ctx;
  const items: RecallEditorMenuItem[] = [];

  items.push({
    label: editorPrefs.strictRecall
      ? 'Strict recall: on — resets on mistake'
      : 'Strict recall: reset on mistake',
    icon: <TargetIcon className={MENU_ICON_CLASS} />,
    active: editorPrefs.strictRecall,
    onClick: () => setEditorPrefs({ strictRecall: !editorPrefs.strictRecall }),
  });

  if (setTimerRunning) {
    items.push({
      label: timerRunning ? `Stop timer (${timerLabel ?? ''})` : 'Start timer',
      icon: <TimerIcon className={MENU_ICON_CLASS} />,
      ...(timerRunning ? { active: true } : {}),
      onClick: () => setTimerRunning((r: boolean) => !r),
    });
  }

  if (persistDraft) {
    items.push({
      label: `Clear draft (${chordHint(CLEAR_DRAFT_CHORD_LABEL)})`,
      icon: <RotateCcwIcon className={MENU_ICON_CLASS} />,
      onClick: () => clearRecallDraft(draftView(ctx), persistDraft, pushToast, currentPersistDraft),
    });
  }

  return items;
}

/** Count of active compare toggles (for dropdown badge). */
export function activeDiffToggleCount(editorPrefs: EditorPrefs): number {
  let count = 0;
  if (editorPrefs.followTyping) count++;
  if (editorPrefs.syncScroll) count++;
  if (editorPrefs.linkedCursor) count++;
  if (editorPrefs.wrap) count++;
  if (editorPrefs.highlightChanges) count++;
  if (editorPrefs.lineStatusGutter) count++;
  if (editorPrefs.showLineNumbers) count++;
  if (!editorPrefs.recallIgnoreWhitespace) count++;
  return count;
}

/** Title for the Display dropdown trigger — font size + line height. */
export function displayMenuTriggerTitle(editorPrefs: EditorPrefs): string {
  return `Display — ${editorPrefs.fontSize}px, ${recallLineHeightLabel(editorPrefs.lineHeight)} line height`;
}

/** Reset font + line height to defaults. */
export function resetRecallTypography(setEditorPrefs: (patch: Partial<EditorPrefs>) => void): void {
  setEditorPrefs({ fontSize: RECALL_FONT_DEFAULT, lineHeight: 'normal' });
}
