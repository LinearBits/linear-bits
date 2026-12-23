/**
 * The active story's notes — description / acceptance criteria everyone can read
 * while estimating, so votes are grounded in shared context. The host edits them
 * inline; guests see them read-only. Hidden entirely when there's nothing to
 * show and nothing to add.
 */
import { useEffect, useState } from 'react';
import { CheckIcon, FileTextIcon, PencilIcon, XIcon } from 'lucide-react';
import { usePokerStrings } from '../strings';
import type { PokerStory } from '../logic';

export function StoryNotesCard({
  story,
  isHost,
  onSetNotes,
}: {
  story: PokerStory | null;
  isHost: boolean;
  onSetNotes: (id: string, notes: string) => void;
}) {
  const t = usePokerStrings();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  // Leave edit mode when the active story changes out from under us.
  useEffect(() => {
    setEditing(false);
  }, [story?.id]);

  if (!story) return null;
  const notes = story.notes?.trim() ?? '';
  // Rendered from the stored text's own lines, blank edges skipped, so a row's
  // index is the line `toggleChecklist` rewrites. Rendering the trimmed text
  // shifted every index after a leading blank line: ticking one box flipped the
  // line above it.
  const lines = (story.notes ?? '').split('\n');
  let firstLine = 0;
  while (firstLine < lines.length && !lines[firstLine]!.trim()) firstLine++;
  let lastLine = lines.length - 1;
  while (lastLine >= firstLine && !lines[lastLine]!.trim()) lastLine--;

  if (editing) {
    return (
      <section className="rounded-2xl border border-cyan-300/40 bg-white/80 p-3 shadow-sm dark:border-cyan-300/20 dark:bg-slate-950/50">
        <textarea
          value={draft}
          autoFocus
          rows={3}
          onChange={(e) => setDraft(e.target.value.slice(0, 2000))}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false);
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              onSetNotes(story.id, draft);
              setEditing(false);
            }
          }}
          placeholder={t.poker.notesPlaceholder}
          className="ws-scroll min-h-16 w-full resize-y rounded-xl border border-white/60 bg-white/85 px-3 py-2 text-sm font-medium leading-snug text-slate-800 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-300/25 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
        />
        <div className="mt-2 flex justify-end gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <XIcon className="h-3.5 w-3.5" />
            {t.poker.cancel}
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              onSetNotes(story.id, draft);
              setEditing(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-cyan-500"
          >
            <CheckIcon className="h-3.5 w-3.5" />
            {t.poker.save}
          </button>
        </div>
      </section>
    );
  }

  if (!notes) {
    if (!isHost) return null;
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          setDraft('');
          setEditing(true);
        }}
        className="inline-flex items-center gap-1.5 self-start rounded-xl border border-dashed border-slate-300/70 px-3 py-1.5 text-xs font-bold text-slate-500 transition hover:border-cyan-300 hover:text-cyan-700 dark:border-white/15 dark:text-slate-400 dark:hover:border-cyan-300/40"
      >
        <FileTextIcon className="h-3.5 w-3.5" />
        {t.poker.notesAdd}
      </button>
    );
  }

  const toggleChecklist = (lineIndex: number) => {
    if (!isHost) return;
    const lines = (story.notes ?? '').split('\n');
    const line = lines[lineIndex];
    if (!line) return;
    const match = line.match(/^(\s*[-*]\s*\[)([ xX])(\]\s*.*)$/);
    if (!match) return;
    const checked = match[2]!.toLowerCase() === 'x';
    const nextChar = checked ? ' ' : 'x';
    lines[lineIndex] = `${match[1]}${nextChar}${match[3]}`;
    onSetNotes(story.id, lines.join('\n'));
  };

  return (
    <section className="group rounded-2xl border border-white/60 bg-white/72 p-3 shadow-sm dark:border-white/10 dark:bg-white/5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
          <FileTextIcon className="h-3.5 w-3.5" />
          {t.poker.notes}
        </span>
        {isHost ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              setDraft(story.notes ?? '');
              setEditing(true);
            }}
            aria-label={t.poker.editStory}
            className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 opacity-70 transition hover:bg-slate-100 hover:text-slate-700 hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            <PencilIcon className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 text-sm font-medium leading-snug text-slate-600 dark:text-slate-300">
        {lines.slice(firstLine, lastLine + 1).map((line, offset) => {
          const idx = firstLine + offset;
          const match = line.match(/^(\s*[-*]\s*\[)([ xX])(\]\s*)(.*)$/);
          if (match) {
            const checked = match[2]!.toLowerCase() === 'x';
            const text = match[4];
            return (
              <label
                key={idx}
                className="flex cursor-pointer items-start gap-2 select-none hover:text-slate-900 dark:hover:text-white"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!isHost}
                  onChange={() => toggleChecklist(idx)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 dark:border-white/20 dark:bg-slate-900"
                />
                <span
                  className={
                    checked ? 'flex-1 text-slate-400 line-through dark:text-slate-500' : 'flex-1'
                  }
                >
                  {text}
                </span>
              </label>
            );
          }
          return (
            <p key={idx} className="whitespace-pre-wrap">
              {line}
            </p>
          );
        })}
      </div>
    </section>
  );
}
