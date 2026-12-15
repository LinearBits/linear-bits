import { currentAccountSession, registerAccountSessionReset } from './accountSession';

/**
 * A `Map` for in-memory state that belongs to the account using the tab, such
 * as an unsaved draft or a dismissed hint, that must survive a remount but not
 * the account.
 *
 * `departure` (the default) empties it when a signed-in account leaves, the
 * rule the Learn route body follows, so guest work carries into the account
 * that signs in. `identity` empties it on every identity change. Either way it
 * is empty before any account-session subscriber runs.
 *
 * Server data does not go here: read it through the query layer
 * (`platform/api/query`).
 */
export function accountScopedMap<K, V>(clearOn: 'departure' | 'identity' = 'departure'): Map<K, V> {
  const values = new Map<K, V>();
  let seenDepartures = currentAccountSession().departureCount;
  registerAccountSessionReset(() => {
    const { departureCount } = currentAccountSession();
    if (clearOn === 'identity' || departureCount !== seenDepartures) values.clear();
    seenDepartures = departureCount;
  });
  return values;
}
