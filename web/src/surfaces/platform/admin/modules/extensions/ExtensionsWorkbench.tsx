import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BlocksIcon,
  CheckCircle2Icon,
  DatabaseIcon,
  RefreshCwIcon,
  XCircleIcon,
} from 'lucide-react';
import { useQueryParam, useQueryText } from '@linearbits/sdk/ui';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { installedPluginPacks, packCoursesByPackId } from '@/lib/extensions/installedPackContent';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { countLabel } from '@/lib/utils/plural';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useToast } from '@admin/shell/ToastProvider';
import { CORE_MODULES } from '@/lib/extensions/coreModules';
import { addonsForModule, installedAddons } from '@/lib/extensions/addons';
import { packStatus } from '@/lib/extensions/packStatus';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { CoreModulesSection } from './CoreModulesSection';
import { ExtensionFlagsSection } from './ExtensionFlagsSection';
import {
  EXTENSIONS_TABS,
  TAB_IDS,
  groupErpModulesBySuite,
  suiteLabel,
  type ExtensionsTab,
} from './extensionCatalog';
import {
  fetchAdminExtensions,
  patchAdminExtensionFlags,
  type AdminExtensionsSnapshot,
} from './extensionsAdminApi';

export function ExtensionsWorkbench() {
  const [tab, setTab] = useQueryParam<ExtensionsTab>('tab', 'overview', { allowed: TAB_IDS });
  const [query, setQuery] = useQueryText('q');
  const [flagKey, setFlagKey] = useQueryParam('flag', '');
  const [snapshot, setSnapshot] = useState<AdminExtensionsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const { config: siteConfig, configTrusted, refresh: refreshSiteConfig } = useSiteConfig();
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchAdminExtensions();
    if (res.ok) {
      setSnapshot(res.data);
    } else {
      setError(res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFlag = async (key: string, expectedVersion: number, enabled: boolean) => {
    setSavingKey(key);
    try {
      const res = await patchAdminExtensionFlags(
        `${enabled ? 'Enable' : 'Disable'} ${key} from Modules Workbench`,
        [{ key, expectedVersion, enabled }],
      );
      if (!res.ok) {
        toast(res.error, 'bad');
        return;
      }
      setSnapshot(res.data);
      await refreshSiteConfig();
      toast(`${key} is now ${enabled ? 'enabled' : 'disabled'}.`, 'good');
    } finally {
      setSavingKey(null);
    }
  };

  const resetFlag = async (key: string, expectedVersion: number) => {
    setSavingKey(key);
    try {
      const res = await patchAdminExtensionFlags(`Reset ${key} to shipped default`, [
        { key, expectedVersion, reset: true },
      ]);
      if (!res.ok) {
        toast(res.error, 'bad');
        return;
      }
      setSnapshot(res.data);
      await refreshSiteConfig();
      toast(`${key} reset to default.`, 'good');
    } finally {
      setSavingKey(null);
    }
  };

  const modules = snapshot?.modules ?? [];
  const flags = snapshot?.flags ?? [];
  const erpModules = snapshot?.erpModules ?? [];
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (...fields: (string | undefined)[]) => {
    const text = fields.join(' ').toLowerCase();
    return terms.every((term) => text.includes(term));
  };
  const backendFlags = new Map(modules.map((module) => [module.name, module.flag]));
  const frontend = inTreePlatformModules.filter((mod) =>
    matches(mod.title, mod.id, mod.category, mod.featureFlag),
  );
  const packs = installedPluginPacks.filter((pack) =>
    matches(
      pack.displayName,
      pack.id,
      pack.category,
      packCoursesByPackId.get(pack.id)?.courseId,
      pack.backendModule ? backendFlags.get(pack.backendModule) : undefined,
    ),
  );
  const addons = installedAddons.filter((addon) =>
    matches(addon.title, addon.id, addon.targetModule),
  );
  const erpGroups = groupErpModulesBySuite(
    erpModules.filter((mod) => matches(mod.title, mod.id, mod.description, suiteLabel(mod.suite))),
  );
  const backend = modules.filter((mod) =>
    matches(mod.name, mod.routePrefix, mod.category, mod.flag),
  );
  const selectedFlag = tab === 'flags' ? flagKey : '';
  const visibleFlags = flags.filter((flag) =>
    selectedFlag ? flag.key === selectedFlag : matches(flag.label, flag.key, flag.description),
  );
  const configureFlag = (key: string | undefined) => {
    const flag = flags.find((item) => item.key === key);
    return flag ? (
      <Link
        key={flag.key}
        to={{ search: `?${new URLSearchParams({ tab: 'flags', flag: flag.key })}` }}
        aria-label={`Configure ${flag.label} switch`}
        className={btnCls}
      >
        Configure switch
      </Link>
    ) : null;
  };
  const mountedModules = modules.filter((m) => m.mounted !== false);
  const packFlags = {
    isFlagEnabled: (key: string) =>
      isExtendedFeatureFlagEnabled(siteConfig ?? {}, key, { configTrusted: configTrusted ?? true }),
  };
  const enabledModules = mountedModules.filter((m) => m.enabled !== false);
  const healthyCount = enabledModules.filter((m) => m.healthy !== false).length;
  const coreModules = snapshot?.coreModules;
  const totalFrontendModules = inTreePlatformModules.length + installedPluginPacks.length;

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="extensions"
    >
      <ModuleHeader
        icon={BlocksIcon}
        title="Modules"
        subtitle="Core modules, @linearbits/sdk platform modules, course packs, ERP domain suites, /api/ext/* Go modules, and release flags"
        accent="#38bdf8"
        tabs={
          <AdminTabs
            id="extensions"
            label="Platform modules views"
            tabs={EXTENSIONS_TABS}
            value={tab}
            onValueChange={(next) => setTab(next, { push: true, resets: ['flag'] })}
          />
        }
        actions={
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            disabled={loading || savingKey !== null}
            onClick={() => void load()}
          >
            <RefreshCwIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        }
      />
      <div className="border-b border-edge px-5 py-2">
        <input
          type="search"
          aria-label="Search modules"
          placeholder="Search modules, packs, and switches"
          className={`${inputCls} max-w-sm`}
          value={selectedFlag ? '' : query}
          onChange={(event) => {
            if (selectedFlag) setFlagKey(null);
            setQuery(event.target.value);
          }}
        />
      </div>

      <div
        role="tabpanel"
        id={`extensions-panel-${tab}`}
        aria-labelledby={`extensions-tab-${tab}`}
        className="min-h-0 flex-1 overflow-y-auto p-5"
      >
        {error ? (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-400"
          >
            {error}
          </div>
        ) : null}

        {tab === 'core' && (
          <CoreModulesSection
            config={siteConfig}
            configTrusted={configTrusted ?? true}
            coreModules={coreModules}
            loading={loading}
            matches={matches}
          />
        )}

        {(tab === 'overview' || tab === 'packs') && (
          <section className="mb-6 space-y-4" aria-label="Platform modules summary">
            {tab === 'overview' ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-edge bg-panel p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink3">
                    Core Modules
                  </p>
                  <p className="mt-1 text-2xl font-bold text-ink">{CORE_MODULES.length}</p>
                  <p className="mt-0.5 text-xs text-ink3">
                    {coreModules
                      ? `Learn modules · ${coreModules.filter((mod) => mod.mounted).length}/${coreModules.length} API subsystems mounted`
                      : 'Learn modules'}
                  </p>
                </div>
                <div className="rounded-2xl border border-edge bg-panel p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink3">
                    Modules &amp; Packs
                  </p>
                  <p className="mt-1 text-2xl font-bold text-ink">{totalFrontendModules}</p>
                  <p className="mt-0.5 text-xs text-ink3">
                    {inTreePlatformModules.length} modules · {installedPluginPacks.length} plugins ·{' '}
                    {installedAddons.length} add-ons
                  </p>
                </div>
                <div className="rounded-2xl border border-edge bg-panel p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink3">
                    ERP &amp; Backend
                  </p>
                  <p className="mt-1 text-2xl font-bold text-ink">
                    {loading
                      ? '…'
                      : erpModules.length > 0
                        ? `${erpModules.length} ERP · ${healthyCount}/${enabledModules.length} ext`
                        : `${healthyCount}/${enabledModules.length}`}
                  </p>
                  <p className="mt-0.5 text-xs text-ink3">
                    {snapshot?.erpMounted
                      ? snapshot.erpHealthy
                        ? 'ERP mounted & healthy'
                        : 'ERP mounted (degraded)'
                      : 'Healthy /api/ext/* mounts'}
                    {mountedModules.length > enabledModules.length
                      ? ` · ${mountedModules.length - enabledModules.length} switched off`
                      : ''}
                  </p>
                </div>
                <div className="rounded-2xl border border-edge bg-panel p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink3">
                    Module Flags
                  </p>
                  <p className="mt-1 text-2xl font-bold text-ink">
                    {loading ? '…' : `${flags.filter((f) => f.effective).length}/${flags.length}`}
                  </p>
                  <p className="mt-0.5 text-xs text-ink3">Active ext_* switches</p>
                </div>
              </div>
            ) : null}

            {frontend.length > 0 ? (
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-ink">
                  Platform Modules ({frontend.length})
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {frontend.map((mod) => (
                    <article
                      key={mod.id}
                      className="rounded-2xl border border-edge bg-panel p-4 text-xs text-ink2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-ink">{mod.title}</h3>
                          <p className="font-mono text-[11px] text-ink3">
                            {mod.id} · @linearbits/sdk
                          </p>
                        </div>
                        {configureFlag(mod.featureFlag)}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-ink3">
                        <span>Pages: {mod.pages?.length ?? 0}</span>
                        <span>· Panels: {mod.panels?.length ?? 0}</span>
                        <span>· Studio: {mod.studioActions?.length ?? 0}</span>
                        <span>· Commands: {mod.commands?.length ?? 0}</span>
                        <span>· Shortcuts: {mod.shortcuts?.length ?? 0}</span>
                        <span>· Languages: {mod.languages?.length ?? 0}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-ink3">
                        <span>Category: {mod.category}</span>
                        <span>· {packStatus(mod, packFlags).label}</span>
                        {addonsForModule(mod.id).length > 0 ? (
                          <span>· {countLabel(addonsForModule(mod.id).length, 'add-on')}</span>
                        ) : null}
                        {mod.featureFlag ? <span>· Switch: {mod.featureFlag}</span> : null}
                        {mod.requires?.length ? (
                          <span>· Requires: {mod.requires.join(', ')}</span>
                        ) : null}
                        {mod.backendApiModule ? (
                          <span>
                            · API: /api/ext/{mod.backendApiModule}/
                            {loading ||
                            !snapshot ||
                            modules.some(
                              (entry) =>
                                entry.name === mod.backendApiModule && entry.mounted !== false,
                            )
                              ? ''
                              : ' (not mounted)'}
                          </span>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">
                Installed Course &amp; Plugin Packs ({packs.length})
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {packs.map((pack) => (
                  <article
                    key={pack.id}
                    className="rounded-2xl border border-edge bg-panel p-4 text-xs text-ink2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-ink">
                          {pack.displayName ?? pack.id}
                        </h3>
                        <p className="font-mono text-[11px] text-ink3">
                          {pack.id} · v{pack.version} · API v{pack.apiVersion}
                        </p>
                      </div>
                      {pack.backendModule && configureFlag(backendFlags.get(pack.backendModule))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-ink3">
                      <span>Languages: {pack.languages?.length ?? 0}</span>
                      <span>· Animations: {pack.problems?.length ?? 0}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-ink3">
                      <span>
                        Category: {pack.category?.trim() || pack.trackSection?.trim() || 'General'}
                      </span>
                      {packCoursesByPackId.get(pack.id) ? (
                        <>
                          <span>
                            · Course: {packCoursesByPackId.get(pack.id)!.courseId} (
                            {countLabel(
                              packCoursesByPackId.get(pack.id)!.chapters.length,
                              'chapter',
                            )}
                            )
                          </span>
                          <a
                            href={`/learn/map/${packCoursesByPackId.get(pack.id)!.courseId}`}
                            onClick={(event) => {
                              event.preventDefault();
                              navigateToAppUrl(
                                `/learn/map/${packCoursesByPackId.get(pack.id)!.courseId}`,
                              );
                            }}
                            className="text-accent hover:underline"
                          >
                            · Open syllabus
                          </a>
                        </>
                      ) : null}
                      <span>· {packStatus(pack, packFlags).label}</span>
                      {pack.requires?.length ? (
                        <span>· Requires: {pack.requires.join(', ')}</span>
                      ) : null}
                      {pack.backendModule ? (
                        <span>
                          · API: /api/ext/{pack.backendModule}/
                          {loading ||
                          !snapshot ||
                          modules.some(
                            (mod) => mod.name === pack.backendModule && mod.mounted !== false,
                          )
                            ? ''
                            : ' (not mounted)'}
                        </span>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {addons.length > 0 ? (
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-ink">
                  Installed Add-on Packs ({addons.length})
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {addons.map((addon) => (
                    <article
                      key={addon.id}
                      className="rounded-2xl border border-edge bg-panel p-4 text-xs text-ink2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-ink">{addon.title}</h3>
                          <p className="font-mono text-[11px] text-ink3">
                            {addon.id} · v{addon.version} · {addon.kind}
                          </p>
                        </div>
                      </div>
                      {addon.description ? (
                        <p className="mt-2 text-[11px] text-ink3">{addon.description}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-ink3">
                        <span>Target module: {addon.targetModule}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}
            {terms.length > 0 && !frontend.length && !packs.length && !addons.length && (
              <p role="status" className="text-xs text-ink3">
                No platform modules or packs match.
              </p>
            )}
          </section>
        )}

        {(tab === 'overview' || tab === 'erp') && (erpModules.length > 0 || tab === 'erp') && (
          <section className="mb-6 space-y-4" aria-label="ERP domain suites">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  ERP Domain Suites ({erpModules.length} modules)
                </h2>
                <p className="mt-0.5 text-xs text-ink3">
                  {snapshot?.erpMounted
                    ? snapshot.erpHealthy
                      ? 'Embedded ERP runtime mounted and healthy.'
                      : 'Embedded ERP runtime mounted (health probe degraded).'
                    : 'Embedded ERP runtime is not mounted in this deployment.'}
                </p>
              </div>
              <a
                href="/admin/erp?tab=plugins"
                onClick={(event) => {
                  event.preventDefault();
                  navigateToAppUrl('/admin/erp?tab=plugins');
                }}
                className={btnCls}
              >
                Per-tenant overrides
              </a>
            </div>
            {loading && !snapshot ? (
              <p className="text-xs text-ink3">Loading ERP domain catalog…</p>
            ) : erpGroups.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-edge p-4 text-xs text-ink3">
                {terms.length
                  ? 'No ERP domain modules match.'
                  : 'No ERP domain modules reported by the backend.'}
              </p>
            ) : (
              erpGroups.map(([suiteTitle, suiteMods]) => (
                <div key={suiteTitle} className="space-y-2">
                  <h3 className="text-[11px] font-medium uppercase tracking-wider text-ink3">
                    {suiteTitle} ({suiteMods.length})
                  </h3>
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {suiteMods.map((mod) => (
                      <article
                        key={mod.id}
                        className="space-y-1.5 rounded-2xl border border-edge bg-panel p-3.5 text-xs text-ink2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-semibold text-ink">{mod.title}</h4>
                            <p className="font-mono text-[11px] text-ink3">
                              {mod.id}
                              {mod.version ? ` · v${mod.version}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full border border-edge bg-bg px-2 py-0.5 text-[10px] font-medium text-ink3">
                            {mod.core
                              ? 'Core'
                              : mod.enabledByDefault
                                ? 'Default on'
                                : 'Tenant optional'}
                          </span>
                        </div>
                        {mod.description ? (
                          <p className="line-clamp-2 text-[11px] text-ink3">{mod.description}</p>
                        ) : null}
                        <div className="flex flex-wrap gap-1.5 text-[11px] text-ink3">
                          <span>Entities: {mod.entityCount}</span>
                          <span>· Functions: {mod.functionCount}</span>
                          {mod.dependsOn?.length ? (
                            <span>· Depends on: {mod.dependsOn.join(', ')}</span>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {(tab === 'overview' || tab === 'backend') && (
          <section className="mb-6 space-y-3" aria-label="Mounted backend modules">
            <h2 className="text-sm font-semibold text-ink">
              Backend Modules ({mountedModules.length}/{modules.length} mounted)
            </h2>
            {loading && !snapshot ? (
              <p className="text-xs text-ink3">Loading backend module inventory…</p>
            ) : backend.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-edge p-4 text-xs text-ink3">
                {terms.length
                  ? 'No backend modules match.'
                  : 'No backend /api/ext/* modules registered.'}
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {backend.map((mod) => {
                  const mounted = mod.mounted !== false;
                  const ok = mounted && mod.enabled !== false && mod.healthy !== false;
                  const state = !mounted
                    ? 'Not mounted'
                    : mod.enabled === false
                      ? 'Switched off'
                      : mod.healthy === false
                        ? 'Degraded'
                        : 'Healthy';
                  return (
                    <article
                      key={mod.name}
                      className="space-y-2 rounded-2xl border border-edge bg-panel p-4 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-ink">{mod.name}</h3>
                          <p className="font-mono text-[11px] text-ink3">{mod.routePrefix}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full border border-edge bg-bg px-2.5 py-0.5 text-[11px] font-medium text-ink">
                          {ok ? (
                            <CheckCircle2Icon
                              className="h-3.5 w-3.5 text-emerald-500"
                              aria-hidden="true"
                            />
                          ) : (
                            <XCircleIcon
                              className={`h-3.5 w-3.5 ${mod.healthy === false ? 'text-red-500' : 'text-ink3'}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{state}</span>
                        </span>
                      </div>
                      {mod.skipReason ? (
                        <p className="text-[11px] text-ink2">Not mounted: {mod.skipReason}</p>
                      ) : null}
                      {configureFlag(mod.flag)}
                      <div className="flex flex-wrap gap-2 text-[11px] text-ink3">
                        <span>Category: {mod.category ?? 'General'}</span>
                        {mod.flag ? <span>· Switch: {mod.flag}</span> : null}
                        <span>· Workers: {mod.hasWorkers ? 'yes' : 'no'}</span>
                        <span>
                          · Health probe: {mod.hasHealth ? `${mod.routePrefix}_health` : 'none'}
                        </span>
                        {mod.requires?.length ? (
                          <span>· Requires: {mod.requires.join(', ')}</span>
                        ) : null}
                      </div>
                      {mod.privacyTables.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-ink3">
                          <DatabaseIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>GDPR tables: {mod.privacyTables.join(', ')}</span>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(tab === 'overview' || tab === 'flags') && (
          <ExtensionFlagsSection
            flags={visibleFlags}
            loading={loading}
            filtered={Boolean(terms.length || selectedFlag)}
            selected={selectedFlag}
            storeAvailable={snapshot?.storeAvailable === true}
            savingKey={savingKey}
            onClearSelection={() => setFlagKey(null)}
            onToggle={(flag) => void toggleFlag(flag.key, flag.version, !flag.effective)}
            onReset={(flag) => void resetFlag(flag.key, flag.version)}
          />
        )}
      </div>
    </div>
  );
}
