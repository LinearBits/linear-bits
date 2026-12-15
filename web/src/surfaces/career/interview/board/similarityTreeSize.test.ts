import { describe, expect, it } from 'vitest';
import { TREE_CARD_LIMITS, treeCardSize, type TreeCardContent } from './similarityTreeSize';

const content = (patch: Partial<TreeCardContent>): TreeCardContent => ({
  view: 'room',
  roomAspect: 16 / 9,
  manyRooms: false,
  code: undefined,
  locked: false,
  ...patch,
});

describe('similarity tree card sizes', () => {
  it('makes a room card as tall as its scene at the card width', () => {
    const wide = treeCardSize(content({ roomAspect: 2 }))!;
    const square = treeCardSize(content({ roomAspect: 1 }))!;
    expect(wide.width).toBe(620);
    const taller = (620 - 15) / 1 - (620 - 15) / 2;
    expect(Math.abs(square.height - wide.height - taller)).toBeLessThanOrEqual(1);
    // A room switcher takes a row of its own.
    expect(treeCardSize(content({ manyRooms: true }))!.height).toBe(
      treeCardSize(content({}))!.height + 32,
    );
  });

  it('folds a walled view to its notice', () => {
    expect(treeCardSize(content({ locked: true }))).toEqual({ width: 620, height: 150 });
    expect(treeCardSize(content({ view: 'code', locked: true }))).toEqual({
      width: 620,
      height: 150,
    });
    expect(treeCardSize(content({ view: 'code', code: null }))).toEqual({
      width: 620,
      height: 150,
    });
  });

  it('fits code to its lines and its longest line', () => {
    const short = treeCardSize(content({ view: 'code', code: 'int a;\nint b;\n' }))!;
    expect(short).toEqual({ width: 620, height: 300 });
    const lines = Array.from({ length: 16 }, () => 'x').join('\n');
    expect(treeCardSize(content({ view: 'code', code: lines }))!.height).toBe(57 + 112 + 16 * 20);
    const wide = treeCardSize(content({ view: 'code', code: `\t${'y'.repeat(90)}` }))!;
    expect(wide.width).toBe(Math.round(118 + 94 * 7.3));
    const huge = treeCardSize(content({ view: 'code', code: `${'z'.repeat(400)}\n`.repeat(200) }))!;
    expect(huge).toEqual({ width: TREE_CARD_LIMITS.maxWidth, height: TREE_CARD_LIMITS.maxHeight });
  });

  it('waits for code that has not loaded', () => {
    expect(treeCardSize(content({ view: 'code', code: undefined }))).toBeNull();
  });

  it('gives the problem view its reading size', () => {
    expect(treeCardSize(content({ view: 'problem' }))).toEqual({ width: 620, height: 680 });
  });
});
