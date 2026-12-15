import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = (file: string) => readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');

/** The `z-index` of the first rule whose selector is exactly `selector`. */
function zIndexOf(file: string, selector: string): number {
  const source = css(file);
  const at = source.indexOf(`\n${selector} {`);
  expect(at, `${selector} in ${file}`).toBeGreaterThanOrEqual(0);
  const body = source.slice(at, source.indexOf('}', at));
  const match = /z-index:\s*(\d+)/.exec(body);
  expect(match, `${selector} sets a z-index`).not.toBeNull();
  return Number(match![1]);
}

describe('board chrome stacking', () => {
  it('lifts the action island over the tool rail, its panel and the pin tray while Export is open', () => {
    const open = zIndexOf(
      './idea-board.css',
      '.idea-board__floating-actions:has(.idea-board__export-menu)',
    );
    expect(open).toBeGreaterThan(zIndexOf('./idea-board-tool-rail.css', '.idea-tool-rail'));
    expect(open).toBeGreaterThan(zIndexOf('./idea-board-tool-rail.css', '.idea-tool-panel'));
    expect(open).toBeGreaterThan(zIndexOf('./idea-board-pins.css', '.idea-board .idea-pins'));
    // Context menus still open over it.
    expect(open).toBeLessThan(zIndexOf('./idea-board-menu.css', '.idea-menu'));
    // At rest it stays with the other floating chrome.
    expect(zIndexOf('./idea-board.css', '.idea-board__floating-actions')).toBeLessThan(
      zIndexOf('./idea-board-tool-rail.css', '.idea-tool-panel'),
    );
  });
});
