import * as Y from 'yjs';
import { LINK_PATHS, type Rect } from './ideaBoardGeometry';
import {
  color,
  finite,
  IDEA_LINK_RELATIONS,
  IDEA_SECTION_LABEL_LIMIT,
  IDEA_SECTION_LIMIT,
  IDEA_TITLE_LIMIT,
  ideaBoardMaps,
  isLockedItem,
  LINK_COLORS,
  linkStyle,
  linkWeight,
  pick,
  readIdeaBoard,
  replaceText,
  stamp,
  uid,
  type IdeaLinkStyle,
  type IdeaSection,
} from './ideaBoardDocumentModel';

export function removeIdeaNote(doc: Y.Doc, id: string): void {
  const maps = ideaBoardMaps(doc);
  doc.transact(() => {
    maps.notes.delete(id);
    maps.links.forEach((link, linkId) => {
      if (link.get('source') === id || link.get('target') === id) maps.links.delete(linkId);
    });
  });
}

export function addIdeaSection(
  doc: Y.Doc,
  point: { x: number; y: number },
  /** See `addIdeaNote`: the same section merges instead of doubling. */
  fixedId?: string,
): string | undefined {
  const maps = ideaBoardMaps(doc);
  if (fixedId && maps.sections.has(fixedId)) return fixedId;
  if (maps.sections.size >= IDEA_SECTION_LIMIT) return undefined;
  const id = fixedId || uid();
  const section = new Y.Map<unknown>();
  section.set('title', new Y.Text('New section'));
  section.set('color', 'sky');
  section.set('x', finite(point.x));
  section.set('y', finite(point.y));
  section.set('width', 660);
  section.set('height', 460);
  section.set('createdAt', stamp(maps.sections));
  maps.sections.set(id, section);
  return id;
}

export function updateIdeaSection(
  doc: Y.Doc,
  id: string,
  change: Partial<
    Pick<
      IdeaSection,
      | 'title'
      | 'color'
      | 'x'
      | 'y'
      | 'width'
      | 'height'
      | 'collapsed'
      | 'stacked'
      | 'label'
      | 'description'
    >
  >,
  /** `carryNotes: false` moves only the frame (fit-to-cards), leaving members in place. */
  options: { carryNotes?: boolean } = {},
): void {
  const maps = ideaBoardMaps(doc);
  const section = maps.sections.get(id);
  if (!section) return;
  doc.transact(() => {
    if (change.collapsed !== undefined) section.set('collapsed', change.collapsed === true);
    if (change.stacked !== undefined) {
      if (change.stacked) section.set('stacked', true);
      else section.delete('stacked');
    }
    if (change.title !== undefined && section.get('title') instanceof Y.Text)
      replaceText(section.get('title') as Y.Text, change.title.slice(0, IDEA_TITLE_LIMIT));
    if (change.color !== undefined) section.set('color', color(change.color));
    if (change.label !== undefined)
      section.set('label', change.label.trim().slice(0, IDEA_SECTION_LABEL_LIMIT));
    if (change.description !== undefined) {
      let description = section.get('description');
      if (!(description instanceof Y.Text)) {
        description = new Y.Text();
        section.set('description', description);
      }
      replaceText(description as Y.Text, change.description.slice(0, 600));
    }
    if (change.width !== undefined)
      section.set('width', Math.max(340, Math.min(1600, finite(change.width, 660))));
    if (change.height !== undefined)
      section.set('height', Math.max(280, Math.min(2000, finite(change.height, 460))));
    if (change.x !== undefined || change.y !== undefined) {
      const x = finite(change.x ?? section.get('x'));
      const y = finite(change.y ?? section.get('y'));
      const dx = x - finite(section.get('x'));
      const dy = y - finite(section.get('y'));
      section.set('x', x);
      section.set('y', y);
      if (options.carryNotes === false) return;
      maps.notes.forEach((note) => {
        if (note.get('sectionId') !== id || isLockedItem(note)) return;
        note.set('x', finite(note.get('x')) + dx);
        note.set('y', finite(note.get('y')) + dy);
      });
    }
  });
}

export function removeIdeaSection(doc: Y.Doc, id: string): void {
  const maps = ideaBoardMaps(doc);
  doc.transact(() => {
    maps.sections.delete(id);
    maps.notes.forEach((note) => {
      if (note.get('sectionId') === id) note.set('sectionId', null);
    });
  });
}

function hasLink(doc: Y.Doc, source: string, target: string, except?: string): boolean {
  for (const [id, link] of ideaBoardMaps(doc).links.entries()) {
    if (id !== except && link.get('source') === source && link.get('target') === target)
      return true;
  }
  return false;
}

/** Whether a link may join these two notes: both exist, no self-loop, no duplicate. */
export function canLinkIdeaNotes(
  doc: Y.Doc,
  source: string,
  target: string,
  except?: string,
): boolean {
  const maps = ideaBoardMaps(doc);
  return (
    source !== target &&
    maps.notes.has(source) &&
    maps.notes.has(target) &&
    !hasLink(doc, source, target, except)
  );
}

function writeLinkStyle(link: Y.Map<unknown>, style: Partial<IdeaLinkStyle>): void {
  if (style.path !== undefined) link.set('path', pick(style.path, LINK_PATHS, 'bezier'));
  if (style.color !== undefined) link.set('color', pick(style.color, LINK_COLORS, 'accent'));
  if (style.dash !== undefined)
    link.set('dash', pick(style.dash, ['solid', 'dashed', 'dotted'] as const, 'solid'));
  if (style.marker !== undefined)
    link.set('marker', pick(style.marker, ['end', 'both', 'none'] as const, 'end'));
  if (style.animated !== undefined) link.set('animated', style.animated === true);
  if (style.weight !== undefined) {
    const weight = linkWeight(style.weight);
    if (weight === null) link.delete('weight');
    else link.set('weight', weight);
  }
  if (style.relation !== undefined)
    link.set('relation', pick(style.relation, IDEA_LINK_RELATIONS, 'none'));
}

export function addIdeaLink(
  doc: Y.Doc,
  source: string,
  target: string,
  style: Partial<IdeaLinkStyle> = {},
  label = '',
  fixedId?: string,
): string | undefined {
  if (fixedId && ideaBoardMaps(doc).links.has(fixedId)) return fixedId;
  if (!canLinkIdeaNotes(doc, source, target)) return undefined;
  return insertIdeaLink(doc, source, target, style, label, fixedId);
}

/**
 * Write a link without checking that its ends are in this document — for the
 * board's local layer, whose links may end on shared cards. Refuses
 * self-loops, duplicates and a full board.
 */
export function insertIdeaLink(
  doc: Y.Doc,
  source: string,
  target: string,
  style: Partial<IdeaLinkStyle> = {},
  label = '',
  fixedId?: string,
): string | undefined {
  const maps = ideaBoardMaps(doc);
  if (source === target || hasLink(doc, source, target) || maps.links.size >= 600) return undefined;
  const id = fixedId || uid();
  const link = new Y.Map<unknown>();
  link.set('source', source);
  link.set('target', target);
  link.set('label', new Y.Text(label.slice(0, 80)));
  writeLinkStyle(link, style);
  maps.links.set(id, link);
  return id;
}

export function styleIdeaLink(doc: Y.Doc, id: string, style: Partial<IdeaLinkStyle>): void {
  const link = ideaBoardMaps(doc).links.get(id);
  if (link) doc.transact(() => writeLinkStyle(link, style));
}

/** Move one end of a link to another note. Refuses self-loops and duplicates. */
export function reconnectIdeaLink(
  doc: Y.Doc,
  id: string,
  end: 'source' | 'target',
  noteId: string,
): boolean {
  const link = ideaBoardMaps(doc).links.get(id);
  if (!link) return false;
  const source = end === 'source' ? noteId : String(link.get('source') ?? '');
  const target = end === 'target' ? noteId : String(link.get('target') ?? '');
  if (!canLinkIdeaNotes(doc, source, target, id)) return false;
  link.set(end, noteId);
  return true;
}

export function reverseIdeaLink(doc: Y.Doc, id: string): void {
  const link = ideaBoardMaps(doc).links.get(id);
  if (!link) return;
  const source = String(link.get('source') ?? '');
  const target = String(link.get('target') ?? '');
  if (hasLink(doc, target, source, id)) return;
  doc.transact(() => {
    link.set('source', target);
    link.set('target', source);
  });
}

/**
 * Delete a note but keep the flow: every incoming source is wired to every
 * outgoing target (React Flow's "delete middle node"). Labels from the
 * outgoing side carry over. Returns how many bridges were made.
 */
export function removeIdeaNoteBridged(doc: Y.Doc, id: string): number {
  const maps = ideaBoardMaps(doc);
  const incoming: { source: string; style: IdeaLinkStyle }[] = [];
  const outgoing: { target: string; label: string }[] = [];
  maps.links.forEach((link) => {
    if (link.get('target') === id && link.get('source') !== id)
      incoming.push({ source: String(link.get('source')), style: linkStyle(link) });
    if (link.get('source') === id && link.get('target') !== id) {
      const label = link.get('label');
      outgoing.push({
        target: String(link.get('target')),
        label: label instanceof Y.Text ? label.toString() : '',
      });
    }
  });
  let bridged = 0;
  doc.transact(() => {
    removeIdeaNote(doc, id);
    for (const from of incoming) {
      for (const to of outgoing) {
        if (addIdeaLink(doc, from.source, to.target, from.style, to.label)) bridged++;
      }
    }
  });
  return bridged;
}

/** Remove a mixed selection in one transaction (one undo step). */
export function removeIdeaItems(
  doc: Y.Doc,
  items: { notes?: readonly string[]; sections?: readonly string[]; links?: readonly string[] },
): void {
  const maps = ideaBoardMaps(doc);
  const notes = new Set(items.notes ?? []);
  const sections = new Set(items.sections ?? []);
  doc.transact(() => {
    for (const id of items.links ?? []) maps.links.delete(id);
    for (const id of sections) maps.sections.delete(id);
    for (const id of notes) maps.notes.delete(id);
    if (sections.size)
      maps.notes.forEach((note) => {
        const section = note.get('sectionId');
        if (typeof section === 'string' && sections.has(section)) note.set('sectionId', null);
      });
    if (notes.size)
      maps.links.forEach((link, id) => {
        if (notes.has(String(link.get('source'))) || notes.has(String(link.get('target'))))
          maps.links.delete(id);
      });
  });
}

/** Commit many card moves at once — multi-drag, auto-layout, collision spreads. */
export function moveIdeaNotes(
  doc: Y.Doc,
  moves: readonly { id: string; x: number; y: number; sectionId?: string | null }[],
): void {
  const maps = ideaBoardMaps(doc);
  doc.transact(() => {
    for (const move of moves) {
      const note = maps.notes.get(move.id);
      if (!note || isLockedItem(note)) continue;
      note.set('x', finite(move.x));
      note.set('y', finite(move.y));
      if (move.sectionId !== undefined)
        note.set(
          'sectionId',
          move.sectionId && maps.sections.has(move.sectionId) ? move.sectionId : null,
        );
    }
  });
}

/** Wrap cards in a new section sized to their bounds (selection grouping). */
export function groupIdeaNotes(
  doc: Y.Doc,
  ids: readonly string[],
  bounds: Rect,
  title = 'Group',
): string | undefined {
  const maps = ideaBoardMaps(doc);
  if (
    !ids.length ||
    maps.sections.size >= IDEA_SECTION_LIMIT ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width + 56 > 1600 ||
    bounds.height + 104 > 2000 ||
    ids.some((id) => {
      const note = maps.notes.get(id);
      return !note || isLockedItem(note);
    })
  )
    return undefined;
  let sectionId: string | undefined;
  doc.transact(() => {
    sectionId = addIdeaSection(doc, { x: bounds.x - 28, y: bounds.y - 76 });
    if (!sectionId) return;
    const section = maps.sections.get(sectionId)!;
    replaceText(section.get('title') as Y.Text, title.slice(0, IDEA_TITLE_LIMIT));
    section.set('width', Math.max(340, Math.min(1600, Math.round(bounds.width + 56))));
    section.set('height', Math.max(280, Math.min(2000, Math.round(bounds.height + 104))));
    for (const id of ids) maps.notes.get(id)?.set('sectionId', sectionId);
  });
  return sectionId;
}

/**
 * Put `noteId` in the middle of link `id`: source → note keeps the link's
 * style and label, note → target copies the style. One transaction.
 */
export function insertIdeaNoteOnLink(doc: Y.Doc, id: string, noteId: string): boolean {
  const maps = ideaBoardMaps(doc);
  const link = maps.links.get(id);
  if (!link || !maps.notes.has(noteId)) return false;
  const source = String(link.get('source') ?? '');
  const target = String(link.get('target') ?? '');
  if (!source || !target || source === noteId || target === noteId) return false;
  if (maps.links.size >= 600 || !canLinkIdeaNotes(doc, noteId, target)) return false;
  const style = linkStyle(link);
  let ok = false;
  doc.transact(() => {
    link.set('target', noteId);
    ok = !!addIdeaLink(doc, noteId, target, style);
  });
  return ok;
}

export function updateIdeaLink(doc: Y.Doc, id: string, label: string): void {
  const text = ideaBoardMaps(doc).links.get(id)?.get('label');
  if (text instanceof Y.Text) doc.transact(() => replaceText(text, label.slice(0, 80)));
}

export function removeIdeaLink(doc: Y.Doc, id: string): void {
  ideaBoardMaps(doc).links.delete(id);
}

export function sectionAtPoint(
  sections: readonly IdeaSection[],
  x: number,
  y: number,
): string | null {
  for (const section of [...sections].reverse()) {
    if (
      x >= section.x &&
      x <= section.x + section.width &&
      y >= section.y &&
      y <= section.y + section.height
    )
      return section.id;
  }
  return null;
}

export function arrangeIdeaBoard(doc: Y.Doc, page = 'main'): void {
  const all = readIdeaBoard(doc);
  const onPage = (item: { page?: string | undefined }) => (item.page ?? 'main') === page;
  const snapshot = { notes: all.notes.filter(onPage), sections: all.sections.filter(onPage) };
  const maps = ideaBoardMaps(doc);
  const notesBySection = new Map<string, typeof snapshot.notes>();
  for (const note of snapshot.notes) {
    if (!note.sectionId) continue;
    const list = notesBySection.get(note.sectionId);
    if (list) list.push(note);
    else notesBySection.set(note.sectionId, [note]);
  }
  doc.transact(() => {
    let sectionY = 80;
    for (const section of snapshot.sections) {
      const members = notesBySection.get(section.id) ?? [];
      if (members.some((note) => isLockedItem(maps.notes.get(note.id)!))) continue;
      const rows = Math.max(1, Math.ceil(members.length / 2));
      const height = Math.max(320, 104 + rows * 218);
      const sectionMap = maps.sections.get(section.id)!;
      sectionMap.set('x', 80);
      sectionMap.set('y', sectionY);
      sectionMap.set('width', 660);
      sectionMap.set('height', height);
      members.forEach((note, index) => {
        const item = maps.notes.get(note.id)!;
        item.set('x', 106 + (index % 2) * 310);
        item.set('y', sectionY + 78 + Math.floor(index / 2) * 218);
      });
      sectionY += height + 34;
    }
    snapshot.notes
      .filter(
        (note) =>
          (!note.sectionId || !maps.sections.has(note.sectionId)) &&
          !isLockedItem(maps.notes.get(note.id)!),
      )
      .forEach((note, index) => {
        const item = maps.notes.get(note.id)!;
        item.set('x', 80 + (index % 3) * 310);
        item.set('y', sectionY + Math.floor(index / 3) * 218);
        item.set('sectionId', null);
      });
  });
}

/**
 * Removes legacy `interview`-kind cards from the canvas document and cleans up
 * any sections that only contained interview cards, along with any links touching
 * those cards.
 */
export function removeInterviewCardsFromBoard(doc: Y.Doc): number {
  const maps = ideaBoardMaps(doc);
  const interviewNoteIds: string[] = [];

  maps.notes.forEach((note, id) => {
    if (note.get('kind') === 'interview') {
      interviewNoteIds.push(id);
    }
  });

  if (!interviewNoteIds.length) return 0;
  const noteIdSet = new Set(interviewNoteIds);

  const emptySections: string[] = [];
  maps.sections.forEach((_, sectionId) => {
    let totalNotes = 0;
    let interviewNotes = 0;
    maps.notes.forEach((note) => {
      if (note.get('sectionId') === sectionId) {
        totalNotes++;
        if (note.get('kind') === 'interview') {
          interviewNotes++;
        }
      }
    });
    if (totalNotes > 0 && totalNotes === interviewNotes) {
      emptySections.push(sectionId);
    }
  });

  const linksToDelete: string[] = [];
  maps.links.forEach((link, linkId) => {
    const source = String(link.get('source') ?? '');
    const target = String(link.get('target') ?? '');
    if (noteIdSet.has(source) || noteIdSet.has(target)) {
      linksToDelete.push(linkId);
    }
  });

  doc.transact(() => {
    for (const id of interviewNoteIds) {
      maps.notes.delete(id);
    }
    for (const id of emptySections) {
      maps.sections.delete(id);
    }
    for (const id of linksToDelete) {
      maps.links.delete(id);
    }
  });

  return interviewNoteIds.length;
}
