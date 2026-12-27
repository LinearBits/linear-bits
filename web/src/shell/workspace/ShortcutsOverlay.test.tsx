// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { keyCapLabel } from '@/lib/utils/keyboard';
import {
  ShortcutsHelpHost,
  ShortcutsOverlay,
  closeShortcutsHelp,
  openShortcutsHelp,
  setShortcutsHelpOpen,
  WORKSPACE_SHORTCUTS,
  LEARNING_STUDIO_SHORTCUTS,
  INTERVIEW_SHORTCUTS,
} from './ShortcutsOverlay';

describe('ShortcutsOverlay', () => {
  afterEach(() => {
    cleanup();
    closeShortcutsHelp();
  });

  it('renders every registered workspace shortcut', () => {
    const html = renderToStaticMarkup(<ShortcutsOverlay onClose={() => {}} />);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-labelledby');
    expect(html).toContain('Keyboard shortcuts');
    expect(html).toContain('Studio');
    expect(html).toContain('Interview');
    expect(html).not.toContain('Learning Studio');
    for (const shortcut of [
      ...WORKSPACE_SHORTCUTS,
      ...LEARNING_STUDIO_SHORTCUTS,
      ...INTERVIEW_SHORTCUTS,
    ]) {
      expect(html).toContain(shortcut.label);
      for (const key of shortcut.keys) expect(html).toContain(keyCapLabel(key));
    }
    expect(html).not.toContain('Toggle navigation sidebar');
  });

  it('openShortcutsHelp mounts ShortcutsHelpHost overlay app-wide', () => {
    render(<ShortcutsHelpHost />);
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();

    act(() => {
      openShortcutsHelp();
    });

    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();

    act(() => {
      closeShortcutsHelp();
    });

    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
  });

  it('setShortcutsHelpOpen supports functional updates for keyboard toggle', () => {
    render(<ShortcutsHelpHost />);

    act(() => {
      setShortcutsHelpOpen(true);
    });
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();

    act(() => {
      setShortcutsHelpOpen((open) => !open);
    });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
  });

  it('closes from Escape while focus is inside the wrapped dialog panel', () => {
    render(<ShortcutsHelpHost />);
    act(() => {
      openShortcutsHelp();
    });

    const closeButton = screen.getByRole('button', { name: 'Close keyboard shortcuts' });
    expect(document.activeElement).toBe(closeButton);
    fireEvent.keyDown(closeButton, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
  });

  it('filters shortcuts by query and shows empty state when none match', () => {
    render(<ShortcutsOverlay onClose={() => {}} />);
    const input = screen.getByLabelText('Filter shortcuts');
    fireEvent.change(input, { target: { value: 'blind recall' } });
    expect(screen.getByText('Toggle blind recall')).toBeTruthy();
    expect(screen.queryByText('Presentation mode')).toBeNull();

    fireEvent.change(input, { target: { value: 'xyznonexistent' } });
    expect(screen.getByText(/No shortcuts match/i)).toBeTruthy();
  });
});
