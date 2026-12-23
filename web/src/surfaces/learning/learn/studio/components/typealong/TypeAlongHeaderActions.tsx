/**
 * Compact type-along action cluster — Restart / Zen / Peek, Print offline code,
 * in-code Notes, Customize, and Help. In the Practice HUD rail (`layout="rail"`),
 * Run + Guides stay visible; Tools collapse behind a caret.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  ChevronDownIcon,
  ListOrderedIcon,
  LockIcon,
  MoonIcon,
  PrinterIcon,
  RotateCcwIcon,
  ScanEyeIcon,
  TextQuoteIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { useCodeStudioContent } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { useDismissOnOutside } from '../../hooks/useDismissOnOutside';
import {
  patchPrefs,
  restartSession,
  setPeek,
  useTypeAlongPrefs,
  useTypeAlongSessionSelector,
} from '@/store/typealong/typeAlongSession';
import { TypeAlongCustomize } from './TypeAlongCustomize';
import { TypeAlongHelp } from './TypeAlongHelp';
import { TypeAlongPracticeChip } from './TypeAlongPractice';
import { openTypeAlongPrint } from './typeAlongPrint';
import { useMemoryRoomNotes } from './useMemoryRoomNotes';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';

function Ctl({
  pressed,
  disabled,
  onClick,
  title,
  label,
  children,
}: {
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip label={title}>
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        aria-label={label}
        aria-description={title === label ? undefined : title}
        aria-pressed={pressed}
        aria-disabled={disabled || undefined}
        disabled={disabled}
        className={cn('tal-ctl tal-ctl--icon', pressed && 'tal-ctl--on', disabled && 'opacity-40')}
        onClick={onClick}
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function TypeAlongHeaderActions({
  sessionId,
  className,
  layout = 'bar',
}: {
  sessionId: string;
  className?: string;
  /** `rail` keeps Run + Guides visible and tucks Tools behind a caret. */
  layout?: 'bar' | 'rail';
}) {
  const peek = useTypeAlongSessionSelector(sessionId, (s) => s?.peek ?? false);
  const prefs = useTypeAlongPrefs();
  const codeInsights = useProCodeInsights();
  const { item } = useCanvasStatic();
  const { variants } = useCodeStudioContent();
  const canPrint = variants.some((variant) => variant.text.trim().length > 0);
  const noteItemId = useTypeAlongSessionSelector(
    sessionId,
    (s) => s?.inputs.curriculumItemId ?? s?.inputs.itemId,
  );
  const source = useTypeAlongSessionSelector(sessionId, (s) => s?.state.source);
  // Named for memory room cues only while they are on and this language's
  // source yields some; otherwise the pane shows section notes. Memory room
  // cues stay open to everyone, so a viewer without code insights loads the
  // note table to know whether the toggle still has something to show.
  const memoryNotes = useMemoryRoomNotes(
    noteItemId ?? item.id,
    source,
    prefs.sectionNotes || !codeInsights.allowed,
  );
  const memoryCueTitle = prefs.sectionNotes && memoryNotes?.size ? item.title : null;
  const notesLocked = !codeInsights.allowed && memoryNotes?.size === 0;
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const closeMore = useCallback(() => setMoreOpen(false), []);
  useDismissOnOutside(moreOpen, moreRef, closeMore);

  const printCtl = (
    <Ctl
      disabled={!canPrint}
      onClick={() =>
        openTypeAlongPrint({
          title: item.title,
          difficulty: item.difficulty,
          variants: variants.filter((variant) => variant.text.trim().length > 0),
        })
      }
      title={
        canPrint
          ? 'Print offline code — the languages open to you on this problem'
          : 'No offline code to print'
      }
      label="Print offline code"
    >
      <PrinterIcon className="h-3.5 w-3.5" />
    </Ctl>
  );

  const notesCtl = (
    <Ctl
      pressed={!notesLocked && prefs.sectionNotes}
      onClick={() => {
        if (notesLocked) codeInsights.requestAccess();
        else patchPrefs({ sectionNotes: !prefs.sectionNotes });
      }}
      title={
        memoryCueTitle
          ? `${memoryCueTitle} line notes: on`
          : notesLocked
            ? `In-code notes are a ${codeInsights.planName} feature`
            : `In-code notes: ${prefs.sectionNotes ? 'on' : 'off'}`
      }
      label={
        memoryCueTitle
          ? `Hide ${memoryCueTitle} line notes`
          : notesLocked
            ? `In-code notes with ${codeInsights.planName}`
            : `${prefs.sectionNotes ? 'Hide' : 'Show'} in-code notes`
      }
    >
      <TextQuoteIcon className="h-3.5 w-3.5" />
      {notesLocked ? <LockIcon className="h-3 w-3" aria-hidden /> : null}
    </Ctl>
  );

  const lineNumbersCtl = (
    <Ctl
      pressed={prefs.lineNumbers}
      onClick={() => patchPrefs({ lineNumbers: !prefs.lineNumbers })}
      title={prefs.lineNumbers ? 'Line numbers: on' : 'Line numbers: off'}
      label={prefs.lineNumbers ? 'Hide line numbers' : 'Show line numbers'}
    >
      <ListOrderedIcon className="h-3.5 w-3.5" />
    </Ctl>
  );

  const runControls = (
    <div className="tal-header-actions__group" role="group" aria-label="Session">
      <Ctl onClick={() => restartSession(sessionId)} title="Restart this run" label="Restart">
        <RotateCcwIcon className="h-3.5 w-3.5" />
      </Ctl>
      <span className="contents" onPointerDownCapture={(e) => e.stopPropagation()}>
        <TypeAlongPracticeChip sessionId={sessionId} />
      </span>
      <Ctl
        pressed={prefs.zen}
        onClick={() => patchPrefs({ zen: !prefs.zen })}
        title="Zen focus — just you and the code (Esc to exit)"
        label="Zen focus"
      >
        <MoonIcon className="h-3.5 w-3.5" />
      </Ctl>
      {prefs.blind && (
        <Ctl
          pressed={peek}
          onClick={() => setPeek(sessionId, !peek)}
          title="Peek — briefly reveal the code"
          label="Peek"
        >
          <ScanEyeIcon className="h-3.5 w-3.5" />
        </Ctl>
      )}
      {layout === 'bar' && printCtl}
    </div>
  );

  if (layout === 'rail') {
    return (
      <div
        className={cn(
          'tal-header-actions relative z-[1] flex shrink-0 items-center gap-0.5',
          className,
        )}
        role="toolbar"
        aria-label="Type-along controls"
      >
        {runControls}

        <span className="tal-header-actions__sep" aria-hidden />

        <div className="tal-header-actions__group" role="group" aria-label="Guides">
          {notesCtl}
          {lineNumbersCtl}
        </div>

        <span className="tal-header-actions__sep" aria-hidden />

        <div
          className="tal-hud-more"
          ref={moreRef}
          onKeyDown={(event) => {
            if (moreOpen && event.key === 'Escape') {
              event.stopPropagation();
              closeMore();
            }
          }}
        >
          <button
            tabIndex={0}
            type="button"
            className={cn('tal-ctl tal-ctl--icon', moreOpen && 'tal-ctl--on')}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            aria-label={moreOpen ? 'Hide more controls' : 'Show more controls'}
            onClick={() => setMoreOpen((o) => !o)}
            onPointerDownCapture={(e) => e.stopPropagation()}
          >
            <ChevronDownIcon
              className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-180')}
              aria-hidden
            />
          </button>
          {moreOpen && (
            <div
              className="tal-hud-more__pop"
              role="dialog"
              aria-modal="false"
              aria-label="More type-along controls"
            >
              <div className="tal-hud-more__section">
                <span className="tal-hud-more__label">Tools</span>
                <div className="tal-hud-more__row" role="group" aria-label="Tools">
                  {printCtl}
                  <TypeAlongCustomize compact sectionNotesLocked={notesLocked} />
                  <TypeAlongHelp compact />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'tal-header-actions relative z-[1] flex shrink-0 items-center gap-0.5',
        className,
      )}
      role="toolbar"
      aria-label="Type-along controls"
    >
      {runControls}

      <span className="tal-header-actions__sep" aria-hidden />

      <div className="tal-header-actions__group" role="group" aria-label="Guides">
        {notesCtl}
        {lineNumbersCtl}
        <TypeAlongCustomize compact sectionNotesLocked={notesLocked} />
        <TypeAlongHelp compact />
      </div>
    </div>
  );
}
