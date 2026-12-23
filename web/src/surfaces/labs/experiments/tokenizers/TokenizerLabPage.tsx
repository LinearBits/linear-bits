import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MiniMap,
  MarkerType,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  BracesIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleStopIcon,
  FlaskConicalIcon,
  FocusIcon,
  GaugeIcon,
  Layers3Icon,
  NetworkIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PauseIcon,
  PlayIcon,
  RouteIcon,
  ScanTextIcon,
  SparklesIcon,
  StepForwardIcon,
  XIcon,
} from 'lucide-react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import {
  DEFAULT_PARAMS,
  SOLR_TOKENIZER_REFERENCE,
  TOKENIZERS,
  TOKENIZER_GROUPS,
  type Token,
  type TokenizerDefinition,
  type TokenizerId,
  type TokenizerParams,
} from './tokenizers';
import { simulateTokenizer } from './segment';
import './tokenizer-lab.css';
import '../experiments-chrome.css';

type SourceSample = {
  id: string;
  label: string;
  text: string;
};

function visibleToken(text: string): string {
  return text.replace(/ /g, '␠').replace(/\t/g, '⇥').replace(/\n/g, '↵');
}

const SOURCE_SAMPLE_LIBRARY: SourceSample[] = [
  {
    id: 'search-query',
    label: 'Search query',
    text: 'Please, email john.doe@foo.com by 03-09, re: m37-xq.',
  },
  {
    id: 'multilingual',
    label: 'Multilingual',
    text: 'Hello 世界 — مرحبا بالعالم — สวัสดีครับ',
  },
  {
    id: 'product-path',
    label: 'Product path',
    text: '/products/audio/headphones/wireless',
  },
  {
    id: 'short-code',
    label: 'Short code',
    text: 'AX-2048 / priority: high',
  },
];

type LibraryNodeData = {
  selectedId: TokenizerId;
  onSelect: (id: TokenizerId) => void;
};

type InputNodeData = {
  value: string;
  samples: SourceSample[];
  selectedSampleId: string;
  onChange: (value: string) => void;
  onLoadSample: () => void;
  onSelectSample: (sampleId: string) => void;
};

type EngineNodeData = {
  definition: TokenizerDefinition;
  params: TokenizerParams;
  tokens: Token[];
  activeIndex: number;
  inputLength: number;
  onActivate: (index: number) => void;
  error?: string;
  onParams: (patch: Partial<TokenizerParams>) => void;
};

type TokenStreamNodeData = {
  tokens: Token[];
  activeIndex: number;
  onActivate: (index: number) => void;
};

type InputFlowNode = Node<InputNodeData, 'input'>;
type EngineFlowNode = Node<EngineNodeData, 'engine'>;
type TokenStreamFlowNode = Node<TokenStreamNodeData, 'stream'>;
type ExperimentNode = InputFlowNode | EngineFlowNode | TokenStreamFlowNode;

type ExperimentEdgeData = {
  label: string;
  onRemove?: (edgeId: string) => void;
};

type ExperimentEdge = Edge<ExperimentEdgeData, 'curved'>;

function LibraryPanel({
  selectedId,
  onSelect,
  collapsed,
  onToggle,
}: LibraryNodeData & { collapsed: boolean; onToggle: () => void }) {
  const [treeOpen, setTreeOpen] = useState(true);
  const [tokenizersOpen, setTokenizersOpen] = useState(true);
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(TOKENIZER_GROUPS.map((group) => group.id)),
  );

  const toggleGroup = (groupId: string) => {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  if (collapsed) {
    return (
      <button
        tabIndex={0}
        type="button"
        className="experiment-library-open"
        onClick={onToggle}
        aria-label="Open experiment library"
      >
        <FlaskConicalIcon />
        <PanelLeftOpenIcon />
      </button>
    );
  }

  return (
    <aside className="experiment-node experiment-library-node" aria-label="Experiment library">
      <div className="experiment-library-brand">
        <span className="experiment-library-mark" aria-hidden="true">
          <FlaskConicalIcon />
        </span>
        <span>
          <span className="experiment-overline">Workspace</span>
          <strong>Experiment Project</strong>
        </span>
        <button
          tabIndex={0}
          type="button"
          className="experiment-library-close"
          onClick={onToggle}
          aria-label="Collapse experiment library"
        >
          <PanelLeftCloseIcon />
        </button>
      </div>

      <div className="experiment-library-status">
        <span className="experiment-live-dot" aria-hidden="true" />
        Interactive lab
        <span>{Object.keys(TOKENIZERS).length} simulations</span>
      </div>

      <nav className="experiment-tree nowheel nodrag" aria-label="Experiment tree">
        <button
          tabIndex={0}
          type="button"
          className="experiment-tree-row experiment-tree-root"
          onClick={() => setTreeOpen((open) => !open)}
          aria-expanded={treeOpen}
        >
          {treeOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
          <FlaskConicalIcon />
          <span>Experiments</span>
        </button>

        {treeOpen ? (
          <div className="experiment-tree-branch">
            <button
              tabIndex={0}
              type="button"
              className="experiment-tree-row experiment-tree-category"
              onClick={() => setTokenizersOpen((open) => !open)}
              aria-expanded={tokenizersOpen}
            >
              {tokenizersOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
              <ScanTextIcon />
              <span>Tokenizers</span>
              <span className="experiment-count">{Object.keys(TOKENIZERS).length}</span>
            </button>

            {tokenizersOpen ? (
              <div className="experiment-tree-groups">
                {TOKENIZER_GROUPS.map((group) => {
                  const open = openGroups.has(group.id);
                  return (
                    <section key={group.id} className="experiment-tree-group">
                      <button
                        tabIndex={0}
                        type="button"
                        className="experiment-tree-row experiment-tree-group-button"
                        onClick={() => toggleGroup(group.id)}
                        aria-expanded={open}
                      >
                        {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                        <span>
                          <strong>{group.label}</strong>
                          <small>{group.eyebrow}</small>
                        </span>
                      </button>
                      {open ? (
                        <div className="experiment-tree-items">
                          {group.items.map((id) => {
                            const definition = TOKENIZERS[id];
                            const Icon = definition.icon;
                            const selected = selectedId === id;
                            return (
                              <button
                                tabIndex={0}
                                key={id}
                                type="button"
                                className="experiment-tree-item"
                                data-active={selected ? 'true' : 'false'}
                                aria-pressed={selected}
                                onClick={() => onSelect(id)}
                              >
                                <Icon />
                                <span>{definition.shortLabel}</span>
                                {selected ? <span className="experiment-active-pip" /> : null}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </nav>

      <div className="experiment-library-footer">
        <NetworkIcon aria-hidden="true" />
        <span>
          Select a tokenizer
          <small>The graph rebuilds instantly.</small>
        </span>
      </div>
    </aside>
  );
}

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

const NODE_TYPES = {
  input: InputNode,
  engine: EngineNode,
  stream: TokenStreamNode,
};

const EDGE_TYPES = {
  curved: CurvedEdge,
};

const BASE_EDGES: ExperimentEdge[] = [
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

function FlowToolbar({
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

const flowFitPadding = (sidebarCollapsed: boolean) =>
  ({
    top: '66px',
    right: '18px',
    bottom: '20px',
    left: sidebarCollapsed ? '68px' : '270px',
  }) as const;

function ExperimentFlow({ onBack }: { onBack: (() => void) | undefined }) {
  const { goHome } = useWorkspaceNavigation();
  const { fitView } = useReactFlow();
  const [selectedId, setSelectedId] = useState<TokenizerId>('standard');
  const definition = TOKENIZERS[selectedId];
  const sourceSamples = useMemo<SourceSample[]>(
    () => [
      {
        id: 'recommended',
        label: `Recommended · ${definition.shortLabel}`,
        text: definition.sample,
      },
      ...SOURCE_SAMPLE_LIBRARY,
    ],
    [definition.sample, definition.shortLabel],
  );
  const [selectedSampleId, setSelectedSampleId] = useState('recommended');
  const [input, setInput] = useState(definition.sample);
  const [params, setParams] = useState<TokenizerParams>(DEFAULT_PARAMS);
  const [activeTokenIndex, setActiveTokenIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 980,
  );
  const simulation = useMemo(
    () => simulateTokenizer(selectedId, input, params),
    [input, params, selectedId],
  );
  const [removedEdges, setRemovedEdges] = useState<Set<string>>(() => new Set());

  const handleSelect = useCallback((id: TokenizerId) => {
    setSelectedId(id);
    setSelectedSampleId('recommended');
    setInput(TOKENIZERS[id].sample);
    setParams(DEFAULT_PARAMS);
    setActiveTokenIndex(0);
    setRemovedEdges(new Set());
    setPlaying(false);
  }, []);

  const handleInput = useCallback((value: string) => {
    setSelectedSampleId('custom');
    setInput(value);
    setActiveTokenIndex(0);
    setPlaying(false);
  }, []);

  const handleSelectSample = useCallback(
    (sampleId: string) => {
      const sample = sourceSamples.find((item) => item.id === sampleId);
      if (!sample) return;
      setSelectedSampleId(sampleId);
      setInput(sample.text);
      setActiveTokenIndex(0);
      setPlaying(false);
    },
    [sourceSamples],
  );

  const handleLoadSample = useCallback(
    () => handleSelectSample('recommended'),
    [handleSelectSample],
  );

  const handleParams = useCallback((patch: Partial<TokenizerParams>) => {
    setParams((current) => ({ ...current, ...patch }));
    setActiveTokenIndex(0);
    setPlaying(false);
  }, []);

  const handleActiveToken = useCallback((index: number) => {
    setActiveTokenIndex(index);
    setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing || simulation.tokens.length === 0) return;
    // A self-rescheduling timeout keyed on the current index, so the end-of-run
    // stop happens in the effect body. Calling `setPlaying` from inside another
    // state updater is not a supported place for side effects — React may run the
    // updater more than once or discard the call entirely.
    if (activeTokenIndex >= simulation.tokens.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setActiveTokenIndex((current) => current + 1), 520);
    return () => window.clearTimeout(timer);
  }, [playing, activeTokenIndex, simulation.tokens.length]);

  useEffect(() => {
    if (activeTokenIndex >= simulation.tokens.length) setActiveTokenIndex(0);
  }, [activeTokenIndex, simulation.tokens.length]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({
        padding: flowFitPadding(sidebarCollapsed),
        duration: 420,
        maxZoom: 0.95,
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fitView, sidebarCollapsed]);

  // Seeds React Flow once; the effect below keeps node data in sync afterwards.
  const [initialNodes] = useState<ExperimentNode[]>(() => [
    {
      id: 'input',
      type: 'input',
      position: { x: 0, y: 42 },
      data: {
        value: input,
        samples: sourceSamples,
        selectedSampleId,
        onChange: handleInput,
        onLoadSample: handleLoadSample,
        onSelectSample: handleSelectSample,
      },
    },
    {
      id: 'engine',
      type: 'engine',
      position: { x: 470, y: 24 },
      data: {
        definition,
        params,
        tokens: simulation.tokens,
        activeIndex: activeTokenIndex,
        inputLength: input.length,
        onActivate: handleActiveToken,
        onParams: handleParams,
        ...(simulation.error ? { error: simulation.error } : {}),
      },
    },
    {
      id: 'stream',
      type: 'stream',
      position: { x: 0, y: 420 },
      data: {
        tokens: simulation.tokens,
        activeIndex: activeTokenIndex,
        onActivate: handleActiveToken,
      },
    },
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState<ExperimentNode>(initialNodes);

  // Sync React Flow node data only when structural / sim fields that affect
  // rendered node data actually change — skip no-op rebuilds from identical refs.
  useEffect(() => {
    setNodes((current) => {
      let changed = false;
      const next = current.map((node) => {
        switch (node.id) {
          case 'input': {
            const data = node.data as InputNodeData;
            if (
              data.value === input &&
              data.samples === sourceSamples &&
              data.selectedSampleId === selectedSampleId &&
              data.onChange === handleInput &&
              data.onLoadSample === handleLoadSample &&
              data.onSelectSample === handleSelectSample
            ) {
              return node;
            }
            changed = true;
            return {
              ...node,
              data: {
                value: input,
                samples: sourceSamples,
                selectedSampleId,
                onChange: handleInput,
                onLoadSample: handleLoadSample,
                onSelectSample: handleSelectSample,
              },
            } as ExperimentNode;
          }
          case 'engine': {
            const data = node.data as EngineNodeData;
            if (
              data.definition === definition &&
              data.params === params &&
              data.tokens === simulation.tokens &&
              data.activeIndex === activeTokenIndex &&
              data.inputLength === input.length &&
              data.onActivate === handleActiveToken &&
              data.onParams === handleParams &&
              data.error === simulation.error
            ) {
              return node;
            }
            changed = true;
            return {
              ...node,
              data: {
                definition,
                params,
                tokens: simulation.tokens,
                activeIndex: activeTokenIndex,
                inputLength: input.length,
                onActivate: handleActiveToken,
                onParams: handleParams,
                ...(simulation.error ? { error: simulation.error } : {}),
              },
            } as ExperimentNode;
          }
          case 'stream': {
            const data = node.data as TokenStreamNodeData;
            if (
              data.tokens === simulation.tokens &&
              data.activeIndex === activeTokenIndex &&
              data.onActivate === handleActiveToken
            ) {
              return node;
            }
            changed = true;
            return {
              ...node,
              data: {
                tokens: simulation.tokens,
                activeIndex: activeTokenIndex,
                onActivate: handleActiveToken,
              },
            } as ExperimentNode;
          }
          default:
            return node;
        }
      });
      return changed ? next : current;
    });
  }, [
    activeTokenIndex,
    definition,
    handleInput,
    handleLoadSample,
    handleParams,
    handleActiveToken,
    handleSelectSample,
    input,
    params,
    selectedSampleId,
    sourceSamples,
    setNodes,
    simulation.error,
    simulation.tokens,
  ]);

  const handleRemoveEdge = useCallback((edgeId: string) => {
    setRemovedEdges((current) => {
      const next = new Set(current);
      next.add(edgeId);
      return next;
    });
  }, []);

  const edges = useMemo(
    () =>
      BASE_EDGES.filter((edge) => !removedEdges.has(edge.id)).map((edge) => ({
        ...edge,
        data: { ...edge.data, onRemove: handleRemoveEdge },
        animated: playing,
        className: playing ? 'experiment-edge-active' : '',
      })),
    [handleRemoveEdge, playing, removedEdges],
  );

  const step = () => {
    if (!simulation.tokens.length) return;
    setPlaying(false);
    setActiveTokenIndex((current) => (current + 1) % simulation.tokens.length);
  };

  const togglePlaying = () => {
    if (!simulation.tokens.length) return;
    if (!playing && activeTokenIndex >= simulation.tokens.length - 1) setActiveTokenIndex(0);
    setPlaying((current) => !current);
  };

  return (
    <div
      className="experiment-project"
      data-testid="experiment-project"
      data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        fitView
        fitViewOptions={{ padding: flowFitPadding(sidebarCollapsed), maxZoom: 0.95 }}
        minZoom={0.48}
        maxZoom={1.35}
        defaultEdgeOptions={{
          style: { strokeWidth: 1.5 },
        }}
        proOptions={{ hideAttribution: true }}
        aria-label="Tokenizer simulation canvas"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.2} />
        <Panel position="top-left" className="experiment-library-panel nodrag">
          <LibraryPanel
            selectedId={selectedId}
            onSelect={handleSelect}
            collapsed={sidebarCollapsed}
            onToggle={() => setSidebarCollapsed((current) => !current)}
          />
        </Panel>
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(node) => {
            if (node.id === 'input') return '#4e8cff';
            if (node.id === 'engine') return '#6d5dfc';
            return '#5f6b7a';
          }}
        />
        <Controls position="bottom-left" showInteractive={false} />
        <FlowToolbar
          playing={playing}
          current={activeTokenIndex}
          total={simulation.tokens.length}
          sidebarCollapsed={sidebarCollapsed}
          onToggle={togglePlaying}
          onStep={step}
          onHome={onBack ?? goHome}
        />
        <Panel position="bottom-center" className="experiment-canvas-hint">
          Scroll to zoom · drag to pan · move any panel
        </Panel>
      </ReactFlow>
    </div>
  );
}

export function TokenizerLabPage({ onBack }: { onBack?: () => void }) {
  return (
    <ReactFlowProvider>
      <ExperimentFlow onBack={onBack} />
    </ReactFlowProvider>
  );
}
