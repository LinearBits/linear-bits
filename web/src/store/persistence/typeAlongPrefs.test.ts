/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allSyncs, setSyncActive } from './sync/syncSession';
import { getPrefs, mergeTypeAlongPrefs, patchPrefs } from './typeAlongPrefs';
import { defaultPrefs, serializeTypeAlongPrefs } from '@/store/typealong/typeAlongStats';

const { getUserSettingsMock, mergeUserSettingsMock } = vi.hoisted(() => ({
  getUserSettingsMock: vi.fn(),
  mergeUserSettingsMock: vi.fn(),
}));

vi.mock('@/platform', () => ({
  getUserSettings: getUserSettingsMock,
  mergeUserSettingsResult: mergeUserSettingsMock,
}));
vi.mock('@/platform/api/platformClient', () => ({
  replayOversizedUnloadFlushes: vi.fn(async () => {}),
}));

beforeEach(() => {
  setSyncActive(false);
  allSyncs()[0]!.reset();
  patchPrefs(defaultPrefs(), false);
  getUserSettingsMock.mockReset();
  mergeUserSettingsMock.mockReset();
});

describe('Pro Type-along preference sync', () => {
  it('merges guest changes with account preferences by field', () => {
    expect(
      mergeTypeAlongPrefs(
        { ...defaultPrefs(), explain: true },
        { ...defaultPrefs(), sectionNotes: true },
      ),
    ).toMatchObject({ explain: true, sectionNotes: true });
  });

  it('replaces old account settings before loading another account', async () => {
    getUserSettingsMock
      .mockResolvedValueOnce({
        ok: true,
        data: { typeAlongPrefs: serializeTypeAlongPrefs({ ...defaultPrefs(), explain: true }) },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          typeAlongPrefs: serializeTypeAlongPrefs({ ...defaultPrefs(), sectionNotes: true }),
        },
      });
    const engine = allSyncs()[0]!;
    setSyncActive(true);
    try {
      await expect(engine.hydrateReplace()).resolves.toBe(true);
      expect(getPrefs(true).explain).toBe(true);
      engine.reset();
      expect(getPrefs(true).explain).toBe(false);
      await expect(engine.hydrateReplace()).resolves.toBe(true);
      expect(getPrefs(true)).toMatchObject({ explain: false, sectionNotes: true });
    } finally {
      setSyncActive(false);
    }
  });

  it('keeps local preferences when account settings cannot be read', async () => {
    patchPrefs({ explain: true }, true);
    getUserSettingsMock.mockResolvedValue({ ok: false, status: 503, error: 'offline' });
    setSyncActive(true);
    try {
      await expect(allSyncs()[0]!.hydrateReplace()).resolves.toBe(false);
      expect(getPrefs(true).explain).toBe(true);
      expect(mergeUserSettingsMock).not.toHaveBeenCalled();
    } finally {
      setSyncActive(false);
    }
  });

  it('saves Pro changes through account settings but keeps Free changes temporary', async () => {
    vi.useFakeTimers();
    mergeUserSettingsMock.mockResolvedValue({ ok: true, status: 200, data: {} });
    const engine = allSyncs()[0]!;
    setSyncActive(true);
    try {
      patchPrefs({ explain: true }, true);
      await vi.advanceTimersByTimeAsync(500);
      expect(mergeUserSettingsMock).toHaveBeenCalledWith({
        typeAlongPrefs: serializeTypeAlongPrefs({ ...defaultPrefs(), explain: true }),
      });
      patchPrefs({ sectionNotes: true }, false);
      await vi.advanceTimersByTimeAsync(500);
      expect(mergeUserSettingsMock).toHaveBeenCalledTimes(1);
      expect(getPrefs(false).sectionNotes).toBe(true);
    } finally {
      engine.flush(true);
      setSyncActive(false);
      vi.useRealTimers();
    }
  });
});
