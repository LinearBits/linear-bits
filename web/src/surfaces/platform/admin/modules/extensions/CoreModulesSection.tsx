import { CheckCircle2Icon, CircleSlashIcon, ShieldCheckIcon } from 'lucide-react';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { CORE_MODULES, type CoreModuleSpec } from '@/lib/extensions/coreModules';
import { installedPluginPacks } from '@/lib/extensions/installedPackContent';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { isFeatureFlagEnabled } from '@/lib/featureFlags';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import type { AdminCoreModuleStatus } from './extensionsAdminApi';

function groupByCategory<T extends { category: string }>(items: readonly T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups.entries()];
}

function StatusPill({ on, onLabel, offLabel }: { on: boolean; onLabel: string; offLabel: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-edge bg-bg px-2.5 py-0.5 text-[11px] font-medium text-ink">
      {on ? (
        <CheckCircle2Icon className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
      ) : (
        <CircleSlashIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" />
      )}
      <span>{on ? onLabel : offLabel}</span>
    </span>
  );
}

function ModuleCard({
  module,
  on,
  apiState,
}: {
  module: CoreModuleSpec;
  on: boolean;
  apiState: ReadonlyMap<string, boolean> | null;
}) {
  const dependents = [
    ...inTreePlatformModules
      .filter((mod) => mod.requires?.includes(module.id))
      .map((mod) => mod.title),
    ...installedPluginPacks
      .filter((pack) => pack.requires?.includes(module.id))
      .map((pack) => pack.displayName ?? pack.id),
  ];
  return (
    <article className="space-y-2 rounded-2xl border border-edge bg-panel p-4 text-xs text-ink2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-ink">{module.title}</h4>
          <p className="font-mono text-[11px] text-ink3">
            {module.id} · switch {module.flag}
          </p>
        </div>
        <StatusPill on={on} onLabel="On" offLabel="Off" />
      </div>
      <p className="text-ink3">{module.description}</p>
      <div className="flex flex-wrap gap-1.5 text-[11px] text-ink3">
        <span>
          API:{' '}
          {module.backend.length
            ? module.backend
                .map((name) =>
                  apiState && apiState.get(name) === false ? `${name} (not configured)` : name,
                )
                .join(', ')
            : 'none'}
        </span>
        {dependents.length ? <span>· Modules: {dependents.join(', ')}</span> : null}
      </div>
      <GuardedLink
        to={`/admin/flags?${new URLSearchParams({ flag: module.flag })}`}
        className={btnCls}
      >
        Configure<span className="sr-only"> {module.title}</span>
      </GuardedLink>
    </article>
  );
}

/**
 * The built-in modules extensions build on: Learn's core modules with their
 * switches, and the Go core subsystems that serve the API. `coreModules` is
 * undefined on a server older than the catalog.
 */
export function CoreModulesSection({
  config,
  configTrusted,
  coreModules,
  loading,
  matches,
}: {
  config: Pick<SiteConfig, 'featureFlags'> | undefined;
  /** False while the site config could not be confirmed; fail-closed modules then read as off. */
  configTrusted: boolean;
  coreModules: readonly AdminCoreModuleStatus[] | undefined;
  loading: boolean;
  matches: (...fields: (string | undefined)[]) => boolean;
}) {
  const apiState = coreModules
    ? new Map(coreModules.map((mod) => [mod.name, mod.mounted] as const))
    : null;
  const flags = config ?? {};
  const cores = CORE_MODULES.filter((mod) =>
    matches(mod.id, mod.title, mod.description, mod.flag, mod.category),
  );
  const subsystems = coreModules?.filter((mod) => matches(mod.name, mod.flag, mod.category));
  return (
    <>
      <section className="mb-6 space-y-3" aria-label="Core modules">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">Core Modules ({cores.length})</h2>
            <p className="mt-0.5 text-xs text-ink3">
              Built-in modules. An extension names one in <code>requires</code> to build on it and
              turns off with its switch.
            </p>
          </div>
          <GuardedLink to="/admin/flags" className={btnCls}>
            Manage core feature flags
          </GuardedLink>
        </div>
        {groupByCategory(cores).map(([category, modules]) => (
          <div key={category} className="space-y-2">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-ink3">
              {category}
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              {modules.map((module) => (
                <ModuleCard
                  key={module.id}
                  module={module}
                  on={isFeatureFlagEnabled(flags, module.flag, { configTrusted })}
                  apiState={apiState}
                />
              ))}
            </div>
          </div>
        ))}
        {cores.length === 0 && (
          <p role="status" className="text-xs text-ink3">
            No core modules match.
          </p>
        )}
      </section>

      <section className="mb-6 space-y-3" aria-label="API subsystems">
        <h2 className="text-sm font-semibold text-ink">
          API Subsystems
          {subsystems
            ? ` (${subsystems.filter((mod) => mod.mounted).length}/${subsystems.length} mounted)`
            : ''}
        </h2>
        {loading && !coreModules ? (
          <p className="text-xs text-ink3">Loading the core module catalog…</p>
        ) : !coreModules ? (
          <p className="rounded-2xl border border-dashed border-edge p-4 text-xs text-ink3">
            This API server does not report its core module catalog.
          </p>
        ) : subsystems?.length === 0 && coreModules.length ? (
          <p role="status" className="text-xs text-ink3">
            No API subsystems match.
          </p>
        ) : (
          groupByCategory(subsystems ?? []).map(([category, mods]) => (
            <div key={category} className="space-y-2">
              <h3 className="text-[11px] font-medium uppercase tracking-wider text-ink3">
                {category}
              </h3>
              <ul className="divide-y divide-edge rounded-2xl border border-edge bg-panel text-xs">
                {mods.map((mod) => (
                  <li
                    key={mod.name}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <span className="font-mono text-ink">{mod.name}</span>
                    <span className="flex flex-wrap items-center gap-2 text-[11px] text-ink3">
                      {mod.featureGated ? (
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheckIcon className="h-3 w-3" aria-hidden="true" />
                          Flag-gated
                        </span>
                      ) : null}
                      {mod.requiredBy.length ? (
                        <span>Required by {mod.requiredBy.join(', ')}</span>
                      ) : null}
                      <StatusPill
                        on={mod.mounted}
                        onLabel="Mounted"
                        offLabel={mod.optional ? 'Not configured' : 'Missing'}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </>
  );
}
