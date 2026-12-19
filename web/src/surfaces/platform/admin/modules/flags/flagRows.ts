import {
  FEATURE_FLAG_GROUP_LABELS,
  type FeatureFlagGroup,
  type FeatureFlagKey,
} from '@/lib/featureFlags';
import { FEATURE_FLAG_CATALOG, type FeatureFlagCatalogEntry } from './featureFlagCatalog';
import {
  hasOverride,
  overrideChangedAt,
  type AdminFeatureFlagState,
} from '@admin/modules/flags/featureFlagsApi';
import { isNoopDraft, type FlagDraft, type FlagDraftMap } from './flagDrafts';

/**
 * `build_blocked` is deliberately its own state rather than a second flavour of
 * `unavailable`. An unavailable flag waits on a backend capability an operator
 * can go and provision; a build-blocked one was never compiled into the bundle
 * this console is running, so no amount of provisioning — or publishing — will
 * ever make the switch do anything.
 *
 * `store_unavailable` is likewise its own state and not a flavour of `off`: the
 * flag's stored value is still on, nobody turned it off, and it comes back the
 * moment the override store answers again. Filing it under `off` would invite an
 * operator to "fix" a switch that is already set the way they want.
 */
export type FlagRowState =
  | 'on'
  | 'off'
  | 'blocked'
  | 'unavailable'
  | 'build_blocked'
  | 'store_unavailable';

export type FlagRow = {
  key: FeatureFlagKey;
  entry: FeatureFlagCatalogEntry;
  server: AdminFeatureFlagState;
  draft: FlagDraft | undefined;
  /**
   * True while this row's draft is still a real change against the snapshot.
   * Not `draft !== undefined`: a draft the server has caught up with is pruned
   * out of `stagedChanges`, and a chip saying "Staged" beside a staged list that
   * reads empty is exactly the lie that hid the zombie-draft bug.
   */
  staged: boolean;
  /** What the switch shows: the draft if there is one, else the stored value. */
  desired: boolean;
  state: FlagRowState;
  /** True while a stored override exists — the only case a reset can undo. */
  overridden: boolean;
  blockedBy: string | null;
};

export type FlagFilter = {
  query: string;
  key?: string;
  states: ReadonlySet<FlagRowState | 'overridden' | 'staged'>;
  group: FeatureFlagGroup | 'all';
};

export const EMPTY_FLAG_FILTER: FlagFilter = { query: '', states: new Set(), group: 'all' };

export type FlagSort = 'group' | 'name' | 'recent' | 'overrides';

/**
 * What a draft actually leaves behind.
 *
 * A reset on a DERIVED flag does not land on `defaultOn` — deleting the override
 * hands the decision back to the backend capability, and the Go resolver then
 * reports the flag on whenever that capability is available. Previewing
 * `defaultOn` told an operator that resetting `run_attestation` was a no-op
 * leaving it off, when publishing turned it on.
 */
function resetResult(server: AdminFeatureFlagState, draft: FlagDraft): boolean {
  if (draft.kind === 'set') return draft.enabled;
  return server.derived ? server.available : server.defaultOn;
}

function rowState(
  server: AdminFeatureFlagState,
  desired: boolean,
  development: boolean,
): FlagRowState {
  // First, exactly as in `featureFlagDecision`: build availability is decided
  // before any stored value, dependency or capability is read.
  if (server.buildAvailability === 'development' && !development) return 'build_blocked';
  // Before the failsafe, because a missing backend capability is the more
  // specific and more actionable truth: the Go resolver keeps `available: false`
  // through an outage and only rewrites `source`.
  if (!server.available) return 'unavailable';
  // The fourth branch, and the one this function claimed to mirror but skipped:
  // `featureFlags.ts` returns `state: 'disabled'` for a fail-closed flag with
  // untrusted config, and `buildSnapshot` (internal/platform/featureflags/service.go)
  // sends the same verdict as `source: 'store_unavailable'` with `effective:
  // false`. `desired` is read off `enabled`, which the outage does NOT change —
  // so without this the switchboard painted the green "on" chip on `billing`
  // while the backend was refusing checkout, and
  // the "Off" filter hid them. Sits above the dependency branch for the same
  // reason `featureFlagDecision` does: a fail-closed parent should report its
  // own reason rather than leave a child blaming a dependency.
  if (server.source === 'store_unavailable') return 'store_unavailable';
  if (server.source.startsWith('dependency:')) return 'blocked';
  return desired ? 'on' : 'off';
}

export function buildFlagRows(
  states: readonly AdminFeatureFlagState[],
  drafts: FlagDraftMap,
  options: { development?: boolean } = {},
): FlagRow[] {
  // The same input `featureFlagDecision` reads, so the console's verdict about
  // a development-only flag matches the learner runtime's rather than promising
  // a route and a nav entry this build cannot serve.
  const development = options.development ?? import.meta.env.DEV;
  const byKey = new Map(states.map((state) => [state.key, state]));
  const rows: FlagRow[] = [];
  for (const entry of FEATURE_FLAG_CATALOG) {
    const server = byKey.get(entry.key);
    // A key the server has never heard of has no writable switch. It belongs in
    // the drift panel, not in the switchboard pretending to be operable.
    if (!server) continue;
    const draft = drafts.get(entry.key);
    const desired = draft === undefined ? server.enabled : resetResult(server, draft);
    rows.push({
      key: entry.key,
      entry,
      server,
      draft,
      staged: draft !== undefined && !isNoopDraft(server, draft),
      desired,
      state: rowState(server, desired, development),
      overridden: hasOverride(server),
      blockedBy: server.source.startsWith('dependency:')
        ? server.source.slice('dependency:'.length)
        : null,
    });
  }
  return rows;
}

const SORTS: Record<FlagSort, (a: FlagRow, b: FlagRow) => number> = {
  group: () => 0,
  name: (a, b) => a.entry.label.localeCompare(b.entry.label),
  recent: (a, b) =>
    (overrideChangedAt(b.server) ?? '').localeCompare(overrideChangedAt(a.server) ?? ''),
  overrides: (a, b) => Number(b.overridden) - Number(a.overridden),
};

export function filterFlagRows(
  rows: readonly FlagRow[],
  filter: FlagFilter,
  sort: FlagSort,
): FlagRow[] {
  const query = filter.query.trim().toLowerCase();
  const matched = rows.filter((row) => {
    if (filter.key && row.key !== filter.key) return false;
    if (filter.group !== 'all' && row.entry.group !== filter.group) return false;
    if (filter.states.size > 0) {
      const tags: (FlagRowState | 'overridden' | 'staged')[] = [row.state];
      if (row.overridden) tags.push('overridden');
      if (row.staged) tags.push('staged');
      if (!tags.some((tag) => filter.states.has(tag))) return false;
    }
    if (!query) return true;
    return [
      row.key,
      row.entry.label,
      row.entry.description,
      row.entry.group,
      row.entry.app,
      row.entry.enforcement,
      row.entry.lifecycle,
    ].some((value) => value.toLowerCase().includes(query));
  });
  return sort === 'group' ? matched : [...matched].sort(SORTS[sort]);
}

export type FlagGroupSection = { group: FeatureFlagGroup; label: string; rows: FlagRow[] };

const GROUP_ORDER: readonly FeatureFlagGroup[] = [
  'core',
  'learning',
  'interviews',
  'jobs',
  'commerce',
  'platform',
  'labs',
  'external',
];

export function groupFlagRows(rows: readonly FlagRow[]): FlagGroupSection[] {
  return GROUP_ORDER.map((group) => ({
    group,
    label: FEATURE_FLAG_GROUP_LABELS[group],
    rows: rows.filter((row) => row.entry.group === group),
  })).filter((section) => section.rows.length > 0);
}

export type FlagDrift = {
  /** In this build's registry, unknown to the server: the switch does nothing. */
  clientOnly: FeatureFlagKey[];
  /** Live on the server, absent from this build: invisible without this panel. */
  serverOnly: AdminFeatureFlagState[];
  /** Same key, different shipped default — the class of bug that darkened /learn/pattern-verse. */
  defaultMismatch: { key: FeatureFlagKey; client: boolean; server: boolean }[];
  /**
   * Same key, different dependency list — the literal historical drift.
   * `contract_test.go` proves the generated Go matches its own contract; only
   * this comparison can prove the DEPLOYED backend matches the DEPLOYED console.
   * Without it a backend one release behind resolves `memory_rooms` against
   * `scenes` while the console resolves it against `learn`: the console hides
   * the header pill, the learner's own re-resolution would keep the page open,
   * and the banner built to warn about exactly this stays empty.
   */
  dependencyMismatch: { key: FeatureFlagKey; client: string[]; server: string[] }[];
};

/**
 * Compare the registry this console was built from with the catalog the server
 * is running. Both are generated from one contract, so anything here means the
 * two deployments have drifted — which is worth a banner, not a tooltip.
 */
export function flagDrift(states: readonly AdminFeatureFlagState[]): FlagDrift {
  const serverByKey = new Map(states.map((state) => [state.key, state]));
  const clientKeys = new Set(FEATURE_FLAG_CATALOG.map((entry) => entry.key));
  return {
    clientOnly: FEATURE_FLAG_CATALOG.filter((entry) => !serverByKey.has(entry.key)).map(
      (entry) => entry.key,
    ),
    serverOnly: states.filter((state) => !clientKeys.has(state.key)),
    defaultMismatch: FEATURE_FLAG_CATALOG.flatMap((entry) => {
      const server = serverByKey.get(entry.key);
      if (!server || server.defaultOn === entry.defaultOn) return [];
      return [{ key: entry.key, client: entry.defaultOn, server: server.defaultOn }];
    }),
    dependencyMismatch: FEATURE_FLAG_CATALOG.flatMap((entry) => {
      const server = serverByKey.get(entry.key);
      if (!server) return [];
      const client = [...entry.dependencies].sort();
      // A backend predating the `dependencies` field sends nothing rather than
      // an empty list; that is a version skew to report, not a disagreement to
      // invent, so an absent field is left alone.
      if (!Array.isArray(server.dependencies)) return [];
      const theirs = [...server.dependencies].sort();
      if (client.join(',') === theirs.join(',')) return [];
      return [{ key: entry.key, client, server: theirs }];
    }),
  };
}

export function driftCount(drift: FlagDrift): number {
  return (
    drift.clientOnly.length +
    drift.serverOnly.length +
    drift.defaultMismatch.length +
    drift.dependencyMismatch.length
  );
}

export const FLAG_STATE_CHIP: Record<FlagRowState, string> = {
  on: 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
  off: 'border-edge bg-panel text-ink3',
  blocked:
    'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  unavailable:
    'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  build_blocked: 'border-edge bg-panel text-ink3',
  // Warn, never `good`. The stored value is still on, but the server is
  // enforcing it off — the one thing this chip must not say is "on".
  store_unavailable:
    'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
};

export function flagStatusLabel(row: FlagRow): string {
  // Its own words, not the derived flag's "Capability unavailable": that one
  // reads as something an operator can go and provision, and this one cannot be.
  if (row.state === 'build_blocked') return 'Not in this build';
  // Names the cause, not just the value: nobody turned this flag off, and it
  // comes back on its own when the override store answers again.
  if (row.state === 'store_unavailable') return 'Storage outage — off';
  if (row.state === 'unavailable') return 'Capability unavailable';
  if (row.state === 'blocked') return `Blocked by ${row.blockedBy}`;
  return row.server.effective ? 'Effective on' : 'Effective off';
}

/** True for a switch no draft can move: a missing capability or a flag this build never compiled. */
export function flagInoperable(row: FlagRow): boolean {
  return row.state === 'unavailable' || row.state === 'build_blocked';
}

/**
 * Why a row's switch is locked, or undefined when it is live.
 *
 * `lockReason` is the workbench-wide lock (storage, permission, a publish in
 * flight). It has to be passed in rather than assumed: every lock used to be
 * explained as "storage is unavailable", which is what a view-only operator was
 * told while storage was perfectly healthy.
 */
export function flagSwitchTitle(row: FlagRow, lockReason: string | undefined): string | undefined {
  if (row.state === 'build_blocked') {
    return 'Not compiled into this build — an override would store a value nothing reads';
  }
  if (row.state === 'unavailable') return 'This backend capability is unavailable';
  return lockReason;
}

/** What Reset will do for this row, in the words of whichever authority then decides. */
export function flagResetTitle(row: FlagRow): string {
  if (!row.overridden) return 'No override to reset — this flag already tracks its shipped default';
  return row.entry.derived
    ? `Clear the override and hand the decision back to the backend capability (currently ${row.server.available ? 'available' : 'unavailable'})`
    : `Clear the override and track the shipped default (${row.entry.defaultOn ? 'on' : 'off'})`;
}

/**
 * A derived flag is capability-backed: an operator can kill it, never force it
 * on, so "on" means "clear my override and let the capability decide".
 */
export function flagDerivedNote(row: FlagRow): string | null {
  if (!row.entry.derived) return null;
  return row.desired
    ? 'Clears the kill switch; backend capability readiness still decides.'
    : 'Kill switch above the backend capability.';
}

/** The draft a switch flip stages: turning a derived flag on is a reset, never a pin. */
export function flagSwitchDraft(row: FlagRow, checked: boolean): FlagDraft {
  return row.entry.derived && checked ? { kind: 'reset' } : { kind: 'set', enabled: checked };
}

/** The draft Reset stages: clear a stored override, or drop a staged change that never had one. */
export function flagResetDraft(row: FlagRow): FlagDraft | null {
  return row.overridden ? { kind: 'reset' } : null;
}
