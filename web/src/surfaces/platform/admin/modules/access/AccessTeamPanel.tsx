import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ActivityIcon,
  AlertTriangleIcon,
  DownloadIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  SearchIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Popover } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { auditActivityHref, type AdminAccessRow } from './accessApi';
import { accessIdentity, accessRoleLabel } from './accessPresentation';
import type { AccessModel, AdminCandidate } from './useAccessModel';
import { countLabel } from '@/lib/utils/plural';

export const TEAM_CSV_COLUMNS: readonly CsvColumn<AdminAccessRow>[] = [
  { header: 'id', value: (row) => row.id },
  { header: 'email', value: (row) => row.email ?? '' },
  { header: 'display_name', value: (row) => row.display_name },
  { header: 'admin_role', value: (row) => row.admin_role },
  {
    header: 'module_grants',
    value: (row) =>
      Object.entries(row.admin_modules ?? {})
        .map(([module, level]) => `${module}:${level}`)
        .join(';'),
  },
  { header: 'account_ready', value: (row) => row.account_ready },
  { header: 'created_at', value: (row) => row.created_at ?? '' },
];

/** The roster on screen as CSV; the audit row is written before the file. */
function ExportTeamCsvButton({ admins }: { admins: readonly AdminAccessRow[] }) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      await recordConsoleExport('admin_access_team', admins.length);
      downloadCsv('console-team', TEAM_CSV_COLUMNS, admins);
      toast(`Exported ${countLabel(admins.length, 'teammate')}`, 'good');
    } catch (err) {
      toast(
        `Export not recorded, so no file was made: ${err instanceof Error ? err.message : String(err)}`,
        'bad',
      );
    } finally {
      setExporting(false);
    }
  };
  return (
    <button
      tabIndex={0}
      type="button"
      className={btnCls}
      disabled={exporting || admins.length === 0}
      onClick={() => void exportCsv()}
      aria-label="Export team CSV"
      title="Export the console team as CSV"
    >
      <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
    </button>
  );
}

export function AccessTeamTable({
  admins,
  selectedId,
  onSelect,
  emailEligible,
  openMenuId,
  onMenuChange,
}: {
  admins: AdminAccessRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  emailEligible: (email: string | null | undefined) => boolean;
  openMenuId: string | null;
  onMenuChange: (id: string | null) => void;
}) {
  if (admins.length === 0) {
    return (
      <div className={cn(consoleChrome.empty, 'm-3 min-h-64')}>
        <UsersIcon className="h-5 w-5 text-ink3" aria-hidden="true" />
        <p>No accounts hold a console role.</p>
      </div>
    );
  }
  return (
    <div
      role="region"
      aria-label="Console team table"
      tabIndex={0}
      className="min-h-0 flex-1 overflow-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
    >
      <div className="flex items-center justify-end gap-1.5 border-b border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] px-3 py-1.5">
        <ExportTeamCsvButton admins={admins} />
      </div>
      <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
        <caption className="sr-only">People with access to the admin console</caption>
        <thead className="sticky top-0 z-10 bg-panel">
          <tr className="border-b border-edge text-[10px] uppercase tracking-[0.1em] text-ink3">
            <th scope="col" className="px-3 py-1.5 font-semibold">
              Member
            </th>
            <th scope="col" className="px-3 py-1.5 font-semibold">
              Role
            </th>
            <th scope="col" className="hidden px-3 py-1.5 font-semibold 2xl:table-cell">
              Scope
            </th>
            <th scope="col" className="hidden px-3 py-1.5 font-semibold xl:table-cell">
              Domain
            </th>
            <th scope="col" className="px-3 py-1.5 font-semibold">
              Status
            </th>
            <th scope="col" className="w-12 px-3 py-1.5 text-right font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {admins.map((row) => {
            const active = row.id === selectedId;
            const granted = Object.keys(row.admin_modules ?? {}).length;
            const offDomain = !emailEligible(row.email);
            return (
              <tr
                key={row.id}
                aria-selected={active}
                className={cn(
                  'border-b border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] transition-colors last:border-b-0',
                  active
                    ? 'bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
                    : 'hover:bg-[color:color-mix(in_srgb,var(--surface-2)_45%,transparent)]',
                )}
              >
                <td className="max-w-[20rem] px-3 py-1.5">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => onSelect(row.id)}
                    aria-current={active ? 'true' : undefined}
                    aria-label={`Edit access for ${accessIdentity(row)}`}
                    className="flex min-w-0 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
                  >
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-lg border border-edge bg-panel2 text-[10px] font-bold uppercase text-ink2"
                      aria-hidden="true"
                    >
                      {(row.display_name || row.email || '?').slice(0, 2)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">
                        {row.display_name || accessIdentity(row)}
                      </span>
                      <span className="block truncate text-[11px] text-ink3">
                        {row.email || row.id}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="px-3 py-1.5">
                  <span className="inline-flex rounded-full border border-edge bg-panel2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink2">
                    {accessRoleLabel(row.admin_role)}
                  </span>
                </td>
                <td className="hidden px-3 py-1.5 text-[11px] text-ink3 2xl:table-cell">
                  {row.admin_role === 'admin'
                    ? `${countLabel(granted, 'module')}`
                    : row.admin_role === 'owner'
                      ? 'Full console'
                      : 'Fixed role'}
                </td>
                <td className="hidden px-3 py-1.5 xl:table-cell">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-[11px] font-semibold',
                      offDomain ? 'text-warn' : 'text-good',
                    )}
                  >
                    {offDomain ? (
                      <AlertTriangleIcon className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ShieldCheckIcon className="h-3 w-3" aria-hidden="true" />
                    )}
                    {offDomain ? 'Outside policy' : 'Allowed'}
                  </span>
                </td>
                <td className="px-3 py-1.5">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-[11px] font-semibold',
                      row.account_ready ? 'text-good' : 'text-warn',
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {row.account_ready ? 'Active' : 'Suspended'}
                  </span>
                </td>
                <td className="px-3 py-1.5 text-right">
                  <TeamRowMenu
                    row={row}
                    open={openMenuId === row.id}
                    onOpenChange={(open) => onMenuChange(open ? row.id : null)}
                    onEdit={() => onSelect(row.id)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TeamRowMenu({
  row,
  open,
  onOpenChange,
  onEdit,
}: {
  row: AdminAccessRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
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
        aria-label={`Actions for ${accessIdentity(row)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <MoreHorizontalIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        role="menu"
        label={`Actions for ${accessIdentity(row)}`}
        className="w-52"
      >
        <button
          tabIndex={0}
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => select(onEdit)}
        >
          <UserCogIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Edit permissions
        </button>
        {row.email ? (
          <Link
            role="menuitem"
            to={auditActivityHref(row.email)}
            className={itemClass}
            onClick={() => onOpenChange(false)}
          >
            <ActivityIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" /> Activity
          </Link>
        ) : null}
      </Popover>
    </>
  );
}

export function AddTeammatePopover({
  model,
  open,
  onOpenChange,
  onRequestOpen,
}: {
  model: AccessModel;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestOpen: () => void;
}) {
  const { toast } = useToast();
  const [pending, setPending] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<AdminCandidate | null>(null);
  const inputId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);

  const grant = async (candidate: AdminCandidate) => {
    setPending(candidate.id);
    const res = await model.addAdmin(candidate.id, 'admin').finally(() => setPending(null));
    if (!res.ok) throw new Error(res.error ?? 'Could not grant access');
    setConfirmTarget(null);
    onOpenChange(false);
    toast(`${candidate.email || candidate.display_name} can now open the console`, 'good');
  };

  return (
    <>
      <button
        tabIndex={model.saving ? -1 : 0}
        ref={triggerRef}
        type="button"
        className={primaryBtnCls}
        disabled={model.saving}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onRequestOpen}
      >
        <UserPlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Add teammate
      </button>
      <Popover
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        label="Add a teammate"
        className="w-[min(28rem,calc(100vw-1rem))] p-3"
      >
        <div className="mb-2">
          <p className="text-sm font-semibold text-ink">Add a teammate</p>
          <p className="text-[11px] text-ink3">
            They must first sign in with an account on the configured staff domain. New admins start
            with no module grants.
          </p>
        </div>
        <label className={consoleChrome.metaLabel} htmlFor={inputId}>
          Search accounts
        </label>
        <span className="relative mt-1 block">
          <SearchIcon
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden="true"
          />
          <input
            id={inputId}
            data-popover-autofocus
            className={cn(inputCls, 'pl-8')}
            value={model.candidateQuery}
            onChange={(event) => model.setCandidateQuery(event.target.value)}
            placeholder="Search by email"
            autoComplete="off"
          />
        </span>
        {model.searching ? (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink3" role="status">
            <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" /> Searching…
          </p>
        ) : null}
        {model.searchError ? (
          <p role="alert" className="mt-2 text-[11px] text-bad">
            {model.searchError}
          </p>
        ) : null}
        {!model.searching &&
        model.candidateQuery.trim().length >= 2 &&
        model.candidates.length === 0 ? (
          <p className="mt-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2 text-[11px] text-ink3">
            No matching account without console access. Ask the teammate to sign in first.
          </p>
        ) : null}
        <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
          {model.candidates.map((candidate) => (
            <li
              key={candidate.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] px-2.5 py-1.5"
            >
              <span className="min-w-0 flex-[1_1_12rem]">
                <span className="block truncate text-xs font-semibold text-ink">
                  {candidate.email || candidate.display_name}
                </span>
                <span
                  className={cn(
                    'block text-[10px]',
                    candidate.eligible ? 'text-ink3' : 'text-warn',
                  )}
                >
                  {candidate.eligible
                    ? 'Eligible under the current domain policy'
                    : 'Outside the allowed domains'}
                </span>
              </span>
              <button
                tabIndex={!candidate.eligible || pending === candidate.id ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={!candidate.eligible || pending === candidate.id}
                aria-label={`Add ${candidate.email || candidate.display_name} as admin`}
                onClick={() => setConfirmTarget(candidate)}
              >
                {pending === candidate.id ? (
                  <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlusIcon className="h-3 w-3" aria-hidden="true" />
                )}{' '}
                Add as admin
              </button>
            </li>
          ))}
        </ul>
      </Popover>
      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        title="Grant console access?"
        description={
          confirmTarget
            ? `${confirmTarget.email || confirmTarget.display_name} will be able to open the admin console with no module grants. You can assign their scope next.`
            : ''
        }
        confirmLabel="Grant access"
        onConfirm={() => (confirmTarget ? grant(confirmTarget) : undefined)}
      />
    </>
  );
}
