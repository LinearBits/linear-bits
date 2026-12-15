import { useEffect, useMemo } from 'react';
import { Diff, Eye, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import type { Item } from '@/content/types';
import { useSolutionViewGate, type SolutionViewGate } from './useSolutionViewGate';
import { diffLines, MAX_DIFF_LINES } from './lineDiff';
import type { LineDiffResult } from './lineDiff';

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
  ...peek
}: Parameters<typeof ReferencePeekBody>[0] & {
  /** Set for a catalog problem: a signed-in learner's view is recorded first. */
  item?: Pick<Item, 'id' | 'pluginId'> | undefined;
}) {
  return item ? <GatedReferencePeek item={item} {...peek} /> : <ReferencePeekBody {...peek} />;
}

function GatedReferencePeek({
  item,
  ...peek
}: Parameters<typeof ReferencePeekBody>[0] & { item: Pick<Item, 'id' | 'pluginId'> }) {
  const gate = useSolutionViewGate(item);
  if (!gate.needsConsent) return <ReferencePeekBody {...peek} />;
  return <SolutionViewConsent gate={gate} title="Reference solution" onClose={peek.onClose} />;
}

/**
 * Stands in for any reveal of the reference (peek, inline ghost, type-along)
 * until a signed-in learner agrees to the view being recorded.
 */
export function SolutionViewConsent({
  gate,
  title,
  onClose,
}: {
  gate: SolutionViewGate;
  title: string;
  onClose: () => void;
}) {
  return (
    <aside className="tal-run__reference-peek" aria-label={title}>
      <div className="tal-run__reference-head">
        <span>{title}</span>
        <button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>
          <X className="h-3 w-3" aria-hidden />
        </button>
      </div>
      <p className="tal-run__reference-same">
        Seeing the reference marks your next passing run on this problem as assisted: it still
        completes the problem, but it does not count toward certifications.
      </p>
      {gate.failed ? (
        <p className="tal-run__reference-same" role="alert">
          The reference could not be opened. Try again.
        </p>
      ) : null}
      <button
        type="button"
        className="tal-run__reference-toggle"
        disabled={gate.recording}
        onClick={gate.accept}
      >
        {gate.recording ? 'Opening…' : 'Show reference'}
      </button>
    </aside>
  );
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
        <div className="tal-run__reference-tabs" role="tablist" aria-label="Solution source lens">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reference'}
            className={cn(activeTab === 'reference' && 'tal-run__reference-tab--active')}
            onClick={() => setTab('reference')}
          >
            <Eye className="h-3 w-3" aria-hidden />
            {alternativeMethodSelected ? 'Method' : 'Reference'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'diff'}
            className={cn(activeTab === 'diff' && 'tal-run__reference-tab--active')}
            onClick={() => setTab('diff')}
          >
            <Diff className="h-3 w-3" aria-hidden />
            Diff
          </button>
          {canCompare ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'compare'}
              className={cn(activeTab === 'compare' && 'tal-run__reference-tab--active')}
              onClick={() => setTab('compare')}
            >
              <Diff className="h-3 w-3" aria-hidden />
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
          type="button"
          aria-label={alternativeMethodSelected ? 'Close method source' : 'Close reference'}
          onClick={onClose}
        >
          <X className="h-3 w-3" aria-hidden />
        </button>
      </div>
      {activeTab !== 'reference' ? (
        <div className="tal-run__reference-options">
          <button
            type="button"
            aria-pressed={ignoreSpaces}
            title="A missing or extra space stays out of the diff"
            className="tal-run__reference-toggle"
            onClick={() => setIgnoreSpaces(!ignoreSpaces)}
          >
            Ignore spaces
          </button>
          <button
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
