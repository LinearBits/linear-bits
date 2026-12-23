import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BlocksIcon, RefreshCwIcon } from 'lucide-react';
import { useQueryParam, useQueryText } from '@linearbits/sdk/ui';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { installedPluginPacks, packCoursesByPackId } from '@/lib/extensions/installedPackContent';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useToast } from '@admin/shell/ToastProvider';
import { installedAddons } from '@/lib/extensions/addons';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { CoreModulesSection } from './CoreModulesSection';
import { ExtensionBackendSection } from './ExtensionBackendSection';
import { ExtensionErpSection } from './ExtensionErpSection';
import { ExtensionFlagsSection } from './ExtensionFlagsSection';
import { ExtensionOverviewCards } from './ExtensionOverviewCards';
import { ExtensionPacksSection } from './ExtensionPacksSection';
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
            coreModules={snapshot?.coreModules}
            loading={loading}
            matches={matches}
          />
        )}

        {(tab === 'overview' || tab === 'packs') && (
          <section className="mb-6 space-y-4" aria-label="Platform modules summary">
            {tab === 'overview' ? (
              <ExtensionOverviewCards
                snapshot={snapshot}
                loading={loading}
                coreModules={snapshot?.coreModules}
                erpModulesCount={erpModules.length}
                healthyCount={healthyCount}
                enabledCount={enabledModules.length}
                mountedCount={mountedModules.length}
                flags={flags}
              />
            ) : null}
            <ExtensionPacksSection
              frontend={frontend}
              packs={packs}
              addons={addons}
              modules={modules}
              backendFlags={backendFlags}
              packFlags={packFlags}
              snapshot={snapshot}
              loading={loading}
              hasTerms={terms.length > 0}
              configureFlag={configureFlag}
            />
          </section>
        )}

        {(tab === 'overview' || tab === 'erp') && (erpModules.length > 0 || tab === 'erp') && (
          <ExtensionErpSection
            erpModulesCount={erpModules.length}
            erpGroups={erpGroups}
            snapshot={snapshot}
            loading={loading}
            hasTerms={terms.length > 0}
          />
        )}

        {(tab === 'overview' || tab === 'backend') && (
          <ExtensionBackendSection
            mountedCount={mountedModules.length}
            totalCount={modules.length}
            backend={backend}
            snapshot={snapshot}
            loading={loading}
            hasTerms={terms.length > 0}
            configureFlag={configureFlag}
          />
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
