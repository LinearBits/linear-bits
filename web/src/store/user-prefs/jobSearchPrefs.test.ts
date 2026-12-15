/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adoptJobSearchPrefs,
  claimJobSearchPrefs,
  DEFAULT_JOB_SEARCH_SIGNALS,
  getJobSearchPrefs,
  normalizeJobSearchPrefs,
  readJobSearchPrefsOwner,
  releaseJobSearchPrefsOwner,
  resetJobSearchPrefs,
  resolveJobSearchSort,
  resolveJobSearchView,
  updateJobSearchPrefs,
} from './jobSearchPrefs';

const PREFS_KEY = 'linear-pad:jobs:hub-job-discovery-preferences';

describe('jobSearchPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    resetJobSearchPrefs();
  });

  it('sets an account’s copy aside at sign-out and gives it back at its next sign-in', () => {
    claimJobSearchPrefs('user-1');
    updateJobSearchPrefs({ view: 'list', defaultWorkMode: 'hybrid' });
    expect(readJobSearchPrefsOwner()).toBe('user-1');

    releaseJobSearchPrefsOwner();
    expect(readJobSearchPrefsOwner()).toBeNull();
    expect(getJobSearchPrefs()).toMatchObject({ view: null, defaultWorkMode: '', updatedAt: 0 });
    expect(localStorage.getItem(`${PREFS_KEY}@user-1`)).toContain('"hybrid"');

    claimJobSearchPrefs('user-2');
    expect(getJobSearchPrefs()).toMatchObject({ view: null, defaultWorkMode: '' });
    // user-2 left without a sign-out anything noticed: its copy is set aside too.
    claimJobSearchPrefs('user-1');
    expect(getJobSearchPrefs()).toMatchObject({ view: 'list', defaultWorkMode: 'hybrid' });
    expect(localStorage.getItem(`${PREFS_KEY}@user-1`)).toBeNull();
    expect(localStorage.getItem(`${PREFS_KEY}@user-2`)).not.toBeNull();

    localStorage.setItem(`${PREFS_KEY}-owner`, JSON.stringify({ accountId: '' }));
    expect(readJobSearchPrefsOwner()).toBeNull();
  });

  it('lays what a signed-out reader picked over the account’s own copy', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    try {
      claimJobSearchPrefs('user-1');
      updateJobSearchPrefs({
        view: 'list',
        defaultSort: 'salary',
        signals: { ...DEFAULT_JOB_SEARCH_SIGNALS, salary: false },
      });
      releaseJobSearchPrefsOwner();
      clock.mockReturnValue(2_000);
      updateJobSearchPrefs({
        defaultWorkMode: 'remote',
        signals: { ...DEFAULT_JOB_SEARCH_SIGNALS, match: false },
      });

      claimJobSearchPrefs('user-1');
      expect(getJobSearchPrefs()).toEqual({
        view: 'list',
        defaultSort: 'salary',
        defaultWorkMode: 'remote',
        signals: { salary: false, match: false, freshness: true, ghostRisk: true },
        updatedAt: 2_000,
      });
    } finally {
      clock.mockRestore();
    }
  });

  it('reads the standalone board shape, keeping its picks explicit', () => {
    const prefs = normalizeJobSearchPrefs({
      density: 'list',
      defaultSort: 'salary',
      defaultWorkMode: 'hybrid',
      signals: { salary: false, match: true, freshness: 'yes', ghostRisk: true },
    });
    expect(prefs).toMatchObject({
      view: 'list',
      defaultSort: 'salary',
      defaultWorkMode: 'hybrid',
      signals: { salary: false, match: true, freshness: true, ghostRisk: true },
    });
  });

  it('leaves view and sort unset so the operator defaults apply', () => {
    const prefs = normalizeJobSearchPrefs({ defaultSort: 'distance', view: 'tiles' });
    expect(prefs.view).toBeNull();
    expect(prefs.defaultSort).toBeNull();
    expect(resolveJobSearchView(prefs, 'list')).toBe('list');
    expect(resolveJobSearchSort(prefs, 'posted')).toBe('posted');
    expect(normalizeJobSearchPrefs(null).signals).toEqual(DEFAULT_JOB_SEARCH_SIGNALS);
  });

  it('persists a change under the Jobs storage key and stamps it', () => {
    updateJobSearchPrefs({
      view: 'grid',
      signals: { ...DEFAULT_JOB_SEARCH_SIGNALS, ghostRisk: false },
    });
    const prefs = getJobSearchPrefs();
    expect(prefs.view).toBe('grid');
    expect(prefs.signals.ghostRisk).toBe(false);
    expect(prefs.updatedAt).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}')).toMatchObject({ view: 'grid' });
  });

  it('adopts an account copy only when it is newer than this browser', () => {
    updateJobSearchPrefs({ defaultSort: 'company' });
    const local = getJobSearchPrefs().updatedAt;

    expect(adoptJobSearchPrefs({ defaultSort: 'salary', updatedAt: local - 1 })).toBe(false);
    expect(getJobSearchPrefs().defaultSort).toBe('company');

    expect(adoptJobSearchPrefs({ defaultSort: 'salary', updatedAt: local + 1 })).toBe(true);
    expect(getJobSearchPrefs().defaultSort).toBe('salary');

    expect(adoptJobSearchPrefs('nope')).toBe(false);
  });
});
