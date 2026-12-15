/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { outlineSymbols } from './codeOutline';
import { OutlinePopover } from './OutlinePopover';

vi.mock('./codeOutline', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./codeOutline')>();
  return { ...actual, outlineSymbols: vi.fn(actual.outlineSymbols) };
});

const CODE = ['func twoSum(nums []int) int {', '\treturn 0', '}'].join('\n');

beforeEach(() => {
  vi.mocked(outlineSymbols).mockClear();
});

describe('OutlinePopover', () => {
  it('does not parse the live draft while the popover is closed', () => {
    const { rerender } = render(<OutlinePopover code={CODE} lang="go" onJump={() => {}} />);
    rerender(<OutlinePopover code={`${CODE}\n// typing`} lang="go" onJump={() => {}} />);

    expect(outlineSymbols).not.toHaveBeenCalled();
  });

  it('outlines the draft once when opened, and jumps to a symbol', () => {
    const onJump = vi.fn();
    render(<OutlinePopover code={CODE} lang="go" onJump={onJump} />);

    fireEvent.click(screen.getByRole('button', { name: 'Code outline' }));

    expect(outlineSymbols).toHaveBeenCalledTimes(1);
    const stats = screen.getByLabelText('Code stats');
    expect(stats.textContent).toContain('1 funcs');
    fireEvent.click(screen.getByRole('button', { name: /twoSum/ }));
    expect(onJump).toHaveBeenCalledWith(1);
  });
});
