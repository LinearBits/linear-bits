import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASSEMBLED } from './puzzleLayout';

describe('MindMapPuzzleBoard assembled layout', () => {
  it('hooks all four branches into the tall core from the left and right flanks', () => {
    expect(ASSEMBLED.core.every((j) => j.side === 'left' || j.side === 'right')).toBe(true);
    expect(ASSEMBLED.branch.every((j) => j.side === 'left' || j.side === 'right')).toBe(true);
    expect(ASSEMBLED.core.map((j) => j.side)).toEqual(['left', 'right', 'left', 'right']);
    expect(ASSEMBLED.branch.map((j) => j.side)).toEqual(['right', 'left', 'right', 'left']);
  });

  it('pairs each branch tab with a core socket on the facing flank', () => {
    for (let slot = 0; slot < 4; slot += 1) {
      const core = ASSEMBLED.core[slot]!;
      const branch = ASSEMBLED.branch[slot]!;
      // Facing edges: left socket ↔ right tab, right socket ↔ left tab.
      expect(
        (core.side === 'left' && branch.side === 'right') ||
          (core.side === 'right' && branch.side === 'left'),
      ).toBe(true);
    }
  });

  it('gives each branch exactly one joint, so its outer border stays clean', () => {
    expect(ASSEMBLED.branch).toHaveLength(4);
    expect(Object.keys(ASSEMBLED)).toEqual(['core', 'branch']);
    // Every tab is centred: the board measures where that lands and moves the
    // matching core socket to meet it.
    expect(ASSEMBLED.branch.every((joint) => joint.at === 0.5)).toBe(true);
  });

  it('lets clicks through the transparent bleed so the core never covers a branch button', () => {
    const css = readFileSync(new URL('./MindMapPuzzleBoard.css', import.meta.url), 'utf8');
    expect(css).toMatch(
      /\.mind-map-puzzle\[data-layout='assembled'\] \.mind-map-puzzle__piece \{[^}]*pointer-events: none;/,
    );
    expect(css).toMatch(
      /\.mind-map-puzzle\[data-layout='assembled'\] \.puzzle-piece__content \{[^}]*pointer-events: auto;/,
    );
  });

  it('gives the board a height floor, because branch copy adds none of its own', () => {
    const css = readFileSync(new URL('../mind-maps-page.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.mind-map-deck__stage \{[^}]*flex: 1 0 auto;/);
    expect(css).toMatch(
      /\.mind-map-deck__slide \.mind-map-puzzle\[data-layout='assembled'\] \{[^}]*min-height: 26rem;/,
    );
  });
});
