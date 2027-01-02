import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { PUSH_QUESTION_EVENT, type PushQuestionDetail } from '@/lib/interview/boardQuestions';
export { PUSH_QUESTION_EVENT, type PushQuestionDetail };
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { IdeaColor, IdeaKind, IdeaNotePreset } from './ideaBoardDocument';

/**
 * Every push to the board is a synchronous window event: the open board's
 * listener writes the cards and records how many it added in `added`, so the
 * sender knows at once whether anything landed (0 = no board open, or the
 * viewer cannot edit it).
 */
interface PushAck {
  added?: number;
  /** A board behind the Tools view let the push go to one on screen first. */
  deferred?: boolean;
  /** Second round: no board on screen took the push, so a deferred one may. */
  anyBoard?: boolean;
}

export interface PushNoteDetail {
  title?: string | undefined;
  body: string;
  color?: IdeaColor | undefined;
  kind?: IdeaKind | undefined;
  tags?: string[] | undefined;
  width?: number | undefined;
  height?: number | undefined;
  strokes?: string[] | undefined;
  meta?: IdeaNotePreset['meta'];
}

/** Several cards at once: placed together beside what's on screen, one undo step. */
export interface PushNotesDetail extends PushAck {
  notes: readonly PushNoteDetail[];
}

export const PUSH_NOTE_EVENT = 'linear-pad:push-note-to-board';
export const PUSH_NOTES_EVENT = 'linear-pad:push-notes-to-board';

function dispatch<T extends PushAck>(type: string, detail: T): number {
  if (typeof window === 'undefined') return 0;
  window.dispatchEvent(new CustomEvent<T>(type, { detail }));
  // No board on screen took it (the Tools view is up over the board): a
  // mounted board behind it takes it instead.
  if (!(detail.added ?? 0) && detail.deferred) {
    detail.anyBoard = true;
    window.dispatchEvent(new CustomEvent<T>(type, { detail }));
  }
  return detail.added ?? 0;
}

/** Returns how many cards the open board added (0 when none is open or it is read-only). */
export function pushQuestionToBoard(text: string, category?: string): number {
  const detail: PushQuestionDetail = category !== undefined ? { text, category } : { text };
  return dispatch(PUSH_QUESTION_EVENT, detail);
}

export function pushNoteToBoard(detail: PushNoteDetail): number {
  return dispatch<PushNoteDetail & PushAck>(PUSH_NOTE_EVENT, { ...detail });
}

export function pushNotesToBoard(notes: readonly PushNoteDetail[]): number {
  if (!notes.length) return 0;
  return dispatch<PushNotesDetail>(PUSH_NOTES_EVENT, { notes });
}

/** A pushed note as the card the board adds for it. */
export function pushNotePreset(detail: PushNoteDetail): IdeaNotePreset {
  return {
    kind: detail.kind ?? 'idea',
    title: detail.title ?? 'Session note',
    body: detail.body,
    color: detail.color ?? 'sun',
    tags: detail.tags,
    ...(detail.width ? { width: detail.width } : {}),
    ...(detail.height ? { height: detail.height } : {}),
    ...(detail.strokes?.length ? { strokes: detail.strokes } : {}),
    ...(detail.meta ? { meta: detail.meta } : {}),
  };
}

/** A question as its board card (the push event and a dragged question land the same card). */
export function questionNote(text: string, category?: string): PushNoteDetail {
  return {
    kind: 'question',
    title: category ? `Question · ${category}` : 'Interview question',
    body: text,
    color: 'sky',
  };
}

/**
 * Tool items dragged onto the board: dropped on the canvas they land where
 * they fall; dropped on a card they join it, wired in with a connection.
 */
export const TOOL_CARDS_DND_TYPE = 'application/x-linear-pad-tool-cards';
const MAX_DRAGGED = 12;
// A drop can come from another window: only the kinds and colours tools send are taken.
const DROP_KINDS: ReadonlySet<string> = new Set<IdeaKind>(['idea', 'question']);
const DROP_COLORS: ReadonlySet<string> = new Set<IdeaColor>([
  'sun',
  'sky',
  'mint',
  'rose',
  'lavender',
  'amber',
]);

/** Whether a board on this page took the cards of the drag in progress. */
const TOOL_CARDS_LANDED_TOKEN = createRuntimeToken<{ value: boolean }>('career/tool-cards-landed');

const landedSlot = (runtime: AppRuntime | undefined) =>
  runtime?.get(TOOL_CARDS_LANDED_TOKEN, () => ({ value: false }));

/** The board calls this once it added the dropped cards. */
export function markToolCardsLanded(runtime: AppRuntime = currentAppRuntime()): void {
  const slot = landedSlot(runtime);
  if (slot) slot.value = true;
}

/** For a drag source's `dragend`: did its cards land on the board? */
export function didToolCardsLand(runtime: AppRuntime = currentAppRuntime()): boolean {
  return landedSlot(runtime)?.value ?? false;
}

export function writeToolCardsDrag(
  data: DataTransfer,
  notes: readonly PushNoteDetail[],
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const slot = landedSlot(runtime);
  if (slot) slot.value = false;
  const cards = notes.filter((note) => note.body.trim()).slice(0, MAX_DRAGGED);
  if (!cards.length) return false;
  data.setData(TOOL_CARDS_DND_TYPE, JSON.stringify(cards));
  // Anywhere else (a doc, a chat) the drop is plain text.
  data.setData(
    'text/plain',
    cards.map((card) => (card.title ? `${card.title}\n${card.body}` : card.body)).join('\n\n'),
  );
  data.effectAllowed = 'copy';
  return true;
}

export function readToolCardsDrop(data: DataTransfer): PushNoteDetail[] | null {
  if (![...data.types].includes(TOOL_CARDS_DND_TYPE)) return null;
  try {
    const parsed: unknown = JSON.parse(data.getData(TOOL_CARDS_DND_TYPE));
    if (!Array.isArray(parsed)) return null;
    const cards = parsed
      .filter(
        (card): card is PushNoteDetail =>
          !!card &&
          typeof card === 'object' &&
          typeof (card as PushNoteDetail).body === 'string' &&
          !!(card as PushNoteDetail).body.trim(),
      )
      .slice(0, MAX_DRAGGED)
      .map((card) => ({
        body: card.body.slice(0, 4000),
        ...(typeof card.title === 'string' ? { title: card.title.slice(0, 200) } : {}),
        ...(DROP_COLORS.has(card.color ?? '') ? { color: card.color } : {}),
        ...(DROP_KINDS.has(card.kind ?? '') ? { kind: card.kind } : {}),
        ...(Array.isArray(card.tags)
          ? {
              tags: card.tags
                .filter((tag) => typeof tag === 'string')
                .slice(0, 8)
                .map((tag) => tag.slice(0, 40)),
            }
          : {}),
      }));
    return cards.length ? cards : null;
  } catch {
    return null;
  }
}
