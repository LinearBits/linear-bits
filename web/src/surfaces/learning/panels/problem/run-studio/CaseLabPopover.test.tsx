/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { edgePresets } from './caseLab';
import { CaseLabPopover } from './CaseLabPopover';

vi.mock('./caseLab', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./caseLab')>();
  return { ...actual, edgePresets: vi.fn(actual.edgePresets) };
});

beforeEach(() => {
  vi.mocked(edgePresets).mockClear();
});

describe('CaseLabPopover', () => {
  it('builds no edge presets while the popover is closed', () => {
    const { rerender } = render(<CaseLabPopover input={{ nums: [3, 1, 2] }} onPick={() => {}} />);
    rerender(<CaseLabPopover input={{ nums: [3, 1, 2, 4] }} onPick={() => {}} />);

    expect(edgePresets).not.toHaveBeenCalled();
  });

  it('builds the presets when opened and drops a pick into the Custom case', () => {
    const onPick = vi.fn();
    render(<CaseLabPopover input={{ nums: [3, 1, 2] }} onPick={onPick} />);

    fireEvent.click(screen.getByRole('button', { name: 'Case lab' }));

    expect(edgePresets).toHaveBeenCalledTimes(1);
    const presets = vi.mocked(edgePresets).mock.results[0]?.value as { label: string }[];
    expect(presets.length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: presets[0]!.label }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});
