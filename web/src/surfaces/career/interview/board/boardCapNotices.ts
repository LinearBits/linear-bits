/**
 * What the board says when a cap cut an action short: the 600-card board
 * (`IDEA_NOTE_LIMIT`, every page together) and the 60-card clipboard
 * (`MAX_CLIPBOARD_NOTES`, one copy, cut or ⌘D). Every add path uses these, so
 * a full board reads the same wherever the card came from.
 */
import { countLabel } from '@/lib/utils/plural';
import { IDEA_NOTE_LIMIT } from './ideaBoardDocument';
import { MAX_CLIPBOARD_NOTES } from './ideaBoardClipboard';

export const BOARD_FULL_NOTICE = `The board is full: it holds up to ${IDEA_NOTE_LIMIT} cards across its pages`;

/** `done` of `wanted` cards landed before the board filled up (none: the full-board notice). */
export function boardRoomNotice(verb: 'Added' | 'Pasted', done: number, wanted: number): string {
  return done
    ? `${verb} ${done} of ${countLabel(wanted, 'card')}: the board holds up to ${IDEA_NOTE_LIMIT}`
    : BOARD_FULL_NOTICE;
}

/** Not enough room for `wanted` more cards (a copy that is all or nothing). */
export function boardNoRoomNotice(wanted: number, room: number): string {
  return room > 0
    ? `Not enough room for ${countLabel(wanted, 'card')}: the board takes ${room} more (up to ${IDEA_NOTE_LIMIT})`
    : BOARD_FULL_NOTICE;
}

const CLIPBOARD_ACTION = { Copied: 'copy', Cut: 'cut', Duplicated: 'duplicate' } as const;

/** One copy carried `done` of the `wanted` selected cards. */
export function clipboardCapNotice(
  verb: keyof typeof CLIPBOARD_ACTION,
  done: number,
  wanted: number,
): string {
  return `${verb} ${done} of ${wanted} cards: ${CLIPBOARD_ACTION[verb]} up to ${MAX_CLIPBOARD_NOTES} at a time`;
}
