import { describe, expect, it } from 'vitest';
import { publicProblemRoomImageUrl } from '@/content/publicProblemPreviewAssets';
import { PUBLIC_PROBLEM_PREVIEWS } from '@/content/publicProblemPreviews';
import { validatedPublicProblemPreviews } from './publicProblemPreviewCollection';

/**
 * The API's payload as backend/internal/domains/learning/content/public_preview.go builds it:
 * recall answers with the course label, and an explicit paywall returns a
 * locked teaser with its room blank.
 */
function collection(): { version: string; items: Array<Record<string, unknown>> } {
  const byId = new Map(PUBLIC_PROBLEM_PREVIEWS.map((preview) => [preview.itemId, preview]));
  return {
    version: 'v1',
    items: PUBLIC_PROBLEM_PREVIEWS.map((preview) => ({
      version: 'v1',
      itemId: preview.itemId,
      title: preview.title,
      summary: preview.summary,
      difficulty: preview.difficulty.toLowerCase(),
      pattern: preview.pattern,
      course: { id: `course-${preview.analyticsPattern}`, title: preview.pattern },
      locked: preview.locked,
      room: preview.room
        ? { imageUrl: preview.room.imageUrl, caption: preview.room.caption, cue: preview.room.cue }
        : { imageUrl: '', caption: '', cue: '' },
      recall: {
        prompt: preview.recall.prompt,
        answer: preview.pattern,
        feedback: preview.room
          ? `${preview.room.cue} The pattern is ${preview.pattern}.`
          : `The pattern is ${preview.pattern}.`,
      },
      relatedProblems: preview.relatedItemIds.map((itemId) => ({
        itemId,
        title: byId.get(itemId)!.title,
      })),
    })),
  };
}

const OPEN_INDEX = 1;
const OPEN = PUBLIC_PROBLEM_PREVIEWS[OPEN_INDEX]!;
const LOCKED_INDEX = 0;

describe('validatedPublicProblemPreviews', () => {
  it('accepts the API payload as served and keeps the authored recall', () => {
    const value = collection();
    lockItem(value, LOCKED_INDEX);
    const resolved = validatedPublicProblemPreviews(value, PUBLIC_PROBLEM_PREVIEWS);

    expect(resolved).toHaveLength(PUBLIC_PROBLEM_PREVIEWS.length);
    expect(resolved?.[OPEN_INDEX]).toMatchObject({
      version: 'v1',
      itemId: OPEN.itemId,
      summary: OPEN.summary,
      locked: false,
      room: { imageUrl: OPEN.room!.imageUrl, imageWidth: OPEN.room!.imageWidth },
      // The API answers with the course label; the page keeps the authored answer.
      recall: OPEN.recall,
    });
    expect(resolved?.[LOCKED_INDEX]).toMatchObject({ locked: true, room: null });
  });

  it('accepts the approved same-origin catalog paths without changing the room selection', () => {
    const value = collection();
    for (const [index, preview] of PUBLIC_PROBLEM_PREVIEWS.entries()) {
      if (!preview.room) continue;
      const room = value.items[index]!.room as Record<string, unknown>;
      room.imageUrl = publicProblemRoomImageUrl(preview.itemId, preview.room.imageUrl);
      expect(room.imageUrl).toMatch(/^\/catalog\//);
    }
    const resolved = validatedPublicProblemPreviews(value, PUBLIC_PROBLEM_PREVIEWS);
    expect(resolved).toHaveLength(PUBLIC_PROBLEM_PREVIEWS.length);
    expect(resolved?.[OPEN_INDEX]?.room).toBe(OPEN.room);
  });

  it.each([
    ['partial manifest', (value: ReturnType<typeof collection>) => value.items.pop()],
    [
      'premium field',
      (value: ReturnType<typeof collection>) => {
        value.items[0]!.solutions = [];
      },
    ],
    [
      'unapproved room image',
      (value: ReturnType<typeof collection>) => {
        (value.items[0]!.room as Record<string, unknown>).imageUrl =
          'https://example.com/room.webp';
      },
    ],
    [
      'solution-shaped summary drift',
      (value: ReturnType<typeof collection>) => {
        value.items[0]!.summary = 'Sort, then use nums[i] and hidden recurrence state.';
      },
    ],
    [
      'related-title mismatch',
      (value: ReturnType<typeof collection>) => {
        const related = value.items[0]!.relatedProblems as Array<Record<string, unknown>>;
        related[0]!.title = 'Wrong problem';
      },
    ],
  ])('rejects a %s and leaves the caller on its static fallback', (_label, mutate) => {
    const value = collection();
    mutate(value);
    expect(validatedPublicProblemPreviews(value, PUBLIC_PROBLEM_PREVIEWS)).toBeNull();
  });

  // An admin can wall a problem the build shipped open. The live row is then a
  // locked teaser, and the page must draw the teaser, not the build's room.
  function lockItem(value: ReturnType<typeof collection>, index: number) {
    const item = value.items[index]!;
    item.locked = true;
    item.room = { imageUrl: '', caption: '', cue: '' };
    (item.recall as Record<string, unknown>).feedback = `The pattern is ${String(item.pattern)}.`;
  }

  it('renders the teaser when the live row says locked', () => {
    const value = collection();
    lockItem(value, OPEN_INDEX);
    const resolved = validatedPublicProblemPreviews(value, PUBLIC_PROBLEM_PREVIEWS);

    expect(resolved).toHaveLength(PUBLIC_PROBLEM_PREVIEWS.length);
    expect(resolved?.[OPEN_INDEX]).toMatchObject({ locked: true, room: null });
    expect(resolved?.[OPEN_INDEX]?.recall.feedback).toBe(`The pattern is ${OPEN.recall.answer}.`);
    expect(JSON.stringify(resolved?.[OPEN_INDEX])).not.toContain(OPEN.room!.cue);
  });

  it('keeps a build-locked step locked when the API has since opened it', () => {
    const fallback = [...PUBLIC_PROBLEM_PREVIEWS];
    const unlockedCopy = collection();
    const preview = fallback[OPEN_INDEX]!;
    fallback[OPEN_INDEX] = { ...preview, locked: true, room: null };

    const resolved = validatedPublicProblemPreviews(unlockedCopy, fallback);
    expect(resolved?.[OPEN_INDEX]).toMatchObject({
      itemId: preview.itemId,
      locked: true,
      room: null,
    });
    expect(JSON.stringify(resolved?.[OPEN_INDEX])).not.toContain(preview.room!.imageUrl);
  });

  it.each([
    [
      'locked teaser that still carries its room',
      (value: ReturnType<typeof collection>) => {
        lockItem(value, OPEN_INDEX);
        (value.items[OPEN_INDEX]!.room as Record<string, unknown>).cue = OPEN.room!.cue;
      },
    ],
    [
      'open room with blank fields',
      (value: ReturnType<typeof collection>) => {
        value.items[OPEN_INDEX]!.locked = false;
        value.items[OPEN_INDEX]!.room = { imageUrl: '', caption: '', cue: '' };
      },
    ],
    [
      'non-boolean lock flag',
      (value: ReturnType<typeof collection>) => {
        value.items[OPEN_INDEX]!.locked = 'yes';
      },
    ],
  ])('rejects a %s', (_label, mutate) => {
    const value = collection();
    mutate(value);
    expect(validatedPublicProblemPreviews(value, PUBLIC_PROBLEM_PREVIEWS)).toBeNull();
  });
});
