/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  RunCaseList,
  RunCaseTrio,
  RunConsoleState,
  RunSuiteScore,
  type RunCaseRowModel,
} from './RunCaseConsole';

const ROWS: RunCaseRowModel[] = [
  { id: 'a', label: 'Example 1', kind: 'check', status: 'passed', ms: 4 },
  { id: 'b', label: 'Example 2', kind: 'example', status: 'idle' },
  { id: 'c', label: 'Example 3', kind: 'held-out', status: 'failed' },
  { id: 'custom', label: 'Custom', kind: 'custom', status: 'idle' },
];

function ControlledList({ mode }: { mode?: 'listbox' | 'tablist' }) {
  const [selected, setSelected] = useState('a');
  return (
    <RunCaseList
      cases={ROWS}
      selectedId={selected}
      onSelect={setSelected}
      ariaLabel="Cases"
      {...(mode ? { mode } : {})}
    />
  );
}

describe('RunCaseList', () => {
  it('moves the selection with arrows, Home and End, with one roving tab stop', () => {
    render(<ControlledList />);
    const list = screen.getByRole('listbox', { name: 'Cases' });
    const options = within(list).getAllByRole('option');
    expect(options.map((option) => option.tabIndex)).toEqual([0, -1, -1, -1]);

    fireEvent.keyDown(options[0]!, { key: 'ArrowRight' });
    expect(options[1]!.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(options[1]);

    fireEvent.keyDown(options[1]!, { key: 'End' });
    expect(options[3]!.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(options[3]!, { key: 'ArrowDown' });
    expect(options[0]!.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(options[0]!, { key: 'ArrowUp' });
    expect(options[3]!.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(options[3]!, { key: 'Home' });
    expect(options[0]!.getAttribute('aria-selected')).toBe('true');
    expect(options.map((option) => option.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it('says each row’s kind and status in words', () => {
    render(<ControlledList />);
    expect(screen.getByRole('option', { name: /Example 1 · Check · Passed · 4ms/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Example 2 · Example · Not run/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Example 3 · Held out · Failed/ })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Custom · Your input/ })).toBeTruthy();
  });

  it('keeps the tab contract in tablist mode and toggles the testcase dropdown menu', () => {
    const { container } = render(<ControlledList mode="tablist" />);
    const trigger = screen.getByRole('button', { name: /Select testcase: Example 1/ });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toContain('1/4');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('.tal-run__case-dropdown')?.getAttribute('data-open')).toBe(
      'true',
    );

    const tabs = within(screen.getByRole('tablist', { name: 'Cases' })).getAllByRole('tab');
    expect(document.body.querySelector('.tal-run__case-dropdown-menu')?.parentElement).toBe(
      document.body,
    );
    fireEvent.pointerDown(tabs[2]!);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(tabs[2]!);
    expect(tabs[2]!.getAttribute('aria-selected')).toBe('true');
    expect(tabs[2]!.getAttribute('data-status')).toBe('failed');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toContain('Example 3');
    expect(trigger.textContent).toContain('3/4');
  });
});

describe('RunCaseTrio', () => {
  it('reads input, outcome and output as one labelled group', () => {
    render(
      <RunCaseTrio
        caseLabel="Example 1"
        input={{ label: 'Input', text: '{"n":1}' }}
        outcome={{ kind: 'value', label: 'Expected output', text: '[0,1]' }}
        actual={{ label: 'Your output', text: '[1,0]', tone: 'bad' }}
        diff={<p>diff here</p>}
      />,
    );
    const group = screen.getByRole('group', { name: 'Example 1 at a glance' });
    expect(within(group).getByRole('region', { name: 'Input' }).textContent).toContain('{"n":1}');
    expect(within(group).getByRole('region', { name: 'Expected output' }).textContent).toContain(
      '[0,1]',
    );
    expect(within(group).getByRole('region', { name: 'Your output' }).dataset.tone).toBe('bad');
    expect(screen.getByText('diff here')).toBeTruthy();
  });

  it('renders a held-out outcome as its reason only', () => {
    render(
      <RunCaseTrio
        caseLabel="Hidden 1"
        input={null}
        outcome={{ kind: 'held-out', reason: 'Graded on a hidden input.' }}
        actual={null}
      />,
    );
    const cell = screen.getByRole('region', { name: 'Held-out expectation' });
    expect(cell.textContent).toBe('Held outGraded on a hidden input.');
    expect(cell.querySelector('pre')).toBeNull();
  });
});

describe('RunConsoleState', () => {
  it('spins only while running, beside words', () => {
    const { container } = render(<RunConsoleState kind="running" title="Running case 1 of 2…" />);
    expect(container.querySelector('.animate-spin')).toBeTruthy();
    expect(screen.getByText('Running case 1 of 2…')).toBeTruthy();
  });

  it('keeps an ungraded run neutral and gives success only to passed', () => {
    const { container, rerender } = render(<RunConsoleState kind="ran" title="Ran" />);
    expect(container.querySelector('[data-state="ran"]')).toBeTruthy();
    expect(container.querySelector('[data-state="passed"]')).toBeNull();
    expect(container.querySelector('.animate-spin')).toBeNull();
    rerender(<RunConsoleState kind="passed" title="Passed" />);
    expect(container.querySelector('[data-state="passed"]')).toBeTruthy();
  });
});

describe('RunSuiteScore', () => {
  it('counts passed, failed and not run as text', () => {
    render(<RunSuiteScore passed={3} failed={1} notRun={2} />);
    const score = screen.getByRole('group', { name: 'Suite score' });
    expect(score.textContent).toContain('3 passed');
    expect(score.textContent).toContain('1 failed');
    expect(score.textContent).toContain('2 not run');
  });

  it('does not colour passes from a suite that verified nothing', () => {
    const { container } = render(<RunSuiteScore passed={2} failed={0} notRun={0} graded={false} />);
    expect(container.querySelector('[data-tone="good"]')).toBeNull();
  });
});
