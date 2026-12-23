import { useState } from 'react';
import { AlertTriangleIcon, CheckCircle2Icon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import type { ArticleContractReport } from './articleContractChecks';

export function ArticleContractBanner({ report }: { report: ArticleContractReport }) {
  const passedCount = report.checks.filter((c) => c.ok).length;
  const [pendingOnly, setPendingOnly] = useState(false);
  const pendingCount = report.checks.length - passedCount;
  const checks = pendingOnly ? report.checks.filter((check) => !check.ok) : report.checks;
  return (
    <section
      aria-label="Authoring contract checklist"
      className={`flex min-w-0 flex-col gap-3 border border-edge bg-panel p-3 sm:p-3.5 ${RADIUS_SHELL}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {report.passed ? (
            <CheckCircle2Icon size={16} className="text-good" aria-hidden="true" />
          ) : (
            <AlertTriangleIcon size={16} className="text-warn" aria-hidden="true" />
          )}
          <h2 className="text-sm font-semibold text-ink">
            AUTHORING.md Contract Checklist{' '}
            <span className="tabular-nums">
              ({passedCount}/{report.checks.length})
            </span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={pendingOnly}
            onClick={() => setPendingOnly((current) => !current)}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium pointer-coarse:min-h-11 ${pendingOnly ? 'border-accent bg-accentbg text-ink' : 'border-edge bg-panel text-ink2 hover:bg-panel2'}`}
          >
            Needs work{' '}
            <span className="rounded bg-panel2 px-1.5 tabular-nums text-ink">{pendingCount}</span>
          </button>
          <span
            className={`rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
              report.passed
                ? 'border-good/40 bg-goodbg text-good'
                : 'border-warn/40 bg-warnbg text-warn'
            }`}
          >
            {report.passed ? 'Contract Ready' : 'Draft in Progress'}
          </span>
        </div>
      </div>

      <progress
        className="h-1 w-full accent-accent"
        aria-label="Authoring checks passed"
        value={passedCount}
        max={report.checks.length || 1}
      />
      {pendingOnly && pendingCount === 0 ? (
        <Admonition
          type="success"
          layout="vertical"
          role="status"
          description="All authoring checks are complete."
        />
      ) : null}
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2">
        {checks.map((check) => (
          <li
            key={check.id}
            className={`min-w-0 space-y-1 rounded-md border p-2.5 text-xs ${
              check.ok ? 'border-edge bg-panel' : 'border-warn/40 bg-warnbg'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 font-semibold ${check.ok ? 'text-good' : 'text-warn'}`}
            >
              {check.ok ? (
                <CheckCircle2Icon size={13} className="shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangleIcon size={13} className="shrink-0" aria-hidden="true" />
              )}
              <span>{check.label}</span>
              <span className="sr-only">{check.ok ? '(met)' : '(not met yet)'}</span>
            </div>
            <p className="break-words text-xs leading-snug text-ink2">{check.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
