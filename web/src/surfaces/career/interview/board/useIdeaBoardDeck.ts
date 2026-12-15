/**
 * The board's slide deck, live from its Yjs document, with the edits the
 * slide-order editor makes. Edits need an editable board.
 *
 * Speaker notes are the presenter's own: they live in this browser's local
 * layer (`notesDoc`), never in the shared document every guest receives. So
 * does whatever names a private item: a private slide's title, framing and
 * place in the show, and any slide's focus on a private card.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import {
  addDeckView,
  deckMap,
  patchDeck,
  readDeck,
  removeDeckEntry,
  resetDeckOrder,
  setSlideIncluded,
  writeDeckOrder,
  type Deck,
  type DeckEntry,
  type DeckPatch,
} from './ideaBoardDeck';
import { ideaBoardMaps } from './ideaBoardDocument';
import type { Rect } from './ideaBoardGeometry';
import { DEFAULT_PAGE_ID } from './ideaBoardPages';

const EMPTY: Deck = {};
const EMPTY_DECKS = { shared: EMPTY, local: EMPTY, deck: EMPTY };

/** Fields of a private slide (a card or section in the local layer) that stay local too. */
const PRIVATE_SLIDE_FIELDS = ['title', 'focus', 'zoom', 'pos', 'skip'] as const;

export function useIdeaBoardDeck(
  doc: Y.Doc | null,
  canEdit: boolean,
  notesDoc: Y.Doc | null = null,
  /**
   * The ref (`card:<id>`, `section:<id>`) names a private or host-only item:
   * its slide's title and framing, and a focus on that card, stay local.
   */
  isPrivateRef: (ref: string) => boolean = () => false,
  /** The board page the editor shows: new saved views belong to it. */
  page: string = DEFAULT_PAGE_ID,
  /** This viewer owns the board (solo, or the room's host), not a guest with edit access. */
  owner = true,
) {
  const [decks, setDecks] = useState<{ shared: Deck; local: Deck; deck: Deck }>(EMPTY_DECKS);
  const deck = decks.deck;
  const privateRef = useRef(isPrivateRef);
  privateRef.current = isPrivateRef;
  useEffect(() => {
    if (!doc) {
      setDecks(EMPTY_DECKS);
      return;
    }
    const map = deckMap(doc);
    const notesMap = notesDoc ? deckMap(notesDoc) : null;
    const refresh = () => {
      const shared = readDeck(doc);
      setDecks({
        shared,
        local: notesDoc ? readDeck(notesDoc) : EMPTY,
        deck: withLocalNotes(shared, notesDoc),
      });
    };
    // Notes an older client wrote into the shared deck move to the owner's
    // local layer, so they stop reaching every guest. Never a guest's: the
    // host would lose them.
    if (notesDoc && canEdit && owner) moveSharedNotes(doc, notesDoc);
    refresh();
    map.observeDeep(refresh);
    notesMap?.observeDeep(refresh);
    return () => {
      map.unobserveDeep(refresh);
      notesMap?.unobserveDeep(refresh);
    };
  }, [doc, notesDoc, canEdit, owner]);

  const editable = !!doc && canEdit;
  // A card or section made private after its slide was titled or framed: what
  // the shared deck still says about it moves to the local layer, so the room's
  // document stops carrying it.
  const leaked = editable && notesDoc ? leakedRefs(decks.shared, isPrivateRef).join('\n') : '';
  useEffect(() => {
    if (!leaked || !doc || !notesDoc) return;
    moveLeakedFields(doc, notesDoc, leaked.split('\n'), privateRef.current);
  }, [leaked, doc, notesDoc]);
  // Shared again ("Share this", an undone "Make private"): the title and framing
  // kept local while it was private go back to the room's deck, so guests see
  // them and later edits are not hidden under a stale local copy.
  const stranded =
    editable && doc && notesDoc ? strandedRefs(doc, decks.local, isPrivateRef).join('\n') : '';
  useEffect(() => {
    if (!stranded || !doc || !notesDoc) return;
    moveStrandedFields(doc, notesDoc, stranded.split('\n'), privateRef.current);
  }, [stranded, doc, notesDoc]);

  const edit = useCallback(
    <T>(fn: (active: Y.Doc) => T): T | undefined => (doc && canEdit ? fn(doc) : undefined),
    [doc, canEdit],
  );
  const patch = useCallback(
    (ref: string, change: DeckPatch) => {
      if (!doc || !canEdit) return;
      if (!notesDoc) {
        patchDeck(doc, ref, change);
        return;
      }
      const local: DeckPatch = {};
      const shared: DeckPatch = { ...change };
      const privateSlide = privateRef.current(ref);
      const keys = privateSlide ? ['notes', ...PRIVATE_SLIDE_FIELDS] : ['notes'];
      for (const key of keys as (keyof DeckPatch)[]) {
        if (shared[key] === undefined) continue;
        (local as Record<string, unknown>)[key] = shared[key];
        delete shared[key];
      }
      // A shared slide framed on a private card keeps that focus local (the
      // card's id and place never reach the room); framing anything else
      // clears the local one so it cannot shadow the shared focus.
      if (!privateSlide && typeof change.focus === 'string') {
        const hidden = privateRef.current(`card:${change.focus}`);
        local.focus = hidden ? change.focus : null;
        shared.focus = hidden ? null : change.focus;
      } else if (!privateSlide && change.focus === null) local.focus = null;
      if (Object.keys(local).length) patchDeck(notesDoc, ref, local);
      if (Object.keys(shared).length) patchDeck(doc, ref, shared);
    },
    [doc, notesDoc, canEdit],
  );

  return useMemo(
    () => ({
      deck,
      canEdit: editable,
      patch,
      // A private slide's place in the show stays in the local layer: the
      // room's deck never names it.
      reorder: (refs: readonly string[]) =>
        edit((active) => {
          if (!notesDoc) return writeDeckOrder(active, refs);
          writeDeckOrder(active, refs, (ref) => !privateRef.current(ref));
          writeDeckOrder(notesDoc, refs, (ref) => privateRef.current(ref));
        }),
      /** Default order for these refs (the page's slides), or the whole deck. */
      resetOrder: (refs?: readonly string[]) =>
        edit((active) => {
          resetDeckOrder(active, refs);
          if (notesDoc) resetDeckOrder(notesDoc, refs);
        }),
      include: (row: { id: string; byDefault: boolean }, on: boolean) =>
        edit((active) =>
          setSlideIncluded(
            notesDoc && privateRef.current(row.id) ? notesDoc : active,
            deck,
            row,
            on,
          ),
        ),
      addView: (rect: Rect, title: string) =>
        edit((active) => addDeckView(active, deck, rect, title, page)),
      remove: (ref: string) =>
        edit((active) => {
          removeDeckEntry(active, ref);
          if (notesDoc) removeDeckEntry(notesDoc, ref);
        }),
    }),
    [deck, editable, edit, patch, notesDoc, page],
  );
}

/**
 * The shared deck with this browser's local entries laid over it: speaker
 * notes come from the local layer only (a peer's shared notes are ignored),
 * and a private slide's local title and framing win.
 */
function withLocalNotes(deck: Deck, notesDoc: Y.Doc | null): Deck {
  if (!notesDoc) return deck;
  const local = readDeck(notesDoc);
  const out: Record<string, DeckEntry> = {};
  for (const [ref, entry] of Object.entries(deck)) {
    const { notes: _shared, ...rest } = entry;
    out[ref] = rest;
  }
  for (const [ref, entry] of Object.entries(local)) {
    const overlay: DeckEntry = {};
    if (entry.notes) overlay.notes = entry.notes;
    for (const key of PRIVATE_SLIDE_FIELDS) {
      if (entry[key] !== undefined) Object.assign(overlay, { [key]: entry[key] });
    }
    if (Object.keys(overlay).length) out[ref] = { ...out[ref], ...overlay };
  }
  return out;
}

/**
 * Shared deck entries that name a private item: a private slide's title or
 * framing, or a shared slide's focus on a private card.
 */
function leakedRefs(shared: Deck, isPrivateRef: (ref: string) => boolean): string[] {
  const out: string[] = [];
  for (const [ref, entry] of Object.entries(shared)) {
    const leaks = isPrivateRef(ref)
      ? PRIVATE_SLIDE_FIELDS.some((key) => entry[key] !== undefined)
      : !!entry.focus && isPrivateRef(`card:${entry.focus}`);
    if (leaks) out.push(ref);
  }
  return out;
}

/** Move what `leakedRefs` found into the local layer (local wins) and clear it from the shared deck. */
function moveLeakedFields(
  shared: Y.Doc,
  local: Y.Doc,
  refs: readonly string[],
  isPrivateRef: (ref: string) => boolean,
): void {
  const sharedDeck = readDeck(shared);
  const mine = readDeck(local);
  for (const ref of refs) {
    const entry = sharedDeck[ref];
    if (!entry) continue;
    const keys = isPrivateRef(ref) ? PRIVATE_SLIDE_FIELDS : (['focus'] as const);
    const moved: DeckPatch = {};
    const cleared: DeckPatch = {};
    for (const key of keys) {
      if (entry[key] === undefined) continue;
      if (mine[ref]?.[key] === undefined) Object.assign(moved, { [key]: entry[key] });
      cleared[key] = null;
    }
    if (Object.keys(moved).length) patchDeck(local, ref, moved);
    if (Object.keys(cleared).length) patchDeck(shared, ref, cleared);
  }
}

/** Whether `ref` names a card or section that is in the room's document now. */
function inSharedDoc(shared: Y.Doc, ref: string): boolean {
  const split = ref.indexOf(':');
  const kind = ref.slice(0, split);
  const id = ref.slice(split + 1);
  const maps = ideaBoardMaps(shared);
  if (kind === 'card') return maps.notes.has(id);
  if (kind === 'section') return maps.sections.has(id);
  return false;
}

/**
 * What a local slide entry holds that belongs in the shared deck now: its card
 * or section is back in the room's document. A deleted private card's entry
 * stays local (it is not "shared" just because it is gone).
 */
function strandedFields(
  shared: Y.Doc,
  ref: string,
  entry: DeckEntry,
  isPrivateRef: (ref: string) => boolean,
): DeckPatch {
  const out: DeckPatch = {};
  if (isPrivateRef(ref) || !inSharedDoc(shared, ref)) return out;
  if (entry.title !== undefined) out.title = entry.title;
  if (entry.zoom !== undefined) out.zoom = entry.zoom;
  if (entry.pos !== undefined) out.pos = entry.pos;
  if (entry.skip !== undefined) out.skip = entry.skip;
  // A focus on a card that is not in the room's document stays local.
  if (
    entry.focus &&
    !isPrivateRef(`card:${entry.focus}`) &&
    inSharedDoc(shared, `card:${entry.focus}`)
  )
    out.focus = entry.focus;
  return out;
}

function strandedRefs(
  shared: Y.Doc,
  local: Deck,
  isPrivateRef: (ref: string) => boolean,
): string[] {
  return Object.entries(local)
    .filter(([ref, entry]) => Object.keys(strandedFields(shared, ref, entry, isPrivateRef)).length)
    .map(([ref]) => ref);
}

/** Move what `strandedRefs` found back into the shared deck (the local copy is the newest). */
function moveStrandedFields(
  shared: Y.Doc,
  local: Y.Doc,
  refs: readonly string[],
  isPrivateRef: (ref: string) => boolean,
): void {
  const mine = readDeck(local);
  for (const ref of refs) {
    const entry = mine[ref];
    if (!entry) continue;
    const moved = strandedFields(shared, ref, entry, isPrivateRef);
    const keys = Object.keys(moved) as (keyof DeckPatch)[];
    if (!keys.length) continue;
    patchDeck(shared, ref, moved);
    patchDeck(local, ref, Object.fromEntries(keys.map((key) => [key, null])) as DeckPatch);
  }
}

/** Move speaker notes out of the shared deck into the local layer (local wins). */
function moveSharedNotes(shared: Y.Doc, local: Y.Doc): void {
  const moved = Object.entries(readDeck(shared)).filter(([, entry]) => entry.notes);
  if (!moved.length) return;
  const mine = readDeck(local);
  for (const [ref, entry] of moved) {
    if (!mine[ref]?.notes) patchDeck(local, ref, { notes: entry.notes! });
    patchDeck(shared, ref, { notes: null });
  }
}

export type IdeaBoardDeckApi = ReturnType<typeof useIdeaBoardDeck>;
