/** @vitest-environment happy-dom */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StreakBadgePage } from './StreakBadgePage';

describe('StreakBadgePage', () => {
  it('renders badge preview and responds to input changes', () => {
    render(<StreakBadgePage />);

    expect(screen.getByRole('heading', { name: /spatial memory streak badge/i })).toBeTruthy();
    expect(screen.getByTestId('badge-svg-container')).toBeTruthy();

    const userInput = screen.getByLabelText(/github handle/i);
    fireEvent.change(userInput, { target: { value: 'janedoe' } });

    expect(screen.getByTestId('badge-svg-container').innerHTML).toContain('@janedoe');
  });

  it('labels typed-in numbers as self-reported, not a LinearBits credential', () => {
    render(<StreakBadgePage />);
    expect(screen.getByText('Self-reported badge')).toBeTruthy();
    expect(screen.queryByText(/trophy/i)).toBeNull();
    const card = screen.getByTestId('badge-svg-container');
    expect(card.getAttribute('aria-label')).toMatch(/^Self-reported/);
    // The downloaded file travels without this page, so the card says it too.
    expect(card.innerHTML).toContain('not verified by LinearBits');
    expect(card.innerHTML).toMatch(/aria-label="Self-reported/);
  });

  it('escapes the handle so it cannot become markup', () => {
    render(<StreakBadgePage />);
    fireEvent.change(screen.getByLabelText(/github handle/i), {
      target: { value: '<img src=x onerror=alert(1)>' },
    });
    const container = screen.getByTestId('badge-svg-container');
    expect(container.querySelector('img')).toBeNull();
    expect(container.innerHTML).toContain('&lt;img');
  });

  it('downloads the card as an SVG file', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:badge');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<StreakBadgePage />);
    fireEvent.click(screen.getByRole('button', { name: /download svg/i }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const anchor = click.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe('linearbits-streak.svg');
    // Revoked in the click's own task, Firefox and Safari can cancel the save.
    vi.advanceTimersByTime(0);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    click.mockRestore();
    vi.useRealTimers();
  });

  it('copies markdown snippet to clipboard', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    render(<StreakBadgePage />);

    const copyBtn = screen.getByRole('button', { name: /copy markdown badge/i });
    fireEvent.click(copyBtn);

    // The image is the committed file and the link is a page that exists: no
    // server renders badges, so neither may point at an /api/badge route.
    const snippet = writeTextMock.mock.calls[0]?.[0] as string;
    expect(snippet).toBe(
      `[![Self-reported recall streak (not verified by LinearBits)](./linearbits-streak.svg)](${window.location.origin}/streak-badge)`,
    );
    expect(snippet).not.toContain('/api/badge');
    expect(await screen.findByText(/copied to clipboard/i)).toBeTruthy();
  });
});
