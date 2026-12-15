import { beforeEach, describe, expect, it } from 'vitest';
import {
  dispatchKey,
  disposeSession,
  ensureSession,
  getSession,
  patchPrefs,
  resetStatsForSession,
  restartSession,
  setFlowMode,
  setPeek,
  type TaSessionInputs,
} from './typeAlongSession';
import { loadBest, resetStats } from './typeAlongStats';
import { meaningfulLength } from '@linearbits/typealong/typeAlongEngine';
import { getEchoSelection, selectEchoSection } from '@/store/patterns/echoSession';

/** Dispatch every character of `text` — skippable chars are engine no-ops. */
function typeText(id: string, text: string): void {
  for (const ch of text) dispatchKey(id, ch);
}

function inputs(overrides: Partial<TaSessionInputs> = {}): TaSessionInputs {
  return {
    reference: 'ab',
    lang: 'go',
    itemId: 'prob-1',
    langIdx: 0,
    tags: undefined,
    timeLabel: undefined,
    spaceLabel: undefined,
    difficulty: undefined,
    ...overrides,
  };
}

describe('typeAlongSession accuracy', () => {
  it('never reports 100% accuracy for a run with a miss', () => {
    disposeSession('acc');
    resetStats('prob-acc', 0);
    // 199 correct strokes and one miss is 99.5%, which rounding showed as 100%.
    const reference = 'x'.repeat(199);
    ensureSession('acc', inputs({ reference, itemId: 'prob-acc' }));
    dispatchKey('acc', 'q');
    typeText('acc', reference);
    const summary = getSession('acc')!.summary!;
    expect(summary.mistakes).toBe(1);
    expect(summary.accuracy).toBe(99);
    disposeSession('acc');
  });
});

describe('typeAlongSession store', () => {
  beforeEach(() => {
    ['s', 's2', 's3'].forEach(disposeSession);
    resetStats('prob-1', 0);
    // Reset the sticky flow so each test starts from the continuous default.
    patchPrefs({ flow: 'continuous' });
  });

  it('creates a session with a fresh typing state', () => {
    ensureSession('s', inputs());
    const s = getSession('s');
    expect(s).not.toBeNull();
    expect(s!.state.source).toBe('ab');
    expect(s!.state.cursor).toBe(0);
    expect(s!.state.done).toBe(false);
    expect(s!.summary).toBeNull();
  });

  it('advances the caret on a correct key and reports the outcome', () => {
    ensureSession('s', inputs());
    const out = dispatchKey('s', 'a');
    expect(out?.changed).toBe(true);
    expect(out?.mistake).toBe(false);
    expect(getSession('s')!.state.cursor).toBe(1);
    expect(getSession('s')!.runAcc.startedAt).not.toBeNull();
  });

  it('registers a mistake without advancing', () => {
    ensureSession('s', inputs());
    const out = dispatchKey('s', 'z');
    expect(out?.mistake).toBe(true);
    expect(getSession('s')!.state.cursor).toBe(0);
    expect(getSession('s')!.state.mistakes).toBe(1);
  });

  it('finalizes exactly once when the solution completes', () => {
    ensureSession('s2', inputs());
    dispatchKey('s2', 'a');
    const done = dispatchKey('s2', 'b');
    expect(done?.justCompleted).toBe(true);
    expect(getSession('s2')!.state.done).toBe(true);
    expect(getSession('s2')!.scored).toBe(true);
    expect(getSession('s2')!.summary).not.toBeNull();

    // Any further key on a finished run is a no-op — never scores twice.
    const again = dispatchKey('s2', 'b');
    expect(again?.justCompleted).toBe(false);
    expect(again?.changed).toBe(false);
  });

  it('stores a sub-second run time instead of rounding it to 0s', () => {
    disposeSession('fast');
    resetStats('prob-fast', 0);
    ensureSession('fast', inputs({ itemId: 'prob-fast' }));
    typeText('fast', 'ab');
    expect(getSession('fast')!.summary!.seconds).toBeGreaterThan(0);
    expect(loadBest('prob-fast', 0)?.seconds).toBeGreaterThan(0);
    disposeSession('fast');
  });

  it('keeps a Free type-along result in the current session without saving a record', () => {
    ensureSession('s', inputs({ savePersonalization: false }));
    typeText('s', 'ab');
    expect(getSession('s')?.summary).not.toBeNull();
    expect(getSession('s')?.summary?.records).toEqual({ wpm: false, accuracy: false, time: false });
    expect(loadBest('prob-1', 0)).toBeNull();
  });

  it('restart clears the summary and returns to the start', () => {
    ensureSession('s2', inputs());
    dispatchKey('s2', 'a');
    dispatchKey('s2', 'b');
    expect(getSession('s2')!.summary).not.toBeNull();
    restartSession('s2');
    expect(getSession('s2')!.summary).toBeNull();
    expect(getSession('s2')!.scored).toBe(false);
    expect(getSession('s2')!.state.cursor).toBe(0);
    expect(getSession('s2')!.state.done).toBe(false);
  });

  it('syncing a changed solution source resets the pass', () => {
    ensureSession('s3', inputs({ reference: 'ab' }));
    dispatchKey('s3', 'a');
    expect(getSession('s3')!.state.cursor).toBe(1);
    ensureSession('s3', inputs({ reference: 'xy' }));
    expect(getSession('s3')!.state.source).toBe('xy');
    expect(getSession('s3')!.state.cursor).toBe(0);
  });

  it('toggles peek without disturbing typing state', () => {
    ensureSession('s', inputs());
    dispatchKey('s', 'a');
    setPeek('s', true);
    expect(getSession('s')!.peek).toBe(true);
    expect(getSession('s')!.state.cursor).toBe(1);
  });

  it('resetStatsForSession clears the recorded records on the summary', () => {
    ensureSession('s2', inputs());
    dispatchKey('s2', 'a');
    dispatchKey('s2', 'b');
    resetStatsForSession('s2');
    const summary = getSession('s2')!.summary;
    expect(summary?.records).toEqual({ wpm: false, accuracy: false, time: false });
    expect(summary?.history).toEqual([]);
  });

  it('returns null for an unknown session', () => {
    expect(getSession('nope')).toBeNull();
    expect(dispatchKey('nope', 'a')).toBeNull();
  });

  it('releases the associated echo selection on session disposal', () => {
    ensureSession('s', inputs());
    selectEchoSection('s', 2);
    disposeSession('s');
    expect(getSession('s')).toBeNull();
    expect(getEchoSelection('s')).toEqual({ section: null, tick: 0 });
  });

  it('drops a pinned echo section when the solution source changes', () => {
    ensureSession('s', inputs());
    selectEchoSection('s', 2);
    ensureSession('s', inputs({ tags: ['array'] }));
    expect(getEchoSelection('s').section).toBe(2);
    ensureSession('s', inputs({ reference: 'xy', langIdx: 1 }));
    expect(getEchoSelection('s').section).toBeNull();
  });

  describe('stepped flow', () => {
    const stepped = 'a := 1\nif a > 0 {\n  b := 2\n}';

    it('splits into multiple units and types one section at a time', () => {
      resetStats('prob-1', 0);
      ensureSession('s', inputs({ reference: stepped }), 'stepped');
      const s = getSession('s')!;
      expect(s.flowMode).toBe('stepped');
      expect(s.units.length).toBeGreaterThan(1);
      expect(s.unitIndex).toBe(0);
      expect(s.target).toBe(s.units[0]);

      // Finishing the first section advances to the next — it does NOT finalize.
      const out = (() => {
        let last = null as ReturnType<typeof dispatchKey>;
        for (const ch of s.units[0]!) last = dispatchKey('s', ch);
        return last;
      })();
      expect(out?.unitAdvanced).toBe(true);
      expect(out?.justCompleted).toBe(false);
      const mid = getSession('s')!;
      expect(mid.unitIndex).toBe(1);
      expect(mid.scored).toBe(false);
      expect(mid.summary).toBeNull();
    });

    it('finalizes the whole run only after the last section', () => {
      resetStats('prob-1', 0);
      ensureSession('s', inputs({ reference: stepped }), 'stepped');
      const units = getSession('s')!.units;
      for (let i = 0; i < units.length; i++) typeText('s', units[i]!);
      const done = getSession('s')!;
      expect(done.scored).toBe(true);
      expect(done.summary).not.toBeNull();
      // The summary reflects the whole solution's line count, not one section.
      expect(done.summary!.mistakes).toBe(0);
    });

    it('setFlowMode re-splits the units and restarts the pass', () => {
      ensureSession('s', inputs({ reference: stepped }));
      expect(getSession('s')!.units.length).toBe(1); // continuous default
      dispatchKey('s', 'a');
      setFlowMode('s', 'stepped');
      const s = getSession('s')!;
      expect(s.flowMode).toBe('stepped');
      expect(s.units.length).toBeGreaterThan(1);
      expect(s.unitIndex).toBe(0);
      expect(s.state.cursor).toBe(0);
    });

    it('the flow choice sticks: a new session adopts the persisted flow', () => {
      ensureSession('s', inputs());
      setFlowMode('s', 'stepped'); // persists the preference
      disposeSession('s');
      ensureSession('s', inputs({ reference: stepped })); // no explicit flow
      expect(getSession('s')!.flowMode).toBe('stepped');
      expect(getSession('s')!.units.length).toBeGreaterThan(1);
    });

    it('mid-run restart drops tallies already folded from completed units', () => {
      ensureSession('s', inputs({ reference: stepped }), 'stepped');
      const units = getSession('s')!.units;
      expect(units.length).toBeGreaterThan(1);
      typeText('s', units[0]!); // finish unit 0 -> folds into runAcc, advances
      expect(getSession('s')!.unitIndex).toBe(1);
      expect(getSession('s')!.runAcc.typedChars).toBeGreaterThan(0);
      restartSession('s'); // restart while on unit 1 (mid-run, not scored)
      const s = getSession('s')!;
      expect(s.unitIndex).toBe(0);
      expect(s.runAcc.typedChars).toBe(0); // folded unit-0 tallies cleared
      expect(s.runAcc.strokes).toBe(0);
      expect(s.runAcc.mistakes).toBe(0);
      expect(s.runAcc.resets).toBe(1); // reset still counted
    });

    it('drops all-skippable units so the pass can always complete', () => {
      // '→' glyphs have no typeable ASCII; that unit would be `done` on creation.
      ensureSession('s', inputs({ reference: 'a := 1\n\n→ → →\n\nb := 2' }), 'stepped');
      const units = getSession('s')!.units;
      units.forEach((u) => expect(meaningfulLength(u)).toBeGreaterThan(0));
    });
  });
});
