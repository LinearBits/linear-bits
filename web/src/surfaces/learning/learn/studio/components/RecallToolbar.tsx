import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { EditorView } from '@codemirror/view';
import {
  Eye,
  EyeOff,
  Highlighter,
  Keyboard,
  Minus,
  Plus,
  RotateCcw,
  ScanEye,
  SlidersHorizontal,
  SquareTerminal,
  TextQuote,
  Timer,
} from 'lucide-react';
import {
  clampRecallFontSize,
  RECALL_FONT_MAX,
  RECALL_FONT_MIN,
} from '@/lib/editor/recallEditorSettings';
import { Chip } from '@/surfaces/collaboration/canvas';
import { cn } from '@/lib/utils/cn';
import { clamp } from '@/lib/utils/clamp';
import { chromeText } from '@/shell/chromeUi';
import type { EditorPrefs } from '@/store/user-prefs';
import {
  activeDiffToggleCount,
  diffMenuItems,
  displayMenuItems,
  displayMenuTriggerTitle,
  formatMenuItems,
  resetRecallTypography,
  sessionMenuItems,
  type RecallMenuContext,
} from './recallEditorControls';
import { RecallToolbarMenu } from './RecallToolbarMenu';
import { ToolbarGroup, ToolbarGroupBtn } from './ToolbarGroup';
import { useHoldToPeek } from '../hooks/useHoldToPeek';
import { useToast } from '@/shell/ToastProvider';
import { useCodeStudioClockLabel } from '../hooks/useCodeStudio';

function FontSizeStepper({
  fontSize,
  setEditorPrefs,
}: {
  fontSize: number;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={cn('font-medium text-ink3', chromeText.xs)}>Font size</span>
      <ToolbarGroup className="shadow-none">
        <ToolbarGroupBtn
          role="menuitem"
          tabIndex={-1}
          title="Decrease font size (⌘⇧-)"
          // aria-disabled, not disabled: a menu item that loses focus as it hits
          // the limit would drop the keyboard user out of the menu.
          aria-disabled={fontSize <= RECALL_FONT_MIN}
          onClick={() => {
            if (fontSize > RECALL_FONT_MIN)
              setEditorPrefs({ fontSize: clampRecallFontSize(fontSize - 1) });
          }}
          className="recall-toolbar-menu-item h-6 w-6 px-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        >
          <Minus className="h-3 w-3" />
        </ToolbarGroupBtn>
        <span
          className={cn(
            'inline-flex min-w-[2.25rem] items-center justify-center border-r border-edge px-1 font-mono tabular-nums text-ink',
            chromeText.xs,
          )}
        >
          {fontSize}
        </span>
        <ToolbarGroupBtn
          role="menuitem"
          tabIndex={-1}
          title="Increase font size (⌘⇧+)"
          aria-disabled={fontSize >= RECALL_FONT_MAX}
          onClick={() => {
            if (fontSize < RECALL_FONT_MAX)
              setEditorPrefs({ fontSize: clampRecallFontSize(fontSize + 1) });
          }}
          className="recall-toolbar-menu-item h-6 w-6 px-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        >
          <Plus className="h-3 w-3" />
        </ToolbarGroupBtn>
        <ToolbarGroupBtn
          role="menuitem"
          tabIndex={-1}
          title="Reset font size"
          onClick={() => resetRecallTypography(setEditorPrefs)}
          className="recall-toolbar-menu-item h-6 w-6 px-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" />
        </ToolbarGroupBtn>
      </ToolbarGroup>
    </div>
  );
}

/** Reads the stopwatch itself, so a timer tick re-renders this trigger and not the toolbar. */
function RecallSessionMenu({ ctx, compact }: { ctx: RecallMenuContext; compact?: boolean }) {
  const timerLabel = useCodeStudioClockLabel();
  const { push: pushToast } = useToast();
  const persistDraftRef = useRef(ctx.persistDraft);
  persistDraftRef.current = ctx.persistDraft;
  const currentPersistDraft = useCallback(() => persistDraftRef.current, []);
  return (
    <RecallToolbarMenu
      label="Session"
      icon={<Timer className="h-3 w-3" />}
      items={sessionMenuItems({ ...ctx, timerLabel, pushToast, currentPersistDraft })}
      active={!!ctx.timerRunning || ctx.editorPrefs.strictRecall}
      {...(compact !== undefined ? { compact } : {})}
    />
  );
}

const RECALL_INVARIANT_CHECKS = ['Base case', 'Bounds', 'Return'] as const;

/** Compact pre-run invariant checklist pill for Recall mode. */
function RecallInvariantChecklist() {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const toggle = (item: string) => {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      return next;
    });
  };
  return (
    <div
      data-testid="recall-invariant-check"
      className="hidden items-center gap-1 rounded border border-edge/70 bg-panel/60 px-1.5 py-0.5 sm:inline-flex"
      aria-label="Pre-run invariant self-check"
    >
      {RECALL_INVARIANT_CHECKS.map((label) => {
        const done = checked.has(label);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={done}
            onClick={() => toggle(label)}
            className={cn(
              'rounded px-1 text-2xs font-medium transition-colors',
              done ? 'bg-good/15 text-good' : 'text-ink3 hover:text-ink',
            )}
          >
            {done ? `✓ ${label}` : label}
          </button>
        );
      })}
    </div>
  );
}

/** Unified recall toolbar — view, edit, display, diff, and session controls. */
export function RecallToolbar({
  blind,
  setBlind,
  peek,
  setPeek,
  persistDraft,
  timerRunning,
  setTimerRunning,
  editorPrefs,
  setEditorPrefs,
  compact,
  showTitle,
  scorePct,
  className,
  trailing,
  /** Flatten into a parent strip (e.g. RecallRunBar) — no own height/background. */
  embedded,
  draftViewRef,
  formatBothRef,
  foldBothRef,
  lang,
}: {
  blind: boolean;
  setBlind: Dispatch<SetStateAction<boolean>>;
  peek: boolean;
  setPeek: Dispatch<SetStateAction<boolean>>;
  persistDraft: (v: string) => void;
  timerRunning: boolean;
  setTimerRunning: Dispatch<SetStateAction<boolean>>;
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  compact?: boolean;
  showTitle?: boolean;
  scorePct?: number;
  className?: string;
  trailing?: ReactNode;
  embedded?: boolean;
  draftViewRef?: MutableRefObject<EditorView | null>;
  formatBothRef?: MutableRefObject<(() => void) | null>;
  foldBothRef?: MutableRefObject<{ collapse: () => void; expand: () => void } | null>;
  lang?: string;
}) {
  const peekProps = useHoldToPeek(setPeek);

  const safeScorePct =
    typeof scorePct === 'number' && Number.isFinite(scorePct)
      ? clamp(Math.round(scorePct), 0, 100)
      : undefined;

  const menuCtx: RecallMenuContext = {
    editorPrefs,
    setEditorPrefs,
    timerRunning,
    setTimerRunning,
    persistDraft,
    ...(draftViewRef ? { draftViewRef } : {}),
    ...(formatBothRef ? { formatBothRef } : {}),
    ...(foldBothRef ? { foldBothRef } : {}),
    ...(lang !== undefined ? { lang } : {}),
  };

  const diffActiveCount = activeDiffToggleCount(editorPrefs);
  const displayActive = editorPrefs.lineHeight !== 'normal' || editorPrefs.recallCompact !== false;

  const titleNode = showTitle ? (
    <>
      <Keyboard className="h-3.5 w-3.5 shrink-0 text-accent" />
      <span className={cn('mr-0.5 shrink-0 truncate font-medium text-ink', chromeText.xs)}>
        Recall
      </span>
      <div className="recall-toolbar-divider mx-0.5 h-3.5 w-px shrink-0 bg-edge" />
    </>
  ) : null;

  const controlsNode = (
    <ToolbarGroup title="Recall editor controls">
      <ToolbarGroupBtn
        active={blind}
        aria-label={blind ? 'Blind recall on' : 'Blind recall off'}
        title={blind ? 'Blind recall (⌘\\)' : 'Reference mode (⌘\\)'}
        onClick={() => setBlind((b) => !b)}
        className={cn(blind && 'ring-1 ring-accent/60 shadow-theme-xs')}
      >
        {blind ? <EyeOff className="h-3 w-3 text-accent" /> : <Eye className="h-3 w-3" />}
      </ToolbarGroupBtn>
      <ToolbarGroupBtn
        active={peek}
        aria-label="Peek at reference"
        title="Hold to peek at reference (Enter/Space)"
        {...peekProps}
      >
        <ScanEye className="h-3 w-3" />
      </ToolbarGroupBtn>
      <ToolbarGroupBtn
        active={editorPrefs.vim}
        aria-label={editorPrefs.vim ? 'Vim mode on' : 'Vim mode off'}
        title={
          editorPrefs.vim ? 'Vim mode on — modal editing (⌘⌥V)' : 'Enable Vim keybindings (⌘⌥V)'
        }
        onClick={() => setEditorPrefs({ vim: !editorPrefs.vim })}
      >
        <SquareTerminal className="h-3 w-3" />
        {!compact && <span className="font-semibold">Vim</span>}
      </ToolbarGroupBtn>
      <RecallToolbarMenu
        label="Format"
        icon={<TextQuote className="h-3 w-3" />}
        items={formatMenuItems(menuCtx)}
        {...(compact !== undefined ? { compact } : {})}
      />

      <RecallToolbarMenu
        label="Display"
        icon={<SlidersHorizontal className="h-3 w-3" />}
        items={displayMenuItems(menuCtx)}
        active={displayActive}
        title={displayMenuTriggerTitle(editorPrefs)}
        {...(compact !== undefined ? { compact } : {})}
        panelWidth={260}
        header={<FontSizeStepper fontSize={editorPrefs.fontSize} setEditorPrefs={setEditorPrefs} />}
      />

      <RecallToolbarMenu
        label="Compare"
        icon={<Highlighter className="h-3 w-3" />}
        items={diffMenuItems(menuCtx)}
        active={diffActiveCount > 0}
        badge={diffActiveCount}
        {...(compact !== undefined ? { compact } : {})}
      />

      <RecallSessionMenu ctx={menuCtx} {...(compact !== undefined ? { compact } : {})} />
    </ToolbarGroup>
  );

  const scoreNode =
    safeScorePct !== undefined ? (
      <div title={`Recall mastery: ${safeScorePct}% alignment with reference`}>
        <Chip tone={safeScorePct >= 80 ? 'good' : safeScorePct >= 50 ? 'accent' : 'muted'} mono>
          {compact ? `${safeScorePct}%` : `${safeScorePct}% match`}
        </Chip>
      </div>
    ) : null;

  return (
    <div
      className={cn(
        'studio-recall-toolbar flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto',
        embedded ? 'h-auto bg-transparent' : cn('bg-panel2/40', compact ? 'h-7' : 'h-8'),
        className,
      )}
    >
      {titleNode}
      {controlsNode}
      {!compact ? <RecallInvariantChecklist /> : null}
      <div className="min-w-0 flex-1" />
      {scoreNode}
      {trailing}
    </div>
  );
}
