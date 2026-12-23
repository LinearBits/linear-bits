import { memo } from 'react';
import { CornerDownLeftIcon } from 'lucide-react';
import type { useLiveCatalog } from '@/content/catalogStore';
import type { SearchHit } from '@/lib/search';
import { cn } from '@/lib/utils/cn';
import { ChromeToken } from '@/shell/chromeUi';
import { ContentLockChip, type catalogLockPresentation } from '@/surfaces/commerce/billing';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';
import { searchHitIcon } from './searchHitIcon';

function SearchTitle({ title, query }: { title: string; query: string }) {
  if (!query) return title;
  const at = title.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return title;
  const end = at + query.length;
  const match = (
    <mark className="rounded-sm bg-accent/20 text-inherit">{title.slice(at, end)}</mark>
  );
  if (at === 0 && end === title.length) return match;
  return (
    <>
      <span className="sr-only">{title}</span>
      <span aria-hidden="true">
        {title.slice(0, at)}
        {match}
        {title.slice(end)}
      </span>
    </>
  );
}

export const SearchHitOptionRow = memo(function SearchHitOptionRow({
  hit,
  query = '',
  index,
  active,
  optionId,
  theme,
  catalogItemKind,
  catalogItem,
  lock,
  planLocked,
  onMouseEnter,
  onClick,
}: {
  hit: SearchHit;
  query?: string;
  index: number;
  active: boolean;
  optionId: string;
  theme: 'dark' | 'light' | undefined;
  catalogItemKind: string | undefined;
  catalogItem: ReturnType<ReturnType<typeof useLiveCatalog>['getItem']>;
  lock: ReturnType<typeof catalogLockPresentation> | null;
  /** The destination is a plan-held page this viewer's plan lacks. */
  planLocked: boolean;
  onMouseEnter: (index: number) => void;
  onClick: (hit: SearchHit) => void;
}) {
  return (
    <button
      id={optionId}
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={active}
      onMouseEnter={() => onMouseEnter(index)}
      onClick={() => onClick(hit)}
      className={cn(
        'command-palette__option flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md px-2.5 py-2 text-start transition-colors duration-100',
        active
          ? 'command-palette__option--active bg-panel2 text-ink'
          : 'text-ink2 hover:bg-panel2/50',
      )}
    >
      <span
        className={cn(
          'command-palette__opt-icon grid size-7 shrink-0 place-items-center rounded-md',
          active ? 'text-ink' : 'text-ink3',
          planLocked && PRO_LOCK_HOST,
        )}
      >
        {searchHitIcon(hit, theme, catalogItemKind)}
        {planLocked ? <ProLockBadge /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block transition-colors duration-150',
            active ? 'line-clamp-2 font-semibold wrap-anywhere' : 'truncate font-medium',
          )}
        >
          <SearchTitle title={hit.title} query={query} />
        </span>
        {hit.kind === 'problem' && (
          <CompanyInterviewTags
            problem={catalogItem ?? hit.id}
            compact
            maxVisible={2}
            className="mt-1"
          />
        )}
        {lock?.locked ? <span className="sr-only">{lock.ariaSuffix}</span> : null}
        {planLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
      </span>
      {lock?.locked ? (
        <ContentLockChip
          unlock={lock.unlock}
          {...(hit.kind === 'problem' ? { itemKind: 'problem' as const } : {})}
          className="shrink-0"
        />
      ) : null}
      {hit.tenantName ? (
        <ChromeToken className="max-w-[22%] truncate text-ink2">{hit.tenantName}</ChromeToken>
      ) : null}
      {hit.subtitle ? (
        <ChromeToken
          className={cn(
            'command-palette__opt-token max-w-[27%] truncate transition-colors',
            active && 'command-palette__opt-token--active',
          )}
        >
          {hit.subtitle}
        </ChromeToken>
      ) : null}
      {active ? (
        <CornerDownLeftIcon
          className="hidden size-3.5 shrink-0 text-ink2 sm:block rtl:-scale-x-100"
          aria-hidden
        />
      ) : null}
    </button>
  );
});
