import { useMemo } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { AlertTriangleIcon, GiftIcon } from 'lucide-react';
import type { ApiContentCourse, ApiContentItem } from '@linearbits/shared/api/types';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { StatCard } from '@admin/shell/StatCard';
import { countLabel } from '@/lib/utils/plural';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';
import { FixedPolicyNote, FreeSetGate } from './FreeSetGate';
import type { FreeSetModel } from './useFreeSetModel';

type Placement = { course: ApiContentCourse; topicTitle: string; item: ApiContentItem };

/** Where each catalog item sits, for the sidebar's "Placed in" rows. */
function placementsById(courses: readonly ApiContentCourse[]): Map<string, Placement[]> {
  const out = new Map<string, Placement[]>();
  for (const course of courses) {
    for (const topic of course.topics ?? []) {
      for (const item of topic.items ?? []) {
        const list = out.get(item.id) ?? [];
        list.push({ course, topicTitle: topic.title, item });
        out.set(item.id, list);
      }
    }
  }
  return out;
}

function placementState(placement: Placement): string {
  if (placement.course.archived || placement.item.archived) return 'archived';
  return placement.item.published === false ? 'draft' : 'published';
}

export function FreeSetPanel({ model }: { model: FreeSetModel }) {
  return (
    <FreeSetGate model={model}>
      <FreeSetSummary model={model} />
    </FreeSetGate>
  );
}

function FreeSetSummary({ model }: { model: FreeSetModel }) {
  const missing = Math.max(0, model.itemIds.length - model.resolvedCount);
  const placements = useMemo(() => placementsById(model.courses), [model.courses]);
  const guestCount = model.active ? model.settings.guestTasteCount : 0;
  const detail = useDetailRows({
    rows: model.itemIds,
    keyOf: (id) => id,
    // A record opened before the catalog answered re-renders with its title
    // and placements once they arrive (a primitive, so it is stable by value).
    refreshKey: `${model.catalogLoaded}:${model.titleById.size}:${placements.size}`,
    build: (id) => {
      const index = model.itemIds.indexOf(id);
      const placed = placements.get(id) ?? [];
      const inCatalog = model.titleById.has(id);
      return {
        title: model.titleById.get(id) ?? id,
        subtitle: 'Curated free practice problem',
        icon: GiftIcon,
        badges:
          index < guestCount ? (
            <span className="text-[11px] font-semibold text-accent">Guest window</span>
          ) : null,
        body: (
          <>
            <AdminDetailSection
              title="In the set"
              fields={[
                { label: 'Item id', value: <code>{id}</code> },
                { label: 'Position', value: `${index + 1} of ${model.itemIds.length}` },
                {
                  label: 'Guest window',
                  value:
                    index < guestCount
                      ? 'Yes — signed-out visitors can open it'
                      : model.active
                        ? 'No — needs a free account'
                        : 'Policy inactive',
                },
                {
                  label: 'Catalog',
                  value: !model.catalogLoaded
                    ? 'Catalog unavailable'
                    : inCatalog
                      ? 'Found'
                      : 'Not in catalog',
                },
              ]}
            />
            {placed.length > 0 ? (
              <AdminDetailSection
                title={`Placed in · ${placed.length}`}
                fields={placed.map((placement) => ({
                  label: placement.course.title,
                  value: `${placement.topicTitle} · ${placementState(placement)}${
                    placement.item.difficulty ? ` · ${placement.item.difficulty}` : ''
                  }`,
                }))}
              />
            ) : null}
          </>
        ),
      };
    },
  });
  const facts: [string, string][] = [
    ['Policy', model.active ? 'Active' : 'Inactive'],
    ['Guest window', countLabel(model.settings.guestTasteCount, 'problem')],
    ['Plan template', model.settings.templateId || '—'],
    ['Starter allowance', model.settings.keepStarterProblems ? 'On' : 'Off'],
  ];
  return (
    <div className="space-y-2">
      <p className={consoleChrome.metaLabel}>Curated free practice set</p>
      <FixedPolicyNote version={model.policyVersion}>
        Its list, guest window, and rules cannot be changed in the console.
      </FixedPolicyNote>
      <StatCard
        icon={GiftIcon}
        label="Available to learners"
        value={`${model.resolvedCount} of ${model.itemIds.length}`}
        sub="curated problems available to learners"
        tone={missing > 0 ? 'warn' : 'good'}
        {...(model.itemIds.length > 0
          ? {
              ring: {
                value: model.resolvedCount,
                max: model.itemIds.length,
                label: 'Curated problems available',
              },
            }
          : {})}
      >
        {missing > 0 ? (
          <p className="flex items-start gap-1.5 text-[11px] text-bad">
            <AlertTriangleIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
            {missing} curated {missing === 1 ? 'problem is' : 'problems are'} unavailable because an
            item, parent, or linked problem is missing, unpublished, or archived.
          </p>
        ) : null}
      </StatCard>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[11px] text-ink3">{label}</dt>
            <dd className="truncate">{value}</dd>
          </div>
        ))}
      </dl>
      {model.itemIds.length === 0 ? (
        <p className="text-[11px] text-ink3">No curated problems are stored.</p>
      ) : (
        <ol className="space-y-0.5" aria-label="Curated free practice set">
          {model.itemIds.map((id, index) => (
            <li
              key={id}
              {...detail.rowProps(
                index,
                'flex items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-2 py-1.5 text-xs',
              )}
            >
              <span className="w-5 shrink-0 text-center font-mono text-[11px] text-ink3">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{model.titleById.get(id) ?? id}</span>
                <span className="block truncate font-mono text-[10px] text-ink3">{id}</span>
              </span>
              {model.active && index < model.settings.guestTasteCount ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
                  )}
                >
                  Guest
                </span>
              ) : null}
              {model.catalogLoaded && !model.titleById.has(id) ? (
                <span className="text-[10px] text-bad">Not in catalog</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
