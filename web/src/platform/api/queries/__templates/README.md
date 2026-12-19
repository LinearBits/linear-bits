# TanStack Query Templates

Copy these files when adding a new server-state resource under `src/platform/api/queries/`.
See [`../../query/README.md`](../../query/README.md) for the account-session isolation contract.

1. Rename `resource` / `Resource` (case-sensitive) to your domain resource.
2. Always route reads through `AccountQuery` + `useAccountQuery` so cache entries are prefixed with the active account identity.
3. Wrap `platformClient` calls with `platformData()` so HTTP failures become thrown `PlatformQueryError` instances.
4. Cancel superseded reads before mutations update cache, and guard cache writes with `setAccountQueryData(identity, ...)` so responses arriving after an account switch are dropped.
5. Never fetch in `useEffect` or keep module-level response caches.
