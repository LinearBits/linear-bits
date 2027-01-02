import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  replaceMemoryRoomOverridesForItem,
  type MemoryRoomOverride,
} from '@/lib/memory/memoryRoomOverrides';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

type Metadata = { version: number | null };
type Saved = { overrides: MemoryRoomOverride[] };

export async function setPlatformDefaultMemoryRoom(
  itemId: string,
  roomId: string,
  reason: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const metadata = await platformFetchStatus<Metadata>(
    `/api/admin/content/metadata?${new URLSearchParams({ kind: 'memory-room', itemId, roomId })}`,
  );
  if (!metadata.ok) throw new Error(metadata.error);

  const saved = await platformAuthRequest<Saved>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}/${encodeURIComponent(roomId)}/default`,
    {
      method: 'POST',
      body: JSON.stringify({ reason, expectedVersion: metadata.data?.version ?? 0 }),
    },
  );
  if (!saved.ok) throw new Error(saved.error);
  if (!Array.isArray(saved.data?.overrides)) throw new Error('Room update returned no room state');
  replaceMemoryRoomOverridesForItem(itemId, saved.data.overrides, runtime);
}
