import { describe, expect, it } from 'vitest';
import { recipeRecallJigsawLayout, recipeRecallJigsawPath } from './RecipeRecallMiniCanvas';

describe('recipeRecallJigsawLayout', () => {
  it('packs four steps into a compact interlocking 2×2', () => {
    const layout = recipeRecallJigsawLayout([
      'xor 1..n and arr',
      'rightBit = x & -x',
      'xor each bucket',
      'nums[x - 1] == x decides order',
    ]);

    expect(layout.nodes).toHaveLength(4);
    expect(layout.width).toBe(240);
    expect(layout.height).toBe(112);
    expect(layout.size).toBe(240);

    const [a, b, c, d] = layout.nodes;
    expect(a?.tabs).toEqual({ n: 0, e: 1, s: -1, w: 0 });
    expect(b?.tabs).toEqual({ n: 0, e: 0, s: 1, w: -1 });
    expect(c?.tabs).toEqual({ n: -1, e: 0, s: 0, w: 1 });
    expect(d?.tabs).toEqual({ n: 1, e: -1, s: 0, w: 0 });

    // Pieces tile the inner stage (no hollow ring).
    const area = layout.nodes.reduce((sum, node) => sum + node.w * node.h, 0);
    const pad = 4;
    const innerW = layout.width - pad * 2;
    const innerH = layout.height - pad * 2;
    expect(area).toBeCloseTo(innerW * innerH, 0);

    expect(layout.nodes.every((node) => node.path.includes(' C '))).toBe(true);
    expect(a?.y).toBeLessThan(layout.height / 2);
    expect(d?.x).toBeLessThan(layout.width / 2);
  });

  it('keeps a single step as a short wide chip', () => {
    const layout = recipeRecallJigsawLayout(['i < j: swap']);
    expect(layout.nodes).toHaveLength(1);
    expect(layout.width).toBe(220);
    expect(layout.height).toBe(48);
    expect(layout.nodes[0]?.tabs).toEqual({ n: 0, e: 0, s: 0, w: 0 });
    expect(layout.nodes[0]?.path.includes(' C ')).toBe(false);
  });

  it('lays two steps in a wide short strip', () => {
    const layout = recipeRecallJigsawLayout([
      'if v != 0: nums[w] = v, w++',
      'then zero-fill from w',
    ]);
    expect(layout.nodes).toHaveLength(2);
    expect(layout.width).toBe(280);
    expect(layout.height).toBe(52);
    expect(layout.height).toBeLessThan(layout.width);
  });

  it('stacks three steps vertically with plug joints', () => {
    const layout = recipeRecallJigsawLayout(['a', 'b', 'c']);
    expect(layout.nodes).toHaveLength(3);
    expect(layout.width).toBe(220);
    expect(layout.height).toBe(108);
    expect(layout.nodes[0]?.tabs.s).toBe(1);
    expect(layout.nodes[1]?.tabs.n).toBe(-1);
    expect(layout.nodes[1]?.tabs.s).toBe(1);
    expect(layout.nodes[2]?.tabs.n).toBe(-1);
  });

  it('builds a closed jigsaw path with a tab on the east edge', () => {
    const path = recipeRecallJigsawPath(10, 10, 70, 70, { n: 0, e: 1, s: 0, w: 0 }, 10);
    expect(path.startsWith('M ')).toBe(true);
    expect(path).toContain(' C ');
    expect(path.endsWith('Z')).toBe(true);
  });
});
