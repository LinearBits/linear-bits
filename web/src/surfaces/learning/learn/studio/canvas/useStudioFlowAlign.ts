import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { Node } from '@xyflow/react';
import {
  applyAlign,
  applyDistribute,
  type AlignKind,
  type PanelFlowNode,
} from '@/surfaces/collaboration/canvas';

/**
 * Align / distribute handlers for studio React Flow selection.
 * Encapsulates the PanelFlowNode cast so canvas components stay thin.
 */
export function useStudioFlowAlign(setNodes: Dispatch<SetStateAction<Node[]>>) {
  const alignSelection = useCallback(
    (kind: AlignKind) => {
      setNodes((current) => {
        const result = applyAlign(current as PanelFlowNode[], kind);
        return result as Node[];
      });
    },
    [setNodes],
  );
  const distributeSelection = useCallback(
    (axis: 'h' | 'v') => {
      setNodes((current) => {
        const result = applyDistribute(current as PanelFlowNode[], axis);
        return result as Node[];
      });
    },
    [setNodes],
  );
  return { alignSelection, distributeSelection };
}
