/** @vitest-environment happy-dom */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DiscordIntegrationPage } from './DiscordIntegrationPage';

describe('DiscordIntegrationPage', () => {
  it('renders discord preview and switches daily riddles', () => {
    render(<DiscordIntegrationPage />);

    expect(screen.getByRole('heading', { name: 'Daily BigO Paradox post' })).toBeTruthy();
    expect(screen.getByTestId('discord-embed-preview')).toBeTruthy();
    // No scheduler sends these: the page must not promise automatic delivery, or call it a bot.
    expect(screen.queryByText(/delivered automatically/i)).toBeNull();
    expect(screen.getByText(/your own webhook sends it/i)).toBeTruthy();
    expect(screen.queryByText(/\bbot\b/i)).toBeNull();
    // Day 1 describes Two Sum II's room as drawn.
    expect(screen.getByText('Leo, sorted rod rack + brass caliper')).toBeTruthy();

    const cycleBtn = screen.getByRole('button', { name: /cycle next day's riddle/i });
    fireEvent.click(cycleBtn);

    expect(screen.getAllByText(/Stack Tower/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Tya · Stack Tower')).toBeTruthy();
  });

  it('keeps spoiler hints closed when changing riddles in either direction', () => {
    render(<DiscordIntegrationPage />);
    const hint = () => screen.getByText('Spatial hint').closest('details')!;
    expect(hint().open).toBe(false);
    hint().open = true;
    fireEvent.change(screen.getByRole('combobox', { name: 'Preview' }), { target: { value: '1' } });
    expect(hint().open).toBe(false);
    expect(screen.getByText('Tya · Stack Tower')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous riddle' }));
    expect(screen.getByText('Leo, sorted rod rack + brass caliper')).toBeTruthy();
  });

  it('allows copying payload JSON to clipboard', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });

    render(<DiscordIntegrationPage />);

    const copyBtn = screen.getByRole('button', { name: /copy webhook payload json/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('BigO City Daily Paradox'));
    expect(await screen.findByText(/copied json to clipboard/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /cycle next day/i }));
    expect(screen.queryByText(/copied json to clipboard/i)).toBeNull();
  });

  it('does not claim a copy the clipboard refused', async () => {
    const writeTextMock = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(document, 'execCommand', {
      value: () => false,
      configurable: true,
      writable: true,
    });

    render(<DiscordIntegrationPage />);
    fireEvent.click(screen.getByRole('button', { name: /copy webhook payload json/i }));

    await waitFor(() => expect(writeTextMock).toHaveBeenCalled());
    await Promise.resolve();
    expect(screen.queryByText(/copied json to clipboard/i)).toBeNull();
  });
});
