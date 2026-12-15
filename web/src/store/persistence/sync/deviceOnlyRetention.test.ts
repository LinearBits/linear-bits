/** @vitest-environment happy-dom */
import { expect, it, vi } from 'vitest';
import { createDeviceOnlyRetention } from './deviceOnlyRetention';

let owner = 'profile-a';
vi.mock('../learningEventQueue', () => ({ learningEventQueueScope: () => owner }));

it('keeps only newer over-limit content for the profile that saved it', () => {
  const drafts = createDeviceOnlyRetention('test-drafts', 4);
  const notes = createDeviceOnlyRetention('test-notes', 4);
  drafts.mark(true);
  expect(notes.forPull()).toBeNull();
  owner = 'profile-b';
  expect(drafts.forPull()).toBeNull();
  owner = 'profile-a';
  const keep = createDeviceOnlyRetention('test-drafts', 4).forPull()!;
  expect(keep('éé', 5)).toBe(false);
  expect(keep('ééx', 5, 4, 4)).toBe(true);
  expect(keep('ééx', 5, 5)).toBe(false);
  expect(keep('ééx', 5, 4, 5)).toBe(false);
  drafts.mark(false);
  expect(drafts.forPull()).toBeNull();
});
