/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { EditorialPanelBody } from './EditorialPanelBody';
import { authoredEditorialIds, editorialFor } from './problemEditorials';

const mocks = vi.hoisted(() => ({ useCanvasStatic: vi.fn() }));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return { ...actual, useCanvasStatic: mocks.useCanvasStatic };
});

function renderPanel(item: { id: string; pluginId?: string }) {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      kind: 'problem',
      title: 'Editorial probe',
      difficulty: 'Medium',
      status: 'todo',
      prereqs: [],
      tags: [],
      courseId: 'alg',
      topicId: 'arrays',
      ...item,
    },
  });
  render(<EditorialPanelBody />);
}

afterEach(cleanup);

describe('problemEditorials', () => {
  it('covers a meaningful set of problems across different patterns', () => {
    expect(authoredEditorialIds().length).toBeGreaterThanOrEqual(15);
  });

  it('carries the full spine on every authored entry', () => {
    for (const id of authoredEditorialIds()) {
      const editorial = editorialFor(id)!;
      expect(editorial.intuition.length).toBeGreaterThan(60);
      expect(editorial.insight.length).toBeGreaterThan(60);
      for (const approach of [editorial.bruteForce, editorial.optimal]) {
        expect(approach.title.length).toBeGreaterThan(3);
        expect(approach.body.length).toBeGreaterThan(60);
        expect(approach.time).toMatch(/O\(/);
        expect(approach.space).toMatch(/O\(/);
      }
      expect(editorial.pitfalls.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('is not fooled by an id that collides with an Object prototype member', () => {
    expect(editorialFor('constructor')).toBeNull();
    expect(editorialFor('toString')).toBeNull();
  });
});

describe('EditorialPanelBody', () => {
  it('renders the full spine for an authored problem', () => {
    const editorial = editorialFor('two-sum-sorted')!;
    renderPanel({ id: 'two-sum-sorted', pluginId: 'two-sum-sorted' });

    expect(screen.getByText('Intuition')).toBeTruthy();
    expect(screen.getByText('The key insight')).toBeTruthy();
    expect(screen.getByText('Pitfalls')).toBeTruthy();
    expect(screen.getByText(editorial.bruteForce.title)).toBeTruthy();
    expect(screen.getByText(editorial.optimal.title)).toBeTruthy();
    expect(screen.getByText(`Time ${editorial.bruteForce.time}`)).toBeTruthy();
    expect(screen.getByText(`Time ${editorial.optimal.time}`)).toBeTruthy();
    expect(screen.getByText(editorial.pitfalls[0]!)).toBeTruthy();
  });

  it('still finds the editorial when the catalog renames the item id', () => {
    // An API-served catalog can key the same plugin under a different item id.
    renderPanel({ id: 'db-42', pluginId: 'two-sum-sorted' });

    expect(screen.getByText(editorialFor('two-sum-sorted')!.optimal.title)).toBeTruthy();
  });

  it('shows an honest empty state, and still calibrates difficulty, when none is authored', () => {
    renderPanel({ id: 'imp-58-climbing-stairs', pluginId: 'imp-58-climbing-stairs' });

    expect(screen.getByText('No editorial yet')).toBeTruthy();
    expect(screen.queryByText('Intuition')).toBeNull();
    expect(screen.getByText(/Rated by the source|Estimated here/)).toBeTruthy();
  });

  it('marks a source-supplied difficulty as such and shows no derivation', () => {
    renderPanel({ id: 'two-sum-sorted', pluginId: 'imp-58-climbing-stairs' });

    // The strip says what it rates, not just the bare level.
    expect(screen.getByText('Source difficulty')).toBeTruthy();
    expect(screen.getByText(/Rated by the source/)).toBeTruthy();
    expect(document.querySelector('.editorial-panel__drivers')).toBeNull();
  });

  it('lists the signals behind an estimated difficulty', () => {
    renderPanel({
      id: 'prep-arrays-next-permutation',
      pluginId: 'prep-arrays-next-permutation',
    });

    expect(screen.getByText('Estimated difficulty')).toBeTruthy();
    expect(screen.getByText(/Estimated here/)).toBeTruthy();
    expect(document.querySelectorAll('.editorial-panel__drivers li').length).toBeGreaterThan(0);
  });

  it('renders nothing for the calibration strip when the problem is not in the corpus', () => {
    renderPanel({ id: 'not-a-real-problem' });

    expect(document.querySelector('.editorial-panel__calibration')).toBeNull();
    expect(screen.getByText('No editorial yet')).toBeTruthy();
  });
});
