import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/shell/ToastProvider';
import { useAuth } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useWorkspaceAppearance } from '@/store/workspace/useWorkspace';
import {
  getUserSettings,
  mergeUserSettings,
  DEFAULT_USER_SETTINGS,
  type AppearanceSettings,
} from '@/platform/api/userSettingsApi';
import { normalizeThemePreset } from '@/styles/themes/themePresets';
import { normalizeLayoutPreset } from '@/lib/canvas/layoutPrefs';
import { normalizeDensity, normalizePalette, normalizeTheme } from '@/store/workspace';
import { normalizeProgrammingLanguage, type ProgrammingLanguage } from '@/lib/programmingLanguage';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import { syncFailure } from '@/lib/network/syncResult';

type Preference = 'appearance' | 'language';

function usePreferenceWriter(account: string | null) {
  const { push } = useToast();
  const pushRef = useRef(push);
  pushRef.current = push;
  const session = useRef<{
    appearance: number;
    language: number;
    failed: Set<Preference>;
  } | null>(null);

  useEffect(() => {
    session.current = account ? { appearance: 0, language: 0, failed: new Set() } : null;
    return () => {
      session.current = null;
    };
  }, [account]);

  return useCallback(async (kind: Preference, patch: Parameters<typeof mergeUserSettings>[0]) => {
    const owner = session.current;
    // A pending appearance change still flushes during unmount.
    if (!owner) {
      await mergeUserSettings(patch).catch(() => null);
      return;
    }
    const revision = ++owner[kind];
    const current = () => session.current === owner && owner[kind] === revision;
    const saved = await mergeUserSettings(patch).catch(async (error: unknown) => {
      const status = error instanceof Error && 'status' in error ? error.status : null;
      if (!current() || typeof status !== 'number' || !syncFailure(status).retryable) return null;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      if (!current()) return null;
      return mergeUserSettings(patch, current).catch(() => null);
    });
    if (!current()) return;
    if (saved) {
      owner.failed.delete(kind);
    } else {
      if (!owner.failed.size)
        pushRef.current('Some settings haven’t synced to your account.', 'warn');
      owner.failed.add(kind);
    }
    return Boolean(saved);
  }, []);
}

/**
 * Hydrates workspace appearance state from server-persisted user settings on
 * sign-in and keeps theme/palette (etc.) in sync after local changes.
 *
 * Saved settings are a Pro benefit: guests and Free members keep every local
 * setting, but nothing is read from or written to the account (no prompt, no
 * error toast — this sync runs on its own).
 *
 * Must be called inside both <AuthProvider> and <WorkspaceProvider>.
 * Safe to mount on every route — including landing — so a toolbar theme toggle
 * is not clobbered when the first product route enables learning sync.
 */
const APPEARANCE_PUSH_DEBOUNCE_MS = 300;

export function useUserSettingsSync(opts?: { enabled?: boolean }) {
  const enabled = opts?.enabled !== false;
  const { userId: authUserId, isAnonymous, loading: authLoading } = useAuth();
  const access = usePersonalizationAccess({ source: 'settings-sync' });
  // Until entitlements settle the account is treated as still loading; once they
  // do, an account that does not save learning to the account (Free, or Pro
  // keeping it on this device) is treated like a guest (local-only).
  const loading = authLoading || access.pending;
  const userId = access.savesToAccount ? authUserId : null;
  const {
    theme,
    palette,
    density,
    themePreset,
    layoutPreset,
    setTheme,
    setPalette,
    setDensity,
    setThemePreset,
    setLayoutPreset,
    tweaks,
    setTweaks,
  } = useWorkspaceAppearance();
  const [programmingLanguage, setProgrammingLanguage] = useProgrammingLanguage();
  const { sound, narrate, animate, controls } = tweaks;

  // Track which userId we last hydrated so we re-hydrate on account switch
  const hydratedForRef = useRef<string | null>(null);
  const languageHydratedForRef = useRef<string | null>(null);
  const lastSyncedLanguageRef = useRef<string | null>(null);
  const appearanceHydratedForRef = useRef<string | null>(null);
  const lastSyncedAppearanceRef = useRef<string | null>(null);
  // Trailing-debounced appearance PUT: a theme-picker drag or a run of toggles
  // becomes one request. The latest closure is flushed on unmount.
  const pendingAppearancePushRef = useRef<(() => void) | null>(null);
  const initialThemeRef = useRef(theme);
  const initialPaletteRef = useRef(palette);
  const initialDensityRef = useRef(density);
  const initialThemePresetRef = useRef(themePreset);
  const initialLayoutPresetRef = useRef(layoutPreset);
  const initialTweaksRef = useRef(tweaks);
  const initialLanguageRef = useRef(programmingLanguage);
  const appearanceTouchedRef = useRef(false);
  const appearanceAccountRef = useRef<string | null>(null);
  const appearanceSessionActiveRef = useRef(false);
  const themeRef = useRef(theme);
  const paletteRef = useRef(palette);
  const densityRef = useRef(density);
  const themePresetRef = useRef(themePreset);
  const layoutPresetRef = useRef(layoutPreset);
  const tweaksRef = useRef(tweaks);

  themeRef.current = theme;
  paletteRef.current = palette;
  densityRef.current = density;
  themePresetRef.current = themePreset;
  layoutPresetRef.current = layoutPreset;
  tweaksRef.current = tweaks;

  const authenticatedUserId = !loading && !isAnonymous && userId ? userId : null;
  const writePreference = usePreferenceWriter(enabled ? authenticatedUserId : null);
  if (!authenticatedUserId) {
    appearanceSessionActiveRef.current = false;
  } else {
    const previousAccount = appearanceAccountRef.current;
    const newSession = previousAccount !== null && !appearanceSessionActiveRef.current;
    const switchedAccount = previousAccount !== null && previousAccount !== authenticatedUserId;
    if (newSession || switchedAccount) {
      // Do not treat the previous account's appearance as a fresh local edit for
      // the next session; hydrate the account that just became active.
      appearanceTouchedRef.current = false;
      initialThemeRef.current = theme;
      initialPaletteRef.current = palette;
      initialDensityRef.current = density;
      initialThemePresetRef.current = themePreset;
      initialLayoutPresetRef.current = layoutPreset;
      initialTweaksRef.current = tweaks;
      initialLanguageRef.current = programmingLanguage;
    }
    appearanceAccountRef.current = authenticatedUserId;
    appearanceSessionActiveRef.current = true;
  }

  useEffect(() => {
    const initialTweaks = initialTweaksRef.current;
    if (
      theme !== initialThemeRef.current ||
      palette !== initialPaletteRef.current ||
      density !== initialDensityRef.current ||
      themePreset !== initialThemePresetRef.current ||
      layoutPreset !== initialLayoutPresetRef.current ||
      sound !== initialTweaks.sound ||
      narrate !== initialTweaks.narrate ||
      animate !== initialTweaks.animate ||
      controls !== initialTweaks.controls
    ) {
      appearanceTouchedRef.current = true;
    }
  }, [theme, palette, density, themePreset, layoutPreset, sound, narrate, animate, controls]);

  const programmingLanguageRef = useRef(programmingLanguage);
  programmingLanguageRef.current = programmingLanguage;
  const activeUserIdRef = useRef(userId);
  activeUserIdRef.current = userId;
  // A failed settings read leaves the account unhydrated, so neither push effect
  // can send a local snapshot over preferences the server still holds. The read
  // is retried on the next focus, visibility or reconnect.
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Re-runs the appearance push once a hydrate that waited on its own write
  // lands: a change made while that write was in flight was skipped (not yet
  // hydrated) and nothing else would send it.
  const [appearanceHydrated, setAppearanceHydrated] = useState(0);
  const loadFailedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const retry = () => {
      if (document.visibilityState === 'hidden') return;
      if (loadFailedForRef.current && loadFailedForRef.current === activeUserIdRef.current) {
        loadFailedForRef.current = null;
        setLoadAttempt((n) => n + 1);
      }
    };
    window.addEventListener('focus', retry);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.removeEventListener('focus', retry);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    if (loading) return;
    if (isAnonymous || !userId) {
      pendingAppearancePushRef.current = null;
      loadFailedForRef.current = null;
      hydratedForRef.current = null;
      languageHydratedForRef.current = null;
      lastSyncedLanguageRef.current = null;
      appearanceHydratedForRef.current = null;
      lastSyncedAppearanceRef.current = null;
      return;
    }
    if (hydratedForRef.current === userId) return;
    loadFailedForRef.current = null;
    languageHydratedForRef.current = null;
    appearanceHydratedForRef.current = null;

    const hydrateFor = userId;
    let cancelled = false;
    const stillCurrent = () => !cancelled && activeUserIdRef.current === hydrateFor;
    void (async () => {
      const settingsResult = await getUserSettings();
      if (!stillCurrent()) return;
      if (!settingsResult.ok && settingsResult.status !== 404) {
        loadFailedForRef.current = hydrateFor;
        return;
      }
      const settings = settingsResult.ok ? settingsResult.data : null;

      if (!settings) {
        // Nothing stored yet: the local preference becomes the baseline.
        hydratedForRef.current = hydrateFor;
        languageHydratedForRef.current = hydrateFor;
        lastSyncedLanguageRef.current = programmingLanguageRef.current;
        appearanceHydratedForRef.current = hydrateFor;
        lastSyncedAppearanceRef.current = appearanceSyncKey({
          theme: themeRef.current,
          palette: paletteRef.current,
          density: densityRef.current,
          themePreset: themePresetRef.current,
          layoutPreset: layoutPresetRef.current,
          tweaks: tweaksRef.current,
        });
        return;
      }

      // A field the account never stored keeps this browser's choice. The read
      // answers `{}` (not 404) for an account with no settings, and filling the
      // gaps with defaults reset a learner's saved theme and density on the
      // first sign-in or upgrade.
      const resolved: Required<AppearanceSettings> = {
        ...DEFAULT_USER_SETTINGS,
        theme: themeRef.current,
        palette: paletteRef.current,
        density: densityRef.current,
        themePreset: themePresetRef.current,
        layoutPreset: layoutPresetRef.current,
        sound: tweaksRef.current.sound,
        narrate: tweaksRef.current.narrate,
        animate: tweaksRef.current.animate,
        autoplay: tweaksRef.current.controls,
        ...settings,
      };

      const serverTheme = normalizeTheme(resolved.theme);

      // Landing (and other pre-hydrate routes) may already have a fresher local choice.
      // Prefer that and push it up instead of clobbering the toolbar toggle.
      if (appearanceTouchedRef.current) {
        // Push only the fields changed before hydrate. Sending every field
        // replaced the account's saved palette, density, layout and tweaks
        // with this device's defaults when only the theme had been toggled.
        const patch: Partial<AppearanceSettings> = {};
        if (themeRef.current !== initialThemeRef.current) patch.theme = themeRef.current;
        if (paletteRef.current !== initialPaletteRef.current) patch.palette = paletteRef.current;
        if (densityRef.current !== initialDensityRef.current) patch.density = densityRef.current;
        if (themePresetRef.current !== initialThemePresetRef.current) {
          patch.themePreset = themePresetRef.current;
        }
        if (layoutPresetRef.current !== initialLayoutPresetRef.current) {
          patch.layoutPreset = layoutPresetRef.current;
        }
        const localTweaks = tweaksRef.current;
        const initialTweaks = initialTweaksRef.current;
        if (localTweaks.sound !== initialTweaks.sound) patch.sound = localTweaks.sound;
        if (localTweaks.narrate !== initialTweaks.narrate) patch.narrate = localTweaks.narrate;
        if (localTweaks.animate !== initialTweaks.animate) patch.animate = localTweaks.animate;
        if (localTweaks.controls !== initialTweaks.controls) patch.autoplay = localTweaks.controls;
        const merged = {
          theme: patch.theme ?? serverTheme,
          palette: patch.palette ?? normalizePalette(resolved.palette),
          density: patch.density ?? normalizeDensity(resolved.density),
          themePreset: patch.themePreset ?? normalizeThemePreset(resolved.themePreset),
          layoutPreset: patch.layoutPreset ?? normalizeLayoutPreset(resolved.layoutPreset),
        };
        const tweaks = {
          sound: patch.sound ?? resolved.sound,
          narrate: patch.narrate ?? resolved.narrate,
          animate: patch.animate ?? resolved.animate,
          controls: patch.autoplay ?? resolved.autoplay,
        };
        // The touched fields already hold the local choice; adopt the rest.
        if (patch.theme === undefined) setTheme(merged.theme);
        if (patch.palette === undefined) setPalette(merged.palette);
        if (patch.density === undefined) setDensity(merged.density);
        if (patch.themePreset === undefined) setThemePreset(merged.themePreset);
        if (patch.layoutPreset === undefined) setLayoutPreset(merged.layoutPreset);
        setTweaks(tweaks);
        const saved = !Object.keys(patch).length || (await writePreference('appearance', patch));
        if (!stillCurrent()) return;
        appearanceHydratedForRef.current = hydrateFor;
        if (saved) {
          lastSyncedAppearanceRef.current = appearanceSyncKey({ ...merged, tweaks });
          setAppearanceHydrated((n) => n + 1);
        } else {
          lastSyncedAppearanceRef.current = null;
        }
      } else {
        setTheme(serverTheme);
        setPalette(normalizePalette(resolved.palette));
        setDensity(normalizeDensity(resolved.density));
        setThemePreset(normalizeThemePreset(resolved.themePreset));
        setLayoutPreset(normalizeLayoutPreset(resolved.layoutPreset));
        // Absolute patch — toggleTweak can invert if hydrate is interrupted mid-toggle.
        setTweaks({
          sound: resolved.sound,
          narrate: resolved.narrate,
          animate: resolved.animate,
          controls: resolved.autoplay,
        });

        appearanceHydratedForRef.current = hydrateFor;
        lastSyncedAppearanceRef.current = appearanceSyncKey({
          theme: serverTheme,
          palette: normalizePalette(resolved.palette),
          density: normalizeDensity(resolved.density),
          themePreset: normalizeThemePreset(resolved.themePreset),
          layoutPreset: normalizeLayoutPreset(resolved.layoutPreset),
          tweaks: {
            sound: resolved.sound,
            narrate: resolved.narrate,
            animate: resolved.animate,
            controls: resolved.autoplay,
          },
        });
      }

      const serverLanguage = normalizeProgrammingLanguage(settings.programmingLanguage);
      // A language picked before this read landed is the fresher choice, as with
      // the appearance fields above: keep it and push it instead of reverting it.
      const localLanguage = programmingLanguageRef.current;
      const languageTouched = localLanguage !== initialLanguageRef.current;
      const resolvedProgrammingLanguage = languageTouched
        ? localLanguage
        : (serverLanguage ?? localLanguage);
      setProgrammingLanguage(resolvedProgrammingLanguage);
      languageHydratedForRef.current = hydrateFor;
      lastSyncedLanguageRef.current = resolvedProgrammingLanguage;
      hydratedForRef.current = hydrateFor;
      if (languageTouched && resolvedProgrammingLanguage !== serverLanguage) {
        const saved = await writePreference('language', {
          programmingLanguage: resolvedProgrammingLanguage,
        });
        if (saved === false && stillCurrent()) {
          lastSyncedLanguageRef.current = null;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    loading,
    isAnonymous,
    userId,
    loadAttempt,
    writePreference,
    setTheme,
    setPalette,
    setDensity,
    setThemePreset,
    setLayoutPreset,
    setProgrammingLanguage,
    setTweaks,
  ]);

  useEffect(() => {
    if (!enabled || loading || isAnonymous || !userId) return;
    if (languageHydratedForRef.current !== userId) return;
    if (lastSyncedLanguageRef.current === programmingLanguage) return;
    lastSyncedLanguageRef.current = programmingLanguage;
    void writePreference('language', { programmingLanguage }).then((saved) => {
      if (saved === false) lastSyncedLanguageRef.current = null;
    });
  }, [enabled, isAnonymous, loading, programmingLanguage, writePreference, userId]);

  useEffect(() => {
    if (!enabled || loading || isAnonymous || !userId) {
      pendingAppearancePushRef.current = null;
      return;
    }
    if (appearanceHydratedForRef.current !== userId) return;
    const key = appearanceSyncKey({
      theme,
      palette,
      density,
      themePreset,
      layoutPreset,
      tweaks: { sound, narrate, animate, controls },
    });
    if (lastSyncedAppearanceRef.current === key) return;
    lastSyncedAppearanceRef.current = key;
    const send = (): void => {
      pendingAppearancePushRef.current = null;
      if (activeUserIdRef.current !== userId) return;
      void writePreference('appearance', {
        theme,
        palette,
        density,
        themePreset,
        layoutPreset,
        sound,
        narrate,
        animate,
        autoplay: controls,
      }).then((saved) => {
        if (saved === false && lastSyncedAppearanceRef.current === key) {
          lastSyncedAppearanceRef.current = null;
        }
      });
    };
    pendingAppearancePushRef.current = send;
    const timer = setTimeout(send, APPEARANCE_PUSH_DEBOUNCE_MS);
    // A newer value supersedes this one (its own `send` carries every field);
    // the ref keeps the latest closure so unmount can still flush it.
    return () => clearTimeout(timer);
  }, [
    enabled,
    isAnonymous,
    loading,
    userId,
    writePreference,
    theme,
    palette,
    density,
    themePreset,
    layoutPreset,
    sound,
    narrate,
    animate,
    controls,
    appearanceHydrated,
  ]);

  useEffect(
    () => () => {
      const pending = pendingAppearancePushRef.current;
      pendingAppearancePushRef.current = null;
      pending?.();
    },
    [],
  );
}

function appearanceSyncKey(input: {
  theme: string;
  palette: string;
  density: string;
  themePreset: string;
  layoutPreset: string;
  tweaks: { sound: boolean; narrate: boolean; animate: boolean; controls: boolean };
}): string {
  return [
    input.theme,
    input.palette,
    input.density,
    input.themePreset,
    input.layoutPreset,
    input.tweaks.sound ? '1' : '0',
    input.tweaks.narrate ? '1' : '0',
    input.tweaks.animate ? '1' : '0',
    input.tweaks.controls ? '1' : '0',
  ].join('|');
}

/**
 * Builds a UserSettings blob from current workspace appearance state and
 * PUTs it to the server.  For guests it does nothing (returns false).
 */
export async function saveUserSettings(
  isAnonymous: boolean,
  appearance: {
    theme: string;
    palette: string;
    density: string;
    themePreset: string;
    layoutPreset: string;
    programmingLanguage: ProgrammingLanguage;
    tweaks: { sound: boolean; narrate: boolean; animate: boolean; controls: boolean };
  },
): Promise<boolean> {
  if (isAnonymous) return false;
  // Merge so opaque sibling keys (e.g. the Jobs namespace) are not wiped.
  const result = await mergeUserSettings({
    theme: appearance.theme as Required<AppearanceSettings>['theme'],
    palette: appearance.palette as Required<AppearanceSettings>['palette'],
    density: appearance.density as Required<AppearanceSettings>['density'],
    themePreset: appearance.themePreset as Required<AppearanceSettings>['themePreset'],
    layoutPreset: appearance.layoutPreset as Required<AppearanceSettings>['layoutPreset'],
    programmingLanguage: appearance.programmingLanguage,
    sound: appearance.tweaks.sound,
    narrate: appearance.tweaks.narrate,
    animate: appearance.tweaks.animate,
    autoplay: appearance.tweaks.controls,
  });
  return result !== null;
}
