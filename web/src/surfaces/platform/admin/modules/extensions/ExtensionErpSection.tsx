import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import type { AdminErpModuleStatus, AdminExtensionsSnapshot } from './extensionsAdminApi';

export function ExtensionErpSection({
  erpModulesCount,
  erpGroups,
  snapshot,
  loading,
  hasTerms,
}: {
  erpModulesCount: number;
  erpGroups: [string, AdminErpModuleStatus[]][];
  snapshot: AdminExtensionsSnapshot | null;
  loading: boolean;
  hasTerms: boolean;
}) {
  return (
    <section className="mb-6 space-y-4" aria-label="ERP domain suites">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            ERP Domain Suites ({erpModulesCount} modules)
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
          {hasTerms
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
                      {mod.core ? 'Core' : mod.enabledByDefault ? 'Default on' : 'Tenant optional'}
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
  );
}
