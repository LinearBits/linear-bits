import { CORE_MODULES } from '@/lib/extensions/coreModules';
import { installedAddons } from '@/lib/extensions/addons';
import { installedPluginPacks } from '@/lib/extensions/installedPackContent';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import type { AdminExtensionsSnapshot } from './extensionsAdminApi';

export function ExtensionOverviewCards({
  snapshot,
  loading,
  coreModules,
  erpModulesCount,
  healthyCount,
  enabledCount,
  mountedCount,
  flags,
}: {
  snapshot: AdminExtensionsSnapshot | null;
  loading: boolean;
  coreModules: AdminExtensionsSnapshot['coreModules'];
  erpModulesCount: number;
  healthyCount: number;
  enabledCount: number;
  mountedCount: number;
  flags: AdminExtensionsSnapshot['flags'];
}) {
  const totalFrontendModules = inTreePlatformModules.length + installedPluginPacks.length;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-2xl border border-edge bg-panel p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-ink3">Core Modules</p>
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
            : erpModulesCount > 0
              ? `${erpModulesCount} ERP · ${healthyCount}/${enabledCount} ext`
              : `${healthyCount}/${enabledCount}`}
        </p>
        <p className="mt-0.5 text-xs text-ink3">
          {snapshot?.erpMounted
            ? snapshot.erpHealthy
              ? 'ERP mounted & healthy'
              : 'ERP mounted (degraded)'
            : 'Healthy /api/ext/* mounts'}
          {mountedCount > enabledCount ? ` · ${mountedCount - enabledCount} switched off` : ''}
        </p>
      </div>
      <div className="rounded-2xl border border-edge bg-panel p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-ink3">Module Flags</p>
        <p className="mt-1 text-2xl font-bold text-ink">
          {loading ? '…' : `${flags.filter((f) => f.effective).length}/${flags.length}`}
        </p>
        <p className="mt-0.5 text-xs text-ink3">Active ext_* switches</p>
      </div>
    </div>
  );
}
