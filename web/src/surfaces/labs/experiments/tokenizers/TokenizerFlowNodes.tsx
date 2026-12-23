import type { CSSProperties } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Panel,
  Position,
  getBezierPath,
  useReactFlow,
  type EdgeProps,
  type NodeProps,
} from '@xyflow/react';
import {
  BracesIcon,
  ChevronRightIcon,
  CircleStopIcon,
  FocusIcon,
  GaugeIcon,
  Layers3Icon,
  PauseIcon,
  PlayIcon,
  RouteIcon,
  ScanTextIcon,
  SparklesIcon,
  StepForwardIcon,
  XIcon,
} from 'lucide-react';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import { SOLR_TOKENIZER_REFERENCE } from './tokenizers';
import {
  flowFitPadding,
  visibleToken,
  type EngineFlowNode,
  type EngineNodeData,
  type ExperimentEdge,
  type InputFlowNode,
  type TokenStreamFlowNode,
} from './tokenizerLabTypes';

function InputNode({ data }: NodeProps<InputFlowNode>) {
  return (
    <section className="experiment-node experiment-input-node">
      <div className="experiment-node-heading">
        <span className="experiment-node-icon experiment-node-icon-blue">
          <BracesIcon />
        </span>
        <span>
          <span className="experiment-overline">01 · Source</span>
          <strong>Input stream</strong>
        </span>
        <span className="experiment-node-badge">UTF-16</span>
      </div>
      <fieldset className="experiment-sample-picker nodrag">
        <legend>Source presets</legend>
        <div className="experiment-sample-options" role="radiogroup" aria-label="Source samples">
          {data.samples.map((sample) => (
            <label
              key={sample.id}
              className="experiment-sample-option"
              data-active={data.selectedSampleId === sample.id ? 'true' : 'false'}
            >
              <input
                type="radio"
                name="experiment-source-sample"
                value={sample.id}
                checked={data.selectedSampleId === sample.id}
                onChange={() => data.onSelectSample(sample.id)}
              />
              <span>{sample.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="experiment-input-label nodrag" htmlFor="experiment-input">
        Text to analyze
      </label>
      <textarea
        id="experiment-input"
        className="experiment-input nowheel nodrag"
        value={data.value}
        onChange={(event) => data.onChange(event.target.value)}
        spellCheck={false}
        rows={4}
      />
      <div className="experiment-input-meta nodrag">
        <div className="experiment-input-chips" aria-label="Input metadata">
          <span>{data.value.length} chars</span>
          <span>editable</span>
        </div>
        <button tabIndex={0} type="button" onClick={data.onLoadSample}>
          Reset sample
        </button>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="experiment-handle experiment-input-port"
      />
    </section>
  );
}

function RangeControl({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="experiment-range nodrag">
      <span>
        {label}
        <strong>{value}</strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function EngineControls({ data }: { data: EngineNodeData }) {
  const { definition, params, onParams } = data;
  if (definition.id === 'ngram' || definition.id === 'edge-ngram') {
    return (
      <div className="experiment-control-grid nowheel">
        <RangeControl
          label="Minimum gram"
          value={params.minGram}
          min={1}
          max={6}
          onChange={(minGram) => onParams({ minGram, maxGram: Math.max(minGram, params.maxGram) })}
        />
        <RangeControl
          label="Maximum gram"
          value={params.maxGram}
          min={params.minGram}
          max={8}
          onChange={(maxGram) => onParams({ maxGram })}
        />
      </div>
    );
  }
  if (definition.id === 'pattern') {
    return (
      <label className="experiment-field nodrag">
        <span>Delimiter expression</span>
        <input
          value={params.pattern}
          onChange={(event) => onParams({ pattern: event.target.value })}
          spellCheck={false}
        />
      </label>
    );
  }
  if (definition.id === 'path-hierarchy') {
    return (
      <div className="experiment-path-controls nodrag">
        <label className="experiment-field">
          <span>Delimiter</span>
          <input
            value={params.delimiter}
            maxLength={2}
            onChange={(event) => onParams({ delimiter: event.target.value })}
          />
        </label>
        <button
          tabIndex={0}
          type="button"
          className="experiment-toggle"
          data-active={params.reverse ? 'true' : 'false'}
          aria-pressed={params.reverse}
          onClick={() => onParams({ reverse: !params.reverse })}
        >
          <RouteIcon />
          Reverse
        </button>
      </div>
    );
  }
  if (definition.id === 'bpe') {
    return (
      <RangeControl
        label="Learned merge rules"
        value={params.merges}
        min={0}
        max={12}
        onChange={(merges) => onParams({ merges })}
      />
    );
  }
  return (
    <div className="experiment-no-controls">
      <CircleStopIcon />
      Deterministic defaults · no parameters required
    </div>
  );
}

function EngineNode({ data }: NodeProps<EngineFlowNode>) {
  const Icon = data.definition.icon;
  const active = data.tokens[data.activeIndex] ?? data.tokens[0];
  const coverage = data.inputLength
    ? Math.min(
        100,
        Math.round(
          (new Set(
            data.tokens.flatMap((token) =>
              Array.from({ length: token.end - token.start }, (_, i) => token.start + i),
            ),
          ).size /
            data.inputLength) *
            100,
        ),
      )
    : 0;
  return (
    <section className="experiment-node experiment-engine-node">
      <Handle
        type="target"
        position={Position.Left}
        className="experiment-handle experiment-processor-input-port"
      />
      <div className="experiment-node-heading">
        <span className="experiment-node-icon experiment-node-icon-violet">
          <Icon />
        </span>
        <span>
          <span className="experiment-overline">02 · Processor</span>
          <strong>{data.definition.shortLabel}</strong>
        </span>
        <span className="experiment-node-badge">Live</span>
      </div>
      <p className="experiment-engine-rule">{data.definition.rule}</p>
      <div className="experiment-processor-tree">
        <details open className="experiment-tree-section">
          <summary className="nodrag">
            <ChevronRightIcon className="experiment-tree-caret" />
            <span className="experiment-tree-section-icon experiment-tree-icon-violet">
              <GaugeIcon />
            </span>
            <span>Tokenizer settings</span>
            <span className="experiment-section-chip">editable</span>
          </summary>
          <div className="experiment-tree-content">
            <EngineControls data={data} />
          </div>
        </details>
        <details open className="experiment-tree-section">
          <summary className="nodrag">
            <ChevronRightIcon className="experiment-tree-caret" />
            <span className="experiment-tree-section-icon experiment-tree-icon-blue">
              <BracesIcon />
            </span>
            <span>Implementation</span>
            <code>{data.definition.factory}</code>
          </summary>
          <div className="experiment-tree-content experiment-implementation-content">
            <p>{data.definition.description}</p>
            <div className="experiment-engine-code">
              <span>rule</span>
              <code>{data.definition.rule}</code>
            </div>
          </div>
        </details>
        <details open className="experiment-tree-section">
          <summary className="nodrag">
            <ChevronRightIcon className="experiment-tree-caret" />
            <span className="experiment-tree-section-icon experiment-tree-icon-amber">
              <FocusIcon />
            </span>
            <span>Live probe</span>
            <span className="experiment-section-chip">click output</span>
          </summary>
          <div className="experiment-tree-content">
            <div className="experiment-inspector-grid">
              <div>
                <span>Active token</span>
                <strong>{active ? visibleToken(active.text) : '—'}</strong>
              </div>
              <div>
                <span>Character range</span>
                <strong>{active ? `${active.start} → ${active.end}` : '—'}</strong>
              </div>
              <div>
                <span>Stream size</span>
                <strong>{data.tokens.length}</strong>
              </div>
              <div>
                <span>Input coverage</span>
                <strong>{coverage}%</strong>
              </div>
            </div>
            <div className="experiment-position-bar" aria-label={`Input coverage ${coverage}%`}>
              <span style={{ width: `${coverage}%` }} />
            </div>
          </div>
        </details>
        <details open className="experiment-tree-section">
          <summary className="nodrag">
            <ChevronRightIcon className="experiment-tree-caret" />
            <span className="experiment-tree-section-icon experiment-tree-icon-pink">
              <SparklesIcon />
            </span>
            <span>{data.definition.family}</span>
            <span className="experiment-section-chip">why it exists</span>
          </summary>
          <div className="experiment-tree-content experiment-concept-section">
            <p>{data.definition.description}</p>
            <div className="experiment-concept-use">
              <span>Best for</span>
              <strong>{data.definition.bestFor}</strong>
            </div>
            <div className="experiment-concept-footer nodrag">
              <span>{data.definition.source}</span>
              {data.definition.source === 'Apache Solr' ? (
                <a href={SOLR_TOKENIZER_REFERENCE} target="_blank" rel="noreferrer">
                  Reference <ChevronRightIcon />
                </a>
              ) : (
                <span>Educational approximation</span>
              )}
            </div>
          </div>
        </details>
      </div>
      {data.error ? <p className="experiment-error">{data.error}</p> : null}
      <Handle
        id="tokens"
        type="source"
        position={Position.Bottom}
        className="experiment-handle experiment-processor-output-port"
        style={{ left: '22%' }}
      />
    </section>
  );
}

function TokenStreamNode({ data }: NodeProps<TokenStreamFlowNode>) {
  return (
    <section className="experiment-node experiment-stream-node">
      <Handle
        type="target"
        id="stream-target"
        position={Position.Right}
        className="experiment-handle experiment-output-handle"
        style={{ top: '54%' }}
      />
      <div className="experiment-node-heading">
        <span className="experiment-node-icon experiment-node-icon-green">
          <Layers3Icon />
        </span>
        <span>
          <span className="experiment-overline">03 · Output</span>
          <strong>Token stream</strong>
        </span>
        <span className="experiment-node-badge">
          {data.tokens.length} {data.tokens.length === 1 ? 'token' : 'tokens'}
        </span>
      </div>
      <div className="experiment-stream-caption">
        Emitted by the processor · click any token to inspect its range.
      </div>
      {data.tokens.length ? (
        <div className="experiment-token-cloud nowheel" role="list" aria-label="Generated tokens">
          {data.tokens.map((token, index) => (
            <button
              tabIndex={0}
              type="button"
              key={`${token.start}-${token.end}-${token.text}-${index}`}
              className="experiment-token"
              data-active={index === data.activeIndex ? 'true' : 'false'}
              style={{ '--token-index': Math.min(index, 14) } as CSSProperties}
              role="listitem"
              aria-label={`Inspect token ${index + 1}: ${visibleToken(token.text)}`}
              onClick={() => data.onActivate(index)}
            >
              <span className="experiment-token-index">{String(index + 1).padStart(2, '0')}</span>
              <strong>{visibleToken(token.text)}</strong>
              <small>{token.type}</small>
            </button>
          ))}
        </div>
      ) : (
        <div className="experiment-empty-output">
          <ScanTextIcon />
          Add text to generate a token stream.
        </div>
      )}
    </section>
  );
}

function CurvedEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<ExperimentEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.36,
  });
  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        {...(markerEnd ? { markerEnd } : {})}
        style={{
          stroke: 'color-mix(in srgb, var(--experiment-violet) 62%, var(--edge))',
          strokeWidth: 1.5,
          strokeDasharray: '7 6',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      />
      <EdgeLabelRenderer>
        <div
          className="experiment-edge-label nodrag nopan"
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)` }}
        >
          <button
            tabIndex={0}
            type="button"
            className="experiment-edge-remove"
            aria-label={`Remove ${data?.label ?? 'connection'} edge`}
            onClick={() => data?.onRemove?.(id)}
          >
            <XIcon />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export const NODE_TYPES = {
  input: InputNode,
  engine: EngineNode,
  stream: TokenStreamNode,
};

export const EDGE_TYPES = {
  curved: CurvedEdge,
};

export const BASE_EDGES: ExperimentEdge[] = [
  {
    id: 'input-engine',
    source: 'input',
    target: 'engine',
    type: 'curved',
    markerEnd: { type: MarkerType.ArrowClosed },
    data: { label: 'character stream' },
  },
  {
    id: 'engine-stream',
    source: 'engine',
    sourceHandle: 'tokens',
    target: 'stream',
    targetHandle: 'stream-target',
    type: 'curved',
    markerEnd: { type: MarkerType.ArrowClosed },
    data: { label: 'TokenStream' },
  },
];

export function FlowToolbar({
  playing,
  current,
  total,
  sidebarCollapsed,
  onToggle,
  onStep,
  onHome,
}: {
  playing: boolean;
  current: number;
  total: number;
  sidebarCollapsed: boolean;
  onToggle: () => void;
  onStep: () => void;
  onHome: () => void;
}) {
  const { fitView } = useReactFlow();
  return (
    <Panel
      position="top-center"
      className="experiment-toolbar nodrag"
      aria-label="Simulation controls"
    >
      <ExperimentsChromeStrip
        onBack={onHome}
        backLabel="Back to experiments"
        meta="Experiment Project · 01"
        title="Tokenizer Lab"
        spine={[
          { id: 'tokenizers', label: 'Tokenizer', active: true },
          { id: 'algorithms', label: 'Algorithms' },
        ]}
        className="experiment-toolbar-project-strip"
      />
      <span className="experiment-toolbar-separator" aria-hidden="true" />
      <button tabIndex={0} type="button" onClick={onToggle} disabled={total === 0}>
        {playing ? <PauseIcon /> : <PlayIcon />}
        {playing ? 'Pause' : 'Run'}
      </button>
      <button tabIndex={0} type="button" onClick={onStep} disabled={total === 0}>
        <StepForwardIcon />
        Step
      </button>
      <span className="experiment-toolbar-progress">
        <span>{total ? current + 1 : 0}</span> / {total}
      </span>
      <button
        tabIndex={0}
        type="button"
        onClick={() =>
          void fitView({
            padding: flowFitPadding(sidebarCollapsed),
            duration: 500,
            maxZoom: 0.95,
          })
        }
      >
        <FocusIcon />
        Fit flow
      </button>
    </Panel>
  );
}
