import { Admonition } from '@linearbits/design/ui/Admonition';
import { SheetSection, SheetSeparator } from '@linearbits/design/ui/SectionedDialog';
import { TimestampInfo } from '@linearbits/design/ui/TelemetryPrimitives';
import {
  FEATURE_FLAG_IMPACT,
  advertisedUrlCount,
  gatedUrlCount,
} from '@/lib/_generated/featureFlagImpact';
import { FEATURE_FLAGS, featureFlagAncestors } from '@/lib/featureFlags';
import { consoleChrome } from '@admin/shell/console';
import { hasOverride } from '@admin/modules/flags/featureFlagsApi';
import { Sheet } from '@admin/shell/overlays';
import type { AuditRow } from '@admin/modules/dashboard/metricsApi';
import { auditRowTouchesFlag } from './flagsHistoryApi';
import type { FlagRow } from './flagRows';

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] py-1 last:border-0">
      <span className="shrink-0 text-[11px] text-ink3">{label}</span>
      <span className="min-w-0 break-words text-right text-[11px] text-ink2">{value}</span>
    </div>
  );
}

export function FlagDetailSheet({
  row,
  history,
  historyError,
  onClose,
}: {
  row: FlagRow | null;
  history: readonly AuditRow[];
  /** Non-empty when the audit read failed — an empty list is then not a zero. */
  historyError: string;
  onClose: () => void;
}) {
  if (!row) return null;
  const { entry, server } = row;
  const impact = FEATURE_FLAG_IMPACT[entry.key];
  const ancestors = featureFlagAncestors(entry.key);
  const rows = history.filter((audit) => auditRowTouchesFlag(audit, entry.key)).slice(0, 10);
  const buildBlocked = row.state === 'build_blocked';
  // What sitemap.xml really carries. `seoPaths` names only the hubs; the rows
  // generated under them (/learn/map/*, /learn/problems/*, /learn/memory-
  // language/*) are the large majority of the file, so the hub count alone told
  // an operator that killing `learn` costs 5 advertised URLs when it costs 64.
  const advertised = advertisedUrlCount(impact);
  // URLs this flag gates that no generated sitemap names. The SEO assets are
  // built from the compile-time defaults, so turning the flag on does not put
  // them in front of a crawler — only a regeneration and a redeploy does.
  const unadvertisedPaths = impact.seoPathsWhenEnabled.filter(
    (path) => !impact.seoPaths.includes(path),
  );
  // Families are counted, not listed: `tech` alone would publish 73 encyclopedia
  // URLs, and a 73-item list here would drown the one path an operator reads.
  const unadvertisedFamilies = impact.seoFamiliesWhenEnabled.flatMap((family) => {
    const already = impact.seoFamilies.find((shipped) => shipped.path === family.path)?.count ?? 0;
    return family.count > already ? [{ path: family.path, count: family.count - already }] : [];
  });
  const unadvertised = gatedUrlCount(impact) - advertised;
  // Both sides are generated from one contract, so a disagreement here means the
  // console and the API are running different deployments — worth naming.
  const mismatches = [
    server.defaultOn !== entry.defaultOn
      ? `shipped default: console ${entry.defaultOn ? 'on' : 'off'}, server ${server.defaultOn ? 'on' : 'off'}`
      : null,
    server.failureMode !== entry.failureMode
      ? `failure mode: console ${entry.failureMode}, server ${server.failureMode}`
      : null,
    // Both sides DIRECT. Comparing the console's transitive ancestors against
    // the server's direct list reported drift for every flag with a grandparent.
    Array.isArray(server.dependencies) &&
    [...server.dependencies].sort().join(',') !== [...entry.dependencies].sort().join(',')
      ? `direct dependencies: console [${[...entry.dependencies].join(', ') || 'none'}], server [${[...server.dependencies].join(', ') || 'none'}]`
      : null,
  ].filter((note): note is string => note !== null);

  return (
    <Sheet open onClose={onClose} title={entry.label} description={entry.key}>
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-ink2">{entry.description}</p>

        <SheetSection className="p-0 space-y-1">
          <h3 className={consoleChrome.metaLabel}>Resolution</h3>
          <Line label="Configured" value={server.enabled ? 'on' : 'off'} />
          <Line label="Effective" value={server.effective ? 'on' : 'off'} />
          <Line label="Source" value={server.source.replaceAll('_', ' ')} />
          <Line
            label="Override version"
            value={
              hasOverride(server)
                ? String(server.version)
                : server.version === 0
                  ? 'none'
                  : `none (reset at v${server.version})`
            }
          />
          <Line label="Enforced by" value={entry.enforcement.replace('_', ' + ')} />
          <Line label="On config failure" value={`fails ${entry.failureMode}`} />
          {/* The one input that is decided before anything stored is read, and
              the only one an operator cannot change from this console. */}
          <Line
            label="Build availability"
            value={
              entry.buildAvailability === 'all'
                ? 'all builds'
                : buildBlocked
                  ? `${entry.buildAvailability} builds only — not compiled into this build`
                  : `${entry.buildAvailability} builds only — this is one`
            }
          />
        </SheetSection>

        {mismatches.length > 0 ? (
          <Admonition
            type="warning"
            layout="vertical"
            role="alert"
            description={
              <>
                This console and the API disagree about {mismatches.join('; ')}. Regenerate the
                contract (<code>npm run build-feature-flags</code>) and redeploy the lagging side.
              </>
            }
          />
        ) : null}

        <SheetSeparator />

        <SheetSection className="p-0 space-y-1">
          <h3 className={consoleChrome.metaLabel}>Dependencies</h3>
          <p className="text-[11px] text-ink2">
            {ancestors.length === 0
              ? 'None — this flag stands on its own.'
              : `Needs ${ancestors.map((key) => FEATURE_FLAGS[key].label).join(', ')} (full chain).`}
          </p>
          {/* Direct against direct. The line above is the whole transitive
              chain from this build's registry; putting it beside the server's
              one-step list made every flag with a grandparent look like drift. */}
          <p className="text-[10px] text-ink3">
            Direct: console [{[...entry.dependencies].join(', ') || 'none'}] · API [
            {Array.isArray(server.dependencies) && server.dependencies.length > 0
              ? server.dependencies.join(', ')
              : 'none'}
            ]
          </p>
          <p className="text-[11px] text-ink2">
            {impact.dependents.length === 0
              ? 'Nothing else depends on it.'
              : `Turning it off also darkens ${impact.dependents.map((key) => FEATURE_FLAGS[key].label).join(', ')}.`}
          </p>
        </SheetSection>

        <SheetSeparator />

        {buildBlocked ? (
          // Counting routes and nav entries for a flag this build never compiled
          // in promised a surface the bundle cannot serve: the switch published a
          // real override and an audit row, and nothing moved.
          <Admonition
            type="warning"
            layout="vertical"
            role="alert"
            description="This flag is not compiled into this build, so it has no routes, navigation entries or URLs to take down here. Publishing an override stores a value and an audit row that nothing in this deployment reads."
          />
        ) : (
          <>
            <SheetSection className="p-0 space-y-1">
              <h3 className={consoleChrome.metaLabel}>Impact when off</h3>
              <Line label="Routes" value={String(impact.routes.length)} />
              <Line label="Navigation entries" value={String(impact.navItems.length)} />
              <Line label="Advertised URLs" value={String(advertised)} />
              {impact.routes.length > 0 ? (
                <ul className="mt-1 space-y-0.5">
                  {impact.routes.map((route) => (
                    <li key={route.route} className="text-[11px] text-ink3">
                      <code>{route.path}</code> — {route.feature}
                    </li>
                  ))}
                  {/* One line per generated family, so the total above is
                      checkable. Listing all 59 rows individually would bury the
                      route list an operator actually reasons about. */}
                  {impact.seoFamilies.map((family) => (
                    <li key={family.path} className="text-[11px] text-ink3">
                      {family.count} more under <code>{family.path}/…</code> — generated sitemap
                      rows
                    </li>
                  ))}
                </ul>
              ) : null}
              {advertised > 0 ? (
                <p className="text-[10px] text-warn">
                  {advertised} of these are advertised in sitemap.xml — crawlers will get
                  “unavailable”.
                </p>
              ) : null}
            </SheetSection>

            {unadvertised > 0 ? (
              <>
                <SheetSeparator />
                <SheetSection className="p-0 space-y-1.5">
                  <h3 className={consoleChrome.metaLabel}>Impact when on</h3>
                  <Admonition
                    type="warning"
                    layout="vertical"
                    role="alert"
                    description={
                      <>
                        {unadvertised} URL{unadvertised === 1 ? '' : 's'} this flag gates will not
                        be advertised by turning it on. sitemap.xml, robots.txt and llms.txt are
                        generated from the shipped defaults, so they stay out until the SEO assets
                        are regenerated (<code>npm run build-seo-assets</code>) and redeployed. This
                        switch on its own is not a launch.
                      </>
                    }
                  />
                  <ul className="space-y-0.5">
                    {unadvertisedPaths.map((path) => (
                      <li key={path} className="text-[11px] text-ink3">
                        <code>{path}</code>
                      </li>
                    ))}
                    {unadvertisedFamilies.map((family) => (
                      <li key={family.path} className="text-[11px] text-ink3">
                        {family.count} more under <code>{family.path}/…</code>
                      </li>
                    ))}
                  </ul>
                </SheetSection>
              </>
            ) : null}
          </>
        )}

        <SheetSeparator />

        <SheetSection className="p-0 space-y-1.5">
          <h3 className={consoleChrome.metaLabel}>Change history · loaded page</h3>
          {historyError ? (
            // A failed audit read is not a zero. Reporting "0 most recent flag
            // updates" for a 403 printed a false negative directly above the
            // paragraph warning that a reset destroys the stored reason.
            <Admonition
              type="destructive"
              layout="vertical"
              role="alert"
              description={`Change history could not be loaded (${historyError}). This flag may well have been changed before — do not read the absence of rows here as none.`}
            />
          ) : rows.length === 0 ? (
            // Never "no changes": this is one loaded page of a paged audit log,
            // and the paragraph below tells the operator a reset destroys the
            // stored reason — a false negative here invites them to reset on the
            // strength of a history the sheet is hiding.
            <p className={consoleChrome.empty}>
              No changes to this flag in the {history.length} most recent flag updates. Older
              changes may exist — page the Change history panel to look further back.
            </p>
          ) : (
            <ul className="space-y-1">
              {rows.map((audit) => (
                <li
                  key={audit.id}
                  className="rounded-[var(--radius)] border border-edge bg-surface-75 px-2.5 py-1.5"
                >
                  <p className="text-[11px] text-ink2">{audit.summary}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-ink3">
                    <span>{audit.actor_email ?? 'unknown actor'} ·</span>
                    <TimestampInfo value={audit.created_at} displayAs="local" />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {row.overridden ? (
            <p className="text-[11px] text-ink3">
              Resetting replaces the stored reason with the reset&apos;s — only this history
              remembers why it was set.
            </p>
          ) : null}
        </SheetSection>
      </div>
    </Sheet>
  );
}
