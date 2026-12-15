import { diffArrays } from 'diff';
import { linesWithoutTrailingBlanks, normLine } from './codeDiff';

type RecallLineKind = 'match' | 'mismatch' | 'extra';

/**
 * Line-level alignment between the reference solution and the recall draft. Uses the same
 * normalization as `matchScore` (trailing blanks dropped, per-line whitespace optionally
 * ignored) so statuses, progress, and score never disagree.
 */
export interface RecallAlignment {
  /** Per draft line (1-based): how it compares against its aligned reference line. */
  draftStatus: ReadonlyMap<number, RecallLineKind>;
  /** 1-based reference lines confirmed by an aligned, matching draft line. */
  matchedRef: ReadonlySet<number>;
  /** Index = draft line - 1 → the reference line its viewport position corresponds to. */
  draftToRef: readonly number[];
  /** Index = reference line - 1 → the draft line its viewport position corresponds to. */
  refToDraft: readonly number[];
  /** First reference line not yet matched — the next line to write — or null when done. */
  nextRefLine: number | null;
  /** Count of matched reference lines. */
  matched: number;
  refTotal: number;
  /**
   * Progress counts over code lines only. A blank line between blocks is not
   * something to recall: counting it left "5/6 lines" and an enabled Hint that
   * showed an empty line once every code line was written.
   */
  contentMatched: number;
  contentTotal: number;
  /** Reference lines (1-based) that are blank after normalisation. */
  blankRef: ReadonlySet<number>;
  draftTotal: number;
}

/** Align reference and draft line-by-line for sync scrolling, statuses, and progress. */
export function alignRecallLines(
  reference: string,
  draft: string,
  ignoreWhitespace = true,
): RecallAlignment {
  const refLines = linesWithoutTrailingBlanks(reference);
  const draftLines = linesWithoutTrailingBlanks(draft);
  const refNorm = refLines.map((l) => normLine(l, ignoreWhitespace));
  const draftNorm = draftLines.map((l) => normLine(l, ignoreWhitespace));
  const refTotal = refNorm.length;
  const draftTotal = draftNorm.length;

  const draftStatus = new Map<number, RecallLineKind>();
  const matchedRef = new Set<number>();
  const draftToRef: number[] = new Array<number>(draftTotal).fill(1);
  const refToDraft: number[] = new Array<number>(refTotal).fill(1);

  const changes = diffArrays(refNorm, draftNorm);
  let refIdx = 0;
  let draftIdx = 0;
  let i = 0;

  while (i < changes.length) {
    const change = changes[i];
    if (!change) break;

    if (!change.added && !change.removed) {
      for (let k = 0; k < change.value.length; k++) {
        const r = refIdx + k + 1;
        const d = draftIdx + k + 1;
        draftStatus.set(d, 'match');
        matchedRef.add(r);
        draftToRef[d - 1] = r;
        refToDraft[r - 1] = d;
      }
      refIdx += change.value.length;
      draftIdx += change.value.length;
      i++;
      continue;
    }

    // A removed run followed by an added run is a replacement — pair those lines
    // index-by-index as "mismatch" so the panes stay visually aligned through typos.
    let removed = change.removed ? change : null;
    let added = change.added ? change : null;
    const next = changes[i + 1];
    if (removed && next?.added) {
      added = next;
      i += 2;
    } else if (added && next?.removed) {
      removed = next;
      i += 2;
    } else {
      i += 1;
    }

    const removedCount = removed?.value.length ?? 0;
    const addedCount = added?.value.length ?? 0;
    const paired = Math.min(removedCount, addedCount);

    for (let k = 0; k < paired; k++) {
      const r = refIdx + k + 1;
      const d = draftIdx + k + 1;
      draftStatus.set(d, 'mismatch');
      draftToRef[d - 1] = r;
      refToDraft[r - 1] = d;
    }
    for (let k = paired; k < addedCount; k++) {
      const d = draftIdx + k + 1;
      draftStatus.set(d, 'extra');
      draftToRef[d - 1] = Math.max(1, refIdx + paired);
    }
    for (let k = paired; k < removedCount; k++) {
      const r = refIdx + k + 1;
      refToDraft[r - 1] = Math.max(1, draftIdx + paired);
    }

    refIdx += removedCount;
    draftIdx += addedCount;
  }

  // Blank whatever the whitespace mode, as matchScore and strictRecall judge it:
  // with whitespace significant, an indented empty line was a line to recall
  // that progress could never complete.
  const blankRef = new Set<number>();
  refLines.forEach((line, index) => {
    if (normLine(line) === '') blankRef.add(index + 1);
  });
  let contentMatched = 0;
  for (const r of matchedRef) if (!blankRef.has(r)) contentMatched += 1;

  let nextRefLine: number | null = null;
  for (let r = 1; r <= refTotal; r++) {
    if (!matchedRef.has(r) && !blankRef.has(r)) {
      nextRefLine = r;
      break;
    }
  }

  return {
    draftStatus,
    matchedRef,
    draftToRef,
    refToDraft,
    nextRefLine,
    matched: matchedRef.size,
    refTotal,
    contentMatched,
    contentTotal: refTotal - blankRef.size,
    blankRef,
    draftTotal,
  };
}

function clampLine(line: number, total: number): number {
  return Math.min(Math.max(line, 1), Math.max(total, 1));
}

/** Reference line a draft line's viewport position corresponds to (safe on any input). */
export function refLineFor(alignment: RecallAlignment, draftLine: number): number {
  if (alignment.draftToRef.length === 0) return 1;
  const idx = clampLine(draftLine, alignment.draftToRef.length) - 1;
  return clampLine(alignment.draftToRef[idx] ?? 1, alignment.refTotal);
}

/** Draft line a reference line's viewport position corresponds to (safe on any input). */
export function draftLineFor(alignment: RecallAlignment, refLine: number): number {
  if (alignment.refToDraft.length === 0) return 1;
  const idx = clampLine(refLine, alignment.refToDraft.length) - 1;
  return clampLine(alignment.refToDraft[idx] ?? 1, alignment.draftTotal);
}

/** First reference line strictly after `afterRef` (1-based) not yet matched, or null. */
export function firstUnmatchedRefAfter(
  alignment: RecallAlignment,
  afterRef: number,
): number | null {
  for (let r = Math.max(afterRef, 0) + 1; r <= alignment.refTotal; r++) {
    if (!alignment.matchedRef.has(r) && !alignment.blankRef.has(r)) return r;
  }
  return null;
}

/**
 * The reference line the caret's draft line is *reproducing* — the single source of truth for the
 * current-line band, shadow caret, and follow-scroll. Stable across a fresh Enter: pressing Enter
 * to a blank line advances the focus by exactly one row (never jumps ahead), because a blank/at-tail
 * caret anchors to the line ABOVE it and then the next line still to write, rather than to
 * `nextRefLine` (which can lead by 2+ when the reference has interior blanks) or to `refLineFor`
 * (which clamps back to the last real draft line). The trailing blank is dropped by
 * `linesWithoutTrailingBlanks`, so `caretLine` can exceed `draftTotal` mid-keystroke — handled here.
 */
export function focusRefLine(
  alignment: RecallAlignment,
  caretLine: number,
  caretText: string,
): number {
  const dt = alignment.draftTotal;
  const isBlank = caretText.trim() === '';

  // Reference line paired with draft line `n` (guards the dropped trailing blank: n > dt).
  const refOfDraft = (n: number): number => {
    if (n < 1) return 0;
    if (n <= dt) return alignment.draftToRef[n - 1] ?? 0;
    return dt >= 1 ? (alignment.draftToRef[dt - 1] ?? 0) : 0;
  };

  // Branch A — actively typing a real line the alignment already knows: point at ITS paired ref
  // line, so a mismatched/extra line still pairs with its own row and does not advance.
  if (!isBlank && caretLine <= dt) {
    return clampLine(alignment.draftToRef[caretLine - 1] ?? 1, alignment.refTotal);
  }

  // Branch B — blank line (fresh Enter) or caretLine past draftTotal (stale align): anchor to the
  // line above the caret, then the next reference line still to write.
  const prevRef = refOfDraft(caretLine - 1);
  const next = firstUnmatchedRefAfter(alignment, prevRef);
  return next ?? alignment.nextRefLine ?? clampLine(prevRef + 1, alignment.refTotal);
}

/** Raw text of the next reference line to write (hint content), or null when complete. */
export function nextRefLineText(alignment: RecallAlignment, reference: string): string | null {
  if (alignment.nextRefLine === null) return null;
  const lines = reference.split('\n');
  const text = lines[alignment.nextRefLine - 1];
  return text === undefined ? null : text.replace(/\r$/, '');
}
