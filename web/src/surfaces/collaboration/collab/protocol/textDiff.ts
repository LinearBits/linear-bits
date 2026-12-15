/** The one span that turns `current` into `next`: replace [from, to) with `insert`. */
export interface TextSpanChange {
  from: number;
  to: number;
  insert: string;
}

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/**
 * Diff two strings down to the span between their common prefix and suffix, or
 * null when they are equal. The span never splits a surrogate pair: Yjs would
 * store each half as U+FFFD, and an editor would mangle the character.
 */
export function textSpanChange(current: string, next: string): TextSpanChange | null {
  if (current === next) return null;
  const shorter = Math.min(current.length, next.length);
  let start = 0;
  while (start < shorter && current.charCodeAt(start) === next.charCodeAt(start)) start++;
  if (start > 0 && isHighSurrogate(current.charCodeAt(start - 1))) start--;
  let currentEnd = current.length;
  let nextEnd = next.length;
  while (
    currentEnd > start &&
    nextEnd > start &&
    current.charCodeAt(currentEnd - 1) === next.charCodeAt(nextEnd - 1)
  ) {
    currentEnd--;
    nextEnd--;
  }
  if (currentEnd < current.length && isLowSurrogate(current.charCodeAt(currentEnd))) {
    currentEnd++;
    nextEnd++;
  }
  return { from: start, to: currentEnd, insert: next.slice(start, nextEnd) };
}

/**
 * Three-way merge of one text: the edit that turned `base` into `mine`, applied
 * to `theirs` (the same base plus edits made elsewhere since). A whole-text
 * write of `mine` read every edit in `theirs` it had not seen as a deletion.
 * Edits that do not overlap both survive; where they overlap, `mine` wins.
 */
export function mergeTextEdits(base: string, mine: string, theirs: string): string {
  if (mine === base || mine === theirs) return theirs;
  if (theirs === base) return mine;
  const own = textSpanChange(base, mine)!;
  const other = textSpanChange(base, theirs)!;
  if (own.to <= other.from) return theirs.slice(0, own.from) + own.insert + theirs.slice(own.to);
  const shift = theirs.length - base.length;
  if (other.to <= own.from) {
    return theirs.slice(0, own.from + shift) + own.insert + theirs.slice(own.to + shift);
  }
  const from = Math.min(own.from, other.from);
  const to = Math.max(own.to, other.to);
  return (
    theirs.slice(0, from) +
    mine.slice(from, to + mine.length - base.length) +
    theirs.slice(to + shift)
  );
}

/**
 * Text typed before the room synced, on top of `baseText` — what the panel
 * showed when that typing began. Edits to text the room shares (the prepared
 * starter) are replayed onto the room's copy, so a candidate's change in the
 * middle of it survives admission. Typed on a blank panel, it is kept only when
 * it extends the room text: a guest draft must not be appended onto notes the
 * room already holds.
 */
export function mergePreSyncText(roomText: string, heldText: string, baseText = ''): string {
  if (roomText === heldText) return roomText;
  if (baseText) return mergeTextEdits(baseText, heldText, roomText);
  if (!heldText || roomText.includes(heldText)) return roomText;
  if (heldText.startsWith(roomText)) return heldText;
  return roomText;
}
