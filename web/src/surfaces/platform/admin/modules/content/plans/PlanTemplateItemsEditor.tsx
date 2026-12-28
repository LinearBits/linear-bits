import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  BookMarkedIcon,
  CheckCircle2Icon,
  Clock3Icon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { Field, btnCls, dangerCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { StatCard } from '@admin/shell/StatCard';
import { type AdminPlanTemplate } from './planTemplatesApi';
import { type CatalogOption } from './planTemplatesHelpers';

export function StatusBadge({ status }: { status: AdminPlanTemplate['status'] }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider',
        status === 'published'
          ? 'bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good'
          : status === 'archived'
            ? 'bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn'
            : 'bg-panel2 text-ink3',
      )}
    >
      {status}
    </span>
  );
}

export function PlanTemplateItemsEditor({
  itemsManagedInFreeSet,
  selectedAddID,
  addableOptions,
  itemControlsDisabled,
  itemIds,
  previewByID,
  unresolvedDraftIDs,
  draftStats,
  referencedPlanCount,
  onSelectAddID,
  onAddItem,
  onMoveItem,
  onRemoveItem,
}: {
  itemsManagedInFreeSet: boolean;
  selectedAddID: string;
  addableOptions: CatalogOption[];
  itemControlsDisabled: boolean;
  itemIds: string[];
  previewByID: Map<string, CatalogOption>;
  unresolvedDraftIDs: string[];
  draftStats: { estimatedMinutes: number; easy: number; medium: number; hard: number };
  referencedPlanCount: number | null;
  onSelectAddID: (id: string) => void;
  onAddItem: () => void;
  onMoveItem: (index: number, delta: number) => void;
  onRemoveItem: (id: string) => void;
}) {
  return (
    <>
      <div className="mt-3 space-y-2 border-t border-edge pt-3">
        {itemsManagedInFreeSet ? (
          <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2.5 py-1.5 text-xs text-accent">
            Free Practice v1 has a fixed ordered list. Template metadata remains editable here.
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <Field
            label="Add catalog item"
            className="min-w-52 flex-1"
            hint="Only catalog-backed IDs can be added from this control."
          >
            <select
              className={inputCls}
              value={selectedAddID}
              disabled={itemControlsDisabled}
              onChange={(event) => onSelectAddID(event.target.value)}
            >
              {!selectedAddID ? <option value="">Select a problem or lesson…</option> : null}
              {addableOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title} · {option.id}
                  {option.live ? '' : ' · not live'}
                </option>
              ))}
            </select>
          </Field>
          <button
            tabIndex={!selectedAddID || itemControlsDisabled ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={!selectedAddID || itemControlsDisabled}
            onClick={onAddItem}
          >
            <PlusIcon className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        {itemIds.length === 0 ? (
          <p className={consoleChrome.empty}>Add at least one catalog item before publishing.</p>
        ) : (
          <ol className="space-y-1" aria-label="Ordered plan template items">
            {itemIds.map((id, index) => {
              const item = previewByID.get(id);
              return (
                <li
                  key={id}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-2 py-1.5',
                    item?.live
                      ? 'border-edge bg-panel'
                      : 'border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)]',
                  )}
                >
                  <span className="w-5 text-center font-mono text-[10px] text-ink3">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-ink">
                      {item?.title ?? id}
                    </span>
                    <span className="block truncate font-mono text-[9px] text-ink3">{id}</span>
                  </span>
                  {!item?.live ? (
                    <span className="flex items-center gap-1 text-[9px] font-bold uppercase text-warn">
                      <AlertTriangleIcon className="h-3 w-3" /> Unresolved
                    </span>
                  ) : null}
                  <button
                    tabIndex={0}
                    type="button"
                    className={btnCls}
                    aria-label={`Move ${id} up`}
                    disabled={itemControlsDisabled || index === 0}
                    onClick={() => onMoveItem(index, -1)}
                  >
                    <ArrowUpIcon className="h-3 w-3" />
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className={btnCls}
                    aria-label={`Move ${id} down`}
                    disabled={itemControlsDisabled || index === itemIds.length - 1}
                    onClick={() => onMoveItem(index, 1)}
                  >
                    <ArrowDownIcon className="h-3 w-3" />
                  </button>
                  <button
                    tabIndex={itemControlsDisabled ? -1 : 0}
                    type="button"
                    className={dangerCls}
                    aria-label={`Remove ${id}`}
                    disabled={itemControlsDisabled}
                    onClick={() => onRemoveItem(id)}
                  >
                    <Trash2Icon className="h-3 w-3" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard
          icon={BookMarkedIcon}
          label="Items"
          value={itemIds.length}
          {...(itemIds.length > 0
            ? { bars: [draftStats.easy, draftStats.medium, draftStats.hard] }
            : {})}
          sub="Easy · medium · hard"
        />
        <StatCard
          icon={CheckCircle2Icon}
          label="Resolved"
          value={itemIds.length - unresolvedDraftIDs.length}
          tone="good"
          {...(itemIds.length > 0
            ? {
                ring: {
                  value: itemIds.length - unresolvedDraftIDs.length,
                  max: itemIds.length,
                  label: 'Items resolved',
                },
              }
            : {})}
        />
        <StatCard
          icon={AlertTriangleIcon}
          label="Unresolved"
          value={unresolvedDraftIDs.length}
          tone={unresolvedDraftIDs.length ? 'warn' : 'good'}
          sub={unresolvedDraftIDs.length ? 'Blocks publishing' : 'All items live'}
        />
        <StatCard
          icon={Clock3Icon}
          label="Preview time"
          value={`${draftStats.estimatedMinutes}m`}
          tone="info"
          sub="Sum of item estimates"
        />
      </div>
      {referencedPlanCount !== null ? (
        <p className="mt-2 text-[11px] text-ink3">
          Difficulty preview: {draftStats.easy} easy · {draftStats.medium} medium ·{' '}
          {draftStats.hard} hard. {referencedPlanCount} learner plan
          {referencedPlanCount === 1 ? '' : 's'} reference this template.
        </p>
      ) : null}
    </>
  );
}
