/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PALACES } from '@linearbits/rooms-3d/rooms';
import { RoomsStudioContent } from './RoomsStudioContent';
import { pushAppUrl } from '@/hooks/appRoute';

const saved = vi.hoisted(() => ({
  completedCount: 0,
  lastRoom: null as { palaceId: string; roomId: string } | null,
  hydrationVersion: 0,
  status: 'loading',
  completeQuestRoom: vi.fn(),
  rememberRoom: vi.fn(),
  retry: vi.fn(),
}));
const personalization = vi.hoisted(() => ({
  canMark: false,
  canSave: true,
  savesToAccount: false,
  needsSignIn: true,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(),
}));

vi.mock('@/surfaces/learning/rooms-studio/useRoomsStudioAccountState', () => ({
  useRoomsStudioAccountState: () => saved,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
vi.mock('./RoomScene', async () => {
  const React = await import('react');
  return { RoomScene: () => React.createElement('div', { 'data-testid': 'scene' }) };
});

afterEach(() => {
  cleanup();
  saved.completedCount = 0;
  saved.lastRoom = null;
  saved.hydrationVersion = 0;
  saved.status = 'loading';
  saved.rememberRoom.mockClear();
  saved.retry.mockClear();
  personalization.canMark = false;
  personalization.canSave = true;
  personalization.savesToAccount = false;
  personalization.needsSignIn = true;
  personalization.pending = false;
  personalization.planUnresolved = false;
  personalization.requireAccount.mockClear();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

it('resumes the Pro account room on a plain Rooms Studio visit', async () => {
  window.history.replaceState(null, '', '/learn/rooms-studio');
  const palace = PALACES.find((entry) => entry.id === 'algorithms-house')!;
  const chosen = palace.rooms[1]!;
  const page = render(<RoomsStudioContent />);
  saved.lastRoom = { palaceId: palace.id, roomId: chosen.id };
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  page.rerender(<RoomsStudioContent />);

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: chosen.room, level: 2 })).toBeTruthy(),
  );
  expect(saved.rememberRoom).not.toHaveBeenCalled();
});

it('keeps the world picked in the Memory hub when saved progress names another one', async () => {
  window.history.replaceState(null, '', '/learn/memory/worlds/algorithms-quest?kind=3d');
  const quest = PALACES.find((entry) => entry.id === 'algorithms-quest')!;
  const page = render(<RoomsStudioContent forcedWorldId={quest.id} focusedStage />);
  saved.lastRoom = { palaceId: 'data-structures-cabin', roomId: 'stack' };
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  page.rerender(<RoomsStudioContent forcedWorldId={quest.id} focusedStage />);

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: quest.rooms[0]!.room, level: 2 })).toBeTruthy(),
  );
  expect(new URLSearchParams(window.location.search).get('palace')).toBe(quest.id);
});

it('keeps a Quest deep link until Pro progress loads, then opens its saved door', async () => {
  window.history.replaceState(
    null,
    '',
    '/learn/rooms-studio?palace=algorithms-quest&chamber=q-sliding-window',
  );
  const page = render(<RoomsStudioContent />);
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('q-sliding-window');
  saved.completedCount = 1;
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  page.rerender(<RoomsStudioContent />);

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy(),
  );
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('q-sliding-window');
});

it('keeps the selected Pro Quest room on a plain route visit and resumes it after remount', async () => {
  window.history.replaceState(
    null,
    '',
    '/learn/rooms-studio?palace=algorithms-quest&chamber=q-sliding-window',
  );
  saved.completedCount = 1;
  saved.lastRoom = { palaceId: 'algorithms-quest', roomId: 'q-sliding-window' };
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  const page = render(<RoomsStudioContent />);

  pushAppUrl('/learn/rooms-studio');
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy(),
  );
  expect(saved.rememberRoom).not.toHaveBeenCalled();

  page.unmount();
  render(<RoomsStudioContent />);
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy(),
  );
  expect(new URLSearchParams(window.location.search).get('palace')).toBe('algorithms-quest');
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe('q-sliding-window');
});

it('starts the recall afresh when loaded Pro progress moves the Quest to another door', async () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  const page = render(<RoomsStudioContent />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: 'two pointers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  expect(screen.getByText('You wrote:')).toBeTruthy();

  saved.completedCount = 1;
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  page.rerender(<RoomsStudioContent />);

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Living room', level: 2 })).toBeTruthy(),
  );
  expect(screen.queryByText('You wrote:')).toBeNull();
  expect((screen.getByRole('textbox', { name: 'Pattern name' }) as HTMLInputElement).value).toBe(
    '',
  );
});

it('returns to the first quest room when Pro progress becomes temporary', async () => {
  const quest = PALACES.find((entry) => entry.id === 'algorithms-quest')!;
  const first = quest.rooms[0]!;
  const second = quest.rooms[1]!;
  window.history.replaceState(
    null,
    '',
    `/learn/rooms-studio?palace=${quest.id}&chamber=${second.id}`,
  );
  saved.completedCount = 1;
  saved.status = 'saved';
  const page = render(<RoomsStudioContent />);
  expect(screen.getByRole('heading', { name: second.room, level: 2 })).toBeTruthy();

  saved.completedCount = 0;
  saved.status = 'temporary';
  page.rerender(<RoomsStudioContent />);

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: first.room, level: 2 })).toBeTruthy(),
  );
  expect(new URLSearchParams(window.location.search).get('chamber')).toBe(first.id);
});

it('offers the account with Pro beside Quest progress and a room kept in this browser', () => {
  saved.status = 'local';
  personalization.needsSignIn = true;
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  const page = render(<RoomsStudioContent />);

  expect(screen.getByText(/Progress is saved in this browser\./)).toBeTruthy();
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Sign in and get Pro to save your Quest progress to your account',
    }),
  );
  expect(personalization.requireAccount).toHaveBeenCalledTimes(1);

  personalization.needsSignIn = false;
  page.rerender(<RoomsStudioContent />);
  fireEvent.click(
    screen.getByRole('button', { name: 'Get Pro to save your Quest progress to your account' }),
  );
  expect(personalization.requireAccount).toHaveBeenCalledTimes(2);

  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  page.unmount();
  render(<RoomsStudioContent />);
  fireEvent.click(
    screen.getByRole('button', { name: 'Get Pro to save your room to your account' }),
  );
  expect(personalization.requireAccount).toHaveBeenCalledTimes(3);
});

it('lets a Pro learner on "keep on this device" change it instead of selling Pro', () => {
  saved.status = 'local';
  personalization.canMark = true;
  personalization.needsSignIn = false;
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);

  expect(screen.getByText('Kept on this device, as you chose.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Change' }).getAttribute('href')).toBe('/profile#data');
  expect(screen.queryByRole('button', { name: /Get Pro/ })).toBeNull();
});

it('offers no save hint while progress cannot be saved yet', () => {
  saved.status = 'temporary';
  personalization.canSave = false;
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-quest');
  render(<RoomsStudioContent />);

  expect(screen.getByText(/Progress lasts for this visit\./)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /to your account/ })).toBeNull();
});

it('moves the save state and Pro offer above the guide while the room index is hidden', () => {
  saved.status = 'save-error';
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  const page = render(<RoomsStudioContent />);
  fireEvent.click(screen.getByRole('button', { name: 'Room index' }));

  expect(screen.getByText('Your saved room could not be synced.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(saved.retry).toHaveBeenCalledTimes(1);

  saved.status = 'local';
  page.rerender(<RoomsStudioContent />);
  expect(screen.queryByText('Your saved room could not be synced.')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Sign in and get Pro to save your room to your account' }),
  ).toBeTruthy();
});

it('keeps focus where it is when a door that never saved is left behind', () => {
  const quest = PALACES.find((entry) => entry.id === 'algorithms-quest')!;
  const door = quest.rooms[2]!;
  window.history.replaceState(
    null,
    '',
    `/learn/rooms-studio?palace=${quest.id}&chamber=${door.id}`,
  );
  saved.completedCount = 2;
  saved.status = 'saved';
  render(<RoomsStudioContent />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Pattern name' }), {
    target: { value: door.title },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Compare answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'I recalled it — open the door' }));
  expect(saved.completeQuestRoom).toHaveBeenCalledWith(door.order);

  const previous = screen.getByRole('button', { name: 'Previous room' });
  previous.focus();
  fireEvent.click(previous);
  expect(screen.getByRole('heading', { name: quest.rooms[1]!.room, level: 2 })).toBeTruthy();
  expect(document.activeElement).toBe(previous);
});

it('drops the room search when saved progress opens another world', async () => {
  const home = PALACES[0]!;
  const other = PALACES.find((entry) => entry.id !== home.id && entry.id !== 'algorithms-quest')!;
  window.history.replaceState(null, '', '/learn/rooms-studio?q=hall');
  const page = render(<RoomsStudioContent />);
  expect((screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement).value).toBe(
    'hall',
  );

  saved.lastRoom = { palaceId: other.id, roomId: other.rooms[0]!.id };
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  page.rerender(<RoomsStudioContent />);

  await waitFor(() =>
    expect(screen.getByRole('heading', { name: other.rooms[0]!.room, level: 2 })).toBeTruthy(),
  );
  expect((screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement).value).toBe(
    '',
  );
  expect(new URLSearchParams(window.location.search).has('q')).toBe(false);
});

it('keeps a search typed in the resumed world through a reload', async () => {
  const other = PALACES.find(
    (entry) => entry.id !== PALACES[0]!.id && entry.id !== 'algorithms-quest',
  )!;
  window.history.replaceState(null, '', '/learn/rooms-studio');
  const page = render(<RoomsStudioContent />);
  saved.lastRoom = { palaceId: other.id, roomId: other.rooms[1]!.id };
  saved.hydrationVersion = 1;
  saved.status = 'saved';
  page.rerender(<RoomsStudioContent />);
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: other.rooms[1]!.room, level: 2 })).toBeTruthy(),
  );

  fireEvent.change(screen.getByRole('searchbox', { name: 'Find a room' }), {
    target: { value: 'room' },
  });
  await waitFor(() => expect(new URLSearchParams(window.location.search).get('q')).toBe('room'));
  expect(new URLSearchParams(window.location.search).get('palace')).toBe(other.id);
  page.unmount();

  render(<RoomsStudioContent />);
  expect(screen.getByRole('heading', { name: other.rooms[1]!.room, level: 2 })).toBeTruthy();
  expect((screen.getByRole('searchbox', { name: 'Find a room' }) as HTMLInputElement).value).toBe(
    'room',
  );
});
