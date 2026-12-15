import { describe, expect, it } from 'vitest';
import {
  resolveCanComment,
  resolveCommentsForYjsWrite,
  shouldApplyInitialYjsGraph,
  shouldWriteYjsAfterSeed,
} from './useCanvasDocSync';
import type { CanvasComment } from '../protocol/collabProtocol';

const pin = (id: string): CanvasComment => ({
  id,
  authorId: 'a',
  authorName: 'A',
  text: 'note',
  x: 0,
  y: 0,
  at: 1,
  replies: [],
  resolved: false,
});

describe('shouldApplyInitialYjsGraph', () => {
  it('protects a host starter workspace from an empty room on first sync', () => {
    expect(
      shouldApplyInitialYjsGraph({
        isHost: true,
        seeded: false,
        localNodeCount: 5,
        remoteNodeCount: 0,
      }),
    ).toBe(false);
  });

  it('protects a guest with local nodes from an empty room until the host seeds', () => {
    expect(
      shouldApplyInitialYjsGraph({
        isHost: false,
        seeded: false,
        localNodeCount: 5,
        remoteNodeCount: 0,
      }),
    ).toBe(false);
  });

  it('accepts an existing room graph and every graph after the initial seed', () => {
    expect(
      shouldApplyInitialYjsGraph({
        isHost: true,
        seeded: false,
        localNodeCount: 5,
        remoteNodeCount: 4,
      }),
    ).toBe(true);
    expect(
      shouldApplyInitialYjsGraph({
        isHost: true,
        seeded: true,
        localNodeCount: 5,
        remoteNodeCount: 0,
      }),
    ).toBe(true);
    expect(
      shouldApplyInitialYjsGraph({
        isHost: false,
        seeded: true,
        localNodeCount: 5,
        remoteNodeCount: 0,
      }),
    ).toBe(true);
    expect(
      shouldApplyInitialYjsGraph({
        isHost: false,
        seeded: false,
        localNodeCount: 0,
        remoteNodeCount: 0,
      }),
    ).toBe(true);
  });
});

describe('shouldWriteYjsAfterSeed', () => {
  it('blocks every write until Hocuspocus has synced the room doc', () => {
    expect(shouldWriteYjsAfterSeed({ synced: false, seeded: false, writeKind: 'full' })).toBe(
      false,
    );
    expect(shouldWriteYjsAfterSeed({ synced: false, seeded: true, writeKind: 'comments' })).toBe(
      false,
    );
  });

  it('blocks comments-only writes before the graph is seeded/synced', () => {
    expect(shouldWriteYjsAfterSeed({ synced: true, seeded: false, writeKind: 'comments' })).toBe(
      false,
    );
  });

  it('allows full-doc writes after sync so the host can seed an empty room', () => {
    expect(shouldWriteYjsAfterSeed({ synced: true, seeded: false, writeKind: 'full' })).toBe(true);
  });

  it('allows both write kinds after sync + seed', () => {
    expect(shouldWriteYjsAfterSeed({ synced: true, seeded: true, writeKind: 'comments' })).toBe(
      true,
    );
    expect(shouldWriteYjsAfterSeed({ synced: true, seeded: true, writeKind: 'full' })).toBe(true);
  });

  it('keeps comment writes available across a reconnect once previously seeded', () => {
    // seeded stays true while synced flickers — clearing it on disconnect used
    // to strand board-locked guests until the next graph observe.
    expect(shouldWriteYjsAfterSeed({ synced: false, seeded: true, writeKind: 'comments' })).toBe(
      false,
    );
    expect(shouldWriteYjsAfterSeed({ synced: true, seeded: true, writeKind: 'comments' })).toBe(
      true,
    );
  });
});

describe('resolveCommentsForYjsWrite', () => {
  it('preserves remote pins when local is still the pre-hydrate empty default', () => {
    const remote = [pin('c1'), pin('c2')];
    expect(resolveCommentsForYjsWrite({ local: [], remote, hydrated: false })).toEqual(remote);
  });

  it('publishes local comments after hydrate, including an intentional clear', () => {
    expect(
      resolveCommentsForYjsWrite({
        local: [],
        remote: [pin('c1')],
        hydrated: true,
      }),
    ).toEqual([]);
    expect(
      resolveCommentsForYjsWrite({
        local: [pin('c2')],
        remote: [pin('c1')],
        hydrated: true,
      }),
    ).toEqual([pin('c2')]);
  });

  it('allows seeding an empty room with empty comments', () => {
    expect(resolveCommentsForYjsWrite({ local: [], remote: [], hydrated: false })).toEqual([]);
  });
});

describe('resolveCanComment', () => {
  it('defaults from the role, so a call site that passes nothing is safe', () => {
    expect(resolveCanComment('guest')).toBe(true);
    expect(resolveCanComment('player')).toBe(true);
    expect(resolveCanComment('host')).toBe(true);
    expect(resolveCanComment(null)).toBe(true);
    expect(resolveCanComment('spectator')).toBe(false);
  });

  it('lets a caller narrow a writing seat but never widen a spectator', () => {
    expect(resolveCanComment('guest', false)).toBe(false);
    expect(resolveCanComment('spectator', true)).toBe(false);
  });

  it('refuses a guest on a locked board, whom the relay holds read-only', () => {
    expect(resolveCanComment('guest', true, true)).toBe(false);
    expect(resolveCanComment('player', undefined, true)).toBe(false);
    expect(resolveCanComment('host', undefined, true)).toBe(true);
    expect(resolveCanComment(null, undefined, true)).toBe(true);
  });
});
