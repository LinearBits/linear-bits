import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { LightbulbIcon, ShapesIcon } from 'lucide-react';
import { patternsForTags } from '@/content/patterns';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useCanvasStatic, Btn, Meter, nodeIconGlyph } from '@/surfaces/collaboration/canvas';

const HOVER_OPEN_MS = 120;
const HOVER_CLOSE_MS = 180;
const PANEL_WIDTH = 320;

type CoachKind = 'hint' | 'pattern';

function complexityLabel(raw: string): string {
  return raw.split('|')[0]?.trim() ?? raw;
}

function CoachPopover({
  label,
  icon,
  open,
  pinned,
  onOpen,
  onClose,
  onDismiss,
  onPinToggle,
  onRequestOpen,
  onRequestClose,
  children,
}: {
  label: string;
  icon: ReactNode;
  open: boolean;
  pinned: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** Escape: unpin and close, whatever the pin state. */
  onDismiss: () => void;
  onPinToggle: () => void;
  onRequestOpen: () => void;
  onRequestClose: () => void;
  children: ReactNode;
}) {
  const panelId = useId();
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusPanelOnOpenRef = useRef(false);
  const restoringFocusRef = useRef(false);

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleOpen = useCallback(() => {
    clearCloseTimer();
    clearOpenTimer();
    openTimerRef.current = setTimeout(() => onRequestOpen(), HOVER_OPEN_MS);
  }, [clearCloseTimer, clearOpenTimer, onRequestOpen]);

  const scheduleClose = useCallback(() => {
    if (pinned) return;
    clearOpenTimer();
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => onRequestClose(), HOVER_CLOSE_MS);
  }, [clearCloseTimer, clearOpenTimer, onRequestClose, pinned]);

  const handleEnter = useCallback(() => {
    scheduleOpen();
  }, [scheduleOpen]);

  const handleLeave = useCallback(() => {
    scheduleClose();
  }, [scheduleClose]);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => {
      if (!pinned) onClose();
    },
    align: 'right',
    panelWidth: PANEL_WIDTH,
    anchorRef: triggerWrapRef,
    gap: 8,
  });

  useEffect(
    () => () => {
      clearOpenTimer();
      clearCloseTimer();
    },
    [clearCloseTimer, clearOpenTimer],
  );

  // The panel is portalled to the end of <body>, so Tab from the trigger never
  // reached "Reveal next nudge": a pin moves focus in, as the pattern chip does.
  useLayoutEffect(() => {
    if (!open || !pinned || !pos || !focusPanelOnOpenRef.current) return;
    focusPanelOnOpenRef.current = false;
    panelRef.current?.focus();
  }, [open, pinned, pos, panelRef]);

  // A pinned popover ignores outside clicks by design, which also swallowed
  // Escape — the keyboard's only way out.
  const onEscape = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    event.stopPropagation();
    clearOpenTimer();
    clearCloseTimer();
    focusPanelOnOpenRef.current = false;
    onDismiss();
    const trigger = triggerWrapRef.current?.querySelector('button');
    if (trigger && document.activeElement !== trigger) {
      // Returning focus must not read as a fresh focus-open.
      restoringFocusRef.current = true;
      trigger.focus();
      restoringFocusRef.current = false;
    }
  };

  return (
    <div
      ref={triggerWrapRef}
      className="board-coach-controls__trigger-wrap"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onKeyDownCapture={onEscape}
      onFocusCapture={() => {
        if (restoringFocusRef.current) return;
        clearCloseTimer();
        onOpen();
      }}
      onBlurCapture={(e) => {
        const next = e.relatedTarget;
        if (next instanceof Node && triggerWrapRef.current?.contains(next)) return;
        if (next instanceof Node && panelRef.current?.contains(next)) return;
        if (!pinned) scheduleClose();
      }}
    >
      <button
        type="button"
        className={cn(
          'board-coach-controls__trigger panel-header-action nodrag grid size-5 place-items-center rounded-theme p-0.5 transition-colors',
          open && 'board-coach-controls__trigger--open',
          pinned && 'board-coach-controls__trigger--pinned',
        )}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        tabIndex={0}
        {...(open ? { 'aria-controls': panelId } : {})}
        onClick={(e) => {
          e.stopPropagation();
          clearOpenTimer();
          clearCloseTimer();
          focusPanelOnOpenRef.current = !(pinned && open);
          onPinToggle();
        }}
      >
        <span className="board-coach-controls__trigger-icon [&>svg]:size-[calc(var(--node-icon-glyph)*0.88)]">
          {icon}
        </span>
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            tabIndex={-1}
            aria-label={label}
            style={panelStyle}
            className={cn(
              'board-coach-popover nodrag fixed z-[80]',
              !pos && 'invisible',
              pos && 'board-coach-popover--visible',
            )}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            onKeyDownCapture={onEscape}
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Hint + Pattern header controls — portaled hover popovers. */
export function BoardCoachStrip({ className }: { className?: string }) {
  const { item } = useCanvasStatic();
  const cards = patternsForTags(item.tags);
  const pattern = cards[0];
  const primaryTag = item.tags[0] ?? 'algorithm';
  const hintCandidates = [
    {
      label: 'Predict',
      text: `Before replaying, name what must stay true after each move in this ${primaryTag.toLowerCase()} problem.`,
    },
    {
      label: 'Trace',
      text: 'Use the smallest example. Which value changes first, and which part of the state must not change?',
    },
    pattern?.pitfall ? { label: 'Watch out', text: pattern.pitfall } : null,
    pattern?.idea ? { label: 'Pattern signal', text: pattern.idea } : null,
    {
      label: 'Solution shape',
      text: `Now compare your explanation with the solution shape: ${item.summary}`,
    },
  ].filter((hint): hint is { label: string; text: string } => Boolean(hint?.text.trim()));
  const hints = hintCandidates.filter(
    (hint, index) =>
      hintCandidates.findIndex((candidate) => candidate.text === hint.text) === index,
  );
  const [shown, setShown] = useState(1);
  const [openKind, setOpenKind] = useState<CoachKind | null>(null);
  const [pinnedKind, setPinnedKind] = useState<CoachKind | null>(null);
  // The strip stays mounted across problems, so the reveal count and its progress
  // meter otherwise carried the previous problem's state into the new one.
  useEffect(() => {
    setShown(1);
  }, [item.id]);
  const hintIndex = Math.min(shown, Math.max(hints.length, 1)) - 1;
  const hint = hints[hintIndex];
  const hintProgress = hints.length > 0 ? `${Math.min(shown, hints.length)}/${hints.length}` : null;

  const isHintOpen = openKind === 'hint';
  const isPatternOpen = openKind === 'pattern';

  const handleRequestOpen = useCallback(
    (kind: CoachKind) => {
      if (pinnedKind && pinnedKind !== kind) return;
      setOpenKind(kind);
    },
    [pinnedKind],
  );

  const handleRequestClose = useCallback(() => {
    if (pinnedKind) return;
    setOpenKind(null);
  }, [pinnedKind]);

  const dismiss = useCallback(() => {
    setPinnedKind(null);
    setOpenKind(null);
  }, []);

  const handlePinToggle = useCallback(
    (kind: CoachKind) => {
      if (pinnedKind === kind && openKind === kind) {
        setPinnedKind(null);
        setOpenKind(null);
        return;
      }
      setPinnedKind(kind);
      setOpenKind(kind);
    },
    [openKind, pinnedKind],
  );

  return (
    <div className={cn('board-coach-controls nodrag flex items-center gap-0.5', className)}>
      <CoachPopover
        label="Hint"
        icon={<LightbulbIcon className={nodeIconGlyph} />}
        open={isHintOpen}
        pinned={pinnedKind === 'hint'}
        onOpen={() => handleRequestOpen('hint')}
        onClose={() => setOpenKind(null)}
        onDismiss={dismiss}
        onPinToggle={() => handlePinToggle('hint')}
        onRequestOpen={() => handleRequestOpen('hint')}
        onRequestClose={handleRequestClose}
      >
        <header className="board-coach-popover__head">
          <span className="board-coach-popover__eyebrow">Hint</span>
          {hintProgress ? (
            <div className="board-coach-popover__meta-row">
              <span className="board-coach-popover__meta">{hintProgress}</span>
              <div className="board-coach-popover__meter">
                <Meter
                  value={Math.min(shown, hints.length)}
                  max={hints.length}
                  tone="accent"
                  height={3}
                />
              </div>
            </div>
          ) : null}
        </header>
        <div className="board-coach-popover__body nowheel">
          {hint ? (
            <>
              <p className="board-coach-popover__title">{hint.label}</p>
              <p className="board-coach-popover__text">{hint.text}</p>
            </>
          ) : (
            <p className="board-coach-popover__text board-coach-popover__text--muted">
              No hints for this problem.
            </p>
          )}
        </div>
        {hint && shown < hints.length ? (
          <footer className="board-coach-popover__foot">
            <Btn
              variant="primary"
              size="sm"
              onClick={() => setShown((s) => s + 1)}
              className="board-coach-popover__btn"
            >
              Reveal next nudge
            </Btn>
          </footer>
        ) : hint ? (
          <footer className="board-coach-popover__foot">
            <span className="board-coach-popover__meta">All hints revealed</span>
          </footer>
        ) : null}
      </CoachPopover>

      <CoachPopover
        label="Pattern"
        icon={<ShapesIcon className={nodeIconGlyph} />}
        open={isPatternOpen}
        pinned={pinnedKind === 'pattern'}
        onOpen={() => handleRequestOpen('pattern')}
        onClose={() => setOpenKind(null)}
        onDismiss={dismiss}
        onPinToggle={() => handlePinToggle('pattern')}
        onRequestOpen={() => handleRequestOpen('pattern')}
        onRequestClose={handleRequestClose}
      >
        <header className="board-coach-popover__head">
          <span className="board-coach-popover__eyebrow">Pattern</span>
          <span className="board-coach-popover__meta board-coach-popover__meta--truncate">
            {pattern ? complexityLabel(pattern.complexity) : primaryTag}
          </span>
        </header>
        <div className="board-coach-popover__body nowheel">
          <p className="board-coach-popover__title">{pattern?.title ?? `${primaryTag} signal`}</p>
          <p className="board-coach-popover__text">{pattern?.idea ?? item.summary}</p>
          <p className="board-coach-popover__aside">
            Use when:{' '}
            {pattern?.whenToUse ?? `the examples point to ${item.tags.join(' + ')} structure.`}
          </p>
          {pattern?.pitfall ? (
            <p className="board-coach-popover__aside">Pitfall: {pattern.pitfall}</p>
          ) : null}
          {pattern?.tradeoff ? (
            <p className="board-coach-popover__aside">Tradeoff: {pattern.tradeoff}</p>
          ) : null}
          {pattern?.interviewTip ? (
            <p className="board-coach-popover__aside">Interview move: {pattern.interviewTip}</p>
          ) : null}
        </div>
      </CoachPopover>
    </div>
  );
}
