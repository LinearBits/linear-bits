/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  closeAuthDialog,
  openAuthDialog,
  resetAuthDialogForTests,
} from '@/platform/session/authDialogStore';
import { QuickScratchDrawer } from './QuickScratchDrawer';
import { QuickScratchDrawerBody } from './preloadQuickScratch';

vi.mock('@/store/learn/quickScratchStore', () => ({
  useQuickScratchState: () => ({ open: true, problemTitle: 'Binary Search' }),
  closeQuickScratch: vi.fn(),
  toggleQuickScratch: vi.fn(),
}));
vi.mock('./useQuickScratchUrlSync', () => ({ useQuickScratchUrlSync: vi.fn() }));
vi.mock('./QuickScratchDrawerBody', () => ({
  QuickScratchDrawerBody: () => (
    <button tabIndex={0} type="button">
      Sign in to run
    </button>
  ),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterScratch: vi.fn() }),
}));
vi.mock('@/lib/utils/useFocusTrap', () => ({ useFocusTrap: vi.fn() }));
vi.mock('@/lib/utils/useBodyScrollLock', () => ({ useBodyScrollLock: vi.fn() }));

afterEach(() => resetAuthDialogForTests());

it('suspends the scratch dialog while account entry is open and restores its focus', async () => {
  render(<QuickScratchDrawer />);
  const drawer = screen.getByRole('dialog', { name: 'Quick Scratchpad' });
  const trigger = await screen.findByRole('button', { name: 'Sign in to run' });
  fireEvent.focus(trigger);

  act(() => {
    openAuthDialog({ source: 'scratch-test' });
  });
  expect(drawer.getAttribute('aria-modal')).toBeNull();
  expect(drawer.getAttribute('aria-hidden')).toBe('true');
  expect(drawer.classList.contains('invisible')).toBe(true);

  act(() => {
    closeAuthDialog({ signedIn: false });
  });
  expect(drawer.getAttribute('aria-modal')).toBe('true');
  expect(drawer.getAttribute('aria-hidden')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('renders the drawer body immediately without the loading fallback once preloaded', async () => {
  await QuickScratchDrawerBody.preload();
  render(<QuickScratchDrawer />);
  expect(screen.queryByText('Opening your scratch pad…')).toBeNull();
  expect(screen.getByRole('button', { name: 'Sign in to run' })).toBeTruthy();
});
