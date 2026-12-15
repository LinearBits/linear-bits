/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/surfaces/collaboration/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/collaboration/realtime')>()),
  useGameRoomOptional: () => null,
}));

import { SessionControl } from './SessionControl';

const nextFrame = () =>
  act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('SessionControl focus', () => {
  it('keeps focus in the room code field while the code is erased', async () => {
    render(<SessionControl />);
    fireEvent.click(screen.getByRole('button', { name: 'Go live' }));
    await nextFrame();
    const code = screen.getByRole('textbox', { name: 'ROOM CODE' });
    code.focus();
    fireEvent.change(code, { target: { value: 'AB' } });
    await nextFrame();
    fireEvent.change(code, { target: { value: '' } });
    await nextFrame();
    expect(document.activeElement).toBe(code);
  });

  it('wraps Tab inside the session panel', async () => {
    render(<SessionControl />);
    fireEvent.click(screen.getByRole('button', { name: 'Go live' }));
    await nextFrame();
    const dialog = screen.getByRole('dialog');
    const stops = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input')];
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});
