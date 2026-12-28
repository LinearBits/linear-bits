import { ExternalLinkIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { inputCls } from '@admin/shell/forms/adminFormUi';
import { COMMUNITY_ENTITY_TYPES, type CommunityEntityType } from './communityApi';
import { ENTITY_LABEL, entityLabel, entityLearnerHref } from './communityEntities';

/** Entity kind + id, linked to the learner page when one is certain. */
export function EntityCell({
  entityType,
  entityId,
  stop = true,
}: {
  entityType: string;
  entityId: string;
  /** Keep a click on the link from also opening the row. */
  stop?: boolean;
}) {
  const href = entityLearnerHref(entityType, entityId);
  const id = (
    <span className="block max-w-[14rem] truncate font-mono text-[11px]" title={entityId}>
      {entityId}
    </span>
  );
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className={consoleChrome.badge}>{entityLabel(entityType)}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          onClick={stop ? (event) => event.stopPropagation() : undefined}
          className="inline-flex min-w-0 items-center gap-1 text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
          title={`Open ${entityLabel(entityType).toLowerCase()} ${entityId} in the app`}
        >
          {id}
          <ExternalLinkIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      ) : (
        id
      )}
    </span>
  );
}

export function EntityTypeSelect({
  value,
  onChange,
  options = COMMUNITY_ENTITY_TYPES,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  /** The kinds this list can hold; a value outside it still shows as selected. */
  options?: readonly CommunityEntityType[];
  className?: string;
}) {
  const known = !value || (options as readonly string[]).includes(value);
  return (
    <select
      aria-label="Entity type"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(inputCls, 'min-h-8 w-auto max-w-[11rem]', className)}
    >
      <option value="">All entity types</option>
      {known ? null : <option value={value}>{value}</option>}
      {options.map((type) => (
        <option key={type} value={type}>
          {ENTITY_LABEL[type]}
        </option>
      ))}
    </select>
  );
}

/** The list footer every panel shares: a range line and the pager slot. */
export function RangeLine({
  page,
  pageSize,
  total,
  noun,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun: string;
}) {
  if (total === 0) return <span>No {noun}</span>;
  const from = page * pageSize + 1;
  const to = Math.min((page + 1) * pageSize, total);
  return (
    <span>
      {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}
    </span>
  );
}

export const FILTER_BAR_CLASS =
  'flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] px-3 py-2';

export const FOOTER_CLASS =
  'flex shrink-0 items-center justify-between gap-2 border-t border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] px-3 py-1.5 text-[11px] text-ink3';
