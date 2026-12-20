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

const RETRY_DELAYS_MS = [2_000, 8_000] as const;

type Answer = { lookup: DepthRoomLookup | null; failed: boolean };

async function lookup(id: string | undefined): Promise<Answer> {
  if (!id) return { lookup: null, failed: false };
  try {
    return { lookup: await loadDepthRooms(id), failed: false };
  } catch {
    return { lookup: null, failed: true };
  }
}

/**
 * The depth rooms a door opens, under its own id first and its plugin id next.
 * `enabled` is the viewer's right to walk every room (or a local authoring
 * build). Turning it off drops rooms already loaded, so a plan that lapses
 * mid-visit closes them. An outage leaves the server rooms and is retried.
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async (attempt: number) => {
      const [own, fromPlugin] = await Promise.all([lookup(itemId), lookup(plugin)]);
      if (!active) return;
      setLoaded({ key, own: own.lookup, plugin: fromPlugin.lookup });
      const delay = RETRY_DELAYS_MS[attempt];
      if ((own.failed || fromPlugin.failed) && delay !== undefined) {
        timer = setTimeout(() => void load(attempt + 1), delay);
      }
    };
    void load(0);
    return () => {
      active = false;
      clearTimeout(timer);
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
