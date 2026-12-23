/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { TOOLKIT_CATALOG } from '../toolkit/toolkitCatalog';
import { PinMenu } from './PinMenu';
import {
  EMPTY_SHARED_RAIL,
  isToolPinned,
  openToolPanel,
  publishRailSnapshot,
  unpinTool,
} from './boardToolRail';
import { setCuePinned } from './pinnedToolsStore';

const NO_RAIL = { tools: new Set<never>(), shared: EMPTY_SHARED_RAIL, sharedLayer: false };

let runtime: AppRuntime;
const wrap = (ui: React.ReactElement) => <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>;

beforeEach(() => {
  runtime = createTestRuntime();
  // A board with its rail is on screen.
  act(() =>
    publishRailSnapshot({ ...NO_RAIL, present: true, canEdit: true, available: true }, runtime),
  );
});

afterEach(() => {
  act(() => {
    for (const tool of TOOLKIT_CATALOG) unpinTool(tool.id);
    openToolPanel(null, runtime);
    setCuePinned(false);
    publishRailSnapshot(NO_RAIL, runtime);
  });
});

describe('PinMenu', () => {
  it('pins toolkit tools to the tool rail and the cue to the board', () => {
    render(wrap(<PinMenu boardView="ideas" />));
    fireEvent.click(screen.getByTestId('pin-menu-trigger'));

    const notes = screen.getByRole('button', { name: 'Pin Session notes' });
    expect(notes.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(notes);
    expect(notes.getAttribute('aria-pressed')).toBe('true');
    expect(isToolPinned('notes', runtime)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Pin Question cue' }));
    expect(screen.getByTestId('pin-menu-trigger').getAttribute('aria-label')).toBe(
      'Pin tools (2 pinned)',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unpin all' }));
    expect(notes.getAttribute('aria-pressed')).toBe('false');
    expect(isToolPinned('notes', runtime)).toBe(false);
    expect(
      screen.getByRole('button', { name: 'Pin Question cue' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  it('shows a tool the host pinned for everyone as pinned, which only the host unpins', () => {
    act(() =>
      publishRailSnapshot(
        {
          tools: new Set(['timer']),
          shared: { ...EMPTY_SHARED_RAIL, pins: ['timer'] },
          sharedLayer: true,
          present: true,
          canEdit: true,
          available: true,
        },
        runtime,
      ),
    );
    render(wrap(<PinMenu boardView="ideas" />));
    fireEvent.click(screen.getByTestId('pin-menu-trigger'));
    const timer = screen.getByRole('button', { name: 'Pin Stage timer' }) as HTMLButtonElement;
    expect(timer.getAttribute('aria-pressed')).toBe('true');
    expect(timer.disabled).toBe(true);
    expect(isToolPinned('timer', runtime)).toBe(true);
    expect((screen.getByRole('button', { name: 'Unpin all' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('offers only the cue to a viewer the rail is hidden from', () => {
    act(() =>
      publishRailSnapshot({ ...NO_RAIL, present: true, canEdit: true, available: false }, runtime),
    );
    render(wrap(<PinMenu boardView="ideas" />));
    fireEvent.click(screen.getByTestId('pin-menu-trigger'));
    expect(screen.queryByRole('button', { name: 'Pin Session notes' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pin Question cue' })).toBeTruthy();
  });

  it('hides on the Tools view, where every tool is already full size', () => {
    render(<PinMenu boardView="tools" />);
    expect(screen.queryByTestId('pin-menu-trigger')).toBeNull();
  });
});
