import * as Y from 'yjs';
import {
  IDEA_NOTE_LIMIT,
  addIdeaLink,
  addIdeaNote,
  ideaBoardMaps,
  readIdeaSections,
  sectionAtPoint,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  type IdeaBoardSnapshot,
  type IdeaLink,
  type IdeaNote,
} from './ideaBoardDocument';

/** Marks clipboard text as Ideas-board cards, so pasting elsewhere stays plain JSON. */
const IDEA_CLIPBOARD_TYPE = 'linear-pad/idea-board@1';
/** Cards one copy (or one ⌘D) carries. */
export const MAX_CLIPBOARD_NOTES = 60;

type ClipNote = Omit<IdeaNote, 'votes' | 'author' | 'createdAt' | 'sectionId'>;
type ClipLink = Omit<IdeaLink, 'id'>;

export interface IdeaClipboard {
  type: typeof IDEA_CLIPBOARD_TYPE;
  notes: ClipNote[];
  links: ClipLink[];
}

/** Selected cards plus every link that runs between two of them. */
export function copyIdeaSelection(
  snapshot: Pick<IdeaBoardSnapshot, 'notes' | 'links'>,
  noteIds: readonly string[],
): IdeaClipboard | null {
  const ids = new Set(noteIds);
  const notes = snapshot.notes
    .filter((note) => ids.has(note.id))
    .slice(0, MAX_CLIPBOARD_NOTES)
    .map(({ votes: _v, author: _a, createdAt: _c, sectionId: _s, ...rest }) => rest);
  if (!notes.length) return null;
  const kept = new Set(notes.map((note) => note.id));
  const links = snapshot.links
    .filter((link) => kept.has(link.source) && kept.has(link.target))
    .map(({ id: _id, ...rest }) => rest);
  return { type: IDEA_CLIPBOARD_TYPE, notes, links };
}

const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const size = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

/**
 * Clipboard text is untrusted (another app, another board version): coerce
 * every field to its type so a bad value cannot throw mid-paste and leave half
 * a paste behind. Enums, sizes, meta, media and strokes are re-validated on write.
 */
function sanitizeClipNote(note: ClipNote): ClipNote {
  const raw = note as unknown as Record<string, unknown>;
  return {
    ...note,
    title: text(raw.title),
    body: text(raw.body),
    blocksJson: text(raw.blocksJson),
    rich: text(raw.rich),
    assignee: text(raw.assignee),
    referenceId: text(raw.referenceId),
    palaceId: text(raw.palaceId),
    language: text(raw.language),
    media: text(raw.media),
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((tag): tag is string => typeof tag === 'string')
      : [],
    strokes: Array.isArray(raw.strokes)
      ? raw.strokes.filter((stroke): stroke is string => typeof stroke === 'string')
      : [],
    meta: raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? note.meta : {},
    priority: raw.priority === true,
    width: size(raw.width),
    height: size(raw.height),
  };
}

export function parseIdeaClipboard(text: string): IdeaClipboard | null {
  if (!text || !text.includes(IDEA_CLIPBOARD_TYPE)) return null;
  try {
    const value = JSON.parse(text) as Partial<IdeaClipboard>;
    if (value?.type !== IDEA_CLIPBOARD_TYPE || !Array.isArray(value.notes)) return null;
    const notes = value.notes
      .filter(
        (note): note is ClipNote =>
          !!note &&
          typeof note.id === 'string' &&
          Number.isFinite(note.x) &&
          Number.isFinite(note.y),
      )
      .slice(0, MAX_CLIPBOARD_NOTES)
      .map(sanitizeClipNote);
    const links = (Array.isArray(value.links) ? value.links : [])
      .filter(
        (link): link is ClipLink =>
          !!link && typeof link.source === 'string' && typeof link.target === 'string',
      )
      .map((link) => ({ ...link, label: typeof link.label === 'string' ? link.label : '' }));
    return notes.length ? { type: IDEA_CLIPBOARD_TYPE, notes, links } : null;
  } catch {
    return null;
  }
}

/**
 * Paste cards so their top-left corner lands on `anchor`, keeping relative
 * positions. Fresh ids; links are remapped; each card drops into whichever
 * section it lands in. One transaction, so one undo removes the paste.
 */
export function pasteIdeaClipboard(
  doc: Y.Doc,
  clip: IdeaClipboard,
  anchor: { x: number; y: number },
  author: string,
  sizeOf: (note: ClipNote) => { width: number; height: number },
  /** The page being pasted onto: only its sections can take the cards. */
  page = 'main',
  /** Filled with each pasted card's clipboard id → its new id. */
  idMap = new Map<string, string>(),
): string[] {
  const maps = ideaBoardMaps(doc);
  const room = Math.max(0, IDEA_NOTE_LIMIT - maps.notes.size);
  const notes = clip.notes.slice(0, room);
  if (!notes.length) return [];
  const minX = Math.min(...notes.map((note) => note.x));
  const minY = Math.min(...notes.map((note) => note.y));
  // Only this page's open frames take a pasted card: a folded frame hides its
  // cards, and its stored rect reaches far below the strip it shows as, so a
  // paste under it vanished into it. Sections alone are read, not every card.
  const sections = readIdeaSections(doc).filter(
    (section) => (section.page ?? 'main') === page && !section.collapsed,
  );
  const pasted: string[] = [];
  doc.transact(() => {
    for (const note of notes) {
      const x = Math.round(anchor.x + note.x - minX);
      const y = Math.round(anchor.y + note.y - minY);
      const size = sizeOf(note);
      const id = addIdeaNote(
        doc,
        { x, y },
        author,
        sectionAtPoint(sections, x + size.width / 2, y + size.height / 2),
        {
          kind: note.kind,
          title: note.title,
          body: note.body,
          rich: note.rich || undefined,
          color: note.color,
          referenceId: note.referenceId,
          palaceId: note.palaceId,
          language: note.language,
          shape: note.shape,
          width: note.width,
          height: note.height,
          meta: note.meta && typeof note.meta === 'object' ? note.meta : undefined,
          media: typeof note.media === 'string' ? note.media : undefined,
          strokes: Array.isArray(note.strokes) ? note.strokes : undefined,
        },
      );
      if (!id) continue;
      idMap.set(note.id, id);
      pasted.push(id);
      updateIdeaNote(doc, id, {
        status: note.status,
        assignee: note.assignee ?? '',
        tags: note.tags ?? [],
        priority: !!note.priority,
      });
      if (note.blocksJson && !note.rich) updateIdeaNoteBlocks(doc, id, note.blocksJson);
    }
    for (const link of clip.links) {
      const source = idMap.get(link.source);
      const target = idMap.get(link.target);
      if (source && target)
        addIdeaLink(
          doc,
          source,
          target,
          {
            path: link.path,
            color: link.color,
            dash: link.dash,
            marker: link.marker,
            animated: link.animated,
            weight: link.weight ?? null,
            relation: link.relation ?? 'none',
          },
          link.label ?? '',
        );
    }
  });
  return pasted;
}
