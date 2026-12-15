/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useSeoRoute', () => ({ useSeoRoute: vi.fn() }));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));
vi.mock('./prefetchMemoryAlphabetContent', () => ({
  prefetchMemoryAlphabetContent: () =>
    Promise.resolve({
      MemoryAlphabetContent: () => <div data-testid="memory-alphabet-studio" />,
    }),
}));

import { MemoryAlphabetPage } from './MemoryAlphabetPage';

describe('MemoryAlphabetPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/memory-alphabet');
  });

  it('mounts the studio, also on the retired #classic-board hash', async () => {
    const { unmount } = render(<MemoryAlphabetPage />);
    expect(await screen.findByTestId('memory-alphabet-studio')).toBeTruthy();
    unmount();

    // The old split board never loaded or saved the account's alphabet.
    window.history.replaceState(null, '', '/learn/memory-alphabet#classic-board');
    render(<MemoryAlphabetPage />);
    expect(await screen.findByTestId('memory-alphabet-studio')).toBeTruthy();
  });
});
