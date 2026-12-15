// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LearnDrawer } from './LearnDrawer';

function renderDrawer(overrides: Partial<Parameters<typeof LearnDrawer>[0]> = {}) {
  const onToggle = vi.fn();
  const result = render(
    <LearnDrawer
      id="progress"
      title="Your progress"
      census="142 active days · Level 7"
      open={false}
      onToggle={onToggle}
      {...overrides}
    >
      <p>inside</p>
    </LearnDrawer>,
  );
  return { onToggle, ...result };
}

describe('LearnDrawer', () => {
  it('carries its census in the summary, so closed is not information-free', () => {
    renderDrawer();
    const summary = screen.getByText('Your progress').closest('summary')!;
    expect(summary.textContent).toContain('142 active days · Level 7');
  });

  it('uses a native details so the state is implicit, not hand-maintained', () => {
    const { container } = renderDrawer();
    const details = container.querySelector('details')!;
    expect(details.open).toBe(false);
    // No invented ARIA on top of the native semantics.
    const summary = container.querySelector('summary')!;
    expect(summary.getAttribute('role')).toBeNull();
    expect(summary.getAttribute('aria-expanded')).toBeNull();
    expect(summary.getAttribute('aria-controls')).toBeNull();
  });

  it('reports the post-toggle state to the host', () => {
    const { onToggle, container } = renderDrawer();
    const details = container.querySelector('details')!;

    // Mirror what a UA does: flip `open`, then fire toggle.
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(onToggle).toHaveBeenCalledWith(true);

    details.open = false;
    fireEvent(details, new Event('toggle'));
    expect(onToggle).toHaveBeenLastCalledWith(false);
  });

  it('renders its children when the host says it is open', () => {
    renderDrawer({ open: true });
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('tags itself with the drawer id so CSS and tests can find it', () => {
    const { container } = renderDrawer({ id: 'library' });
    expect(container.querySelector('[data-drawer="library"]')).toBeTruthy();
  });
});
