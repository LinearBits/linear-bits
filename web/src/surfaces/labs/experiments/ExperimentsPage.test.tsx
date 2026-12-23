/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { DATA_STRUCTURE_MEMORY_HUB_SPECS } from '@/content/dataStructureMemoryHubSpecs';

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => ({ goHome: vi.fn(), openProblem: vi.fn() }),
  useWorkspaceNavigation: () => ({ goHome: vi.fn(), openProblem: vi.fn() }),
}));
vi.mock('./tokenizers/TokenizerLabPage', () => ({
  TokenizerLabPage: ({ onBack }: { onBack: () => void }) => (
    <button tabIndex={0} type="button" onClick={onBack}>
      Tokenizer lab
    </button>
  ),
}));
vi.mock('./algorithms/AlgorithmMotionPage', () => ({
  AlgorithmMotionPage: ({ onBack }: { onBack: () => void }) => (
    <button tabIndex={0} type="button" onClick={onBack}>
      Algorithm lab
    </button>
  ),
}));
vi.mock('./design/DesignProblemsPage', () => ({
  DesignProblemsPage: () => <div>Design lab</div>,
}));
vi.mock('./hub/ExperimentHubPage', () => ({
  ExperimentHubPage: () => <div>Experiment hub</div>,
}));
vi.mock('./topology/TopologyAnatomyPage', () => ({
  TopologyAnatomyPage: () => <div>Topology lab</div>,
}));
vi.mock('./topological-sort/TopologicalSortPage', () => ({
  TopologicalSortPage: () => <div>Topological sort lab</div>,
}));
vi.mock('./memorize-array/MemorizeArrayPage', () => ({
  MemorizeArrayPage: () => <div>Memorize Array lab</div>,
}));
vi.mock('./memory-hub/MemoryHubPage', () => ({
  MemoryHubPage: () => <div>Memory Hub lab</div>,
}));
vi.mock('./data-structure-memory/DataStructureMemoryHubPage', () => ({
  DataStructureMemoryHubPage: ({ hubId }: { hubId: string }) => (
    <div data-testid="data-structure-memory-route">{hubId}</div>
  ),
}));
vi.mock('./memorize-dp/MemorizeDpPage', () => ({
  MemorizeDpPage: () => <div>Memorize DP lab</div>,
}));
vi.mock('./dp-mind-map/DpMindMapPage', () => ({
  DpMindMapPage: () => <div>DP Mind Map lab</div>,
}));
vi.mock('./chess-puzzle/ChessPuzzlePage', () => ({
  ChessPuzzlePage: () => <div>Chess tactics lab</div>,
}));
vi.mock('./pattern-previews/PatternPreviewsPage', () => ({
  PatternPreviewsPage: () => <div>Pattern previews lab</div>,
}));

import { ExperimentsPage } from './ExperimentsPage';

describe('ExperimentsPage routing', () => {
  it('tracks browser history and returns nested experiments to the hub', async () => {
    window.history.replaceState({}, '', '/experiments/algorithms');
    render(<ExperimentsPage />);
    expect(await screen.findByText('Algorithm lab')).toBeTruthy();

    act(() => {
      window.history.pushState({}, '', '/experiments/design');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(await screen.findByText('Design lab')).toBeTruthy();

    act(() => {
      window.history.pushState({}, '', '/experiments/algorithms');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    fireEvent.click(screen.getByText('Algorithm lab'));
    expect(screen.getByText('Experiment hub')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments');
  });

  it('opens Memorize Array from the shared sidebar and keeps it active on inner routes', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Memorize Array' }));
    expect(await screen.findByText('Memorize Array lab')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/memorize-array');
    expect(
      screen.getByRole('button', { name: 'Memorize Array' }).getAttribute('aria-current'),
    ).toBe('page');

    act(() => {
      window.history.pushState({}, '', '/experiments/memorize-array/story');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('Memorize Array lab')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Memorize Array' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('opens Memorize DP from the shared sidebar and keeps it active on inner routes', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Memorize DP' }));
    expect(await screen.findByText('Memorize DP lab')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/memorize-dp');
    expect(screen.getByRole('button', { name: 'Memorize DP' }).getAttribute('aria-current')).toBe(
      'page',
    );

    act(() => {
      window.history.pushState({}, '', '/experiments/memorize-dp/card/coin-change');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('Memorize DP lab')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Memorize DP' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('treats an inherited object key in the path as an unknown lab, not an alias', () => {
    window.history.replaceState({}, '', '/experiments/constructor');
    render(<ExperimentsPage />);

    expect(window.location.pathname).toBe('/experiments/constructor');
  });

  it('opens the DP Mind Map from its own Experiment sidebar link', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'DP Mind Map' }));
    expect(await screen.findByText('DP Mind Map lab')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/dp-mind-map');
    expect(screen.getByRole('button', { name: 'DP Mind Map' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('opens the standalone Memory Hub from its Experiment sidebar link', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Memory Hub' }));
    expect(await screen.findByText('Memory Hub lab')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/memory-hub');
    expect(screen.getByRole('button', { name: 'Memory Hub' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('routes every standalone data-structure hub from its Experiment sidebar link', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    for (const spec of DATA_STRUCTURE_MEMORY_HUB_SPECS) {
      fireEvent.click(screen.getByRole('button', { name: spec.title }));
      expect((await screen.findByTestId('data-structure-memory-route')).textContent).toBe(spec.id);
      expect(window.location.pathname).toBe(spec.route);
      expect(screen.getByRole('button', { name: spec.title }).getAttribute('aria-current')).toBe(
        'page',
      );
    }
  });

  it('opens Chess Tactics from the shared sidebar and keeps the canvas active on inner routes', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Chess Tactics' }));
    expect(await screen.findByText('Chess tactics lab')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/chess-puzzle');
    expect(screen.getByRole('button', { name: 'Chess Tactics' }).getAttribute('aria-current')).toBe(
      'page',
    );

    act(() => {
      window.history.pushState({}, '', '/experiments/chess-puzzle/study/back-rank-bolt');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('Chess tactics lab')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Chess Tactics' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('opens Pattern Previews from the shared sidebar and keeps it active on inner routes', async () => {
    window.history.replaceState({}, '', '/experiments');
    render(<ExperimentsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Pattern Previews' }));
    expect(await screen.findByText('Pattern previews lab')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/pattern-previews');
    expect(
      screen.getByRole('button', { name: 'Pattern Previews' }).getAttribute('aria-current'),
    ).toBe('page');

    act(() => {
      window.history.pushState({}, '', '/experiments/pattern-previews/nested-echo');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('Pattern previews lab')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Pattern Previews' }).getAttribute('aria-current'),
    ).toBe('page');
  });
});
