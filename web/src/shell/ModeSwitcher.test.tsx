/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ModeSwitcher } from './ModeSwitcher';

afterEach(cleanup);

describe('ModeSwitcher', () => {
  it('opens on click and only offers enabled workspaces', async () => {
    const onSelect = vi.fn();
    render(<ModeSwitcher mode="learn" showJobs onSelect={onSelect} />);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Switch mode, current: LinearBits Learn' }));
    const jobs = await screen.findByRole('menuitem', { name: /Linear Jobs/ });
    expect(screen.queryByRole('menuitem', { name: /LinearBits Admin/ })).toBeNull();
    fireEvent.click(jobs);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('jobs');
  });

  it('opens from the keyboard and restores focus on Escape', async () => {
    render(<ModeSwitcher mode="learn" onSelect={vi.fn()} />);
    const label = 'Switch mode, current: LinearBits Learn';
    screen.getByRole('button', { name: label }).focus();
    fireEvent.keyDown(screen.getByRole('button', { name: label }), { key: 'ArrowDown' });
    const item = await screen.findByRole('menuitem', { name: /LinearBits/ });
    item.focus();
    fireEvent.keyDown(item, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: label }));
    });
  });
});
