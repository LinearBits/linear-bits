/**
 * What the reporter's browser was doing: the page context, the captured client
 * errors, and the viewport capture if one was attached.
 *
 * Diagnostic values are rendered through {@link diagnosticValue} rather than
 * interpolated, because a nested object interpolates as "[object Object]" — and
 * a context field that says that is indistinguishable from one the reporter's
 * browser genuinely could not fill in.
 */
import { useState } from 'react';
import { adminFeedbackScreenshotUrl } from '@linearbits/shared/feedback/adminFeedbackApi';
import { type AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { consoleChrome } from '@admin/shell/console';

function diagnosticValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return 'Unserializable diagnostic value';
  }
}

/**
 * The viewport capture the reporter attached, thumbnailed inside the page-context
 * card. The bytes are never in the list payload — `hasScreenshot` is the only
 * signal, and the image is fetched from the operator endpoint on cookie auth.
 *
 * A real `<button>` rather than a linked image: it gets Enter/Space for free, and
 * a failed load has to degrade to a sentence — a broken-image glyph in an ops
 * console reads as "this report has no capture", which is a different fact.
 */
function CaptureCard({ record }: { record: AdminFeedbackRecord }) {
  const [failed, setFailed] = useState(false);
  const url = adminFeedbackScreenshotUrl(record.id);

  return (
    <div className="space-y-1">
      <p className={consoleChrome.metaLabel}>Capture</p>
      {failed ? (
        <p className="text-[11px] text-bad">Capture could not be loaded</p>
      ) : (
        <button
          tabIndex={0}
          type="button"
          className="block w-full overflow-hidden rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] transition hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)]"
          title="Open the full-size capture in a new tab"
          onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
        >
          <img
            src={url}
            alt={`Screen capture attached to ${record.reference}`}
            loading="lazy"
            className="max-h-56 w-full object-contain"
            onError={() => setFailed(true)}
          />
        </button>
      )}
    </div>
  );
}

/**
 * The captured client errors. The server only checks that the context is an
 * object, so `errors` is whatever the reporter's browser (or a hand-made POST)
 * sent: anything but an array of objects is read defensively, never mapped
 * blind — a crash here took down the whole inbox while the report was open.
 */
function clientErrors(raw: unknown): { message: unknown; source: unknown }[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry: unknown) =>
    entry && typeof entry === 'object'
      ? {
          message: (entry as { message?: unknown }).message,
          source: (entry as { source?: unknown }).source,
        }
      : { message: entry, source: undefined },
  );
}

export function ContextPanel({ record }: { record: AdminFeedbackRecord }) {
  const diagnostics = record.context ?? {};
  const errors = clientErrors(diagnostics.errors);
  const rest = Object.entries(diagnostics).filter(
    ([key]) => key !== 'errors' || !Array.isArray(diagnostics.errors),
  );

  return (
    <div className="space-y-3 text-xs">
      <dl className="space-y-1">
        {[
          ['App', record.app],
          ['Route', record.route],
          ['Path', record.path],
          ['Title', record.pageTitle],
          ['Build', record.appVersion],
        ]
          .filter(([, value]) => Boolean(value))
          .map(([label, value]) => (
            <div key={label} className="flex flex-wrap gap-x-2 gap-y-0.5">
              <dt className="w-14 shrink-0 font-mono text-[10px] uppercase tracking-wider text-ink3">
                {label}
              </dt>
              <dd className="min-w-0 break-words text-ink2">{value}</dd>
            </div>
          ))}
      </dl>

      {/* Keyed by report: ContextPanel is re-rendered in place as the operator
          moves down the inbox, so an unkeyed card would carry one report's
          failed load onto the next one and never re-request the image. */}
      {record.hasScreenshot ? <CaptureCard key={record.id} record={record} /> : null}

      {rest.length > 0 ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>Environment</p>
          <dl className="space-y-1">
            {rest.map(([key, value]) => (
              <div key={key} className="flex flex-wrap gap-x-2 gap-y-0.5">
                <dt className="w-24 shrink-0 truncate font-mono text-[10px] text-ink3">{key}</dt>
                <dd className="min-w-0 break-words text-ink2">{diagnosticValue(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {errors.length > 0 ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>Client errors before the report</p>
          {errors.map((err, i) => (
            <p
              key={i}
              className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_5%,transparent)] px-2 py-1.5 font-mono text-[10px] leading-relaxed text-bad"
            >
              {err.message == null ? '' : diagnosticValue(err.message)}
              {err.source ? (
                <span className="block text-ink3">{diagnosticValue(err.source)}</span>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}

      {record.userAgent ? (
        <div>
          <p className={consoleChrome.metaLabel}>User agent</p>
          <p className="break-words font-mono text-[10px] text-ink3">{record.userAgent}</p>
        </div>
      ) : null}
    </div>
  );
}
