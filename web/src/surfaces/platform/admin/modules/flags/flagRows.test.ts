import { describe, expect, it } from 'vitest';
import { makeFlagSnapshot } from './__fixtures__/flagSnapshot';
import {
  buildFlagRows,
  driftCount,
  filterFlagRows,
  flagDrift,
  flagStatusLabel,
  EMPTY_FLAG_FILTER,
  FLAG_STATE_CHIP,
} from './flagRows';
import type { FlagDraft } from './flagDrafts';
import type { FeatureFlagKey } from '@/lib/featureFlags';

const noDrafts = new Map<FeatureFlagKey, FlagDraft>();

describe('flag rows', () => {
  it('shows the draft value on the switch while remembering the stored one', () => {
    const states = makeFlagSnapshot().flags;
    const rows = buildFlagRows(states, new Map([['scenes', { kind: 'set', enabled: false }]]));
    const scenes = rows.find((row) => row.key === 'scenes')!;
    expect(scenes.desired).toBe(false);
    expect(scenes.server.enabled).toBe(true);
    expect(scenes.state).toBe('off');
  });

  it('resolves a reset draft to the shipped default, not to off', () => {
    const states = makeFlagSnapshot({ scenes: { enabled: false, version: 2 } }).flags;
    const rows = buildFlagRows(states, new Map([['scenes', { kind: 'reset' }]]));
    expect(rows.find((row) => row.key === 'scenes')!.desired).toBe(true);
  });

  it('shows a derived reset landing where the capability puts it', () => {
    const states = makeFlagSnapshot({
      run_attestation: { enabled: false, available: true, version: 7 },
    }).flags;
    const rows = buildFlagRows(states, new Map([['run_attestation', { kind: 'reset' }]]));
    expect(rows.find((row) => row.key === 'run_attestation')!.desired).toBe(true);
  });

  it('reads a dependency block off the server source rather than re-deriving it', () => {
    const states = makeFlagSnapshot({
      scenes: { effective: false, source: 'dependency:learn' },
    }).flags;
    const scenes = buildFlagRows(states, noDrafts).find((row) => row.key === 'scenes')!;
    expect(scenes.state).toBe('blocked');
    expect(scenes.blockedBy).toBe('learn');
  });

  it('labels each state in the words both the table and the row chip render', () => {
    const outage = buildFlagRows(makeFlagSnapshot({}, { storeAvailable: false }).flags, noDrafts);
    const billing = outage.find((row) => row.key === 'billing')!;
    expect(flagStatusLabel(billing)).toBe('Storage outage — off');
    expect(FLAG_STATE_CHIP[billing.state]).toContain('text-warn');

    const blocked = buildFlagRows(
      makeFlagSnapshot({ scenes: { effective: false, source: 'dependency:learn' } }).flags,
      noDrafts,
    );
    expect(flagStatusLabel(blocked.find((row) => row.key === 'scenes')!)).toBe('Blocked by learn');
    const on = blocked.find((row) => row.state === 'on')!;
    expect(flagStatusLabel(on)).toBe('Effective on');
    expect(FLAG_STATE_CHIP[on.state]).toContain('text-good');
  });

  it('reports the server-shaped storage outage instead of the stored value', () => {
    // `buildSnapshot` (internal/platform/featureflags/service.go) leaves `enabled`
    // alone and moves `effective`/`source`, so a fail-closed flag arrives
    // configured-on and enforced-off. Reading `enabled` alone painted it green.
    const states = makeFlagSnapshot({}, { storeAvailable: false }).flags;
    const rows = buildFlagRows(states, noDrafts);
    const billing = rows.find((row) => row.key === 'billing')!;
    expect(billing.server.enabled).toBe(true);
    expect(billing.server.effective).toBe(false);
    expect(billing.server.source).toBe('store_unavailable');
    expect(billing.state).toBe('store_unavailable');
    // Fail-OPEN flags are untouched by the outage and must still read `on`.
    expect(rows.find((row) => row.key === 'learn')!.state).toBe('on');
    expect(rows.find((row) => row.key === 'scenes')!.state).toBe('on');
    // And the state filter has to agree with the chip, or "Off"/"On" lie.
    const onlyOn = filterFlagRows(rows, { ...EMPTY_FLAG_FILTER, states: new Set(['on']) }, 'group');
    expect(onlyOn.some((row) => row.key === 'billing')).toBe(false);
    expect(onlyOn.some((row) => row.key === 'learn')).toBe(true);
    expect(onlyOn.some((row) => row.key === 'scenes')).toBe(true);
  });

  it('leaves a key the server does not publish out of the switchboard entirely', () => {
    const states = makeFlagSnapshot({}, { omit: ['memory_rooms'] }).flags;
    expect(buildFlagRows(states, noDrafts).some((row) => row.key === 'memory_rooms')).toBe(false);
  });

  it('refuses to operate a flag this build never compiled in', () => {
    // `experiments` is `buildAvailability: 'development'`, and the client
    // resolver hard-blocks it before any stored value is read. A live switch
    // here writes a real override and an audit row and changes nothing.
    const states = makeFlagSnapshot().flags;

    const production = buildFlagRows(states, noDrafts, { development: false });
    const blocked = production.find((row) => row.key === 'experiments')!;
    expect(blocked.state).toBe('build_blocked');
    // Distinct from the derived-capability state: the operator cannot grant this
    // one by provisioning a backend, only by shipping a different build.
    expect(production.find((row) => row.key === 'run_attestation')!.state).toBe('unavailable');

    const dev = buildFlagRows(states, noDrafts, { development: true });
    expect(dev.find((row) => row.key === 'experiments')!.state).toBe('off');
  });

  it('marks a row staged only while its draft is still a change', () => {
    // The staged chip and the `staged` filter tag are the operator's evidence
    // that something is pending. A draft the server has since caught up with is
    // pruned out of `stagedChanges`, so it must stop reading as staged too.
    const states = makeFlagSnapshot({
      scenes: { enabled: false, effective: false, source: 'override', version: 9 },
    }).flags;
    const rows = buildFlagRows(states, new Map([['scenes', { kind: 'set', enabled: false }]]));
    const scenes = rows.find((row) => row.key === 'scenes')!;

    expect(scenes.staged).toBe(false);
    expect(
      filterFlagRows(rows, { ...EMPTY_FLAG_FILTER, states: new Set(['staged']) }, 'group'),
    ).toEqual([]);
  });

  it('filters by state as well as by text', () => {
    const states = makeFlagSnapshot({ scenes: { overridden: true, version: 5 } }).flags;
    const rows = buildFlagRows(states, noDrafts);
    const overridden = filterFlagRows(
      rows,
      { ...EMPTY_FLAG_FILTER, states: new Set(['overridden']) },
      'group',
    );
    expect(overridden.map((row) => row.key)).toContain('scenes');

    const searched = filterFlagRows(rows, { ...EMPTY_FLAG_FILTER, query: 'encyclopedia' }, 'group');
    expect(searched.map((row) => row.key)).toEqual(['tech']);
  });

  it('reports a backend resolving a flag against different dependencies', () => {
    // A backend one release behind still resolves `memory_rooms` against
    // `scenes` while this build resolves it against `learn`. Keys and defaults
    // all match, so every other drift check is silent — and the console would
    // hide the header pill the learner can actually open.
    const states = makeFlagSnapshot().flags.map((state) =>
      state.key === 'memory_rooms' ? { ...state, dependencies: ['scenes' as const] } : state,
    );
    const drift = flagDrift(states);
    expect(drift.clientOnly).toEqual([]);
    expect(drift.defaultMismatch).toEqual([]);
    expect(drift.dependencyMismatch).toEqual([
      { key: 'memory_rooms', client: ['learn'], server: ['scenes'] },
    ]);
    expect(driftCount(drift)).toBe(1);
  });

  it('names both directions of catalog drift', () => {
    const states = makeFlagSnapshot(
      { scenes: { defaultOn: false } },
      { omit: ['memory_rooms'] },
    ).flags;
    const drift = flagDrift([
      ...states,
      { ...states[0]!, key: 'a_server_only_flag' as FeatureFlagKey },
    ]);
    expect(drift.clientOnly).toEqual(['memory_rooms']);
    expect(drift.serverOnly.map((state) => state.key)).toEqual(['a_server_only_flag']);
    expect(drift.defaultMismatch).toEqual([{ key: 'scenes', client: true, server: false }]);
    expect(drift.dependencyMismatch).toEqual([]);
    expect(driftCount(drift)).toBe(3);
  });
});
