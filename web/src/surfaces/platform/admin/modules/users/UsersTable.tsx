import { memo, useMemo, useRef } from 'react';
import { AwardIcon, MoreHorizontalIcon, ShieldCheckIcon, UserIcon, UsersIcon } from 'lucide-react';
import { type Profile } from '@linearbits/shared/api/types';
import { resolveAdminRole } from '@linearbits/shared/permissions';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { AdminTable, type AdminColumn, type AdminTableSort } from '@admin/shell/AdminTable';
import { Popover } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';

const serverSorted = () => null;

function UsersTableView({
  rows,
  loading,
  error,
  selectedId,
  currentProfileId,
  openMenuId,
  canViewCredentials,
  filtered,
  filteredSummary,
  sort,
  selected,
  onSortChange,
  onSelectionChange,
  onRetry,
  onClearFilters,
  onMenuChange,
  onOpenRow,
  onOpenProfile,
  onOpenSecurity,
  onOpenCredentials,
}: {
  rows: Profile[];
  loading: boolean;
  error: string;
  selectedId: string | null;
  currentProfileId: string | undefined;
  openMenuId: string | null;
  canViewCredentials: boolean;
  filtered: boolean;
  filteredSummary: string;
  sort: AdminTableSort | null;
  selected: ReadonlySet<string>;
  onSortChange: (next: AdminTableSort | null) => void;
  onSelectionChange: (next: Set<string>) => void;
  onRetry: () => void;
  onClearFilters: () => void;
  onMenuChange: (id: string | null) => void;
  /** A click anywhere else on the row: opens the account in the workspace. */
  onOpenRow: (id: string) => void;
  onOpenProfile: (id: string) => void;
  onOpenSecurity: (id: string) => void;
  onOpenCredentials: (id: string) => void;
}) {
  const columns = useMemo<AdminColumn<Profile>[]>(
    () => [
      {
        id: 'user',
        header: 'User',
        sortValue: serverSorted,
        className: 'max-w-[19rem]',
        cell: (user) => {
          const identity = user.email ?? user.display_name;
          const active = selectedId === user.id;
          return (
            <button
              tabIndex={0}
              type="button"
              aria-label={`Open ${identity}`}
              onClick={(event) => {
                // The row opens the account too (keeping the workspace tab);
                // this button means the Profile tab, so it keeps its click.
                event.stopPropagation();
                onOpenProfile(user.id);
              }}
              className="group flex min-w-0 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-lg border text-[10px] font-bold uppercase',
                  active
                    ? 'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] text-accent'
                    : 'border-edge bg-panel2 text-ink2',
                )}
              >
                {profileInitials(user)}
              </span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-ink group-hover:text-accent">
                  {/* The text node needs its own box to ellipsize: a flex
                      container only clips it. */}
                  <span className="truncate" title={user.display_name || identity}>
                    {user.display_name || identity}
                  </span>
                  {user.id === currentProfileId ? (
                    <span className="shrink-0 rounded border border-edge px-1 text-[9px] uppercase tracking-wider text-ink3">
                      you
                    </span>
                  ) : null}
                </span>
                <span className="block truncate text-[11px] text-ink3" title={identity}>
                  {identity}
                </span>
              </span>
            </button>
          );
        },
      },
      {
        id: 'plan',
        header: 'Plan',
        cell: (user) => {
          return (
            <span className="inline-flex rounded-full border border-edge bg-panel2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink2">
              {user.plan_id ?? 'free'}
            </span>
          );
        },
      },
      {
        id: 'access',
        header: 'Access',
        hideBelow: 'sm',
        cell: (user) => {
          const role = resolveAdminRole(user);
          return role ? (
            <span className="inline-flex rounded-full border border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-warn">
              {role}
            </span>
          ) : (
            <span className="text-[11px] text-ink3">Learner</span>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        cell: (user) => (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-[11px] font-semibold',
              user.account_status === 'suspended' ? 'text-bad' : 'text-good',
            )}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {user.account_status === 'suspended' ? 'Suspended' : 'Active'}
          </span>
        ),
      },
      {
        id: 'progress',
        header: 'Progress',
        hideBelow: '2xl',
        cell: (user) => (
          <>
            <span className="font-semibold tabular-nums text-ink">{user.xp ?? 0} XP</span>
            <span className="block text-[10px] text-ink3">Level {user.level ?? 0}</span>
          </>
        ),
      },
      {
        id: 'joined',
        header: 'Joined',
        sortValue: serverSorted,
        // 1440px sits between AdminTable's xl and 2xl breakpoints.
        className: 'hidden whitespace-nowrap text-[11px] text-ink3 min-[1440px]:table-cell',
        headerClassName: 'hidden min-[1440px]:table-cell',
        cell: (user) => user.created_at?.slice(0, 10) ?? '—',
      },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        headerClassName: 'w-10 sm:w-12',
        cell: (user) => (
          <UserRowMenu
            user={user}
            open={openMenuId === user.id}
            canViewCredentials={canViewCredentials}
            onOpenChange={(open) => onMenuChange(open ? user.id : null)}
            onOpenProfile={() => onOpenProfile(user.id)}
            onOpenSecurity={() => onOpenSecurity(user.id)}
            onOpenCredentials={() => onOpenCredentials(user.id)}
          />
        ),
      },
    ],
    [
      canViewCredentials,
      currentProfileId,
      onMenuChange,
      onOpenCredentials,
      onOpenProfile,
      onOpenSecurity,
      openMenuId,
      selectedId,
    ],
  );

  // A reload (sort, page, refresh) keeps the current rows on screen, marked
  // busy, instead of swapping the table for a spinner on every click.
  if (loading && rows.length === 0) {
    return (
      <div className="min-h-[100dvh] p-3">
        <LoadingLine>Loading accounts…</LoadingLine>
      </div>
    );
  }
  if (error) {
    return (
      <div className="m-3">
        <ErrorRetry layout="banner" message={error} onRetry={onRetry} />
      </div>
    );
  }
  if (rows.length === 0 && !loading) {
    return (
      <div className={cn(consoleChrome.empty, 'm-3 min-h-40')}>
        <UsersIcon className="h-5 w-5 text-ink3" />
        <p>{filtered ? `No accounts match ${filteredSummary}.` : 'No accounts yet.'}</p>
        {filtered ? (
          <button tabIndex={0} type="button" className={btnCls} onClick={onClearFilters}>
            Clear filters
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <AdminTable
      label="Accounts directory"
      rows={rows}
      columns={columns}
      rowKey={profileKey}
      activeKey={selectedId}
      // The account workspace beside the list is this table's details surface,
      // so a row opens it (the console's sidebar stays closed: no doubling up).
      // Controls in the row stop their clicks from reaching it.
      onRowClick={(user) => onOpenRow(user.id)}
      selection={{ selected, onChange: onSelectionChange }}
      sort={sort}
      onSortChange={onSortChange}
      minWidth="24rem"
      loading={loading}
    />
  );
}

const profileKey = (user: Profile) => user.id;

function UserRowMenu({
  user,
  open,
  canViewCredentials,
  onOpenChange,
  onOpenProfile,
  onOpenSecurity,
  onOpenCredentials,
}: {
  user: Profile;
  open: boolean;
  canViewCredentials: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenProfile: () => void;
  onOpenSecurity: () => void;
  onOpenCredentials: () => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const identity = user.email ?? user.display_name;
  const itemClass =
    'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-semibold text-ink2 outline-none transition hover:bg-panel2 hover:text-ink focus:bg-panel2 focus:text-ink';
  const select = (action: () => void) => {
    onOpenChange(false);
    action();
  };
  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className="inline-grid size-8 place-items-center rounded-lg border border-transparent text-ink3 outline-none transition hover:border-edge hover:bg-panel2 hover:text-ink focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
        aria-label={`Actions for ${identity}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          // Opening the menu is not opening the account.
          event.stopPropagation();
          onOpenChange(!open);
        }}
      >
        <MoreHorizontalIcon className="h-4 w-4" />
      </button>
      <Popover
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        role="menu"
        label={`Actions for ${identity}`}
        className="w-52"
      >
        <button
          tabIndex={0}
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => select(onOpenProfile)}
        >
          <UserIcon className="h-3.5 w-3.5 text-accent" /> View profile
        </button>
        <button
          tabIndex={0}
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => select(onOpenSecurity)}
        >
          <ShieldCheckIcon className="h-3.5 w-3.5 text-warn" /> Security & activity
        </button>
        {canViewCredentials ? (
          <button
            tabIndex={0}
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => select(onOpenCredentials)}
          >
            <AwardIcon className="h-3.5 w-3.5 text-bad" /> Credential trust
          </button>
        ) : null}
      </Popover>
    </>
  );
}

export const UsersTable = memo(UsersTableView);

export function profileInitials(profile: Profile): string {
  const source = profile.display_name || profile.email || '?';
  const parts = source.trim().split(/\s+/).filter(Boolean);
  return (
    parts.length > 1 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : source.slice(0, 2)
  ).toUpperCase();
}
