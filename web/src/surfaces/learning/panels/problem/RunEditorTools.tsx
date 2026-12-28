import { chordHint } from '@/lib/utils/keyboard';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { EditorView } from '@codemirror/view';
import {
  AlignCenterHorizontalIcon,
  AlignLeftIcon,
  AlignVerticalSpaceAroundIcon,
  BracesIcon,
  CheckIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CopyIcon,
  EyeIcon,
  FileCode2Icon,
  GhostIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  Settings2Icon,
  SquareTerminalIcon,
  SparklesIcon,
  TextQuoteIcon,
  Wand2Icon,
  WrapTextIcon,
} from 'lucide-react';
import { alignSelection, autoSelectAndIndent, formatDocument } from '@/lib/editor/codeFormat';
import { collapseSections, expandSections } from '@/lib/editor/codeFold';
import {
  clampRecallFontSize,
  cycleRecallLineHeight,
  recallLineHeightLabel,
  RECALL_FONT_MAX,
  RECALL_FONT_MIN,
} from '@/lib/editor/recallEditorTheme';
import { Tooltip } from '@linearbits/design/components';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import type { EditorPrefs } from '@/store/user-prefs';
import { RESET_CONFIRM_PROMPT, resetNeedsConfirm } from './run-studio/resetConfirm';

/* `.tal-run-tools__chip-icon > svg` sizes the glyph as a direct child; the lock
   wrapper sits in between, so it carries that size down itself. */
const LOCKED_CHIP_GLYPH = '[&>svg:first-child]:h-[0.74rem] [&>svg:first-child]:w-[0.74rem]';

/** A switch the learner flips mid-solve; its state reads in place. */
function ToolChip({
  icon,
  label,
  ariaLabel,
  active,
  locked = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  ariaLabel?: string;
  active: boolean;
  /** Plan-held for this viewer: keeps its glyph, wears the Pro lock, stays clickable. */
  locked?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      aria-label={`${ariaLabel ?? label}${locked ? PRO_LOCK_SR_SUFFIX : ''}`}
      aria-pressed={active}
      className={cn('tal-run-tools__chip', active && 'tal-run-tools__chip--active')}
      onClick={onClick}
    >
      <span className="tal-run-tools__chip-icon" aria-hidden>
        <ProLockGlyph locked={locked} className={LOCKED_CHIP_GLYPH}>
          {icon}
        </ProLockGlyph>
      </span>
      <span>{label}</span>
    </button>
  );
}

/** A labelled action in one of the grouped sections. */
function ToolAction({
  icon,
  label,
  ariaLabel,
  hint,
  disabled,
  wide,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  ariaLabel?: string;
  hint?: string;
  disabled?: boolean;
  wide?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      className={cn('tal-run-tools__action', wide && 'tal-run-tools__action--wide')}
      onClick={onClick}
    >
      <span className="tal-run-tools__action-icon" aria-hidden>
        {icon}
      </span>
      <span className="tal-run-tools__action-copy">
        <span>{label}</span>
        {hint ? <span>{hint}</span> : null}
      </span>
    </button>
  );
}

/**
 * The editor's settings: one gear on the run bar that opens a portalled panel
 * with the switches a learner flips mid-solve (wrap, vim, completions, ghost,
 * reference, harness) and the occasional draft, code and display actions.
 *
 * A popover, not a rail: the editor keeps its full width, and the controls sit
 * where every other IDE keeps them. Escape is handled in the capture phase and
 * stopped, so dismissing the panel never also drops the stage out of focus mode
 * (the same contract `RunMenuButton` keeps).
 */
export function RunEditorTools({
  editorViewRef,
  editorPrefs,
  setEditorPrefs,
  vimEnabled,
  setVimEnabled,
  lang,
  lineCount,
  autocompleteEnabled,
  setAutocompleteEnabled,
  ghostEnabled,
  setGhostEnabled,
  referenceOpen,
  setReferenceOpen,
  referenceLocked = false,
  alternativeMethodSelected,
  harnessOpen,
  setHarnessOpen,
  onReset,
  onStartFresh,
  onCopy,
  copied,
}: {
  editorViewRef: MutableRefObject<EditorView | null>;
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  vimEnabled: boolean;
  setVimEnabled: (enabled: boolean) => void;
  lang: string;
  /** Lines in the current draft — the status half of the panel head. */
  lineCount: number;
  autocompleteEnabled: boolean;
  setAutocompleteEnabled: (enabled: boolean) => void;
  ghostEnabled: boolean;
  setGhostEnabled: (enabled: boolean) => void;
  referenceOpen: boolean;
  setReferenceOpen: (open: boolean) => void;
  /**
   * The problem is locked for this viewer (resolved): the Reference chip wears
   * the Pro lock, and `setReferenceOpen` is the host's locked-practice prompt.
   */
  referenceLocked?: boolean;
  alternativeMethodSelected: boolean;
  harnessOpen: boolean;
  setHarnessOpen: (open: boolean) => void;
  onReset: () => void;
  onStartFresh?: () => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const { panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    anchorRef: triggerRef,
    align: 'right',
    placement: 'below',
    gap: 5,
  });
  const [confirmingReset, setConfirmingReset] = useState(false);
  // An outside click or the trigger closes through `close`, which left the
  // destructive confirm armed for the next open — one click from wiping the draft.
  useEffect(() => {
    if (!open) setConfirmingReset(false);
  }, [open]);
  const closeAndRefocus = useCallback(() => {
    setOpen(false);
    setConfirmingReset(false);
    triggerRef.current?.focus();
  }, []);

  // The panel is portalled to document.body, so without a trap Tab from the
  // trigger skips every control it advertises.
  useFocusTrap(open, panelRef, { restoreFocusRef: triggerRef });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeAndRefocus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [closeAndRefocus, open]);

  const view = () => editorViewRef.current;
  // Switches keep the panel open so a learner can flip several at once; a
  // one-shot action (reset, format, fold) is done the moment it fires, so the
  // panel closes and the editor behind it is what the learner sees next. Copy
  // stays open because its "Copied" confirmation lives on the button.
  const act = (run: () => void) => () => {
    run();
    closeAndRefocus();
  };

  return (
    <>
      <Tooltip label="Editor settings" side="left" disabled={open}>
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className={cn('tal-run__popover-trigger', open && 'tal-run__popover-trigger--active')}
          aria-label="Editor settings"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((current) => !current)}
        >
          <Settings2Icon aria-hidden />
          <span className="tal-run__dock-label" aria-hidden>
            Settings
          </span>
        </button>
      </Tooltip>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Editor settings"
              className="tal-run__popover-panel tal-run-tools"
              style={{ position: 'fixed', ...panelStyle }}
              tabIndex={-1}
            >
              <div className="tal-run-tools__head">
                <span>
                  <FileCode2Icon className="h-3.5 w-3.5" aria-hidden />
                  Editor settings
                </span>
                <span className="tal-run-tools__status">
                  <span className="tal-run-tools__status-lang" title={lang}>
                    {lang}
                  </span>
                  <span className="tal-run-tools__status-lines" title={`${lineCount} lines`}>
                    {lineCount}
                    <em> line{lineCount === 1 ? '' : 's'}</em>
                  </span>
                </span>
              </div>

              <div className="tal-run-tools__body ws-scroll">
                <section className="tal-run-tools__section" aria-label="Editor switches">
                  <span className="tal-run-tools__label">Switches</span>
                  <div className="tal-run-tools__chips">
                    <ToolChip
                      icon={<WrapTextIcon />}
                      label="Wrap"
                      active={editorPrefs.wrap}
                      onClick={() => setEditorPrefs({ wrap: !editorPrefs.wrap })}
                    />
                    <ToolChip
                      icon={<AlignLeftIcon />}
                      label="Auto-format"
                      active={editorPrefs.autoFormat}
                      onClick={() => setEditorPrefs({ autoFormat: !editorPrefs.autoFormat })}
                    />
                    <ToolChip
                      icon={<SquareTerminalIcon />}
                      label="Vim"
                      active={vimEnabled}
                      onClick={() => setVimEnabled(!vimEnabled)}
                    />
                    <ToolChip
                      icon={<Wand2Icon />}
                      label="Completions"
                      ariaLabel="Language completions"
                      active={autocompleteEnabled}
                      onClick={() => setAutocompleteEnabled(!autocompleteEnabled)}
                    />
                    <ToolChip
                      icon={<GhostIcon />}
                      label="Ghost"
                      ariaLabel="Ghost assist"
                      active={ghostEnabled}
                      onClick={() => setGhostEnabled(!ghostEnabled)}
                    />
                    <ToolChip
                      icon={<EyeIcon />}
                      label={alternativeMethodSelected ? 'Method source' : 'Reference'}
                      active={referenceOpen}
                      locked={referenceLocked}
                      onClick={() => setReferenceOpen(!referenceOpen)}
                    />
                    <ToolChip
                      icon={<BracesIcon />}
                      label="Harness"
                      active={harnessOpen}
                      onClick={() => setHarnessOpen(!harnessOpen)}
                    />
                  </div>
                </section>

                <section className="tal-run-tools__section" aria-label="Draft actions">
                  <span className="tal-run-tools__label">Draft</span>
                  <div className="tal-run-tools__grid">
                    {confirmingReset ? (
                      <div className="col-span-2 flex items-center justify-between gap-2 p-2 rounded-lg border border-danger/40 bg-danger/10 text-xs">
                        <span className="text-foreground font-medium">{RESET_CONFIRM_PROMPT}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            tabIndex={0}
                            type="button"
                            className="px-2 py-1 rounded bg-danger text-bad-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
                            onClick={() => {
                              setConfirmingReset(false);
                              act(onReset)();
                            }}
                          >
                            Reset
                          </button>
                          <button
                            tabIndex={0}
                            type="button"
                            className="px-2 py-1 rounded text-muted-foreground hover:text-foreground text-xs hover:bg-hover transition-colors"
                            onClick={() => setConfirmingReset(false)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <ToolAction
                        icon={<RotateCcwIcon />}
                        label="Reset recall"
                        hint="Signature starter"
                        onClick={() => {
                          if (resetNeedsConfirm(lineCount)) {
                            setConfirmingReset(true);
                          } else {
                            act(onReset)();
                          }
                        }}
                      />
                    )}
                    {onStartFresh ? (
                      <ToolAction
                        icon={<SparklesIcon />}
                        label="Start recall"
                        hint="Mastery eligible"
                        onClick={act(onStartFresh)}
                      />
                    ) : null}
                    <ToolAction
                      icon={copied ? <CheckIcon /> : <CopyIcon />}
                      label={copied ? 'Copied' : 'Copy code'}
                      hint="Clipboard"
                      wide={!onStartFresh && !confirmingReset}
                      onClick={onCopy}
                    />
                  </div>
                </section>

                <section className="tal-run-tools__section" aria-label="Code actions">
                  <span className="tal-run-tools__label">Code</span>
                  <div className="tal-run-tools__grid">
                    <ToolAction
                      icon={<TextQuoteIcon />}
                      label="Format"
                      hint={chordHint('⌘⇧F')}
                      onClick={act(() => {
                        const current = view();
                        if (current) formatDocument(current);
                      })}
                    />
                    <ToolAction
                      icon={<AlignVerticalSpaceAroundIcon />}
                      label="Smart indent"
                      hint={chordHint('⌘⇧I')}
                      onClick={act(() => {
                        const current = view();
                        if (current) autoSelectAndIndent(current);
                      })}
                    />
                    <ToolAction
                      icon={<AlignCenterHorizontalIcon />}
                      label="Align ="
                      hint={chordHint('⌘⌥A')}
                      onClick={act(() => {
                        const current = view();
                        if (current) alignSelection(current);
                      })}
                    />
                    <ToolAction
                      icon={<ChevronsDownUpIcon />}
                      label="Fold all"
                      hint={chordHint('⌘⌥[')}
                      onClick={act(() => {
                        const current = view();
                        if (current) collapseSections(current, lang);
                      })}
                    />
                    <ToolAction
                      icon={<ChevronsUpDownIcon />}
                      label="Expand"
                      hint={chordHint('⌘⌥]')}
                      wide
                      onClick={act(() => {
                        const current = view();
                        if (current) expandSections(current);
                      })}
                    />
                  </div>
                </section>

                <section className="tal-run-tools__section" aria-label="Editor display">
                  <span className="tal-run-tools__label">Display</span>
                  <div className="tal-run-tools__display">
                    <div className="tal-run-tools__stepper">
                      <span>Font</span>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label="Decrease editor font size"
                        disabled={editorPrefs.fontSize <= RECALL_FONT_MIN}
                        onClick={() =>
                          setEditorPrefs({
                            fontSize: clampRecallFontSize(editorPrefs.fontSize - 1),
                          })
                        }
                      >
                        <MinusIcon aria-hidden />
                      </button>
                      <output
                        aria-label="Editor font size"
                        tabIndex={0}
                        className="cursor-default focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setEditorPrefs({
                              fontSize: clampRecallFontSize(editorPrefs.fontSize + 1),
                            });
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setEditorPrefs({
                              fontSize: clampRecallFontSize(editorPrefs.fontSize - 1),
                            });
                          }
                        }}
                      >
                        {editorPrefs.fontSize}px
                      </output>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label="Increase editor font size"
                        disabled={editorPrefs.fontSize >= RECALL_FONT_MAX}
                        onClick={() =>
                          setEditorPrefs({
                            fontSize: clampRecallFontSize(editorPrefs.fontSize + 1),
                          })
                        }
                      >
                        <PlusIcon aria-hidden />
                      </button>
                    </div>
                    <button
                      tabIndex={0}
                      type="button"
                      className="tal-run-tools__line-height"
                      onClick={() =>
                        setEditorPrefs({
                          lineHeight: cycleRecallLineHeight(editorPrefs.lineHeight),
                        })
                      }
                    >
                      <AlignVerticalSpaceAroundIcon aria-hidden />
                      {recallLineHeightLabel(editorPrefs.lineHeight)} lines
                    </button>
                  </div>
                </section>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
