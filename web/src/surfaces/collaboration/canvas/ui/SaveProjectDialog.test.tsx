/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ProjectState } from '@/store/project-state';
import { SaveProjectDialog } from './SaveProjectDialog';

const downloadProjectState = vi.hoisted(() => vi.fn());
vi.mock('@/store/project-state', () => ({ downloadProjectState }));

const state = { version: 1, share: {}, nodes: [], edges: [] } as unknown as ProjectState;

const getState = vi.fn(() => state);

function openDialog() {
  render(<SaveProjectDialog getState={getState} />);
  const trigger = screen.getByRole('button', { name: 'Export project as JSON file' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, dialog: screen.getByRole('dialog', { name: 'Export project' }) };
}

describe('SaveProjectDialog', () => {
  afterEach(cleanup);

  it('declares modal semantics on the panel, not the click-to-close backdrop', () => {
    const { dialog } = openDialog();

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.classList.contains('project-dialog')).toBe(true);
    expect(dialog.parentElement?.getAttribute('role')).toBeNull();
  });

  it('opens with the filename field focused', () => {
    const { dialog } = openDialog();

    expect(document.activeElement).toBe(within(dialog).getByLabelText('Filename'));
  });

  it('keeps Tab inside the dialog in both directions', () => {
    const { dialog } = openDialog();
    const close = within(dialog).getByRole('button', { name: 'Close export project dialog' });
    const download = within(dialog).getByRole('button', { name: 'Download JSON' });

    download.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(download);
  });

  it('closes on Escape and hands focus back to the trigger', () => {
    const { trigger } = openDialog();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('still exports the typed filename', () => {
    const { dialog } = openDialog();
    fireEvent.change(within(dialog).getByLabelText('Filename'), { target: { value: 'my-canvas' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download JSON' }));

    expect(downloadProjectState).toHaveBeenCalledWith(state, 'my-canvas.json');
  });

  it('builds the export only when Download is clicked', () => {
    getState.mockClear();
    const { dialog } = openDialog();
    expect(getState).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Download JSON' }));

    expect(getState).toHaveBeenCalledTimes(1);
  });

  it('renders nothing without a project to export', () => {
    const { container } = render(<SaveProjectDialog getState={undefined} />);
    expect(container.innerHTML).toBe('');
  });
});
