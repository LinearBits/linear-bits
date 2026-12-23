import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { getAdminSiteConfig, putAdminSiteConfig } from '@linearbits/shared/api/adminUsersApi';
import { AdminConsoleCanvas } from '@admin/shell/console';
import { useAdminSaveShortcut, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { ConfigSectionNavigation } from './ConfigSectionNavigation';
import {
  CHANNELS,
  DEFAULT_FREE_LANGUAGES,
  HERO_SLUG_KEY,
  PRESETS,
  SOLUTION_LANGUAGES_KEY,
  announcementBannerError,
  bannerIdFor,
  brandConfigError,
  buildSiteConfigPatch,
  configChanges,
  hydrateConfig,
  isBannerKey,
  isBrandKey,
  isLegalKey,
  isLimitKey,
  legalTermsError,
  runtimeLimitsError,
  type AnnouncementBannerTone,
  type ConfigFormState,
  type ConsoleSiteConfig,
  type SaveConflict,
  type VersionedSiteConfig,
} from './configWorkbenchModel';
import { resolveConfigBlockedReason, restoreLimitsFromDraft } from './configBrandLimitsModel';
import { ConfigDialogs, ConfigToolbarActions } from './ConfigToolbarActions';
import { SaveConflictBanner } from './ConfigWorkbenchPanels';
import { renderConfigWorkbenchPanel } from './ConfigPanelRenderer';
import { useConfigWorkbenchLoader } from './useConfigWorkbenchLoader';

export function ConfigWorkbench() {
  const { toast } = useToast();
  const canViewConfig = useAdminModulePermission('config', 'view');
  const canManageConfig = useAdminModulePermission('config', 'manage');
  const readOnly = !canManageConfig;
  const canViewFlags = useAdminModulePermission('flags', 'view');
  const { refresh: refreshSiteConfig } = useSiteConfig();
  const [cfg, setCfg] = useState<VersionedSiteConfig | null>(null);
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
  const [freeSolutionLanguages, setFreeSolutionLanguages] = useState<string[]>(() => [
    ...DEFAULT_FREE_LANGUAGES,
  ]);
  const [brand, setBrand] = useState({ contactEmail: '', authorName: '' });
  const [limits, setLimits] = useState<Record<string, number>>({});
  const limitDefs = useMemo(() => cfg?.limitDefs ?? [], [cfg?.limitDefs]);
  const [bannerIdTouched, setBannerIdTouched] = useState(false);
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
    setBrand({ contactEmail: form.brandContactEmail, authorName: form.brandAuthorName });
    setLimits(form.limits);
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
    if (keys.has('brand.contactEmail') || keys.has('brand.authorName')) {
      setBrand((prev) => ({
        contactEmail: keys.has('brand.contactEmail') ? draft.brandContactEmail : prev.contactEmail,
        authorName: keys.has('brand.authorName') ? draft.brandAuthorName : prev.authorName,
      }));
    }
    if ([...keys].some(isLimitKey)) {
      setLimits((prev) => restoreLimitsFromDraft(prev, draft.limits, keys));
    }
  }, []);

  /** Edits the message and, until the id is hand-edited, regenerates the id with it. */
  const changeBannerMessage = useCallback(
    (message: string) => {
      setBannerMessage(message);
      if (bannerIdTouched) return;
      const stored = cfg?.announcement;
      if (stored?.id && message.trim() === (stored.message ?? '').trim()) {
        setBannerId(stored.id);
        return;
      }
      setBannerId(message.trim() ? bannerIdFor(message) : '');
    },
    [bannerIdTouched, cfg],
  );

  const {
    aliveRef,
    loading,
    loadError,
    flagSnapshot,
    flagLoadError,
    flagsLoading,
    pageSlugs,
    pagesLoading,
    pagesError,
    loadFlags,
    loadPages,
    reloadAll,
  } = useConfigWorkbenchLoader({ canViewConfig, canViewFlags, syncFromConfig });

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
      brandContactEmail: brand.contactEmail,
      brandAuthorName: brand.authorName,
      limits,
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
      brand,
      limits,
    ],
  );
  const changes = useMemo(() => (baseline ? configChanges(baseline, form) : []), [baseline, form]);
  const dirty = changes.length > 0;
  const legalDirty = changes.some((c) => isLegalKey(c.key));
  const legalError = legalTermsError(form, legalDirty);
  const bannerError = announcementBannerError(form);
  const brandError = brandConfigError(form);
  const limitsError = runtimeLimitsError(limits, limitDefs);

  const slugsChecked = !pagesLoading && !pagesError;
  const slugValid = !heroSlug || !slugsChecked || pageSlugs.includes(heroSlug);
  const pendingChanges = useMemo(
    () =>
      changes.filter(
        (c) =>
          (slugValid || c.key !== HERO_SLUG_KEY) &&
          (!legalError || !isLegalKey(c.key)) &&
          (!bannerError || !isBannerKey(c.key)) &&
          (!brandError || !isBrandKey(c.key)) &&
          (!limitsError || !isLimitKey(c.key)),
      ),
    [bannerError, brandError, changes, legalError, limitsError, slugValid],
  );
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
  }, [aliveRef, syncFromConfig, toast]);

  const reapplyDraft = useCallback(() => {
    if (!conflict) return;
    const moved = new Set(conflict.changes.map((change) => change.key));
    restoreDraftFields(conflict.draft, moved);
    if (moved.has('announcement.id')) setBannerIdTouched(true);
    setConflict(null);
  }, [conflict, restoreDraftFields]);

  useAdminSaveShortcut(requestSave, canSave);
  useUnsavedChangesWarning(dirty);
  const onToggleLanguage = useCallback(
    (langId: string) =>
      setFreeSolutionLanguages((p) =>
        p.includes(langId) ? p.filter((x) => x !== langId) : [...p, langId],
      ),
    [],
  );
  const blockedReason = resolveConfigBlockedReason({
    readOnly,
    loading,
    loadError,
    conflictBlocksSave,
    dirty,
    canSave,
    saving,
    legalError,
    bannerError,
    brandError,
    limitsError,
  });

  const renderPanel = useCallback(
    (kind: string): ReactNode =>
      renderConfigWorkbenchPanel({
        kind,
        loading,
        loadError,
        reloadAll: () => void reloadAll(),
        canViewFlags,
        flagSnapshot,
        flagsLoading,
        flagLoadError,
        onRetryFlags: () => void loadFlags(),
        heroSlug,
        pageSlugs,
        slugValid,
        slugsChecked,
        pagesLoading,
        pagesError,
        saving,
        readOnly,
        canSave,
        onHeroSlugChange: setHeroSlug,
        onRetryPages: () => void loadPages(),
        onSubmit: requestSave,
        maintenanceEnabled,
        maintenanceMessage,
        onMaintenanceEnabledChange: setMaintenanceEnabled,
        onMaintenanceMessageChange: setMaintenanceMessage,
        legalVersion,
        legalUrl,
        legalEffectiveAt,
        legalError,
        onLegalVersionChange: setLegalVersion,
        onLegalUrlChange: setLegalUrl,
        onLegalEffectiveAtChange: setLegalEffectiveAt,
        bannerEnabled,
        bannerId,
        bannerMessage,
        bannerHref,
        bannerTone,
        bannerDismissible,
        bannerError,
        onBannerEnabledChange: setBannerEnabled,
        onBannerMessageChange: changeBannerMessage,
        onBannerIdChange: (value) => {
          setBannerIdTouched(true);
          setBannerId(value);
        },
        onBannerHrefChange: setBannerHref,
        onBannerToneChange: setBannerTone,
        onBannerDismissibleChange: setBannerDismissible,
        freeSolutionLanguages,
        onToggleLanguage,
        brandContactEmail: brand.contactEmail,
        brandAuthorName: brand.authorName,
        brandError,
        onContactEmailChange: (e) => setBrand((p) => ({ ...p, contactEmail: e })),
        onAuthorNameChange: (a) => setBrand((p) => ({ ...p, authorName: a })),
        limitDefs,
        limits,
        limitsError,
        onLimitChange: (key, value) => setLimits((prev) => ({ ...prev, [key]: value })),
        onResetLimits: () =>
          setLimits(Object.fromEntries(limitDefs.map((def) => [def.key, def.default]))),
        pendingChanges,
        dirty,
        saveNote,
      }),
    [
      bannerDismissible,
      bannerEnabled,
      bannerError,
      bannerHref,
      bannerId,
      bannerMessage,
      bannerTone,
      brand,
      brandError,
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
      limitDefs,
      limits,
      limitsError,
      loadError,
      loadFlags,
      loadPages,
      loading,
      maintenanceEnabled,
      maintenanceMessage,
      onToggleLanguage,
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
          <ConfigToolbarActions
            loading={loading}
            loadError={loadError}
            readOnly={readOnly}
            saving={saving}
            dirty={dirty}
            canSave={canSave}
            pendingCount={pendingChanges.length}
            blockedReason={blockedReason}
            actionsOpen={actionsOpen}
            actionsButtonRef={actionsButtonRef}
            onSave={requestSave}
            onToggleActions={() => setActionsOpen((open) => !open)}
            onCloseActions={() => setActionsOpen(false)}
            onRefresh={() => void reloadAll()}
            onRequestDiscard={() => setDiscardConfirmOpen(true)}
          />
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

      <ConfigDialogs
        confirmOpen={confirmOpen}
        saving={saving}
        pendingChanges={pendingChanges}
        saveNote={saveNote}
        discardConfirmOpen={discardConfirmOpen}
        changeCount={changes.length}
        onCloseConfirm={() => setConfirmOpen(false)}
        onPublish={save}
        onCloseDiscard={() => setDiscardConfirmOpen(false)}
        onDiscard={() => {
          setDiscardConfirmOpen(false);
          discard();
        }}
      />
    </>
  );
}
