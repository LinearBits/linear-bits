/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PagesWorkbench } from './PagesWorkbench';

vi.mock('./PagesModule', () => ({
  PagesModule: () => <div data-testid="pages-module">Page editor</div>,
}));

afterEach(() => cleanup());

describe('PagesWorkbench', () => {
  it('renders the publishing workspace as plain panels without React Flow chrome', () => {
    const { container } = render(<PagesWorkbench />);

    expect(screen.getByRole('heading', { name: 'Pages & Docs' })).toBeTruthy();
    const workspace = screen.getByRole('region', { name: 'Page publishing workspace' });
    expect(workspace.className).toContain('w-full');
    expect(workspace.parentElement?.className).not.toContain('xl:grid-cols');
    expect(screen.queryByRole('dialog', { name: 'Publishing guide' })).toBeNull();
    expect(screen.getByTestId('pages-module')).toBeTruthy();
    expect(
      container.querySelector('.react-flow, .react-flow__renderer, [data-testid="rf__wrapper"]'),
    ).toBeNull();

    const help = screen.getByRole('button', { name: 'Publishing help' });
    expect(help.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(help);
    expect(help.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('dialog', { name: 'Publishing guide' })).toBeTruthy();
    expect(screen.getByText('1. Choose a page')).toBeTruthy();
    expect(screen.getByText(/A live page is locked until you unpublish it/)).toBeTruthy();
    expect(screen.getByText(/the page stays offline until you republish/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close publishing help' }));
    expect(screen.queryByRole('dialog', { name: 'Publishing guide' })).toBeNull();

    fireEvent.click(help);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Publishing guide' })).toBeNull();
    expect(document.activeElement).toBe(help);
  });
});
