import { describe, expect, it } from 'vitest';
import { makeFlagSnapshot } from './__fixtures__/flagSnapshot';
import {
  buildFlagChanges,
  reasonError,
  revertDrafts,
  revertReason,
  stagedChanges,
  type FlagDraft,
} from './flagDrafts';
import type { FeatureFlagKey } from '@/lib/featureFlags';

const drafts = (entries: [FeatureFlagKey, FlagDraft][]) => new Map(entries);

describe('flag drafts', () => {
  it('drops a draft that asks for what is already stored', () => {
    const states = makeFlagSnapshot({
      scenes: { enabled: false, overridden: true, version: 3 },
    }).flags;
    expect(stagedChanges(states, drafts([['scenes', { kind: 'set', enabled: false }]]))).toEqual(
      [],
    );
  });

  it('drops a reset on a flag with no override row', () => {
    const states = makeFlagSnapshot({ scenes: { version: 0 } }).flags;
    expect(stagedChanges(states, drafts([['scenes', { kind: 'reset' }]]))).toEqual([]);
  });

  it('drops a reset on a reset tombstone but quotes its version for a set', () => {
    const states = makeFlagSnapshot({ scenes: { version: 6, overridden: false } }).flags;
    expect(stagedChanges(states, drafts([['scenes', { kind: 'reset' }]]))).toEqual([]);
    const staged = stagedChanges(states, drafts([['scenes', { kind: 'set', enabled: false }]]));
    expect(staged[0]!.from).toBe('default (on)');
    expect(buildFlagChanges(states, staged)).toEqual([
      { key: 'scenes', expectedVersion: 6, enabled: false },
    ]);
  });

  it('keeps a reset distinct from setting the same value', () => {
    const states = makeFlagSnapshot({
      scenes: { enabled: false, overridden: true, version: 3 },
    }).flags;
    const staged = stagedChanges(states, drafts([['scenes', { kind: 'reset' }]]));
    expect(staged).toHaveLength(1);
    expect(staged[0]!.to).toBe('default (on)');
    expect(buildFlagChanges(states, staged)).toEqual([
      { key: 'scenes', expectedVersion: 3, reset: true },
    ]);
  });

  it('sorts the batch so one incident is comparable to the next in the audit log', () => {
    const states = makeFlagSnapshot().flags;
    const staged = stagedChanges(
      states,
      drafts([
        ['scenes', { kind: 'set', enabled: false }],
        ['dojo', { kind: 'set', enabled: false }],
        ['memorization', { kind: 'set', enabled: false }],
      ]),
    );
    expect(staged.map((change) => change.key)).toEqual(['dojo', 'memorization', 'scenes']);
  });

  it('refuses to build a change for a key the server does not know', () => {
    const states = makeFlagSnapshot({}, { omit: ['scenes'] }).flags;
    expect(() =>
      buildFlagChanges(states, [
        {
          key: 'scenes',
          label: 'Problem scenes',
          draft: { kind: 'set', enabled: false },
          from: 'on',
          to: 'off',
        },
      ]),
    ).toThrow(/missing from the server catalog/);
  });

  it('previews a derived reset from the capability, not from the shipped default', () => {
    // `run_attestation` ships default-off and is capability-backed. Deleting the
    // override hands the decision to the backend, which turns it ON whenever the
    // capability is available — so "default (off)" would promise the opposite of
    // what publishing does.
    const states = makeFlagSnapshot({
      run_attestation: { enabled: false, available: true, overridden: true, version: 7 },
    }).flags;
    const staged = stagedChanges(states, drafts([['run_attestation', { kind: 'reset' }]]));
    expect(staged[0]!.to).toBe('capability (on)');

    const dark = makeFlagSnapshot({
      run_attestation: { enabled: false, available: false, overridden: true, version: 7 },
    }).flags;
    expect(stagedChanges(dark, drafts([['run_attestation', { kind: 'reset' }]]))[0]!.to).toBe(
      'capability (off)',
    );
  });

  it('holds the reason to the same bounds the server enforces', () => {
    expect(reasonError('ok')).toMatch(/at least 3/);
    expect(reasonError('   incident 42   ')).toBeNull();
    expect(reasonError('x'.repeat(501))).toMatch(/capped at 500/);
  });

  describe('revert', () => {
    it('restores intent: an override is re-pinned, a default is reset', () => {
      const states = makeFlagSnapshot({
        scenes: { enabled: false, overridden: true, version: 4 },
        dojo: { enabled: true, overridden: true, version: 2 },
      }).flags;
      const out = revertDrafts(states, [
        { key: 'scenes', enabled: true, overridden: false },
        { key: 'dojo', enabled: false, overridden: true },
        { key: 'not_a_flag', enabled: true, overridden: true },
      ]);
      expect([...out.entries()]).toEqual([
        ['scenes', { kind: 'reset' }],
        ['dojo', { kind: 'set', enabled: false }],
      ]);
    });

    it('leaves out flags already at their previous state', () => {
      const states = makeFlagSnapshot({
        scenes: { overridden: false, version: 3 },
        dojo: { enabled: false, overridden: true, version: 2 },
      }).flags;
      expect(
        revertDrafts(states, [
          { key: 'scenes', enabled: true, overridden: false },
          { key: 'dojo', enabled: false, overridden: true },
        ]).size,
      ).toBe(0);
    });

    it('pre-fills the reason once and keeps what is typed', () => {
      expect(revertReason('', 7)).toBe('Revert change #7');
      expect(revertReason('Incident 42', 7)).toBe('Incident 42; Revert change #7');
      expect(revertReason('Incident 42; Revert change #7', 7)).toBe(
        'Incident 42; Revert change #7',
      );
    });
  });
});
