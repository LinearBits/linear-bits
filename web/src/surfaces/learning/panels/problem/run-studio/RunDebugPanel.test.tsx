/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RunDebugPanel } from './RunDebugPanel';
import type { DebugSessionState } from './useDebugSession';

function idleSession(record = vi.fn()): DebugSessionState {
  return {
    status: 'idle',
    error: null,
    steps: [],
    truncated: false,
    cleanStdout: '',
    programStderr: '',
    index: 0,
    setIndex: vi.fn(),
    currentStep: null,
    playing: false,
    setPlaying: vi.fn(),
    speed: 1,
    setSpeed: vi.fn(),
    lineFilter: null,
    setLineFilter: vi.fn(),
    visibleIndices: [],
    stepBy: vi.fn(),
    jumpToEdge: vi.fn(),
    record,
    cancel: vi.fn(),
  } as unknown as DebugSessionState;
}

function renderPanel(recordLocked: boolean | undefined, record = vi.fn()) {
  render(
    <RunDebugPanel
      session={idleSession(record)}
      draftLines={[]}
      testCases={[]}
      caseId="case-1"
      onSelectCase={vi.fn()}
      onExit={vi.fn()}
      embedded
      {...(recordLocked !== undefined ? { recordLocked } : {})}
    />,
  );
}

describe('RunDebugPanel Record trace lock', () => {
  it('keeps the record glyph, pins the lock and still records (the session prompts)', () => {
    const record = vi.fn();
    renderPanel(true, record);

    const button = screen.getByRole('button', {
      name: 'Run the selected case and record every step (locked)',
    });
    expect(button.querySelector('svg.lucide-circle')).not.toBeNull();
    expect(button.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    fireEvent.click(button);
    expect(record).toHaveBeenCalledOnce();
  });

  it('shows no lock when tracing is open', () => {
    renderPanel(undefined);
    const button = screen.getByRole('button', {
      name: 'Run the selected case and record every step',
    });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
  });
});
