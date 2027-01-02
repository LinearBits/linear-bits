import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { ScanSearchIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { useMlGate } from '@/hooks/useMlInsight';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { analyzeCodeDetails } from '@/lib/codeanalysis';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import type { ApproachResult, CodeLangResult, ComplexityResult } from '@/platform/api/mlApi';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { approachLabel, canonicalLang, LANG_LABELS, useCodeInsight } from '@/hooks/codeInsight';
import { ToolbarPopover } from '@/components/shared/ToolbarPopover';

/** Below this the language guess is too soft to contradict the editor's setting. */
const LANG_MISMATCH_CONFIDENCE = 0.6;
const MAX_DISPLAY_FUNCTIONS = 6;
const MAX_DISPLAY_METHODS = 8;

function confidence(value: unknown): string | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`
    : null;
}

function formatRunMs(ms: number): string {
  if (ms < 1) return '<1ms';
  return `${Math.round(ms)}ms`;
}

function readLatestSnippetRunMs(
  itemId: string | undefined,
  lang: string,
  allowed: boolean,
): number | null {
  if (!allowed || !itemId?.trim() || !lang.trim()) return null;
  const key = STORAGE_KEYS.LESSON_RUN_HISTORY(itemId.trim(), `lesson-${lang.trim()}`);
  const entries = readStorageJson<Array<{ timeMs?: unknown }>>(key, []);
  const latest = Array.isArray(entries) ? entries[0] : undefined;
  return typeof latest?.timeMs === 'number' && Number.isFinite(latest.timeMs)
    ? latest.timeMs
    : null;
}

interface CodeInsightPanelProps {
  code: string;
  lang: string;
  /** Measured duration (ms) of the most recent run for this code/snippet, when available. */
  lastRunMs?: number | null | undefined;
  /** Jump to a 1-based line number (e.g. clicking a declared function in Run Studio). */
  onJump?: ((line: number) => void) | undefined;
  /** Close the host popover after a jump. */
  onClose?: (() => void) | undefined;
}

/**
 * Mounted only while the popover is open, and it reads the code once: an
 * analysis of what the learner asked about, not a meter-spending re-run on
 * every keystroke typed behind the panel.
 */
function CodeInsightPanel({ code, lang, lastRunMs, onJump, onClose }: CodeInsightPanelProps) {
  const [snapshot, setSnapshot] = useState(() => ({ code: code.trim(), lang, lastRunMs }));
  const stale = snapshot.code !== code.trim() || snapshot.lang !== lang;
  return (
    <>
      {stale ? (
        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 text-xs text-ink3">
          <span role="status">Code changed since analysis.</span>
          <button
            tabIndex={0}
            type="button"
            className="font-medium text-accent"
            onClick={() => setSnapshot({ code: code.trim(), lang, lastRunMs })}
          >
            Analyze current code
          </button>
        </div>
      ) : null}
      <CodeInsightDetails {...snapshot} onJump={stale ? undefined : onJump} onClose={onClose} />
    </>
  );
}

function CodeInsightDetails({
  code: snapshot,
  lang,
  lastRunMs,
  onJump,
  onClose,
}: CodeInsightPanelProps) {
  const [showFunctions, setShowFunctions] = useState(false);
  const [showMethods, setShowMethods] = useState(false);
  const { copied, copy } = useCopyFeedback();
  const [copyFailed, setCopyFailed] = useState(false);
  const editorLang = canonicalLang(lang);
  const { gate: mlGate } = useMlGate('tools');
  const mlEnabled = mlGate === 'open';
  // The same bodies the accepted-run line sends, so opening this right after a
  // pass reads that answer from the cache instead of asking again.
  const { approach, complexity, detected } = useCodeInsight(mlEnabled ? snapshot : '', lang);
  const staticDetails = useMemo(
    () => (snapshot ? analyzeCodeDetails(snapshot, lang) : null),
    [snapshot, lang],
  );

  if (!snapshot) {
    return <p className="tal-run__outline-empty">Write some code to analyze.</p>;
  }
  const states = [approach, complexity, detected];
  if (mlEnabled && states.some((state) => state.status === 'loading' || state.status === 'idle')) {
    return (
      <p className="tal-run__outline-empty" role="status">
        Analyzing…
      </p>
    );
  }
  const approachData: ApproachResult | null = approach.status === 'ready' ? approach.data : null;
  const complexityData: ComplexityResult | null =
    complexity.status === 'ready' ? complexity.data : null;
  const langData: CodeLangResult | null = detected.status === 'ready' ? detected.data : null;
  const hasMeasuredRun =
    typeof lastRunMs === 'number' && Number.isFinite(lastRunMs) && lastRunMs >= 0;

  if (
    !approachData &&
    !complexityData &&
    !langData &&
    (!staticDetails || staticDetails.empty) &&
    !hasMeasuredRun
  ) {
    return <p className="tal-run__outline-empty">Analysis is unavailable right now.</p>;
  }

  const detectedLang = langData ? canonicalLang(langData.lang) : '';
  const mismatch =
    Boolean(detectedLang && editorLang && LANG_LABELS[editorLang]) &&
    detectedLang !== editorLang &&
    detectedLang !== 'plaintext' &&
    (langData?.confidence ?? 0) >= LANG_MISMATCH_CONFIDENCE;
  const signals = Array.isArray(approachData?.signals)
    ? approachData.signals.filter((signal) => typeof signal === 'string').slice(0, 3)
    : [];

  const driverChips = staticDetails?.drivers.chips ?? [];

  const declaredFunctions = staticDetails?.declaredFunctions ?? [];
  const visibleFunctions = showFunctions
    ? declaredFunctions
    : declaredFunctions.slice(0, MAX_DISPLAY_FUNCTIONS);
  const extraFunctions = declaredFunctions.length - MAX_DISPLAY_FUNCTIONS;

  const calledMethods = staticDetails?.calledMethods ?? [];
  const visibleMethods = showMethods ? calledMethods : calledMethods.slice(0, MAX_DISPLAY_METHODS);
  const extraMethods = calledMethods.length - MAX_DISPLAY_METHODS;

  const structures = staticDetails?.structures ?? [];

  const resolvedTime =
    complexityData && typeof complexityData.time === 'string' && complexityData.time
      ? { label: complexityData.time, conf: confidence(complexityData.confidence) }
      : staticDetails?.timeComplexity.label
        ? { label: staticDetails.timeComplexity.label, conf: null }
        : null;

  const resolvedSpace =
    complexityData && typeof complexityData.space === 'string' && complexityData.space
      ? complexityData.space
      : (staticDetails?.spaceComplexity ?? null);

  const resolvedApproach =
    approachData && typeof approachData.approach === 'string' && approachData.approach
      ? { label: approachLabel(approachData.approach), conf: confidence(approachData.confidence) }
      : staticDetails && staticDetails.approach.kind !== 'unclassified'
        ? { label: staticDetails.approach.label, conf: null }
        : null;

  const copyReport = async () => {
    const report = [
      `Language: ${detectedLang ? (LANG_LABELS[detectedLang] ?? detectedLang) : (LANG_LABELS[editorLang] ?? lang)}`,
      resolvedApproach && `Approach: ${resolvedApproach.label}`,
      resolvedTime && `Estimated time: ${resolvedTime.label}`,
      resolvedSpace && `Estimated space: ${resolvedSpace}`,
      hasMeasuredRun && `Last run: ${formatRunMs(lastRunMs!)}`,
      driverChips.length && `Runtime drivers: ${driverChips.join(', ')}`,
      declaredFunctions.length &&
        `Functions: ${declaredFunctions.map((fn) => `${fn.name} (L${fn.line})`).join(', ')}`,
      calledMethods.length && `Methods: ${calledMethods.map((method) => method.label).join(', ')}`,
      structures.length && `Structures: ${structures.join(', ')}`,
    ]
      .filter(Boolean)
      .join('\n');
    setCopyFailed(!(await copy(report)));
  };

  return (
    <div className="tal-run__code-insight">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 px-2.5 py-2 text-[length:var(--fs-xs)]">
        {resolvedApproach ? (
          <>
            <dt className="text-ink3">Approach</dt>
            <dd className="min-w-0 text-ink">
              <strong>{resolvedApproach.label}</strong>
              {resolvedApproach.conf ? (
                <>
                  {' '}
                  <span className="text-ink3">{resolvedApproach.conf}</span>
                </>
              ) : null}
            </dd>
          </>
        ) : null}
        {resolvedTime ? (
          <>
            <dt className="text-ink3">Time</dt>
            <dd className="min-w-0 text-ink">
              <strong className="font-mono">{resolvedTime.label}</strong>
              {resolvedTime.conf ? (
                <>
                  {' '}
                  <span className="text-ink3">{resolvedTime.conf}</span>
                </>
              ) : null}
            </dd>
          </>
        ) : null}
        {resolvedSpace ? (
          <>
            <dt className="text-ink3">Space</dt>
            <dd className="min-w-0 font-mono text-ink">{resolvedSpace}</dd>
          </>
        ) : null}
        {hasMeasuredRun || driverChips.length > 0 ? (
          <>
            <dt className="text-ink3">Runtime</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-1 text-ink">
              {hasMeasuredRun ? (
                <span
                  className="inline-flex items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[0.68rem] font-semibold text-accent"
                  title="Measured end-to-end duration from the most recent run"
                >
                  {formatRunMs(lastRunMs!)}
                </span>
              ) : null}
              {driverChips.map((chip) => (
                <span
                  key={chip}
                  className="inline-flex items-center rounded border border-edge/70 bg-panel2 px-1.5 py-0.5 text-[0.65rem] text-ink2"
                >
                  {chip}
                </span>
              ))}
            </dd>
          </>
        ) : null}
        {visibleFunctions.length > 0 ? (
          <>
            <dt className="text-ink3">Functions</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-1 text-ink">
              {visibleFunctions.map((fn) => {
                const label = `${fn.detail ? `${fn.detail}.` : ''}${fn.name}()`;
                return onJump ? (
                  <button
                    tabIndex={0}
                    key={`${fn.name}-${fn.line}`}
                    type="button"
                    className="inline-flex items-center gap-1 rounded border border-edge/80 bg-panel2 px-1.5 py-0.5 font-mono text-[0.66rem] text-ink transition-colors hover:border-accent/50 hover:text-accent"
                    onClick={() => {
                      onJump(fn.line);
                      onClose?.();
                    }}
                  >
                    <span>{label}</span>
                    {fn.recursive ? (
                      <span className="text-accent" title="Recursive">
                        ↻
                      </span>
                    ) : null}
                    <span className="text-ink3">L{fn.line}</span>
                  </button>
                ) : (
                  <code
                    key={`${fn.name}-${fn.line}`}
                    className="inline-flex items-center gap-1 rounded border border-edge/70 bg-panel2 px-1.5 py-0.5 font-mono text-[0.66rem] text-ink"
                  >
                    <span>{label}</span>
                    {fn.recursive ? (
                      <span className="text-accent" title="Recursive">
                        ↻
                      </span>
                    ) : null}
                    <span className="text-ink3">L{fn.line}</span>
                  </code>
                );
              })}
              {extraFunctions > 0 ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="text-xs text-accent"
                  aria-expanded={showFunctions}
                  onClick={() => setShowFunctions(!showFunctions)}
                >
                  {showFunctions ? 'Show fewer functions' : `Show ${extraFunctions} more functions`}
                </button>
              ) : null}
            </dd>
          </>
        ) : null}
        {visibleMethods.length > 0 ? (
          <>
            <dt className="text-ink3">Methods</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-1 text-ink">
              {visibleMethods.map((method) => (
                <code
                  key={method.label}
                  className="inline-flex items-center rounded border border-edge/70 bg-panel2 px-1.5 py-0.5 font-mono text-[0.66rem] text-ink2"
                  title={
                    method.count > 1
                      ? `Called ${method.count} times (first at line ${method.line})`
                      : `Line ${method.line}`
                  }
                >
                  {method.label}
                </code>
              ))}
              {extraMethods > 0 ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="text-xs text-accent"
                  aria-expanded={showMethods}
                  onClick={() => setShowMethods(!showMethods)}
                >
                  {showMethods ? 'Show fewer methods' : `Show ${extraMethods} more methods`}
                </button>
              ) : null}
            </dd>
          </>
        ) : null}
        {structures.length > 0 ? (
          <>
            <dt className="text-ink3">Structures</dt>
            <dd className="min-w-0 text-ink2">{structures.join(' · ')}</dd>
          </>
        ) : null}
        {langData && detectedLang ? (
          <>
            <dt className="text-ink3">Language</dt>
            <dd className="min-w-0 text-ink">
              {LANG_LABELS[detectedLang] ?? langData.lang}{' '}
              <span className="text-ink3">{confidence(langData.confidence)}</span>
            </dd>
          </>
        ) : null}
      </dl>
      {staticDetails && !staticDetails.empty ? (
        <div
          data-testid="code-insight-bottleneck-check"
          className={cn(
            'mx-2.5 mb-2 rounded-md border px-2.5 py-1.5 text-xs',
            staticDetails.drivers.maxLoopDepth >= 2
              ? 'border-warn/35 bg-warnbg text-warn'
              : 'border-good/30 bg-goodbg text-good',
          )}
        >
          {staticDetails.drivers.maxLoopDepth >= 2
            ? `Bottleneck check: loop depth ${staticDetails.drivers.maxLoopDepth} — verify n ≤ 5,000 or ask if hash map / two pointers removes the inner loop.`
            : staticDetails.drivers.recursion
              ? `Recursion check: watch stack depth on skewed inputs (${resolvedSpace ?? 'O(h) stack'}).`
              : `Interview readiness: single-pass / log-linear structure${resolvedSpace ? ` · ${resolvedSpace} space` : ''}.`}
        </div>
      ) : null}
      {mismatch ? (
        <p className="tal-run__outline-empty">
          Looks like {LANG_LABELS[detectedLang] ?? detectedLang}, but the editor is set to{' '}
          {LANG_LABELS[editorLang]}.
        </p>
      ) : null}
      {signals.length > 0 ? (
        <p className="tal-run__outline-empty">Signals: {signals.join(' · ')}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 px-2.5 py-1 text-xs">
        <button
          tabIndex={0}
          type="button"
          className="font-medium text-accent"
          onClick={() => void copyReport()}
        >
          {copied ? 'Copied analysis' : 'Copy analysis'}
        </button>
        {copyFailed ? (
          <span role="alert" className="text-bad">
            Could not copy analysis.
          </span>
        ) : null}
      </div>
      <p className="tal-run__outline-empty flex items-center gap-1.5">
        {/* Only a model answer wears the mark; the static read alone is not ML. */}
        {approachData || complexityData || langData ? <MlBadge /> : null}
        Estimated from the code alone — not a test verdict.
      </p>
    </div>
  );
}

/**
 * "Analyze" for Run Studio and Scratch toolbars: approach, Big-O time/space,
 * runtime drivers & measured ms, declared functions, called methods, and
 * detected language. Hidden for guests or while the tools flag is off so a
 * button that cannot answer never sits on the bar.
 */
export function CodeInsightPopover({
  code,
  lang,
  lastRunMs,
  onJump,
}: {
  code: string;
  lang: string;
  lastRunMs?: number | null | undefined;
  onJump?: ((line: number) => void) | undefined;
}) {
  const { gate } = useMlGate('tools');
  if (gate !== 'open') return null;
  return (
    <ToolbarPopover
      icon={<ScanSearchIcon aria-hidden />}
      label="Analyze code"
      shortLabel="Analyze"
      title="Analyze · runtime, complexity, methods"
      wide
    >
      {(close) => (
        <CodeInsightPanel
          code={code}
          lang={lang}
          lastRunMs={lastRunMs}
          onJump={onJump}
          onClose={close}
        />
      )}
    </ToolbarPopover>
  );
}

/**
 * Compact "Analyze" button for Type-along code examples and lesson runnable
 * snippets. Sits in the footer dock beside "Edit & Run" and opens an upward
 * anchored popover with ML + static runtime and method analysis.
 */
export function SnippetAnalyzePopover({
  code,
  lang,
  itemId,
  className,
}: {
  code: string;
  lang: string;
  itemId?: string | undefined;
  className?: string | undefined;
}) {
  const [requested, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const codeInsights = useProCodeInsights();
  const { canSave: savePersonalization } = usePersonalizationAccess();
  const locked = !codeInsights.allowed;
  const open = requested && !locked;

  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (locked && requested) close();
  }, [locked, requested, close]);
  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    anchorRef: triggerRef,
    align: 'right',
    placement: 'above',
    panelWidth: 312,
    gap: 6,
  });

  useFocusTrap(open && pos !== null, panelRef, { restoreFocusRef: triggerRef });

  const lastRunMs = useMemo(
    () => (open ? readLatestSnippetRunMs(itemId, lang, savePersonalization) : null),
    [itemId, lang, open, savePersonalization],
  );

  const onTriggerClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (locked) {
        codeInsights.requestAccess();
        return;
      }
      setOpen((current) => !current);
    },
    [codeInsights, locked],
  );

  return (
    <>
      <Tooltip
        className="snippet-analyze-slot"
        label={
          locked
            ? `Code analysis is a ${codeInsights.planName} feature`
            : 'Analyze · runtime, complexity, methods'
        }
        side="top"
        disabled={open}
      >
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          className={cn(
            'snippet-analyze-trigger nodrag nowheel nopan',
            'pointer-events-auto z-20',
            'inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2',
            'border text-[0.68rem] font-semibold leading-none shadow-sm backdrop-blur-sm transition',
            'border-edge bg-panel/95 text-ink2 hover:-translate-y-px hover:border-accent/45 hover:text-ink',
            open && 'border-accent/60 bg-accent/10 text-accent',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            className,
          )}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onTriggerClick}
          aria-label={`Analyze code${locked ? PRO_LOCK_SR_SUFFIX : ''}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
        >
          <ProLockGlyph locked={locked}>
            <ScanSearchIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          </ProLockGlyph>
          <span>Analyze</span>
        </button>
      </Tooltip>
      {open && pos && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Analyze code"
              className="tal-run__popover-panel tal-run__popover-panel--wide fixed z-[200]"
              style={panelStyle}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <CodeInsightPanel code={code} lang={lang} lastRunMs={lastRunMs} onClose={close} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
