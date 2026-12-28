import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  InfoIcon,
  Loader2Icon,
  RefreshCwIcon,
  RotateCcwIcon,
  SaveIcon,
  XIcon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import {
  HERO_SLUG_KEY,
  SOLUTION_LANGUAGES_KEY,
  isBannerKey,
  isBrandKey,
  isLegalKey,
  isLimitKey,
  type AnnouncementBannerTone,
  type ConfigChange,
  type SaveConflict,
} from './configWorkbenchModel';

const BANNER_TONE_CLASS: Record<AnnouncementBannerTone, string> = {
  info: 'border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
  warning:
    'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  success:
    'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
};
const BANNER_TONE_ICON = {
  info: InfoIcon,
  warning: AlertTriangleIcon,
  success: CheckCircle2Icon,
} as const;

/** What the learner sees: one line, a tone glyph, an optional link and dismiss. */
export function AnnouncementBannerPreview({
  message,
  href,
  tone,
  dismissible,
  enabled,
}: {
  message: string;
  href: string;
  tone: AnnouncementBannerTone;
  dismissible: boolean;
  enabled: boolean;
}) {
  const Icon = BANNER_TONE_ICON[tone];
  return (
    <div className="space-y-1" data-testid="announcement-banner-preview">
      <p className={consoleChrome.metaLabel}>Learner banner {enabled ? '' : '(off)'}</p>
      <div
        role="status"
        aria-label="Announcement banner preview"
        className={cn(
          'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs',
          BANNER_TONE_CLASS[tone],
          !enabled && 'opacity-50',
        )}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 whitespace-pre-line break-words">
          {message.trim() || 'Your announcement appears here.'}
        </span>
        {href.trim() ? <span className="shrink-0 font-semibold underline">Learn more</span> : null}
        {dismissible ? <XIcon className="h-3.5 w-3.5 shrink-0" aria-label="Dismissible" /> : null}
      </div>
    </div>
  );
}

/**
 * Shown when a save was refused with 409. It sits outside the panel canvas so
 * an unplugged or collapsed panel cannot hide it, and it keeps the operator's
 * refused draft on screen through the reload, so nothing typed is lost.
 */
export function SaveConflictBanner({
  conflict,
  reloading,
  onReload,
  onReapply,
  onDismiss,
}: {
  conflict: SaveConflict;
  reloading: boolean;
  onReload: () => void;
  onReapply: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      aria-label="Site config save conflict"
      className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-xl space-y-2 rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-panel p-3 text-xs text-ink2 shadow-lg"
    >
      <p className="flex items-start gap-1.5 font-semibold text-warn">
        <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {conflict.reloaded
          ? 'The form now shows the latest stored config. Your refused draft is below.'
          : 'Someone saved site config after you loaded it. Nothing was saved.'}
      </p>
      <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2">
        <p className={consoleChrome.metaLabel}>Your draft</p>
        <ul className="mt-1 space-y-0.5 text-[11px]">
          {conflict.changes.map((change) => (
            <li key={change.key}>
              <span className="text-ink3">{change.label}:</span>{' '}
              <span className="break-words font-semibold text-ink">{change.to}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap justify-end gap-1.5">
        <button tabIndex={0} type="button" className={btnCls} onClick={onDismiss}>
          Dismiss
        </button>
        {conflict.reloaded ? (
          <button tabIndex={0} type="button" className={primaryBtnCls} onClick={onReapply}>
            <RotateCcwIcon className="h-3 w-3" aria-hidden="true" /> Re-apply my draft
          </button>
        ) : (
          <button
            tabIndex={reloading ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            onClick={onReload}
            disabled={reloading}
          >
            {reloading ? (
              <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCwIcon className="h-3 w-3" aria-hidden="true" />
            )}
            Reload latest
          </button>
        )}
      </div>
    </div>
  );
}

const CHANGE_SECTION: Readonly<Record<string, string>> = {
  'maintenance.enabled': 'Maintenance notice',
  'maintenance.message': 'Maintenance notice',
  [HERO_SLUG_KEY]: 'Layout',
  [SOLUTION_LANGUAGES_KEY]: 'Solution languages',
};

function changeSection(key: string): string {
  if (isLegalKey(key)) return 'Legal terms';
  if (isBannerKey(key)) return 'Announcement banner';
  if (isBrandKey(key)) return 'Brand & contact';
  if (isLimitKey(key)) return 'Operational limits';
  return CHANGE_SECTION[key] ?? 'Site config';
}

/**
 * The draft's pending changes, each one openable in the details sidebar where
 * long values (a banner message, a terms URL) read in full instead of clipped.
 */
export function PendingChangesTable({ changes }: { changes: readonly ConfigChange[] }) {
  const detail = useDetailRows({
    rows: changes,
    keyOf: (change) => change.key,
    build: (change) => ({
      icon: SaveIcon,
      title: change.label,
      subtitle: `Pending change · ${changeSection(change.key)}`,
      badges: <span className={cn(consoleChrome.badge, 'text-accent')}>publishes on Save</span>,
      body: (
        <>
          <AdminDetailSection
            title="Change"
            fields={[
              { label: 'Setting', value: change.label },
              { label: 'Key', value: <code className="break-all">{change.key}</code> },
              { label: 'Section', value: changeSection(change.key) },
            ]}
          />
          <AdminDetailSection
            title="Values"
            fields={[
              {
                label: 'Current (stored)',
                value: <span className="whitespace-pre-wrap text-ink3">{change.from}</span>,
                wide: true,
              },
              {
                label: 'Draft',
                value: <span className="whitespace-pre-wrap font-semibold">{change.to}</span>,
                wide: true,
              },
            ]}
          />
          {isLegalKey(change.key) || isBannerKey(change.key) ? (
            <p className="text-[11px] text-ink3">
              {changeSection(change.key)} saves as one section: every field in it is sent with this
              change.
            </p>
          ) : null}
        </>
      ),
    }),
  });
  return (
    <div className="overflow-x-auto rounded-lg border border-edge">
      <table className="w-full min-w-[22rem] border-collapse text-left text-[11px]">
        <caption className="sr-only">Pending configuration changes</caption>
        <thead className="bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] text-ink3">
          <tr>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              Setting
            </th>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              Current
            </th>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              Draft
            </th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change, index) => (
            <tr
              key={change.key}
              {...detail.rowProps(
                index,
                'border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]',
              )}
            >
              <th scope="row" className="px-2 py-1.5 font-medium text-ink2">
                {change.label}
              </th>
              <td className="max-w-[10rem] truncate px-2 py-1.5 text-ink3" title={change.from}>
                {change.from}
              </td>
              <td
                className="max-w-[10rem] truncate px-2 py-1.5 font-semibold text-ink"
                title={change.to}
              >
                {change.to}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
