import type { ReactNode } from 'react';
import { addonsForModule, type installedAddons } from '@/lib/extensions/addons';
import {
  packCoursesByPackId,
  type installedPluginPacks,
} from '@/lib/extensions/installedPackContent';
import type { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { packStatus } from '@/lib/extensions/packStatus';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { countLabel } from '@/lib/utils/plural';
import type { AdminExtensionsSnapshot } from './extensionsAdminApi';

function StatusBadge({ label }: { label: string }) {
  const active = label.toLowerCase() === 'active';
  return (
    <span
      className={
        active
          ? 'inline-flex shrink-0 items-center rounded-full border border-[color:color-mix(in_srgb,var(--good)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_12%,transparent)] px-2 py-0.5 text-[12px] font-semibold text-good'
          : 'inline-flex shrink-0 items-center rounded-full border border-edge bg-bg px-2 py-0.5 text-[12px] font-medium text-ink3'
      }
    >
      {label}
    </span>
  );
}

export function ExtensionPacksSection({
  frontend,
  packs,
  addons,
  modules,
  backendFlags,
  packFlags,
  snapshot,
  loading,
  hasTerms,
  configureFlag,
}: {
  frontend: typeof inTreePlatformModules;
  packs: typeof installedPluginPacks;
  addons: typeof installedAddons;
  modules: AdminExtensionsSnapshot['modules'];
  backendFlags: Map<string, string | undefined>;
  packFlags: { isFlagEnabled: (key: string) => boolean };
  snapshot: AdminExtensionsSnapshot | null;
  loading: boolean;
  hasTerms: boolean;
  configureFlag: (key: string | undefined) => ReactNode;
}) {
  return (
    <>
      {frontend.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-ink">Platform Modules ({frontend.length})</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {frontend.map((mod) => (
              <article
                key={mod.id}
                className="rounded-2xl border border-edge bg-panel p-4 text-xs text-ink2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{mod.title}</h3>
                    <p className="font-mono text-[12px] text-ink3">{mod.id} · @linearbits/sdk</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <StatusBadge label={packStatus(mod, packFlags).label} />
                    {configureFlag(mod.featureFlag)}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] text-ink3">
                  <span>Pages: {mod.pages?.length ?? 0}</span>
                  <span>· Panels: {mod.panels?.length ?? 0}</span>
                  <span>· Studio: {mod.studioActions?.length ?? 0}</span>
                  <span>· Commands: {mod.commands?.length ?? 0}</span>
                  <span>· Shortcuts: {mod.shortcuts?.length ?? 0}</span>
                  <span>· Languages: {mod.languages?.length ?? 0}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] text-ink3">
                  <span>Category: {mod.category}</span>
                  {addonsForModule(mod.id).length > 0 ? (
                    <span>· {countLabel(addonsForModule(mod.id).length, 'add-on')}</span>
                  ) : null}
                  {mod.featureFlag ? <span>· Switch: {mod.featureFlag}</span> : null}
                  {mod.requires?.length ? <span>· Requires: {mod.requires.join(', ')}</span> : null}
                  {mod.backendApiModule ? (
                    <span>
                      · API: /api/ext/{mod.backendApiModule}/
                      {loading ||
                      !snapshot ||
                      modules.some(
                        (entry) => entry.name === mod.backendApiModule && entry.mounted !== false,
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
                  <h3 className="text-sm font-semibold text-ink">{pack.displayName ?? pack.id}</h3>
                  <p className="font-mono text-[12px] text-ink3">
                    {pack.id} · v{pack.version} · API v{pack.apiVersion}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <StatusBadge label={packStatus(pack, packFlags).label} />
                  {pack.backendModule && configureFlag(backendFlags.get(pack.backendModule))}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] text-ink3">
                <span>Languages: {pack.languages?.length ?? 0}</span>
                <span>· Animations: {pack.problems?.length ?? 0}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] text-ink3">
                <span>
                  Category: {pack.category?.trim() || pack.trackSection?.trim() || 'General'}
                </span>
                {packCoursesByPackId.get(pack.id) ? (
                  <>
                    <span>
                      · Course: {packCoursesByPackId.get(pack.id)!.courseId} (
                      {countLabel(packCoursesByPackId.get(pack.id)!.chapters.length, 'chapter')})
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
                {pack.requires?.length ? <span>· Requires: {pack.requires.join(', ')}</span> : null}
                {pack.backendModule ? (
                  <span>
                    · API: /api/ext/{pack.backendModule}/
                    {loading ||
                    !snapshot ||
                    modules.some((mod) => mod.name === pack.backendModule && mod.mounted !== false)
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
                    <p className="font-mono text-[12px] text-ink3">
                      {addon.id} · v{addon.version} · {addon.kind}
                    </p>
                  </div>
                </div>
                {addon.description ? (
                  <p className="mt-2 text-[12px] text-ink3">{addon.description}</p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] text-ink3">
                  <span>Target module: {addon.targetModule}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}
      {hasTerms && !frontend.length && !packs.length && !addons.length && (
        <p role="status" className="text-xs text-ink3">
          No platform modules or packs match.
        </p>
      )}
    </>
  );
}
