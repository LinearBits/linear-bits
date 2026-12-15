import { describe, expect, it } from 'vitest';
import './plugins/register';
import { getFilteredMenuItems, getMenuCategories } from './slashMenuItems';

describe('slash menu allowlist', () => {
  it('offers only the block types the host can save', () => {
    const allowed = ['paragraph', 'heading-1'];
    const types = getFilteredMenuItems('', undefined, allowed).map((item) => item.type);
    expect(types.length).toBeGreaterThan(0);
    expect(types.every((type) => allowed.includes(type))).toBe(true);
    expect(
      getMenuCategories(undefined, allowed)
        .flatMap((category) => category.items)
        .every((item) => allowed.includes(item.type)),
    ).toBe(true);
  });

  it('does not offer the blocks that only draw a placeholder', () => {
    const types = getFilteredMenuItems('').map((item) => item.type);
    expect(types).not.toContain('mermaid');
    expect(types).not.toContain('social-embed');
    expect(types).toContain('code');
  });

  it('offers every registered block when the host sets no allowlist', () => {
    expect(getFilteredMenuItems('').length).toBeGreaterThan(
      getFilteredMenuItems('', undefined, ['paragraph']).length,
    );
  });
});
