import {
  PUBLIC_PROBLEM_PREVIEW_VERSION,
  type PublicProblemPreview,
} from '@/content/publicProblemPreviews';
import { publicProblemRoomImageUrl } from '@/content/publicProblemPreviewAssets';
import { MEMORY_GALLERY_TOUR_ITEM_IDS } from '@/content/publicProblemPreviewContract';
import { isRecord } from '@/lib/utils/isRecord';

type JsonRecord = Record<string, unknown>;

const COLLECTION_KEYS = ['version', 'items'] as const;
const PREVIEW_KEYS = [
  'version',
  'itemId',
  'title',
  'summary',
  'difficulty',
  'pattern',
  'course',
  'room',
  'recall',
  'relatedProblems',
] as const;
const COURSE_KEYS = ['id', 'title'] as const;
const ROOM_KEYS = ['imageUrl', 'caption', 'cue'] as const;
const RECALL_KEYS = ['prompt', 'answer', 'feedback'] as const;
const RELATED_KEYS = ['itemId', 'title'] as const;

function record(value: unknown): JsonRecord | null {
  return isRecord(value) ? (value as JsonRecord) : null;
}

function exactKeys(value: JsonRecord, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function difficulty(value: unknown): PublicProblemPreview['difficulty'] | null {
  switch (text(value)?.toLowerCase()) {
    case 'easy':
      return 'Easy';
    case 'medium':
      return 'Medium';
    case 'hard':
      return 'Hard';
    default:
      return null;
  }
}

function exactTextObject(value: unknown, keys: readonly string[]): JsonRecord | null {
  const row = record(value);
  if (!row || !exactKeys(row, keys) || keys.some((key) => !text(row[key]))) return null;
  return row;
}

/** A Pro problem's teaser carries the room keys with every value blank. */
function blankTextObject(value: unknown, keys: readonly string[]): boolean {
  const row = record(value);
  return Boolean(row && exactKeys(row, keys) && keys.every((key) => row[key] === ''));
}

/**
 * `locked` (the API's Pro teaser flag) is optional so a server from before it
 * still validates. A locked row has no room: the server shows a room only for
 * Free problems.
 */
function previewKeys(row: JsonRecord): boolean | null {
  if (exactKeys(row, PREVIEW_KEYS)) return false;
  if (!exactKeys(row, [...PREVIEW_KEYS, 'locked']) || typeof row.locked !== 'boolean') return null;
  return row.locked;
}

/**
 * Accept only the frozen anonymous v1 projection. Any drift, extra field, or
 * unapproved asset leaves the build-generated static previews in place.
 */
export function validatedPublicProblemPreviews(
  value: unknown,
  fallback: readonly PublicProblemPreview[],
): readonly PublicProblemPreview[] | null {
  const collection = record(value);
  if (
    !collection ||
    !exactKeys(collection, COLLECTION_KEYS) ||
    collection.version !== PUBLIC_PROBLEM_PREVIEW_VERSION ||
    !Array.isArray(collection.items) ||
    collection.items.length !== MEMORY_GALLERY_TOUR_ITEM_IDS.length ||
    fallback.length !== MEMORY_GALLERY_TOUR_ITEM_IDS.length
  ) {
    return null;
  }

  const fallbackById = new Map(fallback.map((preview) => [preview.itemId, preview]));
  const rawById = new Map<string, JsonRecord>();
  for (let index = 0; index < collection.items.length; index += 1) {
    const row = record(collection.items[index]);
    const expectedId = MEMORY_GALLERY_TOUR_ITEM_IDS[index];
    if (
      !expectedId ||
      !row ||
      previewKeys(row) === null ||
      row.version !== PUBLIC_PROBLEM_PREVIEW_VERSION ||
      row.itemId !== expectedId ||
      !fallbackById.has(expectedId)
    ) {
      return null;
    }
    rawById.set(expectedId, row);
  }

  const resolved: PublicProblemPreview[] = [];
  for (const itemId of MEMORY_GALLERY_TOUR_ITEM_IDS) {
    const row = rawById.get(itemId);
    const safe = fallbackById.get(itemId);
    if (!row || !safe) return null;

    const liveLocked = previewKeys(row) === true;
    const title = text(row.title);
    const summary = text(row.summary);
    const pattern = text(row.pattern);
    const level = difficulty(row.difficulty);
    const course = exactTextObject(row.course, COURSE_KEYS);
    const recall = exactTextObject(row.recall, RECALL_KEYS);
    if (!title || !summary || !pattern || !level || !course || !recall) return null;
    if (
      title !== safe.title ||
      summary !== safe.summary ||
      pattern !== safe.pattern ||
      level !== safe.difficulty ||
      recall.prompt !== safe.recall.prompt
    ) {
      return null;
    }
    // The API rebuilds the recall answer from the course label ("Arrays"),
    // while the build carries the authored one ("Opposing two pointers").
    // Requiring them to match rejected every live payload, so the tier never
    // reached the page. The overlay keeps the authored recall and takes the
    // tier from the row.
    //
    // A locked row is the Pro teaser: no room. An open row must match the
    // build's approved room exactly. A row the build shipped locked has no
    // approved room to match, so it stays a teaser until the next build even if
    // an admin has since opened it.
    let room: PublicProblemPreview['room'] = null;
    if (liveLocked) {
      if (!blankTextObject(row.room, ROOM_KEYS)) return null;
    } else {
      const liveRoom = exactTextObject(row.room, ROOM_KEYS);
      if (!liveRoom) return null;
      if (safe.room) {
        const approvedPath = publicProblemRoomImageUrl(itemId, safe.room.imageUrl);
        if (
          (liveRoom.imageUrl !== safe.room.imageUrl && liveRoom.imageUrl !== approvedPath) ||
          liveRoom.caption !== safe.room.caption ||
          liveRoom.cue !== safe.room.cue
        ) {
          return null;
        }
        room = safe.room;
      }
    }
    const feedback = room ? safe.recall.feedback : `The pattern is ${safe.recall.answer}.`;

    if (!Array.isArray(row.relatedProblems) || row.relatedProblems.length !== 3) return null;
    const seen = new Set<string>([itemId]);
    const relatedItemIds: string[] = [];
    for (const candidate of row.relatedProblems) {
      const related = exactTextObject(candidate, RELATED_KEYS);
      const relatedId = related ? text(related.itemId) : null;
      const relatedTitle = related ? text(related.title) : null;
      const target = relatedId ? rawById.get(relatedId) : null;
      if (
        !relatedId ||
        !relatedTitle ||
        !target ||
        seen.has(relatedId) ||
        text(target.title) !== relatedTitle
      ) {
        return null;
      }
      seen.add(relatedId);
      relatedItemIds.push(relatedId);
    }

    resolved.push(
      Object.freeze({
        version: PUBLIC_PROBLEM_PREVIEW_VERSION,
        itemId,
        title,
        summary,
        difficulty: level,
        pattern,
        analyticsPattern: safe.analyticsPattern,
        locked: room === null,
        room,
        recall: Object.freeze({
          prompt: safe.recall.prompt,
          answer: safe.recall.answer,
          feedback,
        }),
        relatedItemIds: Object.freeze(relatedItemIds),
      }),
    );
  }
  return Object.freeze(resolved);
}
