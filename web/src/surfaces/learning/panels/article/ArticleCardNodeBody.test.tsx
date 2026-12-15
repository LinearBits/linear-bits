// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ArticleCardNodeBody } from './ArticleCardNodeBody';

const clipboard = vi.hoisted(() => ({ copyText: vi.fn(async (_text: string) => true) }));
vi.mock('@/platform/clipboard', () => clipboard);

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({
    setNodes: vi.fn(),
  }),
}));

describe('ArticleCardNodeBody', () => {
  it('renders concept guide title and default two-pointers article', () => {
    render(<ArticleCardNodeBody />);
    expect(screen.getByText('Two Pointers Pattern')).toBeTruthy();
    expect(screen.getByText('Spatial Mental Model')).toBeTruthy();
  });

  it('switches between mental model, rule, code, and loci tabs', () => {
    render(<ArticleCardNodeBody />);

    // Click Invariant Rule tab
    fireEvent.click(screen.getByRole('button', { name: /Invariant Rule/i }));
    expect(screen.getByText(/Core Invariant Rule/i)).toBeTruthy();

    // Click Pattern Code tab
    fireEvent.click(screen.getByRole('button', { name: /Pattern Code/i }));
    expect(screen.getByRole('button', { name: /Copy/i })).toBeTruthy();
    expect(screen.getByText(/function twoPointers/i)).toBeTruthy();

    // Click Palace Loci tab
    fireEvent.click(screen.getByRole('button', { name: /Palace Loci/i }));
    expect(screen.getByText(/Memory Palace Placement/i)).toBeTruthy();
  });

  it('switches articles via select dropdown', () => {
    render(<ArticleCardNodeBody />);
    const select = screen.getByLabelText(/Select Concept Article/i);
    fireEvent.change(select, { target: { value: 'sliding-window' } });
    expect(screen.getByText('Sliding Window Pattern')).toBeTruthy();
  });

  it('only reports Copied once the clipboard write succeeded', async () => {
    render(<ArticleCardNodeBody />);
    fireEvent.click(screen.getByRole('button', { name: /Pattern Code/i }));

    clipboard.copyText.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: /Copy/i }));
    await waitFor(() => expect(clipboard.copyText).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(screen.queryByText('Copied!')).toBeNull();

    clipboard.copyText.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: /Copy/i }));
    expect(await screen.findByText('Copied!')).toBeTruthy();
  });
});
