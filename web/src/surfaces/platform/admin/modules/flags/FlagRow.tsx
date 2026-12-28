import { InfoIcon, RotateCcwIcon } from 'lucide-react';
import { overrideChangedAt } from '@admin/modules/flags/featureFlagsApi';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import {
  flagDerivedNote,
  flagInoperable,
  flagResetDraft,
  flagResetTitle,
  flagSwitchDraft,
  flagSwitchTitle,
  type FlagRow as FlagRowModel,
} from './flagRows';
import { FlagStateChips } from './FlagStateChips';
import type { FlagDraft } from './flagDrafts';

/** One flag as a card — the phone-width switchboard. */
export function FlagRow({
  row,
  lockReason,
  onDraft,
  onOpenDetail,
}: {
  row: FlagRowModel;
  /** Why every switch is locked right now (storage, permission, a publish), if it is. */
  lockReason: string | undefined;
  onDraft: (draft: FlagDraft | null) => void;
  onOpenDetail: () => void;
}) {
  const { entry, server } = row;
  const disabled = lockReason !== undefined;
  const changedAt = overrideChangedAt(server);
  const derivedNote = flagDerivedNote(row);

  return (
    <article
      aria-label={entry.label}
      className={cn(
        'rounded-xl border p-3',
        row.staged
          ? 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)]'
          : 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold text-ink">{entry.label}</p>
          <FlagStateChips row={row} />
        </div>
        <label className="inline-flex shrink-0 items-center pt-0.5">
          <span className="sr-only">{entry.label}</span>
          <input
            type="checkbox"
            role="switch"
            checked={row.desired}
            disabled={disabled || flagInoperable(row)}
            onChange={(event) => onDraft(flagSwitchDraft(row, event.target.checked))}
            title={flagSwitchTitle(row, lockReason)}
          />
        </label>
      </div>
      <p className="mt-1 line-clamp-2 text-[11px] text-ink3">{entry.description}</p>
      <p className="mt-0.5 break-words text-[10px] text-ink3">
        <code>{entry.key}</code> · {entry.app} · {entry.enforcement} · {entry.lifecycle} · fails{' '}
        {entry.failureMode}
      </p>
      {changedAt ? (
        <p className="text-[10px] text-ink3">
          Changed {formatDateTime(changedAt)}
          {server.reason ? ` — “${server.reason}”` : ''}
        </p>
      ) : null}
      {derivedNote ? <p className="text-[10px] text-ink3">{derivedNote}</p> : null}
      {row.state === 'blocked' ? (
        <p className="mt-1 text-[11px] text-warn">
          Turning this on has no effect until {row.blockedBy} is on.
        </p>
      ) : null}
      {row.state === 'build_blocked' ? (
        <p className="mt-1 text-[11px] text-ink3">
          Not compiled into this build — an override here stores a value and an audit row nothing
          reads.
        </p>
      ) : null}
      <div className="mt-2 flex gap-1.5">
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          onClick={onOpenDetail}
          aria-label={`Open ${entry.label} details`}
          title="Dependencies, impact, and change history"
        >
          <InfoIcon className="h-3 w-3" aria-hidden="true" /> Details
        </button>
        <button
          tabIndex={disabled || (!row.overridden && !row.staged) ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={disabled || (!row.overridden && !row.staged)}
          onClick={() => onDraft(flagResetDraft(row))}
          aria-label={`Reset ${entry.label} to default`}
          title={flagResetTitle(row)}
        >
          <RotateCcwIcon className="h-3 w-3" aria-hidden="true" /> Reset
        </button>
      </div>
    </article>
  );
}
