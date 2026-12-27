/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GamesLocaleProvider } from '../locale';
import { ToolsGallery } from './ToolsGallery';

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

describe('ToolsGallery', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('links the session tools to their pages and opens the room tool picked', () => {
    const onOpen = vi.fn();
    render(
      <MemoryRouter>
        <GamesLocaleProvider>
          <ToolsGallery onOpen={onOpen} />
        </GamesLocaleProvider>
      </MemoryRouter>,
    );

    const list = within(screen.getByRole('list', { name: 'Tools' }));
    const poker = list.getByRole('link', { name: /Planning Poker/ });
    expect(poker.getAttribute('href')).toBe('/interview?tool=poker');
    const retro = list.getByRole('link', { name: /Retro Board/ });
    expect(retro.getAttribute('href')).toBe('/interview?tool=retro');
    const cards = list.getAllByRole('button');
    expect(cards.map((card) => card.textContent)).toEqual([
      expect.stringContaining('Shared Timer'),
    ]);

    fireEvent.click(cards[0]!);
    expect(onOpen).toHaveBeenCalledWith('shared-timer');
  });
});
