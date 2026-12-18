import { describe, expect, it } from 'vitest';
import { ANALYTICS_PATTERN_VALUES } from '@/lib/analytics/track';
import { FREE_PRACTICE_ITEM_IDS, FREE_PRACTICE_RECALL_CONTRACT } from '@/lib/freePracticeContract';
import { shippedPlateDerivativePaths } from '@/lib/memory/memoryRoomPlate';
import { MEMORY_GALLERY_TOUR_ITEM_IDS } from './publicProblemPreviewContract';
import { GENERATED_PROBLEM_BRIEFS } from './_generated/problemBriefs';
import { GENERATED_DIFFICULTY_CALIBRATION } from './_generated/difficultyCalibration';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { staticCatalog } from './staticCatalog';
import { isProProblemId } from './proProblemIds';
import {
  PUBLIC_PROBLEM_PREVIEWS,
  PUBLIC_PROBLEM_PREVIEW_VERSION,
  publicProblemPreview,
} from './publicProblemPreviews';
import {
  publicProblemPreviewAsset,
  publicProblemRoomImageSrcSet,
  publicProblemRoomImageUrl,
} from './publicProblemPreviewAssets';

describe('public problem preview contract', () => {
  it('tours the 24 plan steps and the hash-map Two Sum in tour order', () => {
    expect(PUBLIC_PROBLEM_PREVIEWS.map((preview) => preview.itemId)).toEqual([
      ...MEMORY_GALLERY_TOUR_ITEM_IDS,
    ]);
    expect(PUBLIC_PROBLEM_PREVIEWS).toHaveLength(FREE_PRACTICE_ITEM_IDS.length + 1);
    expect(MEMORY_GALLERY_TOUR_ITEM_IDS.slice(0, 2)).toEqual([
      'two-sum-sorted',
      'prep-arrays-two-sum',
    ]);
    expect(new Set(PUBLIC_PROBLEM_PREVIEWS.map((preview) => preview.analyticsPattern)).size).toBe(
      22,
    );
  });

  it('opens all 25 showcase rooms in the tour across Easy, Medium, and Hard', () => {
    const open = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => !preview.locked);
    const locked = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.locked);
    expect(open).toHaveLength(25);
    expect(locked).toHaveLength(0);
    expect(open.map((preview) => preview.itemId)).toContain('prep-arrays-two-sum');
    for (const preview of open) {
      expect(
        isProProblemId(staticCatalog.getItem(preview.itemId)?.pluginId ?? preview.itemId),
      ).toBe(false);
      expect(preview.room).not.toBeNull();
    }
  });

  it('projects one canonical room and one recall without paid problem internals', () => {
    for (const preview of PUBLIC_PROBLEM_PREVIEWS) {
      expect(Object.keys(preview).sort()).toEqual([
        'analyticsPattern',
        'difficulty',
        'itemId',
        'locked',
        'pattern',
        'recall',
        'relatedItemIds',
        'room',
        'summary',
        'title',
        'version',
      ]);
      expect(preview.version).toBe(PUBLIC_PROBLEM_PREVIEW_VERSION);
      expect(preview.locked).toBe(preview.room === null);
      if (preview.room) {
        expect(preview.room.imageUrl).toMatch(/memory-scenes\/problems\//);
        expect(preview.room.imageUrl).toMatch(/\.webp(?:\?|$)/);
        expect(preview.room.caption).not.toBe(preview.title);
        expect(preview.room.cue).not.toBe(`Memory room for ${preview.title}.`);
        expect(preview.room.cue.trim().length).toBeGreaterThan(10);
      }
      expect(preview.summary).not.toMatch(/\[128\]|nums\[|recurrence|sort, then/i);
      expect(preview.recall.prompt.trim().length).toBeGreaterThan(10);
      const item =
        staticCatalog.getItem(preview.itemId) ?? authoringCatalog.getItem(preview.itemId);
      const pluginId = item?.pluginId ?? preview.itemId;
      expect(preview.difficulty).toBe(GENERATED_DIFFICULTY_CALIBRATION[pluginId]?.level);
      expect(preview.recall.answer).toBe(GENERATED_PROBLEM_BRIEFS[pluginId]?.pattern);
      expect(preview.recall.feedback).toContain(preview.recall.answer);
      // The recall handoff contract covers the plan steps; the tour's extra
      // room is not a plan step.
      if (preview.itemId in FREE_PRACTICE_RECALL_CONTRACT) {
        expect(
          FREE_PRACTICE_RECALL_CONTRACT[
            preview.itemId as keyof typeof FREE_PRACTICE_RECALL_CONTRACT
          ],
        ).toMatchObject({
          pattern: preview.analyticsPattern,
          answer: preview.recall.answer,
        });
      }
      expect(preview.relatedItemIds).toHaveLength(3);
      expect(preview.relatedItemIds).not.toContain(preview.itemId);

      const wire = JSON.stringify(preview);
      for (const forbidden of [
        'runnerCases',
        'hiddenCases',
        'solution',
        'decoderData',
        'alternateRooms',
      ]) {
        expect(wire, `${preview.itemId} leaked ${forbidden}`).not.toContain(forbidden);
      }
    }
    expect(publicProblemPreview('prep-arrays-two-sum')?.room?.caption).toContain(
      "Quest's magnifying lens",
    );
  });

  it('includes room art, caption, and recall cue on Medium and Hard tour problems', () => {
    for (const id of [
      'two-sum-sorted',
      'department-salaries-core',
      'topological-sort',
      'edit-distance',
      'powx-n-core',
      'file-line-iterator-core',
    ]) {
      const preview = publicProblemPreview(id);
      expect(preview?.locked, id).toBe(false);
      expect(preview?.room?.imageUrl, id).toMatch(/memory-scenes\/problems\//);
      expect(preview?.room?.caption.trim().length, id).toBeGreaterThan(5);
      expect(preview?.recall.feedback, id).toContain(`The pattern is ${preview?.recall.answer}.`);
    }
  });

  it('only emits analytics patterns the tracker accepts', () => {
    const accepted = new Set<string>(ANALYTICS_PATTERN_VALUES);
    for (const preview of PUBLIC_PROBLEM_PREVIEWS) {
      expect(accepted.has(preview.analyticsPattern), preview.itemId).toBe(true);
    }
  });

  it('returns null for unknown and prototype-shaped ids', () => {
    expect(publicProblemPreview('not-public')).toBeNull();
    expect(publicProblemPreview('__proto__')).toBeNull();
    expect(publicProblemPreviewAsset('__proto__')).toBeNull();
    expect(publicProblemPreviewAsset('constructor')).toBeNull();
    expect(publicProblemPreviewAsset('toString')).toBeNull();
    expect(publicProblemPreview(null)).toBeNull();
  });

  it('uses local copies only for approved public room images', () => {
    for (const preview of PUBLIC_PROBLEM_PREVIEWS) {
      if (!preview.room) continue;
      const path = new URL(preview.room.imageUrl, 'https://example.invalid').pathname;
      expect(publicProblemRoomImageUrl(preview.itemId, preview.room.imageUrl)).toBe(path);
      const derivative = path.replace(/\.webp$/, '.w800.webp');
      // Every open tour room ships its 800px plate (the crawler shell needs it).
      expect(shippedPlateDerivativePaths()).toContain(derivative);
      expect(publicProblemRoomImageSrcSet(preview.itemId, preview.room.imageUrl)).toBe(
        `${derivative} 800w, ${path} 1376w`,
      );
    }
    const approved = PUBLIC_PROBLEM_PREVIEWS.find((preview) => !preview.locked)!;
    const approvedRoom = approved.room!;
    expect(publicProblemRoomImageUrl('__proto__', approvedRoom.imageUrl)).toBe(
      approvedRoom.imageUrl,
    );
    expect(publicProblemRoomImageUrl(approved.itemId, 'https://example.com/other.webp')).toBe(
      'https://example.com/other.webp',
    );
    expect(
      publicProblemRoomImageSrcSet(approved.itemId, 'https://example.com/other.webp'),
    ).toBeUndefined();
  });
});
