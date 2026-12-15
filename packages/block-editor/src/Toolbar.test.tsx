/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FloatingToolbar from './Toolbar';

afterEach(cleanup);

function openLinkInput() {
  const execCommand = vi.fn(() => true);
  Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
  render(<FloatingToolbar position={{ top: 0, left: 0 }} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
  return { execCommand, input: screen.getByPlaceholderText('Paste link...') };
}

describe('toolbar link input', () => {
  it('refuses a javascript: link and keeps the field open', () => {
    const { execCommand, input } = openLinkInput();
    fireEvent.change(input, { target: { value: 'javascript:alert(1)' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(execCommand).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Paste link...')).toBeTruthy();
  });

  it('turns a bare host into an absolute https link', () => {
    const { execCommand, input } = openLinkInput();
    fireEvent.change(input, { target: { value: 'example.com/page' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(execCommand).toHaveBeenCalledWith('createLink', false, 'https://example.com/page');
  });

  it('keeps Escape from reaching a hosting dialog', () => {
    const { input } = openLinkInput();
    const hostKeyDown = vi.fn();
    document.addEventListener('keydown', hostKeyDown);
    fireEvent.keyDown(input, { key: 'Escape' });
    document.removeEventListener('keydown', hostKeyDown);
    expect(hostKeyDown).not.toHaveBeenCalled();
    expect(screen.queryByPlaceholderText('Paste link...')).toBeNull();
  });
});
