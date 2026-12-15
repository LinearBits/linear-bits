# Query layer

The web app reads and caches server state through one TanStack Query client
([`queryClient.ts`](queryClient.ts)); screens do not fetch in effects or keep module caches. The
boundary is summarised in [Architecture](../../../../../docs/ARCHITECTURE.md#account-session-and-server-state).

- A read is an `AccountQuery` (`platform/api/query/accountQuery.ts`): a key of domain, resource and
  arguments, and a fetcher from `platform/api`, whose wire types come from `cmd/gen-api-types` through
  `@linearbits/shared/api/types`. Declare it once in `platform/api/queries/<area>Queries.ts`.
  `platformData()` turns a failed `PlatformResult` into a thrown `PlatformQueryError`.
- `useAccountQuery(query)` puts `currentAccountSession().identity` in front of the key, so every entry
  is `[identity, domain, resource, ...args]` and two accounts never share one. Passing `null` reads
  nothing. Outside React, use `fetchAccountQuery` and `readAccountQueryData`.
- `publishAccountSession` empties the client through `registerAccountSessionReset` before the old
  signal aborts and before any subscriber runs, so a sign-out or account switch never paints the last
  account's data. When a new cookie or a new standing (plan, subscription, admin role, grants) backs
  the same identity, `AuthProvider` calls `refreshAccountSession()` instead, and the client
  invalidates every query. Auth reaches the client only through those two registrations, so
  TanStack Query loads with the first surface that reads through it, not in the boot bundle.
- Writes cancel the reads they supersede (`cancelAccountQuery`), then cache their answer with
  `setAccountQueryData(identity, …)`, which drops an answer that lands after the identity changed.
  `invalidateAccountQueries(parts)` refetches a resource or a whole domain.
- `identityEpoch` is the only session epoch; `AuthApi.identityEpoch` mirrors it. A cache outside the
  query layer whose answer follows the plan or role keys on `accountStandingKey(profile)`
  (`platform/session/accountStanding.ts`) next to it.
- A pure, account-independent derivation (a formatter, an index over an immutable catalog object, a
  feature probe) uses `lib/utils/pureMemo.ts`, never a module `Map`. In-memory client state that belongs
  to the account but must survive a remount (an unsaved draft, a dismissed hint) uses
  `lib/session/accountScopedMap.ts`, which empties when a signed-in account departs.
- `web/test/setup.ts` empties the client after each test, and `resetAccountSessionForTests()` does too.

## Account session

`web/src/lib/session/accountSession.ts` is the one module-level record of who the tab is
acting for. `AuthProvider` is its only writer. `currentAccountSession()` returns
`{ identity, accountId, identityEpoch, departureCount, signal }`; `identityEpoch` advances and `signal`
aborts on any identity change, while `departureCount` advances only when a signed-in account this tab
had adopted leaves. The Learn route body (`Shell` in `App.tsx`) is keyed on `departureCount`, so a
screen's component state cannot outlive its account, while guest work carries into the account that
signs in. Chrome, global hosts, providers, the one-time-token pages (`reset-password`, `activate`,
`redeem`), and the sealed Jobs and ERP apps are outside that boundary. New module caches and stores
subscribe to this session rather than export an audience setter. `check:boundaries` runs
`web/scripts/gates/check-server-state.mjs`, a shrink-only count of module-level state (top-level `let`, empty
`Map`/`Set`, cache bindings) and of effects that guard their own request (`AbortController`, `let cancelled`)
per file. Server state moves into this query layer, and `--update` records each file it leaves.
