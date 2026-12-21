import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { copyToClipboard } from './copyToClipboard';
import { Btn } from './formControls';

export interface DiffFieldEntry {
  readonly path: string;
  readonly label?: string | undefined;
  readonly before: unknown;
  readonly after: unknown;
}

export function formatDiffValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return 'Not set';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.length === 0 ? 'Not set' : value.map((item) => formatDiffValue(item)).join(', ');
  }
  return JSON.stringify(value, null, 2) ?? 'Not set';
}

export interface AuditDiffLine {
  readonly kind: 'unchanged' | 'removed' | 'added';
  readonly text: string;
}

/** Above this many cells the LCS table is skipped for a positional fallback (keeps the UI responsive). */
const LCS_CELL_BUDGET = 4_000_000;

/**
 * Line diff for audit payloads. Uses a longest-common-subsequence alignment so an
 * inserted or deleted line does not mark every following line as changed; very
 * large inputs fall back to a positional comparison.
 */
export function computeSimpleLineDiff(before: string, after: string): AuditDiffLine[] {
  const left = before.split('\n');
  const right = after.split('\n');
  const n = left.length;
  const m = right.length;

  if (n * m > LCS_CELL_BUDGET) return positionalLineDiff(left, right);

  // lcs[i][j] = LCS length of left[i..] and right[j..], stored row-major.
  const width = m + 1;
  const lcs = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i * width + j] =
        left[i] === right[j]
          ? lcs[(i + 1) * width + j + 1]! + 1
          : Math.max(lcs[(i + 1) * width + j]!, lcs[i * width + j + 1]!);
    }
  }

  const out: AuditDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (left[i] === right[j]) {
      out.push({ kind: 'unchanged', text: left[i]! });
      i += 1;
      j += 1;
    } else if (lcs[(i + 1) * width + j]! >= lcs[i * width + j + 1]!) {
      out.push({ kind: 'removed', text: left[i]! });
      i += 1;
    } else {
      out.push({ kind: 'added', text: right[j]! });
      j += 1;
    }
  }
  for (; i < n; i += 1) out.push({ kind: 'removed', text: left[i]! });
  for (; j < m; j += 1) out.push({ kind: 'added', text: right[j]! });
  return out;
}

function positionalLineDiff(left: readonly string[], right: readonly string[]): AuditDiffLine[] {
  const maxLen = Math.max(left.length, right.length);
  const out: AuditDiffLine[] = [];
  for (let i = 0; i < maxLen; i += 1) {
    const l = left[i];
    const r = right[i];
    if (l === r) {
      if (l !== undefined) out.push({ kind: 'unchanged', text: l });
    } else {
      if (l !== undefined) out.push({ kind: 'removed', text: l });
      if (r !== undefined) out.push({ kind: 'added', text: r });
    }
  }
  return out;
}

export interface AuditDiffViewerProps {
  readonly title?: string | undefined;
  /** Structured config/record drift rows (`before` vs `after`). */
  readonly fields?: readonly DiffFieldEntry[] | undefined;
  /** Raw text mode when `fields` is omitted. */
  readonly original?: string | undefined;
  readonly modified?: string | undefined;
  readonly beforeLabel?: string | undefined;
  readonly afterLabel?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * AuditDiffViewer — dependency-free structured field-drift and unified line
 * diff viewer for audit logs, role changes, tax/policy updates, and config
 * revisions.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/DiffEditor.tsx` &
 * `apps/studio/components/interfaces/ConfigDrift/ConfigurationDriftPage.utils.ts`
 * (Apache-2.0).
 */
export function AuditDiffViewer({
  title = 'Changes',
  fields,
  original = '',
  modified = '',
  beforeLabel = 'Before',
  afterLabel = 'After',
  className,
}: AuditDiffViewerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const changedFields = fields
    ? fields.filter((f) => formatDiffValue(f.before) !== formatDiffValue(f.after))
    : [];
  const lineDiff = useMemo(
    () => (!fields ? computeSimpleLineDiff(original, modified) : []),
    [fields, original, modified],
  );

  const copyPayload = fields
    ? JSON.stringify(changedFields, null, 2)
    : `--- ${beforeLabel}\n+++ ${afterLabel}\n${lineDiff
        .map(
          (line) =>
            `${line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '} ${line.text}`,
        )
        .join('\n')}`;

  const handleCopy = () => {
    copyToClipboard(copyPayload, { onSuccess: () => setCopied(true) });
  };

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border-default bg-surface-200 px-3.5 py-2">
        <span className={cn(chromeText.xs, 'font-medium text-ink')}>
          {title}
          {fields && (
            <span className="ms-1.5 text-ink3 tabular-nums">({changedFields.length})</span>
          )}
        </span>
        <Btn
          type="button"
          size="xs"
          variant="quiet"
          onClick={handleCopy}
          icon={
            copied ? (
              <CheckIcon aria-hidden="true" className="size-3.5 text-good" />
            ) : (
              <CopyIcon aria-hidden="true" className="size-3.5" />
            )
          }
        >
          {copied ? 'Copied' : 'Copy diff'}
        </Btn>
        <span className="sr-only" role="status">
          {copied ? 'Diff copied to clipboard' : ''}
        </span>
      </div>

      {fields ? (
        changedFields.length === 0 ? (
          <p className={cn(chromeText.xs, 'px-3.5 py-4 text-ink3')}>
            No configuration drift detected.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start">
              <thead>
                <tr className="border-b border-border-default bg-surface-75">
                  <th
                    className={cn(
                      chromeText.tight,
                      'px-3.5 py-1.5 text-start font-medium text-ink3',
                    )}
                  >
                    Field
                  </th>
                  <th
                    className={cn(
                      chromeText.tight,
                      'px-3.5 py-1.5 text-start font-medium text-ink3',
                    )}
                  >
                    {beforeLabel}
                  </th>
                  <th
                    className={cn(
                      chromeText.tight,
                      'px-3.5 py-1.5 text-start font-medium text-ink3',
                    )}
                  >
                    {afterLabel}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default/70">
                {changedFields.map((entry) => (
                  <tr key={entry.path}>
                    <td className={cn(chromeText.xs, 'px-3.5 py-2 font-medium text-ink')}>
                      {entry.label ?? entry.path.split('.').at(-1) ?? entry.path}
                    </td>
                    <td className={cn(chromeText.xs, 'bg-badbg/25 px-3.5 py-2 font-mono text-bad')}>
                      {formatDiffValue(entry.before)}
                    </td>
                    <td
                      className={cn(chromeText.xs, 'bg-goodbg/25 px-3.5 py-2 font-mono text-good')}
                    >
                      {formatDiffValue(entry.after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div
          role="group"
          aria-label={`${beforeLabel} to ${afterLabel} line diff`}
          className="m-0 overflow-x-auto p-3 font-mono text-xs leading-relaxed"
        >
          {lineDiff.map((line, idx) => (
            <div
              key={idx}
              className={cn(
                'px-2 whitespace-pre-wrap',
                line.kind === 'removed' && 'bg-badbg/35 text-bad',
                line.kind === 'added' && 'bg-goodbg/35 text-good',
                line.kind === 'unchanged' && 'text-ink2',
              )}
            >
              <span aria-hidden="true" className="me-2 inline-block w-3 select-none opacity-70">
                {line.kind === 'removed' ? '-' : line.kind === 'added' ? '+' : ' '}
              </span>
              {line.kind !== 'unchanged' ? (
                <span className="sr-only">{line.kind === 'removed' ? 'Removed: ' : 'Added: '}</span>
              ) : null}
              {line.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
