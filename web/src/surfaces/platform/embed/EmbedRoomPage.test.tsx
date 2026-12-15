/** @vitest-environment happy-dom */

import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { EmbedRoomPage } from './EmbedRoomPage';

describe('EmbedRoomPage', () => {
  it('renders memory room details and steps through frames', () => {
    render(<EmbedRoomPage slug="two-sum" />);

    expect(
      screen.getByRole('heading', { name: 'Two Pointers Hall: Two Sum II room' }),
    ).toBeTruthy();
    expect(screen.getByText('Memory Room')).toBeTruthy();
    // The room as drawn — Leo, rod rack, caliper — not a balance on a fulcrum.
    expect(screen.getByText(/Leo, sorted rod rack \+ brass caliper/)).toBeTruthy();
    expect(screen.queryByText(/1:12|diorama|fulcrum|3D/i)).toBeNull();

    const nextBtn = screen.getByRole('button', { name: /next step/i });
    const prevBtn = screen.getByRole('button', { name: /previous step/i });

    expect(screen.getByTestId('embed-math-status')).toBeTruthy();

    fireEvent.click(nextBtn);
    expect(screen.getByTestId('embed-math-status')).toBeTruthy();

    fireEvent.click(prevBtn);
    expect(screen.getByTestId('embed-math-status')).toBeTruthy();
  });

  it('allows copying embed code to clipboard', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    render(<EmbedRoomPage slug="two-sum" />);

    const copyBtn = screen.getByRole('button', { name: /copy embed iframe/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith(
      expect.stringContaining(`<iframe src="${window.location.origin}/embed/room?slug=two-sum"`),
    );
    expect(await screen.findByText(/iframe copied/i)).toBeTruthy();
  });

  it('does not claim a copy the clipboard refused', async () => {
    const writeTextMock = vi.fn().mockRejectedValue(new Error('blocked'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });
    const execCommand = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
      writable: true,
    });

    render(<EmbedRoomPage slug="two-sum" />);
    fireEvent.click(screen.getByRole('button', { name: /copy embed iframe/i }));

    await waitFor(() => expect(execCommand).toHaveBeenCalledWith('copy'));
    await act(async () => {});
    expect(screen.queryByText(/iframe copied/i)).toBeNull();
    expect(screen.getByText(/embed in blog/i)).toBeTruthy();
  });

  it('reads ?slug= from window.location.search when no slug prop is provided', () => {
    window.history.replaceState({}, '', '/embed/room?slug=two-sum-sorted');
    render(<EmbedRoomPage />);
    expect(screen.getByText('Two Sum II (sorted)')).toBeTruthy();
    const link = screen.getByRole('link', { name: /open the full room/i });
    expect(link.getAttribute('href')).toBe(
      '/learn/memory-rooms?utm_source=embed&utm_medium=blog_widget#p/two-sum-sorted',
    );
    window.history.replaceState({}, '', '/');
  });

  it('sends the legacy two-sum embed to the room it draws, a real Memory House door', () => {
    render(<EmbedRoomPage slug="two-sum" />);
    // The walk is the sorted two-pointer hall, so it names that problem.
    expect(screen.getByText('Two Sum II (sorted)')).toBeTruthy();
    const href = screen.getByRole('link', { name: /open the full room/i }).getAttribute('href')!;
    const url = new URL(href, 'https://linearbits.test');
    expect(url.pathname).toBe('/learn/memory-rooms');
    expect(url.hash).toBe('#p/two-sum-sorted');
    expect(authoringCatalog.getItem('two-sum-sorted')?.kind).toBe('problem');
  });

  it('names the embedded problem in the copied iframe title', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });
    render(<EmbedRoomPage slug="two-sum-sorted" />);
    fireEvent.click(screen.getByRole('button', { name: /copy embed iframe/i }));
    await waitFor(() =>
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('title="LinearBits Memory Room: Two Sum II (sorted)"'),
      ),
    );
  });

  it('says a room it cannot draw is not found instead of walking Two Sum under its name', () => {
    render(<EmbedRoomPage slug="three-sum" />);
    expect(screen.getByRole('heading', { name: /room not found/i })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('three-sum');
    expect(screen.queryByTestId('embed-math-status')).toBeNull();
    expect(screen.queryByRole('button', { name: /copy embed iframe/i })).toBeNull();
    expect(
      screen.getByRole('link', { name: /explore the memory rooms/i }).getAttribute('href'),
    ).toBe('/learn/memory-rooms?utm_source=embed&utm_medium=blog_widget');
  });
});
