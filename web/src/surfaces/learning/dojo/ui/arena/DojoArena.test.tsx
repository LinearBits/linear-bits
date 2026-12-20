/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { closeDojo, openDojo } from '@/store/dojo/dojoDialogStore';
import type { DojoNavLevel } from '../dojoNav';
import { DojoArena, type DojoArenaProps } from './DojoArena';

const GAME_ID = 'problem-arcade:prep-arrays-rotate-array';

const LEVELS: DojoNavLevel[] = [
  { id: 'arcade-1', title: 'Rotate by one', index: 0, unlocked: true, completed: true, stars: 3 },
  { id: 'arcade-2', title: 'Rotate by two', index: 1, unlocked: true, completed: false, stars: 0 },
  {
    id: 'arcade-3',
    title: 'Rotate by three',
    index: 2,
    unlocked: false,
    completed: false,
    stars: 0,
  },
];

function renderArena(overrides: Partial<DojoArenaProps> = {}) {
  const props: DojoArenaProps = {
    gameId: GAME_ID,
    levels: LEVELS,
    activeLevelId: 'arcade-2',
    onSelectLevel: vi.fn(),
    totalStars: 3,
    maxStars: 9,
    level: {
      title: 'Rotate by two',
      objective: 'Rotate 5 tiles right by 2.',
      lesson: 'Reverse everything first. Then reverse each part.',
      par: 6,
    },
    actions: 0,
    complete: false,
    status: null,
    board: <div>Board</div>,
    message: null,
    controls: [
      ['s', 'swap the two tiles under i and j'],
      ['.', 'close in — step both markers'],
    ],
    onKey: vi.fn(),
    onRestart: vi.fn(),
    ...overrides,
  };
  const view = render(<DojoArena {...props} />);
  return { ...props, ...view };
}

describe('DojoArena', () => {
  beforeEach(() => openDojo({ gameId: GAME_ID }));
  afterEach(() => {
    cleanup();
    closeDojo();
  });

  it('states the level, its goal and its par up front', () => {
    renderArena();
    expect(screen.getByRole('heading', { name: 'Rotate by two' })).toBeTruthy();
    expect(screen.getByText('Rotate 5 tiles right by 2.')).toBeTruthy();
    expect(screen.getByLabelText('0 moves, par 6. On pace for 3 of 3 stars.')).toBeTruthy();
    expect(screen.getByLabelText('Level 2 of 3: Rotate by two')).toBeTruthy();
  });

  it('hands a clicked keycap to the game without a window keydown the page would also read', () => {
    // A keydown dispatched on `window` has `window` as its target, so the page's
    // own shortcuts (presentation `f`, focus-canvas `c`, help `?`, canvas nudges)
    // could not tell it came from inside the dojo dialog.
    const props = renderArena({
      controls: [
        ['s', 'swap the two tiles under i and j'],
        ['f', 'fast hops two nodes'],
      ],
    });
    const pressed: string[] = [];
    const onKeyDown = (event: KeyboardEvent) => pressed.push(event.key);
    window.addEventListener('keydown', onKeyDown);
    fireEvent.click(screen.getByRole('button', { name: 's — swap the two tiles under i and j' }));
    fireEvent.click(screen.getByRole('button', { name: 'f — fast hops two nodes' }));
    window.removeEventListener('keydown', onKeyDown);
    expect(pressed).toEqual([]);
    expect(props.onKey).toHaveBeenNthCalledWith(1, 's');
    expect(props.onKey).toHaveBeenNthCalledWith(2, 'f');
  });

  it('lights a clicked keycap', () => {
    renderArena();
    const cap = screen.getByRole('button', { name: 's — swap the two tiles under i and j' });
    fireEvent.click(cap);
    expect(cap.getAttribute('data-hot')).toBe('true');
  });

  it('hands Space on a focused playfield to the game unless the playfield scrolls', () => {
    renderArena();
    const playfield = screen.getByRole('region', { name: 'Dojo playfield' });
    const pressed: string[] = [];
    const onKeyDown = (event: KeyboardEvent) => pressed.push(event.key);
    window.addEventListener('keydown', onKeyDown);
    playfield.focus();
    fireEvent.keyDown(playfield, { key: ' ' });
    expect(pressed).toEqual([' ']);

    Object.defineProperty(playfield, 'scrollHeight', { configurable: true, value: 900 });
    Object.defineProperty(playfield, 'clientHeight', { configurable: true, value: 300 });
    fireEvent.keyDown(playfield, { key: ' ' });
    fireEvent.keyDown(playfield, { key: 'PageDown' });
    window.removeEventListener('keydown', onKeyDown);
    expect(pressed).toEqual([' ']);
  });

  it('names the tab after the level on screen and restores it on the way out', () => {
    document.title = 'Recall Dojos · LinearBits';
    openDojo({ gameId: 'two-pointers' });
    const first = { title: 'First level', objective: 'Squeeze', lesson: 'Learn.', par: 1 };
    const { rerender, unmount, ...props } = renderArena({ gameId: 'two-pointers', level: first });
    expect(document.title).toBe('First level · Pincer · LinearBits');

    rerender(<DojoArena {...props} level={{ ...first, title: 'Second level' }} />);
    expect(document.title).toBe('Second level · Pincer · LinearBits');
    unmount();
    expect(document.title).toBe('Recall Dojos · LinearBits');
  });

  it('lets the stepper open unlocked levels and holds locked ones shut', () => {
    const props = renderArena();
    fireEvent.click(screen.getByRole('button', { name: 'Level 1: Rotate by one' }));
    expect(props.onSelectLevel).toHaveBeenCalledWith('arcade-1');
    const locked = screen.getByRole('button', {
      name: 'Level 3 — clear the level before it',
    }) as HTMLButtonElement;
    expect(locked.disabled).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Level 2: Rotate by two' }).getAttribute('aria-current'),
    ).toBe('step');
  });

  it('projects the stars the current move count is on pace for', () => {
    renderArena({ actions: 8 });
    expect(screen.getByLabelText('8 moves, par 6. On pace for 2 of 3 stars.')).toBeTruthy();
  });

  it('opens the full lesson and every key from How to play', () => {
    renderArena();
    const toggle = screen.getByRole('button', { name: 'How to play' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    const guide = screen.getByRole('complementary', { name: 'How to play' });
    expect(guide.textContent).toContain('Then reverse each part.');
    expect(guide.textContent).toContain('close in — step both markers');
  });

  it('restarts from the mission card', () => {
    const props = renderArena();
    fireEvent.click(screen.getByRole('button', { name: 'Restart level' }));
    expect(props.onRestart).toHaveBeenCalledOnce();
  });

  it('does not leave a mouse-clicked tool holding the next Enter or Space', () => {
    renderArena();
    const restart = screen.getByRole('button', { name: 'Restart level' });
    restart.focus();
    fireEvent.click(restart, { detail: 1 });
    expect(document.activeElement).not.toBe(restart);

    restart.focus();
    fireEvent.click(restart, { detail: 0 });
    expect(document.activeElement).toBe(restart);
  });

  it('offers the guided move until the level is complete', () => {
    const guidedAction = { key: 's', label: 's', action: 'swap the outer pair' };
    const props = renderArena({ guidedAction });
    fireEvent.click(screen.getByRole('button', { name: /Next.*swap the outer pair/ }));
    expect(props.onKey).toHaveBeenCalledWith('s');
    cleanup();
    renderArena({ guidedAction, complete: true });
    expect(screen.queryByRole('button', { name: /Next.*swap the outer pair/ })).toBeNull();
  });
});
