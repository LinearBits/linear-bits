import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Loader2, MoreHorizontal, RefreshCw, RotateCcw, Save } from 'lucide-react';
import {
  getAdminSiteConfig,
  listAdminPages,
  putAdminSiteConfig,
} from '@linearbits/shared/api/adminUsersApi';
import { AdminConsoleCanvas } from '@admin/shell/console';
import {
  btnCls,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
  ErrorRetry,
  LoadingLine,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Popover } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import {
  fetchAdminFeatureFlags,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import { DailyReportSettingsPanel } from './DailyReportSettingsPanel';
import { ConfigSectionNavigation } from './ConfigSectionNavigation';
import {
  CHANNELS,
  DEFAULT_FREE_LANGUAGES,
  HERO_SLUG_KEY,
  PRESETS,
  SOLUTION_LANGUAGES_KEY,
  announcementBannerError,
  bannerIdFor,
  buildSiteConfigPatch,
  configChanges,
  hydrateConfig,
  isBannerKey,
  isLegalKey,
  legalTermsError,
  menuItemCls,
  type AnnouncementBannerTone,
  type ConfigFormState,
  type ConsoleSiteConfig,
  type SaveConflict,
  type VersionedSiteConfig,
} from './configWorkbenchModel';
import { SaveConflictBanner } from './ConfigWorkbenchPanels';
import {
  AnnouncementBannerConfigPanel,
  LayoutConfigPanel,
  LegalTermsConfigPanel,
  MaintenanceConfigPanel,
} from './ConfigCoreFormPanels';
import {
  ConfigPreviewPanel,
  ConfigPublishDialog,
  FlagsSummaryPanel,
  JobsSettingsPanel,
  SolutionLanguagesPanel,
} from './ConfigFeatureAndPreviewPanels';

export function ConfigWorkbench() {
  const { toast } = useToast();
  // GET /api/admin/config/site is Config `view` and the PUT is `manage`; the
  // flag summary reads a route gated on the Flags module. A view grant reads
  // the stored config with every control locked, and a missing grant is named
  // instead of offering a Retry that could never succeed.
  const canViewConfig = useAdminModulePermission('config', 'view');
  const canManageConfig = useAdminModulePermission('config', 'manage');
  const readOnly = !canManageConfig;
  const canViewFlags = useAdminModulePermission('flags', 'view');
  const { refresh: refreshSiteConfig } = useSiteConfig();
  const [cfg, setCfg] = useState<VersionedSiteConfig | null>(null);
  const [flagSnapshot, setFlagSnapshot] = useState<AdminFeatureFlagSnapshot | null>(null);
  const [flagLoadError, setFlagLoadError] = useState('');
  const [flagsLoading, setFlagsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState('');
  const [heroSlug, setHeroSlug] = useState('');
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [legalVersion, setLegalVersion] = useState('');
  const [legalUrl, setLegalUrl] = useState('');
  const [legalEffectiveAt, setLegalEffectiveAt] = useState('');
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerId, setBannerId] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerHref, setBannerHref] = useState('');
  const [bannerTone, setBannerTone] = useState<AnnouncementBannerTone>('info');
  const [bannerDismissible, setBannerDismissible] = useState(true);
  const [freeSolutionLanguages, setFreeSolutionLanguages] =
    useState<string[]>(DEFAULT_FREE_LANGUAGES);
  // Once the operator types an id by hand it stops following the message.
  const [bannerIdTouched, setBannerIdTouched] = useState(false);
  const [pageSlugs, setPageSlugs] = useState<string[]>([]);
  const [pagesLoading, setPagesLoading] = useState(true);
  const [pagesError, setPagesError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [conflict, setConflict] = useState<SaveConflict | null>(null);
  const [reloadingLatest, setReloadingLatest] = useState(false);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);

  const syncFromConfig = useCallback((nextConfig: VersionedSiteConfig) => {
    const form = hydrateConfig(nextConfig);
    setCfg(nextConfig);
    setHeroSlug(form.heroSlug);
    setMaintenanceEnabled(form.maintenanceEnabled);
    setMaintenanceMessage(form.maintenanceMessage);
    setLegalVersion(form.legalVersion);
    setLegalUrl(form.legalUrl);
    setLegalEffectiveAt(form.legalEffectiveAt);
    setBannerEnabled(form.bannerEnabled);
    setBannerId(form.bannerId);
    setBannerMessage(form.bannerMessage);
    setBannerHref(form.bannerHref);
    setBannerTone(form.bannerTone);
    setBannerDismissible(form.bannerDismissible);
    setFreeSolutionLanguages(form.freeSolutionLanguages);
    setBannerIdTouched(false);
  }, []);

  /** Writes the listed fields of `draft` back into the form. */
  const restoreDraftFields = useCallback((draft: ConfigFormState, keys: ReadonlySet<string>) => {
    if (keys.has(HERO_SLUG_KEY)) setHeroSlug(draft.heroSlug);
    if (keys.has('maintenance.enabled')) setMaintenanceEnabled(draft.maintenanceEnabled);
    if (keys.has('maintenance.message')) setMaintenanceMessage(draft.maintenanceMessage);
    if (keys.has('legalTerms.version')) setLegalVersion(draft.legalVersion);
    if (keys.has('legalTerms.url')) setLegalUrl(draft.legalUrl);
    if (keys.has('legalTerms.effectiveAt')) setLegalEffectiveAt(draft.legalEffectiveAt);
    if (keys.has('announcement.enabled')) setBannerEnabled(draft.bannerEnabled);
    if (keys.has('announcement.id')) setBannerId(draft.bannerId);
    if (keys.has('announcement.message')) setBannerMessage(draft.bannerMessage);
    if (keys.has('announcement.href')) setBannerHref(draft.bannerHref);
    if (keys.has('announcement.tone')) setBannerTone(draft.bannerTone);
    if (keys.has('announcement.dismissible')) setBannerDismissible(draft.bannerDismissible);
    if (keys.has(SOLUTION_LANGUAGES_KEY)) setFreeSolutionLanguages(draft.freeSolutionLanguages);
  }, []);

  /** Edits the message and, until the id is hand-edited, regenerates the id with it. */
  const changeBannerMessage = useCallback(
    (message: string) => {
      setBannerMessage(message);
      if (bannerIdTouched) return;
      // Edited back to the stored message: keep its id. A fresh one shows the
      // banner again to every learner who dismissed it, for no change at all.
      const stored = cfg?.announcement;
      if (stored?.id && message.trim() === (stored.message ?? '').trim()) {
        setBannerId(stored.id);
        return;
      }
      setBannerId(message.trim() ? bannerIdFor(message) : '');
    },
    [bannerIdTouched, cfg],
  );

  // Extracted from the mount effect so the error branch and the console bar can
  // both re-fire it: this is the module an operator opens while the platform is
  // already degraded, and a browser reload is the only other way back.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const loadConfig = useCallback(async () => {
    if (!canViewConfig) {
      setLoadError('Site config needs view access to the Config module.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const c = await getAdminSiteConfig();
      if (!aliveRef.current) return;
      if (!c) {
        setLoadError('Site config could not be loaded.');
        return;
      }
      syncFromConfig(c);
    } catch (err) {
      if (!aliveRef.current) return;
      setLoadError(err instanceof Error ? err.message : 'Failed to load site config');
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [canViewConfig, syncFromConfig]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // Read-only, and on its own request: the flag summary is a signpost to the
  // Feature Flags module, so a failing snapshot must not take the maintenance
  // switch down with it.
  const loadFlags = useCallback(async () => {
    if (!canViewFlags) return;
    setFlagsLoading(true);
    setFlagLoadError('');
    try {
      const result = await fetchAdminFeatureFlags();
      if (!aliveRef.current) return;
      if (result.ok) setFlagSnapshot(result.data);
      else setFlagLoadError(result.error || 'Feature flags could not be loaded.');
    } catch (error) {
      if (!aliveRef.current) return;
      setFlagLoadError(
        error instanceof Error ? error.message : 'Feature flags could not be loaded.',
      );
    } finally {
      if (aliveRef.current) setFlagsLoading(false);
    }
  }, [canViewFlags]);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  // Both reads, or the flag summary is unrecoverable: after the split, Refresh
  // and Retry called `loadConfig` only, so a 503 from the flag endpoint left
  // the panel's error banner and its stale counts up until a browser reload.
  // The page list powers nothing but the hero-slug datalist and its
  // validation, so it is fetched on its own: a failing /api/admin/pages must
  // not take down the maintenance switch an operator opens this module to
  // reach while the platform is already degraded.
  const loadPages = useCallback(async () => {
    setPagesLoading(true);
    try {
      const pages = await listAdminPages();
      if (!aliveRef.current) return;
      setPageSlugs(pages.filter((page) => page.published).map((page) => page.slug));
      setPagesError('');
    } catch (err) {
      if (!aliveRef.current) return;
      setPageSlugs([]);
      setPagesError(err instanceof Error ? err.message : 'Page list could not be loaded.');
    } finally {
      if (aliveRef.current) setPagesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  const reloadAll = useCallback(async () => {
    await Promise.all([loadConfig(), loadFlags(), loadPages()]);
  }, [loadConfig, loadFlags, loadPages]);

  const baseline = useMemo(() => (cfg ? hydrateConfig(cfg) : null), [cfg]);
  const form = useMemo<ConfigFormState>(
    () => ({
      heroSlug,
      maintenanceEnabled,
      maintenanceMessage,
      legalVersion,
      legalUrl,
      legalEffectiveAt,
      bannerEnabled,
      bannerId,
      bannerMessage,
      bannerHref,
      bannerTone,
      bannerDismissible,
      freeSolutionLanguages,
    }),
    [
      heroSlug,
      maintenanceEnabled,
      maintenanceMessage,
      legalVersion,
      legalUrl,
      legalEffectiveAt,
      bannerEnabled,
      bannerId,
      bannerMessage,
      bannerHref,
      bannerTone,
      bannerDismissible,
      freeSolutionLanguages,
    ],
  );
  const changes = useMemo(() => (baseline ? configChanges(baseline, form) : []), [baseline, form]);
  const dirty = changes.length > 0;
  // Each section validates on its own and, like the hero slug, an invalid one
  // drops out of the patch rather than blocking the maintenance banner.
  const legalDirty = changes.some((c) => isLegalKey(c.key));
  const legalError = legalTermsError(form, legalDirty);
  const bannerError = announcementBannerError(form);

  // Only a verified page list can disprove a slug. While it is loading, or when
  // its request failed, the field degrades to unverified rather than flagging a
  // slug the operator has no way to check.
  const slugsChecked = !pagesLoading && !pagesError;
  const slugValid = !heroSlug || !slugsChecked || pageSlugs.includes(heroSlug);
  // One field's validity is not the document's: an unresolvable stored slug must
  // never block the maintenance banner, so the slug alone drops out of the patch.
  const pendingChanges = useMemo(
    () =>
      changes.filter(
        (c) =>
          (slugValid || c.key !== HERO_SLUG_KEY) &&
          (!legalError || !isLegalKey(c.key)) &&
          (!bannerError || !isBannerKey(c.key)),
      ),
    [bannerError, changes, legalError, slugValid],
  );
  // A refused save stays refused until the operator has looked at what is live:
  // saving the same draft against the same stale version would only 409 again.
  const conflictBlocksSave = conflict !== null && !conflict.reloaded;
  const canSave =
    !readOnly &&
    pendingChanges.length > 0 &&
    !saving &&
    !loading &&
    !loadError &&
    !conflictBlocksSave;
  const needsConfirm = pendingChanges.some((c) => c.key !== HERO_SLUG_KEY);

  const save = useCallback(() => {
    if (!cfg || !baseline || !canSave) return;
    setSaving(true);
    setSaveNote('');
    void (async () => {
      try {
        const body: ConsoleSiteConfig & { expectedVersion?: string } = {
          ...buildSiteConfigPatch(form, pendingChanges),
          ...(cfg.configVersion ? { expectedVersion: cfg.configVersion } : {}),
        };
        const result = await putAdminSiteConfig(body);
        if (!result.ok) {
          if (result.status === 409) {
            setConflict({ draft: form, changes: pendingChanges, reloaded: false });
            setConfirmOpen(false);
            setSaveNote('Not saved — the stored config changed since you loaded it.');
            toast('Site config changed elsewhere. Nothing was saved.', 'bad');
            return;
          }
          setSaveNote(result.error);
          toast(result.error, 'bad');
          return;
        }
        setConflict(null);
        syncFromConfig(result.data);
        // A section held out of the patch (invalid banner, unknown slug) is
        // still the operator's draft: the save must not reset it to stored.
        const heldBack = new Set(
          changes.filter((change) => !pendingChanges.includes(change)).map((c) => c.key),
        );
        if (heldBack.size > 0) {
          restoreDraftFields(form, heldBack);
          if (heldBack.has('announcement.id')) setBannerIdTouched(bannerIdTouched);
        }
        void refreshSiteConfig();
        toast('Configuration saved', 'good');
        setSaveNote('Saved');
        setConfirmOpen(false);
      } catch (error) {
        const cause = error instanceof Error ? error.message : 'Site config could not be saved.';
        setSaveNote(cause);
        toast(cause, 'bad');
      } finally {
        setSaving(false);
      }
    })();
  }, [
    bannerIdTouched,
    baseline,
    canSave,
    cfg,
    changes,
    form,
    pendingChanges,
    refreshSiteConfig,
    restoreDraftFields,
    syncFromConfig,
    toast,
  ]);

  const requestSave = useCallback(() => {
    if (!canSave) return;
    if (needsConfirm) {
      setConfirmOpen(true);
      return;
    }
    save();
  }, [canSave, needsConfirm, save]);

  const discard = useCallback(() => {
    if (!cfg || saving) return;
    syncFromConfig(cfg);
    setSaveNote('');
  }, [cfg, saving, syncFromConfig]);

  /** Loads what is live into the form; the refused draft stays in the banner. */
  const reloadLatest = useCallback(async () => {
    setReloadingLatest(true);
    try {
      const latest = await getAdminSiteConfig();
      if (!aliveRef.current) return;
      if (!latest) {
        toast('The latest site config could not be loaded.', 'bad');
        return;
      }
      syncFromConfig(latest);
      setSaveNote('');
      setConflict((current) => (current ? { ...current, reloaded: true } : current));
    } catch (error) {
      if (!aliveRef.current) return;
      toast(error instanceof Error ? error.message : 'Site config could not be loaded.', 'bad');
    } finally {
      if (aliveRef.current) setReloadingLatest(false);
    }
  }, [syncFromConfig, toast]);

  /**
   * Puts the refused edits back on top of the reloaded config, unsaved — only
   * the fields this operator moved from the config they loaded. Writing the
   * whole stale form back would silently undo the other operator's change to
   * every field this one never touched.
   */
  const reapplyDraft = useCallback(() => {
    if (!conflict) return;
    const moved = new Set(conflict.changes.map((change) => change.key));
    restoreDraftFields(conflict.draft, moved);
    if (moved.has('announcement.id')) setBannerIdTouched(true);
    setConflict(null);
  }, [conflict, restoreDraftFields]);

  useAdminSaveShortcut(requestSave, canSave);
  // Gated on `dirty` (draft vs stored), not on what can be published: a section
  // held out of the patch as invalid — an http:// banner link, an unresolvable
  // slug — is still typed text that leaving would silently throw away. An
  // untouched form, even over an invalid stored value, is not dirty.
  useUnsavedChangesWarning(dirty);
  const blockedReason =
    readOnly && !loading && !loadError
      ? 'Saving needs manage access to the Config module.'
      : conflictBlocksSave
        ? 'The stored config changed — reload the latest before saving again.'
        : dirty && !canSave && !saving && !loading && !loadError
          ? legalError
            ? `Legal terms: ${legalError}`
            : bannerError
              ? `Announcement banner: ${bannerError}`
              : 'Hero slug does not resolve — clear it or pick a published page.'
          : '';

  const renderPanel = useCallback(
    (kind: string): ReactNode => {
      if (loading && kind !== 'flags' && kind !== 'reports')
        return <LoadingLine>Loading site config…</LoadingLine>;
      if (loadError && kind !== 'flags' && kind !== 'reports')
        return <ErrorRetry message={loadError} onRetry={() => void reloadAll()} />;
      switch (kind) {
        case 'reports':
          return <DailyReportSettingsPanel />;
        case 'flags':
          return (
            <FlagsSummaryPanel
              canViewFlags={canViewFlags}
              flagSnapshot={flagSnapshot}
              flagsLoading={flagsLoading}
              flagLoadError={flagLoadError}
              onRetry={() => void loadFlags()}
            />
          );
        case 'layout':
          return (
            <LayoutConfigPanel
              heroSlug={heroSlug}
              pageSlugs={pageSlugs}
              slugValid={slugValid}
              slugsChecked={slugsChecked}
              pagesLoading={pagesLoading}
              pagesError={pagesError}
              saving={saving}
              readOnly={readOnly}
              canSave={canSave}
              onHeroSlugChange={setHeroSlug}
              onRetryPages={() => void loadPages()}
              onSubmit={requestSave}
            />
          );
        case 'maintenance':
          return (
            <MaintenanceConfigPanel
              maintenanceEnabled={maintenanceEnabled}
              maintenanceMessage={maintenanceMessage}
              saving={saving}
              readOnly={readOnly}
              canSave={canSave}
              onEnabledChange={setMaintenanceEnabled}
              onMessageChange={setMaintenanceMessage}
              onSubmit={requestSave}
            />
          );
        case 'legal':
          return (
            <LegalTermsConfigPanel
              legalVersion={legalVersion}
              legalUrl={legalUrl}
              legalEffectiveAt={legalEffectiveAt}
              legalError={legalError}
              saving={saving}
              readOnly={readOnly}
              canSave={canSave}
              onVersionChange={setLegalVersion}
              onUrlChange={setLegalUrl}
              onEffectiveAtChange={setLegalEffectiveAt}
              onSubmit={requestSave}
            />
          );
        case 'banner':
          return (
            <AnnouncementBannerConfigPanel
              bannerEnabled={bannerEnabled}
              bannerId={bannerId}
              bannerMessage={bannerMessage}
              bannerHref={bannerHref}
              bannerTone={bannerTone}
              bannerDismissible={bannerDismissible}
              bannerError={bannerError}
              saving={saving}
              readOnly={readOnly}
              canSave={canSave}
              onEnabledChange={setBannerEnabled}
              onMessageChange={changeBannerMessage}
              onIdChange={(value) => {
                setBannerIdTouched(true);
                setBannerId(value);
              }}
              onHrefChange={setBannerHref}
              onToneChange={setBannerTone}
              onDismissibleChange={setBannerDismissible}
              onSubmit={requestSave}
            />
          );
        case 'languages':
          return (
            <SolutionLanguagesPanel
              freeSolutionLanguages={freeSolutionLanguages}
              saving={saving}
              readOnly={readOnly}
              canSave={canSave}
              onToggleLanguage={(langId) =>
                setFreeSolutionLanguages((prev) =>
                  prev.includes(langId) ? prev.filter((id) => id !== langId) : [...prev, langId],
                )
              }
              onSubmit={requestSave}
            />
          );
        case 'jobs':
          return <JobsSettingsPanel readOnly={readOnly} />;
        case 'preview':
          return (
            <ConfigPreviewPanel
              heroSlug={heroSlug}
              maintenanceEnabled={maintenanceEnabled}
              legalVersion={legalVersion}
              bannerEnabled={bannerEnabled}
              pendingChanges={pendingChanges}
              slugValid={slugValid}
              legalError={legalError}
              bannerError={bannerError}
              dirty={dirty}
              saveNote={saveNote}
            />
          );
        default:
          return null;
      }
    },
    [
      bannerDismissible,
      bannerEnabled,
      bannerError,
      bannerHref,
      bannerId,
      bannerMessage,
      bannerTone,
      canSave,
      canViewFlags,
      changeBannerMessage,
      dirty,
      flagLoadError,
      flagSnapshot,
      flagsLoading,
      freeSolutionLanguages,
      heroSlug,
      legalEffectiveAt,
      legalError,
      legalUrl,
      legalVersion,
      loadError,
      loadFlags,
      loadPages,
      loading,
      maintenanceEnabled,
      maintenanceMessage,
      pageSlugs,
      pagesError,
      pagesLoading,
      pendingChanges,
      readOnly,
      reloadAll,
      requestSave,
      saveNote,
      saving,
      slugValid,
      slugsChecked,
    ],
  );

  return (
    <>
      <AdminConsoleCanvas
        moduleId="config"
        title="Site Config"
        panelNavigation={
          <ConfigSectionNavigation canViewFlags={canViewFlags} canManageConfig={canManageConfig} />
        }
        channels={CHANNELS}
        presets={PRESETS}
        defaultPresetId="overview"
        renderPanel={renderPanel}
        barExtra={
          <>
            <button
              type="button"
              className={primaryBtnCls}
              disabled={!canSave}
              onClick={requestSave}
              {...(blockedReason ? { title: blockedReason } : {})}
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
              {loading
                ? 'Loading…'
                : loadError
                  ? 'Unavailable'
                  : readOnly
                    ? 'View only'
                    : dirty
                      ? `Save changes${pendingChanges.length ? ` (${pendingChanges.length})` : ''}`
                      : 'Saved'}
            </button>
            <button
              ref={actionsButtonRef}
              type="button"
              className={btnCls}
              aria-haspopup="menu"
              aria-expanded={actionsOpen}
              onClick={() => setActionsOpen((open) => !open)}
            >
              <MoreHorizontal className="h-3.5 w-3.5" /> Actions
            </button>
            <Popover
              open={actionsOpen}
              onClose={() => setActionsOpen(false)}
              anchorRef={actionsButtonRef}
              role="menu"
              label="Configuration actions"
              className="w-[min(17rem,calc(100vw-1rem))] p-1"
            >
              <button
                type="button"
                role="menuitem"
                className={menuItemCls}
                // Dirty is Discard's job — a Refresh that silently overwrote
                // unsaved edits would be the same loss with no prompt.
                aria-disabled={loading || saving || dirty}
                onClick={() => {
                  if (loading || saving || dirty) return;
                  setActionsOpen(false);
                  void reloadAll();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-ink">Refresh configuration</span>
                  <span className="block text-[10px] text-ink3">
                    Re-read config and flag status
                  </span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={menuItemCls}
                aria-disabled={saving || !dirty}
                onClick={() => {
                  if (saving || !dirty) return;
                  setActionsOpen(false);
                  setDiscardConfirmOpen(true);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-ink">Discard draft</span>
                  <span className="block text-[10px] text-ink3">Restore the stored values</span>
                </span>
              </button>
            </Popover>
          </>
        }
      />

      {conflict ? (
        <SaveConflictBanner
          conflict={conflict}
          reloading={reloadingLatest}
          onReload={() => void reloadLatest()}
          onReapply={reapplyDraft}
          onDismiss={() => setConflict(null)}
        />
      ) : null}

      <ConfigPublishDialog
        open={confirmOpen}
        saving={saving}
        pendingChanges={pendingChanges}
        saveNote={saveNote}
        onClose={() => setConfirmOpen(false)}
        onPublish={save}
      />

      <ConfirmDialog
        open={discardConfirmOpen}
        onClose={() => setDiscardConfirmOpen(false)}
        title="Discard configuration changes?"
        description={`${changes.length} unpublished change${changes.length === 1 ? '' : 's'} will be restored to the stored values.`}
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          setDiscardConfirmOpen(false);
          discard();
        }}
      />
    </>
  );
}
