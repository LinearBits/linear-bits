/**
 * The board's find field and filters: one predicate for every card on every
 * page, the hits list (this page first), and the jump to a hit — across pages
 * when it lives on another one.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IdeaKind, IdeaNote, IdeaStatus } from './ideaBoardDocument';
import { settingsKinds } from './ideaNodeKinds';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const noMask = () => false;

export function useIdeaBoardSearch({
  board,
  notesById,
  jumpTo,
  masked = noMask,
}: {
  board: Pick<IdeaBoardApi, 'notes' | 'allNotes' | 'activePage' | 'pageOf' | 'setActivePage'>;
  /** The cards on this page, so a jump across pages lands once they arrive. */
  notesById: ReadonlyMap<string, IdeaNote>;
  jumpTo: (id: string) => void;
  /** Cards whose name this viewer may not see (a room under hidden hints): found by body only. */
  masked?: (note: IdeaNote) => boolean;
}) {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<IdeaKind | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<IdeaStatus | 'all'>('all');
  const [focusOnly, setFocusOnly] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Every kind on the board (any page: search spans them all) can be filtered
  // to, not a hand-kept subset.
  const filterKinds = useMemo(() => {
    const present = new Set(board.allNotes.map((note) => note.kind));
    return settingsKinds().filter(
      (module) => present.has(module.kind) || module.kind === kindFilter,
    );
  }, [board.allNotes, kindFilter]);
  // One predicate for every card on every page: the same fields and filters
  // whether the hit is on this page or another one.
  const matchesSearch = useCallback(
    (note: IdeaNote, needle: string) =>
      (kindFilter === 'all' || note.kind === kindFilter) &&
      (statusFilter === 'all' || note.status === statusFilter) &&
      (!focusOnly || note.priority) &&
      (!needle ||
        (masked(note)
          ? note.body
          : `${note.title} ${note.body} ${typeof note.meta.options === 'string' ? note.meta.options : ''} ${note.author} ${note.assignee} ${note.tags.join(' ')} ${note.referenceId}`
        )
          .toLowerCase()
          .includes(needle)),
    [kindFilter, statusFilter, focusOnly, masked],
  );
  // One pass per document change or filter edit, not two string builds per card per frame.
  const matchingIds = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const ids = new Set<string>();
    for (const note of board.notes) if (matchesSearch(note, needle)) ids.add(note.id);
    return ids;
  }, [board.notes, query, matchesSearch]);
  // Search looks across every page; hits on this page come first.
  const { notes, allNotes, activePage, pageOf } = board;
  const hits = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const here = notes.filter((note) => matchingIds.has(note.id));
    const elsewhere = allNotes.filter(
      (note) => pageOf(note) !== activePage && matchesSearch(note, needle),
    );
    return [...here, ...elsewhere].slice(0, 10);
  }, [query, notes, allNotes, activePage, pageOf, matchingIds, matchesSearch]);

  /** A card on another page: go there, then jump to it once it is on screen. */
  const pendingJumpRef = useRef<string | null>(null);
  const open = (note: IdeaNote) => {
    if (board.pageOf(note) === board.activePage) {
      jumpTo(note.id);
      return;
    }
    pendingJumpRef.current = note.id;
    board.setActivePage(board.pageOf(note));
  };
  useEffect(() => {
    const id = pendingJumpRef.current;
    if (!id || !notesById.has(id)) return;
    pendingJumpRef.current = null;
    requestAnimationFrame(() => jumpTo(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the page's cards arrive
  }, [notesById]);
  /** Enter on the search field and a click on a hit do the same thing. */
  const pick = (note: IdeaNote) => {
    setQuery('');
    inputRef.current?.blur();
    open(note);
  };

  return {
    query,
    setQuery,
    kindFilter,
    setKindFilter,
    statusFilter,
    setStatusFilter,
    focusOnly,
    setFocusOnly,
    inputRef,
    filterKinds,
    matchingIds,
    hits,
    /** Jump to a card (another page first if need be), keeping the field as it is. */
    open,
    pick,
    filtering: !!query || kindFilter !== 'all' || statusFilter !== 'all' || focusOnly,
  };
}
