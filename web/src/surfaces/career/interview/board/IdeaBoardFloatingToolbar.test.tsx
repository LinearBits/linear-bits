/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IdeaBoardFloatingToolbar,
  type IdeaBoardFloatingToolbarProps,
} from './IdeaBoardFloatingToolbar';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function dock(overrides: Partial<IdeaBoardFloatingToolbarProps> = {}) {
  const props: IdeaBoardFloatingToolbarProps = {
    canEdit: true,
    interactionMode: 'select',
    onInteractionModeChange: vi.fn(),
    pendingSource: null,
    onImportProblem: vi.fn(),
    onOrganize: vi.fn(),
    onAutoLayout: vi.fn(),
    onSpread: vi.fn(),
    onToggleComponents: vi.fn(),
    hasContent: true,
    ...overrides,
  };
  render(<IdeaBoardFloatingToolbar {...props} />);
  return props;
}

describe('left canvas dock', () => {
  it('shows canvas modes and one whole-problem import instead of separate empty cards', () => {
    const props = dock();
    expect(
      within(screen.getByRole('group', { name: 'Canvas mode' }))
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Canvas mode']);
    fireEvent.click(screen.getByRole('button', { name: 'Canvas mode' }));
    const modes = screen.getByRole('menu', { name: 'Canvas modes' });
    expect(within(modes).getAllByRole('menuitemcheckbox')).toHaveLength(6);
    fireEvent.click(within(modes).getByRole('menuitemcheckbox', { name: 'Lasso select mode' }));
    expect(props.onInteractionModeChange).toHaveBeenCalledWith('lasso');
    fireEvent.click(screen.getByRole('button', { name: 'Import problem' }));
    expect(props.onImportProblem).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Code card' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Problem' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Business cards' })).toBeNull();
  });

  it('keeps component search and arranging accessible', () => {
    const props = dock();
    fireEvent.click(screen.getByRole('button', { name: 'Search components' }));
    expect(props.onToggleComponents).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Arrange board' }));
    const menu = screen.getByRole('menu', { name: 'Arrange board' });
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Auto-layout left to right',
      'Auto-layout top to bottom',
      'Spread overlapping cards',
      'Tidy into sections',
    ]);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Spread overlapping cards' }));
    expect(props.onSpread).toHaveBeenCalledOnce();
  });

  it('collapses to essential controls and remembers the choice', () => {
    dock();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse tool rail' }));
    expect(screen.getByRole('button', { name: 'Canvas mode' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Import problem' })).toBeTruthy();
    cleanup();
    dock();
    expect(screen.getByRole('button', { name: 'Expand tool rail' })).toBeTruthy();
  });

  it('disables importing on view-only boards', () => {
    const props = dock({ canEdit: false });
    const importButton = screen.getByRole('button', {
      name: 'Import problem',
    }) as HTMLButtonElement;
    expect(importButton.disabled).toBe(true);
    fireEvent.click(importButton);
    expect(props.onImportProblem).not.toHaveBeenCalled();
  });

  it('lets a connecting room search while imports stay off', () => {
    const props = dock({ canEdit: false, canBrowse: true });
    const search = screen.getByRole('button', { name: 'Search components' }) as HTMLButtonElement;
    const importButton = screen.getByRole('button', {
      name: 'Import problem',
    }) as HTMLButtonElement;
    expect(search.disabled).toBe(false);
    expect(importButton.disabled).toBe(true);
    fireEvent.click(search);
    expect(props.onToggleComponents).toHaveBeenCalledOnce();
  });
});
