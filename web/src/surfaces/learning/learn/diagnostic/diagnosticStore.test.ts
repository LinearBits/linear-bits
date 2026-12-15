/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { diagnosticQuestionById } from '@/content/diagnosticBank';
import { EMPTY_PROGRESS } from './diagnosticEngine';
import { loadDiagnostic, saveDiagnostic } from './diagnosticStore';

describe('diagnosticStore', () => {
  beforeEach(() => localStorage.clear());

  it('persists under the registered key rather than one derived at the call site', () => {
    saveDiagnostic({ status: 'skipped', progress: EMPTY_PROGRESS, updatedAt: 0 });

    // A key that only exists inside this module is a collision nobody can audit.
    expect(localStorage.getItem(STORAGE_KEYS.PLACEMENT_DIAGNOSTIC)).toBeTruthy();
    expect(loadDiagnostic().status).toBe('skipped');
  });

  it('keeps the on-disk key stable for learners who already started a diagnostic', () => {
    // Changing the string silently wipes a half-finished diagnostic, so pin it.
    expect(STORAGE_KEYS.PLACEMENT_DIAGNOSTIC).toBe('linear-pad:placement-diagnostic');
  });

  it('falls back to an idle record when the stored value is not a diagnostic', () => {
    localStorage.setItem(STORAGE_KEYS.PLACEMENT_DIAGNOSTIC, '{"status":"nonsense"}');
    expect(loadDiagnostic().status).toBe('idle');
  });

  it('keeps the explanation that was still on screen', () => {
    saveDiagnostic({
      status: 'in-progress',
      progress: { asked: ['arrays-core'], answers: { 'arrays-core': 1 } },
      updatedAt: 0,
      pending: { questionId: 'arrays-core', choice: 1 },
    });

    expect(loadDiagnostic().pending).toEqual({ questionId: 'arrays-core', choice: 1 });
  });

  it('keeps a pre-reorder record meaning what the learner picked', () => {
    // Bank v1 kept the hash-map answer at index 1 and "sorted by key" at 3.
    localStorage.setItem(
      STORAGE_KEYS.PLACEMENT_DIAGNOSTIC,
      JSON.stringify({
        status: 'in-progress',
        progress: {
          asked: ['diag-hash-maps-o1', 'diag-arrays-dedupe'],
          answers: { 'diag-hash-maps-o1': 1, 'diag-arrays-dedupe': 2 },
        },
        updatedAt: 1,
        pending: { questionId: 'diag-hash-maps-o1', choice: 3 },
      }),
    );

    const loaded = loadDiagnostic();
    const hashMaps = diagnosticQuestionById('diag-hash-maps-o1')!;
    expect(loaded.progress.answers['diag-hash-maps-o1']).toBe(hashMaps.answer);
    expect(loaded.progress.answers['diag-arrays-dedupe']).toBe(2);
    expect(hashMaps.choices[loaded.pending!.choice]).toBe('The map stays sorted by key');

    // Saved again, the record is current and is not moved a second time.
    saveDiagnostic(loaded);
    expect(loadDiagnostic().progress.answers['diag-hash-maps-o1']).toBe(hashMaps.answer);
  });

  it('drops a pending blob that is not an answer without wiping the run', () => {
    localStorage.setItem(
      STORAGE_KEYS.PLACEMENT_DIAGNOSTIC,
      JSON.stringify({
        status: 'in-progress',
        progress: EMPTY_PROGRESS,
        updatedAt: 1,
        pending: { questionId: 4 },
      }),
    );

    const loaded = loadDiagnostic();
    expect(loaded.status).toBe('in-progress');
    expect(loaded.pending).toBeUndefined();
  });
});
