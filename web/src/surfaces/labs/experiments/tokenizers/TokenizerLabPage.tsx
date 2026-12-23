import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { DEFAULT_PARAMS, TOKENIZERS, type TokenizerId, type TokenizerParams } from './tokenizers';
import { simulateTokenizer } from './segment';
import { BASE_EDGES, EDGE_TYPES, FlowToolbar, NODE_TYPES } from './TokenizerFlowNodes';
import { LibraryPanel } from './TokenizerLibraryPanel';
import {
  SOURCE_SAMPLE_LIBRARY,
  flowFitPadding,
  type EngineNodeData,
  type ExperimentNode,
  type InputNodeData,
  type SourceSample,
  type TokenStreamNodeData,
} from './tokenizerLabTypes';
import './tokenizer-lab.css';
import '../experiments-chrome.css';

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
