import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearTypeAlongRecords,
  defaultPrefs,
  loadBest,
  loadHistory,
  loadPrefs,
  pushHistory,
  recordBest,
  savePrefs,
  type TypeAlongRun,
} from './typeAlongStats';

const progress = vi.hoisted(() => ({ clearTypeAlongProgress: vi.fn() }));
vi.mock('@/store/persistence/typeAlongProgress', () => progress);

const ITEM = 'problem-1';
const LANG = 0;
const bestKey = STORAGE_KEYS.TYPEALONG_BEST(ITEM, LANG);
const historyKey = STORAGE_KEYS.TYPEALONG_HISTORY(ITEM, LANG);
const prefsKey = STORAGE_KEYS.TYPEALONG_PREFS;

function run(overrides: Partial<TypeAlongRun> = {}): TypeAlongRun {
  return { wpm: 40, accuracy: 95, mistakes: 2, seconds: 30, at: 1000, ...overrides };
}

beforeEach(() => {
  localStorage.clear();
});

describe('typeAlongStats schema versioning (item 1)', () => {
  it('writes a versioned envelope that round-trips', () => {
    recordBest(ITEM, LANG, run({ wpm: 50 }));
    const raw = JSON.parse(localStorage.getItem(bestKey) ?? '{}');
    expect(raw.version).toBe(1);
    expect(raw.best.wpm).toBe(50);
    expect(loadBest(ITEM, LANG)?.wpm).toBe(50);
  });

  it('drops an unversioned best or history', () => {
    localStorage.setItem(bestKey, JSON.stringify({ wpm: 42, accuracy: 88, seconds: 25 }));
    localStorage.setItem(historyKey, JSON.stringify([run({ wpm: 30 })]));
    expect(loadBest(ITEM, LANG)).toBeNull();
    expect(loadHistory(ITEM, LANG)).toEqual([]);
  });

  it('resets gracefully when the stored version is newer/unknown (no crash, no garbage)', () => {
    localStorage.setItem(
      bestKey,
      JSON.stringify({ version: 999, best: { wpm: 1, accuracy: 1, seconds: 1 } }),
    );
    expect(loadBest(ITEM, LANG)).toBeNull();
    localStorage.setItem(prefsKey, JSON.stringify({ version: 999, prefs: { soundPack: 'mech' } }));
    expect(loadPrefs().soundPack).toBe('off'); // newer version → falls back to defaults
  });

  it('resets unversioned prefs to defaults', () => {
    localStorage.setItem(prefsKey, JSON.stringify({ soundPack: 'mech', explain: true }));
    const prefs = loadPrefs();
    expect(prefs.soundPack).toBe('off');
    expect(prefs.explain).toBe(false);
  });

  it('migrates a v1 prefs envelope forward, default-filling new fields', () => {
    localStorage.setItem(prefsKey, JSON.stringify({ version: 1, prefs: { blind: true } }));
    const prefs = loadPrefs();
    expect(prefs.blind).toBe(true);
    expect(prefs.minimap).toBe(true); // new field gets its default
    expect(prefs.sectionNotes).toBe(false); // DEFAULT_PREFS.sectionNotes
    expect(prefs.lineNumbers).toBe(false); // gutter off by default
    expect(prefs.caretStyle).toBe('block');
    expect(prefs.guideOpen).toBe(true);
    expect(prefs.hudRailExpanded).toBe(false);
  });

  it('clamps an out-of-range rail width and defaults an unknown tab', () => {
    localStorage.setItem(
      prefsKey,
      JSON.stringify({ version: 1, prefs: { railWidth: 9999, railTab: 'bogus' } }),
    );
    const prefs = loadPrefs();
    expect(prefs.railWidth).toBeLessThanOrEqual(620);
    expect(prefs.railWidth).toBeGreaterThanOrEqual(260);
    expect(prefs.railTab).toBe('map');
  });

  it('coerces a current prefs envelope without flipping explain/notes defaults', () => {
    localStorage.setItem(
      prefsKey,
      JSON.stringify({
        version: 2,
        prefs: { blind: true, explain: true, sectionNotes: true, soundPack: 'mech' },
      }),
    );
    const prefs = loadPrefs();
    expect(prefs.blind).toBe(true);
    expect(prefs.soundPack).toBe('mech');
    expect(prefs.explain).toBe(true);
    expect(prefs.sectionNotes).toBe(true);
  });

  it('savePrefs writes a versioned envelope', () => {
    savePrefs({ ...defaultPrefs(), soundPack: 'mech', explain: false });
    const raw = JSON.parse(localStorage.getItem(prefsKey) ?? '{}');
    expect(raw.version).toBe(2);
    expect(raw.prefs.soundPack).toBe('mech');
    expect(loadPrefs().soundPack).toBe('mech');
    expect(loadPrefs().explain).toBe(false);
  });
});

describe('typeAlongStats range validation (item 2)', () => {
  it('clamps a stored accuracy above 100 on load', () => {
    localStorage.setItem(
      bestKey,
      JSON.stringify({ version: 1, best: { wpm: 10, accuracy: 150, seconds: 5 } }),
    );
    expect(loadBest(ITEM, LANG)?.accuracy).toBe(100);
  });

  it('rejects a stored best with a negative wpm', () => {
    localStorage.setItem(
      bestKey,
      JSON.stringify({ version: 1, best: { wpm: -5, accuracy: 90, seconds: 5 } }),
    );
    expect(loadBest(ITEM, LANG)).toBeNull();
  });

  it('recordBest never enshrines an out-of-range accuracy', () => {
    const { best } = recordBest(ITEM, LANG, run({ accuracy: 150 }));
    expect(best.accuracy).toBe(100);
    expect(loadBest(ITEM, LANG)?.accuracy).toBe(100);
  });

  it('recordBest replaces a locked 0s best instead of keeping it forever', () => {
    localStorage.setItem(bestKey, JSON.stringify({ wpm: 42, accuracy: 88, seconds: 0 }));
    const { best, records } = recordBest(ITEM, LANG, run({ seconds: 0.4 }));
    expect(best.seconds).toBe(0.4);
    expect(records.time).toBe(false);
    expect(recordBest(ITEM, LANG, run({ seconds: 0.3 })).records.time).toBe(true);
  });

  it('recordBest clamps a negative wpm/seconds to a safe value', () => {
    const { best } = recordBest(ITEM, LANG, run({ wpm: -10, seconds: -3 }));
    expect(best.wpm).toBe(0);
    expect(best.seconds).toBe(0);
  });

  it('drops a corrupt run from stored history but keeps valid ones', () => {
    localStorage.setItem(
      historyKey,
      JSON.stringify({
        version: 1,
        runs: [run({ wpm: 20 }), { wpm: -1, accuracy: 50, mistakes: 0, seconds: 10, at: 1 }],
      }),
    );
    const hist = loadHistory(ITEM, LANG);
    expect(hist).toHaveLength(1);
    expect(hist[0]?.wpm).toBe(20);
  });
});

describe('clearTypeAlongRecords', () => {
  it('drops every item record and the weak keys, keeping preferences and other keys', async () => {
    recordBest(ITEM, LANG, run());
    pushHistory(ITEM, LANG, run());
    recordBest('problem-2', 1, run({ wpm: 60 }));
    localStorage.setItem(STORAGE_KEYS.TYPEALONG_WEAKKEYS, '{}');
    savePrefs(defaultPrefs());
    localStorage.setItem('unrelated', 'kept');

    clearTypeAlongRecords();

    expect(localStorage.getItem(bestKey)).toBeNull();
    expect(localStorage.getItem(historyKey)).toBeNull();
    expect(loadBest('problem-2', 1)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.TYPEALONG_WEAKKEYS)).toBeNull();
    expect(localStorage.getItem(prefsKey)).not.toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('kept');
    await vi.waitFor(() => expect(progress.clearTypeAlongProgress).toHaveBeenCalledOnce());
  });
});
