import type { ReactNode } from 'react';
import { CheckCircle2Icon, DatabaseIcon, XCircleIcon } from 'lucide-react';
import type { AdminExtensionsSnapshot } from './extensionsAdminApi';

export function ExtensionBackendSection({
  mountedCount,
  totalCount,
  backend,
  snapshot,
  loading,
  hasTerms,
  configureFlag,
}: {
  mountedCount: number;
  totalCount: number;
  backend: AdminExtensionsSnapshot['modules'];
  snapshot: AdminExtensionsSnapshot | null;
  loading: boolean;
  hasTerms: boolean;
  configureFlag: (key: string | undefined) => ReactNode;
}) {
  return (
    <section className="mb-6 space-y-3" aria-label="Mounted backend modules">
      <h2 className="text-sm font-semibold text-ink">
        Backend Modules ({mountedCount}/{totalCount} mounted)
      </h2>
      {loading && !snapshot ? (
        <p className="text-xs text-ink3">Loading backend module inventory…</p>
      ) : backend.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-edge p-4 text-xs text-ink3">
          {hasTerms ? 'No backend modules match.' : 'No backend /api/ext/* modules registered.'}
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
                  {mod.requires?.length ? <span>· Requires: {mod.requires.join(', ')}</span> : null}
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
  );
}
