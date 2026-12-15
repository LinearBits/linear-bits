/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RoomsStudio } from './RoomsStudio';
import { RoomsStudioContent } from './RoomsStudioContent';
import { STORAGE_KEYS } from '@/store/storageKeys';

vi.mock('./RoomScene', async () => {
  const React = await import('react');
  return { RoomScene: () => React.createElement('div', { 'data-testid': 'scene' }) };
});

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as WebGL2RenderingContext);
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

function openViewOptions() {
  fireEvent.click(screen.getByRole('button', { name: 'View options' }));
  return screen.getByRole('dialog', { name: 'View options' });
}

it('turns the stage overlays off from the view options and keeps the choice', () => {
  const first = render(<RoomsStudioContent />);
  expect(screen.getByRole('group', { name: 'Floor plan overlay' })).toBeTruthy();
  expect(screen.getByText(/Drag or Shift\+arrows to orbit/)).toBeTruthy();

  openViewOptions();
  fireEvent.click(screen.getByRole('switch', { name: 'Floor plan' }));
  fireEvent.click(screen.getByRole('switch', { name: 'Controls hint' }));
  expect(screen.getByRole('switch', { name: 'Floor plan' }).getAttribute('aria-checked')).toBe(
    'false',
  );
  expect(screen.queryByRole('group', { name: 'Floor plan overlay' })).toBeNull();
  expect(screen.queryByText(/Drag or Shift\+arrows to orbit/)).toBeNull();
  first.unmount();

  render(<RoomsStudioContent />);
  expect(screen.queryByRole('group', { name: 'Floor plan overlay' })).toBeNull();
  openViewOptions();
  fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
  expect(screen.getByRole('group', { name: 'Floor plan overlay' })).toBeTruthy();
});

it('toggles a view switch from its label', () => {
  render(<RoomsStudioContent />);
  const dialog = openViewOptions();
  const floorPlan = within(dialog).getByRole('switch', { name: 'Floor plan' });

  fireEvent.click(within(dialog).getByText('Floor plan'));
  expect(floorPlan.getAttribute('aria-checked')).toBe('false');
  expect(screen.queryByRole('group', { name: 'Floor plan overlay' })).toBeNull();
});

it('opens the loading outline at the remembered spacing', () => {
  window.localStorage.setItem(
    STORAGE_KEYS.ROOMS_STUDIO_VIEW,
    JSON.stringify({ density: 'compact' }),
  );
  render(<RoomsStudio />);
  const outline = screen.getByText('Opening the rooms…').closest('.rooms-studio');
  expect(outline?.getAttribute('data-density')).toBe('compact');
  expect(screen.getByRole('status').hasAttribute('aria-busy')).toBe(false);
});

it('names each world with its room count', () => {
  render(<RoomsStudioContent />);
  expect(screen.getByRole('button', { name: /^Algorithms House.* 24 rooms$/ })).toBeTruthy();
});

it('sets spacing, closes on Escape and leaves the arrow keys to the open popover', () => {
  const { container } = render(<RoomsStudioContent />);
  const studio = container.querySelector('.rooms-studio')!;
  expect(studio.getAttribute('data-density')).toBe('comfortable');

  const dialog = openViewOptions();
  const spacious = screen.getByRole('button', { name: 'Spacious' });
  fireEvent.click(spacious);
  expect(studio.getAttribute('data-density')).toBe('spacious');
  expect(spacious.getAttribute('aria-pressed')).toBe('true');

  fireEvent.keyDown(spacious, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();

  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'View options' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'View options' }));
});

it('closes the open view options with Escape from its trigger', () => {
  render(<RoomsStudioContent />);
  openViewOptions();
  const trigger = screen.getByRole('button', { name: 'View options' });
  trigger.focus();

  expect(fireEvent.keyDown(trigger, { key: 'Escape' })).toBe(true);
  expect(screen.queryByRole('dialog', { name: 'View options' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger);
});

it('closes view options without taking focus back as the user leaves the popover', () => {
  render(<RoomsStudioContent />);
  const dialog = openViewOptions();
  const option = within(dialog).getByRole('button', { name: 'Compact' });
  const world = screen.getByRole('button', { name: /^Algorithms House.* 24 rooms$/ });
  world.focus();
  fireEvent.focusOut(option, { relatedTarget: world });
  expect(screen.queryByRole('dialog', { name: 'View options' })).toBeNull();
  expect(document.activeElement).toBe(world);
});

it('keeps the solution code left to right on a right-to-left page', () => {
  const { container } = render(<RoomsStudioContent />);
  const code = container.querySelector('.rooms-studio__code-card pre');
  expect(code?.getAttribute('dir')).toBe('ltr');
});

it('hides the room index beside the guide and switches the guide to one column', () => {
  render(<RoomsStudioContent />);
  const index = screen.getByRole('button', { name: 'Room index' });
  expect(index.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('group', { name: 'Rooms in route order' })).toBeTruthy();

  fireEvent.click(index);
  expect(index.getAttribute('aria-pressed')).toBe('false');
  expect(screen.queryByRole('group', { name: 'Rooms in route order' })).toBeNull();
  expect(screen.queryByRole('searchbox', { name: 'Find a room' })).toBeNull();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy();

  const guide = screen.getByRole('region', { name: 'Room guide' });
  expect(guide.getAttribute('data-layout')).toBe('cards');
  fireEvent.click(screen.getByRole('button', { name: 'Single column' }));
  expect(guide.getAttribute('data-layout')).toBe('column');
  expect(screen.getByRole('button', { name: 'Single column' }).getAttribute('aria-pressed')).toBe(
    'true',
  );
});

it('counts search matches against the whole world', () => {
  render(<RoomsStudioContent />);
  fireEvent.change(screen.getByRole('searchbox', { name: 'Find a room' }), {
    target: { value: 'sliding' },
  });
  expect(screen.getByRole('group', { name: 'Rooms in route order' }).children).toHaveLength(1);
  expect(screen.getByText('1 of 24')).toBeTruthy();
});

it('jumps to the room search with "/" and leaves the key to fields being typed in', () => {
  render(<RoomsStudioContent />);
  const search = screen.getByRole('searchbox', { name: 'Find a room' });
  expect(search.getAttribute('aria-keyshortcuts')).toBe('/');

  const slash = fireEvent.keyDown(window, { key: '/' });
  expect(slash).toBe(false);
  expect(document.activeElement).toBe(search);

  fireEvent.change(search, { target: { value: 'sliding' } });
  expect(fireEvent.keyDown(search, { key: '/' })).toBe(true);
});

it('offers a way back from a search that matches no room', () => {
  render(<RoomsStudioContent />);
  const search = screen.getByRole('searchbox', { name: 'Find a room' });
  fireEvent.change(search, { target: { value: 'no room is called this' } });

  expect(screen.queryByRole('group', { name: 'Rooms in route order' })).toBeNull();
  expect(screen.getByText('No rooms match. Try another idea.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

  expect((search as HTMLInputElement).value).toBe('');
  expect(document.activeElement).toBe(search);
  expect(screen.getByRole('group', { name: 'Rooms in route order' }).children).toHaveLength(24);
});

it('keeps Quest progress in view above the guide while the room index is hidden', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);
  const guide = screen.getByRole('region', { name: 'Room guide' });
  expect(within(guide).queryByText(/0 \/ 24 doors opened\./)).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Room index' }));
  expect(within(guide).getByText(/0 \/ 24 doors opened\./)).toBeTruthy();
  expect(within(guide).getByRole('heading', { name: 'Recall challenge', level: 2 })).toBeTruthy();
});

it('keeps the room search in the address without adding history entries', async () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house&q=sliding');
  render(<RoomsStudioContent />);
  const search = screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement;
  expect(search.value).toBe('sliding');
  expect(screen.getByRole('group', { name: 'Rooms in route order' }).children).toHaveLength(1);

  const depth = window.history.length;
  fireEvent.change(search, { target: { value: 'heap' } });
  await waitFor(() => expect(new URLSearchParams(window.location.search).get('q')).toBe('heap'));
  expect(new URLSearchParams(window.location.search).get('palace')).toBe('algorithms-house');

  fireEvent.change(search, { target: { value: 'no room is called this' } });
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(new URLSearchParams(window.location.search).has('q')).toBe(false);
  expect(window.history.length).toBe(depth);
});

it('leaves the search behind on another world and brings it back with Back', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house&q=sliding');
  render(<RoomsStudioContent />);
  const before = `${window.location.pathname}${window.location.search}`;

  fireEvent.click(screen.getByRole('button', { name: /^Data Structures Cabin/ }));
  expect(new URLSearchParams(window.location.search).get('palace')).toBe('data-structures-cabin');
  expect(new URLSearchParams(window.location.search).has('q')).toBe(false);
  expect((screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement).value).toBe(
    '',
  );

  window.history.replaceState(null, '', before);
  fireEvent(window, new PopStateEvent('popstate'));
  expect((screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement).value).toBe(
    'sliding',
  );
  expect(screen.getByRole('group', { name: 'Rooms in route order' }).children).toHaveLength(1);
});

it('writes the room search to the address once typing rests', () => {
  vi.useFakeTimers();
  render(<RoomsStudioContent />);
  const search = screen.getByRole('searchbox', { name: 'Find a room' });
  const replace = vi.spyOn(window.history, 'replaceState');

  for (const value of ['s', 'sl', 'sli']) fireEvent.change(search, { target: { value } });
  expect(screen.getByRole('group', { name: 'Rooms in route order' }).children).toHaveLength(1);
  expect(new URLSearchParams(window.location.search).has('q')).toBe(false);

  act(() => vi.advanceTimersByTime(300));
  expect(new URLSearchParams(window.location.search).get('q')).toBe('sli');
  expect(replace).toHaveBeenCalledTimes(1);
});

it('never writes a search still being typed onto the page the learner moved to', () => {
  vi.useFakeTimers();
  render(<RoomsStudioContent />);
  fireEvent.change(screen.getByRole('searchbox', { name: 'Find a room' }), {
    target: { value: 'sliding' },
  });

  window.history.pushState(null, '', '/learn/plans');
  act(() => vi.advanceTimersByTime(300));
  expect(`${window.location.pathname}${window.location.search}`).toBe('/learn/plans');
});

it('keeps a search still being typed on the world it leaves, never on the next one', () => {
  vi.useFakeTimers();
  render(<RoomsStudioContent />);
  const replace = vi.spyOn(window.history, 'replaceState');
  fireEvent.change(screen.getByRole('searchbox', { name: 'Find a room' }), {
    target: { value: 'sliding' },
  });

  fireEvent.click(screen.getByRole('button', { name: /^Data Structures Cabin/ }));
  expect(replace).toHaveBeenCalledWith(
    null,
    '',
    expect.stringContaining('palace=algorithms-house&q=sliding'),
  );
  act(() => vi.advanceTimersByTime(300));
  expect(new URLSearchParams(window.location.search).get('palace')).toBe('data-structures-cabin');
  expect(new URLSearchParams(window.location.search).has('q')).toBe(false);
  expect((screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement).value).toBe(
    '',
  );
});
