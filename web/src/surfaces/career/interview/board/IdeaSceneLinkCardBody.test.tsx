/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import type { IdeaNote } from './ideaBoardDocument';

vi.mock('./appEntities/sceneAdapter', () => ({
  sceneAdapter: { type: 'scene', label: 'Scene', href: () => null, search: vi.fn(async () => []) },
}));
vi.mock('./appEntities/appEntityStore', () => ({
  useAppEntity: vi.fn(() => ({ status: 'loading' })),
  refreshAppEntity: vi.fn(async () => undefined),
}));
vi.mock('./appEntities/appEntityAccess', () => ({
  useAppEntityAccess: () => ({ read: true, reason: null }),
  lockedLine: () => 'Locked',
}));

import { SCENE_LINK_NODE } from './IdeaSceneLinkCardBody';

const note = (meta: IdeaNote['meta']) => ({ meta }) as IdeaNote;

describe('scene-link meta from a peer', () => {
  it('reads a scene id named after an Object.prototype key as itself', () => {
    expect(SCENE_LINK_NODE.summary!(note({ sceneId: 'constructor' }))).toBe(
      'Scene Book scene constructor',
    );
  });

  it('clamps an oversized recall cue to its write limit', () => {
    const summary = SCENE_LINK_NODE.summary!(
      note({ sceneId: 'coin-change', sceneCue: 'c'.repeat(5000) }),
    );
    expect(summary).toBe(`Scene Book scene coin-change — ${'c'.repeat(200)}`);
  });
});
