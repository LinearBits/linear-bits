// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearGalleryPagerSession,
  readGalleryPagerSession,
  recordGalleryPagerSession,
  type GalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { publishPlanScope, resetPlanRunningForTests } from '@/store/study/planRunSignal';
import { PracticeSetNavigator } from './PracticeSetNavigator';

const enterPlans = vi.hoisted(() => vi.fn());
const navigateToAppUrl = vi.hoisted(() => vi.fn());
const locked = vi.hoisted(() => new Set<string>());

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterPlans, navigateToAppUrl }),
}));
vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      getItem: (id: string) => ({ id, title: id.toUpperCase(), difficulty: 'Medium' }),
    },
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) =>
    locked.has(id) ? { locked: true, reason: 'sign-in' } : { locked: false },
}));

const IDS = ['a', 'b', 'c', 'd'];

function session(): GalleryPagerSession {
  return readGalleryPagerSession()!;
}

function renderNavigator(activeItemId = 'b') {
  const anchor = document.createElement('button');
  document.body.append(anchor);
  const onOpen = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <PracticeSetNavigator
      session={session()}
      activeItemId={activeItemId}
      onOpen={onOpen}
      onClose={onClose}
    />,
  );
  return { ...view, onOpen, onClose, anchor };
}

describe('PracticeSetNavigator', () => {
  beforeEach(() => {
    locked.clear();
    enterPlans.mockReset();
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: IDS,
      filterDescription: 'Graphs week',
    });
    act(() =>
      publishPlanScope({
        planId: 'plan-1',
        title: 'Graphs week',
        itemIds: IDS,
        completed: new Set(['a', 'c']),
        running: false,
        runnerIndex: 0,
      }),
    );
  });

  afterEach(() => {
    cleanup();
    clearGalleryPagerSession();
    act(() => resetPlanRunningForTests());
    document.body.innerHTML = '';
  });

  it('lists the whole set with progress and lands focus on the open problem', () => {
    renderNavigator('b');
    expect(screen.getByRole('dialog', { name: 'Graphs week' })).toBeTruthy();
    expect(screen.getByText('2/4 done')).toBeTruthy();
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
      '1. A, done',
      '2. B, open now',
      '3. C, done',
      '4. D',
    ]);
    expect(document.activeElement).toBe(items[1]);
  });

  it('returns an unsaved collection to its source sheet', () => {
    const scope = '/learn/plans?practiceSet=google';
    recordGalleryPagerSession({
      source: 'practice',
      itemIds: IDS,
      filterDescription: 'Google',
      scope,
    });
    const { onClose } = renderNavigator();
    expect(screen.getByRole('dialog', { name: 'Google' }).getAttribute('aria-modal')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Shuffle' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to collection' }));
    expect(onClose).toHaveBeenCalledWith({ restoreFocus: false });
    expect(navigateToAppUrl).toHaveBeenCalledWith(scope);
  });

  it('jumps to the next problem still to do, past done and locked ones', () => {
    locked.add('d');
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: [...IDS, 'e'],
      filterDescription: 'Graphs week',
    });
    const { onOpen } = renderNavigator('b');
    fireEvent.click(screen.getByRole('button', { name: /Next to do/ }));
    expect(onOpen).toHaveBeenCalledWith('e');
  });

  it('turns "Skip done" and shuffle on for the session', () => {
    renderNavigator('b');
    fireEvent.click(screen.getByRole('button', { name: 'Skip done' }));
    expect(session().todoOnly).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
    expect(session().shuffled).toBe(true);
    expect([...session().itemIds].sort()).toEqual(IDS);
  });

  it('moves with ↑/↓ and closes on Escape, returning focus', () => {
    const { onClose } = renderNavigator('b');
    const items = screen.getAllByRole('menuitem');
    fireEvent.keyDown(items[1]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(items[2]!, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0]!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledWith({ restoreFocus: true });
  });

  it('opens a picked row and leaves the set on request', () => {
    const { onOpen, onClose } = renderNavigator('b');
    fireEvent.click(screen.getByRole('menuitem', { name: '4. D' }));
    expect(onOpen).toHaveBeenCalledWith('d');
    fireEvent.click(screen.getByRole('button', { name: /Leave set/ }));
    expect(readGalleryPagerSession()).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });

  it('heads back to the plan', () => {
    renderNavigator('b');
    fireEvent.click(screen.getByRole('button', { name: 'Back to plan' }));
    expect(enterPlans).toHaveBeenCalledTimes(1);
  });

  it('hides plan-only controls when the set’s plan is not loaded', () => {
    act(() => resetPlanRunningForTests());
    renderNavigator('b');
    expect(screen.getByText('4 problems')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Skip done' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: /Next to do/ })).toBeNull();
  });

  it('lets "Skip done" be turned off before the plan loads, and holds the order', () => {
    act(() => resetPlanRunningForTests());
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: IDS,
      filterDescription: 'Graphs week',
      todoOnly: true,
    });
    renderNavigator('b');
    const skip = screen.getByRole('button', { name: 'Skip done' });
    expect(skip).toHaveProperty('disabled', false);
    fireEvent.click(skip);
    expect(session().todoOnly).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Shuffle' })).toHaveProperty('disabled', true);
  });

  it('keeps ← / → inside the panel', () => {
    renderNavigator('b');
    expect(screen.getByTestId('practice-set-navigator').hasAttribute('data-pager-keys-off')).toBe(
      true,
    );
  });
});
