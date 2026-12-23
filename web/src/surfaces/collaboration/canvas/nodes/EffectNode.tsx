import { useCallback } from 'react';
import { Handle, Position, useReactFlow, type NodeProps } from '@xyflow/react';
import { PauseIcon, PlayIcon, Trash2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { getEffect, type EffectDataMap } from '../../../../effects/registry';
import { effectTraceSnippet } from '../../../../effects/registry';
import type { PanelRunState } from '../../../../core/panelRegistry';
import {
  Btn,
  NODE_W,
  nodeIconGlyph,
  nodeText,
  PanelHeader,
  PanelHeaderAction,
  PanelHeaderActions,
  PanelHeaderTitle,
} from '@/components/shared/nodeui';
import { handleDotClass, portHandleStyle } from '../edges/canvasHandles';
import { EffectControls } from '../../../../effects/components/EffectControls';
import { baseNodeSelectedClass, baseNodeSurfaceClass } from '../ui/BaseNode';

export interface EffectNodeData extends Record<string, unknown> {
  effectId: keyof EffectDataMap | string;
  effectData?: Record<string, unknown>;
  runState?: PanelRunState;
  title?: string;
  locked?: boolean;
}

export type EffectFlowNode = {
  id: string;
  type: 'effect';
  position: { x: number; y: number };
  data: EffectNodeData;
};

export function createEffectByType(
  effectId: string,
  position: { x: number; y: number },
): EffectFlowNode {
  const effect = getEffect(effectId);
  const nonce =
    globalThis.crypto?.randomUUID?.()?.slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return {
    id: `effect-${effectId}-${nonce}-${Date.now().toString(36)}`,
    type: 'effect',
    position,
    data: {
      effectId,
      effectData: effect ? { ...(effect.defaultData as object) } : {},
      title: effect?.meta.title ?? effectId,
      runState: 'paused',
    },
  };
}

export function EffectNode({ id, data, selected }: NodeProps<EffectFlowNode>) {
  const { setNodes, deleteElements } = useReactFlow();
  const effectId = data.effectId;
  const effect = getEffect(effectId);
  const runState = data.runState ?? 'paused';
  const snippet = effectTraceSnippet(effectId, data.effectData ?? {});

  const updateData = useCallback(
    (patch: Partial<EffectNodeData>) => {
      setNodes((nds) =>
        nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      );
    },
    [id, setNodes],
  );

  const toggleRun = () => {
    updateData({ runState: runState === 'running' ? 'paused' : 'running' });
  };

  const onEffectDataChange = (patch: Record<string, unknown>) => {
    updateData({ effectData: { ...(data.effectData ?? {}), ...patch } });
  };

  return (
    <div
      className={cn(
        'panel-node flex w-full flex-col overflow-visible',
        baseNodeSurfaceClass,
        Boolean(selected) && baseNodeSelectedClass,
        Boolean(selected) && 'selected',
      )}
      style={{ width: NODE_W }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className={handleDotClass}
        style={portHandleStyle(Position.Left)}
      />
      <PanelHeader className="panel-node-header px-[var(--node-px,0.75rem)]">
        <PanelHeaderTitle>{data.title ?? effect?.meta.title ?? effectId}</PanelHeaderTitle>
        <PanelHeaderActions className="panel-node-header__actions">
          <PanelHeaderAction
            onClick={toggleRun}
            title={runState === 'running' ? 'Pause chain' : 'Run chain'}
          >
            {runState === 'running' ? (
              <PauseIcon className={nodeIconGlyph} />
            ) : (
              <PlayIcon className={nodeIconGlyph} />
            )}
          </PanelHeaderAction>
          <PanelHeaderAction
            onClick={() => void deleteElements({ nodes: [{ id }] })}
            title="Delete"
          >
            <Trash2Icon className={nodeIconGlyph} />
          </PanelHeaderAction>
        </PanelHeaderActions>
      </PanelHeader>
      <div className="nodrag flex flex-col gap-[var(--node-gap,0.5rem)] px-[var(--node-px,0.75rem)] pb-[var(--node-py,0.75rem)]">
        <span className={cn('font-mono text-ink3', nodeText.xs)}>{snippet}</span>
        <EffectControls
          effectId={effectId}
          data={data.effectData ?? {}}
          onChange={onEffectDataChange}
        />
        <Btn variant="quiet" size="sm" onClick={() => updateData({ runState: 'stopped' })}>
          Stop chain
        </Btn>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className={handleDotClass}
        style={portHandleStyle(Position.Right)}
      />
    </div>
  );
}
