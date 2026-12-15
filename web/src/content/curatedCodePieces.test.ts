import { describe, expect, it } from 'vitest';
import { assembleDraft, resolveCodePieces } from '@linear-anim/runtime';
import {
  codePieces as bubblePieces,
  goSolution as bubbleSolution,
} from '@linear-anim/animations/src/bubble-sort/practice';
import {
  codePieces as heapOperationPieces,
  goSolution as heapOperationSolution,
} from '@linear-anim/animations/src/heap-operations/practice';
import {
  codePieces as heapPieces,
  goSolution as heapSolution,
} from '@linear-anim/animations/src/heap-sort/practice';
import {
  codePieces as substringPieces,
  goSolution as substringSolution,
} from '@linear-anim/animations/src/longest-substring/practice';
import {
  codePieces as windowPieces,
  goSolution as windowSolution,
} from '@linear-anim/animations/src/max-subarray-sum-k/practice';
import {
  codePieces as mergePieces,
  goSolution as mergeSolution,
} from '@linear-anim/animations/src/merge-sort/practice';
import {
  codePieces as quickPieces,
  goSolution as quickSolution,
} from '@linear-anim/animations/src/quick-sort/practice';
import {
  codePieces as reversePieces,
  goSolution as reverseSolution,
} from '@linear-anim/animations/src/reverse-linked-list/practice';
import {
  codePieces as kruskalPieces,
  goSolution as kruskalSolution,
} from '@linear-anim/animations/src/union-find/practice';

function normalized(source: string): string {
  return source
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

describe('curated code assembly', () => {
  for (const [name, solution, pieces] of [
    ['bubble sort', bubbleSolution, bubblePieces],
    ['heap operations', heapOperationSolution, heapOperationPieces],
    ['heap sort', heapSolution, heapPieces],
    ['longest substring', substringSolution, substringPieces],
    ['fixed window sum', windowSolution, windowPieces],
    ['merge sort', mergeSolution, mergePieces],
    ['quick sort', quickSolution, quickPieces],
    ['reverse linked list', reverseSolution, reversePieces],
  ] as const) {
    it('reassembles the full reference method for ' + name, () => {
      expect(pieces.length).toBeGreaterThan(1);
      expect(normalized(pieces.map((piece) => piece.code).join('\n')).replace(/\s+/g, '')).toBe(
        normalized(solution).replace(/\s+/g, ''),
      );
    });
  }

  for (const [name, solution, pieces] of [
    ['heap operations', heapOperationSolution, heapOperationPieces],
    ['Kruskal', kruskalSolution, kruskalPieces],
  ] as const) {
    it('uses the complete ' + name + ' drill in the assembly dialog', () => {
      const resolved = resolveCodePieces(solution, pieces);
      expect(resolved).toHaveLength(6);
      expect(normalized(assembleDraft(solution, resolved!))).toBe(normalized(solution));
    });
  }
});
