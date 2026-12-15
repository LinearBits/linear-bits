/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StoryPanel } from './StoryPanel';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderWithPoints(points: string[]) {
  const stories = points.map((estimate, i) => ({
    id: `s${i}`,
    title: `Story ${i}`,
    estimate,
    done: true,
  }));
  return render(
    <StoryPanel
      stories={stories}
      activeStoryId={null}
      isHost
      progress={{ done: stories.length, total: stories.length }}
      onAdd={vi.fn()}
      onAddMany={vi.fn()}
      onRemove={vi.fn()}
      onRename={vi.fn()}
      onSelect={vi.fn()}
      onClearEstimate={vi.fn()}
      onExport={() => true}
      onExportCsv={() => true}
      onDownloadCsv={vi.fn()}
      draftState={{ draft: '', editingId: null, editText: '' }}
      onDraftStateChange={vi.fn()}
    />,
  );
}

describe('StoryPanel sprint capacity', () => {
  it('reports an over-committed sprint instead of capping it at 100%', () => {
    localStorage.setItem('poker_sprint_capacity', '30');
    const { container } = renderWithPoints(['21', '13', '8', '3']);
    expect(screen.getByTitle('Click to change target sprint capacity').textContent).toBe(
      '45 / 30 pts (150%)',
    );
    expect(container.querySelector('.bg-rose-500')).not.toBeNull();
  });
});
