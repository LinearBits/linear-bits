/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: () => true,
}));

import { RunStudioToolbar } from './RunStudioToolbar';

type Props = ComponentProps<typeof RunStudioToolbar>;

function toolbarProps(overrides: Partial<Props> = {}): Props {
  return {
    guidedTyping: false,
    debugMode: false,
    puzzleMode: false,
    runnable: true,
    running: false,
    suiteRunning: false,
    cooldownSeconds: 0,
    canonicalCaseCount: 3,
    suiteReport: null,
    debugSupported: true,
    debugUnsupportedReason: '',
    independentMode: false,
    timerRunning: false,
    setTimerRunning: vi.fn(),
    timerLabel: '0:00',
    variants: [],
    active: 0,
    setActive: vi.fn(),
    lang: 'go',
    narrowBody: false,
    focusMode: false,
    puzzleSupported: true,
    puzzleDrill: 'blocks',
    setPuzzleDrill: vi.fn(),
    onEnterPuzzleMode: vi.fn(),
    onTriggerRun: vi.fn(),
    onTriggerRunAll: vi.fn(),
    onCancelSuite: vi.fn(),
    onEnterCodeMode: vi.fn(),
    onEnterDebugMode: vi.fn(),
    onEnterGuidedTyping: vi.fn(),
    onToggleFocusMode: vi.fn(),
    onResetDraft: vi.fn(),
    ...overrides,
  };
}

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'More run options' }));

describe('RunStudioToolbar Pro locks', () => {
  it('keeps Play on a held Run, pins the lock to it and stays clickable', () => {
    const props = toolbarProps({ runLocked: true });
    render(<RunStudioToolbar {...props} />);

    const run = screen.getByRole('button', { name: 'Run code, requires Pro' });
    expect(run.querySelector('svg.lucide-play')).not.toBeNull();
    expect(run.querySelector('svg.lucide-lock:not([data-pro-lock])')).toBeNull();
    expect(run.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    expect(run.textContent).toContain('Pro');
    expect(run.hasAttribute('disabled')).toBe(false);
    fireEvent.click(run);
    expect(props.onTriggerRun).toHaveBeenCalledOnce();

    const all = screen.getByRole('button', { name: 'Run all testcases, requires Pro' });
    expect(all.querySelector('svg.lucide-list-checks')).not.toBeNull();
    expect(all.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    fireEvent.click(all);
    expect(props.onTriggerRunAll).toHaveBeenCalledOnce();
  });

  it('shows no lock for a viewer who holds Run', () => {
    render(<RunStudioToolbar {...toolbarProps()} />);
    expect(screen.getByRole('button', { name: 'Run code' }).querySelector('[data-pro-lock]')).toBe(
      null,
    );
    openMenu();
    expect(document.querySelector('[role="menu"] [data-pro-lock]')).toBeNull();
  });

  it('locks only the Debug row when the plan holds tracing', () => {
    const props = toolbarProps({ debugLocked: true });
    render(<RunStudioToolbar {...props} />);
    openMenu();

    const debug = screen.getByRole('menuitemradio', { name: 'Debug workspace (locked)' });
    expect(debug.querySelector('svg.lucide-bug')).not.toBeNull();
    expect(debug.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    expect(
      screen
        .getByRole('menuitemradio', { name: 'Guided typing workspace' })
        .querySelector('[data-pro-lock]'),
    ).toBeNull();
    fireEvent.click(debug);
    expect(props.onEnterDebugMode).toHaveBeenCalledOnce();
  });

  it('locks every solution workspace on a locked problem and keeps them selectable', () => {
    const props = toolbarProps({ problemLocked: true });
    render(<RunStudioToolbar {...props} />);
    openMenu();

    const rows: [string, string][] = [
      ['Debug workspace (locked)', 'lucide-bug'],
      ['Guided typing workspace (locked)', 'lucide-keyboard'],
      ['Assemble puzzle workspace (locked)', 'lucide-puzzle'],
      ['Blocks · Rush puzzle (locked)', 'lucide-boxes'],
      ['Fill blanks puzzle (locked)', 'lucide-text-cursor-input'],
      ['Structure puzzle (locked)', 'lucide-puzzle'],
    ];
    for (const [name, glyph] of rows) {
      const row = screen.getByRole('menuitemradio', { name });
      expect(row.querySelector(`svg.${glyph}`), name).not.toBeNull();
      expect(row.querySelector('[data-pro-lock="lock"]'), name).not.toBeNull();
    }
    expect(
      screen
        .getByRole('menuitemradio', { name: 'Code workspace' })
        .querySelector('[data-pro-lock]'),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('menuitemradio', { name: 'Guided typing workspace (locked)' }),
    );
    expect(props.onEnterGuidedTyping).toHaveBeenCalledOnce();
    openMenu();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Fill blanks puzzle (locked)' }));
    expect(props.setPuzzleDrill).toHaveBeenCalledWith('blanks');
    expect(props.onEnterPuzzleMode).toHaveBeenCalledOnce();
  });
});
