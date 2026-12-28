import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ExternalLinkIcon,
  MessagesSquareIcon,
  OrbitIcon,
  SmilePlusIcon,
  XIcon,
} from 'lucide-react';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, ErrorRetry, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { entityCommentsHref, entityLabel, entityLearnerHref } from './communityEntities';
import {
  COMMENT_ENTITY_TYPES,
  CONTENT_REACTION_ENTITY_TYPES,
  fetchContentReactions,
  fetchOrbitReactions,
  ORBIT_REACTIONS,
  type ReactionRow,
  type ReactionSort,
} from './communityApi';
import {
  EntityCell,
  EntityTypeSelect,
  FILTER_BAR_CLASS,
  FOOTER_CLASS,
  RangeLine,
} from './communityUi';

const REACTION_PAGE_SIZE = 50;

export type ReactionView = 'orbit' | 'content';

function parseReactionView(value: string | null): ReactionView {
  return value === 'content' ? 'content' : 'orbit';
}

function parseSort(value: string | null): ReactionSort {
  return value === 'recent' ? 'recent' : 'total';
}

function pageFromParams(params: URLSearchParams): number {
  const n = Number(params.get('page'));
  return Number.isSafeInteger(n) && n > 1 ? n - 1 : 0;
}

type ListState =
  | { status: 'loading'; rows: ReactionRow[]; total: number; available: boolean }
  | { status: 'ready'; rows: ReactionRow[]; total: number; available: boolean }
  | { status: 'error'; rows: ReactionRow[]; total: number; available: boolean; error: string };

const EMPTY_LIST: ListState = { status: 'loading', rows: [], total: 0, available: true };

/**
 * The reaction keys seen on this page, known vocabulary first in its own
 * order, anything else after it alphabetically — so a new reaction added on
 * the server shows up as a column without a console release.
 */
export function reactionKeys(rows: readonly ReactionRow[], known: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row.counts ?? {})) seen.add(key);
  const head = known.filter((key) => seen.has(key));
  const tail = [...seen].filter((key) => !known.includes(key)).sort();
  return [...head, ...tail];
}

function LastAt({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-ink3">—</span>;
  return (
    <span title={formatDateTime(iso, READABLE_DATE_TIME)} className="tabular-nums text-ink2">
      {relativeTime(iso)}
    </span>
  );
}

function reactionColumns(keys: readonly string[]): AdminColumn<ReactionRow>[] {
  return [
    {
      id: 'entity',
      header: 'Entity',
      sortValue: (row) => `${row.entityType} ${row.entityId}`,
      cell: (row) => <EntityCell entityType={row.entityType} entityId={row.entityId} />,
    },
    ...keys.map((key): AdminColumn<ReactionRow> => ({
      id: `reaction:${key}`,
      header: key,
      align: 'right',
      headerClassName: 'normal-case tracking-normal',
      sortValue: (row) => row.counts?.[key] ?? 0,
      cell: (row) => (
        <span className="tabular-nums">{(row.counts?.[key] ?? 0).toLocaleString()}</span>
      ),
    })),
    {
      id: 'total',
      header: 'Total',
      align: 'right',
      sortValue: (row) => row.total,
      cell: (row) => (
        <span className="font-semibold tabular-nums text-ink">{row.total.toLocaleString()}</span>
      ),
    },
    {
      id: 'lastAt',
      header: 'Last',
      hideBelow: 'md',
      sortValue: (row) => row.lastAt ?? '',
      cell: (row) => <LastAt iso={row.lastAt} />,
    },
  ];
}

/** One entity's tallies as bars, largest first, with each word's share. */
function ReactionBreakdown({ row, keys }: { row: ReactionRow; keys: readonly string[] }) {
  const entries = keys
    .map((key) => [key, row.counts?.[key] ?? 0] as const)
    .sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, count]) => count));
  return (
    <>
      <AdminDetailSection title="Breakdown">
        <ul className="space-y-1.5 rounded-lg border border-edge p-2.5">
          {entries.map(([key, count]) => (
            <li key={key} className="flex items-center gap-2 text-[11px]">
              <span className="w-28 shrink-0 truncate text-ink2" title={key}>
                {key}
              </span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel2">
                <span
                  className="block h-full rounded-full bg-accent"
                  style={{ width: `${Math.round((count / max) * 100)}%` }}
                />
              </span>
              <span className="w-16 shrink-0 text-right tabular-nums text-ink">
                {count.toLocaleString()}
                <span className="ms-1 text-ink3">
                  {row.total > 0 ? `${Math.round((count / row.total) * 100)}%` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </AdminDetailSection>
      <AdminDetailSection
        title="Record"
        fields={[
          { label: 'Kind', value: entityLabel(row.entityType) },
          {
            label: 'Entity id',
            value: <span className="break-all font-mono text-[11px]">{row.entityId}</span>,
          },
          { label: 'Total', value: row.total.toLocaleString() },
          {
            label: 'Last reaction',
            value: row.lastAt ? formatDateTime(row.lastAt, READABLE_DATE_TIME) : null,
          },
        ]}
      />
    </>
  );
}

function ReactionActions({ row }: { row: ReactionRow }) {
  const learnerHref = entityLearnerHref(row.entityType, row.entityId);
  const commentable = (COMMENT_ENTITY_TYPES as readonly string[]).includes(row.entityType);
  return (
    <>
      {commentable ? (
        <Link to={entityCommentsHref(row.entityType, row.entityId)} className={btnCls}>
          <MessagesSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Comments
        </Link>
      ) : null}
      {learnerHref ? (
        <a href={learnerHref} target="_blank" rel="noreferrer" className={btnCls}>
          <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Open in app
        </a>
      ) : null}
    </>
  );
}

export function ReactionsPanel({ reload, onRetry }: { reload: number; onRetry: () => void }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const request = useLatestRequest();
  const view = parseReactionView(searchParams.get('view'));
  const entityType = searchParams.get('entity') ?? '';
  const q = searchParams.get('q') ?? '';
  const sort = parseSort(searchParams.get('sort'));
  const page = pageFromParams(searchParams);

  const [list, setList] = useState<ListState>(EMPTY_LIST);

  const updateParams = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          if (resetPage) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const [draft, setDraft] = useState(q);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => {
    setDraft((current) => (current.trim() === q ? current : q));
  }, [q]);
  useEffect(() => {
    if (draft.trim() === q) return;
    const timer = setTimeout(() => updateParams({ q: draftRef.current.trim() }), 300);
    return () => clearTimeout(timer);
  }, [draft, q, updateParams]);

  useEffect(() => {
    const id = request.begin();
    const params = { entityType, q, page, pageSize: REACTION_PAGE_SIZE };
    setList((current) => ({ ...current, status: 'loading' }));
    // Both routes sort by total or by the most recent reaction.
    const load =
      view === 'orbit'
        ? fetchOrbitReactions({ ...params, sort })
        : fetchContentReactions({ ...params, sort });
    void load.then((res) => {
      if (!request.isLatest(id)) return;
      setList((current) =>
        res.ok
          ? {
              status: 'ready',
              rows: res.data.items,
              total: res.data.total,
              available: res.data.available,
            }
          : { ...current, status: 'error', error: res.error },
      );
    });
  }, [entityType, page, q, reload, request, sort, view]);

  const hasFilters = entityType !== '' || q !== '' || sort !== 'total';
  const clearFilters = () => {
    setDraft('');
    updateParams({ entity: null, q: null, sort: null });
  };

  const keys = useMemo(
    () => reactionKeys(list.rows, view === 'orbit' ? ORBIT_REACTIONS : []),
    [list.rows, view],
  );
  const columns = useMemo(() => reactionColumns(keys), [keys]);

  const tabs = useMemo(
    () => [
      {
        id: 'orbit' as const,
        label: 'Orbit shells',
        icon: OrbitIcon,
        info: {
          summary:
            'Locks in, over the top and hard to picture: the three votes learners cast on problems, memory rooms, plans, topics, courses, scenes and articles.',
          points: [
            'Sort by most reactions or most recent.',
            'Open a row for the vote breakdown and the entity’s comments.',
          ],
          note: 'Memory room and article votes moved here in migration 320.',
        },
      },
      {
        id: 'content',
        label: 'Content reactions',
        icon: SmilePlusIcon,
        info: {
          summary:
            'The same three reaction words cast on scenes, animations and games, tallied per entity.',
          points: [
            'Filter by kind, search by id, and sort by most reactions or most recent.',
            'Open a row for its breakdown and a link to the entity in the app.',
          ],
          note: 'Each source has its own kinds, so switching source clears the kind filter and sort.',
        },
      },
    ],
    [],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="search" aria-label="Filter reactions" className={FILTER_BAR_CLASS}>
        <AdminTabs
          id="community-reaction-view"
          label="Reaction source"
          tabs={tabs}
          value={view}
          onValueChange={(next) =>
            // The entity sets differ per source, so the kind filter does not
            // carry over, and the sort starts again from most reactions.
            updateParams({ view: next === 'orbit' ? null : next, entity: null, sort: null })
          }
        />
        <input
          type="search"
          aria-label="Search entities"
          placeholder="Entity id…"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className={cn(inputCls, 'min-h-8 w-48 flex-none')}
        />
        <EntityTypeSelect
          value={entityType}
          options={view === 'orbit' ? COMMENT_ENTITY_TYPES : CONTENT_REACTION_ENTITY_TYPES}
          onChange={(value) => updateParams({ entity: value })}
        />
        <select
          aria-label="Sort"
          value={sort}
          onChange={(event) =>
            updateParams({ sort: event.target.value === 'recent' ? 'recent' : null })
          }
          className={cn(inputCls, 'min-h-8 w-auto')}
        >
          <option value="total">Most reactions</option>
          <option value="recent">Most recent</option>
        </select>
        <button
          tabIndex={!hasFilters ? -1 : 0}
          type="button"
          className={btnCls}
          onClick={clearFilters}
          disabled={!hasFilters}
        >
          <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </button>
      </div>
      {list.status === 'error' ? (
        <div className="shrink-0 px-3 pt-2">
          <ErrorRetry message={list.error} onRetry={onRetry} layout="banner" />
        </div>
      ) : null}
      {!list.available ? (
        <div className="px-3 py-3">
          <div className={consoleChrome.empty}>
            Reaction tables are not installed on this environment, so there is nothing to show.
          </div>
        </div>
      ) : (
        <AdminTable
          key={view}
          label={view === 'orbit' ? 'Orbit shell reactions' : 'Content reactions'}
          rows={list.rows}
          columns={columns}
          rowKey={(row) => `${row.entityType}:${row.entityId}`}
          loading={list.status === 'loading'}
          minWidth="40rem"
          detail={{
            title: (row) => `${entityLabel(row.entityType)} · ${row.entityId}`,
            subtitle: () => (view === 'orbit' ? 'Orbit shell reactions' : 'Content reactions'),
            icon: view === 'orbit' ? OrbitIcon : SmilePlusIcon,
            badges: (row) => (
              <span className={consoleChrome.badge}>{row.total.toLocaleString()} total</span>
            ),
            render: (row) => <ReactionBreakdown row={row} keys={keys} />,
            actions: (row) => <ReactionActions row={row} />,
          }}
          empty={
            <div className={consoleChrome.empty}>
              {hasFilters ? 'No reactions match these filters.' : 'No reactions yet.'}
            </div>
          }
        />
      )}
      <div className={FOOTER_CLASS}>
        <RangeLine page={page} pageSize={REACTION_PAGE_SIZE} total={list.total} noun="entities" />
        <Pager
          page={page}
          pageSize={REACTION_PAGE_SIZE}
          total={list.total}
          disabled={list.status === 'loading'}
          onPage={(next) => updateParams({ page: next > 0 ? String(next + 1) : null }, false)}
        />
      </div>
    </div>
  );
}
