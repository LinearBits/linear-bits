import React, { useMemo } from 'react';
import { copyText } from '@/platform/clipboard';
import { useTransientValue } from '@/hooks/useTransientValue';
import { countLabel } from '@/lib/utils/plural';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CheckIcon,
  CheckCircle2Icon,
  CopyIcon,
  FileCode2Icon,
  FlameIcon,
  GridIcon,
  HistoryIcon,
  PlayIcon,
  PlusIcon,
  SquareIcon,
  Wand2Icon,
} from 'lucide-react';
import type {
  SystemCanvasVersionSnapshot,
  SystemDesignElement,
} from '@/lib/session/systemDesignElement';
import { getSystemDesignTemplate, type SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import {
  alignSystemElements,
  analyzeSystemArchitecture,
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  type SystemAlignMode,
  type SystemArchitectureLintFinding,
} from './systemDesignArchitectureEngine';
import {
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
  synthesizeDeepThoughtsForCanvas,
} from './systemDesignExport';
import { SystemDeepThoughtsDrawer } from './SystemDesignDeepThoughtsDrawer';
import {
  SystemArchitectureLinterPopover,
  SystemQuickInsertPalette,
} from './SystemDesignStudioPopovers';

export {
  SystemArchitectureLinterPopover,
  SystemDeepThoughtsDrawer,
  SystemQuickInsertPalette,
  alignSystemElements,
  analyzeSystemArchitecture,
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
  synthesizeDeepThoughtsForCanvas,
  type SystemAlignMode,
  type SystemArchitectureLintFinding,
};

/* =========================================================================
   4. Interactive Studio Top Bar Component
   ========================================================================= */

export type SketchGridMode = 'dots' | 'blueprint' | 'iso' | 'plain';

/** The last spec copy, shown on its button for a moment. */
interface ExportCopyResult {
  kind: 'mermaid' | 'markdown';
  ok: boolean;
}

export interface SystemStudioTopBarProps {
  elements: readonly SystemDesignElement[];
  /** Canvas strokes: the exports read drawn connections from them. */
  strokes?: readonly string[] | undefined;
  activeTemplateId?: string | null | undefined;
  activeTemplateVersion?: SystemDesignTemplateVersionId | undefined;
  savedVersions?: readonly SystemCanvasVersionSnapshot[] | undefined;
  activeSavedVersionId?: string | null | undefined;
  deepThoughtsOpen: boolean;
  linterOpen: boolean;
  trafficSimActive: boolean;
  chaosModeActive?: boolean | undefined;
  gridMode: SketchGridMode;
  readOnly?: boolean | undefined;
  onSelectTemplateVersion?: ((versionId: SystemDesignTemplateVersionId) => void) | undefined;
  onSaveVersionSnapshot?: (() => void) | undefined;
  onRestoreVersionSnapshot?: ((snapshot: SystemCanvasVersionSnapshot) => void) | undefined;
  onToggleDeepThoughts: () => void;
  onToggleLinter: () => void;
  onToggleTrafficSim: () => void;
  onToggleChaosMode?: (() => void) | undefined;
  onAutoLayout: () => void;
  onOpenQuickInsert: () => void;
  onCycleGridMode: () => void;
  onCopySpec?: ((kind: 'mermaid' | 'markdown') => void) | undefined;
}

export const SystemStudioTopBar: React.FC<SystemStudioTopBarProps> = ({
  elements,
  strokes,
  activeTemplateId,
  activeTemplateVersion = 'v3',
  savedVersions = [],
  activeSavedVersionId,
  deepThoughtsOpen,
  linterOpen,
  trafficSimActive,
  chaosModeActive = false,
  gridMode,
  readOnly = false,
  onSelectTemplateVersion,
  onSaveVersionSnapshot,
  onRestoreVersionSnapshot,
  onToggleDeepThoughts,
  onToggleLinter,
  onToggleTrafficSim,
  onToggleChaosMode,
  onAutoLayout,
  onOpenQuickInsert,
  onCycleGridMode,
  onCopySpec,
}) => {
  const [copied, showCopied] = useTransientValue<ExportCopyResult | null>(null);
  const copiedKind = copied?.ok ? copied.kind : null;
  const failedKind = copied && !copied.ok ? copied.kind : null;
  const activeTemplate = useMemo(
    () => (activeTemplateId ? getSystemDesignTemplate(activeTemplateId) : undefined),
    [activeTemplateId],
  );
  // Hide the redundant auto-snapshot chip for the currently active template stage,
  // since the template badge + V1/V2/V3 selector right beside it already represents it.
  const visibleSavedVersions = useMemo(() => {
    if (!activeTemplate || !onSelectTemplateVersion) return savedVersions;
    const activeAutoId = `${activeTemplate.id}-${activeTemplateVersion}`;
    return savedVersions.filter((snap) => snap.id !== activeAutoId);
  }, [savedVersions, activeTemplate, activeTemplateVersion, onSelectTemplateVersion]);
  const telemetry = useMemo(() => analyzeSystemArchitecture(elements), [elements]);
  // The template's dossier is the answer key, as in the Deep Thoughts drawer:
  // a guest in a room exports their canvas, never the template behind it.
  const collab = useCanvasCollabOptional();
  const exportTemplate = !collab?.isCollaborating || collab.isHost ? activeTemplate : undefined;

  const handleCopy = (kind: 'mermaid' | 'markdown') => {
    const text =
      kind === 'mermaid'
        ? exportSystemArchitectureMermaid(elements, exportTemplate?.name, strokes)
        : exportSystemArchitectureMarkdown(
            elements,
            exportTemplate,
            activeTemplateVersion,
            strokes,
          );
    // "Copied!" only once the clipboard took it; a denied write says so.
    void copyText(text).then((ok) => {
      if (ok) onCopySpec?.(kind);
      showCopied({ kind, ok }, 1600);
    });
  };

  return (
    <div
      className="idea-sketch__studio-bar nodrag"
      data-testid="sketch-studio-bar"
      role="toolbar"
      aria-label="System Architecture Studio Controls"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Template Evolution Stage Switcher (v1 / v2 / v3) */}
      {activeTemplate && onSelectTemplateVersion ? (
        <div
          className="idea-sketch__studio-group"
          data-testid="sketch-template-version-bar"
          title={`${activeTemplate.name} Evolution Stages`}
        >
          <span
            className="idea-sketch__studio-tpl-badge"
            style={{ borderColor: activeTemplate.accentColor, color: activeTemplate.accentColor }}
          >
            {activeTemplate.name}
          </span>
          {(['v1', 'v2', 'v3'] as const).map((verId) => {
            const isVerActive = activeTemplateVersion === verId;
            const verSpec = activeTemplate.versions?.find((v) => v.id === verId);
            return (
              <button
                tabIndex={readOnly ? -1 : 0}
                key={verId}
                type="button"
                className={`idea-sketch__studio-ver-btn${isVerActive ? ' is-active' : ''}`}
                data-testid={`sketch-template-version-${verId}`}
                disabled={readOnly}
                aria-pressed={isVerActive}
                title={verSpec ? `${verSpec.label}: ${verSpec.scaleTarget}` : verId.toUpperCase()}
                onClick={() => onSelectTemplateVersion(verId)}
              >
                {verId.toUpperCase()}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* User Canvas Version Snapshots */}
      {!readOnly && onSaveVersionSnapshot ? (
        <div className="idea-sketch__studio-group" data-testid="sketch-canvas-versions-group">
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__studio-btn"
            data-testid="sketch-save-version-btn"
            onClick={onSaveVersionSnapshot}
            title="Save a version snapshot of the current architecture canvas"
          >
            <HistoryIcon size={11} />
            <span>Snap v{savedVersions.length + 1}</span>
          </button>
          {visibleSavedVersions.map((snap) => (
            <button
              tabIndex={0}
              key={snap.id}
              type="button"
              className={`idea-sketch__studio-ver-btn${activeSavedVersionId === snap.id ? ' is-active' : ''}`}
              data-testid={`sketch-restore-version-${snap.id}`}
              onClick={() => onRestoreVersionSnapshot?.(snap)}
              title={`Restore ${snap.label} (${countLabel(snap.elements.length, 'node')})`}
            >
              {snap.label}
            </button>
          ))}
        </div>
      ) : null}

      {/* Core Intelligence & Simulation Controls */}
      <div className="idea-sketch__studio-group">
        <button
          tabIndex={0}
          type="button"
          className={`idea-sketch__studio-btn idea-sketch__studio-btn--thoughts${deepThoughtsOpen ? ' is-active' : ''}`}
          data-testid="sketch-deep-thoughts-btn"
          aria-pressed={deepThoughtsOpen}
          onClick={onToggleDeepThoughts}
          title="Open Staff+ Deep Thoughts Dossier (Capacity Math, CAP/PACELC, Failure Modes, Probes)"
        >
          <BookOpenIcon size={11} />
          <span>Deep Thoughts</span>
        </button>

        <button
          tabIndex={0}
          type="button"
          className={`idea-sketch__studio-btn${linterOpen ? ' is-active' : ''}${telemetry.findings.some((f) => f.severity === 'critical') ? ' is-warn' : ''}`}
          data-testid="sketch-linter-btn"
          aria-pressed={linterOpen}
          onClick={onToggleLinter}
          title="Run Architecture Health Linter & SPOF Detector"
        >
          {telemetry.findings.length > 0 ? (
            <AlertTriangleIcon size={11} />
          ) : (
            <CheckCircle2Icon size={11} />
          )}
          <span>{telemetry.totalNodes ? `Health ${telemetry.healthScore}%` : 'Health —'}</span>
          {telemetry.findings.length > 0 ? (
            <span className="idea-sketch__studio-pill-count" data-testid="sketch-linter-count">
              {telemetry.findings.length}
            </span>
          ) : null}
        </button>

        <button
          tabIndex={0}
          type="button"
          className={`idea-sketch__studio-btn${trafficSimActive ? ' is-active is-sim' : ''}`}
          data-testid="sketch-traffic-sim-btn"
          aria-pressed={trafficSimActive}
          onClick={onToggleTrafficSim}
          title="Simulate live packet flow and I/O telemetry pulses across the architecture"
        >
          {trafficSimActive ? <SquareIcon size={10} /> : <PlayIcon size={10} />}
          <span>{trafficSimActive ? 'Live Flow' : 'Traffic'}</span>
        </button>

        {onToggleChaosMode ? (
          <button
            tabIndex={0}
            type="button"
            className={`idea-sketch__studio-btn${chaosModeActive ? ' is-active is-chaos' : ''}`}
            data-testid="sketch-chaos-mode-btn"
            aria-pressed={chaosModeActive}
            onClick={onToggleChaosMode}
            title="Chaos Monkey Fault Injection: click any node to simulate outage blast radius"
          >
            <FlameIcon size={11} />
            <span>Chaos</span>
          </button>
        ) : null}
      </div>

      {/* Layout, Quick-Add, Grid & Export Micro-Tools */}
      <div className="idea-sketch__studio-group">
        {!readOnly ? (
          <>
            <button
              tabIndex={0}
              type="button"
              className="idea-sketch__studio-btn"
              data-testid="sketch-autolayout-btn"
              onClick={onAutoLayout}
              disabled={telemetry.totalNodes === 0}
              title="Auto-organize components into Edge -> Gateway -> Compute -> Storage tiers"
            >
              <Wand2Icon size={11} />
              <span>Tier Layout</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              className="idea-sketch__studio-btn"
              data-testid="sketch-quick-insert-btn"
              onClick={onOpenQuickInsert}
              title="Quick-insert component or template (/)"
            >
              <PlusIcon size={11} />
              <span>Add (/)</span>
            </button>
          </>
        ) : null}

        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__studio-btn"
          data-testid="sketch-grid-mode-btn"
          onClick={onCycleGridMode}
          title={`Canvas backdrop: ${gridMode} (click to cycle)`}
        >
          <GridIcon size={11} />
          <span>{gridMode}</span>
        </button>

        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__studio-btn"
          data-testid="sketch-export-mermaid-btn"
          onClick={() => handleCopy('mermaid')}
          title="Copy architecture as Mermaid.js flowchart"
        >
          {copiedKind === 'mermaid' ? <CheckIcon size={11} /> : <FileCode2Icon size={11} />}
          <span>
            {copiedKind === 'mermaid'
              ? 'Copied!'
              : failedKind === 'mermaid'
                ? 'Copy failed'
                : 'Mermaid'}
          </span>
        </button>

        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__studio-btn"
          data-testid="sketch-export-rfc-btn"
          onClick={() => handleCopy('markdown')}
          title="Copy complete Staff+ System Design RFC Markdown"
        >
          {copiedKind === 'markdown' ? <CheckIcon size={11} /> : <CopyIcon size={11} />}
          <span>
            {copiedKind === 'markdown'
              ? 'Copied!'
              : failedKind === 'markdown'
                ? 'Copy failed'
                : 'RFC Doc'}
          </span>
        </button>
      </div>

      {/* Live Capacity & Cost Telemetry Pill */}
      {telemetry.totalNodes > 0 ? (
        <div
          className="idea-sketch__studio-telemetry"
          data-testid="sketch-live-telemetry"
          title="Real-time estimated throughput, critical-path latency, SLA tier, and cloud run-rate"
        >
          <span>⚡ {telemetry.estimatedPeakQps}</span>
          <span>•</span>
          <span>p99 ~{telemetry.estimatedP99Ms}ms</span>
          <span>•</span>
          <span>{telemetry.availabilityTier}</span>
          <span>•</span>
          <span>${telemetry.estimatedMonthlyCostUsd.toLocaleString()}/mo</span>
        </div>
      ) : null}
    </div>
  );
};
