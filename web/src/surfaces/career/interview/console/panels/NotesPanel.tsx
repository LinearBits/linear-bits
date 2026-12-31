import { useMemo, useState } from 'react';
import { FileTextIcon, FlagIcon, PlusIcon, ShieldAlertIcon, StarIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import { StudioEmpty } from '@/shell/studioPrimitives';
import { studioChrome } from '@/shell/studioChrome';
import { useStudioSession } from '../StudioSessionProvider';
import { useStudioField } from '../studioStore';
import { SaveStatusChip, hostPanel } from '../hostPanel';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { currentBeatSeconds } from '../sessionTimeline';
import { useFeatureEnabled } from '../consoleConfig';
import { newId } from '../interviewDomain';
import { formatBeat } from '../../clockFormat';
import {
  NOTE_TAGS,
  addNoteEntry,
  groupNotesByQuestion,
  parseNotes,
  serializeNotes,
  type NoteEntry,
  type NoteTag,
} from '../logic/noteEntries';
import { isImeComposing } from '@/lib/utils/keyboard';
import { blocksJsonFromPlain, plainTextFromBlocks } from '@/components/shared/tiptapBlockCompat';
import { RichNoteDialog } from '../../board/RichNoteDialog';

const TAG_ICON: Record<NoteTag, typeof FlagIcon> = {
  note: FileTextIcon,
  strength: StarIcon,
  concern: ShieldAlertIcon,
  flag: FlagIcon,
};

const TAG_TONE: Record<NoteTag, string> = {
  note: 'text-muted-foreground',
  strength: 'text-good',
  concern: 'text-warn',
  flag: 'text-bad',
};

export function NotesBody() {
  const runtime = useAppRuntime();
  const studio = useStudioSession();
  const activeCue = useStudioField('activeCue');
  const status = studio.saveStatus;
  const structured = useFeatureEnabled('timestampedNotes');
  const threadsEnabled = useFeatureEnabled('noteThreads');
  const questions = studio.questions ?? [];

  const { entries, freeText, blocksJson } = useMemo(() => parseNotes(studio.notes), [studio.notes]);
  const [tag, setTag] = useState<NoteTag>('note');
  const [entryText, setEntryText] = useState('');
  const [groupByQuestion, setGroupByQuestion] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [scratchBlocks, setScratchBlocks] = useState<string | null>(null);

  const commitEntries = (nextEntries: NoteEntry[]) => {
    studio.patch({ notes: serializeNotes(nextEntries, freeText, blocksJson) }, 0);
  };

  const openScratch = () => {
    setScratchBlocks(blocksJson ?? blocksJsonFromPlain(freeText));
    setScratchOpen(true);
  };
  // The block editor reports every ~150ms pause in typing: on the default
  // debounce, not a flush, or each one PATCHed the whole notes column. Page
  // hide and unmount still flush whatever is pending.
  const writeScratch = (json: string) => {
    setScratchBlocks(json);
    studio.patch({ notes: serializeNotes(entries, plainTextFromBlocks(json), json) });
  };
  const scratchEditor = (
    <RichNoteDialog
      open={scratchOpen}
      onClose={() => setScratchOpen(false)}
      title="Private interview notes"
      description="Block notes save with this session and stay private to the host"
      value={scratchBlocks ?? blocksJson ?? blocksJsonFromPlain(freeText)}
      onChange={writeScratch}
    />
  );
  const scratchPreview = (
    <button
      tabIndex={0}
      type="button"
      onClick={openScratch}
      className={cn(
        'flex min-h-24 w-full flex-col gap-2 rounded-theme border border-edge bg-secondary px-3 py-2 text-left text-ink hover:border-primary focus-visible:outline-2 focus-visible:outline-primary',
        chromeText.sm,
      )}
      aria-label="Open private notes block editor"
    >
      <span className="line-clamp-4 whitespace-pre-wrap break-words">
        {freeText || 'Open the block editor to capture observations, evidence, and next steps…'}
      </span>
      <span className={cn('mt-auto font-semibold text-primary', chromeText.xs)}>
        {freeText ? 'Edit notes in blocks' : 'Add block notes'}
      </span>
    </button>
  );

  const addEntry = () => {
    const t = entryText.trim();
    if (!t) return;
    const next = addNoteEntry(
      entries,
      { at: currentBeatSeconds(runtime), tag, text: t, questionId: activeCue?.id },
      newId('note'),
    );
    commitEntries(next);
    setEntryText('');
  };

  const removeEntry = (id: string) => {
    commitEntries(entries.filter((e) => e.id !== id));
  };

  const entryRow = (e: NoteEntry) => {
    const Icon = TAG_ICON[e.tag];
    return (
      <li
        key={e.id}
        className={cn(
          'flex items-start gap-1.5 border border-edge bg-muted px-2 py-1',
          RADIUS_SHELL,
        )}
      >
        <Icon className={cn('mt-0.5 h-3 w-3 shrink-0', TAG_TONE[e.tag])} />
        <span className="min-w-0 flex-1">
          <span className={cn('block whitespace-pre-wrap break-words text-ink', chromeText.sm)}>
            {e.text}
          </span>
          <span className={cn('font-mono text-muted-foreground', chromeText.xs)}>
            {formatBeat(e.at)} · {e.tag}
          </span>
        </span>
        <button
          tabIndex={0}
          type="button"
          onClick={() => removeEntry(e.id)}
          aria-label="Delete note"
          className={cn(
            'grid size-6 shrink-0 place-items-center text-muted-foreground hover:bg-badbg hover:text-bad',
            RADIUS_CTRL,
          )}
        >
          ×
        </button>
      </li>
    );
  };

  const grouped = groupByQuestion ? groupNotesByQuestion(entries, questions) : [];

  if (!structured) {
    // Back-compat plain-text notes. The structured-entries block stays hidden and
    // is preserved verbatim through edits.
    return (
      <div className="interview-notes flex flex-col gap-1.5">
        <p className={cn('interview-notes__hint text-muted-foreground', chromeText.xs)}>
          Private — never shown to the candidate. Saves automatically.
        </p>
        {entries.length > 0 ? (
          <p className={cn('text-muted-foreground', chromeText.xs)}>
            {entries.length} timestamped {entries.length === 1 ? 'note is' : 'notes are'} saved with
            this session. Turn on timestamped notes in settings to view them.
          </p>
        ) : null}
        {!freeText.trim() && entries.length === 0 ? (
          <StudioEmpty
            title="No notes yet"
            description="Jot private observations during the session."
            icon={FileTextIcon}
            className="py-3"
          />
        ) : null}
        {scratchPreview}
        <SaveStatusChip status={status} />
        {scratchEditor}
      </div>
    );
  }

  return (
    <div className="interview-notes flex flex-col gap-2">
      <p className={cn('interview-notes__hint text-muted-foreground', chromeText.xs)}>
        Private — anchored to the session timeline. Never shown to the candidate.
      </p>

      <div className="flex items-start gap-1.5">
        <select
          value={tag}
          onChange={(e) => setTag(e.target.value as NoteTag)}
          aria-label="Note tag"
          className={cn(
            'border border-edge bg-secondary px-1.5 py-1 text-ink2 outline-none focus:border-[var(--focus-ring)]',
            RADIUS_CTRL,
            chromeText.sm,
          )}
        >
          {NOTE_TAGS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <input
          value={entryText}
          onChange={(e) => setEntryText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e)) addEntry();
          }}
          placeholder="Log an observation…"
          aria-label="Observation"
          className={cn(
            'min-w-0 flex-1 border border-edge bg-secondary px-2 py-1 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
            RADIUS_CTRL,
            chromeText.sm,
          )}
        />
        <button
          tabIndex={0}
          type="button"
          onClick={addEntry}
          disabled={!entryText.trim()}
          aria-label="Add note"
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center bg-primary text-primary-foreground disabled:opacity-40',
            RADIUS_CTRL,
          )}
        >
          <PlusIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {threadsEnabled && entries.length > 0 ? (
        <div
          role="group"
          aria-label="Note grouping"
          className={cn('flex items-center gap-1', chromeText['2xs'])}
        >
          {(
            [
              ['Timeline', false],
              ['By question', true],
            ] as const
          ).map(([label, value]) => (
            <button
              tabIndex={0}
              key={label}
              type="button"
              aria-pressed={groupByQuestion === value}
              onClick={() => setGroupByQuestion(value)}
              className={cn(
                'h-6 flex-1 rounded-theme border font-medium transition-colors',
                groupByQuestion === value
                  ? 'border-primary bg-primary/10 text-ink'
                  : 'border-border bg-secondary text-muted-foreground hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {entries.length === 0 ? (
        <StudioEmpty
          title="No timestamped notes"
          description="Tagged notes anchor to the current timeline beat and the active question."
          icon={FileTextIcon}
          className="py-3"
        />
      ) : groupByQuestion && threadsEnabled ? (
        <div className="flex flex-col gap-2">
          {grouped.map((thread) => (
            <div key={thread.questionId ?? '__unlinked'} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate font-medium',
                    thread.question ? 'text-ink' : 'italic text-muted-foreground',
                    chromeText.xs,
                  )}
                >
                  {thread.question ?? 'Unlinked'}
                </span>
                <span className={cn('shrink-0 font-mono text-muted-foreground', chromeText['2xs'])}>
                  {thread.entries.length}
                </span>
              </div>
              <ul className="flex flex-col gap-1">{thread.entries.map(entryRow)}</ul>
            </div>
          ))}
        </div>
      ) : (
        <ul className="flex flex-col gap-1">{entries.map(entryRow)}</ul>
      )}

      <div className="flex flex-col gap-1">
        <span className={studioChrome.fieldLabel}>Scratch notes</span>
        {scratchPreview}
      </div>
      <SaveStatusChip status={status} />
      {scratchEditor}
    </div>
  );
}

export const InterviewNotesPanelBody = hostPanel('Notes', NotesBody);
