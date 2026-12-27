import React, { useMemo, useState } from 'react';
import { ShieldAlertIcon, XIcon } from 'lucide-react';
import {
  SYSTEM_PRIMITIVE_TYPES,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';
import { DEFAULT_PRIMITIVE_CONFIGS } from './ideaSystemPrimitives';
import { SYSTEM_DESIGN_TEMPLATES, type SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  analyzeSystemArchitecture,
  type SystemArchitectureLintFinding,
} from './systemDesignArchitectureEngine';
import { useNonModalPanel } from './SystemDesignDeepThoughtsDrawer';

/* =========================================================================
   6. Live Architecture Linter & Auto-Fix Popover
   ========================================================================= */

interface SystemArchitectureLinterPopoverProps {
  elements: readonly SystemDesignElement[];
  readOnly?: boolean | undefined;
  onApplyFix: (finding: SystemArchitectureLintFinding) => void;
  onApplyAllFixes: (findings: readonly SystemArchitectureLintFinding[]) => void;
  onSelectElement?: ((id: string) => void) | undefined;
  onClose: () => void;
}

export const SystemArchitectureLinterPopover: React.FC<SystemArchitectureLinterPopoverProps> = ({
  elements,
  readOnly = false,
  onApplyFix,
  onApplyAllFixes,
  onSelectElement,
  onClose,
}) => {
  const telemetry = useMemo(() => analyzeSystemArchitecture(elements), [elements]);
  const panel = useNonModalPanel(onClose);
  const empty = telemetry.totalNodes === 0;

  return (
    <div
      ref={panel.ref}
      tabIndex={-1}
      onKeyDown={panel.onKeyDown}
      className="idea-sketch__linter-popover nodrag"
      data-testid="sketch-linter-popover"
      role="dialog"
      aria-label="Architecture Health Linter and SPOF Detector"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__deep-header">
        <div className="idea-sketch__deep-title-row">
          <ShieldAlertIcon size={13} className="idea-sketch__deep-icon" />
          <div>
            <div className="idea-sketch__deep-title">
              {empty
                ? 'Architecture Linter'
                : `Architecture Linter • Score ${telemetry.healthScore}/100`}
            </div>
            <div className="idea-sketch__deep-subtitle">
              {empty
                ? 'Nothing to analyse yet'
                : telemetry.findings.length === 0
                  ? 'Zero SPOFs or critical bottlenecks detected'
                  : `${telemetry.findings.length} architectural issue${telemetry.findings.length === 1 ? '' : 's'} flagged`}
            </div>
          </div>
        </div>
        {!readOnly && telemetry.findings.length > 1 ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__studio-ver-btn is-active"
            data-testid="sketch-linter-fix-all"
            onClick={() => onApplyAllFixes(telemetry.findings)}
          >
            Fix All ({telemetry.findings.length})
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__node-note-close"
          data-testid="sketch-linter-close"
          onClick={onClose}
          aria-label="Close Architecture Linter"
        >
          <XIcon size={13} />
        </button>
      </div>

      <div className="idea-sketch__deep-body">
        {empty ? (
          <div className="idea-sketch__deep-card" data-testid="sketch-linter-empty">
            <p className="idea-sketch__deep-p">
              Add components to the canvas to check it for single points of failure and bottlenecks.
            </p>
          </div>
        ) : telemetry.findings.length === 0 ? (
          <div className="idea-sketch__deep-card idea-sketch__deep-card--accent">
            <div className="idea-sketch__deep-card-head">✅ Production-Ready Topology</div>
            <p className="idea-sketch__deep-p">
              All stateful and compute tiers have multi-replica redundancy, protected gateway
              ingress, and read caching.
            </p>
          </div>
        ) : (
          telemetry.findings.map((finding) => (
            <div key={finding.id} className="idea-sketch__deep-card" data-testid={finding.id}>
              <div className="idea-sketch__deep-card-head">
                <span
                  className={`idea-sketch__lint-sev idea-sketch__lint-sev--${finding.severity}`}
                >
                  {finding.severity.toUpperCase()}
                </span>
                <span style={{ flex: 1, fontWeight: 700 }}>{finding.title}</span>
                {!readOnly ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-sketch__studio-ver-btn is-active"
                    data-testid={`sketch-linter-autofix-${finding.id}`}
                    onClick={() => onApplyFix(finding)}
                  >
                    {finding.fixLabel}
                  </button>
                ) : null}
              </div>
              <p className="idea-sketch__deep-p">{finding.description}</p>
              <div className="idea-sketch__deep-mitigation-line">
                <strong>Fix:</strong> {finding.recommendation}
              </div>
              {finding.elementIds.length > 0 && onSelectElement ? (
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {finding.elementIds.slice(0, 4).map((elId) => {
                    const target = elements.find((e) => e.id === elId);
                    if (!target) return null;
                    return (
                      <button
                        tabIndex={0}
                        key={elId}
                        type="button"
                        className="idea-sketch__studio-btn"
                        onClick={() => onSelectElement(elId)}
                      >
                        Focus {target.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   7. Quick-Insert Command Palette (/)
   ========================================================================= */

interface SystemQuickInsertPaletteProps {
  onAddPrimitive: (type: SystemPrimitiveType) => void;
  onApplyTemplate?:
    ((templateId: string, versionId?: SystemDesignTemplateVersionId) => void) | undefined;
  onClose: () => void;
}

export const SystemQuickInsertPalette: React.FC<SystemQuickInsertPaletteProps> = ({
  onAddPrimitive,
  onApplyTemplate,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const matchedPrimitives = useMemo(() => {
    return SYSTEM_PRIMITIVE_TYPES.filter((t) => {
      if (!q) return true;
      const cfg = DEFAULT_PRIMITIVE_CONFIGS[t];
      return (
        cfg.label.toLowerCase().includes(q) ||
        cfg.category.toLowerCase().includes(q) ||
        t.toLowerCase().includes(q)
      );
    }).slice(0, 12);
  }, [q]);

  const matchedTemplates = useMemo(() => {
    if (!onApplyTemplate) return [];
    return SYSTEM_DESIGN_TEMPLATES.filter((tpl) => {
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.subtitle.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      );
    }).slice(0, 6);
  }, [q, onApplyTemplate]);

  return (
    <div
      className="idea-sketch__quick-palette nodrag"
      data-testid="sketch-quick-insert-palette"
      role="dialog"
      aria-label="Quick Insert System Component or Template"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__quick-palette-head">
        <input
          type="search"
          autoFocus
          className="idea-sketch__system-search"
          data-testid="sketch-quick-insert-input"
          aria-label="Search components and templates"
          placeholder="Type component or template (e.g. Kafka, Redis, Stripe, LLM)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (isImeComposing(e)) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            } else if (e.key === 'Enter' && matchedPrimitives.length > 0) {
              e.preventDefault();
              onAddPrimitive(matchedPrimitives[0]!);
              onClose();
            }
          }}
        />
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__node-note-close"
          onClick={onClose}
          aria-label="Close quick insert"
        >
          <XIcon size={13} />
        </button>
      </div>

      <div className="idea-sketch__quick-palette-body">
        <div className="idea-sketch__deep-subhead">Components ({matchedPrimitives.length})</div>
        <div className="idea-sketch__quick-grid">
          {matchedPrimitives.map((type) => {
            const cfg = DEFAULT_PRIMITIVE_CONFIGS[type];
            return (
              <button
                tabIndex={0}
                key={type}
                type="button"
                className="idea-sketch__quick-item"
                data-testid={`sketch-quick-add-${type}`}
                onClick={() => {
                  onAddPrimitive(type);
                  onClose();
                }}
              >
                <span
                  className="idea-sketch__template-dot"
                  style={{ backgroundColor: cfg.accentColor }}
                />
                <span>{cfg.label}</span>
              </button>
            );
          })}
        </div>

        {matchedTemplates.length > 0 && onApplyTemplate ? (
          <>
            <div className="idea-sketch__deep-subhead">
              Architecture Templates ({matchedTemplates.length})
            </div>
            <div className="idea-sketch__quick-grid">
              {matchedTemplates.map((tpl) => (
                <button
                  tabIndex={0}
                  key={tpl.id}
                  type="button"
                  className="idea-sketch__quick-item"
                  data-testid={`sketch-quick-tpl-${tpl.id}`}
                  onClick={() => {
                    onApplyTemplate(tpl.id, 'v3');
                    onClose();
                  }}
                >
                  <span
                    className="idea-sketch__template-dot"
                    style={{ backgroundColor: tpl.accentColor }}
                  />
                  <span>{tpl.name}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
