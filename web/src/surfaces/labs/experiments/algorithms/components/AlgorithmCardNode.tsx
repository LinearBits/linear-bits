import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Handle,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  BinaryIcon,
  GitBranchIcon,
  NetworkIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SparklesIcon,
  StepBackIcon,
  StepForwardIcon,
  Table2Icon,
  WaypointsIcon,
} from 'lucide-react';
import {
  buildAlgorithmScene,
  getAlgorithmFrameCount,
  getAlgorithmSamples,
  type AlgorithmKind,
  type AlgorithmSceneNode,
} from './algorithmScenes';
import { useStepPlayer } from '@/lib/canvas/useStepPlayer';
import { resizeTextScale, type BoxSize } from '@/lib/canvas/resizeTextScale';

type AlgorithmCardData = {
  kind: AlgorithmKind;
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  complexity: string[];
  accent: 'amber' | 'violet' | 'pink' | 'mint' | 'cyan';
};

export type AlgorithmFlowNode = Node<AlgorithmCardData, 'algorithm-card'>;

function SceneNode({ data, selected, width, height }: NodeProps<AlgorithmSceneNode>) {
  // The size the scene drew it at, taken when it is first resized; its text
  // grows with the box from there.
  const [natural, setNatural] = useState<BoxSize | null>(null);
  const textScale = resizeTextScale({ width, height }, natural);
  const accent =
    data.accent === 'amber'
      ? 'var(--warn)'
      : data.accent === 'pink'
        ? 'var(--bad)'
        : data.accent === 'mint'
          ? 'var(--good)'
          : data.accent === 'cyan'
            ? 'color-mix(in srgb, var(--good) 55%, var(--accent))'
            : 'var(--accent)';
  return (
    <div
      className={`algorithm-scene-node is-${data.shape} is-${data.accent} is-${data.state}`}
      style={{
        ['--experiment-accent' as string]: accent,
        ['--scene-text-scale' as string]: textScale,
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
      }}
    >
      <NodeResizer
        isVisible={selected}
        color="var(--experiment-accent)"
        minWidth={data.shape === 'array' ? 194 : data.shape === 'group' ? 92 : 58}
        minHeight={data.shape === 'array' ? 46 : 40}
        lineClassName="algorithm-scene-resize-line"
        handleClassName="algorithm-scene-resize-handle"
        onResizeStart={(_event, params) =>
          setNatural((current) => current ?? { width: params.width, height: params.height })
        }
      />
      <Handle id="target-top" type="target" position={Position.Top} />
      <Handle id="target-left" type="target" position={Position.Left} />
      {data.items ? (
        <span className="algorithm-scene-node__items">
          {data.items.map((item, index) => (
            <span
              key={`${item.label ?? 'item'}-${index}`}
              className={`algorithm-scene-node__item${item.tone ? ` is-${item.tone}` : ''}`}
              data-marker={item.marker}
            >
              {item.label ? <em>{item.label}</em> : null}
              <b>{item.value}</b>
            </span>
          ))}
        </span>
      ) : (
        <strong>{data.label}</strong>
      )}
      <small>{data.meta}</small>
      <Handle id="source-right" type="source" position={Position.Right} />
      <Handle id="source-bottom" type="source" position={Position.Bottom} />
    </div>
  );
}

const SCENE_NODE_TYPES = { 'scene-node': SceneNode };

function MiniAlgorithmCanvasInner({
  kind,
  step,
  sampleIndex,
}: {
  kind: AlgorithmKind;
  step: number;
  sampleIndex: number;
}) {
  const scene = useMemo(
    () => buildAlgorithmScene(kind, step, sampleIndex),
    [kind, sampleIndex, step],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState(scene.nodes);

  useEffect(() => {
    setNodes((current) => {
      const currentById = new Map(current.map((node) => [node.id, node]));
      return scene.nodes.map((next) => {
        const existing = currentById.get(next.id);
        return existing ? { ...existing, data: next.data } : next;
      });
    });
  }, [scene.nodes, setNodes]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={scene.edges}
      onNodesChange={onNodesChange}
      nodeTypes={SCENE_NODE_TYPES}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable
      zoomOnScroll={false}
      zoomOnPinch={false}
      panOnDrag={false}
      preventScrolling={false}
      fitView
      fitViewOptions={{ padding: 0.1, maxZoom: 1.1 }}
      proOptions={{ hideAttribution: true }}
      aria-label={`${kind} animated nested canvas`}
    >
      <Background variant={BackgroundVariant.Dots} gap={17} size={1} />
    </ReactFlow>
  );
}

function MiniAlgorithmCanvas({
  kind,
  step,
  sampleIndex,
}: {
  kind: AlgorithmKind;
  step: number;
  sampleIndex: number;
}) {
  return (
    <ReactFlowProvider key={`${kind}-${sampleIndex}`}>
      <MiniAlgorithmCanvasInner kind={kind} step={step} sampleIndex={sampleIndex} />
    </ReactFlowProvider>
  );
}

const ICONS = {
  heap: GitBranchIcon,
  'shortest-path': NetworkIcon,
  'dynamic-programming': Table2Icon,
  'duplicate-missing': BinaryIcon,
  'floyd-duplicate': WaypointsIcon,
};

export function AlgorithmCardNode({ data }: NodeProps<AlgorithmFlowNode>) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sampleIndex, setSampleIndex] = useState(0);
  const frameCount = getAlgorithmFrameCount(data.kind, sampleIndex);
  const samples = getAlgorithmSamples(data.kind);
  const scene = useMemo(
    () => buildAlgorithmScene(data.kind, step, sampleIndex),
    [data.kind, sampleIndex, step],
  );
  const Icon = ICONS[data.kind];

  const playerTick = useStepPlayer(frameCount, { intervalMs: 1050, playing });
  const lastTickRef = useRef(playerTick);

  useEffect(() => {
    if (lastTickRef.current === playerTick) return;
    lastTickRef.current = playerTick;
    if (!playing) return;
    const nextStep = Math.min(frameCount - 1, step + 1);
    setStep(nextStep);
    if (nextStep === frameCount - 1) setPlaying(false);
  }, [frameCount, playerTick, playing, step]);

  return (
    <article className={`experiment-console-card algorithm-card is-${data.accent}`}>
      <header className="experiment-console-card__head">
        <span className="experiment-console-card__index">{data.index}</span>
        <span className="experiment-console-card__icon">
          <Icon size={14} />
        </span>
        <span className="experiment-console-card__title">
          <small>{data.eyebrow}</small>
          <strong>{data.title}</strong>
        </span>
        <span className="experiment-console-card__status">
          <span /> live
        </span>
      </header>

      <div
        className={`algorithm-console-card__canvas algorithm-card-canvas is-${data.kind} nowheel nodrag`}
      >
        <MiniAlgorithmCanvas kind={data.kind} step={step} sampleIndex={sampleIndex} />
        <div className="algorithm-console-card__readout algorithm-card-canvas-readout">
          <span>
            <SparklesIcon size={11} /> {scene.status}
          </span>
          <strong>{scene.result}</strong>
        </div>
      </div>

      <div className="experiment-console-card__body algorithm-card-copy">
        {samples.length > 0 ? (
          <div className="algorithm-card-samples nodrag" aria-label="Sample input">
            {samples.map((sample, index) => (
              <button
                tabIndex={0}
                key={sample.id}
                type="button"
                className={index === sampleIndex ? 'is-active' : undefined}
                aria-pressed={index === sampleIndex}
                onClick={() => {
                  setPlaying(false);
                  setSampleIndex(index);
                  setStep(0);
                }}
              >
                {sample.label}
              </button>
            ))}
          </div>
        ) : null}
        <p className="experiment-console-card__copy algorithm-card-caption">
          {scene.caption ?? data.description}
        </p>
        <div className="algorithm-card-complexity">
          {data.complexity.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>

      <footer className="algorithm-console-card__controls algorithm-card-controls nodrag">
        <span className="algorithm-console-card__progress algorithm-card-progress">
          <span style={{ width: `${((step + 1) / frameCount) * 100}%` }} />
        </span>
        <span className="algorithm-console-card__step algorithm-card-step">
          {String(step + 1).padStart(2, '0')} / {String(frameCount).padStart(2, '0')}
        </span>
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setPlaying(false);
            setStep((current) => Math.max(0, current - 1));
          }}
          aria-label={`Previous step for ${data.title}`}
        >
          <StepBackIcon size={12} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            if (playing) {
              setPlaying(false);
              return;
            }
            if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
              setStep(frameCount - 1);
              return;
            }
            if (step >= frameCount - 1) setStep(0);
            setPlaying(true);
          }}
          aria-label={playing ? `Pause ${data.title}` : `Play ${data.title}`}
        >
          {playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setPlaying(false);
            setStep((current) => Math.min(frameCount - 1, current + 1));
          }}
          aria-label={`Step ${data.title}`}
        >
          <StepForwardIcon size={12} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            setPlaying(false);
            setStep(0);
          }}
          aria-label={`Reset ${data.title}`}
        >
          <RotateCcwIcon size={12} />
        </button>
      </footer>
    </article>
  );
}
