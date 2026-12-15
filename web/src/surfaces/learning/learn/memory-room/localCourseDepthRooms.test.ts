import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import {
  buildMemoryRoomSceneSpec,
  validateMemoryRoomSceneSpec,
} from './decoder/roomDecodeRegistry';
import {
  localCourseDepthRoomSummaries,
  localCourseDepthRoomSummary,
  localAuthorBeastDepthRoom,
  localAuthorBeastDepthRoomSummaries,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { arraysDepthRooms } from './localArraysDepthRooms';
import { publicImageFile } from './memoryScenePreviews.testSupport';

const arrays = [
  'two-sum-sorted',
  'max-subarray-sum-k',
  'longest-substring',
  'bubble-sort',
  'selection-sort',
  'insertion-sort',
  'merge-sort',
  'quick-sort',
  'heap-sort',
  'prep-arrays-find-duplicate-and-missing',
  'prep-arrays-find-duplicate-number',
  'prep-arrays-find-intersection-of-two-sorted',
  'prep-arrays-find-majority-element',
  'prep-arrays-jump-game',
  'prep-arrays-max-product-of-subarray',
  'prep-arrays-max-profit-selling-stocks',
  'prep-arrays-max-rectangle-in-histogram',
  'prep-arrays-max-sum-of-subarray-size-k',
  'prep-arrays-merge-two-sorted-arrays',
  'prep-arrays-move-all-zeros-to-end',
  'prep-arrays-next-permutation',
  'prep-arrays-remove-duplicates-in-place',
  'prep-arrays-reverse-array',
  'prep-arrays-rotate-array',
  'prep-arrays-self-exclude-product',
  'prep-arrays-task-scheduler',
  'prep-arrays-trap-most-water',
  'prep-arrays-trap-rain-water',
  'prep-arrays-two-sum',
] as const;

const dynamicProgramming = [
  'climbing-stairs',
  'edit-distance',
  'imp-57-check-if-an-original-string-exists-given-two-enc',
  'imp-59-coin-change',
  'imp-60-coin-change-ii',
  'imp-62-filling-bookcase-shelves',
  'imp-63-0-1-knapsack',
  'imp-64-perfect-squares',
  'imp-65-longest-common-subsequence',
  'imp-66-longest-increasing-subsequence',
  'imp-67-longest-palindromic-subsequence',
  'imp-68-longest-string-chain',
  'imp-69-longest-valid-parentheses',
  'imp-70-maximal-rectangle',
  'imp-71-maximal-square',
  'imp-72-maximum-and-sum-of-array',
  'imp-73-maximum-number-of-points-with-cost',
  'imp-74-minimum-path-sum',
  'imp-75-minimum-deletions-to-make-string-balanced',
  'imp-76-distinct-subsequences',
  'imp-77-unique-paths',
  'imp-78-decode-ways',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
  'imp-80-race-car',
  'imp-81-range-sum-query-2d-immutable',
  'imp-82-regular-expression-matching',
  'imp-83-sentence-screen-fitting',
  'imp-84-student-attendance-record-ii',
  'imp-85-valid-palindrome-iii',
] as const;

function sceneFor(itemId: string) {
  return buildMemoryRoomSceneSpec({
    key: `course-depth/${itemId}`,
    assetPath: `course-depth/${itemId}`,
    title: itemId,
    roomName: itemId,
    kindLabel: 'Problem room',
    encoding: 'Problem-specific inference',
  });
}

describe('local Arrays and Dynamic Programming depth rooms', () => {
  it('shows reviewed Arrays rooms in production across the course and house', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('MODE', 'production');
    try {
      for (const itemId of arrays) {
        const summary = localCourseDepthRoomSummary({
          itemId,
          label: itemId,
          collection: 'arrays',
          fallbackDomain: 'Arrays',
        });
        expect(summary?.imageUrl, itemId).toContain('/catalog/');
        expect(localAuthorBeastDepthRoom(itemId, itemId)?.imageUrl, itemId).toBe(summary?.imageUrl);
      }
      const authorBeastIds = new Set(
        localAuthorBeastDepthRoomSummaries().map((room) => room.itemId),
      );
      expect(authorBeastIds.has('longest-substring')).toBe(true);
      expect(authorBeastIds.has('prep-arrays-max-rectangle-in-histogram')).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('withholds an Arrays plate from production when review is removed', () => {
    const room = arraysDepthRooms['two-sum-sorted']!;
    const previous = room.plateReviewed;
    Object.assign(room, { plateReviewed: false });
    vi.stubEnv('DEV', false);
    vi.stubEnv('MODE', 'production');
    try {
      const summary = localCourseDepthRoomSummary({
        itemId: 'two-sum-sorted',
        label: 'Two Sum II',
        collection: 'arrays',
        fallbackDomain: 'Arrays',
      });
      const plate = localAuthorBeastDepthRoom('two-sum-sorted', 'Two Sum II');
      expect(summary).toBeNull();
      expect(plate).toBeNull();
      expect(withAuthorBeastDepthScene(sceneFor('two-sum-sorted'), 'two-sum-sorted').status).toBe(
        'needs-review',
      );
    } finally {
      Object.assign(room, { plateReviewed: previous });
      vi.unstubAllEnvs();
    }
  });

  it('exposes the course collections without repeating yesterday’s rooms', () => {
    const summaries = localCourseDepthRoomSummaries();
    expect(summaries.filter((summary) => summary.collection === 'arrays')).toHaveLength(29);
    expect(
      summaries.filter((summary) => summary.collection === 'dynamic-programming'),
    ).toHaveLength(29);
    expect(new Set(summaries.map((summary) => summary.itemId)).size).toBe(58);
    expect(new Set(summaries.map((summary) => summary.imageUrl)).size).toBe(58);
  });

  it('reuses approved recent rooms including the partition scene', () => {
    expect(localCourseDepthRoomSummaries().length).toBeGreaterThanOrEqual(8);
    const recent = [
      ['arrays', 'longest-substring'],
      ['arrays', 'prep-arrays-max-rectangle-in-histogram'],
      ['dynamic-programming', 'edit-distance'],
      ['dynamic-programming', 'imp-59-coin-change'],
      ['dynamic-programming', 'imp-70-maximal-rectangle'],
      ['dynamic-programming', 'imp-76-distinct-subsequences'],
      ['dynamic-programming', 'imp-82-regular-expression-matching'],
      ['dynamic-programming', 'imp-85-valid-palindrome-iii'],
      ['dynamic-programming', 'imp-79-partition-array-into-two-arrays-to-minimize-sum-'],
    ] as const;
    for (const [collection, itemId] of recent) {
      const summary = localCourseDepthRoomSummary({
        itemId,
        label: itemId,
        collection,
        fallbackDomain: 'Generic topic',
      });
      expect(summary, itemId).not.toBeNull();
      expect(summary?.domain, itemId).not.toBe('Generic topic');
      expect(withAuthorBeastDepthScene(sceneFor(itemId), itemId).status, itemId).toBe('verified');
    }
  });

  it.each([
    ['arrays', arrays],
    ['dynamic-programming', dynamicProgramming],
  ] as const)(
    'covers %s rooms with a physical image, domain, and code-mapped scene',
    async (collection, itemIds) => {
      expect(itemIds).toHaveLength(29);
      expect(new Set(itemIds).size).toBe(itemIds.length);
      for (const itemId of itemIds) {
        const summary = localCourseDepthRoomSummary({
          itemId,
          label: itemId,
          collection,
          fallbackDomain: 'Generic topic',
        });
        expect(summary, itemId).not.toBeNull();
        expect(summary?.domain, itemId).toBeTruthy();
        expect(summary?.domain, itemId).not.toBe('Generic topic');
        expect(summary?.cue, itemId).toBeTruthy();
        const imagePath = publicImageFile(summary!.imageUrl);
        if (imagePath) expect(existsSync(imagePath), itemId).toBe(true);
        const scene = withAuthorBeastDepthScene(sceneFor(itemId), itemId);
        if (imagePath && collection === 'arrays') {
          const metadata = await sharp(imagePath).metadata();
          expect
            .soft([metadata.width, metadata.height], itemId)
            .toEqual([scene.imageWidth, scene.imageHeight]);
        }
        expect(scene.grammar, itemId).toBe('v3.1');
        expect(scene.status, itemId).toBe('verified');
        expect(scene.plateAlignment, itemId).toBe('aligned');
        // The probe names the problem by its catalog title (the scene's title).
        expect(scene.probe?.identity, itemId).toMatch(new RegExp(`^${itemId} — `));
        expect(scene.facts.length, itemId).toBeGreaterThanOrEqual(3);
        expect(
          scene.facts.every((fact) => fact.code?.trim()),
          itemId,
        ).toBe(true);
        expect(
          scene.hotspots.every((hotspot) => hotspot.code?.trim()),
          itemId,
        ).toBe(true);
        expect(validateMemoryRoomSceneSpec(scene), itemId).toEqual([]);
      }
    },
  );
});
