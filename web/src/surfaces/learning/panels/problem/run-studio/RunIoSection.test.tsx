/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RunIoSection } from './RunIoSection';
import { CUSTOM_CASE_ID, type RunTestCase } from './runStudioShared';

const CASES: RunTestCase[] = [
  {
    id: 'a',
    label: 'Example 1',
    detail: 'two numbers',
    input: { nums: [2, 7], target: 9 },
    expected: [0, 1],
    runnerCase: { id: 'a', inputId: 'a', comparator: { kind: 'exact', expected: [0, 1] } },
  },
  {
    id: 'b',
    label: 'Example 2',
    detail: 'worked only',
    input: { nums: [3, 2, 4], target: 6 },
    workedOutcome: [1, 2],
  },
  {
    id: 'c',
    label: 'Example 3',
    detail: 'withheld',
    input: { nums: [3, 3], target: 6 },
    visibility: 'withheld',
  },
];

function renderSection(overrides: Partial<Parameters<typeof RunIoSection>[0]> = {}) {
  const selectCase = vi.fn();
  render(
    <RunIoSection
      problemId="two-sum"
      variant="sidebar"
      ioOpen
      setIoOpen={() => {}}
      ioExpanded={false}
      setIoExpanded={() => {}}
      inputOpen
      setInputOpen={() => {}}
      tab="result"
      setTab={() => {}}
      debugAvailable={false}
      coachAvailable={false}
      resultStatus="Ready"
      tone="idle"
      testCases={CASES}
      completionTracked
      caseId="a"
      selectCase={selectCase}
      passedCaseIds={new Set(['a'])}
      suiteReport={null}
      selectedCase={CASES[0]!}
      selectedInputText='{"nums":[2,7],"target":9}'
      onCustomChange={() => {}}
      labInput={null}
      onLabPick={() => {}}
      hasOutput={false}
      outputCopied={false}
      onCopyOutput={() => {}}
      markdownCopied={false}
      onCopyMarkdown={() => {}}
      onClearOutput={() => {}}
      resultsPane={<p>results</p>}
      debugPane={null}
      coachPane={null}
      {...overrides}
    />,
  );
  return { selectCase };
}

describe('RunIoSection case list', () => {
  it('tells graded checks, worked examples, held-out examples and your input apart', () => {
    renderSection();
    const tabs = within(screen.getByRole('tablist', { name: 'Input testcases' })).getAllByRole(
      'tab',
    );
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'Example 1 · Check · Passed · two numbers',
      'Example 2 · Example · Not run · worked only',
      'Example 3 · Held out · Not run · withheld',
      'Custom · Your input · Not run',
    ]);
    expect(tabs[0]!.getAttribute('data-status')).toBe('passed');
  });

  it('labels a successful shape check as ran, without claiming the answer passed', () => {
    const shapeCase: RunTestCase = {
      ...CASES[0]!,
      runnerCase: {
        id: 'a',
        inputId: 'a',
        comparator: { kind: 'predicate', predicate: 'any-json' },
      },
    };
    renderSection({
      testCases: [shapeCase],
      selectedCase: shapeCase,
      completionTracked: false,
    });
    const row = screen.getByRole('tab', { name: /Example 1 · Check · Ran/ });
    expect(row.getAttribute('data-status')).toBe('ran');
    expect(screen.queryByRole('tab', { name: /Example 1 · Check · Passed/ })).toBeNull();
  });

  it('moves between cases with the arrow keys', () => {
    const { selectCase } = renderSection();
    fireEvent.keyDown(screen.getByRole('tab', { name: /Example 1/ }), { key: 'ArrowRight' });
    expect(selectCase).toHaveBeenCalledWith('b');
    fireEvent.keyDown(screen.getByRole('tab', { name: /Example 1/ }), { key: 'End' });
    expect(selectCase).toHaveBeenLastCalledWith(CUSTOM_CASE_ID);
  });

  it('labels the custom input as not an official case', () => {
    renderSection({ caseId: CUSTOM_CASE_ID, selectedCase: null, selectedInputText: '{}' });
    const panel = screen.getByRole('tabpanel', { name: 'Your input' });
    expect(panel.textContent).toContain('Not an official case');
    expect(within(panel).getByLabelText('Custom testcase input')).toBeTruthy();
  });

  it('keeps the verdict on the dock when the console is folded away and lets you pick a testcase', () => {
    const setIoOpen = vi.fn();
    const { selectCase } = renderSection({
      ioOpen: false,
      setIoOpen,
      resultStatus: 'Wrong answer',
      tone: 'bad',
    });
    expect(screen.queryByRole('tablist', { name: 'Input testcases' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Wrong answer');

    // It passed before; the run on screen did not, and that is what the case shows.
    const trigger = screen.getByRole('button', {
      name: /Select testcase: Example 1 · Check · Failed · two numbers/,
    });
    fireEvent.click(trigger);
    const option = screen.getByRole('option', {
      name: 'Example 2 · Example · Not run · worked only',
    });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(selectCase).toHaveBeenCalledWith('b');
    expect(setIoOpen).toHaveBeenCalled();
  });

  it('keeps every testcase in view while the console is open, with nothing to unfold', () => {
    const { selectCase } = renderSection();
    expect(screen.queryByRole('button', { name: /Select testcase/ })).toBeNull();
    fireEvent.click(
      screen.getByRole('tab', { name: 'Example 2 · Example · Not run · worked only' }),
    );
    expect(selectCase).toHaveBeenCalledWith('b');
  });

  it('lists the learner’s own testcases before Custom and compares their output', () => {
    const update = vi.fn();
    const remove = vi.fn();
    const saved = { id: 'x', name: 'Duplicates', input: '{}', expected: '[0, 1]' };
    renderSection({
      caseId: CUSTOM_CASE_ID,
      selectedCase: null,
      selectedInputText: '{}',
      runOutput: '[0,2]',
      savedCases: {
        cases: [saved],
        active: saved,
        full: false,
        select: vi.fn(),
        add: vi.fn(),
        update,
        remove,
        changeInput: vi.fn(),
        pickLab: vi.fn(),
      },
    });
    const names = within(screen.getByRole('tablist', { name: 'Input testcases' }))
      .getAllByRole('tab')
      .map((tab) => tab.getAttribute('aria-label') ?? '');
    expect(names.at(-2)).toMatch(/^Duplicates/);
    expect(names.at(-1)).toMatch(/^Custom/);
    expect(screen.getByText('Output differs from what you expected')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Expected output' }), {
      target: { value: '[0, 2]' },
    });
    expect(update).toHaveBeenCalledWith('x', { expected: '[0, 2]' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Duplicates' }));
    expect(remove).toHaveBeenCalledWith('x');
  });

  it('offers the side dock only where the host has room for it', () => {
    renderSection();
    expect(screen.queryByRole('button', { name: 'Move console beside the editor' })).toBeNull();
    cleanup();
    const onPlacementChange = vi.fn();
    renderSection({ onPlacementChange });
    fireEvent.click(screen.getByRole('button', { name: 'Move console beside the editor' }));
    expect(onPlacementChange).toHaveBeenCalledWith('right');
  });

  it('triggers setIoOpen(false) when the header collapse button is clicked', () => {
    const setIoOpen = vi.fn();
    renderSection({ ioOpen: true, setIoOpen });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse testcase panel' }));
    expect(setIoOpen).toHaveBeenCalled();
  });
});
