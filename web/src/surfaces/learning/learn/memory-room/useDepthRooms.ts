import { useMemo } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import { queryClient } from '@/platform/api/query/queryClient';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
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
  failed: boolean;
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
  const identity = useAccountIdentity();
  const plugin = pluginId && pluginId !== itemId ? pluginId : undefined;
  const key = `${itemId}\0${plugin ?? ''}`;
  const result = useQuery<Loaded>(
    {
      queryKey: [identity, 'learning', 'depth-rooms', key],
      queryFn: enabled
        ? async () => {
            const [own, fromPlugin] = await Promise.all([lookup(itemId), lookup(plugin)]);
            return {
              key,
              own: own.lookup,
              plugin: fromPlugin.lookup,
              failed: own.failed || fromPlugin.failed,
            };
          }
        : skipToken,
      refetchInterval: ({ state }) =>
        state.data?.failed ? (RETRY_DELAYS_MS[state.dataUpdateCount - 1] ?? false) : false,
      refetchIntervalInBackground: true,
    },
    queryClient,
  );
  const loaded = result.data ?? null;
  const settled = enabled && loaded?.key === key;
  return useMemo(() => {
    if (!settled) return NONE;
    const door = (own?: DepthRoomCard | null, fromPlugin?: DepthRoomCard | null) =>
      own
        ? depthRoomDoor(own, itemId, label)
        : fromPlugin && plugin
          ? depthRoomDoor(fromPlugin, plugin, label)
          : null;
    return {
      loaded: true,
      primary: door(loaded?.own?.primary, loaded?.plugin?.primary),
      second: door(loaded?.own?.second, loaded?.plugin?.second),
    };
  }, [itemId, label, loaded, plugin, settled]);
}
