import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import {
  getAdminSiteConfig,
  listAdminPages,
  putAdminSiteConfig,
} from '@linearbits/shared/api/adminUsersApi';
import { AdminConsoleCanvas, consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  Field,
  inputCls,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
  ErrorRetry,
  LoadingLine,
} from '@admin/shell/forms/adminFormUi';
import { cn } from '@admin/lib/cn';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { ConfirmDialog, Dialog, Popover } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import {
  fetchAdminFeatureFlags,
  flagStoreHealth,
  overrideChangedAt,
  type AdminFeatureFlagSnapshot,
  hasOverride,
} from '@admin/modules/flags/featureFlagsApi';
import { DailyReportSettingsPanel } from './DailyReportSettingsPanel';
import { ConfigSectionNavigation } from './ConfigSectionNavigation';
import { countLabel } from '@/lib/utils/plural';
import {
  BANNER_ID_MAX,
  BANNER_MESSAGE_MAX,
  BANNER_TONES,
  CHANNELS,
  DEFAULT_FREE_LANGUAGES,
  HERO_SLUG_KEY,
  LEGAL_VERSION_MAX,
  MAINTENANCE_FALLBACK_MESSAGE,
  MAINTENANCE_MESSAGE_MAX,
  PRESETS,
  SOLUTION_LANGUAGES,
  SOLUTION_LANGUAGES_KEY,
  URL_MAX,
  announcementBannerError,
  bannerIdFor,
  buildSiteConfigPatch,
  configChanges,
  hydrateConfig,
  isBannerKey,
  isLegalKey,
  languageList,
  legalTermsError,
  menuItemCls,
  parseBannerTone,
  type AnnouncementBannerTone,
  type ConfigFormState,
  type ConsoleSiteConfig,
  type SaveConflict,
  type VersionedSiteConfig,
} from './configWorkbenchModel';
import {
  AnnouncementBannerPreview,
  PendingChangesTable,
  SaveConflictBanner,
} from './ConfigWorkbenchPanels';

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
        case 'flags': {
          if (!canViewFlags)
            return (
              <p className="text-xs text-ink3">
                The flag summary needs view access to Feature Flags.
              </p>
            );
          const flags = flagSnapshot?.flags ?? [];
          const on = flags.filter((flag) => flag.effective).length;
          const overrides = flags.filter(hasOverride);
          const recent = [...overrides]
            .sort((a, b) => (overrideChangedAt(b) ?? '').localeCompare(overrideChangedAt(a) ?? ''))
            .slice(0, 3);
          return (
            <div className="space-y-2">
              <p className="text-[11px] text-ink3">
                Read-only summary — flag changes live in Feature Flags.
              </p>
              {flagsLoading && !flagSnapshot ? (
                <LoadingLine>Loading flag summary…</LoadingLine>
              ) : null}
              {flagLoadError ? (
                <div className="space-y-2">
                  <p
                    role="alert"
                    className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-2.5 py-1.5 text-xs text-bad"
                  >
                    {flagLoadError}
                  </p>
                  <button type="button" className={btnCls} onClick={() => void loadFlags()}>
                    <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry flag summary
                  </button>
                </div>
              ) : null}
              {flagSnapshot ? (
                <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3 text-xs text-ink3">
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                    <div>
                      <dt className={consoleChrome.metaLabel}>Effective on</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink">
                        {on}/{flags.length}
                      </dd>
                    </div>
                    <div>
                      <dt className={consoleChrome.metaLabel}>Stored overrides</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-ink">{overrides.length}</dd>
                    </div>
                  </dl>
                  {flagSnapshot && flagStoreHealth(flagSnapshot) === 'unavailable' ? (
                    <p className="mt-2 text-warn">Flag storage is unavailable.</p>
                  ) : null}
                  {flagSnapshot && flagStoreHealth(flagSnapshot) === 'degraded' ? (
                    <p className="mt-2 text-warn">
                      Flag storage is degraded — these are last-known values and may be stale.
                    </p>
                  ) : null}
                </div>
              ) : null}
              {flagsLoading && flagSnapshot ? (
                <LoadingLine>Refreshing flag summary…</LoadingLine>
              ) : null}
              {recent.length > 0 ? (
                <div className="space-y-1">
                  <p className={consoleChrome.metaLabel}>Recently changed</p>
                  <ul className="space-y-0.5 text-[11px] text-ink3">
                    {recent.map((flag) => (
                      <li key={flag.key}>
                        <GuardedLink
                          to={`/admin/flags?${new URLSearchParams({ flag: flag.key })}`}
                          className="font-medium text-accent hover:underline"
                        >
                          {flag.label}
                        </GuardedLink>{' '}
                        — {flag.enabled ? 'on' : 'off'}
                        {flag.reason ? ` · “${flag.reason}”` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <GuardedLink to="/admin/flags" className={btnCls}>
                Open Feature Flags <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </GuardedLink>
            </div>
          );
        }
        case 'layout':
          return (
            <form
              aria-label="Layout configuration"
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                requestSave();
              }}
            >
              <Field
                label="Home hero page slug"
                {...(slugValid
                  ? slugsChecked
                    ? {}
                    : {
                        hint: pagesError
                          ? `Page list unavailable (${pagesError}) — the slug cannot be verified.`
                          : 'Checking published pages…',
                      }
                  : { error: `No published/admin page with slug “${heroSlug}”.` })}
              >
                <input
                  className={inputCls}
                  name="homeHeroPageSlug"
                  value={heroSlug}
                  onChange={(e) => setHeroSlug(e.target.value)}
                  disabled={saving || readOnly}
                  placeholder="help"
                  list="admin-page-slugs"
                />
                <datalist id="admin-page-slugs">
                  {pageSlugs.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </Field>
              {pagesError ? (
                <button
                  type="button"
                  className={btnCls}
                  disabled={pagesLoading}
                  onClick={() => void loadPages()}
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry page list
                </button>
              ) : null}
              {slugValid ? null : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={btnCls}
                    disabled={saving || readOnly}
                    onClick={() => setHeroSlug('')}
                  >
                    Clear hero slug
                  </button>
                  <p className="text-[11px] text-ink3">Left out of the save until it resolves.</p>
                </div>
              )}
              <button type="submit" className="sr-only" disabled={!canSave}>
                Submit layout configuration
              </button>
            </form>
          );
        case 'maintenance':
          return (
            <form
              aria-label="Maintenance configuration"
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                requestSave();
              }}
            >
              <fieldset className="space-y-2" disabled={saving || readOnly}>
                <legend className="sr-only">Maintenance banner controls</legend>
                <label className="flex min-h-8 items-center justify-between gap-3 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5">
                  <span>
                    <span className="block text-xs font-semibold text-ink">
                      Show maintenance banner
                    </span>
                    <span id="maintenance-toggle-help" className="block text-[11px] text-ink3">
                      Displays a site-wide notice to every learner.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label="Show maintenance banner"
                    aria-describedby="maintenance-toggle-help maintenance-toggle-state"
                    checked={maintenanceEnabled}
                    onChange={(e) => setMaintenanceEnabled(e.target.checked)}
                    disabled={saving || readOnly}
                  />
                </label>
                <p id="maintenance-toggle-state" className="sr-only" aria-live="polite">
                  Maintenance banner {maintenanceEnabled ? 'enabled' : 'disabled'}.
                </p>
                <Field
                  label="Message"
                  hint={`${maintenanceMessage.length}/${MAINTENANCE_MESSAGE_MAX}`}
                >
                  <textarea
                    className={inputCls}
                    name="maintenanceMessage"
                    rows={3}
                    maxLength={MAINTENANCE_MESSAGE_MAX}
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    disabled={saving || readOnly}
                    placeholder="We are performing scheduled maintenance…"
                  />
                </Field>
              </fieldset>
              {maintenanceEnabled ? (
                <div className="space-y-1">
                  <p className={consoleChrome.metaLabel}>Learner banner</p>
                  {/* Same shape as MaintenanceNotice: centered single line with the
                      warning glyph, so a long or multi-line message previews truthfully. */}
                  <div className="flex items-center justify-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-3 py-1.5 text-center text-xs text-warn">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="whitespace-pre-line">
                      {maintenanceMessage.trim() || MAINTENANCE_FALLBACK_MESSAGE}
                    </span>
                  </div>
                </div>
              ) : null}
              <button type="submit" className="sr-only" disabled={!canSave}>
                Submit maintenance configuration
              </button>
            </form>
          );
        case 'legal':
          return (
            <form
              aria-label="Legal terms configuration"
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                requestSave();
              }}
            >
              <p className="text-[11px] text-ink3">
                A new version re-prompts every member to accept the terms. Keep it in step with the
                published document.
              </p>
              <fieldset className="space-y-2" disabled={saving || readOnly}>
                <legend className="sr-only">Legal terms controls</legend>
                <Field label="Version" required {...(legalError ? { error: legalError } : {})}>
                  <input
                    className={inputCls}
                    name="legalTermsVersion"
                    value={legalVersion}
                    maxLength={LEGAL_VERSION_MAX}
                    onChange={(e) => setLegalVersion(e.target.value)}
                    disabled={saving || readOnly}
                    placeholder="2026-10"
                  />
                </Field>
                <Field label="Terms URL">
                  <input
                    className={inputCls}
                    name="legalTermsUrl"
                    type="text"
                    inputMode="url"
                    value={legalUrl}
                    maxLength={URL_MAX}
                    onChange={(e) => setLegalUrl(e.target.value)}
                    disabled={saving || readOnly}
                    placeholder="https://example.com/terms or /terms"
                  />
                </Field>
                <Field label="Effective at" hint="Saved in UTC (RFC 3339).">
                  <input
                    className={inputCls}
                    name="legalTermsEffectiveAt"
                    type="datetime-local"
                    value={legalEffectiveAt}
                    onChange={(e) => setLegalEffectiveAt(e.target.value)}
                    disabled={saving || readOnly}
                  />
                </Field>
              </fieldset>
              <button type="submit" className="sr-only" disabled={!canSave}>
                Submit legal terms configuration
              </button>
            </form>
          );
        case 'banner':
          return (
            <form
              aria-label="Announcement banner configuration"
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                requestSave();
              }}
            >
              <fieldset className="space-y-2" disabled={saving || readOnly}>
                <legend className="sr-only">Announcement banner controls</legend>
                <label className="flex min-h-8 items-center justify-between gap-3 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5">
                  <span>
                    <span className="block text-xs font-semibold text-ink">
                      Show announcement banner
                    </span>
                    <span id="banner-toggle-help" className="block text-[11px] text-ink3">
                      A site-wide note every learner sees until they dismiss it.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label="Show announcement banner"
                    aria-describedby="banner-toggle-help"
                    checked={bannerEnabled}
                    onChange={(e) => setBannerEnabled(e.target.checked)}
                    disabled={saving || readOnly}
                  />
                </label>
                <Field
                  label="Banner message"
                  required={bannerEnabled}
                  hint={`${bannerMessage.length}/${BANNER_MESSAGE_MAX}`}
                  {...(bannerError ? { error: bannerError } : {})}
                >
                  <textarea
                    className={inputCls}
                    name="announcementMessage"
                    rows={3}
                    value={bannerMessage}
                    maxLength={BANNER_MESSAGE_MAX}
                    onChange={(e) => changeBannerMessage(e.target.value)}
                    disabled={saving || readOnly}
                    placeholder="New: the Graphs course is live."
                  />
                </Field>
                <Field
                  label="Banner id"
                  hint="Generated from the message; a new id shows the banner again to learners who dismissed the old one."
                >
                  <input
                    className={inputCls}
                    name="announcementId"
                    value={bannerId}
                    maxLength={BANNER_ID_MAX}
                    onChange={(e) => {
                      setBannerIdTouched(true);
                      setBannerId(e.target.value);
                    }}
                    disabled={saving || readOnly}
                    placeholder="graphs-course-live-20261022-0900"
                  />
                </Field>
                <Field label="Link (optional)">
                  <input
                    className={inputCls}
                    name="announcementHref"
                    value={bannerHref}
                    maxLength={URL_MAX}
                    onChange={(e) => setBannerHref(e.target.value)}
                    disabled={saving || readOnly}
                    placeholder="/learn/courses/graphs"
                  />
                </Field>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                  <Field label="Tone">
                    <select
                      className={inputCls}
                      name="announcementTone"
                      value={bannerTone}
                      onChange={(e) => setBannerTone(parseBannerTone(e.target.value))}
                      disabled={saving || readOnly}
                    >
                      {BANNER_TONES.map((tone) => (
                        <option key={tone} value={tone}>
                          {tone}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <label className="flex min-h-8 items-center gap-2 pb-1.5 text-xs text-ink2">
                    <input
                      type="checkbox"
                      checked={bannerDismissible}
                      onChange={(e) => setBannerDismissible(e.target.checked)}
                      disabled={saving || readOnly}
                    />
                    Dismissible
                  </label>
                </div>
              </fieldset>
              <AnnouncementBannerPreview
                message={bannerMessage}
                href={bannerHref}
                tone={bannerTone}
                dismissible={bannerDismissible}
                enabled={bannerEnabled}
              />
              <button type="submit" className="sr-only" disabled={!canSave}>
                Submit announcement banner configuration
              </button>
            </form>
          );
        case 'languages':
          return (
            <form
              aria-label="Solution languages configuration"
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                requestSave();
              }}
            >
              <fieldset className="space-y-2" disabled={saving || readOnly}>
                <legend className="text-[11px] text-ink3">
                  Every viewer reads official solutions in these languages. The others are part of
                  the Extra solutions feature, which Billing Catalog → Pro features assigns to
                  plans.
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ...SOLUTION_LANGUAGES,
                    // A language stored outside the built-in list stays visible
                    // so it can still be taken off.
                    ...freeSolutionLanguages
                      .filter((id) => !SOLUTION_LANGUAGES.some((l) => l.id === id))
                      .map((id) => ({ id, label: id })),
                  ].map((lang) => {
                    const checked = freeSolutionLanguages.includes(lang.id);
                    const last = checked && freeSolutionLanguages.length === 1;
                    return (
                      <label
                        key={lang.id}
                        title={last ? 'Keep at least one free language.' : undefined}
                        className={cn(
                          'inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                          checked
                            ? 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-ink'
                            : 'border-edge text-ink3',
                        )}
                      >
                        <input
                          type="checkbox"
                          aria-label={`${lang.label} solutions are free`}
                          checked={checked}
                          disabled={saving || readOnly || last}
                          onChange={() =>
                            setFreeSolutionLanguages((prev) =>
                              prev.includes(lang.id)
                                ? prev.filter((id) => id !== lang.id)
                                : [...prev, lang.id],
                            )
                          }
                        />
                        {lang.label}
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-ink3">
                  Free: {languageList(freeSolutionLanguages)} · With Extra solutions:{' '}
                  {languageList(
                    SOLUTION_LANGUAGES.map((l) => l.id).filter(
                      (id) => !freeSolutionLanguages.includes(id),
                    ),
                  )}
                </p>
              </fieldset>
              <button type="submit" className="sr-only" disabled={!canSave}>
                Submit solution languages configuration
              </button>
            </form>
          );
        case 'jobs':
          return (
            <div className="space-y-2">
              <p className="text-[11px] text-ink3">
                The Job Companion store links and the board's default view, sort and featured roles
                are edited in Jobs → Settings.
              </p>
              {readOnly ? (
                <p className="text-xs text-ink3">
                  Jobs settings require Site Config manage access.
                </p>
              ) : (
                <GuardedLink to="/admin/jobs?tab=settings" className={btnCls}>
                  Open Jobs settings <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </GuardedLink>
              )}
            </div>
          );
        case 'preview':
          return (
            <div className="space-y-2 text-xs text-ink3">
              <p className={consoleChrome.metaLabel}>Draft config snapshot</p>
              <div className="space-y-0.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5">
                <p>
                  Hero slug: <strong className="break-words text-ink">{heroSlug || '—'}</strong>
                </p>
                <p>
                  Maintenance notice:{' '}
                  <strong className="text-ink">{maintenanceEnabled ? 'on' : 'off'}</strong>
                </p>
                <p>
                  Terms version:{' '}
                  <strong className="break-words text-ink">{legalVersion || '—'}</strong>
                </p>
                <p>
                  Announcement banner:{' '}
                  <strong className="text-ink">{bannerEnabled ? 'on' : 'off'}</strong>
                </p>
              </div>
              <div className="space-y-1">
                <p className={consoleChrome.metaLabel}>Pending changes</p>
                {pendingChanges.length === 0 ? (
                  <p>Nothing to publish — this editor matches the stored config.</p>
                ) : (
                  <PendingChangesTable changes={pendingChanges} />
                )}
                {slugValid ? null : (
                  <p className="text-warn">Hero slug is invalid — it stays out of the save.</p>
                )}
                {legalError ? (
                  <p className="text-warn">Legal terms are invalid — they stay out of the save.</p>
                ) : null}
                {bannerError ? (
                  <p className="text-warn">
                    The announcement banner is invalid — it stays out of the save.
                  </p>
                ) : null}
              </div>
              <p className="text-[11px]">
                Draft values. {dirty ? 'Save to publish.' : 'They match the published config.'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <a className={btnCls} href={publicAppUrl()} target="_blank" rel="noreferrer">
                  Open public app
                </a>
                {heroSlug ? (
                  <a
                    className={btnCls}
                    href={`${publicAppUrl()}/pages/${heroSlug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open hero page
                  </a>
                ) : null}
              </div>
              {saveNote ? (
                <p role="status" aria-live="polite">
                  {saveNote}
                </p>
              ) : null}
            </div>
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
      heroSlug,
      legalEffectiveAt,
      legalError,
      legalUrl,
      legalVersion,
      loadFlags,
      loadPages,
      pagesLoading,
      reloadAll,
      loadError,
      loading,
      maintenanceEnabled,
      maintenanceMessage,
      pageSlugs,
      pagesError,
      pendingChanges,
      freeSolutionLanguages,
      readOnly,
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

      <Dialog
        open={confirmOpen}
        onClose={saving ? () => undefined : () => setConfirmOpen(false)}
        icon={AlertTriangle}
        title="Publish these config changes?"
        description={`${countLabel(pendingChanges.length, 'change')} take effect for users`}
        footer={
          <>
            <button
              type="button"
              className={btnCls}
              disabled={saving}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
            <button type="button" className={dangerCls} disabled={saving} onClick={save}>
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Publish
            </button>
          </>
        }
      >
        <div className="overflow-x-auto rounded-lg border border-edge">
          <table className="w-full min-w-[22rem] border-collapse text-left text-xs">
            <caption className="sr-only">Configuration changes to publish</caption>
            <thead className="bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] text-ink3">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-semibold">
                  Setting
                </th>
                <th scope="col" className="px-2 py-1.5 font-semibold">
                  Current
                </th>
                <th scope="col" className="px-2 py-1.5 font-semibold">
                  New value
                </th>
              </tr>
            </thead>
            <tbody>
              {pendingChanges.map((change) => (
                <tr
                  key={change.key}
                  className="border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]"
                >
                  <th scope="row" className="px-2 py-1.5 font-medium text-ink">
                    {change.label}
                  </th>
                  <td className="px-2 py-1.5 text-ink3">{change.from}</td>
                  <td className="px-2 py-1.5 font-semibold text-ink">{change.to}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Beside the change list, not only in the Preview panel: Preview is a
            channel the operator can unplug, and it is not where they were
            looking when they pressed Publish. */}
        {saveNote && saveNote !== 'Saved' ? (
          <p role="alert" className="mt-2 text-xs text-bad">
            {saveNote}
          </p>
        ) : null}
      </Dialog>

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
