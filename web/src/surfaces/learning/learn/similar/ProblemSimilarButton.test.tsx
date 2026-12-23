/** @vitest-environment happy-dom */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Item } from '@/content/types';
import type { SimilarProblem } from '@/content/similarProblems';
import { registerProblemSimilarDialog } from '@/lib/memory/memoryRoomHost';
import { ProblemSimilarButton } from './ProblemSimilarButton';

const similar = vi.hoisted(() => ({
  list: [] as SimilarProblem[],
  items: [] as Item[],
  kin: true,
  ensureIndex: vi.fn(() => Promise.resolve()),
}));

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});

vi.mock('@/content/similarProblems', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/similarProblems')>()),
  useSimilarProblems: () => similar.list,
  ensureSimilarProblemsIndex: () => similar.ensureIndex(),
  hasGeneratedSimilarKin: () => similar.kin,
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: { items: similar.items },
  }),
}));

// Routing registers the real dialog; the test registers a stub the same way.
const loadStub = () =>
  Promise.resolve({
    default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
      open ? (
        <div role="dialog" aria-label="Similar stub">
          <button tabIndex={0} type="button" onClick={onClose}>
            Close similar stub
          </button>
        </div>
      ) : null,
  });
beforeEach(() => {
  registerProblemSimilarDialog(loadStub);
});

const source = {
  id: 'two-sum',
  pluginId: 'two-sum',
  kind: 'problem',
  title: 'Two Sum',
  tags: ['array'],
  difficulty: 'Easy',
  status: 'todo',
  prereqs: [],
  courseId: 'algorithms',
  topicId: 'arrays',
} as unknown as Item;

describe('ProblemSimilarButton', () => {
  afterEach(() => {
    cleanup();
    similar.list = [];
    similar.items = [];
    similar.kin = true;
    flagsOff.clear();
    window.history.replaceState(null, '', '/');
  });

  it('offers similar problems only while the flag is on', () => {
    const on = render(<ProblemSimilarButton item={source} />);
    expect(screen.getByTestId('problem-similar-trigger')).toBeTruthy();
    on.unmount();

    flagsOff.add('similar_problems');
    window.history.replaceState(null, '', '/?similar=two-sum');
    const { container } = render(<ProblemSimilarButton item={source} />);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves the similarity index alone until the trigger is hovered or opened', () => {
    similar.ensureIndex.mockClear();
    render(<ProblemSimilarButton item={source} />);
    expect(screen.getByTestId('problem-similar-trigger')).toBeTruthy();
    expect(similar.ensureIndex).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.pointerEnter(screen.getByTestId('problem-similar-trigger'));
    expect(similar.ensureIndex).toHaveBeenCalledTimes(1);
  });

  it('shows the trigger when a similar problem exists', () => {
    render(<ProblemSimilarButton item={source} />);
    expect(screen.getByRole('button', { name: 'Similar problems to Two Sum' })).toBeTruthy();
  });

  it('hides the trigger, and a dialog opened from the URL, when nothing is similar', () => {
    similar.kin = false;
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&similar=two-sum');
    const { container } = render(<ProblemSimilarButton item={source} />);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByTestId('dialog-chunk-fallback')).toBeNull();
    expect(similar.ensureIndex).not.toHaveBeenCalled();
  });

  it('shows the trigger for a neighbour found by a specific shared method', () => {
    similar.kin = false;
    const tagged = { ...source, tags: ['graph', 'dijkstra'] } as Item;
    similar.items = [
      {
        ...tagged,
        id: 'shortest-path',
        pluginId: 'shortest-path',
        title: 'Shortest Path',
      } as Item,
    ];
    render(<ProblemSimilarButton item={tagged} />);
    expect(screen.getByTestId('problem-similar-trigger')).toBeTruthy();
  });

  it('does not show the trigger for generic shared topic tags', () => {
    similar.kin = false;
    const tagged = { ...source, tags: ['array', 'hash-map'] } as Item;
    similar.items = [
      { ...tagged, id: 'contains-duplicate', pluginId: 'contains-duplicate' } as Item,
    ];
    const { container } = render(<ProblemSimilarButton item={tagged} />);
    expect(container.innerHTML).toBe('');
  });

  it('shows a non-modal chunk fallback while loading so the dialog shell mounts once', async () => {
    // A fresh module: an earlier hover already loaded the shared chunk.
    vi.resetModules();
    const host = await import('@/lib/memory/memoryRoomHost');
    host.registerProblemSimilarDialog(loadStub);
    const { ProblemSimilarButton } = await import('./ProblemSimilarButton');
    let resolveIndex!: () => void;
    similar.ensureIndex.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveIndex = resolve;
        }),
    );
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&similar=two-sum');
    render(<ProblemSimilarButton item={source} />);

    expect(screen.getByTestId('dialog-chunk-fallback').textContent).toContain(
      'Finding similar problems…',
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    resolveIndex();
    await screen.findByRole('dialog', { name: 'Similar stub' });
    expect(screen.queryByTestId('dialog-chunk-fallback')).toBeNull();
  });

  it('keeps the open dialog in the URL so a refresh reopens it', async () => {
    similar.list = [
      {
        itemId: 'three-sum',
        title: '3Sum',
        relation: 'pattern',
        relationLabel: 'Same pattern',
      },
    ];
    window.history.replaceState(null, '', '/learn/studio?item=two-sum');
    const view = render(<ProblemSimilarButton item={source} />);
    fireEvent.click(screen.getByTestId('problem-similar-trigger'));
    expect(new URLSearchParams(location.search).get('similar')).toBe('two-sum');
    await screen.findByRole('dialog', { name: 'Similar stub' });

    view.unmount();
    render(<ProblemSimilarButton item={source} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Close similar stub' }));
    expect(screen.queryByRole('dialog', { name: 'Similar stub' })).toBeNull();
    expect(location.search).toBe('?item=two-sum');
  });
});
