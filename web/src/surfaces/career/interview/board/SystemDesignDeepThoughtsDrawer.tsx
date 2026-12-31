import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '@/platform/clipboard';
import { useTransientValue } from '@/hooks/useTransientValue';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { CopyIcon, FileCode2Icon, SparklesIcon, XIcon } from 'lucide-react';
import type {
  SystemCanvasVersionSnapshot,
  SystemDesignElement,
} from '@/lib/session/systemDesignElement';
import { CapacityEstimatorPanel, type PinnedCapacityCardSpec } from './CapacityEstimatorPanel';
import { getSystemDesignTemplate, type SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import { analyzeSystemArchitecture } from './systemDesignArchitectureEngine';
import {
  canvasMatchesTemplate,
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
  synthesizeDeepThoughtsForCanvas,
} from './systemDesignExport';

/**
 * A panel beside the canvas (not modal): focus moves into it when it opens,
 * Esc closes it, and focus goes back to what opened it.
 */
export function useNonModalPanel(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      if (!active || active === document.body || node?.contains(active))
        opener?.focus({ preventScroll: true });
    };
  }, []);
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return { ref, onKeyDown };
}

/* =========================================================================
   5. Staff+ Deep Thoughts Architecture Dossier Drawer
   ========================================================================= */

interface ExportCopyResult {
  kind: 'mermaid' | 'markdown';
  ok: boolean;
}

interface SystemDeepThoughtsDrawerProps {
  elements: readonly SystemDesignElement[];
  /** Canvas strokes: the exports read drawn connections from them. */
  strokes?: readonly string[] | undefined;
  activeTemplateId?: string | null | undefined;
  activeTemplateVersion?: SystemDesignTemplateVersionId | undefined;
  savedVersions?: readonly SystemCanvasVersionSnapshot[] | undefined;
  readOnly?: boolean | undefined;
  onSelectTemplateVersion?: ((versionId: SystemDesignTemplateVersionId) => void) | undefined;
  /** elementIds: the linted nodes when the failure mode came from a lint finding. */
  onInjectFault?: ((componentLabel: string, elementIds?: readonly string[]) => void) | undefined;
  /** Pins a computed Back-of-the-Envelope capacity card onto the whiteboard canvas (#17). */
  onPinCapacityCard?: ((card: PinnedCapacityCardSpec) => void) | undefined;
  onClose: () => void;
}

export const SystemDeepThoughtsDrawer: React.FC<SystemDeepThoughtsDrawerProps> = ({
  elements,
  strokes,
  activeTemplateId,
  activeTemplateVersion = 'v3',
  savedVersions = [],
  readOnly = false,
  onSelectTemplateVersion,
  onInjectFault,
  onPinCapacityCard,
  onClose,
}) => {
  const [chosenTab, setTab] = useState<
    'math' | 'estimator' | 'cap' | 'failures' | 'probes' | 'versions'
  >('math');
  const [revealedProbes, setRevealedProbes] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [copiedOut, showCopiedOut] = useTransientValue<ExportCopyResult | null>(null);
  const panel = useNonModalPanel(onClose);
  // Interviewer probes carry model answers and a template's dossier is its
  // answer key: in a room only the host gets them, a guest reads their canvas.
  const collab = useCanvasCollabOptional();
  const interviewer = !collab?.isCollaborating || collab.isHost;
  // Losing the host seat removes the probes tab, even while it is open.
  const tab = chosenTab === 'probes' && !interviewer ? 'math' : chosenTab;

  const activeTemplate = useMemo(
    () => (interviewer && activeTemplateId ? getSystemDesignTemplate(activeTemplateId) : undefined),
    [interviewer, activeTemplateId],
  );
  // Once the diagram grows away from the template, the dossier describes the canvas.
  const dossierTemplate =
    activeTemplate && canvasMatchesTemplate(elements, activeTemplate, activeTemplateVersion)
      ? activeTemplate
      : undefined;
  const deep = useMemo(
    () => synthesizeDeepThoughtsForCanvas(elements, dossierTemplate, activeTemplateVersion),
    [elements, dossierTemplate, activeTemplateVersion],
  );
  const telemetry = useMemo(() => analyzeSystemArchitecture(elements), [elements]);

  const toggleProbe = (idx: number) => {
    setRevealedProbes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleCopyExport = (kind: 'mermaid' | 'markdown') => {
    const content =
      kind === 'mermaid'
        ? exportSystemArchitectureMermaid(elements, dossierTemplate?.name, strokes)
        : exportSystemArchitectureMarkdown(
            elements,
            activeTemplate,
            activeTemplateVersion,
            strokes,
          );
    void copyText(content).then((ok) => {
      showCopiedOut({ kind, ok }, 1600);
    });
  };
  const copyLabel = (kind: 'mermaid' | 'markdown', done: string, idle: string) =>
    copiedOut?.kind !== kind ? idle : copiedOut.ok ? done : 'Copy failed';

  return (
    <div
      ref={panel.ref}
      tabIndex={-1}
      onKeyDown={panel.onKeyDown}
      className="idea-sketch__deep-drawer nodrag"
      data-testid="sketch-deep-thoughts-drawer"
      role="dialog"
      aria-modal="false"
      aria-label="Staff+ Deep Thoughts Architecture Dossier"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__deep-header">
        <div className="idea-sketch__deep-title-row">
          <SparklesIcon size={13} className="idea-sketch__deep-icon" />
          <div>
            <div className="idea-sketch__deep-title">
              {dossierTemplate
                ? `${dossierTemplate.name} — Deep Thoughts`
                : 'Architecture Deep Thoughts'}
            </div>
            <div className="idea-sketch__deep-subtitle">
              {dossierTemplate
                ? dossierTemplate.keyMetrics
                : `${telemetry.totalNodes} nodes • ${telemetry.estimatedPeakQps} • ${telemetry.availabilityTier} SLA`}
            </div>
          </div>
        </div>
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__node-note-close"
          data-testid="sketch-deep-thoughts-close"
          onClick={onClose}
          aria-label="Close Deep Thoughts"
        >
          <XIcon size={13} />
        </button>
      </div>

      {/* Dossier Navigation Tabs */}
      <div
        className="idea-sketch__deep-tabs"
        role="tablist"
        aria-label="Design dossier sections"
        onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
      >
        {(
          [
            { id: 'math', label: 'Capacity Math' },
            { id: 'estimator', label: 'Estimator' },
            { id: 'cap', label: `CAP (${deep.capTheorem.classification})` },
            { id: 'failures', label: `Failures (${deep.failureModes.length})` },
            { id: 'probes', label: `Staff+ Probes (${deep.interviewerProbes.length})` },
            { id: 'versions', label: 'Versions & RFC' },
          ] as const
        )
          .filter((item) => interviewer || item.id !== 'probes')
          .map((item) => (
            <button
              tabIndex={tab === item.id ? 0 : -1}
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              data-testid={`sketch-deep-tab-${item.id}`}
              className={`idea-sketch__deep-tab${tab === item.id ? ' is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
      </div>

      {/* Tab Content */}
      <div className="idea-sketch__deep-body">
        {tab === 'math' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-math">
            <div className="idea-sketch__deep-kpis">
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Peak Throughput</span>
                <span className="idea-sketch__deep-kpi-val">{telemetry.estimatedPeakQps}</span>
              </div>
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Critical P99</span>
                <span className="idea-sketch__deep-kpi-val">~{telemetry.estimatedP99Ms}ms</span>
              </div>
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Availability</span>
                <span className="idea-sketch__deep-kpi-val">{telemetry.availabilityTier}</span>
              </div>
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Cloud Est.</span>
                <span className="idea-sketch__deep-kpi-val">
                  ${telemetry.estimatedMonthlyCostUsd.toLocaleString()}/mo
                </span>
              </div>
            </div>
            {deep.capacityMath.map((row, idx) => (
              <div key={idx} className="idea-sketch__deep-card">
                <div className="idea-sketch__deep-card-head">{row.metric}</div>
                <div className="idea-sketch__deep-formula">{row.formula}</div>
                <div className="idea-sketch__deep-result">→ {row.result}</div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'estimator' ? (
          <CapacityEstimatorPanel readOnly={readOnly} onPinCapacityCard={onPinCapacityCard} />
        ) : null}

        {tab === 'cap' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-cap">
            <div className="idea-sketch__deep-card idea-sketch__deep-card--accent">
              <div className="idea-sketch__deep-card-head">
                Consistency & Partition Model: {deep.capTheorem.classification}
              </div>
              <p className="idea-sketch__deep-p">{deep.capTheorem.explanation}</p>
            </div>
            <div className="idea-sketch__deep-subhead">Staff+ Principal Engineering Insights</div>
            <ul className="idea-sketch__deep-list">
              {deep.staffInsights.map((insight, idx) => (
                <li key={idx}>{insight}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {tab === 'failures' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-failures">
            {deep.failureModes.map((fm, idx) => (
              <div key={idx} className="idea-sketch__deep-card">
                <div className="idea-sketch__deep-card-head">
                  <span>⚠️ {fm.component}</span>
                  {!readOnly && onInjectFault ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="idea-sketch__studio-ver-btn"
                      data-testid={`sketch-inject-fault-${idx}`}
                      onClick={() =>
                        onInjectFault(
                          fm.component,
                          telemetry.findings.find((f) => f.title === fm.component)?.elementIds,
                        )
                      }
                      title="Simulate this failure mode on the canvas"
                    >
                      Simulate Fault
                    </button>
                  ) : null}
                </div>
                <div className="idea-sketch__deep-failure-line">
                  <strong>Failure Mode:</strong> {fm.failure}
                </div>
                <div className="idea-sketch__deep-mitigation-line">
                  <strong>Mitigation:</strong> {fm.mitigation}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'probes' && interviewer ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-probes">
            {deep.interviewerProbes.map((probe, idx) => {
              const isOpen = revealedProbes.has(idx);
              return (
                <div key={idx} className="idea-sketch__deep-card">
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-sketch__deep-probe-q"
                    data-testid={`sketch-deep-probe-toggle-${idx}`}
                    onClick={() => toggleProbe(idx)}
                  >
                    <span>
                      Q{idx + 1}: {probe.question}
                    </span>
                    <span>{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen ? (
                    <div
                      className="idea-sketch__deep-probe-a"
                      data-testid={`sketch-deep-probe-answer-${idx}`}
                    >
                      <strong>Staff+ Answer:</strong> {probe.idealAnswer}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {tab === 'versions' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-versions">
            {activeTemplate?.versions ? (
              <>
                <div className="idea-sketch__deep-subhead">
                  Template Evolution Roadmap ({activeTemplate.name})
                </div>
                {activeTemplate.versions.map((ver) => {
                  const isCurrent = activeTemplateVersion === ver.id;
                  return (
                    <div
                      key={ver.id}
                      className={`idea-sketch__deep-card${isCurrent ? ' idea-sketch__deep-card--accent' : ''}`}
                    >
                      <div className="idea-sketch__deep-card-head">
                        <span>
                          <strong>{ver.label}</strong> — {ver.scaleTarget}
                        </span>
                        {!readOnly && onSelectTemplateVersion ? (
                          <button
                            tabIndex={0}
                            type="button"
                            className={`idea-sketch__studio-ver-btn${isCurrent ? ' is-active' : ''}`}
                            data-testid={`sketch-deep-load-version-${ver.id}`}
                            onClick={() => onSelectTemplateVersion(ver.id)}
                          >
                            {isCurrent ? 'Loaded' : `Load ${ver.id.toUpperCase()}`}
                          </button>
                        ) : null}
                      </div>
                      <p className="idea-sketch__deep-p">{ver.summary}</p>
                      <ul className="idea-sketch__deep-list">
                        {ver.whatChanged.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </>
            ) : null}

            <div className="idea-sketch__deep-subhead">Export Architecture Spec</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                tabIndex={0}
                type="button"
                className="idea-sketch__studio-btn"
                data-testid="sketch-deep-copy-mermaid"
                onClick={() => handleCopyExport('mermaid')}
              >
                <FileCode2Icon size={12} />
                <span>{copyLabel('mermaid', 'Copied Mermaid!', 'Copy Mermaid Flowchart')}</span>
              </button>
              <button
                tabIndex={0}
                type="button"
                className="idea-sketch__studio-btn"
                data-testid="sketch-deep-copy-markdown"
                onClick={() => handleCopyExport('markdown')}
              >
                <CopyIcon size={12} />
                <span>
                  {copyLabel('markdown', 'Copied RFC Markdown!', 'Copy Full RFC Markdown')}
                </span>
              </button>
            </div>
            <pre className="idea-sketch__deep-code" data-testid="sketch-deep-mermaid-preview">
              {exportSystemArchitectureMermaid(elements, dossierTemplate?.name, strokes)}
            </pre>
            {savedVersions.length > 0 ? (
              <div className="idea-sketch__deep-subhead">
                Saved Canvas Snapshots ({savedVersions.length})
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};
