import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { XIcon } from 'lucide-react';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAuth } from '@admin/shell/adminAuth';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, ErrorRetry, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import {
  COMMENT_ENTITY_TYPES,
  COMMENT_STATUS_FILTERS,
  fetchComments,
  parseCommentStatus,
  type CommentFilters,
  type CommentStatusFilter,
  type CommunityComment,
} from './communityApi';
import { CommentSheet, commentAuthor } from './CommentSheet';
import {
  EntityCell,
  EntityTypeSelect,
  FILTER_BAR_CLASS,
  FOOTER_CLASS,
  RangeLine,
} from './communityUi';

const COMMENT_PAGE_SIZE = 50;

/** URL key of each comment filter. */
const COMMENT_URL_PARAM: Record<keyof CommentFilters, string> = {
  q: 'q',
  entityType: 'entity',
  status: 'status',
  profileId: 'profile',
};

export function commentFiltersFromParams(params: URLSearchParams): CommentFilters {
  return {
    q: params.get(COMMENT_URL_PARAM.q) ?? '',
    entityType: params.get(COMMENT_URL_PARAM.entityType) ?? '',
    status: parseCommentStatus(params.get(COMMENT_URL_PARAM.status)),
    profileId: params.get(COMMENT_URL_PARAM.profileId) ?? '',
  };
}

function pageFromParams(params: URLSearchParams): number {
  const n = Number(params.get('page'));
  return Number.isSafeInteger(n) && n > 1 ? n - 1 : 0;
}

/** A full profile id (UUID), the only form the server filters on. */
const PROFILE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_LABEL: Record<CommentStatusFilter, string> = {
  live: 'Live',
  deleted: 'Removed',
  all: 'All',
};

const STATUS_INFO: Record<CommentStatusFilter, NonNullable<AdminTabOption<string>['info']>> = {
  live: {
    summary: 'Comments learners can see right now.',
    points: ['Open one to read its thread, or remove it with a reason (Community edit).'],
  },
  deleted: {
    summary:
      'Comments hidden from learners — by a moderator or by their author — kept in the record.',
    points: [
      'Restore one with a reason (Community edit); a comment its author removed cannot be restored.',
    ],
  },
  all: {
    summary: 'Live and removed comments together, with a status column to tell them apart.',
  },
};

/** Whether a comment belongs under the status tab on screen (the server's `deleted_at` test). */
function matchesCommentStatus(row: CommunityComment, status: CommentStatusFilter): boolean {
  if (status === 'all') return true;
  return status === 'deleted' ? Boolean(row.deletedAt) : !row.deletedAt;
}

type ListState =
  | { status: 'loading'; rows: CommunityComment[]; total: number; available: boolean }
  | { status: 'ready'; rows: CommunityComment[]; total: number; available: boolean }
  | {
      status: 'error';
      rows: CommunityComment[];
      total: number;
      available: boolean;
      error: string;
    };

export function CommentsPanel({
  reload,
  onRetry,
  onAvailable,
}: {
  reload: number;
  onRetry: () => void;
  /** Tells the host whether the comment tables exist on this environment. */
  onAvailable?: ((available: boolean) => void) | undefined;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  // Remove is a soft delete and Restore undoes it: the server gates both on
  // the one `manage` level, and the legacy `support` role (feedback: edit, no
  // delete) must see both, so neither asks for `delete`.
  const canModerate = useAdminPermission('community', 'edit');
  // The grant check, not the registry: the registry lazy-loads this workbench
  // and importing it back would close an import cycle.
  const canOpenAccounts = profileCanAccessModule(profile, 'users', 'view');
  const request = useLatestRequest();
  const filters = useMemo(() => commentFiltersFromParams(searchParams), [searchParams]);
  const filterKey = JSON.stringify(filters);
  const page = pageFromParams(searchParams);
  const openId = searchParams.get('open');

  const [list, setList] = useState<ListState>({
    status: 'loading',
    rows: [],
    total: 0,
    available: true,
  });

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

  // Text fields type into a draft and reach the URL (and the server) debounced.
  const [drafts, setDrafts] = useState({ q: filters.q, profileId: filters.profileId });
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  useEffect(() => {
    setDrafts((current) =>
      current.q.trim() === filters.q ? current : { ...current, q: filters.q },
    );
  }, [filters.q]);
  useEffect(() => {
    setDrafts((current) =>
      current.profileId.trim() === filters.profileId
        ? current
        : { ...current, profileId: filters.profileId },
    );
  }, [filters.profileId]);
  // A partial profile id never reaches the URL: the server matches the whole
  // UUID, so a prefix would only fetch an empty page.
  const profileDraft = drafts.profileId.trim();
  const profileDraftIncomplete = profileDraft !== '' && !PROFILE_ID_RE.test(profileDraft);
  useEffect(() => {
    const pending = (['q', 'profileId'] as const).filter(
      (key) =>
        drafts[key].trim() !== filters[key] && (key !== 'profileId' || !profileDraftIncomplete),
    );
    if (pending.length === 0) return;
    const timer = setTimeout(() => {
      updateParams(
        Object.fromEntries(
          pending.map((key) => [COMMENT_URL_PARAM[key], draftsRef.current[key].trim()]),
        ),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [drafts, filters, profileDraftIncomplete, updateParams]);

  useEffect(() => {
    const id = request.begin();
    setList((current) => ({ ...current, status: 'loading' }));
    void fetchComments(filters, page, COMMENT_PAGE_SIZE).then((res) => {
      if (!request.isLatest(id)) return;
      if (res.ok) onAvailable?.(res.data.available);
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
    // filterKey stands in for the filters object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, onAvailable, page, reload, request]);

  const hasFilters =
    filters.q !== '' ||
    filters.entityType !== '' ||
    filters.profileId !== '' ||
    filters.status !== 'live';
  const canClearFilters = hasFilters || drafts.q.trim() !== '' || drafts.profileId.trim() !== '';
  const clearFilters = () => {
    setDrafts({ q: '', profileId: '' });
    updateParams({
      [COMMENT_URL_PARAM.q]: null,
      [COMMENT_URL_PARAM.entityType]: null,
      [COMMENT_URL_PARAM.status]: null,
      [COMMENT_URL_PARAM.profileId]: null,
    });
  };

  const columns = useMemo<AdminColumn<CommunityComment>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        className: 'whitespace-nowrap',
        cell: (row) => (
          <span
            title={formatDateTime(row.createdAt, READABLE_DATE_TIME)}
            className="tabular-nums text-ink2"
          >
            {relativeTime(row.createdAt)}
          </span>
        ),
      },
      {
        id: 'author',
        header: 'Author',
        cell: (row) => {
          const name = commentAuthor(row);
          const text = (
            <span className="block max-w-[12rem] truncate" title={row.authorEmail ?? name}>
              {name}
            </span>
          );
          return row.profileId && canOpenAccounts ? (
            <Link
              to={`/admin/users?open=${encodeURIComponent(row.profileId)}`}
              onClick={(event) => event.stopPropagation()}
              className="text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
            >
              {text}
            </Link>
          ) : (
            text
          );
        },
      },
      {
        id: 'entity',
        header: 'Entity',
        hideBelow: 'md',
        cell: (row) => <EntityCell entityType={row.entityType} entityId={row.entityId} />,
      },
      {
        id: 'body',
        header: 'Comment',
        cell: (row) => (
          <span className="line-clamp-2 min-w-[14rem] text-ink2" title={row.body}>
            {row.reaction ? (
              <span className={cn(consoleChrome.badge, 'me-1')}>{row.reaction}</span>
            ) : null}
            {row.body}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        hideBelow: 'lg',
        cell: (row) => (
          <span
            className={cn(
              consoleChrome.badge,
              row.deletedAt
                ? 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] text-bad'
                : 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] text-good',
            )}
          >
            {row.deletedAt ? 'removed' : 'live'}
          </span>
        ),
      },
    ],
    [canOpenAccounts],
  );

  const openRow = list.rows.find((row) => row.id === openId) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="search" aria-label="Filter comments" className={FILTER_BAR_CLASS}>
        <AdminTabs
          id="community-comment-status"
          label="Comment status"
          tabs={COMMENT_STATUS_FILTERS.map((id) => ({
            id,
            label: STATUS_LABEL[id],
            info: STATUS_INFO[id],
          }))}
          value={filters.status}
          onValueChange={(status) =>
            updateParams({ [COMMENT_URL_PARAM.status]: status === 'live' ? null : status })
          }
        />
        <input
          type="search"
          aria-label="Search comments"
          placeholder="Search body, author, entity…"
          value={drafts.q}
          onChange={(event) => setDrafts((d) => ({ ...d, q: event.target.value }))}
          className={cn(inputCls, 'min-h-8 w-56 flex-none')}
        />
        <EntityTypeSelect
          value={filters.entityType}
          options={COMMENT_ENTITY_TYPES}
          onChange={(value) => updateParams({ [COMMENT_URL_PARAM.entityType]: value })}
        />
        <input
          type="search"
          aria-label="Profile id"
          placeholder="Profile id"
          value={drafts.profileId}
          onChange={(event) => setDrafts((d) => ({ ...d, profileId: event.target.value }))}
          aria-invalid={profileDraftIncomplete || undefined}
          aria-describedby={profileDraftIncomplete ? 'community-profile-hint' : undefined}
          className={cn(inputCls, 'min-h-8 w-36 flex-none font-mono')}
        />
        {profileDraftIncomplete ? (
          <span id="community-profile-hint" role="status" className="text-[11px] text-warn">
            Enter a full profile id
          </span>
        ) : null}
        <button
          tabIndex={!canClearFilters ? -1 : 0}
          type="button"
          className={btnCls}
          onClick={clearFilters}
          disabled={!canClearFilters}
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
            Comment tables are not installed on this environment, so there is nothing to show.
          </div>
        </div>
      ) : (
        <AdminTable
          label="Comments"
          rows={list.rows}
          columns={columns}
          rowKey={(row) => row.id}
          onRowClick={(row) => updateParams({ open: row.id }, false)}
          activeKey={openId}
          loading={list.status === 'loading'}
          minWidth="44rem"
          empty={
            <div className={consoleChrome.empty}>
              {hasFilters ? 'No comments match these filters.' : 'No live comments yet.'}
            </div>
          }
        />
      )}
      <div className={FOOTER_CLASS}>
        <RangeLine page={page} pageSize={COMMENT_PAGE_SIZE} total={list.total} noun="comments" />
        <Pager
          page={page}
          pageSize={COMMENT_PAGE_SIZE}
          total={list.total}
          disabled={list.status === 'loading'}
          onPage={(next) => updateParams({ page: next > 0 ? String(next + 1) : null }, false)}
        />
      </div>
      <CommentSheet
        id={openId}
        preview={openRow}
        canModerate={canModerate}
        canOpenAccounts={canOpenAccounts}
        onClose={() => updateParams({ open: null }, false)}
        onChanged={(item) => {
          if (
            !matchesCommentStatus(item, filters.status) &&
            list.rows.some((row) => row.id === item.id)
          ) {
            const nextTotal = Math.max(0, list.total - 1);
            const maxPage = Math.max(0, Math.ceil(nextTotal / COMMENT_PAGE_SIZE) - 1);
            if (page > maxPage) {
              updateParams({ page: maxPage > 0 ? String(maxPage + 1) : null }, false);
            }
          }
          setList((current) => {
            // A comment removed under Live (or restored under Removed) leaves
            // the tab, as a refetch would show; the sheet stays open on it.
            if (!matchesCommentStatus(item, filters.status)) {
              const rows = current.rows.filter((row) => row.id !== item.id);
              return rows.length === current.rows.length
                ? current
                : { ...current, rows, total: Math.max(0, current.total - 1) };
            }
            return {
              ...current,
              rows: current.rows.map((row) => (row.id === item.id ? { ...row, ...item } : row)),
            };
          });
        }}
      />
    </div>
  );
}
