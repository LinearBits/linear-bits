/**
 * Console settings — ONE sheet for everything configurable: appearance,
 * feature modules, engine choices (scorecard template + analysis provider),
 * and saved console profiles. Replaces the two header popovers it merged
 * (StudioAppearanceMenu + ConsoleSettingsMenu).
 */
import { Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ContrastIcon,
  MoonIcon,
  PaletteIcon,
  PlayIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  SunIcon,
  Volume2Icon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { PillChoiceGroup } from '@linearbits/design/ui/DialogStudio';
import { chromeText } from '@/shell/chromeUi';
import { COLOR_BLIND_PALETTE_LABEL } from '@/lib/chrome/appearanceLabels';
import {
  useWorkspaceAppearance,
  useWorkspaceChrome,
  type Density,
  type Theme,
  type ThemePreset,
} from '@/store/workspace';
import { THEME_META } from '@/styles/themes/registry';
import { ConsoleSheet } from './overlays';
import { StudioMetaLabel, StudioToggle } from '@/shell/studioPrimitives';
import {
  FEATURE_CATALOG,
  patchConsoleConfig,
  resetConsoleConfig,
  setFeatureEnabled,
  useConsoleConfig,
  useFeatureEnabled,
  type FeatureGroup,
} from './consoleConfig';
import { useRubricTemplate, useRubricTemplates } from './logic/rubricLibrary';
import { lazyTemplates } from '../templates/lazyTemplates';
import type { TemplatesMode } from '../templates/RowTemplates';
import { listAnalysisProviders } from './analysis/analysisProvider';
import { setStudioOverlay, useStudioField } from './studioStore';

const GROUP_ORDER: FeatureGroup[] = [
  'Prep & Intelligence',
  'Question Toolkit',
  'Evaluation',
  'Recording & Capture',
  'Pacing & Config',
];

const ProfilesSection = lazy(() =>
  import('./ConsoleProfilesSection').then((module) => ({ default: module.ProfilesSection })),
);
const RubricTemplates = lazyTemplates(() =>
  import('./RubricTemplates').then((module) => module.RubricTemplates),
);

type SettingsTab = 'features' | 'appearance' | 'profiles';

function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { v: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex gap-0.5 rounded-lg border border-border bg-muted/40 p-0.5"
    >
      {options.map((o) => (
        <button
          tabIndex={0}
          key={o.v}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 font-medium transition-all active:scale-[0.98]',
            chromeText.xs,
            value === o.v
              ? 'bg-card text-ink shadow-theme-xs ring-1 ring-border/50'
              : 'text-muted-foreground hover:bg-muted/60 hover:text-ink',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function playTestChime(): void {
  if (
    typeof window === 'undefined' ||
    !('AudioContext' in window || 'webkitAudioContext' in window)
  ) {
    return;
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.38);
    window.setTimeout(() => void ctx.close(), 500);
  } catch {
    // audio context may fail in sandboxed or headless environments
  }
}

function AppearanceSection() {
  const runtime = useAppRuntime();
  const {
    theme,
    setTheme,
    density,
    setDensity,
    palette,
    setPalette,
    themePreset,
    setThemePreset,
    tweaks,
    toggleTweak,
  } = useWorkspaceAppearance();
  const { openSettings } = useWorkspaceChrome();
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <StudioMetaLabel>Theme</StudioMetaLabel>
        <Segmented<Theme>
          ariaLabel="Color theme"
          value={theme}
          onChange={setTheme}
          options={[
            { v: 'light', label: 'Light', icon: <SunIcon className="h-3 w-3" /> },
            { v: 'dark', label: 'Dark', icon: <MoonIcon className="h-3 w-3" /> },
          ]}
        />
      </div>
      <div className="space-y-1">
        <StudioMetaLabel>Density</StudioMetaLabel>
        <Segmented<Density>
          ariaLabel="UI density"
          value={density}
          onChange={setDensity}
          options={[
            { v: 'ultra', label: 'Ultra' },
            { v: 'compact', label: 'Compact' },
            { v: 'spacious', label: 'Spacious' },
          ]}
        />
      </div>
      <div className="space-y-1">
        <StudioMetaLabel>Preset</StudioMetaLabel>
        <div className="grid grid-cols-2 gap-1">
          {THEME_META.map((t) => {
            const selected = themePreset === t.id;
            return (
              <button
                tabIndex={0}
                key={t.id}
                type="button"
                onClick={() => setThemePreset(t.id as ThemePreset)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-left transition-colors',
                  selected
                    ? 'border-primary bg-primary/10 text-ink'
                    : 'border-border text-muted-foreground hover:border-primary/40 hover:text-ink',
                )}
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-border"
                  style={{ background: t.swatch }}
                  aria-hidden
                />
                <span className={cn('min-w-0 truncate', chromeText.xs)}>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-0.5 border-t border-border pt-2">
        <StudioToggle
          label={
            <span className="inline-flex items-center gap-1.5">
              <ContrastIcon className="h-3 w-3" /> {COLOR_BLIND_PALETTE_LABEL}
            </span>
          }
          hint="Safer accents for deuteranopia / protanopia"
          checked={palette === 'cb'}
          onChange={() => setPalette(palette === 'cb' ? 'default' : 'cb')}
        />
        <StudioToggle
          label="Animations"
          hint="Card and panel transitions"
          checked={tweaks.animate}
          onChange={() => toggleTweak('animate')}
        />
        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <div className="min-w-0 flex-1">
            <StudioToggle
              label={
                <span className="inline-flex items-center gap-1.5">
                  <Volume2Icon className="h-3 w-3" /> Sound cues
                </span>
              }
              hint="Stage timer chimes & audio feedback"
              checked={tweaks.sound !== false}
              onChange={() => toggleTweak('sound')}
            />
          </div>
          <button
            tabIndex={tweaks.sound === false ? -1 : 0}
            type="button"
            aria-label="Preview sound cue"
            onClick={playTestChime}
            disabled={tweaks.sound === false}
            className={cn(
              'inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border bg-secondary px-2 text-muted-foreground transition-all hover:bg-muted hover:text-ink active:scale-95 disabled:opacity-40 disabled:pointer-events-none',
              chromeText['2xs'],
            )}
          >
            <PlayIcon className="h-2.5 w-2.5" /> Test
          </button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
        <p className={cn('min-w-0 flex-1 text-muted-foreground', chromeText['2xs'])}>
          Appearance is yours only — invite links never carry it, so the candidate keeps their own
          theme.
        </p>
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setStudioOverlay(null, runtime);
            openSettings('appearance');
          }}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-ink',
            chromeText.xs,
          )}
        >
          <SlidersHorizontalIcon className="h-3 w-3" />
          All settings
        </button>
      </div>
    </div>
  );
}

function FeaturesSection() {
  const runtime = useAppRuntime();
  const config = useConsoleConfig();
  const rubric = useRubricTemplate(config.rubricTemplateId);
  const rubrics = useRubricTemplates();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const pickRubric = (rubricTemplateId: string) =>
    patchConsoleConfig({ rubricTemplateId }, runtime);
  const providers = listAnalysisProviders();
  const grouped = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        items: FEATURE_CATALOG.filter((f) => f.group === group),
      })),
    [],
  );
  const enabledCount = FEATURE_CATALOG.filter((f) => config.features[f.key] !== false).length;

  return (
    <div className="space-y-3">
      <div className="grid gap-2">
        <label className="grid gap-1">
          <StudioMetaLabel>Scorecard template</StudioMetaLabel>
          <select
            value={rubric.id}
            onChange={(e) => pickRubric(e.target.value)}
            className={cn(
              'h-8 w-full rounded-md border border-edge bg-secondary px-2 text-ink outline-none focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          >
            {rubrics.saved.length > 0 ? (
              <optgroup label="Yours">
                {rubrics.saved.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            <optgroup label="Built in">
              {rubrics.builtIn.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setBrowsing('browse')}
          className={cn(
            'justify-self-start rounded-md px-1 py-0.5 text-ink2 underline-offset-2 hover:text-ink hover:underline',
            chromeText.xs,
          )}
        >
          Browse and edit scorecards
        </button>
        <RubricTemplates
          mode={browsing}
          activeId={rubric.id}
          onUse={pickRubric}
          onClose={() => setBrowsing(null)}
        />
        {providers.length > 1 ? (
          providers.length <= 4 ? (
            <div className="grid gap-1">
              <StudioMetaLabel>Analysis engine</StudioMetaLabel>
              <PillChoiceGroup
                aria-label="Analysis engine"
                value={config.analysisProviderId}
                onChange={(value) => patchConsoleConfig({ analysisProviderId: value }, runtime)}
                showIndicator={false}
                options={providers.map((p) => ({ value: p.id, label: p.label }))}
              />
            </div>
          ) : (
            <label className="grid gap-1">
              <StudioMetaLabel>Analysis engine</StudioMetaLabel>
              <select
                value={config.analysisProviderId}
                onChange={(e) =>
                  patchConsoleConfig({ analysisProviderId: e.target.value }, runtime)
                }
                className={cn(
                  'h-8 w-full rounded-md border border-edge bg-secondary px-2 text-ink outline-none focus:border-[var(--focus-ring)]',
                  chromeText.sm,
                )}
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
        <StudioMetaLabel>Feature modules</StudioMetaLabel>
        <span className={cn('text-muted-foreground', chromeText['2xs'])}>
          {enabledCount}/{FEATURE_CATALOG.length} on
        </span>
      </div>
      <div className="space-y-2.5">
        {grouped.map(({ group, items }) => (
          <div key={group} className="space-y-0.5">
            <span
              className={cn(
                'block font-semibold uppercase tracking-wider text-muted-foreground/80',
                chromeText['2xs'],
              )}
            >
              {group}
            </span>
            {items.map((f) => (
              <StudioToggle
                key={f.key}
                label={f.label}
                hint={f.description}
                checked={config.features[f.key] !== false}
                onChange={(v) => setFeatureEnabled(f.key, v, runtime)}
              />
            ))}
          </div>
        ))}
      </div>
      <button
        tabIndex={0}
        type="button"
        onClick={() => resetConsoleConfig(runtime)}
        className={cn(
          'inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-muted-foreground hover:text-ink',
          chromeText.xs,
        )}
      >
        <RotateCcwIcon className="h-3 w-3" /> Reset all features
      </button>
    </div>
  );
}

/** The sheet itself — rendered once by the console bar, opened via studioStore. */
export function ConsoleSettingsSheet() {
  const runtime = useAppRuntime();
  const overlay = useStudioField('overlay');
  const [tab, setTab] = useState<SettingsTab>('features');
  const profilesEnabled = useFeatureEnabled('templates');
  const open = overlay === 'settings';
  // The 'templates' feature gates the whole Profiles section.
  const activeTab = tab === 'profiles' && !profilesEnabled ? 'features' : tab;

  return (
    <ConsoleSheet
      open={open}
      onClose={() => setStudioOverlay(null, runtime)}
      icon={SlidersHorizontalIcon}
      title="Console settings"
      description="Features, engines, appearance, and saved profiles"
    >
      <div className="mb-3">
        <Segmented<SettingsTab>
          ariaLabel="Settings section"
          value={activeTab}
          onChange={setTab}
          options={[
            { v: 'features', label: 'Features' },
            { v: 'appearance', label: 'Appearance', icon: <PaletteIcon className="h-3 w-3" /> },
            ...(profilesEnabled ? [{ v: 'profiles' as const, label: 'Profiles' }] : []),
          ]}
        />
      </div>
      {activeTab === 'features' ? <FeaturesSection /> : null}
      {activeTab === 'appearance' ? <AppearanceSection /> : null}
      {activeTab === 'profiles' && profilesEnabled ? (
        <Suspense
          fallback={
            <p role="status" className={cn('text-muted-foreground', chromeText.xs)}>
              Loading profiles…
            </p>
          }
        >
          <ProfilesSection />
        </Suspense>
      ) : null}
    </ConsoleSheet>
  );
}
