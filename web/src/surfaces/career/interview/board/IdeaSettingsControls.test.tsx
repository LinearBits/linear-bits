/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SettingsArea, SettingsNumber, SettingsText } from './IdeaSettingsControls';

afterEach(cleanup);

describe('board settings fields', () => {
  it('commits a typed value on Esc, which also closes the dialog', () => {
    const onCommit = vi.fn();
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    render(<SettingsText label="Caption" value="" onCommit={onCommit} />);
    const field = screen.getByRole('textbox', { name: 'Caption' });
    fireEvent.change(field, { target: { value: 'Board photo' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    window.removeEventListener('keydown', onWindowKey);
    expect(onCommit).toHaveBeenCalledWith('Board photo');
    expect(onWindowKey).toHaveBeenCalled();
  });

  it('commits multi-line text on Esc but not on a plain Enter', () => {
    const onCommit = vi.fn();
    render(<SettingsArea label="Program input" value="" onCommit={onCommit} />);
    const field = screen.getByRole('textbox', { name: 'Program input' });
    fireEvent.change(field, { target: { value: '1 2\n3' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onCommit).toHaveBeenCalledWith('1 2\n3');
  });

  it('clamps numbers, and a cleared number goes back to the saved value', () => {
    const onCommit = vi.fn();
    render(<SettingsNumber label="Seconds" value={30} min={5} max={120} onCommit={onCommit} />);
    const field = screen.getByRole('spinbutton', { name: 'Seconds' }) as HTMLInputElement;
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    expect(onCommit).not.toHaveBeenCalled();
    expect(field.value).toBe('30');
    fireEvent.change(field, { target: { value: '500' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onCommit).toHaveBeenCalledWith(120);
  });
});
