# Feature flags: the client half

Browser-side behaviour of the release flags registered in
[featureFlags.ts](../featureFlags.ts). The contract is
[docs/FEATURE-FLAGS.md](../../../../docs/FEATURE-FLAGS.md). Paths are relative
to `web/`.

## Settle, and what happens before it

Three client-side idioms, and the rule they share: an unsettled config is not
automatically a "no".

- **`FeatureGate` waits.** It withholds the subtree until `settled`, because
  flags fail open and painting first mounts a surface and runs its effects
  before yanking it away (`src/shell/config/FeatureGate.tsx:33`). An **empty**
  flag list is exempt and renders immediately: there is nothing to wait for, and
  a `settled && every()` over `[]` resolving false is a crash this codebase has
  already paid for once.
- **The command palette splits.** Once settled, a search hit shows iff its
  route's gate says so; before settle the same keys are evaluated with
  `configTrusted: false` (`src/shell/search/GlobalSearch.tsx:178-187`), which is
  the flags' own "no server answer" answer — fail-open destinations stay
  visible, fail-closed ones stay withheld, and a stored `false` already in hand
  is honoured. Palette **commands** are not on that path: they stay withheld
  until settle (`GlobalSearch.tsx:372`), which a test pins by name. The
  asymmetry is deliberate — before settle a bundled problem row shows while
  "Open My Scratch" does not — so change both or neither.
- **`ErrorBoundary` subscribes.** It is a class component that renders precisely
  because the subtree below it failed, so a context read is not safe there; its
  "Report this" button asks the feedback bus instead — `isFeedbackAvailable()`
  plus `subscribeFeedbackAvailability()`
  (`packages/shared/src/feedback/feedbackBus.ts`), the second because the
  host is `lazy()` and a one-shot read at construction is stale when it
  registers. Listener count is an honest proxy for the flag because the only
  subscriber is `FeedbackLauncher`, rendered only by `FeedbackHost`, mounted
  only inside `<FeatureGate flags={['feedback']}>` (`src/App.tsx:373-378`) — and
  admin routes, which deliberately omit the host, correctly read unavailable.
  So the rule for an `openFeedbackDialog` caller is two-branched: sit behind
  `FeatureGate`/`useFeatureGate`, or gate on the bus. `ErrorBoundary` is the
  only caller on the second branch today.

## The config retry ladder

[The propagation window](../../../../docs/FEATURE-FLAGS.md#the-propagation-window)
gives an open tab two numbers: 60 seconds after it next becomes visible, and 5
minutes while it stays in the foreground.

Both numbers assume the read **succeeds**. A failing read is paced by its own
backoff ladder: six scheduled rungs (1s, 2s, 4s, 8s, 16s, 30s — roughly a minute
of trying) and then it stops scheduling
(`MAX_CONFIG_RETRY_ATTEMPTS`, `src/shell/config/SiteConfigProvider.tsx:144`).
Only a scheduled rung may spend that budget: a failure from any other path —
boot, poll, `visibilitychange`, `online`, a backend-health recovery, a manual
refresh — _arms_ the ladder but never advances it, because counting those too
meant six tab switches burned the whole budget in zero elapsed time and retired
the ladder before it had waited a single second. Event-driven attempts also
carry a 1s floor (`CONFIG_MIN_ATTEMPT_GAP_MS`, `SiteConfigProvider.tsx:156`),
which is the only damping while a read is failing, since `revalidateIfStale`
compares against the last _successful_ read. Exhausting the ladder silences the
timer and nothing else: the 60s/5min revalidation above and a backend-health
recovery still re-read, so the tab keeps its way back.

## Why the client-enforced list is parsed

For an `enforcement: 'client'` flag the open tab is the _only_ enforcement
point, so before this revalidation existed a kill switch never reached a session
that had booted before the flip; it waited for a reload. The doc's list of those
flags is the `enforcement: 'client'` rows of the registry, transcribed by hand —
and a guard does hold it. `CLIENT_ENFORCED_FLAGS` in
`src/lib/featureFlags.invariants.test.ts:258` derives the same set from
`FEATURE_FLAGS` (with two mutated-registry positive controls, so it cannot
degenerate into comparing two hand-written lists) and then **parses that
paragraph** and asserts the two agree, splitting `games` out by its `app` field.
Update the prose and `CLIENT_ENFORCED_FLAGS` together; changing a flag's
`enforcement` and nothing else turns `check:flag-invariants` red, which is the
guard noticing rather than a flake.

## The impact map counts; it does not enumerate

The flag detail sheet's "Impact when on" warning counts the URLs a flag gates
that no generated sitemap names
([Turning a flag on is not always a launch](../../../../docs/FEATURE-FLAGS.md#turning-a-flag-on-is-not-always-a-launch)).

Counting rather than enumerating is deliberate on both sides of that sheet. The
generated families are most of `sitemap.xml`, so leaving them out understated
the blast radius badly — "Advertised URLs" for `learn` read 5, the hub count,
when killing `learn` costs 64 (5 hubs plus 22 under `/learn/map`, 24 under
`/learn/problems`, 13 under `/learn/memory-language`). It now reads
`advertisedUrlCount()`, and "Impact when on" is `gatedUrlCount()` minus that.
But naming every row would put 138 paths for `learn` (and 74 for `tech`) into
`src/lib/_generated/featureFlagImpact.ts`, which the admin console bundles, and
would render a 74-item list in the sheet. So
`seoPaths` still names only hubs, the rows beneath them travel as counted
families (`seoFamilies`, `seoFamiliesWhenEnabled`), and **anything reading the
impact map must call `advertisedUrlCount()` / `gatedUrlCount()` rather than
`seoPaths.length`.**
