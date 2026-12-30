/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MindMapsAtlasView } from './MindMapsAtlasView';
import { MIND_MAP_ATLAS_TABS } from './mindMapAtlasData';

vi.mock('./puzzle/MindMapPuzzleBoard', () => ({
  MindMapPuzzleBoard: () => <div>Map</div>,
}));

afterEach(cleanup);

describe('MindMapsAtlasView', () => {
  it('finds examples and keeps the selected track when stepping through maps', () => {
    const onSelectMap = vi.fn();
    const view = render(<MindMapsAtlasView onSelectMap={onSelectMap} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search mind maps' }), {
      target: { value: 'Move Zeroes' },
    });
    expect(screen.getByRole('heading', { name: 'Arrays' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    const filters = within(screen.getByRole('group', { name: 'Filter by track' }));
    fireEvent.click(filters.getByRole('button', { name: /^Data Structures/ }));
    const data = MIND_MAP_ATLAS_TABS.filter((tab) => tab.groupId === 'data-structures');
    view.rerender(<MindMapsAtlasView activeMapId={data[0]!.id} onSelectMap={onSelectMap} />);
    fireEvent.click(screen.getByRole('button', { name: /^Previous:/ }));
    expect(onSelectMap).toHaveBeenCalledWith(data.at(-1)!.id);
  });

  it('reveals and hides the full board in recall mode', () => {
    render(<MindMapsAtlasView activeMapId="arrays" onSelectMap={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    expect(screen.getByText('0 of 4 revealed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal all' }));
    expect(screen.getByText('4 of 4 revealed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide all' }));
    expect(screen.getByText('0 of 4 revealed')).toBeTruthy();
  });
});
