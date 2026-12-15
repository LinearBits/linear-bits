import { describe, expect, it, vi } from 'vitest';
import {
  codeInsightPayload,
  codeSnapshotKey,
  compareWithReference,
  complexityLabel,
  createTaskLimiter,
} from '@/hooks/codeInsight';

describe('code insight request bodies', () => {
  it('trims the snapshot and canonicalises the language, so surfaces share a body', () => {
    expect(codeInsightPayload('  x = 1\n', 'PY')).toEqual({ code: 'x = 1', lang: 'python' });
    expect(codeInsightPayload('x', '')).toEqual({ code: 'x' });
    expect(codeInsightPayload('   ', 'go')).toBeNull();
  });

  it('keys a snapshot by language and trimmed source', () => {
    expect(codeSnapshotKey('x = 1\n', 'py')).toBe(codeSnapshotKey('  x = 1', 'python'));
    expect(codeSnapshotKey('x = 1', 'python')).not.toBe(codeSnapshotKey('x = 2', 'python'));
    expect(codeSnapshotKey('x = 1', 'python')).not.toBe(codeSnapshotKey('x = 1', 'go'));
  });
});

describe('complexity against the reference', () => {
  it('prints the model label the way the app writes bounds', () => {
    expect(complexityLabel('O(n^2)')).toBe('O(n²)');
    expect(complexityLabel('O(n log n)')).toBe('O(n log n)');
    expect(complexityLabel('O(weird)')).toBe('O(weird)');
  });

  it('compares growth, keeping the catalog spelling of the reference', () => {
    expect(compareWithReference('O(n^2)', 'O(n)')).toEqual({
      verdict: 'slower',
      reference: 'O(n)',
    });
    expect(compareWithReference('O(n)', 'O(N + M)')).toEqual({
      verdict: 'matches',
      reference: 'O(N + M)',
    });
    expect(compareWithReference('O(n)', 'O(n log n)')?.verdict).toBe('faster');
  });

  it('refuses a bound it cannot compare honestly', () => {
    expect(compareWithReference('O(n)', undefined)).toBeNull();
    expect(compareWithReference('O(n)', 'O(1) per operation')).toBeNull();
    expect(compareWithReference('O(mystery)', 'O(n)')).toBeNull();
  });
});

describe('createTaskLimiter', () => {
  it('keeps at most `limit` tasks in flight and drops a task aborted before its turn', async () => {
    const schedule = createTaskLimiter(2);
    let inFlight = 0;
    let peak = 0;
    const started: string[] = [];
    const release: Array<() => void> = [];
    const task = (name: string) => () => {
      started.push(name);
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      return new Promise<string>((resolve) => {
        release.push(() => {
          inFlight -= 1;
          resolve(name);
        });
      });
    };
    const dropped = new AbortController();
    const results = [
      schedule(task('a'), new AbortController().signal),
      schedule(task('b'), new AbortController().signal),
      schedule(task('c'), dropped.signal),
      schedule(task('d'), new AbortController().signal),
    ];
    dropped.abort();
    expect(started).toEqual(['a', 'b']);

    release.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(started).toEqual(['a', 'b', 'd']);
    while (release.length) release.shift()?.();

    expect(await Promise.all(results)).toEqual(['a', 'b', null, 'd']);
    expect(peak).toBe(2);
  });

  it('answers null at once for a signal that is already aborted', async () => {
    const schedule = createTaskLimiter(1);
    const controller = new AbortController();
    controller.abort();
    let ran = false;
    await expect(
      schedule(async () => {
        ran = true;
        return 1;
      }, controller.signal),
    ).resolves.toBeNull();
    expect(ran).toBe(false);
  });

  it('detaches abort listeners once a task settles so reused signals do not leak', async () => {
    const schedule = createTaskLimiter(1);
    const controller = new AbortController();
    const removeSpy = vi.spyOn(controller.signal, 'removeEventListener');
    await expect(schedule(async () => 'done', controller.signal)).resolves.toBe('done');
    expect(removeSpy).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});
