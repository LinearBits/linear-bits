import { describe, expect, it } from 'vitest';
import { makeFlagSnapshot } from './__fixtures__/flagSnapshot';
import { conflictRows } from './flagConflict';
import type { FlagDraft } from './flagDrafts';
import type { FeatureFlagKey } from '@/lib/featureFlags';

const draft = (entries: [FeatureFlagKey, FlagDraft][]) => new Map(entries);

describe('flag conflicts', () => {
  it('reports only the staged keys whose version actually moved', () => {
    const base = makeFlagSnapshot().flags;
    const server = makeFlagSnapshot({
      scenes: { version: 9, enabled: false, reason: 'incident' },
      dojo: { version: 4 },
    }).flags;
    const rows = conflictRows(
      base,
      server,
      draft([
        ['scenes', { kind: 'set', enabled: false }],
        ['mind_maps', { kind: 'set', enabled: false }],
      ]),
    );
    expect(rows.map((row) => row.key)).toEqual(['scenes']);
    expect(rows[0]!.reason).toBe('incident');
  });

  it('says when the other operator already made the staged change', () => {
    const base = makeFlagSnapshot().flags;
    const server = makeFlagSnapshot({ scenes: { version: 9, enabled: false } }).flags;
    const agree = conflictRows(base, server, draft([['scenes', { kind: 'set', enabled: false }]]));
    expect(agree[0]!.agreesWithDraft).toBe(true);

    const disagree = conflictRows(
      base,
      server,
      draft([['scenes', { kind: 'set', enabled: true }]]),
    );
    expect(disagree[0]!.agreesWithDraft).toBe(false);
  });

  it('sees a reset landed by someone else even though the version kept counting', () => {
    const base = makeFlagSnapshot({ scenes: { version: 3, enabled: false } }).flags;
    const server = makeFlagSnapshot({ scenes: { version: 4, overridden: false } }).flags;
    const rows = conflictRows(base, server, draft([['scenes', { kind: 'reset' }]]));
    expect(rows.map((row) => row.key)).toEqual(['scenes']);
    expect(rows[0]!.agreesWithDraft).toBe(true);
  });
});
