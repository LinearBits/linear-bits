/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { getAllCategories, getItemsForCategory } from '@/content/browse';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { AppHeaderProvider, useAppHeader } from '@/shell/AppHeaderContext';
import { AppTabStrip } from './AppTabStrip';
import { resetAppTabsClearOnQuitForTests } from './appTabsClearOnQuitStore';
import { closeTab, resetAppTabsForTests, setTabTitle } from './appTabsStore';
import { appTabGroupsStore, resetAppTabGroupsForTests } from './appTabGroupsStore';

// Groups come from the catalog, so the strip needs a real one to cluster tabs.
setLiveCatalog(staticCatalog, 'static');

const navigateToAppUrl = vi.fn((url: string) => pushAppUrl(url));
const enterLearn = vi.fn(() => pushAppUrl('/learn'));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ navigateToAppUrl, enterLearn }),
}));

const planLockedPages = vi.hoisted(() => new Set<string>());
vi.mock('./usePlanLockedPage', () => ({
  usePlanLockedPage: (page: string | null) => (page ? planLockedPages.has(page) : false),
}));

function Page({ title }: { title?: string }) {
  useAppHeader(title ? { title } : {});
  return null;
}

function mount(url: string, title?: string) {
  window.history.replaceState(null, '', url);
  return render(
    <AppHeaderProvider>
      <AppTabStrip />
      <Page {...(title ? { title } : {})} />
    </AppHeaderProvider>,
  );
}

/** Drive the address bar the way the app's navigators do. */
const go = (url: string): void => {
  act(() => {
    pushAppUrl(url);
  });
};

const tabNames = (): string[] =>
  screen.queryAllByRole('tab').map((tab) => tab.textContent?.trim() ?? '');

const tab = (name: string): HTMLElement => screen.getByRole('tab', { name });

const twoItemGroup = getAllCategories()
  .map((category) => ({ category, items: getItemsForCategory(category.id, staticCatalog) }))
  .find(({ items }) => items.length >= 2);
if (!twoItemGroup) throw new Error('Static catalog needs a category with two problems');
const arrayItems = twoItemGroup.items.slice(0, 2);
const arraysUrl = (index: number): string => `/learn/studio?item=${arrayItems[index]?.id}`;
const arraysChip = (): HTMLElement =>
  screen.getByRole('button', {
    name: (accessibleName) => accessibleName.includes(`${twoItemGroup.category.title} tab group`),
  });

beforeEach(() => {
  setLiveCatalog(staticCatalog, 'static');
  localStorage.clear();
  sessionStorage.clear();
  resetAppTabsClearOnQuitForTests();
  resetAppTabsForTests();
  resetAppTabGroupsForTests();
  planLockedPages.clear();
  window.history.replaceState(null, '', '/learn');
  navigateToAppUrl.mockReset();
  navigateToAppUrl.mockImplementation((url: string) => pushAppUrl(url));
  enterLearn.mockReset();
  enterLearn.mockImplementation(() => pushAppUrl('/learn'));
});

describe('AppTabStrip', () => {
  it('renders nothing on surfaces that do not take part in tabs', () => {
    mount('/home');
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('opens a tab for the page it mounts on and marks it selected', () => {
    mount('/learn');
    expect(tabNames()).toEqual(['My Learning Studio']);
    expect(tab('My Learning Studio').getAttribute('aria-selected')).toBe('true');
  });

  it('names a plan-locked page tab as locked, not just with the corner badge', () => {
    planLockedPages.add('plans');
    mount('/learn');
    go('/learn/plans');
    const locked = screen.getByRole('tab', { name: /\(locked\)$/ });
    expect(locked.querySelector('[data-pro-lock]')).not.toBeNull();
    expect(tab('My Learning Studio').querySelector('[data-pro-lock]')).toBeNull();
  });

  it('is its own "Recent pages" navigation landmark around the tablist', () => {
    mount('/learn');
    const nav = screen.getByRole('navigation', { name: 'Recent pages' });
    expect(nav.contains(screen.getByRole('tablist'))).toBe(true);
  });

  it('keeps supplemental close controls out of the tablist accessibility tree', () => {
    mount('/learn');

    const tablist = screen.getByRole('tablist');
    expect(Array.from(tablist.children).map((child) => child.getAttribute('role'))).toEqual([
      'tab',
    ]);
    expect(screen.getByTitle('Close My Learning Studio').getAttribute('aria-hidden')).toBe('true');
    expect(tablist.querySelector('button.app-tab__close')).toBeNull();
  });

  it('prefers the title the page publishes over the one derived from the URL', () => {
    mount('/learn/tech/kubernetes', 'Kubernetes in production');
    expect(tabNames()).toEqual(['Kubernetes in production']);
  });

  it('does not keep the previous page title on the newly opened tab', () => {
    // The strip is a sibling of the route, so its title sync can see the old
    // header title for one effect cycle after the URL changes.
    const view = mount('/learn', 'My Learning Studio');
    expect(tabNames()).toEqual(['My Learning Studio']);

    act(() => {
      pushAppUrl('/learn/memory/recall/linked-lists');
    });
    view.rerender(
      <AppHeaderProvider>
        <AppTabStrip />
        <Page title="Linked Lists" />
      </AppHeaderProvider>,
    );

    // Previous tab stays; the new one must not inherit "My Learning Studio".
    expect(tabNames()).toEqual(['My Learning Studio', 'Linked Lists']);
    expect(tab('Linked Lists').getAttribute('aria-selected')).toBe('true');
  });

  it('accumulates a tab per destination and moves the selection', () => {
    mount('/learn');
    go('/learn/tech/kubernetes');
    go('/learn/studio?item=two-sum-sorted');

    expect(tabNames()).toEqual(['My Learning Studio', 'Kubernetes', 'Two Sum Sorted']);
    expect(tab('Two Sum Sorted').getAttribute('aria-selected')).toBe('true');
    expect(tab('My Learning Studio').getAttribute('aria-selected')).toBe('false');
  });

  it('retires a studio tab for an item no catalog knows, once the app leaves it', () => {
    // `?item=` is taken on slug shape alone before the catalog installs, so a
    // typo or a truncated share link opens a studio that can never paint. The
    // tab is kept while the address bar is on it — the app owns leaving a bad
    // URL — and swept the moment it does.
    mount('/learn');
    go('/learn/studio?item=pat');
    expect(tabNames()).toEqual(['My Learning Studio', 'Pat']);

    act(() => setLiveCatalog(staticCatalog, 'api'));
    go('/learn/studio?page=gallery');
    expect(tabNames()).toEqual(['My Learning Studio', 'Studio']);
  });

  it('marks problem tabs distinctly from ordinary pages', () => {
    mount('/learn');
    go('/learn/studio?item=two-sum-sorted');

    const problem = tab('Two Sum Sorted').closest('[data-tab-kind]');
    const page = tab('My Learning Studio').closest('[data-tab-kind]');
    expect(problem?.getAttribute('data-tab-kind')).toBe('problem');
    expect(page?.getAttribute('data-tab-kind')).toBe('page');
  });

  it('reuses one tab while a page changes its own in-tab state', () => {
    mount('/learn/studio?item=two-sum-sorted&mode=learn');
    go('/learn/studio?item=two-sum-sorted&mode=run');
    expect(tabNames()).toEqual(['Two Sum Sorted']);
  });

  it('does not duplicate the Library tab while tracks and categories change', () => {
    mount('/learn/studio?page=gallery', 'Library');
    go('/learn/studio?page=gallery&track=algorithms&category=arrays');
    go('/learn/studio?page=gallery&track=algorithms&category=sorting');
    go('/learn/studio?page=gallery&track=interview-prep&category=strings');
    go('/learn/studio?page=gallery');

    expect(tabNames()).toEqual(['Library']);
  });

  it('restores a tab at the URL it was last seen at', () => {
    mount('/learn');
    go('/learn/studio?item=two-sum-sorted&mode=run');
    go('/learn');

    fireEvent.click(tab('Two Sum Sorted'));
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/studio?item=two-sum-sorted&mode=run');
    expect(tab('Two Sum Sorted').getAttribute('aria-selected')).toBe('true');
  });

  it('does not renavigate when the selected tab is clicked', () => {
    mount('/learn');
    fireEvent.click(tab('My Learning Studio'));
    expect(navigateToAppUrl).not.toHaveBeenCalled();
  });

  it('marks the clicked tab selected before navigation settles', () => {
    // Route remounts are expensive; the strip must not wait on them to paint
    // the new selection. Leave the address bar alone so only the pending key
    // can make the tab look active.
    navigateToAppUrl.mockImplementation(() => {});
    mount('/learn');
    go('/learn/plans');

    fireEvent.click(tab('My Learning Studio'));

    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn');
    expect(tab('My Learning Studio').getAttribute('aria-selected')).toBe('true');
    expect(tab('Practice').getAttribute('aria-selected')).toBe('false');
  });

  it('closes a tab and hands the page over to its neighbour', () => {
    mount('/learn');
    go('/learn/plans');
    go('/interviews');

    fireEvent.click(screen.getByTitle('Close My Learning Studio'));
    expect(tabNames()).toEqual(['Practice', 'Collaboration']);
    // The closed tab was not the one on screen, so nothing navigates.
    expect(navigateToAppUrl).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTitle('Close Collaboration'));
    expect(tabNames()).toEqual(['Practice']);
    expect(navigateToAppUrl).toHaveBeenLastCalledWith('/learn/plans');
  });

  it('falls back to the learning home when the last tab closes', () => {
    mount('/interviews');
    fireEvent.click(screen.getByTitle('Close Collaboration'));
    expect(enterLearn).toHaveBeenCalledOnce();
  });

  it.each(['single tab', 'other tabs', 'tabs to the right'])(
    'keeps %s intact when leaving the active tab is canceled',
    (action) => {
      mount('/learn');
      go('/learn/plans');
      go('/interviews');
      navigateToAppUrl.mockImplementationOnce(() => false);

      if (action === 'single tab') {
        fireEvent.click(screen.getByTitle('Close Collaboration'));
      } else {
        fireEvent.contextMenu(tab('My Learning Studio'));
        fireEvent.click(screen.getByRole('menuitem', { name: `Close ${action}` }));
      }
      expect(window.location.pathname).toBe('/interviews');
      expect(tabNames()).toEqual(['My Learning Studio', 'Practice', 'Collaboration']);
      expect(tab('Collaboration').getAttribute('aria-selected')).toBe('true');
    },
  );

  it('closes on middle click', () => {
    mount('/learn');
    go('/learn/plans');

    fireEvent(
      tab('My Learning Studio'),
      new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }),
    );
    expect(tabNames()).toEqual(['Practice']);
  });

  it('pins on double click, and pinned tabs survive Close other tabs', () => {
    mount('/learn');
    go('/learn/plans');
    go('/interviews');

    fireEvent.doubleClick(tab('My Learning Studio'));
    fireEvent.contextMenu(tab('Practice'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close other tabs' }));

    expect(tabNames()).toEqual(['My Learning Studio', 'Practice']);
  });

  it('closes tabs to the right and follows the page over', () => {
    mount('/learn');
    go('/learn/plans');
    go('/interviews');

    fireEvent.contextMenu(tab('My Learning Studio'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close tabs to the right' }));

    expect(tabNames()).toEqual(['My Learning Studio']);
    expect(navigateToAppUrl).toHaveBeenLastCalledWith('/learn');
  });

  it('disables the bulk close items that would do nothing', () => {
    mount('/learn');
    fireEvent.contextMenu(tab('My Learning Studio'));

    expect(
      screen.getByRole('menuitem', { name: 'Close other tabs' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(
      screen.getByRole('menuitem', { name: 'Close tabs to the right' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('disables Close other tabs when every other tab is pinned', () => {
    mount('/learn');
    go('/learn/plans');
    go('/interviews');

    fireEvent.doubleClick(tab('My Learning Studio'));
    fireEvent.doubleClick(tab('Practice'));
    fireEvent.contextMenu(tab('Collaboration'));

    expect(
      screen.getByRole('menuitem', { name: 'Close other tabs' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('dismisses the tab menu on Escape', () => {
    mount('/learn');
    fireEvent.contextMenu(tab('My Learning Studio'));
    expect(screen.queryByRole('menu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('moves focus with the arrow keys without navigating', () => {
    mount('/learn');
    go('/learn/plans');
    go('/interviews');

    const active = tab('Collaboration');
    active.focus();
    fireEvent.keyDown(active, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(tab('Practice'));

    fireEvent.keyDown(tab('Practice'), { key: 'Home' });
    expect(document.activeElement).toBe(tab('My Learning Studio'));

    expect(navigateToAppUrl).not.toHaveBeenCalled();
    expect(tab('Collaboration').getAttribute('aria-selected')).toBe('true');
  });

  it('keeps only the selected tab in the page tab order', () => {
    mount('/learn');
    go('/learn/plans');

    expect(tab('My Learning Studio').getAttribute('tabindex')).toBe('-1');
    expect(tab('Practice').getAttribute('tabindex')).toBe('0');
  });

  it('reopens the strip from storage on a later mount', () => {
    const first = mount('/learn');
    go('/learn/tech/kubernetes');
    first.unmount();

    mount('/learn/tech/kubernetes');
    expect(tabNames()).toEqual(['My Learning Studio', 'Kubernetes']);
  });
});

describe('AppTabStrip category groups', () => {
  it('labels a run of tabs from the same category, and leaves pages alone', () => {
    mount('/learn');
    go('/learn/plans');
    expect(screen.queryByRole('button', { name: /tab group/ })).toBeNull();

    go(arraysUrl(0));
    // One item from a category is still just a tab.
    expect(screen.queryByRole('button', { name: /tab group/ })).toBeNull();

    go(arraysUrl(1));
    expect(arraysChip().getAttribute('aria-expanded')).toBe('true');
    expect(arraysChip().getAttribute('aria-label')).toContain('2 tabs');
  });

  it('hides the group’s tabs while it is collapsed and brings them back', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    go('/learn/plans');
    expect(tabNames()).toHaveLength(4);

    fireEvent.click(arraysChip());
    expect(tabNames()).toEqual(['My Learning Studio', 'Practice']);
    expect(arraysChip().getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(arraysChip());
    expect(tabNames()).toHaveLength(4);
  });

  it('hands the open page to a tab outside the group before collapsing it', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));

    fireEvent.click(arraysChip());
    expect(navigateToAppUrl).toHaveBeenLastCalledWith('/learn');
    expect(tabNames()).toEqual(['My Learning Studio']);
    expect(arraysChip().getAttribute('aria-expanded')).toBe('false');
  });

  it('reopens a collapsed group when the learner navigates back into it', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    fireEvent.click(arraysChip());
    expect(tabNames()).toEqual(['My Learning Studio']);

    go(arraysUrl(0));
    expect(tabNames()).toHaveLength(3);
    expect(arraysChip().getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps focus on the tab that takes over when the closed tab sat beside a collapsed group', async () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    go('/learn/plans');
    fireEvent.click(arraysChip());
    fireEvent.click(tab('My Learning Studio'));
    tab('My Learning Studio').focus();

    fireEvent.keyDown(tab('My Learning Studio'), { key: 'Delete' });
    // The neighbour inside the folded group took the page (and unfolded it),
    // but focus went to the next *visible* tab, so the two disagreed.
    await waitFor(() => {
      const selected = screen
        .getAllByRole('tab')
        .find((candidate) => candidate.getAttribute('aria-selected') === 'true');
      expect(selected).toBeDefined();
      expect(document.activeElement).toBe(selected);
    });
  });

  it('collapses and closes a group from its menu', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));

    fireEvent.contextMenu(arraysChip());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Collapse group' }));
    expect(tabNames()).toEqual(['My Learning Studio']);

    fireEvent.contextMenu(arraysChip());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close group' }));
    expect(tabNames()).toEqual(['My Learning Studio']);
    expect(screen.queryByRole('button', { name: /tab group/ })).toBeNull();
  });

  it('offers the group actions on a grouped tab’s own menu', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));

    fireEvent.contextMenu(screen.getAllByRole('tab')[1] as HTMLElement);
    expect(screen.getByRole('menuitem', { name: 'Collapse group' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Close group' })).toBeTruthy();

    fireEvent.contextMenu(tab('My Learning Studio'));
    expect(screen.queryByRole('menuitem', { name: 'Close group' })).toBeNull();
  });

  it('clusters the store so close and close-to-the-right follow the strip', () => {
    // Interleaved open: Learning → Group A → Practice → Group B. After the strip
    // clusters the group, closing A must land on B (its strip neighbour), and
    // Close to the right from Practice must leave the Arrays tabs alone.
    mount('/learn');
    go(arraysUrl(0));
    go('/learn/plans');
    go(arraysUrl(1));
    go(arraysUrl(0));

    const aKey = `workspace:item:${arrayItems[0]!.id}`;
    const aClose = document
      .querySelector(`[data-tab-key="${aKey}"]`)
      ?.querySelector<HTMLElement>('.app-tab__close');
    expect(aClose).toBeTruthy();
    fireEvent.click(aClose!);
    expect(navigateToAppUrl).toHaveBeenLastCalledWith(arraysUrl(1));

    fireEvent.contextMenu(tab('Practice'));
    expect(
      screen.getByRole('menuitem', { name: 'Close tabs to the right' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('lets arrow keys reach a collapsed group chip', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    fireEvent.click(arraysChip());

    const learning = tab('My Learning Studio');
    learning.focus();
    fireEvent.keyDown(learning, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(arraysChip());

    fireEvent.keyDown(arraysChip(), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(learning);
  });

  it('collapses a group that holds the open page when nothing sits outside it', () => {
    mount(arraysUrl(0));
    go(arraysUrl(1));
    expect(navigateToAppUrl).not.toHaveBeenCalled();

    fireEvent.click(arraysChip());
    expect(navigateToAppUrl).not.toHaveBeenCalled();
    expect(tabNames()).toEqual([]);
    expect(arraysChip().getAttribute('aria-expanded')).toBe('false');
    expect(arraysChip().getAttribute('tabindex')).toBe('0');

    // A later title write used to rebuild the strip and unfold the group again.
    act(() => {
      setTabTitle(`workspace:item:${arrayItems[1]!.id}`, 'Renamed array');
    });
    expect(arraysChip().getAttribute('aria-expanded')).toBe('false');
    expect(tabNames()).toEqual([]);

    fireEvent.click(arraysChip());
    expect(tabNames()).toHaveLength(2);
    expect(arraysChip().getAttribute('aria-expanded')).toBe('true');
    expect(arraysChip().getAttribute('tabindex')).toBe('-1');
  });

  it('keeps expanded group chips out of the page tab order', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    expect(arraysChip().getAttribute('tabindex')).toBe('-1');
  });

  it('closes a group on middle-click of its chip', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));

    fireEvent(
      arraysChip(),
      new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }),
    );
    expect(tabNames()).toEqual(['My Learning Studio']);
    expect(screen.queryByRole('button', { name: /tab group/ })).toBeNull();
  });

  it('keeps saved folds while the catalog has not loaded yet', () => {
    const first = mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    go('/learn');
    fireEvent.click(arraysChip());
    expect(appTabGroupsStore.get()).toEqual([twoItemGroup.category.id]);
    first.unmount();

    // Cold load on a route that never installs the catalog: nothing groups yet.
    resetLiveCatalogForTests();
    mount('/learn');
    expect(appTabGroupsStore.get()).toEqual([twoItemGroup.category.id]);

    act(() => setLiveCatalog(staticCatalog, 'static'));
    expect(arraysChip().getAttribute('aria-expanded')).toBe('false');
  });

  it('forgets a collapsed group once it dissolves below two tabs', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    fireEvent.click(arraysChip());
    expect(arraysChip().getAttribute('aria-expanded')).toBe('false');

    // Close a hidden member while the group is still folded — the category drops
    // below two tabs, so the stale collapse must not come back on reopen.
    act(() => {
      closeTab(`workspace:item:${arrayItems[0]!.id}`);
    });
    expect(screen.queryByRole('button', { name: /tab group/ })).toBeNull();

    go(arraysUrl(0));
    expect(arraysChip().getAttribute('aria-expanded')).toBe('true');
  });

  it('marks the group that holds the active tab', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    const group = document.querySelector(`[data-tab-group="${twoItemGroup.category.id}"]`);
    expect(group?.getAttribute('data-has-active')).toBe('true');

    go('/learn');
    expect(
      document
        .querySelector(`[data-tab-group="${twoItemGroup.category.id}"]`)
        ?.getAttribute('data-has-active'),
    ).toBe('false');
  });

  it.each([1440, 390])('keeps six mixed tabs reachable at %ipx', async (viewportWidth) => {
    const initialWidth = window.innerWidth;
    const initialScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollIntoView',
    );
    const scrolledElements: HTMLElement[] = [];
    const scrollIntoView = vi.fn(function (this: HTMLElement) {
      scrolledElements.push(this);
    });

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: viewportWidth,
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
      writable: true,
    });

    try {
      mount('/learn');
      go('/learn/plans');
      go(arraysUrl(0));
      go(arraysUrl(1));
      go('/learn/memory/recall/graphs');
      go('/interviews');
      await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

      const tabs = screen.getAllByRole('tab');
      expect(tabs).toHaveLength(6);
      expect(tabs.filter((item) => item.getAttribute('aria-selected') === 'true')).toHaveLength(1);
      expect(tabs.at(-1)?.getAttribute('aria-selected')).toBe('true');
      expect(scrollIntoView).toHaveBeenLastCalledWith({
        block: 'nearest',
        inline: 'nearest',
      });
      expect(scrolledElements.at(-1)?.getAttribute('data-active')).toBe('true');

      const scroll = document.querySelector('.app-tab-strip__scroll');
      const list = document.querySelector('.app-tab-strip__list');
      expect(scroll?.contains(list)).toBe(true);
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: initialWidth,
      });
      if (initialScrollIntoView) {
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', initialScrollIntoView);
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
      }
    }
  });

  it('keeps expanded group chips in the keyboard strip', () => {
    mount('/learn');
    go(arraysUrl(0));
    go(arraysUrl(1));
    const chip = arraysChip();
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    expect(chip.hasAttribute('data-tab-group-chip')).toBe(true);

    chip.focus();
    fireEvent.keyDown(chip, { key: 'ArrowRight' });
    expect(document.activeElement?.getAttribute('role')).toBe('tab');
  });

  it('moves focus to a neighbour after closing a tab', async () => {
    mount('/learn');
    go('/learn/plans');
    const plans = tab('Practice');
    plans.focus();
    await act(async () => {
      fireEvent.keyDown(plans, { key: 'Delete' });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    expect(tabNames()).toEqual(['My Learning Studio']);
    expect(document.activeElement).toBe(tab('My Learning Studio'));
  });

  it('focuses the first menu item when a tab menu opens', () => {
    mount('/learn');
    fireEvent.contextMenu(tab('My Learning Studio'));
    const first = screen.getByRole('menuitem', { name: 'Pin tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Close tab' }));
  });

  it('portals the tab menu onto document.body so the page cannot cover it', () => {
    const { container } = mount('/learn');
    fireEvent.contextMenu(tab('My Learning Studio'));
    const menu = screen.getByRole('menu', { name: 'My Learning Studio tab actions' });
    expect(menu.parentElement).toBe(document.body);
    expect(container.contains(menu)).toBe(false);
  });

  it('keeps the menu open when pointerdown lands on a menu item', () => {
    mount('/learn');
    fireEvent.contextMenu(tab('My Learning Studio'));
    const pin = screen.getByRole('menuitem', { name: 'Pin tab' });
    fireEvent.pointerDown(pin);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.click(pin);
    expect(tab('My Learning Studio').closest('[data-tab-key]')?.getAttribute('data-pinned')).toBe(
      'true',
    );
  });

  it('dismisses the menu on pointerdown outside it', () => {
    mount('/learn');
    fireEvent.contextMenu(tab('My Learning Studio'));
    expect(screen.queryByRole('menu')).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
