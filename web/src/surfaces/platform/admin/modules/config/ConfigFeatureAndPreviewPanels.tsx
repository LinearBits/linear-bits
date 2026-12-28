import {
  AlertTriangleIcon,
  ArrowRightIcon,
  Loader2Icon,
  RefreshCwIcon,
  SaveIcon,
} from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, dangerCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { Dialog } from '@admin/shell/overlays';
import {
  flagStoreHealth,
  hasOverride,
  overrideChangedAt,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import { countLabel } from '@/lib/utils/plural';
import { languageList, SOLUTION_LANGUAGES, type ConfigChange } from './configWorkbenchModel';
import { PendingChangesTable } from './ConfigWorkbenchPanels';

export function FlagsSummaryPanel({
  canViewFlags,
  flagSnapshot,
  flagsLoading,
  flagLoadError,
  onRetry,
}: {
  canViewFlags: boolean;
  flagSnapshot: AdminFeatureFlagSnapshot | null;
  flagsLoading: boolean;
  flagLoadError: string;
  onRetry: () => void;
}) {
  if (!canViewFlags) {
    return (
      <p className="text-xs text-ink3">The flag summary needs view access to Feature Flags.</p>
    );
  }
  const flags = flagSnapshot?.flags ?? [];
  const on = flags.filter((flag) => flag.effective).length;
  const overrides = flags.filter(hasOverride);
  const recent = [...overrides]
    .sort((a, b) => (overrideChangedAt(b) ?? '').localeCompare(overrideChangedAt(a) ?? ''))
    .slice(0, 3);
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-ink3">
        Read-only summary — flag changes live in Feature Flags.
      </p>
      {flagsLoading && !flagSnapshot ? <LoadingLine>Loading flag summary…</LoadingLine> : null}
      {flagLoadError ? (
        <div className="space-y-2">
          <p
            role="alert"
            className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-2.5 py-1.5 text-xs text-bad"
          >
            {flagLoadError}
          </p>
          <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
            <RefreshCwIcon className="h-3 w-3" aria-hidden="true" /> Retry flag summary
          </button>
        </div>
      ) : null}
      {flagSnapshot ? (
        <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3 text-xs text-ink3">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
            <div>
              <dt className={consoleChrome.metaLabel}>Effective on</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                {on}/{flags.length}
              </dd>
            </div>
            <div>
              <dt className={consoleChrome.metaLabel}>Stored overrides</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">{overrides.length}</dd>
            </div>
          </dl>
          {flagStoreHealth(flagSnapshot) === 'unavailable' ? (
            <p className="mt-2 text-warn">Flag storage is unavailable.</p>
          ) : null}
          {flagStoreHealth(flagSnapshot) === 'degraded' ? (
            <p className="mt-2 text-warn">
              Flag storage is degraded — these are last-known values and may be stale.
            </p>
          ) : null}
        </div>
      ) : null}
      {flagsLoading && flagSnapshot ? <LoadingLine>Refreshing flag summary…</LoadingLine> : null}
      {recent.length > 0 ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>Recently changed</p>
          <ul className="space-y-0.5 text-[11px] text-ink3">
            {recent.map((flag) => (
              <li key={flag.key}>
                <GuardedLink
                  to={`/admin/flags?${new URLSearchParams({ flag: flag.key })}`}
                  className="font-medium text-accent hover:underline"
                >
                  {flag.label}
                </GuardedLink>{' '}
                — {flag.enabled ? 'on' : 'off'}
                {flag.reason ? ` · “${flag.reason}”` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <GuardedLink to="/admin/flags" className={btnCls}>
        Open Feature Flags <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
      </GuardedLink>
    </div>
  );
}

export function SolutionLanguagesPanel({
  freeSolutionLanguages,
  saving,
  readOnly,
  canSave,
  onToggleLanguage,
  onSubmit,
}: {
  freeSolutionLanguages: string[];
  saving: boolean;
  readOnly: boolean;
  canSave: boolean;
  onToggleLanguage: (languageId: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      aria-label="Solution languages configuration"
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <fieldset className="space-y-2" disabled={saving || readOnly}>
        <legend className="text-[11px] text-ink3">
          Every viewer reads official solutions in these languages. The others are part of the Extra
          solutions feature, which Billing Catalog → Pro features assigns to plans.
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {[
            ...SOLUTION_LANGUAGES,
            // A language stored outside the built-in list stays visible
            // so it can still be taken off.
            ...freeSolutionLanguages
              .filter((id) => !SOLUTION_LANGUAGES.some((l) => l.id === id))
              .map((id) => ({ id, label: id })),
          ].map((lang) => {
            const checked = freeSolutionLanguages.includes(lang.id);
            const last = checked && freeSolutionLanguages.length === 1;
            return (
              <label
                key={lang.id}
                title={last ? 'Keep at least one free language.' : undefined}
                className={cn(
                  'inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                  checked
                    ? 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-ink'
                    : 'border-edge text-ink3',
                )}
              >
                <input
                  type="checkbox"
                  aria-label={`${lang.label} solutions are free`}
                  checked={checked}
                  disabled={saving || readOnly || last}
                  onChange={() => onToggleLanguage(lang.id)}
                />
                {lang.label}
              </label>
            );
          })}
        </div>
        <p className="text-[11px] text-ink3">
          Free: {languageList(freeSolutionLanguages)} · With Extra solutions:{' '}
          {languageList(
            SOLUTION_LANGUAGES.map((l) => l.id).filter((id) => !freeSolutionLanguages.includes(id)),
          )}
        </p>
      </fieldset>
      <button tabIndex={!canSave ? -1 : 0} type="submit" className="sr-only" disabled={!canSave}>
        Submit solution languages configuration
      </button>
    </form>
  );
}

export function JobsSettingsPanel({ readOnly }: { readOnly: boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-ink3">
        The Job Companion store links and the board's default view, sort and featured roles are
        edited in Jobs → Settings.
      </p>
      {readOnly ? (
        <p className="text-xs text-ink3">Jobs settings require Site Config manage access.</p>
      ) : (
        <GuardedLink to="/admin/jobs?tab=settings" className={btnCls}>
          Open Jobs settings <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
        </GuardedLink>
      )}
    </div>
  );
}

export function ConfigPreviewPanel({
  heroSlug,
  maintenanceEnabled,
  legalVersion,
  bannerEnabled,
  pendingChanges,
  slugValid,
  legalError,
  bannerError,
  dirty,
  saveNote,
}: {
  heroSlug: string;
  maintenanceEnabled: boolean;
  legalVersion: string;
  bannerEnabled: boolean;
  pendingChanges: ConfigChange[];
  slugValid: boolean;
  legalError: string | null;
  bannerError: string | null;
  dirty: boolean;
  saveNote: string;
}) {
  return (
    <div className="space-y-2 text-xs text-ink3">
      <p className={consoleChrome.metaLabel}>Draft config snapshot</p>
      <div className="space-y-0.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5">
        <p>
          Hero slug: <strong className="break-words text-ink">{heroSlug || '—'}</strong>
        </p>
        <p>
          Maintenance notice:{' '}
          <strong className="text-ink">{maintenanceEnabled ? 'on' : 'off'}</strong>
        </p>
        <p>
          Terms version: <strong className="break-words text-ink">{legalVersion || '—'}</strong>
        </p>
        <p>
          Announcement banner: <strong className="text-ink">{bannerEnabled ? 'on' : 'off'}</strong>
        </p>
      </div>
      <div className="space-y-1">
        <p className={consoleChrome.metaLabel}>Pending changes</p>
        {pendingChanges.length === 0 ? (
          <p>Nothing to publish — this editor matches the stored config.</p>
        ) : (
          <PendingChangesTable changes={pendingChanges} />
        )}
        {slugValid ? null : (
          <p className="text-warn">Hero slug is invalid — it stays out of the save.</p>
        )}
        {legalError ? (
          <p className="text-warn">Legal terms are invalid — they stay out of the save.</p>
        ) : null}
        {bannerError ? (
          <p className="text-warn">
            The announcement banner is invalid — it stays out of the save.
          </p>
        ) : null}
      </div>
      <p className="text-[11px]">
        Draft values. {dirty ? 'Save to publish.' : 'They match the published config.'}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <a className={btnCls} href={publicAppUrl()} target="_blank" rel="noreferrer">
          Open public app
        </a>
        {heroSlug ? (
          <a
            className={btnCls}
            href={`${publicAppUrl()}/pages/${heroSlug}`}
            target="_blank"
            rel="noreferrer"
          >
            Open hero page
          </a>
        ) : null}
      </div>
      {saveNote ? (
        <p role="status" aria-live="polite">
          {saveNote}
        </p>
      ) : null}
    </div>
  );
}

export function ConfigPublishDialog({
  open,
  saving,
  pendingChanges,
  saveNote,
  onClose,
  onPublish,
}: {
  open: boolean;
  saving: boolean;
  pendingChanges: ConfigChange[];
  saveNote: string;
  onClose: () => void;
  onPublish: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={saving ? () => undefined : onClose}
      icon={AlertTriangleIcon}
      title="Publish these config changes?"
      description={`${countLabel(pendingChanges.length, 'change')} take effect for users`}
      footer={
        <>
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className={dangerCls}
            disabled={saving}
            onClick={onPublish}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}
            Publish
          </button>
        </>
      }
    >
      <div className="overflow-x-auto rounded-lg border border-edge">
        <table className="w-full min-w-[22rem] border-collapse text-left text-xs">
          <caption className="sr-only">Configuration changes to publish</caption>
          <thead className="bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] text-ink3">
            <tr>
              <th scope="col" className="px-2 py-1.5 font-semibold">
                Setting
              </th>
              <th scope="col" className="px-2 py-1.5 font-semibold">
                Current
              </th>
              <th scope="col" className="px-2 py-1.5 font-semibold">
                New value
              </th>
            </tr>
          </thead>
          <tbody>
            {pendingChanges.map((change) => (
              <tr
                key={change.key}
                className="border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]"
              >
                <th scope="row" className="px-2 py-1.5 font-medium text-ink">
                  {change.label}
                </th>
                <td className="px-2 py-1.5 text-ink3">{change.from}</td>
                <td className="px-2 py-1.5 font-semibold text-ink">{change.to}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Beside the change list, not only in the Preview panel: Preview is a
          channel the operator can unplug, and it is not where they were
          looking when they pressed Publish. */}
      {saveNote && saveNote !== 'Saved' ? (
        <p role="alert" className="mt-2 text-xs text-bad">
          {saveNote}
        </p>
      ) : null}
    </Dialog>
  );
}
