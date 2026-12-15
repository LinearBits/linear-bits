import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentOp,
  hashOf,
  isComplete,
  simulateCanonical,
  type BucketLevel,
} from './buckets';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: BucketLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  buckets: 4,
  seed: [4, 8, 5],
  ops: [
    { kind: 'insert', key: 12 },
    { kind: 'lookup', key: 8 },
    { kind: 'lookup', key: 7 },
  ],
  par: 99,
};

describe('buckets engine', () => {
  it('hashes a key to exactly one bucket and seeds the chains', () => {
    expect(hashOf(level, 12)).toBe(0);
    expect(hashOf(level, 5)).toBe(1);
    const state = createState(level);
    expect(state.chains[0]).toEqual([4, 8]);
    expect(state.chains[1]).toEqual([5]);
    expect(currentOp(level, state)).toEqual({ kind: 'insert', key: 12 });
  });

  it('refuses the wrong bucket and names the right one', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'bucket', index: 2 })).toEqual({
      ok: false,
      reason: 'wrongBucket',
      expected: 0,
    });
  });

  it('finishes an insert in a single action', () => {
    const state = createState(level);
    const inserted = applyMove(level, state, { kind: 'bucket', index: 0 });
    expect(inserted.ok).toBe(true);
    if (!inserted.ok) return;
    expect(inserted.state.chains[0]).toEqual([4, 8, 12]);
    expect(inserted.state.opAt).toBe(1);
    expect(inserted.state.walkAt).toBeNull();
  });

  it('walks a chain and refuses a claim on the wrong cell', () => {
    let state = createState(level);
    const inserted = applyMove(level, state, { kind: 'bucket', index: 0 });
    if (!inserted.ok) throw new Error('insert failed');
    state = inserted.state;
    const chose = applyMove(level, state, { kind: 'bucket', index: 0 });
    if (!chose.ok) throw new Error('bucket failed');
    state = chose.state;
    // Chain is [4, 8, 12] and the lookup is for 8: cell 0 holds 4.
    expect(applyMove(level, state, { kind: 'claim' })).toEqual({ ok: false, reason: 'notHere' });
    expect(applyMove(level, state, { kind: 'declareAbsent' })).toEqual({
      ok: false,
      reason: 'stillSearching',
    });
    const walked = applyMove(level, state, { kind: 'walk' });
    expect(walked.ok && walked.state.walkAt).toBe(1);
  });

  it('requires a bucket before any walk', () => {
    const state = createState(level);
    expect(applyMove(level, state, { kind: 'walk' })).toEqual({ ok: false, reason: 'notLookup' });
  });

  it('refuses to walk past the target key — the op would be stranded', () => {
    let state = createState(level);
    const inserted = applyMove(level, state, { kind: 'bucket', index: 0 });
    if (!inserted.ok) throw new Error('insert failed');
    const chose = applyMove(level, inserted.state, { kind: 'bucket', index: 0 });
    if (!chose.ok) throw new Error('bucket failed');
    const walked = applyMove(level, chose.state, { kind: 'walk' });
    if (!walked.ok) throw new Error('walk failed');
    state = walked.state;
    // Chain is [4, 8, 12], lookup is for 8, and the cursor now sits on it.
    expect(applyMove(level, state, { kind: 'walk' })).toEqual({ ok: false, reason: 'passedKey' });
    const claimed = applyMove(level, state, { kind: 'claim' });
    expect(claimed.ok && claimed.state.opAt).toBe(2);
  });

  it('refuses a second bucket press once the chain walk has begun', () => {
    const inserted = applyMove(level, createState(level), { kind: 'bucket', index: 0 });
    if (!inserted.ok) throw new Error('insert failed');
    const chose = applyMove(level, inserted.state, { kind: 'bucket', index: 0 });
    if (!chose.ok) throw new Error('bucket failed');
    expect(applyMove(level, chose.state, { kind: 'bucket', index: 0 })).toEqual({
      ok: false,
      reason: 'alreadyChosen',
    });
  });

  it('refuses walking off the end of an exhausted chain', () => {
    // Resolve insert 12 and lookup 8, then start lookup 7 (bucket 3 is empty).
    let state = createState(level);
    for (const move of [
      { kind: 'bucket', index: 0 } as const,
      { kind: 'bucket', index: 0 } as const,
      { kind: 'walk' } as const,
      { kind: 'claim' } as const,
      { kind: 'bucket', index: 3 } as const,
    ]) {
      const result = applyMove(level, state, move);
      if (!result.ok) throw new Error(`setup move failed: ${result.reason}`);
      state = result.state;
    }
    expect(applyMove(level, state, { kind: 'walk' })).toEqual({ ok: false, reason: 'endOfChain' });
    const declared = applyMove(level, state, { kind: 'declareAbsent' });
    expect(declared.ok && isComplete(declared.state)).toBe(true);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par with every op resolved',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(run.state.opAt).toBe(lv.ops.length);
      const inserted = lv.ops.filter((op) => op.kind === 'insert').map((op) => op.key);
      const stored = run.state.chains.flat();
      for (const key of [...lv.seed, ...inserted]) expect(stored).toContain(key);
      for (let bucket = 0; bucket < lv.buckets; bucket += 1) {
        for (const key of run.state.chains[bucket]!) expect(hashOf(lv, key)).toBe(bucket);
      }
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('hm-01')?.buckets).toBe(5);
  });
});
