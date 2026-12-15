import type { SyncResult } from '@/lib/network/syncResult';
import { learningEventQueueScope } from '../learningEventQueue';
import { createPendingSetDelta, pushSetDeltaBatches, type SetDelta } from './pendingSetDelta';
import type { ServerSyncConfig } from './syncEngine';
import { isAccountMarksSyncActive } from './syncSession';

export function pendingAccountSet(key: string) {
  return createPendingSetDelta({ storageKey: () => `${key}:pending:${learningEventQueueScope()}` });
}

interface SetAdapter<T> {
  pending: ReturnType<typeof pendingAccountSet>;
  keys(data: T): Iterable<string>;
  membership(data: T): (key: string) => boolean;
  combine(local: T, remote: T, removed: ReadonlySet<string>): T;
  batches(delta: SetDelta): SetDelta[];
  send(delta: SetDelta, options?: { keepalive?: boolean }): Promise<SyncResult>;
  applyRewrites?(): void;
  clearRewrites?(): void;
}

export function accountSetPolicy<T>(
  adapter: SetAdapter<T>,
): Pick<
  ServerSyncConfig<T>,
  'merge' | 'push' | 'lane' | 'syncActive' | 'onReset' | 'onReplacedFromRemote'
> {
  const { pending } = adapter;
  return {
    lane: 'marks',
    syncActive: isAccountMarksSyncActive,
    merge(local, remote) {
      // Alias changes belong to this pull. Only pre-existing edits rule out a guest import.
      const allowGuestAdds = pending.isEmpty();
      adapter.applyRewrites?.();
      if (allowGuestAdds) {
        const onServer = adapter.membership(remote);
        const adds: string[] = [];
        for (const key of adapter.keys(local)) if (!onServer(key)) adds.push(key);
        if (adds.length) pending.addAll(adds);
      }
      return adapter.combine(local, remote, pending.removedKeys());
    },
    push(data, opts) {
      const delta = pending.take(adapter.membership(data));
      return pushSetDeltaBatches(adapter.batches(delta), pending, (batch) =>
        adapter.send(batch, opts),
      );
    },
    onReplacedFromRemote: () => adapter.applyRewrites?.(),
    onReset() {
      adapter.clearRewrites?.();
      pending.clear();
    },
  };
}
