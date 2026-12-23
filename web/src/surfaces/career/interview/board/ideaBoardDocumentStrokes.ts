import * as Y from 'yjs';
import { computeStrokeSignature } from '@/lib/canvas/ideaSketchBasics';
import { IDEA_STROKE_LIMIT, ideaBoardMaps, isIdeaStroke } from './ideaBoardDocumentModel';

function strokeArray(note: Y.Map<unknown>): Y.Array<string> {
  const existing = note.get('strokes');
  if (existing instanceof Y.Array) return existing as Y.Array<string>;
  const strokes = new Y.Array<string>();
  note.set('strokes', strokes);
  return strokes;
}

export function addIdeaStroke(doc: Y.Doc, id: string, stroke: string): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note || !isIdeaStroke(stroke)) return false;
  let added = false;
  doc.transact(() => {
    const strokes = strokeArray(note);
    if (strokes.length >= IDEA_STROKE_LIMIT) return;
    strokes.push([stroke]);
    added = true;
  });
  return added;
}

/**
 * Removes strokes by content signature, exact stroke string, or numeric index.
 * Deletes from highest index to lowest in a single transaction to maintain index stability.
 * Returns the count of removed strokes.
 */
export function removeIdeaStrokes(
  doc: Y.Doc,
  id: string,
  targets: readonly (number | string)[],
): number {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note || !targets.length) return 0;

  const targetSignatures = new Set<string>();
  const targetIndices = new Set<number>();

  for (const t of targets) {
    if (typeof t === 'number') {
      if (Number.isInteger(t) && t >= 0) targetIndices.add(t);
    } else if (typeof t === 'string' && t.length > 0) {
      targetSignatures.add(t);
    }
  }

  let removedCount = 0;
  doc.transact(() => {
    const strokes = strokeArray(note);
    for (let i = strokes.length - 1; i >= 0; i--) {
      const val = strokes.get(i);
      if (typeof val === 'string') {
        const sig = computeStrokeSignature(val);
        if (targetSignatures.has(sig) || targetSignatures.has(val) || targetIndices.has(i)) {
          strokes.delete(i, 1);
          removedCount++;
        }
      } else if (targetIndices.has(i)) {
        strokes.delete(i, 1);
        removedCount++;
      }
    }
  });

  return removedCount;
}

/**
 * Direct signature-based stroke removal convenience wrapper.
 */
export function removeStrokesBySignatures(
  doc: Y.Doc,
  id: string,
  signatures: readonly string[],
): number {
  return removeIdeaStrokes(doc, id, signatures);
}

export function clearIdeaStrokes(doc: Y.Doc, id: string): void {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return;
  doc.transact(() => {
    const strokes = strokeArray(note);
    if (strokes.length) strokes.delete(0, strokes.length);
  });
}

export function replaceIdeaStrokes(
  doc: Y.Doc,
  id: string,
  nextStrokes: readonly string[],
): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  if (!note) return false;
  const valid = nextStrokes.filter(isIdeaStroke).slice(0, IDEA_STROKE_LIMIT);
  doc.transact(() => {
    const strokes = strokeArray(note);
    const current = strokes.toArray();
    // Only the strokes that changed are deleted and inserted: two people moving
    // different strokes at once both land, where delete-all + push-all doubled
    // every stroke and undid the other's erase.
    const keep = keptStrokes(current, valid);
    for (let index = current.length - 1; index >= 0; index--)
      if (!keep.kept[index]) strokes.delete(index, 1);
    valid.forEach((stroke, index) => {
      if (!keep.matched[index]) strokes.insert(index, [stroke]);
    });
  });
  return true;
}

/**
 * The longest common subsequence of `current` and `next`: which current
 * strokes stay where they are (`kept`) and which next ones they are (`matched`).
 */
function keptStrokes(
  current: readonly unknown[],
  next: readonly string[],
): { kept: boolean[]; matched: boolean[] } {
  const n = current.length;
  const m = next.length;
  const lengths = new Uint16Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lengths[i * (m + 1) + j] =
        current[i] === next[j]
          ? lengths[(i + 1) * (m + 1) + j + 1]! + 1
          : Math.max(lengths[(i + 1) * (m + 1) + j]!, lengths[i * (m + 1) + j + 1]!);
  const kept = Array.from<boolean>({ length: n }).fill(false);
  const matched = Array.from<boolean>({ length: m }).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (current[i] === next[j]) {
      kept[i++] = true;
      matched[j++] = true;
    } else if (lengths[(i + 1) * (m + 1) + j]! >= lengths[i * (m + 1) + j + 1]!) i++;
    else j++;
  }
  return { kept, matched };
}
