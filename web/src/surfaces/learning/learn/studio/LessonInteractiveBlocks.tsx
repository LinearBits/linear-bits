import { useState } from 'react';
import { CheckIcon, CopyIcon, EyeIcon, EyeOffIcon, RotateCcwIcon } from 'lucide-react';
import type { LessonBlock } from '@/content/lessons/types';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { studioChrome } from '@/shell/studioChrome';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { renderLessonInline, tableToMarkdown } from './lessonInlineRender';

export function LessonSteps({ block }: { block: Extract<LessonBlock, { kind: 'steps' }> }) {
  const steps = block.steps ?? [];
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const interactive = steps.length >= 2;
  return (
    <div className="mb-4" data-testid="lesson-steps-block">
      {interactive ? (
        <div className="mb-2 flex items-center justify-between gap-2 text-xs text-ink3">
          <span>
            {activeStep !== null
              ? `Tracing step ${activeStep + 1} of ${steps.length}`
              : `${countLabel(steps.length, 'step')} — click a step to trace`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setActiveStep((current) => (current === null ? 0 : (current + 1) % steps.length))
              }
              className="rounded border border-edge bg-panel2 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
            >
              {activeStep === null ? 'Trace steps' : 'Next step'}
            </button>
            {activeStep !== null ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => setActiveStep(null)}
                aria-label="Reset step trace"
                className="inline-flex items-center gap-1 rounded border border-edge bg-panel2 px-1.5 py-0.5 text-[length:var(--fs-tight,11px)] text-ink3 transition-colors hover:border-accent hover:text-ink"
              >
                <RotateCcwIcon className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <ol className="space-y-2">
        {steps.map((s, i) => {
          const isCurrent = activeStep === i;
          const isDimmed = activeStep !== null && activeStep !== i;
          return (
            <li
              key={i}
              data-active-step={isCurrent ? 'true' : undefined}
              onClick={interactive ? () => setActiveStep(isCurrent ? null : i) : undefined}
              className={cn(
                'flex gap-3 rounded-lg px-2 py-1.5 transition-colors',
                interactive && 'cursor-pointer hover:bg-panel2/50',
                isCurrent && 'bg-accent/10 ring-1 ring-accent/40',
                isDimmed && 'opacity-55',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors',
                  isCurrent ? 'bg-accent text-accent-contrast' : 'bg-accent/10 text-accent',
                )}
              >
                {i + 1}
              </span>
              <span className="leading-relaxed text-ink2">
                {s.title && <span className="font-semibold text-ink">{s.title} — </span>}
                {renderLessonInline(s.caption)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function LessonKeyPoints({ block }: { block: Extract<LessonBlock, { kind: 'keyPoints' }> }) {
  const points = block.points ?? [];
  const [selfCheck, setSelfCheck] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());

  const toggleSelfCheck = () => {
    setSelfCheck((current) => !current);
    setRevealed(new Set());
  };

  const togglePoint = (index: number) => {
    setRevealed((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="mb-4 rounded-lg border border-edge bg-panel2 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className={cn(studioChrome.metaLabel)}>Key points</div>
        {points.length > 0 ? (
          <div className="flex items-center gap-2">
            {selfCheck ? (
              <span
                className="text-[length:var(--fs-tight,11px)] font-medium text-ink3"
                data-testid="keypoints-recall-count"
              >
                {revealed.size}/{points.length} recalled
              </span>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              aria-pressed={selfCheck}
              onClick={toggleSelfCheck}
              className="inline-flex items-center gap-1 rounded border border-edge bg-panel/70 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
            >
              {selfCheck ? (
                <>
                  <EyeIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Show all</span>
                </>
              ) : (
                <>
                  <EyeOffIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Self-check</span>
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>
      <ul className="ml-4 list-disc space-y-1 text-sm text-ink2 marker:text-accent">
        {points.map((p, i) => {
          const isMasked = selfCheck && !revealed.has(i);
          return (
            <li key={i}>
              {isMasked ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => togglePoint(i)}
                  className="rounded bg-panel px-2 py-0.5 text-left text-xs font-medium text-accent underline-offset-2 hover:underline"
                >
                  Reveal key point {i + 1}
                </button>
              ) : (
                <span
                  onClick={selfCheck ? () => togglePoint(i) : undefined}
                  className={cn(selfCheck && 'cursor-pointer')}
                >
                  {renderLessonInline(p)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function LessonTable({ block }: { block: Extract<LessonBlock, { kind: 'table' }> }) {
  const rows = block.rows;
  const { copied, copy } = useCopyFeedback();
  const [filterQuery, setFilterQuery] = useState('');
  if (!rows.length) return null;
  const head = block.withHeadings ? rows[0] : null;
  const body = block.withHeadings ? rows.slice(1) : rows;
  const query = filterQuery.trim().toLowerCase();
  const filteredBody = query
    ? body.filter((row) => row.some((cell) => cell.toLowerCase().includes(query)))
    : body;
  const showFilter = body.length >= 3;

  return (
    <div className="mb-5 overflow-x-auto rounded-xl border border-edge shadow-[inset_0_1px_0_color-mix(in_srgb,var(--border)_40%,transparent)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge/60 bg-panel2/40 px-3 py-1.5">
        {showFilter ? (
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter rows…"
            aria-label="Filter table rows"
            className="h-6 rounded border border-edge bg-panel px-2 text-xs text-ink placeholder:text-ink3 focus:border-accent focus:outline-none"
          />
        ) : (
          <span />
        )}
        <button
          tabIndex={0}
          type="button"
          onClick={() => void copy(tableToMarkdown(rows, block.withHeadings))}
          aria-label={copied ? 'Table copied' : 'Copy table as Markdown'}
          className="inline-flex items-center gap-1 rounded border border-edge bg-panel px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink3 transition-colors hover:border-accent hover:text-ink"
        >
          {copied ? (
            <CheckIcon className="h-3 w-3 text-good" aria-hidden="true" />
          ) : (
            <CopyIcon className="h-3 w-3" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied' : 'Copy table'}</span>
        </button>
      </div>
      <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
        {head ? (
          <thead>
            <tr className="border-b border-edge bg-panel2/80">
              {head.map((cell, i) => (
                <th
                  key={i}
                  className="px-3 py-2.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.08em] text-ink3"
                >
                  {renderLessonInline(cell)}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {filteredBody.map((row, ri) => (
            <tr
              key={ri}
              className={cn(
                'border-b border-edge/70 last:border-0',
                ri % 2 === 1 && 'bg-panel2/35',
              )}
            >
              {row.map((cell, ci) => (
                <td key={ci} className="px-3 py-2 align-top leading-relaxed text-ink2">
                  {renderLessonInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
