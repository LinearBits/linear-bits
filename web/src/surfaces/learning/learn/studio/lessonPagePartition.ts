import type { LessonBlock } from '@/content/lessons/types';

export type IndexedLessonBlock = {
  index: number;
  block: LessonBlock;
};

export type LessonPagePartition = {
  left: IndexedLessonBlock[];
  right: IndexedLessonBlock[];
};

function blockWeight(block: LessonBlock): number {
  switch (block.kind) {
    case 'heading':
    case 'divider':
      return 0.25;
    case 'prose':
      return Math.max(1, block.text.length / 180);
    case 'callout':
      return Math.max(1, block.text.length / 180);
    case 'code': {
      const lineWeight = block.code.split('\n').length / 6;
      return block.run ? Math.max(6, lineWeight + 3.5) : Math.max(2, lineWeight);
    }
    case 'table':
      return Math.max(2, block.rows.length / 3);
    case 'list':
      return Math.max(1, block.items.length / 3);
    case 'steps':
      return Math.max(1, block.steps.length / 2);
    case 'keyPoints':
      return Math.max(1, block.points.length / 3);
    case 'problemRef':
      return 1.5;
    case 'image':
    case 'media':
    case 'embed':
      return 3;
    case 'html':
      return Math.max(2, block.html.length / 360);
  }
}

function chooseBalancedBreak(blocks: LessonBlock[], candidates: number[]): number {
  const prefixWeights = [0];
  for (const block of blocks) {
    prefixWeights.push(prefixWeights[prefixWeights.length - 1]! + blockWeight(block));
  }
  const totalWeight = prefixWeights[prefixWeights.length - 1]!;
  const midpoint = blocks.length / 2;

  return candidates.reduce((best, candidate) => {
    const candidateDifference = Math.abs(totalWeight - prefixWeights[candidate]! * 2);
    const bestDifference = Math.abs(totalWeight - prefixWeights[best]! * 2);
    if (candidateDifference !== bestDifference) {
      return candidateDifference < bestDifference ? candidate : best;
    }
    return Math.abs(candidate - midpoint) < Math.abs(best - midpoint) ? candidate : best;
  });
}

function pageBreakFor(blocks: LessonBlock[]): number {
  if (blocks.length < 2) return blocks.length;

  const sectionBreaks = blocks.flatMap((block, index) =>
    index > 0 && block.kind === 'heading' ? [index] : [],
  );
  if (sectionBreaks.length > 0) return chooseBalancedBreak(blocks, sectionBreaks);

  const safeBlockBreaks = Array.from({ length: blocks.length - 1 }, (_, index) => index + 1).filter(
    (index) => blocks[index - 1]?.kind !== 'heading',
  );
  return safeBlockBreaks.length > 0 ? chooseBalancedBreak(blocks, safeBlockBreaks) : blocks.length;
}

function partitionAt(blocks: LessonBlock[], pageBreak: number): LessonPagePartition {
  const entries = blocks.map((block, index) => ({ index, block }));
  return {
    left: entries.slice(0, pageBreak),
    right: entries.slice(pageBreak),
  };
}

/**
 * Paginate authored lesson sections into balanced facing leaves.
 * The leaves are contiguous so their DOM and mobile reading order stay exact.
 */
export function partitionLessonBlocks(blocks: LessonBlock[]): LessonPagePartition {
  return partitionAt(blocks, pageBreakFor(blocks));
}

/** Balanced break over section starts and the slots just after runnable labs. */
function balancedSectionBreak(blocks: LessonBlock[]): number {
  const candidates = [
    ...blocks.flatMap((block, index) => (index > 0 && block.kind === 'heading' ? [index] : [])),
    ...blocks.flatMap((block, index) => (block.kind === 'code' && block.run ? [index + 1] : [])),
  ].filter(
    (index, position, entries) => index < blocks.length && entries.indexOf(index) === position,
  );
  return candidates.length > 0 ? chooseBalancedBreak(blocks, candidates) : pageBreakFor(blocks);
}

/** Balance Micro Coding sections while preserving authored order and heading ownership. */
export function partitionMicroCodingLessonBlocks(blocks: LessonBlock[]): LessonPagePartition {
  // Prefer Reference | Practice: keep the runnable lab (and its heading) on the right leaf.
  const practiceBreak = blocks.findIndex((block, index) => {
    if (index === 0 || block.kind !== 'heading') return false;
    const next = blocks[index + 1];
    return next?.kind === 'code' && Boolean(next.run);
  });
  if (practiceBreak > 0) {
    return partitionAt(blocks, practiceBreak);
  }
  return partitionAt(blocks, balancedSectionBreak(blocks));
}

/**
 * The lesson book: the left page is the lesson's text, the right page its code.
 * The right page starts at the lesson's practice heading (a heading followed by
 * a runnable block). Otherwise it starts at the heading that owns the first code
 * block, as long as the text page keeps a fair share of the lesson; a lesson
 * whose code section would swallow nearly everything, or that has no code,
 * balances its sections instead. Pages stay contiguous, so reading order never
 * changes.
 */
const MIN_TEXT_PAGE_SHARE = 0.3;

export function partitionLessonBookBlocks(blocks: LessonBlock[]): LessonPagePartition {
  const total = blocks.reduce((sum, block) => sum + blockWeight(block), 0);
  const fairTextPage = (end: number) =>
    end > 0 &&
    blocks.slice(0, end).some((block) => block.kind === 'prose' || block.kind === 'callout') &&
    blocks.slice(0, end).reduce((sum, block) => sum + blockWeight(block), 0) >=
      total * MIN_TEXT_PAGE_SHARE;

  const practiceBreak = blocks.findIndex((block, index) => {
    if (index === 0 || block.kind !== 'heading') return false;
    const next = blocks[index + 1];
    return next?.kind === 'code' && Boolean(next.run);
  });
  if (fairTextPage(practiceBreak)) return partitionAt(blocks, practiceBreak);

  const firstCode = blocks.findIndex((block) => block.kind === 'code');
  if (firstCode > 0) {
    let owner = -1;
    for (let index = firstCode - 1; index > 0; index -= 1) {
      if (blocks[index]?.kind === 'heading') {
        owner = index;
        break;
      }
    }
    const codeBreak = owner > 0 ? owner : firstCode;
    if (fairTextPage(codeBreak)) return partitionAt(blocks, codeBreak);
  }
  return partitionAt(blocks, balancedSectionBreak(blocks));
}
