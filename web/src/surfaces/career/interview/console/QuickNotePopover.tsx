/**
 * Quick capture — jot a timestamped private note from the header without
 * opening the Notes panel. Entries land in the same structured note store the
 * Notes panel reads (tag + beat + active question), so nothing forks.
 */
import { useEffect, useRef, useState } from 'react';
import { CheckIcon, Link2Icon, NotebookPenIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { ConsolePopover } from './overlays';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { useFeatureEnabled } from './consoleConfig';
import { newId } from './interviewDomain';
import { formatBeat } from '../clockFormat';
import {
  addNoteEntry,
  parseNotes,
  serializeNotes,
  NOTE_TAGS,
  type NoteTag,
} from './logic/noteEntries';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { currentBeatSeconds, recordEvent } from './sessionTimeline';
import { useStudioSessionActions } from './StudioSessionProvider';
import { useStudioField } from './studioStore';
import { isImeComposing } from '@/lib/utils/keyboard';
import { leadingChars } from '@/lib/utils/codePoints';

export function QuickNotePopover() {
  const runtime = useAppRuntime();
  const enabled = useFeatureEnabled('quickNotes');
  // Actions only: notes are read when a note is saved, not on every Notes keystroke.
  const session = useStudioSessionActions();
  const activeCue = useStudioField('activeCue');
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [tag, setTag] = useState<NoteTag>('note');
  const [savedFlash, setSavedFlash] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    },
    [],
  );

  // Typing the next note or reopening cancels the post-save close.
  const keepOpen = () => {
    if (!savedTimer.current) return;
    clearTimeout(savedTimer.current);
    savedTimer.current = null;
    setSavedFlash(false);
  };

  if (!enabled) return null;

  // Preview only. The timestamp actually stored is read when the note is saved:
  // this value is from whenever the popover last rendered, which for a note typed
  // over a minute is well behind the moment it describes.
  const beat = currentBeatSeconds(runtime);
  // Match the save-time link rule so the header shows exactly what will be linked.
  const linkTarget = activeCue && !activeCue.asked ? activeCue : null;

  const save = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const { entries, freeText, blocksJson } = parseNotes(session.getNotes());
    const next = addNoteEntry(
      entries,
      {
        at: currentBeatSeconds(runtime),
        tag,
        text: trimmed,
        ...(linkTarget ? { questionId: linkTarget.id } : {}),
      },
      newId('note'),
    );
    session.patch({ notes: serializeNotes(next, freeText, blocksJson) });
    recordEvent('marker', `Note: ${trimmed.slice(0, 60)}`, undefined, runtime);
    setText('');
    // Keep the popover open briefly so the saved confirmation is actually seen,
    // then close (the flash previously landed after the popover had closed).
    setSavedFlash(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => {
      setSavedFlash(false);
      setOpen(false);
    }, 1100);
  };

  return (
    <div className="relative shrink-0">
      <Tooltip label="Quick note — saved to private notes with a timestamp">
        <button
          tabIndex={0}
          type="button"
          aria-label="Quick note — saved to private notes with a timestamp"
          aria-haspopup="dialog"
          aria-expanded={open}
          data-testid="studio-quick-note"
          onClick={() => {
            if (!open) keepOpen();
            setOpen((o) => !o);
          }}
          className={cn(
            'grid h-7 w-7 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-ink',
            open && 'bg-muted text-ink',
            savedFlash && 'border-good/50 text-good',
          )}
        >
          <NotebookPenIcon className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
      <ConsolePopover
        open={open}
        onClose={() => setOpen(false)}
        align="center"
        width="w-72"
        label="Quick note"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <StudioMetaLabel>Quick note</StudioMetaLabel>
            <span className={cn('font-mono text-muted-foreground', chromeText['2xs'])}>
              at {formatBeat(beat)}
            </span>
          </div>
          {linkTarget ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-theme border border-primary bg-primary/10 px-1.5 py-0.5 text-ink',
                chromeText['2xs'],
              )}
            >
              <Link2Icon className="h-2.5 w-2.5 shrink-0" />
              <span className="min-w-0 truncate">Links to: {linkTarget.text}</span>
            </span>
          ) : (
            <span className={cn('text-muted-foreground', chromeText['2xs'])}>
              Not linked to a question
            </span>
          )}
          <textarea
            ref={inputRef}
            aria-label="Quick note"
            value={text}
            onChange={(e) => {
              keepOpen();
              setText(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e) && !e.shiftKey) {
                e.preventDefault();
                save();
              }
            }}
            rows={3}
            placeholder={
              activeCue ? `About “${leadingChars(activeCue.text, 48)}…”` : 'What just happened?'
            }
            className={cn(
              'w-full resize-none rounded-theme border border-border bg-secondary px-2 py-1.5 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          />
          <div className="flex items-center gap-1">
            {NOTE_TAGS.map((t) => (
              <button
                tabIndex={0}
                key={t.value}
                type="button"
                aria-pressed={tag === t.value}
                onClick={() => setTag(t.value)}
                className={cn(
                  'h-6 flex-1 rounded-theme border font-medium transition-colors',
                  chromeText['2xs'],
                  // Full-strength border, not /40: with the label on `text-ink` the
                  // tint alone carries selection, and /40 sits under the 3:1 floor.
                  tag === t.value
                    ? 'border-primary bg-primary/10 text-ink'
                    : 'border-border bg-secondary text-muted-foreground hover:text-ink',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={save}
            disabled={!text.trim() || savedFlash}
            aria-live="polite"
            className={cn(
              'inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-theme font-semibold transition-colors disabled:opacity-40',
              chromeText.xs,
              savedFlash
                ? 'bg-good/15 text-good disabled:opacity-100'
                : 'bg-primary text-primary-foreground hover:opacity-90',
            )}
          >
            {savedFlash ? (
              <>
                <CheckIcon className="h-3.5 w-3.5" /> Saved to private notes
              </>
            ) : (
              'Save to private notes'
            )}
          </button>
        </div>
      </ConsolePopover>
    </div>
  );
}
