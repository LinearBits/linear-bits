/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IdeaBoardLibrary } from './IdeaBoardLibrary';

vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({
    items: [{ id: 'two-sum', kind: 'problem', title: 'Two Sum', tags: ['arrays'] }],
  }),
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ session: { kind: 'collab' } }),
}));
vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: null, synced: false, mode: 'local' }),
}));
vi.mock('./IdeaAppEntityResults', () => ({ IdeaAppEntityResults: () => null }));

afterEach(cleanup);

describe('IdeaBoardLibrary', () => {
  it('imports the whole problem layout from one row without a single-card drag', async () => {
    const onChoose = vi.fn();
    const onImportProblem = vi.fn().mockResolvedValue(true);
    const { container } = render(
      <IdeaBoardLibrary
        initialTab="problem"
        onChoose={onChoose}
        onImportProblem={onImportProblem}
        onRemoveProblem={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Import Two Sum with all study cards' })),
    );
    expect(onImportProblem).toHaveBeenCalledWith('two-sum');
    expect(onChoose).not.toHaveBeenCalled();
    expect(container.querySelector('.idea-board__drawer-item')?.hasAttribute('draggable')).toBe(
      false,
    );
  });

  it('removes an imported problem as one set', () => {
    const onRemoveProblem = vi.fn();
    render(
      <IdeaBoardLibrary
        initialTab="problem"
        onChoose={vi.fn()}
        onImportProblem={vi.fn()}
        onRemoveProblem={onRemoveProblem}
        importedProblemIds={['two-sum']}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove Two Sum study cards' }));
    expect(onRemoveProblem).toHaveBeenCalledWith('two-sum');
  });

  it('closes on Escape typed in its search box', () => {
    const onClose = vi.fn();
    render(
      <IdeaBoardLibrary
        initialTab="problem"
        onChoose={vi.fn()}
        onImportProblem={vi.fn()}
        onRemoveProblem={vi.fn()}
        onClose={onClose}
      />,
    );
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is browse-only, with a reason, without edit access', () => {
    const onChoose = vi.fn();
    render(
      <IdeaBoardLibrary
        initialTab="problem"
        canEdit={false}
        onChoose={onChoose}
        onImportProblem={vi.fn()}
        onRemoveProblem={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('note').textContent).toMatch(/^Needs edit access/);
    const item = screen.getByRole('button', {
      name: 'Import Two Sum with all study cards',
    }) as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    fireEvent.click(item);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('browses and chooses interactive simulators from the Simulators tab', () => {
    const onChoose = vi.fn();
    render(
      <IdeaBoardLibrary
        initialTab="simulator"
        onChoose={onChoose}
        onImportProblem={vi.fn()}
        onRemoveProblem={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Search the simulator stack' }), {
      target: { value: 'Mahalanobis' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /2\. Mahalanobis Distance \(Multivariate\)/i }),
    );
    expect(onChoose).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'simulator',
        referenceId: 'mahalanobis-distance',
        meta: { simulatorId: 'mahalanobis-distance' },
      }),
    );
  });
});
