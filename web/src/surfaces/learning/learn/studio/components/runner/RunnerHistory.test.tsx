/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RunHistoryList } from './RunnerHistory';
import type { RunHistoryEntry } from './lessonRunnerModel';

function entry(overrides: Partial<RunHistoryEntry> = {}): RunHistoryEntry {
  return {
    id: 'run-1',
    outcome: 'pass',
    timeMs: 10,
    engine: 'piston',
    exitCode: 0,
    at: 1_700_000_000_000,
    code: 'print(1)',
    stdin: '',
    stdout: '1\n',
    stderr: '',
    ...overrides,
  };
}

function renderList(history: RunHistoryEntry[], hasExpectation: boolean) {
  const onReplay = vi.fn();
  render(
    <RunHistoryList
      history={history}
      replayId={undefined}
      hasExpectation={hasExpectation}
      onReplay={onReplay}
      onClear={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Recent runs/ }));
  return onReplay;
}

describe('RunHistoryList', () => {
  afterEach(cleanup);

  it('filters by outcome and output, then replays the original run in duration order', () => {
    const slow = entry({ id: 'slow', outcome: 'fail', timeMs: 90, stderr: 'difference' });
    const fast = entry({ id: 'fast', outcome: 'crash', timeMs: 2, error: 'Difference' });
    const history = [slow, entry(), fast];
    const replay = renderList(history, false);
    fireEvent.change(screen.getByLabelText('Run outcome'), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText('Search recent runs'), {
      target: { value: 'difference' },
    });
    fireEvent.change(screen.getByLabelText('Sort runs'), { target: { value: 'fastest' } });
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    fireEvent.click(rows[0]!.querySelector('button')!);
    expect(replay).toHaveBeenCalledWith(fast);
    expect(history[0]).toBe(slow);
    fireEvent.change(screen.getByLabelText('Search recent runs'), { target: { value: 'missing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  // Rows took their label from the case selected now, so a run checked against
  // another case's output read "Run completed" while its replay showed a pass.
  it('labels each run by the expectation it was checked against', () => {
    renderList([entry({ id: 'checked', expectedStdout: '1\n' }), entry({ id: 'plain' })], false);
    const labels = screen.getAllByRole('listitem').map((row) => row.textContent ?? '');
    expect(labels[0]).toContain('Output matched');
    expect(labels[1]).toContain('Run completed');
  });

  it('keeps an unchecked run unchecked whatever case is selected now', () => {
    renderList([entry({ checked: false })], true);
    expect(screen.getByText('Run completed')).toBeTruthy();
    cleanup();
    // Checked against an output too long to store: still a checked run.
    renderList([entry({ checked: true })], false);
    expect(screen.getByText('Output matched')).toBeTruthy();
  });

  it('falls back to the selected case for runs saved before either field existed', () => {
    renderList([entry()], true);
    expect(screen.getByText('Output matched')).toBeTruthy();
    cleanup();
    renderList([entry()], false);
    expect(screen.getByText('Run completed')).toBeTruthy();
  });
});
