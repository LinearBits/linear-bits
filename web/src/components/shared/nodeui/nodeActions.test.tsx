/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PanelHeaderMenu } from './nodeActions';

describe('PanelHeaderMenu', () => {
  it('renders menu items and triggers callbacks upon selection', () => {
    const handleEdit = vi.fn();
    const handleDelete = vi.fn();

    render(
      <PanelHeaderMenu
        title="Test Actions"
        items={[
          { label: 'Edit Node', onClick: handleEdit },
          { label: 'Delete Node', danger: true, onClick: handleDelete },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Test Actions' });
    fireEvent.click(trigger);

    const editBtn = screen.getByRole('menuitem', { name: 'Edit Node' });
    const deleteBtn = screen.getByRole('menuitem', { name: 'Delete Node' });
    expect(editBtn).toBeTruthy();
    expect(deleteBtn).toBeTruthy();

    fireEvent.click(editBtn);
    expect(handleEdit).toHaveBeenCalledTimes(1);
  });

  it('moves focus into the portalled menu and hands it back on Escape', async () => {
    render(
      <PanelHeaderMenu title="Test Actions" items={[{ label: 'Edit Node', onClick: vi.fn() }]} />,
    );
    const trigger = screen.getByRole('button', { name: 'Test Actions' });
    trigger.focus();
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Edit Node' })),
    );
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('respects confirmPrompt on destructive actions', async () => {
    const handleDelete = vi.fn();
    const originalConfirm = window.confirm;
    const confirmMock = vi.fn();
    window.confirm = confirmMock;

    render(
      <PanelHeaderMenu
        title="Test Actions"
        items={[
          {
            label: 'Delete Node',
            danger: true,
            confirmPrompt: 'Are you sure you want to delete?',
            onClick: handleDelete,
          },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Test Actions' });
    fireEvent.click(trigger);

    // Cancel deletion
    confirmMock.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Node' }));
    await waitFor(() =>
      expect(confirmMock).toHaveBeenCalledWith('Are you sure you want to delete?'),
    );
    expect(handleDelete).not.toHaveBeenCalled();

    // Confirm deletion (re-open menu since picking an item closes it)
    fireEvent.click(trigger);
    confirmMock.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete Node' }));
    await waitFor(() => expect(handleDelete).toHaveBeenCalledTimes(1));

    window.confirm = originalConfirm;
  });
});
