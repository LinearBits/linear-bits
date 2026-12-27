import { lazy, Suspense, useId, useLayoutEffect, useRef, useState } from 'react';
import { PanelBodyErrorBoundary } from '@/core/panelBodyErrorBoundary';
import { BlocksIcon, XIcon, SettingsIcon, CloudIcon, CloudOffIcon } from 'lucide-react';
import {
  useWorkspaceAppearance,
  useWorkspaceCanvasHud,
  useWorkspaceChrome,
  patchDefaults,
  type Density,
  type Theme,
} from '@/store/workspace';
import { THEME_META, type ThemePreset } from '@/styles/themes/registry';
// Deep import: the layout barrel re-exports layoutAlgorithms, which
// carries all of xyflow (~57 KiB gz) into this dialog's chunk.
import {
  LAYOUT_PRESETS,
  type LayoutPreset,
  type BgVariant,
  type EdgePathType,
} from '@/lib/canvas/layoutPrefs';
import {
  SIDEBAR_BEHAVIOR_OPTIONS,
  type SidebarBehavior,
} from '@linearbits/design/ui/SidebarControl';
import { InfoTooltip, LoadingLine } from '@linearbits/design/ui/ChromePolish';
import { Toggle } from '@/components/shared/Toggle';
import { Label, RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '@/shell/chromeUi';
import { ProfileIntegrationsSection } from './ProfileIntegrationsSection';
import { SavedAiCoachDataSection } from './SavedAiCoachDataSection';
import { SettingsSectionTabs } from './SettingsSectionTabs';
import { BUILT_IN_SETTINGS_SECTIONS, type SettingsSection } from './settingsSections';
import { InstalledExtensionsSettingsSection, useSettingsTabExtensions } from './extensions';
import { useAuth } from '@/shell/auth';
import { saveUserSettings } from './useUserSettingsSync';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { isNarrationSupported, useNarrationEnabled } from '@/hooks/useNarration';
// Deep import: the user-prefs barrel re-exports editorPrefs, whose CodeMirror
// theme import drags ~239 KiB gz of editor code into this dialog's chunk.
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import {
  PROGRAMMING_LANGUAGE_LABELS,
  PROGRAMMING_LANGUAGES,
  type ProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { COLOR_BLIND_PALETTE_LABEL, MORE_CONTRAST_LABEL } from '@/lib/chrome/appearanceLabels';
import { useAppSidebarBehavior } from '@/store/user-prefs/appSidebarPrefs';
import './settings-dialog.css';

const TemplatesSection = lazy(async () => ({
  default: (await import('./TemplatesSection')).TemplatesSection,
}));

function FieldGroup({
  label,
  children,
}: {
  readonly label: string;
  readonly children: React.ReactNode;
}) {
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="shared-field flex min-w-0 flex-col gap-1 wrap-anywhere"
    >
      <span id={labelId}>
        <Label className="shared-field__label">{label}</Label>
      </span>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="settings-segmented flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          tabIndex={0}
          key={o.v}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            `settings-segmented__button ${RADIUS_CTRL} border px-2 py-0.5 font-medium transition-all active:scale-[0.98]`,
            value === o.v
              ? 'border-border-brand bg-brand-200/50 text-ink shadow-theme-xs'
              : 'border-border-control bg-control text-foreground-light hover:border-border-control-hover hover:bg-surface-200 hover:text-ink',
            value === o.v && 'is-active',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsDialog() {
  const titleId = useId();
  const { settingsOpen, setSettingsOpen, settingsTab, setSettingsTab } = useWorkspaceChrome();
  const canvasHud = useWorkspaceCanvasHud();
  const {
    theme,
    setTheme,
    palette,
    setPalette,
    contrast,
    setContrast,
    density,
    setDensity,
    themePreset,
    setThemePreset,
    layoutPreset,
    setLayoutPreset,
    tweaks,
    toggleTweak,
  } = useWorkspaceAppearance();
  const { isAnonymous, userId } = useAuth();
  const extensionTabs = useSettingsTabExtensions();
  // Account sync of settings follows saved learning (Pro, not "keep on this
  // device"); local defaults work for everyone.
  const settingsSync = usePersonalizationAccess();
  const canSyncSettings = !isAnonymous && settingsSync.savesToAccount;
  const narrationEnabled = useNarrationEnabled() && isNarrationSupported();
  const [programmingLanguage, setProgrammingLanguage] = useProgrammingLanguage();
  const [sidebarBehavior, setSidebarBehavior] = useAppSidebarBehavior();
  const [saving, setSaving] = useState(false);
  const [syncOutcome, setSyncOutcome] = useState<{ key: string; ok: boolean }>();
  const panelRef = useRef<HTMLDivElement>(null);
  const dialogSession = useRef(0);

  // Also the Escape handler: the hook owns the key, so a second window-level
  // listener here would close the dialog twice.
  useFocusTrap(settingsOpen, panelRef, {
    onEscape: () => setSettingsOpen(false),
    initialFocusSelector: '.settings-dialog__close',
  });

  useLayoutEffect(() => {
    dialogSession.current += 1;
    setSaving(false);
    setSyncOutcome(undefined);
    return () => {
      dialogSession.current += 1;
    };
  }, [settingsOpen, userId, isAnonymous]);

  const settingsTabs: readonly SettingsSection[] = [
    ...BUILT_IN_SETTINGS_SECTIONS,
    ...extensionTabs.map(
      ({ id, label }) => ({ id, label, icon: BlocksIcon, group: 'Integrations & apps' }) as const,
    ),
  ];
  const selectedTab =
    settingsTabs.find((tab) => tab.id === settingsTab) ?? BUILT_IN_SETTINGS_SECTIONS[0];
  const activeExtensionTab = extensionTabs.find((ext) => ext.id === selectedTab.id);

  useLayoutEffect(() => {
    const dialog = panelRef.current;
    if (!settingsOpen || !dialog) return;
    const body = dialog.querySelector<HTMLElement>('.settings-dialog__body');
    if (body) body.scrollTop = 0;
    dialog
      .querySelector<HTMLElement>('.settings-dialog__tab[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [settingsOpen, selectedTab.id]);

  if (!settingsOpen) return null;

  const appearanceKey = JSON.stringify([
    theme,
    palette,
    density,
    themePreset,
    layoutPreset,
    tweaks,
    programmingLanguage,
    canvasHud?.snap,
  ]);
  const currentOutcome = syncOutcome?.key === appearanceKey ? syncOutcome : undefined;
  const savedToCloud = currentOutcome?.ok === true;
  const syncFailed = currentOutcome?.ok === false;

  const persist = async () => {
    const session = dialogSession.current;
    setSaving(true);
    setSyncOutcome(undefined);
    try {
      patchDefaults({
        theme,
        palette,
        density,
        themePreset,
        layoutPreset,
        autoplay: tweaks.controls,
        sound: tweaks.sound,
        narrate: tweaks.narrate,
        animate: tweaks.animate,
        ...(canvasHud ? { snap: canvasHud.snap } : {}),
      });
      if (!canSyncSettings) {
        setSettingsOpen(false);
        return;
      }
      const ok = await saveUserSettings(isAnonymous, {
        theme,
        palette,
        density,
        themePreset,
        layoutPreset,
        tweaks,
        programmingLanguage,
      }).catch(() => false);
      if (dialogSession.current === session) setSyncOutcome({ key: appearanceKey, ok });
    } finally {
      if (dialogSession.current === session) setSaving(false);
    }
  };

  const tabId = (id: string) => `${titleId}-tab-${id}`;
  const bodyId = `${titleId}-panel`;

  return (
    <div
      className="settings-dialog-backdrop fixed inset-0 z-[60] grid place-items-center bg-bg/70 p-4 backdrop-blur-sm"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        ref={panelRef}
        className="settings-dialog flex min-w-0 max-h-[calc(100dvh-2rem)] w-[48rem] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg border border-border-overlay bg-surface-100 shadow-theme-xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="settings-dialog__header flex shrink-0 items-center gap-2.5 border-b border-border-default bg-surface-75 px-4 py-2.5">
          <span
            aria-hidden="true"
            className="settings-dialog__icon grid size-8 shrink-0 place-items-center rounded-md border border-border-default bg-surface-200 text-foreground-light"
          >
            <SettingsIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2
            id={titleId}
            className={cn('min-w-0 flex-1 heading-subSection text-ink', chromeText.base)}
          >
            Settings
          </h2>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="settings-dialog__close grid size-9 shrink-0 place-items-center rounded-lg text-foreground-lighter transition-colors hover:bg-surface-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:size-11"
            aria-label="Close settings"
            aria-keyshortcuts="Escape"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </header>
        <LoadingLine loading={saving} label="Saving settings" className="-mt-px" />

        <div className="settings-dialog__layout flex min-h-0 min-w-0 flex-col sm:flex-row">
          <SettingsSectionTabs
            sections={settingsTabs}
            active={selectedTab.id}
            panelId={bodyId}
            tabId={tabId}
            onSelect={setSettingsTab}
          />

          <div
            id={bodyId}
            role="tabpanel"
            data-settings-tab={selectedTab.id}
            aria-labelledby={tabId(selectedTab.id)}
            tabIndex={0}
            className="settings-dialog__body ws-scroll min-h-0 min-w-0 max-h-[70dvh] flex-1 space-y-3 overflow-y-auto overscroll-contain bg-studio p-4"
          >
            {activeExtensionTab ? (
              <PanelBodyErrorBoundary resetKey={activeExtensionTab.id}>
                <Suspense fallback={null}>
                  <activeExtensionTab.Component />
                </Suspense>
              </PanelBodyErrorBoundary>
            ) : selectedTab.id === 'profile' ? (
              <>
                <ProfileIntegrationsSection unavailableMessage="No integrations are available for this account." />
                <SavedAiCoachDataSection />
              </>
            ) : selectedTab.id === 'templates' ? (
              <PanelBodyErrorBoundary resetKey="templates">
                <Suspense fallback={null}>
                  <TemplatesSection />
                </Suspense>
              </PanelBodyErrorBoundary>
            ) : selectedTab.id === 'extensions' ? (
              <InstalledExtensionsSettingsSection onNavigate={() => setSettingsOpen(false)} />
            ) : selectedTab.id === 'appearance' ? (
              <>
                <h3 className="settings-dialog__group">Display</h3>
                <div className="settings-dialog__section">
                  <FieldGroup label="Theme">
                    <Segmented<Theme>
                      value={theme}
                      onChange={setTheme}
                      options={[
                        { v: 'light', label: 'Light' },
                        { v: 'dark', label: 'Dark' },
                      ]}
                    />
                  </FieldGroup>
                </div>

                <div className="settings-dialog__section">
                  <Toggle
                    label={COLOR_BLIND_PALETTE_LABEL}
                    checked={palette === 'cb'}
                    onChange={() => setPalette(palette === 'cb' ? 'default' : 'cb')}
                  />
                </div>

                <div className="settings-dialog__section">
                  <Toggle
                    label={MORE_CONTRAST_LABEL}
                    hint="Stronger small text and borders, on this device."
                    checked={contrast === 'more'}
                    onChange={() => setContrast(contrast === 'more' ? 'standard' : 'more')}
                  />
                </div>

                <div className="settings-dialog__section">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <FieldGroup label="Density">
                        <Segmented<Density>
                          value={density}
                          onChange={setDensity}
                          options={[
                            { v: 'ultra', label: 'Ultra' },
                            { v: 'compact', label: 'Compact' },
                            { v: 'spacious', label: 'Spacious' },
                          ]}
                        />
                      </FieldGroup>
                    </div>
                    <InfoTooltip label="About density" align="right" placement="below">
                      Controls spacing and chrome compactness across tables, toolbars, and studio
                      panes.
                    </InfoTooltip>
                  </div>
                </div>

                <div className="settings-dialog__section">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <FieldGroup label="Sidebar control">
                        <Segmented<SidebarBehavior>
                          value={sidebarBehavior}
                          onChange={setSidebarBehavior}
                          options={SIDEBAR_BEHAVIOR_OPTIONS.map((opt) => ({
                            v: opt.value,
                            label: opt.label,
                          }))}
                        />
                      </FieldGroup>
                    </div>
                    <InfoTooltip label="About sidebar control" align="right" placement="below">
                      Choose whether the sidebar stays pinned, stays collapsed to icons, or expands
                      on hover. Dense canvases and inner-sidebar pages keep it tucked in the header.
                    </InfoTooltip>
                  </div>
                </div>

                <div className="settings-dialog__section">
                  <FieldGroup label="Theme preset">
                    <div className="grid max-h-[180px] grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-1.5 overflow-y-auto p-0.5">
                      {THEME_META.map((t) => {
                        const isSelected = themePreset === t.id;
                        return (
                          <button
                            tabIndex={0}
                            key={t.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setThemePreset(t.id as ThemePreset)}
                            className={cn(
                              `group flex items-center gap-2 border px-2.5 py-2 text-left transition-colors ${RADIUS_CTRL}`,
                              isSelected
                                ? 'border-border-brand bg-brand-200/40 text-ink ring-1 ring-brand-500/30'
                                : 'border-border-default bg-surface-100 text-foreground-light hover:border-border-strong hover:bg-surface-200/70 hover:text-ink',
                            )}
                          >
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-border-strong shadow-xs"
                              style={{ background: t.swatch }}
                            />
                            <span className="min-w-0 flex-1 text-xs font-medium [overflow-wrap:anywhere]">
                              {t.label}
                            </span>
                            <span
                              aria-hidden="true"
                              className={cn(
                                'grid size-3.5 shrink-0 place-items-center rounded-full border transition-colors',
                                isSelected
                                  ? 'border-brand-500 bg-brand-500/15'
                                  : 'border-border-control bg-surface-75',
                              )}
                            >
                              {isSelected ? (
                                <span className="size-1.5 rounded-full bg-brand-500" />
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </FieldGroup>
                </div>
              </>
            ) : selectedTab.id === 'workspace' ? (
              <>
                <h3 className="settings-dialog__group">Workspace defaults</h3>

                <div className="settings-dialog__section">
                  <FieldGroup label="Code language">
                    <Segmented<ProgrammingLanguage>
                      value={programmingLanguage}
                      onChange={setProgrammingLanguage}
                      options={PROGRAMMING_LANGUAGES.map((v) => ({
                        v,
                        label: PROGRAMMING_LANGUAGE_LABELS[v],
                      }))}
                    />
                  </FieldGroup>
                </div>

                <div className="settings-dialog__section">
                  <FieldGroup label="Default layout preset">
                    <Segmented<LayoutPreset>
                      value={layoutPreset}
                      onChange={setLayoutPreset}
                      options={LAYOUT_PRESETS.map((p) => ({ v: p, label: p }))}
                    />
                  </FieldGroup>
                </div>

                {canvasHud && (
                  <>
                    <div className="settings-dialog__section">
                      <FieldGroup label="Edge style">
                        <Segmented<EdgePathType>
                          value={canvasHud.edgeOpts.pathType}
                          onChange={(v) => canvasHud.setEdgeOpts((o) => ({ ...o, pathType: v }))}
                          options={[
                            { v: 'bezier', label: 'Bezier' },
                            { v: 'smoothstep', label: 'Smooth' },
                            { v: 'step', label: 'Step' },
                            { v: 'straight', label: 'Straight' },
                          ]}
                        />
                      </FieldGroup>
                    </div>
                    <div className="settings-dialog__section">
                      <FieldGroup label="Canvas background">
                        <Segmented<BgVariant>
                          value={canvasHud.bg}
                          onChange={canvasHud.setBg}
                          options={[
                            { v: 'dots', label: 'Dots' },
                            { v: 'lines', label: 'Lines' },
                            { v: 'cross', label: 'Cross' },
                            { v: 'none', label: 'None' },
                          ]}
                        />
                      </FieldGroup>
                    </div>
                    <div className="settings-dialog__section">
                      <Toggle
                        label="Snap to grid"
                        checked={canvasHud.snap}
                        onChange={canvasHud.setSnap}
                      />
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <h3 className="settings-dialog__group">Sound & motion</h3>
                <div className="settings-dialog__section settings-dialog__section--toggles">
                  <Toggle
                    label="Sound cues"
                    checked={tweaks.sound}
                    onChange={() => toggleTweak('sound')}
                  />
                  {narrationEnabled ? (
                    <Toggle
                      label="Narration"
                      checked={tweaks.narrate}
                      onChange={() => toggleTweak('narrate')}
                    />
                  ) : null}
                  <Toggle
                    label="Animations"
                    checked={tweaks.animate}
                    onChange={() => toggleTweak('animate')}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {selectedTab.group === 'Preferences' && (
          <footer className="settings-dialog__footer flex shrink-0 flex-wrap items-center gap-2 border-t border-border-default bg-surface-75 px-4 py-2.5">
            {!canSyncSettings ? (
              <SaveToAccountHint
                source="canvas-settings"
                what="your settings"
                title="Sync your settings with Pro"
                lede="Pro keeps your theme, layout, and language the same on every device."
                className="mr-auto"
              />
            ) : null}
            {canSyncSettings && (
              <span
                role="status"
                className={cn(
                  'mr-auto flex items-center gap-1 transition-opacity',
                  chromeText.xs,
                  savedToCloud
                    ? 'text-accent opacity-100'
                    : syncFailed
                      ? 'text-bad opacity-100'
                      : 'text-ink3 opacity-70',
                )}
              >
                {savedToCloud ? (
                  <>
                    <CloudIcon className="h-3 w-3" aria-hidden="true" />
                    Synced to your account
                  </>
                ) : syncFailed ? (
                  <>
                    <CloudOffIcon className="h-3 w-3" aria-hidden="true" />
                    Couldn&apos;t sync — saved on this device
                  </>
                ) : (
                  <>
                    <CloudIcon className="h-3 w-3" aria-hidden="true" />
                    Saves to your account
                  </>
                )}
              </span>
            )}
            <button
              tabIndex={0}
              type="button"
              onClick={() => setSettingsOpen(false)}
              className={cn(
                `settings-dialog__cancel border border-border-control bg-control px-2.5 py-1 text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink active:scale-[0.98] ${RADIUS_CTRL}`,
                chromeText.sm,
              )}
            >
              Close
            </button>
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              onClick={() => void persist()}
              disabled={saving}
              className={cn(
                `settings-dialog__save border border-border-brand bg-primary-solid px-3 py-1 font-semibold text-primary-solid-foreground shadow-theme-sm transition hover:bg-primary-solid-hover active:scale-[0.98] disabled:opacity-60 ${RADIUS_CTRL}`,
                chromeText.sm,
              )}
            >
              {saving ? 'Saving…' : syncFailed ? 'Retry sync' : 'Save'}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
