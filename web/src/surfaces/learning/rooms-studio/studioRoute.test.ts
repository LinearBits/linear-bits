/** @vitest-environment happy-dom */
import { afterEach, expect, it } from 'vitest';
import { PALACES } from '@linearbits/rooms-3d/rooms';
import {
  entryRoom,
  filterRooms,
  QUEST,
  reachableSelection,
  roomAccess,
  roomCue,
  queryFromUrl,
  roomNumber,
  urlNamesRoom,
  urlWithQuery,
  urlWithRoom,
  walkHeading,
} from './studioRoute';

const house = PALACES.find((palace) => palace.id === 'algorithms-house')!;

afterEach(() => window.history.replaceState(null, '', '/'));

it('hides Quest answers behind door cues and opens every other world', () => {
  const [first, second, third] = QUEST.rooms;
  expect(roomAccess(QUEST, first!, 2)).toBe('open');
  expect(roomCue(QUEST, first!, 2)).toBe(first!.title);
  expect(roomCue(QUEST, second!, 2)).toBe('name the pattern');
  expect(roomCue(QUEST, third!, 2)).toBe('locked');
  expect(roomCue(house, house.rooms.at(-1)!, house.rooms.length)).toBe(house.rooms.at(-1)!.title);
});

it('keeps a Quest selection at the first unopened door and opens worlds on their entry room', () => {
  expect(reachableSelection(QUEST, QUEST.rooms[5]!, 1).room.id).toBe(QUEST.rooms[1]!.id);
  expect(reachableSelection(house, house.rooms[5]!, 0).room.id).toBe(house.rooms[5]!.id);
  expect(entryRoom(QUEST, 3).id).toBe(QUEST.rooms[3]!.id);
  expect(entryRoom(QUEST, 99).id).toBe(QUEST.rooms.at(-1)!.id);
  expect(entryRoom(house, 3).id).toBe(house.rooms[0]!.id);
});

it('writes the chamber key and keeps other params, including the collab room code', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?room=live-code&theme=dark#top');
  expect(urlNamesRoom()).toBe(false);
  const url = new URL(urlWithRoom('algorithms-house', 'sliding-window'), window.location.href);
  expect(url.searchParams.get('palace')).toBe('algorithms-house');
  expect(url.searchParams.get('chamber')).toBe('sliding-window');
  expect(url.searchParams.get('room')).toBe('live-code');
  expect(url.searchParams.get('theme')).toBe('dark');
  expect(url.hash).toBe('#top');

  window.history.replaceState(null, '', '/learn/rooms-studio?chamber=');
  expect(urlNamesRoom()).toBe(false);
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=graph-manor');
  expect(urlNamesRoom()).toBe(true);
});

it('finds rooms by pattern, room name, memory object or archetype, ignoring case and edges', () => {
  const sliding = house.rooms.find((room) => room.id === 'sliding-window')!;
  expect(filterRooms(house.rooms, '')).toBe(house.rooms);
  expect(filterRooms(house.rooms, '   ')).toBe(house.rooms);
  expect(filterRooms(house.rooms, '  SLIDING ')).toEqual([sliding]);
  expect(filterRooms(house.rooms, sliding.room.toUpperCase())).toContain(sliding);
  expect(filterRooms(house.rooms, sliding.anchor)).toContain(sliding);
  expect(filterRooms(house.rooms, sliding.archetype)).toContain(sliding);
  expect(filterRooms(house.rooms, 'no room is called this')).toEqual([]);
});

it('formats room numbers and walk-on headings', () => {
  expect(roomNumber(3)).toBe('03');
  expect(roomNumber(12)).toBe('12');
  expect(walkHeading('Post room')).toBe('Through to the Post room');
  expect(walkHeading('The Ripple Gallery')).toBe('Through to the Ripple Gallery');
});

it('sets, keeps and drops the room search beside the other params', () => {
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=graph-manor&theme=dark#top');
  expect(queryFromUrl()).toBe('');
  expect(urlWithQuery('two pointers')).toBe(
    '/learn/rooms-studio?palace=graph-manor&theme=dark&q=two+pointers#top',
  );

  window.history.replaceState(null, '', urlWithQuery('heap'));
  expect(queryFromUrl()).toBe('heap');
  expect(new URL(urlWithQuery('   '), window.location.href).searchParams.has('q')).toBe(false);
  expect(
    new URL(
      urlWithRoom('graph-manor', 'graph-manor-arrival'),
      window.location.href,
    ).searchParams.get('q'),
  ).toBe('heap');
  expect(
    new URL(
      urlWithRoom('algorithms-house', 'two-pointers', ''),
      window.location.href,
    ).searchParams.has('q'),
  ).toBe(false);
});

it('names the world on show beside a search on an address that names no room', () => {
  const palace = PALACES.find((entry) => entry.id === 'graph-manor')!;
  const shown = { palace, room: palace.rooms[1]! };
  window.history.replaceState(null, '', '/learn/rooms-studio?room=ABCD');
  const params = new URL(urlWithQuery('heap', shown), window.location.href).searchParams;
  expect(params.get('palace')).toBe('graph-manor');
  expect(params.get('chamber')).toBe(palace.rooms[1]!.id);
  expect(params.get('room')).toBe('ABCD');
  expect(params.get('q')).toBe('heap');

  expect(urlWithQuery('', shown)).toBe('/learn/rooms-studio?room=ABCD');
  window.history.replaceState(null, '', '/learn/rooms-studio?palace=algorithms-house');
  expect(urlWithQuery('heap', shown)).toBe('/learn/rooms-studio?palace=algorithms-house&q=heap');
});
