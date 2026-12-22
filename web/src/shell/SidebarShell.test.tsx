/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MobileDrawer, SidebarTabBar } from './SidebarShell';

afterEach(cleanup);

it('mounts the phone drawer on the body, clear of the workspace stacking context', () => {
  const onClose = vi.fn();
  const { container } = render(
    <MobileDrawer side="right" label="Analysis" onClose={onClose}>
      <button type="button" tabIndex={0}>
        Collapse sidebar
      </button>
    </MobileDrawer>,
  );
  const drawer = screen.getByRole('dialog', { name: 'Analysis' });
  expect(container.contains(drawer)).toBe(false);
  expect(drawer.parentElement).toBe(document.body);

  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('names every tab even when only the open one shows its label', () => {
  const onTab = vi.fn();
  render(
    <SidebarTabBar
      tabs={[
        { id: 'analysis', label: 'Analysis', icon: <svg /> },
        { id: 'canvas', label: 'Canvas', icon: <svg /> },
      ]}
      active="analysis"
      onTab={onTab}
    />,
  );
  expect(screen.getByText('Analysis').className).not.toContain('sr-only');
  expect(screen.getByText('Canvas').className).toContain('sr-only');
  fireEvent.click(screen.getByRole('button', { name: 'Canvas' }));
  expect(onTab).toHaveBeenCalledWith('canvas');
});
