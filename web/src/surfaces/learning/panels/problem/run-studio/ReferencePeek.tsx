import { useEffect, useMemo } from 'react';
import { DiffIcon, EyeIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import type { Item } from '@/content/types';
import { SolutionViewConsent } from '@/surfaces/learning/learn/premium/SolutionViewConsent';
import { useSolutionViewGate, type SolutionViewGate } from './useSolutionViewGate';
import { diffLines, MAX_DIFF_LINES } from './lineDiff';
import type { LineDiffResult } from './lineDiff';

export { SolutionViewConsent };

export type ReferencePeekTab = 'reference' | 'diff' | 'compare';

function ignoredDiffNote(ignoreSpaces: boolean, ignoreNewlines: boolean): string {
  if (ignoreSpaces && ignoreNewlines) return ', ignoring spaces and newlines';
  if (ignoreSpaces) return ', ignoring spaces';
  if (ignoreNewlines) return ', ignoring newlines';
  return '';
}

function LineDiffList({ diff, label }: { diff: LineDiffResult; label: string }) {
  return (
    <ol className="tal-run__reference-diff ws-scroll" aria-label={label}>
      {diff.rows.map((row, index) => (
        <li key={index} data-mark={row.mark}>
          <span>{row.mark === 'added' ? '+' : row.mark === 'removed' ? '−' : ''}</span>
          <code>{row.text || ' '}</code>
        </li>
      ))}
    </ol>
  );
}

/**
 * Selected solution source with two lenses: read it verbatim, or diff it against
 * the current draft (− source lines you dropped, + draft lines you added). The
 * parent computes the diff so the editor's changed-line highlights share it.
 */
export function ReferencePeek({
  item,
  solutionView,
  ...peek
}: Parameters<typeof ReferencePeekBody>[0] & {
  /** Set for a catalog problem: a signed-in learner's view is recorded first. */
  item?: Pick<Item, 'id' | 'pluginId'> | undefined;
  /** Shared gate from enclosing studio state when already mounted. */
  solutionView?: SolutionViewGate | undefined;
}) {
  return item ? (
    <GatedReferencePeek item={item} solutionView={solutionView} {...peek} />
  ) : (
    <ReferencePeekBody {...peek} />
  );
}

function GatedReferencePeek({
  item: _item,
  solutionView,
  ...peek
}: Parameters<typeof ReferencePeekBody>[0] & {
  item: Pick<Item, 'id' | 'pluginId'>;
  solutionView?: SolutionViewGate | undefined;
}) {
  const localGate = useSolutionViewGate(null);
  const gate = solutionView ?? localGate;
  if (!gate.needsConsent) return <ReferencePeekBody {...peek} />;
  return <SolutionViewConsent gate={gate} title="Reference solution" onClose={peek.onClose} />;
}

function ReferencePeekBody({
  reference,
  methodLabel,
  alternativeMethodSelected,
  primaryMethodSource,
  lang,
  tab,
  setTab,
  diff,
  ignoreSpaces,
  setIgnoreSpaces,
  ignoreNewlines,
  setIgnoreNewlines,
  onClose,
}: {
  reference: string;
  methodLabel: string;
  alternativeMethodSelected: boolean;
  primaryMethodSource: string | null;
  lang: string;
  tab: ReferencePeekTab;
  setTab: (tab: ReferencePeekTab) => void;
  diff: LineDiffResult | null;
  /** On by default: a missing or extra space is not a diff. */
  ignoreSpaces: boolean;
  setIgnoreSpaces: (ignoreSpaces: boolean) => void;
  /** On by default: a missing or extra line break is not a diff. */
  ignoreNewlines: boolean;
  setIgnoreNewlines: (ignoreNewlines: boolean) => void;
  onClose: () => void;
}) {
  const canCompare = alternativeMethodSelected && Boolean(primaryMethodSource?.trim());
  const activeTab = tab === 'compare' && !canCompare ? 'reference' : tab;
  useEffect(() => {
    if (tab === 'compare' && !canCompare) setTab('reference');
  }, [canCompare, setTab, tab]);
  const comparison = useMemo(() => {
    if (activeTab !== 'compare' || !primaryMethodSource) return null;
    if (
      reference.split('\n').length > MAX_DIFF_LINES ||
      primaryMethodSource.split('\n').length > MAX_DIFF_LINES
    )
      return 'too-long' as const;
    return diffLines(reference, primaryMethodSource, { ignoreSpaces, ignoreNewlines });
  }, [activeTab, ignoreNewlines, ignoreSpaces, primaryMethodSource, reference]);
  const shownDiff =
    activeTab === 'compare' && comparison !== 'too-long'
      ? comparison
      : activeTab === 'diff'
        ? diff
        : null;

  return (
    <aside
      className="tal-run__reference-peek"
      aria-label={
        alternativeMethodSelected ? `${methodLabel} solution source` : 'Reference solution'
      }
    >
      <div className="tal-run__reference-head">
        <div
          className="tal-run__reference-tabs"
          role="tablist"
          aria-label="Solution source lens"
          onKeyDown={(event) => {
            const order: readonly ReferencePeekTab[] = canCompare
              ? ['reference', 'diff', 'compare']
              : ['reference', 'diff'];
            const idx = order.indexOf(activeTab);
            if (idx < 0) return;
            let next: ReferencePeekTab | null = null;
            if (event.key === 'ArrowRight') next = order[(idx + 1) % order.length] ?? null;
            else if (event.key === 'ArrowLeft')
              next = order[(idx - 1 + order.length) % order.length] ?? null;
            else if (event.key === 'Home') next = order[0] ?? null;
            else if (event.key === 'End') next = order[order.length - 1] ?? null;
            if (!next) return;
            event.preventDefault();
            setTab(next);
            const nextBtn = event.currentTarget.querySelector<HTMLButtonElement>(
              `[data-ref-tab="${next}"]`,
            );
            nextBtn?.focus();
          }}
        >
          <button
            type="button"
            role="tab"
            data-ref-tab="reference"
            id="run-ref-tab-reference"
            aria-controls="run-ref-panel"
            aria-selected={activeTab === 'reference'}
            tabIndex={activeTab === 'reference' ? 0 : -1}
            className={cn(activeTab === 'reference' && 'tal-run__reference-tab--active')}
            onClick={() => setTab('reference')}
          >
            <EyeIcon className="h-3 w-3" aria-hidden />
            {alternativeMethodSelected ? 'Method' : 'Reference'}
          </button>
          <button
            type="button"
            role="tab"
            data-ref-tab="diff"
            id="run-ref-tab-diff"
            aria-controls="run-ref-panel"
            aria-selected={activeTab === 'diff'}
            tabIndex={activeTab === 'diff' ? 0 : -1}
            className={cn(activeTab === 'diff' && 'tal-run__reference-tab--active')}
            onClick={() => setTab('diff')}
          >
            <DiffIcon className="h-3 w-3" aria-hidden />
            Diff
          </button>
          {canCompare ? (
            <button
              type="button"
              role="tab"
              data-ref-tab="compare"
              id="run-ref-tab-compare"
              aria-controls="run-ref-panel"
              aria-selected={activeTab === 'compare'}
              tabIndex={activeTab === 'compare' ? 0 : -1}
              className={cn(activeTab === 'compare' && 'tal-run__reference-tab--active')}
              onClick={() => setTab('compare')}
            >
              <DiffIcon className="h-3 w-3" aria-hidden />
              Compare
            </button>
          ) : null}
        </div>
        {shownDiff ? (
          <span className="tal-run__reference-counts" aria-label="Diff summary">
            <em data-kind="added">+{shownDiff.addedLines}</em>
            <em data-kind="removed">−{shownDiff.removedLines}</em>
          </span>
        ) : null}
        {/* No Tooltip wrapper: `.tal-run__reference-head > button` styling requires
            the button as a direct child. */}
        <button
          tabIndex={0}
          type="button"
          aria-label={alternativeMethodSelected ? 'Close method source' : 'Close reference'}
          onClick={onClose}
        >
          <XIcon className="h-3 w-3" aria-hidden />
        </button>
      </div>
      {activeTab !== 'reference' ? (
        <div className="tal-run__reference-options">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={ignoreSpaces}
            title="A missing or extra space stays out of the diff"
            className="tal-run__reference-toggle"
            onClick={() => setIgnoreSpaces(!ignoreSpaces)}
          >
            Ignore spaces
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-pressed={ignoreNewlines}
            title="A missing or extra line break stays out of the diff"
            className="tal-run__reference-toggle"
            onClick={() => setIgnoreNewlines(!ignoreNewlines)}
          >
            Ignore newlines
          </button>
        </div>
      ) : null}
      {activeTab === 'compare' ? (
        comparison === 'too-long' ? (
          <p className="tal-run__reference-same">
            Line comparison is available for methods up to {MAX_DIFF_LINES} lines.
          </p>
        ) : comparison?.identical ? (
          <p className="tal-run__reference-same">
            {methodLabel} matches the reference method line for line
            {ignoredDiffNote(ignoreSpaces, ignoreNewlines)}.
          </p>
        ) : comparison ? (
          <>
            <p className="tal-run__reference-same">
              Added lines are from {methodLabel}; removed lines are from the reference method.
            </p>
            <LineDiffList
              diff={comparison}
              label={`Line diff between ${methodLabel} and reference method`}
            />
          </>
        ) : null
      ) : activeTab === 'reference' || !diff ? (
        <HighlightedCode
          code={reference}
          lang={lang}
          gutter
          className="ws-scroll tal-run__reference-code overflow-auto font-mono"
        />
      ) : diff.identical ? (
        <p className="tal-run__reference-same">
          Your draft matches the {alternativeMethodSelected ? 'selected method' : 'reference'} line
          for line{ignoredDiffNote(ignoreSpaces, ignoreNewlines)}.
        </p>
      ) : (
        <LineDiffList
          diff={diff}
          label={`Line diff against ${alternativeMethodSelected ? methodLabel : 'reference'}`}
        />
      )}
    </aside>
  );
}
