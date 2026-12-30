/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const preview = vi.hoisted(() => ({ withInspector: true, crash: false, index: 0 }));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));

vi.mock('../preview/PreviewProvider', () => {
  const frame = { move: { caption: 'Swap', note: '' }, state: { cells: [1, 2] } };
  return {
    usePreview: () => ({
      plugin: preview.withInspector
        ? {
            Inspector: () => {
              if (preview.crash) throw new Error('inspector crashed');
              return <p>Custom inspector</p>;
            },
          }
        : { Inspector: undefined },
      frame,
      frames: [{ ...frame, state: { cells: [2, 1] } }, frame],
      player: { index: preview.index },
    }),
  };
});

import { InspectorPanel } from './InspectorPanel';

beforeEach(() => {
  localStorage.clear();
  preview.crash = false;
  preview.index = 0;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('InspectorPanel', () => {
  it('shows the previous frame and compacts both JSON views', () => {
    preview.withInspector = false;
    const { rerender } = render(<InspectorPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Compare previous' }));
    expect(screen.getByText('No previous frame')).toBeTruthy();
    preview.index = 1;
    rerender(<InspectorPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Compact JSON' }));
    expect(screen.getByText('{"cells":[2,1]}')).toBeTruthy();
    expect(screen.getByText('{"cells":[1,2]}')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy frame JSON' })).toBeTruthy();
  });
  it("switches between the animation's inspector and its raw frame state", () => {
    preview.withInspector = true;
    render(<InspectorPanel />);
    expect(screen.getByText('Custom inspector')).toBeTruthy();
    expect(screen.getByText('Frame 1 of 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /State/ }));
    expect(screen.queryByText('Custom inspector')).toBeNull();
    expect(screen.getByText(/"cells"/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wrap long lines' })).toBeTruthy();
  });

  it('shows the raw state with no view switch when there is no custom inspector', () => {
    preview.withInspector = false;
    render(<InspectorPanel />);
    expect(screen.queryByRole('group', { name: 'Inspector view' })).toBeNull();
    const wrap = screen.getByRole('button', { name: 'Wrap long lines' });
    expect(wrap.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(wrap);
    expect(wrap.getAttribute('aria-pressed')).toBe('false');
  });

  it("falls back to the raw state when the animation's own inspector crashes", () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    preview.withInspector = true;
    preview.crash = true;
    render(<InspectorPanel />);
    expect(screen.getByRole('alert').textContent).toContain(
      "Could not show the animation's inspector.",
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show state' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/"cells"/)).toBeTruthy();
  });

  it('moves focus to the frame state when Show state replaces a crashed inspector', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    preview.withInspector = true;
    preview.crash = true;
    render(<InspectorPanel />);
    const showState = screen.getByRole('button', { name: 'Show state' });
    showState.focus();
    fireEvent.click(showState);

    const region = screen.getByRole('region', { name: 'Frame state' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(document.activeElement).toBe(region);
  });
});
