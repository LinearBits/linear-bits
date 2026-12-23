import { HistoryIcon } from 'lucide-react';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import type { AdminExtensionsSnapshot } from './extensionsAdminApi';

type Flag = AdminExtensionsSnapshot['flags'][number];

interface Props {
  readonly flags: readonly Flag[];
  readonly loading: boolean;
  readonly filtered: boolean;
  readonly selected: string;
  readonly storeAvailable: boolean;
  readonly savingKey: string | null;
  readonly onClearSelection: () => void;
  readonly onToggle: (flag: Flag) => void;
  readonly onReset: (flag: Flag) => void;
}

export function ExtensionFlagsSection({
  flags,
  loading,
  filtered,
  selected,
  storeAvailable,
  savingKey,
  onClearSelection,
  onToggle,
  onReset,
}: Props) {
  return (
    <section className="space-y-3" aria-label="Extension feature flags">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Module Feature Flags ({flags.length})</h2>
        <div className="flex flex-wrap gap-2">
          {selected && (
            <button tabIndex={0} type="button" className={btnCls} onClick={onClearSelection}>
              All flags
            </button>
          )}
          <GuardedLink to="/admin/audit?resource=extension_flags" className={btnCls}>
            <HistoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Audit history
          </GuardedLink>
        </div>
      </div>
      {loading && !flags.length ? (
        <p role="status" className="text-xs text-ink3">
          Loading module flags…
        </p>
      ) : flags.length === 0 ? (
        <p
          role="status"
          className="rounded-xl border border-dashed border-edge p-4 text-xs text-ink3"
        >
          {filtered
            ? 'No module flags match.'
            : 'No registered ext_* feature flags on the backend.'}
        </p>
      ) : (
        <div className="space-y-2">
          {flags.map((flag) => (
            <div
              key={flag.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge bg-panel p-4"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink">{flag.label}</span>
                  <code className="break-all rounded bg-bg px-1.5 py-0.5 font-mono text-[11px] text-ink3">
                    {flag.key}
                  </code>
                  <span className="rounded-full border border-edge bg-bg px-2 py-0.5 text-[10px] font-medium text-ink3">
                    {flag.overridden ? `Overridden · v${flag.version}` : 'Shipped default'}
                  </span>
                </div>
                <p className="text-xs text-ink3">{flag.description}</p>
              </div>
              <div className="flex items-center gap-2">
                {flag.overridden && (
                  <button
                    tabIndex={0}
                    type="button"
                    disabled={savingKey !== null || loading || !storeAvailable}
                    onClick={() => onReset(flag)}
                    className={btnCls}
                  >
                    Reset default
                  </button>
                )}
                <button
                  tabIndex={0}
                  type="button"
                  role="switch"
                  aria-checked={flag.effective}
                  aria-label={`Toggle ${flag.label}`}
                  disabled={savingKey !== null || loading || !storeAvailable}
                  onClick={() => onToggle(flag)}
                  className={btnCls}
                >
                  {savingKey === flag.key ? 'Saving…' : flag.effective ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
