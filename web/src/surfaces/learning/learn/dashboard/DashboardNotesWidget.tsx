import { NotesLibraryPanel } from '../notes/NotesLibraryPanel';

/**
 * One title for one box.
 *
 * This used to be two things: a `<details><summary>Notes library</summary>`
 * wrapper around a panel that already declares its own region name and
 * aria-level-2 heading — two competing titles for one box — and a separate
 * "My Scratch" section whose entire body was one navigation button. Scratch
 * is its own page, so this host stays a plain `<div>`: it supplies the widget
 * chrome while `NotesLibraryPanel` stays the single region named "Your notes"
 * with the single heading.
 */
export function DashboardNotesWidget({ onOpenProblem }: { onOpenProblem: (id: string) => void }) {
  return (
    <div className="lw lw--notes ph-no-capture" data-analytics-sensitive="true">
      <NotesLibraryPanel onOpenProblem={onOpenProblem} />
    </div>
  );
}
