import { describe, expect, it } from 'vitest';
import { hasCatalogAsset } from '@linearbits/shared/assets/catalog';
import { twoPointerMemoryClassLessons } from './lessons/twoPointerMemoryClass';
import { twoPointerMemoryClassCourse } from './twoPointerMemoryClassCourse';
import {
  TWO_POINTER_MEMORY_FAMILY,
  TWO_POINTER_SECOND_SOLUTION_STRUCTURES,
  twoPointerMotion,
} from './twoPointerMemoryFamily';

describe('Two-Pointer Memory Class', () => {
  it('covers LCA III and all 24 related rooms at the authored levels', () => {
    expect(TWO_POINTER_MEMORY_FAMILY.map((entry) => entry.level)).toEqual([
      0,
      ...Array(5).fill(1),
      ...Array(9).fill(2),
      ...Array(10).fill(3),
    ]);
    expect(new Set(TWO_POINTER_MEMORY_FAMILY.map((entry) => entry.id)).size).toBe(25);
    expect(TWO_POINTER_MEMORY_FAMILY[0]?.id).toBe(
      'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
    );
    expect(
      TWO_POINTER_MEMORY_FAMILY.find(
        (entry) => entry.id === 'prep-linked-lists-find-intersection-of-two-lists',
      )?.mechanism,
    ).toBe('switch paths');
    for (const id of [
      'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
      'prep-linked-lists-find-intersection-of-two-lists',
    ]) {
      const positions = TWO_POINTER_MEMORY_FAMILY.find((entry) => entry.id === id)?.switchTrace
        ?.positions;
      expect(positions?.some((pair) => pair.includes('nil'))).toBe(true);
      expect(positions?.at(-1)?.[0]).toBe(positions?.at(-1)?.[1]);
    }
  });

  it('points every room at available data structure art', () => {
    for (const entry of TWO_POINTER_MEMORY_FAMILY) {
      expect(entry.structures.length).toBeGreaterThan(0);
      for (const structure of entry.structures) {
        expect(
          hasCatalogAsset(`memory-scenes/data-structures-cabin/${structure}.webp`),
          `${entry.id}: ${structure}`,
        ).toBe(true);
      }
      for (const structures of Object.values(
        TWO_POINTER_SECOND_SOLUTION_STRUCTURES[entry.id] ?? {},
      )) {
        for (const structure of structures) {
          expect(
            hasCatalogAsset(`memory-scenes/data-structures-cabin/${structure}.webp`),
            `${entry.id}: second solution ${structure}`,
          ).toBe(true);
        }
      }
    }
  });

  it('names the pointer motion of every member, so the similar rail can rank by it', () => {
    for (const entry of TWO_POINTER_MEMORY_FAMILY) {
      expect(twoPointerMotion(entry), entry.mechanism).toBeDefined();
    }
  });

  it('links every family problem into the four-lesson course', () => {
    const refs = new Set(
      twoPointerMemoryClassLessons.flatMap((lesson) =>
        lesson.blocks.flatMap((block) => (block.kind === 'problemRef' ? [block.itemId] : [])),
      ),
    );
    expect(refs).toEqual(new Set(TWO_POINTER_MEMORY_FAMILY.map((entry) => entry.id)));
    expect(twoPointerMemoryClassCourse.topics[0]?.items).toHaveLength(4);
  });
});
