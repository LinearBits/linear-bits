/**
 * Console settings — ONE sheet for everything configurable: appearance,
 * feature modules, engine choices (scorecard template + analysis provider),
 * and saved console profiles. Replaces the two header popovers it merged
 * (StudioAppearanceMenu + ConsoleSettingsMenu).
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  ContrastIcon,
  DownloadIcon,
  MoonIcon,
  PaletteIcon,
  PlayIcon,
  RotateCcwIcon,
  SaveIcon,
  SlidersHorizontalIcon,
  SunIcon,
  Trash2Icon,
  UploadIcon,
  Volume2Icon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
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
  getConsoleConfig,
  patchConsoleConfig,
  resetConsoleConfig,
  setFeatureEnabled,
  useConsoleConfig,
  useFeatureEnabled,
  type FeatureGroup,
} from './consoleConfig';
import {
  applyTemplate,
  deleteTemplate,
  exportTemplateJson,
  getTemplate,
  importTemplateJson,
  listTemplates,
  profileFileName,
  saveTemplate,
} from './consoleTemplates';
import { RUBRIC_TEMPLATES } from './logic/rubricTemplates';
import { listAnalysisProviders } from './analysis/analysisProvider';
import { getStudioState, setStudioOverlay, useStudioField } from './studioStore';
import { getPrepDraft } from '@/store/interview/prepDraftStore';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { newId } from './interviewDomain';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { isImeComposing } from '@/lib/utils/keyboard';

const GROUP_ORDER: FeatureGroup[] = [
  'Prep & Intelligence',
  'Question Toolkit',
  'Evaluation',
  'Recording & Capture',
  'Pacing & Config',
];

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
            setStudioOverlay(null);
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
  const config = useConsoleConfig();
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
            value={config.rubricTemplateId}
            onChange={(e) => patchConsoleConfig({ rubricTemplateId: e.target.value })}
            className={cn(
              'h-8 w-full rounded-md border border-edge bg-secondary px-2 text-ink outline-none focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          >
            {RUBRIC_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {providers.length > 1 ? (
          <label className="grid gap-1">
            <StudioMetaLabel>Analysis engine</StudioMetaLabel>
            <select
              value={config.analysisProviderId}
              onChange={(e) => patchConsoleConfig({ analysisProviderId: e.target.value })}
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
                onChange={(v) => setFeatureEnabled(f.key, v)}
              />
            ))}
          </div>
        ))}
      </div>
      <button
        tabIndex={0}
        type="button"
        onClick={() => resetConsoleConfig()}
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

type ProfileNotice = { tone: 'success' | 'error'; text: string };

function ProfilesSection() {
  const collab = useCanvasCollabOptional();
  const liveRoom =
    collab?.isCollaborating && collab.session.kind === 'interview' ? collab.room : null;
  const [templates, setTemplates] = useState(() => listTemplates());
  const [profileId, setProfileId] = useState('');
  const [saveName, setSaveName] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [notice, setNotice] = useState<ProfileNotice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = () => setTemplates(listTemplates());
  const selected = getTemplate(profileId);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const flash = (next: ProfileNotice) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(next);
    // Success notices fade on their own; errors stay until the next action.
    if (next.tone === 'success') {
      noticeTimer.current = setTimeout(() => setNotice(null), 4000);
    }
  };

  const applyProfile = (id: string) => {
    setProfileId(id);
    setConfirmingDelete(false);
    const t = getTemplate(id);
    if (!t) {
      setNotice(null);
      return;
    }
    applyTemplate(t);
    flash({ tone: 'success', text: `Applied "${t.name}" — features, scorecard and duration set.` });
  };

  const saveProfile = () => {
    const name = saveName.trim();
    if (!name) return;
    // "The current setup" is the prep draft the host is editing. The launch
    // config is null in fresh prep and stale from the previous interview
    // otherwise — only a live room's own config speaks for the setup.
    const { launchConfig, launchRoom, layoutPrefs } = getStudioState();
    const launch =
      liveRoom && launchConfig && (!launchRoom || launchRoom === liveRoom) ? launchConfig : null;
    const draft = getPrepDraft();
    const saved = saveTemplate({
      id: newId('tpl'),
      name,
      layout: layoutPrefs,
      config: getConsoleConfig(),
      durationMinutes: launch?.brief.durationMinutes ?? draft.durationMinutes,
      focus: launch?.brief.focus ?? draft.focus,
    });
    setSaveName('');
    refresh();
    setProfileId(saved.id);
    flash({ tone: 'success', text: `Saved "${saved.name}".` });
  };

  const deleteSelected = () => {
    if (!selected) return;
    deleteTemplate(selected.id);
    setProfileId('');
    setConfirmingDelete(false);
    refresh();
    flash({ tone: 'success', text: `Deleted "${selected.name}".` });
  };

  const exportSelected = () => {
    if (!selected) return;
    downloadBlob(
      profileFileName(selected.name),
      new Blob([exportTemplateJson(selected)], { type: 'application/json' }),
    );
    flash({ tone: 'success', text: `Exported "${selected.name}".` });
  };

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let raw = '';
    try {
      raw = await file.text();
    } catch {
      flash({ tone: 'error', text: 'That file could not be read.' });
      return;
    }
    const result = importTemplateJson(raw);
    if (result.ok) {
      refresh();
      setProfileId(result.template.id);
      setConfirmingDelete(false);
      flash({ tone: 'success', text: `Imported "${result.template.name}".` });
    } else {
      flash({ tone: 'error', text: result.error });
    }
  };

  return (
    <div className="space-y-2.5">
      <p className={cn('text-muted-foreground', chromeText.xs)}>
        A profile captures the whole console — features, scorecard, and duration — as a reusable
        setup.
      </p>
      <div className="grid gap-1">
        <StudioMetaLabel>Apply a profile</StudioMetaLabel>
        <div className="flex items-center gap-1.5">
          <select
            value={profileId}
            onChange={(e) => applyProfile(e.target.value)}
            aria-label="Apply console profile"
            className={cn(
              'h-8 min-w-0 flex-1 rounded-md border border-edge bg-secondary px-2 text-ink2 outline-none focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          >
            <option value="">Choose a profile…</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.builtin ? '' : ' (saved)'}
              </option>
            ))}
          </select>
          {selected && !selected.builtin ? (
            <Tooltip label="Delete saved profile">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Delete saved profile"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-edge bg-secondary text-muted-foreground hover:text-bad"
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          ) : null}
        </div>
        {selected?.description ? (
          <p className={cn('text-muted-foreground', chromeText['2xs'])}>{selected.description}</p>
        ) : null}
        {confirmingDelete && selected && !selected.builtin ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-bad/40 bg-badbg px-2 py-1.5">
            <span className={cn('min-w-0 truncate text-bad', chromeText.xs)}>
              Delete &ldquo;{selected.name}&rdquo;? This can&rsquo;t be undone.
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <button
                tabIndex={0}
                type="button"
                onClick={deleteSelected}
                className={cn(
                  'rounded-md bg-bad px-2 py-0.5 font-medium text-[var(--accent-contrast)] transition-colors hover:opacity-90',
                  chromeText.xs,
                )}
              >
                Delete
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className={cn(
                  'rounded-md px-2 py-0.5 text-muted-foreground hover:text-ink',
                  chromeText.xs,
                )}
              >
                Cancel
              </button>
            </span>
          </div>
        ) : null}
        {notice ? (
          <p
            role="status"
            className={cn(notice.tone === 'success' ? 'text-good' : 'text-bad', chromeText.xs)}
          >
            {notice.text}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1 border-t border-border pt-2">
        <StudioMetaLabel>Share</StudioMetaLabel>
        <div className="flex items-center gap-1.5">
          <button
            tabIndex={!selected ? -1 : 0}
            type="button"
            onClick={exportSelected}
            disabled={!selected}
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-edge bg-secondary px-2 text-ink2 transition-colors hover:text-ink disabled:opacity-40',
              chromeText.xs,
            )}
          >
            <DownloadIcon className="h-3 w-3" /> Export file
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => fileRef.current?.click()}
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-edge bg-secondary px-2 text-ink2 transition-colors hover:text-ink',
              chromeText.xs,
            )}
          >
            <UploadIcon className="h-3 w-3" /> Import file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Import console profile file"
            onChange={(e) => void onImportFile(e)}
          />
        </div>
        <p className={cn('text-muted-foreground', chromeText['2xs'])}>
          Export the selected profile as a file to share it; import a file another interviewer sent
          you.
        </p>
      </div>
      <div className="grid gap-1 border-t border-border pt-2">
        <StudioMetaLabel>Save the current setup</StudioMetaLabel>
        <div className="flex items-center gap-1.5">
          <input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e)) saveProfile();
            }}
            placeholder="Profile name…"
            className={cn(
              'h-8 min-w-0 flex-1 rounded-md border border-edge bg-secondary px-2 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          />
          <button
            tabIndex={0}
            type="button"
            onClick={saveProfile}
            disabled={!saveName.trim()}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground disabled:opacity-40',
              chromeText.sm,
            )}
          >
            <SaveIcon className="h-3 w-3" /> Save
          </button>
        </div>
      </div>
    </div>
  );
}

/** The sheet itself — rendered once by the console bar, opened via studioStore. */
export function ConsoleSettingsSheet() {
  const overlay = useStudioField('overlay');
  const [tab, setTab] = useState<SettingsTab>('features');
  const profilesEnabled = useFeatureEnabled('templates');
  const open = overlay === 'settings';
  // The 'templates' feature gates the whole Profiles section.
  const activeTab = tab === 'profiles' && !profilesEnabled ? 'features' : tab;

  return (
    <ConsoleSheet
      open={open}
      onClose={() => setStudioOverlay(null)}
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
      {activeTab === 'profiles' && profilesEnabled ? <ProfilesSection /> : null}
    </ConsoleSheet>
  );
}
