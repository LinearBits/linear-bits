/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CircleIcon, SquareIcon, TriangleIcon } from 'lucide-react';
import { IdeaRadialMenu, catalogRadialCategories, type IdeaRadialCategory } from './IdeaRadialMenu';
import {
  IDEA_PALETTE_RECENT_KEY,
  recordCatalogUse,
  toggleCatalogFavorite,
} from './ideaNodeCatalog';

function makeCategories() {
  const pick = { a1: vi.fn(), a2: vi.fn(), b1: vi.fn(), b2: vi.fn(), b3: vi.fn() };
  const categories: IdeaRadialCategory[] = [
    {
      id: 'alpha',
      label: 'Alpha',
      icon: CircleIcon,
      items: [
        { id: 'a1', label: 'Alpha one', icon: SquareIcon, onSelect: pick.a1 },
        { id: 'a2', label: 'Alpha two', icon: SquareIcon, onSelect: pick.a2 },
      ],
    },
    {
      id: 'beta',
      label: 'Beta',
      icon: TriangleIcon,
      items: [
        { id: 'b1', label: 'Beta one', icon: SquareIcon, onSelect: pick.b1 },
        { id: 'b2', label: 'Beta two', icon: SquareIcon, onSelect: pick.b2, disabled: true },
        { id: 'b3', label: 'Beta three', icon: SquareIcon, onSelect: pick.b3 },
      ],
    },
  ];
  return { categories, pick };
}

function renderMenu(categories: IdeaRadialCategory[], extra: { initialCategoryId?: string } = {}) {
  const onClose = vi.fn();
  render(
    <IdeaRadialMenu
      x={400}
      y={300}
      title="Add"
      categories={categories}
      onClose={onClose}
      {...extra}
    />,
  );
  return { onClose };
}

const itemsGroup = (name: string) => screen.getByRole('group', { name });

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('IdeaRadialMenu', () => {
  it('opens on the categories with the first one focused and its items shown', () => {
    const { categories } = makeCategories();
    renderMenu(categories);
    expect(screen.getByRole('menu', { name: 'Add' })).toBeTruthy();
    const alpha = screen.getByRole('menuitem', { name: 'Alpha (2)' });
    expect(document.activeElement).toBe(alpha);
    expect(alpha.getAttribute('aria-expanded')).toBe('true');
    expect(within(itemsGroup('Alpha')).getAllByRole('menuitem')).toHaveLength(2);
    expect(screen.queryByRole('group', { name: 'Beta' })).toBeNull();
  });

  it('shows a category’s items on hover', () => {
    const { categories } = makeCategories();
    renderMenu(categories);
    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: 'Beta (3)' }));
    expect(within(itemsGroup('Beta')).getByRole('menuitem', { name: 'Beta three' })).toBeTruthy();
  });

  it('names the item under the pointer in the hub, and the category otherwise', () => {
    const { categories } = makeCategories();
    renderMenu(categories);
    const hub = document.querySelector('.idea-radial__hub') as HTMLElement;
    expect(hub.textContent).toBe('AddAlpha');
    const two = screen.getByRole('menuitem', { name: 'Alpha two' });
    expect(two.textContent).toBe('');
    fireEvent.pointerEnter(two);
    expect(hub.textContent).toBe('AlphaAlpha two');
    fireEvent.pointerLeave(two);
    expect(hub.textContent).toBe('AddAlpha');
  });

  it('cycles categories and items with arrows, and Enter selects then closes', () => {
    const { categories, pick } = makeCategories();
    const { onClose } = renderMenu(categories);
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Beta (3)' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Alpha (2)' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });

    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Beta one' }));
    // The disabled item is skipped.
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Beta three' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(pick.b3).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('goes back to the categories on Backspace', () => {
    const { categories } = makeCategories();
    const { onClose } = renderMenu(categories);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Alpha (2)' }));
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Alpha one' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Backspace' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Alpha (2)' }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('selects an item on click', () => {
    const { categories, pick } = makeCategories();
    const { onClose } = renderMenu(categories);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Alpha two' }));
    expect(pick.a2).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and on an outside click, not on an inside one', () => {
    const { categories } = makeCategories();
    const { onClose } = renderMenu(categories, { initialCategoryId: 'beta' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Beta (3)' }));
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Beta one' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps plain keys away from the board shortcuts', () => {
    const boardKeys = vi.fn();
    window.addEventListener('keydown', boardKeys);
    try {
      const { categories } = makeCategories();
      renderMenu(categories);
      fireEvent.keyDown(document.activeElement!, { key: 'v' });
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
      expect(boardKeys).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', boardKeys);
    }
  });

  it('closes on Escape even when focus has left the menu for the stage', () => {
    const { categories } = makeCategories();
    const { onClose } = renderMenu(categories);
    (document.activeElement as HTMLElement).blur();
    const boardKeys = vi.fn();
    window.addEventListener('keydown', boardKeys);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    window.removeEventListener('keydown', boardKeys);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(boardKeys).not.toHaveBeenCalled();
  });

  it('fits a phone at full size and shrinks only on narrower screens', () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ring = 136; // centre to the outer edge of the item ring, at full size
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 });
    try {
      const { categories } = makeCategories();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
      const phone = render(
        <IdeaRadialMenu x={20} y={300} categories={categories} onClose={vi.fn()} />,
      );
      let menu = screen.getByRole('menu', { name: 'Add to board' });
      expect(menu.style.scale).toBe('');
      let left = parseFloat(menu.style.left);
      expect(left - ring).toBeGreaterThanOrEqual(0);
      expect(left + ring).toBeLessThanOrEqual(375);
      phone.unmount();

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 240 });
      render(<IdeaRadialMenu x={20} y={300} categories={categories} onClose={vi.fn()} />);
      menu = screen.getByRole('menu', { name: 'Add to board' });
      const scale = parseFloat(menu.style.scale);
      expect(scale).toBeLessThan(1);
      left = parseFloat(menu.style.left);
      expect(left - ring * scale).toBeGreaterThanOrEqual(0);
      expect(left + ring * scale).toBeLessThanOrEqual(240);
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
    }
  });

  it('clamps the menu inside the viewport', () => {
    const { categories } = makeCategories();
    render(<IdeaRadialMenu x={2} y={3} categories={categories} onClose={vi.fn()} />);
    const menu = screen.getByRole('menu', { name: 'Add to board' });
    expect(parseFloat(menu.style.left)).toBeGreaterThan(100);
    expect(parseFloat(menu.style.top)).toBeGreaterThan(100);
  });
});

describe('catalogRadialCategories', () => {
  it('builds the catalog categories in order', () => {
    const categories = catalogRadialCategories(vi.fn());
    expect(categories.map((category) => category.label)).toEqual([
      'Basics',
      'Shapes',
      'Learning',
      'Algorithms',
      'Measure',
      'Decide',
      'Interview',
      'Video Creatives',
    ]);
  });

  it('leaves out session tools and interviewer panels: they have their own homes', () => {
    const ids = catalogRadialCategories(vi.fn()).flatMap((category) =>
      category.items.map((entry) => entry.id),
    );
    expect(ids.some((id) => id.startsWith('session-tool-'))).toBe(false);
    expect(ids.some((id) => id.startsWith('interview-tool-'))).toBe(false);
    expect(ids).toContain('interview-red-flag');
  });

  it('prepends one Quick picks ring: favourites first, then recent', () => {
    toggleCatalogFavorite('metric-kpi');
    recordCatalogUse('code');
    recordCatalogUse('metric-kpi');
    const categories = catalogRadialCategories(vi.fn());
    expect(categories[0]!.id).toBe('quick');
    expect(categories[0]!.items.map((entry) => entry.id)).toEqual(['metric-kpi', 'code']);
    expect(catalogRadialCategories(vi.fn(), { shortcuts: false })[0]!.id).toBe('basics');
  });

  it('keeps only linkable cards for a dropped connection', () => {
    const ids = catalogRadialCategories(vi.fn(), { connectable: true, shortcuts: false }).flatMap(
      (category) => category.items.map((entry) => entry.id),
    );
    expect(ids).not.toContain('section');
    expect(ids).not.toContain('problem');
    expect(ids).toContain('idea');
  });

  it('records the pick as recently used and hands back the catalog item', () => {
    const onPick = vi.fn();
    const basics = catalogRadialCategories(onPick).find((category) => category.id === 'basics')!;
    basics.items.find((entry) => entry.id === 'sketch')!.onSelect();
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'sketch' }));
    expect(JSON.parse(localStorage.getItem(IDEA_PALETTE_RECENT_KEY) ?? '[]')).toEqual(['sketch']);
  });

  it('disables every item on a view-only board', () => {
    const categories = catalogRadialCategories(vi.fn(), { canEdit: false });
    expect(categories.every((category) => category.items.every((entry) => entry.disabled))).toBe(
      true,
    );
  });

  it('drives the radial menu end to end', () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(
      <IdeaRadialMenu
        x={500}
        y={400}
        categories={catalogRadialCategories(onPick, { shortcuts: false })}
        onClose={onClose}
        initialCategoryId="measure"
      />,
    );
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Input metric' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'metric-kpi' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
