import { describe, expect, it } from 'vitest';
import { fitPuzzlePorts, PUZZLE_FIT_MIN } from './puzzleFitScale';

/**
 * scrollHeight tracks `--puzzle-fit` the way the puzzle CSS does: content
 * scales, a fixed chrome band does not.
 */
function port(content: number, chrome: number, client: number, width = 480) {
  let scale = 1;
  const el = {
    clientHeight: client,
    clientWidth: width,
    get scrollHeight() {
      return Math.round(content * scale + chrome);
    },
    get scrollWidth() {
      return width;
    },
    style: {
      setProperty(_name: string, value: string) {
        scale = Number(value);
      },
      removeProperty() {
        scale = 1;
      },
    },
    scale: () => scale,
  };
  return el;
}

function rootOf(el: ReturnType<typeof port> | null) {
  return {
    querySelectorAll(sel: string) {
      return sel === '.assemble-block-board' && el ? [el] : [];
    },
  } as unknown as ParentNode;
}

describe('fitPuzzlePorts', () => {
  it('leaves a board that already fits at full size', () => {
    const el = port(200, 0, 400);
    fitPuzzlePorts(rootOf(el));
    expect(el.scale()).toBe(1);
  });

  it('picks the largest scale that fits the pieces', () => {
    const el = port(800, 0, 400);
    fitPuzzlePorts(rootOf(el));
    expect(el.scale()).toBeGreaterThan(0.49);
    expect(el.scale()).toBeLessThanOrEqual(0.51);
    expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1);
  });

  it('keeps the fixed chrome out of the scaled content', () => {
    const el = port(800, 40, 440);
    fitPuzzlePorts(rootOf(el));
    expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1);
    expect(el.scale()).toBeLessThan(0.52);
  });

  it('stops at the floor when the solution is too long to fit', () => {
    const el = port(4000, 0, 200);
    fitPuzzlePorts(rootOf(el));
    expect(el.scale()).toBe(PUZZLE_FIT_MIN);
  });

  it('does nothing until the pane has a size', () => {
    const el = port(800, 0, 0);
    fitPuzzlePorts(rootOf(el));
    expect(el.scale()).toBe(1);
  });

  it('converges analytically in at most 3 layout reads instead of 9–10 binary-search reflows', () => {
    let reads = 0;
    let scale = 1;
    const el = {
      clientHeight: 440,
      clientWidth: 480,
      get scrollHeight() {
        reads += 1;
        return Math.round(800 * scale + 40);
      },
      style: {
        setProperty(_name: string, value: string) {
          scale = Number(value);
        },
        removeProperty() {
          scale = 1;
        },
      },
    };
    fitPuzzlePorts({
      querySelectorAll(sel: string) {
        return sel === '.assemble-block-board' ? [el] : [];
      },
    } as unknown as ParentNode);
    expect(reads).toBeLessThanOrEqual(3);
    expect(scale).toBeGreaterThan(0.49);
    expect(scale).toBeLessThanOrEqual(0.51);
  });
});
