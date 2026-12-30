/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RoomsStudioContent } from './RoomsStudioContent';
import { PALACES } from '@linearbits/rooms-3d/rooms';
import { ROOMS_STUDIO_LOCAL_KEY } from '@/surfaces/learning/rooms-studio/useRoomsStudioAccountState';

vi.mock('./RoomScene', async () => {
  const React = await import('react');
  return {
    RoomScene: ({ active }: { active: boolean }) =>
      React.createElement('div', { 'data-testid': 'scene', 'data-active': String(active) }),
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'hidden');
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('pauses the scene outside the viewport and in hidden tabs, then resumes it', async () => {
  let notify!: IntersectionObserverCallback;
  const observe = vi.fn();
  const disconnect = vi.fn();
  class TestObserver {
    constructor(callback: IntersectionObserverCallback) {
      notify = callback;
    }
    observe = observe;
    disconnect = disconnect;
  }
  vi.stubGlobal('IntersectionObserver', TestObserver);
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({} as WebGL2RenderingContext);
  let hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

  const { unmount } = render(<RoomsStudioContent />);
  const scene = await screen.findByTestId('scene');
  expect(scene.getAttribute('data-active')).toBe('true');
  expect(observe).toHaveBeenCalledOnce();

  act(() =>
    notify([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver),
  );
  expect(scene.getAttribute('data-active')).toBe('false');
  act(() =>
    notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver),
  );
  expect(scene.getAttribute('data-active')).toBe('true');

  hidden = true;
  fireEvent(document, new Event('visibilitychange'));
  expect(scene.getAttribute('data-active')).toBe('false');
  hidden = false;
  fireEvent(document, new Event('visibilitychange'));
  expect(scene.getAttribute('data-active')).toBe('true');
  expect(disconnect).not.toHaveBeenCalled();
  unmount();
  expect(disconnect).toHaveBeenCalledOnce();
  const second = render(<RoomsStudioContent />);
  await screen.findByTestId('scene');
  expect(getContext).toHaveBeenCalledOnce();
  second.unmount();
});

it('renders the local Big O room when the public city is not configured', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as WebGL2RenderingContext);
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=big-o-city');
  render(<RoomsStudioContent />);

  expect(await screen.findByTestId('scene')).toBeTruthy();
  expect(
    screen.queryByText('The public city is unavailable. The room guide is ready below.'),
  ).toBeNull();
});

it('records the displayed room in the history entry before pushing a world change', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?theme=dark');
  const replace = vi.spyOn(window.history, 'replaceState');
  render(<RoomsStudioContent />);
  const original = PALACES[0]!;
  const next = PALACES.find((entry) => entry.id === 'data-structures-cabin')!;

  fireEvent.click(screen.getByRole('button', { name: new RegExp(next.name) }));

  const previousUrl = new URL(String(replace.mock.calls[0]?.[2]), window.location.href);
  expect(previousUrl.searchParams.get('palace')).toBe(original.id);
  expect(previousUrl.searchParams.get('chamber')).toBe(original.rooms[0]!.id);
  expect(previousUrl.searchParams.get('theme')).toBe('dark');
  expect(new URLSearchParams(window.location.search).get('palace')).toBe(next.id);
});

it('brings a floor-map selection into view in the stacked layout', () => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
  const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
  const scrollIntoView = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });

  try {
    render(<RoomsStudioContent />);
    fireEvent.click(screen.getByRole('button', { name: 'Living room: Sliding Window' }));

    const heading = screen.getByRole('heading', { name: 'Living room', level: 2 });
    expect(document.activeElement).toBe(heading);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(new URLSearchParams(window.location.search).get('chamber')).toBe('sliding-window');
  } finally {
    if (originalScroll) {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
  }
});

it('centers the selected world and room when the layout becomes horizontal', async () => {
  window.history.replaceState(
    null,
    '',
    '/learn/rooms-studio?palace=data-structures-cabin&chamber=matrix',
  );
  render(<RoomsStudioContent />);

  const worlds = screen.getByRole('navigation', { name: 'Choose a world' });
  const world = screen.getByRole('button', { name: /Data Structures Cabin 12 rooms/ });
  const rooms = screen.getByRole('group', { name: 'Rooms in route order' });
  const room = screen.getByRole('button', { name: '11 Quilt room Matrix' });
  rooms.style.display = 'flex';
  Object.defineProperties(worlds, { clientWidth: { value: 390 }, scrollWidth: { value: 1200 } });
  Object.defineProperty(world, 'clientWidth', { value: 240 });
  Object.defineProperty(rooms, 'clientWidth', { value: 360 });
  Object.defineProperty(room, 'clientWidth', { value: 220 });
  vi.spyOn(worlds, 'getBoundingClientRect').mockReturnValue({ left: 20 } as DOMRect);
  vi.spyOn(world, 'getBoundingClientRect').mockReturnValue({ left: 500 } as DOMRect);
  vi.spyOn(rooms, 'getBoundingClientRect').mockReturnValue({ left: 20 } as DOMRect);
  vi.spyOn(room, 'getBoundingClientRect').mockReturnValue({ left: 700 } as DOMRect);

  fireEvent(window, new Event('resize'));
  // Resize re-centering is coalesced to the next animation frame.
  await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

  expect(worlds.scrollLeft).toBe(405);
  expect(rooms.scrollLeft).toBe(610);
});

it('hides Quest answers until recall and keeps guest progress in this browser', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  const first = render(<RoomsStudioContent />);

  expect(screen.queryByText('Two Pointers')).toBeNull();
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect((screen.getByRole('button', { name: 'Next room' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  expect(
    (screen.getByRole('button', { name: 'Living room: locked' }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(screen.getByText(/Paired footprints begin/)).toBeTruthy();

  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: 'Two Pointers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  expect(screen.getAllByText('Two Pointers')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Study, then try again' }));
  expect(screen.getByRole('heading', { name: 'Two brass hands' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try recall again' }));
  expect(screen.queryByText('Two Pointers')).toBeNull();

  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: 'Two Pointers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'I recalled it — open the door' }));
  expect(JSON.parse(window.localStorage.getItem(ROOMS_STUDIO_LOCAL_KEY) ?? 'null')).toMatchObject({
    owner: 'guest',
    state: { quest: { contentVersion: 'algorithms-quest-v1', completedCount: 1 } },
  });
  expect((screen.getByRole('button', { name: 'Next room' }) as HTMLButtonElement).disabled).toBe(
    false,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Next room' }));
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('q-sliding-window');
  expect(screen.queryByText('Sliding Window')).toBeNull();
  first.unmount();

  render(<RoomsStudioContent />);
  expect(screen.getByText(/1 \/ 24 doors opened/)).toBeTruthy();
  expect(screen.getByText(/Progress is saved in this browser\./)).toBeTruthy();
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('q-sliding-window');
  expect(screen.queryByText('Sliding Window')).toBeNull();
  expect((screen.getByRole('button', { name: 'Next room' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
});

it('routes a locked Quest deep link to the first unopened room', () => {
  window.history.replaceState(
    null,
    '',
    '/learn/rooms-studio?palace=algorithms-quest&chamber=q-divide-and-conquer',
  );
  render(<RoomsStudioContent />);

  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('q-two-pointers');
  expect(screen.queryByText('Divide and Conquer')).toBeNull();
});

it('limits the catalog to one floor and navigates the filtered results', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  render(<RoomsStudioContent />);
  const list = screen.getByRole('group', { name: 'Rooms in route order' });
  const palace = PALACES.find((entry) => entry.id === 'algorithms-house')!;
  const floor = palace.rooms.filter((entry) => entry.floorId === palace.rooms[0]!.floorId);
  fireEvent.click(screen.getByRole('button', { name: 'This floor only' }));
  const buttons = list.querySelectorAll('button');
  expect(buttons).toHaveLength(floor.length);
  fireEvent.keyDown(buttons[0]!, { key: 'End' });
  expect(document.activeElement).toBe(buttons[buttons.length - 1]);
  fireEvent.click(screen.getByRole('button', { name: 'Random room' }));
  const room = new URLSearchParams(window.location.search).get('chamber');
  expect(floor.slice(1).map((entry) => entry.id)).toContain(room);
});

it('steps through matching rooms without changing the regular route controls', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  render(<RoomsStudioContent />);
  const palace = PALACES.find((entry) => entry.id === 'algorithms-house')!;
  const floor = palace.rooms.filter((entry) => entry.floorId === palace.rooms[0]!.floorId);
  fireEvent.click(screen.getByRole('button', { name: 'This floor only' }));
  const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Next match' });
  const previous = screen.getByRole<HTMLButtonElement>('button', { name: 'Previous match' });
  expect(previous.disabled).toBe(true);
  fireEvent.click(next);
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe(floor[1]!.id);
  expect(screen.getByText(/Match 2 of/)).toBeTruthy();
  fireEvent.click(previous);
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe(floor[0]!.id);
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.queryByRole('button', { name: 'Next match' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Find a room' }));
});

it('walks the route with the arrow keys, the route strip, and the walk-on card', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  render(<RoomsStudioContent />);
  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Previous room' }).hasAttribute('disabled')).toBe(true);

  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy();
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('sliding-window');

  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();

  const search = screen.getByRole('searchbox', { name: 'Find a room' });
  search.focus();
  fireEvent.keyDown(search, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Go to room 3: Kitchen counter' }));
  expect(screen.getByRole('heading', { name: 'Kitchen counter', level: 2 })).toBeTruthy();
  expect(
    screen
      .getByRole('button', { name: 'Go to room 3: Kitchen counter' })
      .getAttribute('aria-current'),
  ).toBe('step');

  expect(screen.getByRole('heading', { name: 'Through to the Post room' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Step into Post room' }));
  expect(screen.getByRole('heading', { name: 'Post room', level: 2 })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next room' }).getAttribute('title')).toBe(
    'Next room: Laundry room (→)',
  );
});

it('steps rooms without stacking history and leaves the arrows to an open dialog', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  render(<RoomsStudioContent />);
  const depth = window.history.length;

  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.click(screen.getByRole('button', { name: 'Next room' }));
  expect(screen.getByRole('heading', { name: 'Kitchen counter', level: 2 })).toBeTruthy();
  expect(window.history.length).toBe(depth);

  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  const button = document.createElement('button');
  dialog.appendChild(button);
  document.body.appendChild(dialog);
  fireEvent.keyDown(button, { key: 'ArrowRight' });
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(screen.getByRole('heading', { name: 'Kitchen counter', level: 2 })).toBeTruthy();
  dialog.remove();
});

it('does not repeat an article in the next-room heading', () => {
  window.history.replaceState(
    null,
    '',
    '/learn/rooms-studio?palace=graph-manor&chamber=graph-manor-arrival',
  );
  render(<RoomsStudioContent />);

  expect(screen.getByRole('heading', { name: 'Through to the Ripple Gallery' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Step into The Ripple Gallery' })).toBeTruthy();
});

it('keeps locked Quest doors closed from the route strip and shows scene cues once opened', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);

  const locked = screen.getByRole('button', { name: 'Go to room 2: Living room' });
  expect(locked.hasAttribute('disabled')).toBe(true);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Front hall', level: 2 })).toBeTruthy();
  expect(screen.queryByText('Signature props')).toBeNull();

  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: 'Two Pointers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'I recalled it — open the door' }));

  expect(screen.getByRole('list', { name: 'Signature props' }).children).toHaveLength(3);
  expect(screen.getByText(/When mastered/)).toBeTruthy();
  expect(locked.hasAttribute('disabled')).toBe(false);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy();
});

it('opens every Quest door in order and keeps the next door locked until recall', () => {
  const quest = PALACES.find((palace) => palace.id === 'algorithms-quest')!;
  expect(quest.rooms).toHaveLength(24);
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);

  for (const room of quest.rooms) {
    expect(screen.getByRole('heading', { name: room.room, level: 2 })).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('chamber')).toBe(room.id);
    expect(screen.getByText(room.scene!.entryCue)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next room' }).hasAttribute('disabled')).toBe(true);

    fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
      target: { value: room.title },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
    expect(screen.getByText('The pattern:').parentElement?.textContent).toContain(room.title);
    fireEvent.click(screen.getByRole('button', { name: 'I recalled it — open the door' }));

    const next = quest.rooms[room.order];
    expect(screen.getByRole('button', { name: 'Next room' }).hasAttribute('disabled')).toBe(!next);
    if (next) {
      expect(
        screen
          .getByRole('button', { name: `Go to room ${next.order}: ${next.room}` })
          .hasAttribute('disabled'),
      ).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Next room' }));
    }
  }

  expect(screen.getByText(/24\s*\/\s*24 doors opened/)).toBeTruthy();
});

it('moves focus through the Quest recall and onto the guide once the door opens', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);
  const answer = screen.getByRole('textbox', { name: 'Pattern name' });
  expect(answer.getAttribute('spellcheck')).toBe('false');

  fireEvent.change(answer, { target: { value: 'Two Pointers' } });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'I recalled it — open the door' }),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Study, then try again' }));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try recall again' }));

  fireEvent.click(screen.getByRole('button', { name: 'Try recall again' }));
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Pattern name' }));

  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: 'Two Pointers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'I recalled it — open the door' }));
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: 'Room guide', level: 2 }),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Next room' }));
  expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Pattern name' }));
});

it('names the room a step arrives in and marks the step keys on the route buttons', async () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  render(<RoomsStudioContent />);
  const previous = screen.getByRole('button', { name: 'Previous room' });
  const next = screen.getByRole('button', { name: 'Next room' });
  expect(previous.getAttribute('aria-keyshortcuts')).toBe('ArrowLeft');
  expect(next.getAttribute('aria-keyshortcuts')).toBe('ArrowRight');

  fireEvent.click(next);
  await waitFor(() =>
    expect(document.querySelector('[data-announcer="polite"]')?.textContent).toBe(
      'Living room, room 2 of 24.',
    ),
  );

  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  await waitFor(() =>
    expect(document.querySelector('[data-announcer="polite"]')?.textContent).toBe(
      'Front hall, room 1 of 24.',
    ),
  );
});

it('hands focus to the other route button when a step reaches either end', () => {
  const palace = PALACES.find((entry) => entry.id === 'algorithms-house')!;
  const beforeLast = palace.rooms[palace.rooms.length - 2]!;
  window.history.replaceState(
    null,
    '',
    `/learn/rooms-studio?palace=algorithms-house&chamber=${palace.rooms[1]!.id}`,
  );
  render(<RoomsStudioContent />);
  const previous = screen.getByRole('button', { name: 'Previous room' }) as HTMLButtonElement;
  const next = screen.getByRole('button', { name: 'Next room' }) as HTMLButtonElement;

  previous.focus();
  fireEvent.click(previous);
  expect(previous.disabled).toBe(true);
  expect(document.activeElement).toBe(next);

  fireEvent.click(
    screen.getByRole('button', { name: `Go to room ${beforeLast.order}: ${beforeLast.room}` }),
  );
  next.focus();
  fireEvent.click(next);
  expect(next.disabled).toBe(true);
  expect(document.activeElement).toBe(previous);
});

it('moves focus to the recall challenge when the walk-on card leads to an unopened door', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: 'Two Pointers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'I recalled it — open the door' }));

  const walkOn = screen.getByRole('button', { name: /^Step into / });
  walkOn.focus();
  fireEvent.click(walkOn);
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: 'Recall challenge', level: 2 }),
  );
});

it('searches and moves through indexed rooms before opening the selected result', () => {
  render(<RoomsStudioContent />);
  const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Find a room' });
  fireEvent.change(search, { target: { value: 'sliding' } });
  fireEvent.keyDown(search, { key: 'ArrowDown' });
  expect(document.activeElement?.tagName).toBe('BUTTON');
  expect(document.activeElement?.textContent).toContain('Sliding Window');
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.activeElement).toBe(search);
  fireEvent.keyDown(search, { key: 'Enter' });
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('sliding-window');
  fireEvent.click(screen.getByRole('button', { name: 'Clear room search' }));
  expect(search.value).toBe('');
  expect(document.activeElement).toBe(search);
});

it('temporarily reveals a hidden index for slash search, without changing saved preferences', () => {
  render(<RoomsStudioContent />);
  const options = screen.getByRole('button', { name: 'View options' });
  fireEvent.click(options);
  fireEvent.click(screen.getByRole('switch', { name: 'Room index' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(document.activeElement).toBe(options);
  expect(screen.queryByRole('searchbox')).toBeNull();
  fireEvent.keyDown(window, { key: '/' });
  const input = screen.getByRole<HTMLInputElement>('searchbox');
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'search text' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input.value).toBe('');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(document.activeElement).toBe(options);
  fireEvent.click(options);
  expect(screen.getByRole('switch', { name: 'Room index' }).getAttribute('aria-checked')).toBe(
    'false',
  );
});
