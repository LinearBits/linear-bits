# Feature Flags (`/admin/flags`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md);
the flags themselves are in [FEATURE-FLAGS.md](../../../../../../../docs/FEATURE-FLAGS.md).

- **Feature Flags.** Revert on a history row stages that change's earlier values into the batch with
  a pre-filled reason; disabled when nothing would change (Flags manage).

## The `/admin/flags` console

`/admin/flags` (Settings group in the console sidebar).

**Authorization is the Flags module**, not "full admin" and not Site Config:
`GET /api/admin/feature-flags` requires `CanViewFeatureFlags()`, `PATCH` requires
`CanManageFeatureFlags()`, and both resolve to the `flags` module grant in the
access grid. The point of the grid is that "let them move flags but never open
the raw table browser" is expressible, so do not re-gate these on
`CanManageSiteConfig` or on the Database module.

- **Switchboard** — every flag, grouped, searchable, filterable by state,
  overridden, or staged. Each row carries its effective state, its provenance,
  a reset-to-default, and a detail sheet. Six row states, and the last one is
  not a flavour of "off": `on`, `off`, `blocked` (a dependency is down),
  `unavailable` (a derived flag's capability is missing), `build_blocked`
  ("Not in this build"), and `store_unavailable` — a warn-coloured
  "Storage outage — off" chip with a matching filter, because the stored value
  is still *on* and returns by itself once the override store is readable.
  `rowState` mirrors `featureFlagDecision`'s branch order
  (`src/surfaces/platform/admin/modules/flags/flagRows.ts:73-98`); before that state existed a
  fail-closed flag the API had already forced dark rendered a green "on" chip
  and hid from the "Off" filter.
- **Staged changes** — nothing is written until you publish. The reason is
  typed by the operator, 3–500 characters, and lands on the override row and in
  `kernel.audit_logs`. A staged change that the server has meanwhile made a no-op
  is pruned on every snapshot the console reads, not only at toggle time.
- **Fleet status** — counts, storage health, current ETag. The snapshot carries
  two storage bits and they mean different things: `storeAvailable` is the
  last-known value the resolver actually resolves against (and gates Publish),
  while `storeDegraded` says the *newest* read of the override store failed, so
  these are stale values rather than fresh ones. Neither bit moves for a read
  that died with its own caller — a cancelled request or an expired deadline
  says nothing about the store, and `Snapshot` serves that one caller the last
  known values without touching shared state
  (`internal/platform/featureflags/service.go:251`, `callerAbandonedRead`). The API
  publishes both bits (`internal/domains/admin/admin/feature_flags.go:46`) and the console
  collapses them into the three states an operator acts on — healthy, degraded
  (stale), unavailable — in `flagStoreHealth`
  (`src/surfaces/platform/admin/modules/flags/featureFlagsApi.ts`), which the Flags panel, the
  Site Config page and the admin dashboard all read. Publishing still gates on
  `storeAvailable` alone, deliberately: a degraded read is a staleness warning,
  not a lockout.
- **Change history** — `kernel.audit_logs` filtered to `resource=feature_flags`.
  A single-resource audit read is that module's own history, so it is authorized
  by the Flags module; the unfiltered feed stays on the Database module. A
  failed history read renders as an error, never as "no changes" — an empty
  history and a 403 must not look the same directly above the sentence saying a
  reset destroys the stored reason.
- **Registry drift** — keys this build gates on that the API has never heard of,
  keys the API enforces that this build has no entry for, shipped defaults that
  disagree, and direct dependency lists that disagree. All four should always be
  empty; anything here means one side is running an older deploy.

**Concurrency.** Every change carries the version this console read. If someone
else moved a flag first the server answers 409 and rolls the whole batch back —
nothing is partially published. The console re-reads, shows who changed what and
why, and lets you keep or drop each staged change.

**Reset keeps a tombstone.** The row stays with `reset_to_default = true`
and its version keeps counting, so a console holding a
pre-reset version still gets a 409. The flag reads as its default everywhere;
the earlier reason is replaced by the reset's, so only the audit log remembers
why a flag was ever set.

### `buildAvailability` in the console

**`buildAvailability` is a client-side decision.** The only non-`'all'` value in
the registry is `experiments: 'development'`. The Go resolver carries
`BuildAvailability` on `Definition` — it is part of the generated contract — but
`buildSnapshot` never reads it, because the server has no idea which build the
caller is running. So `/api/config/site` can publish `experiments: true` to a
production client that will then refuse to compile the surface anyway:
`featureFlagDecision` hard-blocks a `development`-only flag before it looks at
anything stored. The console names this state rather than pretending the switch
works — the row reads **"Not in this build"**, the detail sheet's Resolution
section carries a `Build availability` line, and the impact counts are
suppressed. Publishing an override for it still writes a real row and a real
audit entry, and still changes nothing in a production build.

## Open a specific flag

Use **Configure** on a core module or select a recently changed flag in Site Config to open its
switch directly. The search field also keeps its text in the URL so the filtered list can be shared.
