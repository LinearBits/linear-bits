import { describe, expect, it } from 'vitest';
import type { MemoryRoomSceneSpec } from './decoder/types';
import { DEPTH_SCENE_TITLE, depthSceneOf, withDepthScene } from './depthRoomScene';
import { withAuthorBeastDepthScene } from './localAuthorBeastDepthRooms';
import { depthRoomLookup, depthRoomLookupItemIds } from './localDepthRoomLookup';
import { withDepthRoomSpec } from './localDepthRoomSpecs';

const base = {
  key: 'two-sum:plate',
  assetPath: 'memory-room-previews/plate.png',
  title: 'Two Sum',
  roomName: 'Two Sum',
  kindLabel: 'Problem room',
  encoding: 'base encoding',
  route: 'Memory House / Problem room / Two Sum',
  ordinal: 1,
  total: 2,
  hasMotion: false,
  imageWidth: 1672,
  imageHeight: 941,
} as unknown as MemoryRoomSceneSpec;

describe('depth room scenes served as data', () => {
  it.each(['prep-arrays-two-sum', 'prep-sorting-3sum'])(
    '%s: laying the served overlay builds the authoring scene under its spec',
    (itemId) => {
      const second = depthRoomLookup(itemId)?.second;
      if (!second) throw new Error(`${itemId} has no second-solution room`);
      const overlay = depthSceneOf(second);
      if (!overlay) throw new Error(`${itemId} carries no scene`);
      const served = JSON.parse(JSON.stringify(overlay));
      expect(withDepthScene(base, served, second.name)).toEqual({
        ...withAuthorBeastDepthScene(base, itemId, second.id),
        ...withDepthRoomSpec({}, second),
      });
    },
  );

  it('fills the title placeholder from the scene, else from the door', () => {
    const overlay = { probe: { identity: `${DEPTH_SCENE_TITLE} — a bike shop` } };
    expect(withDepthScene(base, overlay as never, 'Door').probe?.identity).toBe(
      'Two Sum — a bike shop',
    );
    expect(withDepthScene({ ...base, title: '' }, overlay as never, 'Door').probe?.identity).toBe(
      'Door — a bike shop',
    );
  });

  it('lists the ids it answers and answers nothing for an unknown one', () => {
    const ids = depthRoomLookupItemIds();
    expect(ids.length).toBeGreaterThan(0);
    expect(depthRoomLookup('no-such-item')).toBeNull();
  });
});
