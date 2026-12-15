import { useEffect, useMemo, useState } from 'react';
import { loadDepthRooms, type DepthRoomCard, type DepthRoomLookup } from './depthRoomScene';

/** The door a viewer sees: the catalog title when there is one, as the authored rooms name it. */
function depthRoomDoor(card: DepthRoomCard, itemId: string, label: string): DepthRoomCard {
  return { ...card, name: label || card.name || itemId };
}

export type DepthRoomsForDoor = Readonly<{
  /** The lookup has answered, with rooms or without. */
  loaded: boolean;
  primary: DepthRoomCard | null;
  second: DepthRoomCard | null;
}>;

const NONE: DepthRoomsForDoor = { loaded: false, primary: null, second: null };

type Loaded = Readonly<{
  key: string;
  own: DepthRoomLookup | null;
  plugin: DepthRoomLookup | null;
}>;

function lookup(id: string | undefined): Promise<DepthRoomLookup | null> {
  // An outage or a refusal leaves the server rooms, as a lost chunk used to.
  return id ? loadDepthRooms(id).catch(() => null) : Promise.resolve(null);
}

/**
 * The depth rooms a door opens, under its own id first and its plugin id next.
 * `enabled` is the viewer's right to walk every room (or a local authoring
 * build). Turning it off drops rooms already loaded, so a plan that lapses
 * mid-visit closes them.
 */
export function useDepthRooms(
  itemId: string,
  pluginId: string | undefined,
  label: string,
  enabled: boolean,
): DepthRoomsForDoor {
  const plugin = pluginId && pluginId !== itemId ? pluginId : undefined;
  const key = `${itemId}\0${plugin ?? ''}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void Promise.all([lookup(itemId), lookup(plugin)]).then(([own, fromPlugin]) => {
      if (active) setLoaded({ key, own, plugin: fromPlugin });
    });
    return () => {
      active = false;
    };
  }, [enabled, itemId, key, plugin]);
  return useMemo(() => {
    if (!enabled || !loaded || loaded.key !== key) return NONE;
    const door = (own?: DepthRoomCard | null, fromPlugin?: DepthRoomCard | null) =>
      own
        ? depthRoomDoor(own, itemId, label)
        : fromPlugin && plugin
          ? depthRoomDoor(fromPlugin, plugin, label)
          : null;
    return {
      loaded: true,
      primary: door(loaded.own?.primary, loaded.plugin?.primary),
      second: door(loaded.own?.second, loaded.plugin?.second),
    };
  }, [enabled, itemId, key, label, loaded, plugin]);
}
