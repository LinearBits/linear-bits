import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_THEME_PRESET,
  isThemePreset,
  normalizeThemePreset,
  type ThemePreset,
} from '@/styles/themes/themePresets';
import { ensureThemeFontsLoaded } from './themeFonts';
import { ensureThemePacksCssLoaded } from '@/styles/ensureThemeCss';
import type { ShareState } from '@/store/navigation/shareState';
import { normalizeLayoutPreset, type LayoutPreset } from '@/lib/canvas/layoutPrefs';
import {
  normalizeDensity,
  normalizePalette,
  normalizeTheme,
  patchDefaults,
  resolveContrast,
  type Contrast,
  type Density,
  type Palette,
  type Theme,
  type Tweaks,
  type WorkspaceDefaults,
} from './workspace';
import type { WorkspaceAppearanceCtx } from './workspaceContextTypes';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * Apply an appearance mutation, crossfading the whole surface via the View
 * Transitions API when supported. Skipped on the initial mount (`animate`
 * false) and under prefers-reduced-motion so only deliberate theme switches
 * dissolve; unsupported browsers just apply the change instantly.
 */
function applyAppearance(mutate: () => void, animate: boolean) {
  const apply = () => {
    mutate();
    const chrome = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][media="all"]');
    if (chrome) {
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      if (bg && chrome.content !== bg) chrome.content = bg;
    }
  };
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      finished?: Promise<unknown>;
      ready?: Promise<unknown>;
      updateCallbackDone?: Promise<unknown>;
    };
  };
  if (animate && typeof doc.startViewTransition === 'function' && !prefersReducedMotion()) {
    const transition = doc.startViewTransition(apply);
    void transition.finished?.catch(() => undefined);
    void transition.ready?.catch(() => undefined);
    void transition.updateCallbackDone?.catch(() => undefined);
  } else {
    apply();
  }
}

function resolveTheme(shared: ShareState | null, saved: Partial<WorkspaceDefaults>): Theme {
  if (shared?.theme === 'dark' || shared?.theme === 'light') return shared.theme;
  return normalizeTheme(saved.theme);
}

function resolvePalette(shared: ShareState | null, saved: Partial<WorkspaceDefaults>): Palette {
  if (shared?.palette === 'cb' || shared?.palette === 'default') return shared.palette;
  return normalizePalette(saved.palette);
}

function resolveThemePreset(
  shared: ShareState | null,
  saved: Partial<WorkspaceDefaults>,
): ThemePreset {
  if (isThemePreset(shared?.themePreset)) return shared.themePreset;
  return normalizeThemePreset(saved.themePreset);
}

/** Theme, palette, density and display tweaks, plus the document-element sync effects. */
export function useAppearanceState(
  shared: ShareState | null,
  savedDefaults: Partial<WorkspaceDefaults>,
): WorkspaceAppearanceCtx {
  const [theme, setThemeState] = useState<Theme>(() => resolveTheme(shared, savedDefaults));
  const [density, setDensity] = useState<Density>(normalizeDensity(savedDefaults.density));
  const [palette, setPaletteState] = useState<Palette>(() => resolvePalette(shared, savedDefaults));
  const [themePreset, setThemePresetState] = useState<ThemePreset>(() =>
    resolveThemePreset(shared, savedDefaults),
  );
  // Track slices seeded from a share link OR never explicitly chosen by the
  // user. Writing the default `themePreset` on mount froze returning visitors
  // on whatever default shipped when they first opened the app.
  const preserveSaved = useRef({
    theme: shared?.theme === 'dark' || shared?.theme === 'light',
    palette: shared?.palette === 'cb' || shared?.palette === 'default',
    themePreset: isThemePreset(shared?.themePreset) || !isThemePreset(savedDefaults.themePreset),
  });
  // Persist directly here too: confirming the seeded value is a same-value
  // setState, so React bails out and the persist effect would never re-run.
  const setTheme = useCallback((t: Theme) => {
    preserveSaved.current.theme = false;
    setThemeState(t);
    patchDefaults({ theme: t });
  }, []);
  const setPalette = useCallback((p: Palette) => {
    preserveSaved.current.palette = false;
    setPaletteState(p);
    patchDefaults({ palette: p });
  }, []);
  const [contrast, setContrastState] = useState<Contrast>(() =>
    resolveContrast(savedDefaults.contrast),
  );
  const contrastChosen = useRef(savedDefaults.contrast !== undefined);
  const setContrast = useCallback((c: Contrast) => {
    contrastChosen.current = true;
    setContrastState(c);
    patchDefaults({ contrast: c });
  }, []);
  // Until the user picks one, the system setting applies as soon as it changes.
  useEffect(() => {
    const system = window.matchMedia?.('(prefers-contrast: more)');
    const follow = () => {
      if (!contrastChosen.current) setContrastState(resolveContrast(undefined));
    };
    system?.addEventListener?.('change', follow);
    return () => system?.removeEventListener?.('change', follow);
  }, []);
  const [themeLoadAttempt, setThemeLoadAttempt] = useState(0);
  const setThemePreset = useCallback((t: ThemePreset) => {
    preserveSaved.current.themePreset = false;
    setThemePresetState(t);
    setThemeLoadAttempt((n) => n + 1);
    patchDefaults({ themePreset: t });
  }, []);
  const [layoutPreset, setLayoutPreset] = useState<LayoutPreset>(
    normalizeLayoutPreset(savedDefaults.layoutPreset ?? 'TraceFocus'),
  );
  const [tweaks, setTweaks] = useState<Tweaks>({
    moveLog: true,
    caption: true,
    controls: true,
    animate: savedDefaults.animate !== false,
    narrate: savedDefaults.narrate === true,
    sound: savedDefaults.sound === true,
  });

  const cycleDensity = useCallback(() => {
    setDensity((d) => (d === 'compact' ? 'ultra' : d === 'ultra' ? 'spacious' : 'compact'));
  }, []);

  const toggleTweak = useCallback(
    (k: keyof Tweaks) => setTweaks((t) => ({ ...t, [k]: !t[k] })),
    [],
  );

  const patchTweaks = useCallback((patch: Partial<Tweaks>) => {
    setTweaks((t) => ({ ...t, ...patch }));
  }, []);

  const themeMounted = useRef(false);
  const presetMounted = useRef(false);

  useEffect(() => {
    applyAppearance(() => {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      document.documentElement.classList.toggle('cb', palette === 'cb');
      document.documentElement.setAttribute('data-contrast', contrast);
    }, themeMounted.current);
    themeMounted.current = true;
  }, [theme, palette, contrast]);

  const themePackSeq = useRef(0);
  const needsThemePack = themePreset !== DEFAULT_THEME_PRESET;
  useEffect(() => {
    ensureThemeFontsLoaded(themePreset);

    // Mint tokens ship in the boot CSS; other presets need the deferred pack first.
    if (!needsThemePack) {
      themePackSeq.current += 1;
      applyAppearance(
        () => document.documentElement.setAttribute('data-theme', themePreset),
        presetMounted.current,
      );
      presetMounted.current = true;
      return;
    }
    const seq = ++themePackSeq.current;
    void ensureThemePacksCssLoaded().then(
      () => {
        if (themePackSeq.current !== seq) return;
        applyAppearance(
          () => document.documentElement.setAttribute('data-theme', themePreset),
          presetMounted.current,
        );
        presetMounted.current = true;
      },
      () => {
        if (themePackSeq.current !== seq) return;
        // The fallback is temporary. Keep the user's choice for the next load.
        preserveSaved.current.themePreset = true;
        setThemePresetState(DEFAULT_THEME_PRESET);
      },
    );
  }, [needsThemePack, themeLoadAttempt, themePreset]);

  // Portaled dialogs sit outside every `[data-density]` host; index.css gives
  // portal layers this density's type scale through the <html> attribute.
  useEffect(() => {
    document.documentElement.setAttribute('data-ui-density', density);
  }, [density]);

  // Persist appearance so every route (and refresh) reuses the same choice.
  // URL-seeded slices are skipped so the viewer's saved values survive.
  useEffect(() => {
    const seeded = preserveSaved.current;
    patchDefaults({
      ...(seeded.theme ? {} : { theme }),
      ...(seeded.palette ? {} : { palette }),
      density,
      ...(seeded.themePreset ? {} : { themePreset }),
      layoutPreset,
    });
  }, [theme, palette, density, themePreset, layoutPreset]);

  // Stable context value — only re-notify appearance consumers when an
  // appearance slice actually changes (useState setters are stable).
  return useMemo(
    () => ({
      theme,
      setTheme,
      density,
      setDensity,
      cycleDensity,
      palette,
      setPalette,
      contrast,
      setContrast,
      themePreset,
      setThemePreset,
      layoutPreset,
      setLayoutPreset,
      tweaks,
      toggleTweak,
      setTweaks: patchTweaks,
    }),
    [
      theme,
      setTheme,
      density,
      cycleDensity,
      palette,
      setPalette,
      contrast,
      setContrast,
      themePreset,
      setThemePreset,
      layoutPreset,
      tweaks,
      toggleTweak,
      patchTweaks,
    ],
  );
}
