/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { hasJoinedRoom, rememberJoinedRoom, resetJoinedRooms } from './joinedRooms';

afterEach(() => resetJoinedRooms());

describe('joined rooms', () => {
  it('remembers a synced room across reloads, per room', () => {
    expect(hasJoinedRoom('interview:s1')).toBe(false);
    rememberJoinedRoom('interview:s1');
    expect(hasJoinedRoom('interview:s1')).toBe(true);
    expect(hasJoinedRoom('interview:s2')).toBe(false);
    expect(hasJoinedRoom(null)).toBe(false);
  });

  it('keeps the most recent rooms and survives a corrupt record', () => {
    for (let i = 0; i < 105; i += 1) rememberJoinedRoom(`room-${i}`);
    expect(hasJoinedRoom('room-104')).toBe(true);
    expect(hasJoinedRoom('room-0')).toBe(false);
    localStorage.setItem('linear-pad:collab-joined-rooms', '{not json');
    expect(hasJoinedRoom('room-104')).toBe(false);
    rememberJoinedRoom('room-a');
    expect(hasJoinedRoom('room-a')).toBe(true);
  });
});
