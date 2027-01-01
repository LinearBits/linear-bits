import { memo, useCallback, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { InfoIcon, MoreHorizontalIcon, RotateCcwIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import { overrideChangedAt } from './featureFlagsApi';
import type { FlagDraft } from './flagDrafts';
import {
  flagDerivedNote,
  flagInoperable,
  flagResetDraft,
  flagResetTitle,
  flagSwitchDraft,
  flagSwitchTitle,
  type FlagGroupSection,
  type FlagRow,
} from './flagRows';
import { FlagStateChips } from './FlagStateChips';

/** The wide-screen switchboard: one table, a row group per flag group. */
export function FlagSwitchboardTable({
  sections,
  lockReason,
  onDraft,
  onOpenDetail,
  openKey = null,
  onStageGroupOff,
}: {
  sections: readonly FlagGroupSection[];
  lockReason: string | undefined;
  onDraft: (row: FlagRow, draft: FlagDraft | null) => void;
  onOpenDetail: (row: FlagRow) => void;
  /** The flag whose detail sheet is open, highlighted in the table. */
  openKey?: string | null;
  onStageGroupOff: (rows: readonly FlagRow[]) => void;
}) {
  const disabled = lockReason !== undefined;
  return (
    <div className="overflow-x-auto rounded-xl border border-edge">
      <table className="w-full min-w-[34rem] border-collapse text-start text-xs">
        <caption className="sr-only">Feature flag switchboard</caption>
        <thead className="sticky top-0 z-10 bg-panel text-[12px] uppercase tracking-wider text-ink3">
          <tr className="border-b border-edge">
            <th scope="col" className="px-2.5 py-1.5 text-start font-semibold">
              Flag
            </th>
            <th scope="col" className="px-2.5 py-1.5 text-start font-semibold">
              Effective state
            </th>
            <th scope="col" className="hidden px-2.5 py-1.5 text-start font-semibold xl:table-cell">
              Source
            </th>
            <th
              scope="col"
              className="hidden px-2.5 py-1.5 text-start font-semibold 2xl:table-cell"
            >
              Last change
            </th>
            <th scope="col" className="sticky end-0 bg-panel px-2.5 py-1.5 text-end font-semibold">
              Controls
            </th>
          </tr>
        </thead>
        {sections.map((section) => (
          <tbody key={section.group}>
            <tr className="border-t border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_55%,transparent)]">
              <th scope="rowgroup" colSpan={5} className="px-2.5 py-1 text-start">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={consoleChrome.metaLabel}>{section.label}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-[12px] font-normal text-ink3">
                      {section.rows.length} shown
                    </span>
                    <button
                      tabIndex={disabled ? -1 : 0}
                      type="button"
                      className={cn(btnCls, 'text-[12px]')}
                      disabled={disabled}
                      onClick={() => onStageGroupOff(section.rows)}
                      title="Stage every eligible flag shown here as off"
                    >
                      Stage group off
                    </button>
                  </span>
                </div>
              </th>
            </tr>
            {section.rows.map((row) => (
              <SwitchboardRow
                key={row.key}
                row={row}
                lockReason={lockReason}
                open={openKey === row.key}
                onDraft={onDraft}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** Clicks on these keep their own behaviour instead of opening the flag. */
const ROW_CONTROLS = 'a,button,input,select,textarea,label,[role="menuitem"]';

const SwitchboardRow = memo(function SwitchboardRow({
  row,
  lockReason,
  open,
  onDraft,
  onOpenDetail,
}: {
  row: FlagRow;
  lockReason: string | undefined;
  open: boolean;
  onDraft: (row: FlagRow, draft: FlagDraft | null) => void;
  onOpenDetail: (row: FlagRow) => void;
}) {
  const changedAt = overrideChangedAt(row.server);
  const disabled = lockReason !== undefined;
  const derivedNote = flagDerivedNote(row);
  const handleOpenDetail = useCallback(() => onOpenDetail(row), [onOpenDetail, row]);
  const handleReset = useCallback(() => onDraft(row, flagResetDraft(row)), [onDraft, row]);
  // The whole row opens the flag's detail sheet; the switch and the actions
  // menu (whose popover portals out but still bubbles here) keep their clicks.
  const onRowClick = (event: MouseEvent<HTMLTableRowElement>) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    if (target !== event.currentTarget && target.closest(ROW_CONTROLS)) return;
    handleOpenDetail();
  };
  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    handleOpenDetail();
  };
  return (
    <tr
      aria-selected={row.staged}
      aria-current={open ? 'true' : undefined}
      tabIndex={0}
      onClick={onRowClick}
      onKeyDown={onRowKeyDown}
      className={cn(
        'cursor-pointer border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] align-top transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
        open
          ? 'bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
          : row.staged
            ? 'bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)]'
            : 'hover:bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]',
      )}
    >
      <th scope="row" className="min-w-[16rem] px-2.5 py-1.5 text-start font-normal">
        <p className="font-semibold text-ink">{row.entry.label}</p>
        <p className="line-clamp-2 text-[12px] text-ink3">{row.entry.description}</p>
        <p className="break-words text-[12px] text-ink3">
          <code>{row.entry.key}</code> · {row.entry.app} · {row.entry.enforcement} ·{' '}
          {row.entry.lifecycle} · fails {row.entry.failureMode}
        </p>
        {derivedNote ? <p className="text-[12px] text-ink3">{derivedNote}</p> : null}
      </th>
      <td className="min-w-[9rem] px-2.5 py-1.5">
        <FlagStateChips row={row} />
        {row.state === 'blocked' ? (
          <p className="mt-1 text-[12px] text-warn">No effect until {row.blockedBy} is on.</p>
        ) : null}
        {row.state === 'build_blocked' ? (
          <p className="mt-1 text-[12px] text-ink3">This build does not read the flag.</p>
        ) : null}
      </td>
      <td className="hidden min-w-[8rem] px-2.5 py-1.5 text-[12px] text-ink3 xl:table-cell">
        <span className="font-medium text-ink2">
          {row.overridden ? 'Stored override' : 'Shipped default'}
        </span>
        <span className="block">Version {row.server.version}</span>
      </td>
      <td className="hidden min-w-[11rem] px-2.5 py-1.5 text-[12px] text-ink3 2xl:table-cell">
        {changedAt ? formatDateTime(changedAt) : 'Never overridden'}
        {row.server.reason ? (
          <span className="block break-words">“{row.server.reason}”</span>
        ) : null}
      </td>
      {/* Opaque, not `bg-inherit`: the staged and hover tints are translucent,
          so the columns scrolled under this sticky cell showed through it. */}
      <td className="sticky end-0 bg-panel px-2.5 py-1">
        <div className="flex items-center justify-end gap-1.5">
          <label
            title={flagSwitchTitle(row, lockReason)}
            className={cn(
              'inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-ink3',
              (disabled || flagInoperable(row)) && 'cursor-not-allowed opacity-50',
            )}
          >
            <span aria-hidden="true" className="w-6 text-end">
              {row.desired ? 'On' : 'Off'}
            </span>
            <span className="sr-only">{row.entry.label}</span>
            <span className="relative inline-flex h-5 w-9 shrink-0 items-center">
              <input
                type="checkbox"
                role="switch"
                className="peer sr-only"
                aria-label={row.entry.label}
                checked={row.desired}
                disabled={disabled || flagInoperable(row)}
                title={flagSwitchTitle(row, lockReason)}
                onChange={(event) => onDraft(row, flagSwitchDraft(row, event.target.checked))}
              />
              <span
                aria-hidden="true"
                className="h-5 w-9 rounded-full border border-edge bg-panel2 transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute start-0.5 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4 rtl:peer-checked:-translate-x-4"
              />
            </span>
          </label>
          <FlagActionsMenu
            row={row}
            resetDisabled={disabled || (!row.overridden && !row.staged)}
            onOpenDetail={handleOpenDetail}
            onReset={handleReset}
          />
        </div>
      </td>
    </tr>
  );
});

const menuItemCls =
  'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs text-ink2 outline-none transition hover:bg-panel2 focus-visible:bg-panel2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

function FlagActionsMenu({
  row,
  resetDisabled,
  onOpenDetail,
  onReset,
}: {
  row: FlagRow;
  resetDisabled: boolean;
  onOpenDetail: () => void;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const select = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className={cn(btnCls, 'px-2')}
        aria-label={`Actions for ${row.entry.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontalIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open ? (
        <Popover
          open={open}
          onClose={() => setOpen(false)}
          anchorRef={triggerRef}
          role="menu"
          label={`Actions for ${row.entry.label}`}
          className="w-[min(17rem,calc(100vw-1rem))] p-1"
        >
          <button
            tabIndex={0}
            type="button"
            role="menuitem"
            className={menuItemCls}
            aria-label={`Open ${row.entry.label} details`}
            onClick={() => select(onOpenDetail)}
          >
            <InfoIcon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            <span>
              <span className="block font-semibold text-ink">View impact and dependencies</span>
              <span className="block text-[12px] text-ink3">Open the operational detail sheet</span>
            </span>
          </button>
          <button
            tabIndex={0}
            type="button"
            role="menuitem"
            className={menuItemCls}
            aria-disabled={resetDisabled}
            aria-label={`Reset ${row.entry.label} to default`}
            title={flagResetTitle(row)}
            onClick={() => {
              if (!resetDisabled) select(onReset);
            }}
          >
            <RotateCcwIcon className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
            <span>
              <span className="block font-semibold text-ink">Reset to shipped default</span>
              <span className="block text-[12px] text-ink3">Remove the stored override</span>
            </span>
          </button>
        </Popover>
      ) : null}
    </>
  );
}
