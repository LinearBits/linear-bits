import { useCallback, useEffect, useState } from 'react';
import type { Edge } from '@xyflow/react';
import {
  setPendingProblemDrop,
  consumePendingCanvasAddition,
  peekPendingCanvasAddition,
} from '@/store/canvas';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import type { PanelFlowNode } from '../nodes';
import { FIT_PADDING_FOCUS } from '../layout/layout';
import { FIT_VIEW_DURATION_MS } from '../ui/canvasTokens';
import type { UseCanvasStageWorkspaceOptions } from './useCanvasStageWorkspace';

/** Default position unless it collides with a panel; then just right of the content. */
function computeSmartPosition(
  existingNodes: PanelFlowNode[],
  defaultPos: { x: number; y: number },
  cardWidth = 600,
  cardHeight = 520,
): { x: number; y: number } {
  if (!existingNodes.length) return defaultPos;
  const overlaps = existingNodes.some((n) => {
    const nx = n.position.x;
    const ny = n.position.y;
    const nw = n.width ?? 500;
    const nh = n.height ?? 400;
    return (
      Math.abs(defaultPos.x - nx) < (cardWidth + nw) / 2 &&
      Math.abs(defaultPos.y - ny) < (cardHeight + nh) / 2
    );
  });
  if (!overlaps) return defaultPos;
  const maxX = Math.max(...existingNodes.map((n) => n.position.x + (n.width ?? 500)));
  const minY = Math.min(...existingNodes.map((n) => n.position.y));
  return { x: maxX + 40, y: Math.max(20, minY) };
}

export function useCanvasStageAssets({
  standalone,
  canModifyCanvas,
  wrapperRef,
  screenToFlowPosition,
  nodesRef,
  setNodes,
  setEdges,
  fitView,
  fitCanvas,
  requestFitCanvas,
  enterProblemInMode,
}: Pick<
  UseCanvasStageWorkspaceOptions,
  | 'standalone'
  | 'canModifyCanvas'
  | 'wrapperRef'
  | 'screenToFlowPosition'
  | 'nodesRef'
  | 'setNodes'
  | 'setEdges'
  | 'fitView'
  | 'fitCanvas'
  | 'requestFitCanvas'
  | 'enterProblemInMode'
>) {
  const [addAssetModalOpen, setAddAssetModalOpen] = useState(false);
  const [addAssetModalPosition, setAddAssetModalPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const openAddAssetModal = useCallback((flowPosition?: { x: number; y: number }) => {
    setAddAssetModalPosition(flowPosition ?? null);
    setAddAssetModalOpen(true);
  }, []);

  /** Smart-placed (or dropped) content card, then a focus zoom once it has measured. */
  const addCard = useCallback(
    (
      card: { kind: string; title: string; data: Record<string, string>; w: number; h: number },
      flowPosition?: { x: number; y: number },
    ) => {
      if (!canModifyCanvas) return;
      const r = wrapperRef.current?.getBoundingClientRect();
      const center = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 240, y: 240 };
      const defaultPos = screenToFlowPosition(center);
      const position =
        flowPosition ?? computeSmartPosition(nodesRef.current, defaultPos, card.w, card.h);
      const id = `${card.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const node: PanelFlowNode = {
        id,
        type: 'panel',
        position,
        data: { kind: card.kind, title: card.title, ...card.data, collapsed: false },
        width: card.w,
        height: card.h,
      };
      setNodes((nds) => [...nds, node]);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          fitView({
            padding: FIT_PADDING_FOCUS,
            duration: FIT_VIEW_DURATION_MS,
            nodes: [{ id }],
          });
        });
      });
    },
    [canModifyCanvas, wrapperRef, screenToFlowPosition, setNodes, fitView, nodesRef],
  );

  const addProblem = useCallback(
    (problemId: string, flowPosition?: { x: number; y: number }) =>
      addCard(
        { kind: 'problem-card', title: 'Problem', data: { problemId }, w: 600, h: 520 },
        flowPosition,
      ),
    [addCard],
  );

  const addScene = useCallback(
    (sceneId: string, flowPosition?: { x: number; y: number }) =>
      addCard(
        { kind: 'scene-card', title: 'Memory Palace Scene', data: { sceneId }, w: 640, h: 500 },
        flowPosition,
      ),
    [addCard],
  );

  const addAnimation = useCallback(
    (problemId: string, flowPosition?: { x: number; y: number }) =>
      addCard(
        {
          kind: 'animation-card',
          title: 'Algorithm Animation',
          data: { problemId },
          w: 640,
          h: 520,
        },
        flowPosition,
      ),
    [addCard],
  );

  const addArticle = useCallback(
    (articleId: string, flowPosition?: { x: number; y: number }) =>
      addCard(
        { kind: 'article-card', title: 'Concept Guide', data: { articleId }, w: 640, h: 520 },
        flowPosition,
      ),
    [addCard],
  );

  const addUnifiedTopicBundle = useCallback(
    (topicId: string, flowPosition?: { x: number; y: number }) => {
      if (!canModifyCanvas) return;
      const r = wrapperRef.current?.getBoundingClientRect();
      const center = r
        ? { x: r.left + r.width / 2 - 900, y: r.top + r.height / 2 - 260 }
        : { x: 100, y: 100 };
      const defaultPos = screenToFlowPosition(center);
      const basePos = flowPosition ?? computeSmartPosition(nodesRef.current, defaultPos, 1920, 520);
      const now = Date.now();
      const rand = Math.random().toString(36).slice(2, 6);

      const problemId = topicId;
      const sceneId =
        topicId.includes('two-pointer') || topicId.includes('two-sum')
          ? 'two-pointers'
          : topicId.includes('binary-search')
            ? 'binary-search'
            : topicId.includes('parenthes') || topicId.includes('stack')
              ? 'valid-parentheses'
              : topicId.includes('linked-list')
                ? 'linked-list-cycle'
                : 'two-pointers';

      const problemNodeId = `problem-card-${now}-${rand}`;
      const sceneNodeId = `scene-card-${now}-${rand}`;
      const animNodeId = `animation-card-${now}-${rand}`;

      const problemNode: PanelFlowNode = {
        id: problemNodeId,
        type: 'panel',
        position: { x: basePos.x, y: basePos.y },
        data: {
          kind: 'problem-card',
          title: 'Problem Description & Tests',
          problemId,
          collapsed: false,
        },
        width: 600,
        height: 520,
      };

      const sceneNode: PanelFlowNode = {
        id: sceneNodeId,
        type: 'panel',
        position: { x: basePos.x + 640, y: basePos.y },
        data: {
          kind: 'scene-card',
          title: 'Memory Palace Scene',
          sceneId,
          collapsed: false,
        },
        width: 640,
        height: 500,
      };

      const animNode: PanelFlowNode = {
        id: animNodeId,
        type: 'panel',
        position: { x: basePos.x + 1320, y: basePos.y },
        data: {
          kind: 'animation-card',
          title: 'Algorithm Animation',
          problemId,
          collapsed: false,
        },
        width: 640,
        height: 520,
      };

      const edge1: Edge = {
        id: `${problemNodeId}->${sceneNodeId}`,
        source: problemNodeId,
        target: sceneNodeId,
        type: 'removable',
        animated: true,
        data: {
          label: 'Mnemonic Anchor',
          pathType: 'bezier',
        },
      };

      const edge2: Edge = {
        id: `${sceneNodeId}->${animNodeId}`,
        source: sceneNodeId,
        target: animNodeId,
        type: 'removable',
        animated: true,
        data: {
          label: 'Step Simulation',
          pathType: 'bezier',
        },
      };

      setNodes((nds) => [...nds, problemNode, sceneNode, animNode]);
      setEdges((eds) => [...eds, edge1, edge2]);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          fitView({
            padding: FIT_PADDING_FOCUS,
            duration: FIT_VIEW_DURATION_MS,
            nodes: [{ id: problemNodeId }, { id: sceneNodeId }, { id: animNodeId }],
          });
        });
      });
    },
    [canModifyCanvas, wrapperRef, screenToFlowPosition, setNodes, setEdges, fitView, nodesRef],
  );

  const applyStarterTemplate = useCallback(
    (templateId: 'interview' | 'memory' | 'blank' | 'bundle') => {
      if (!canModifyCanvas) return;
      if (templateId === 'bundle') {
        addUnifiedTopicBundle('two-sum');
        return;
      }
      const r = wrapperRef.current?.getBoundingClientRect();
      const center = r
        ? { x: r.left + r.width / 2 - 400, y: r.top + r.height / 2 - 250 }
        : { x: 100, y: 100 };
      const basePos = screenToFlowPosition(center);
      const newNodes: PanelFlowNode[] = [];
      const now = Date.now();

      if (templateId === 'interview') {
        newNodes.push(
          {
            id: `problem-card-${now}`,
            type: 'panel',
            position: { x: basePos.x, y: basePos.y },
            data: {
              kind: 'problem-card',
              title: 'Problem',
              problemId: 'two-sum',
              collapsed: false,
            },
            width: 580,
            height: 520,
          },
          {
            id: `collab-code-${now}`,
            type: 'panel',
            position: { x: basePos.x + 620, y: basePos.y },
            data: { kind: 'collab-code', title: 'Collaborative Code', collapsed: false },
            width: 580,
            height: 520,
          },
          {
            id: `whiteboard-${now}`,
            type: 'panel',
            position: { x: basePos.x + 1240, y: basePos.y },
            data: { kind: 'whiteboard', title: 'Whiteboard', collapsed: false },
            width: 580,
            height: 520,
          },
        );
      } else if (templateId === 'memory') {
        newNodes.push(
          {
            id: `scene-card-${now}`,
            type: 'panel',
            position: { x: basePos.x, y: basePos.y },
            data: {
              kind: 'scene-card',
              title: 'Memory Room',
              sceneId: 'linear-search',
              collapsed: false,
            },
            width: 640,
            height: 500,
          },
          {
            id: `animation-card-${now}`,
            type: 'panel',
            position: { x: basePos.x + 680, y: basePos.y },
            data: {
              kind: 'animation-card',
              title: 'Algorithm Animation',
              problemId: 'two-sum',
              collapsed: false,
            },
            width: 640,
            height: 500,
          },
        );
      } else if (templateId === 'blank') {
        newNodes.push(
          {
            id: `whiteboard-${now}`,
            type: 'panel',
            position: { x: basePos.x, y: basePos.y },
            data: { kind: 'whiteboard', title: 'Whiteboard', collapsed: false },
            width: 620,
            height: 520,
          },
          {
            id: `notes-${now}`,
            type: 'panel',
            position: { x: basePos.x + 660, y: basePos.y },
            data: { kind: 'notes', title: 'Scratchpad Notes', collapsed: false },
            width: 440,
            height: 520,
          },
        );
      }

      if (newNodes.length) {
        setNodes(newNodes);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => fitCanvas());
        });
      }
    },
    [canModifyCanvas, wrapperRef, screenToFlowPosition, setNodes, fitCanvas, addUnifiedTopicBundle],
  );

  const onProblemDrop = useCallback(
    (itemId: string, position: { x: number; y: number }) => {
      if (standalone) {
        addProblem(itemId, position);
        return;
      }
      setPendingProblemDrop(itemId, position);
      enterProblemInMode(itemId, 'visualize');
      requestFitCanvas();
    },
    [standalone, addProblem, enterProblemInMode, requestFitCanvas],
  );

  const onSceneDrop = useCallback(
    (sceneId: string, position: { x: number; y: number }) => {
      addScene(sceneId, position);
    },
    [addScene],
  );

  const onAnimationDrop = useCallback(
    (problemId: string, position: { x: number; y: number }) => {
      addAnimation(problemId, position);
    },
    [addAnimation],
  );

  const onArticleDrop = useCallback(
    (articleId: string, position: { x: number; y: number }) => {
      addArticle(articleId, position);
    },
    [addArticle],
  );

  const onBundleDrop = useCallback(
    (bundleTopicId: string, position: { x: number; y: number }) => {
      addUnifiedTopicBundle(bundleTopicId, position);
    },
    [addUnifiedTopicBundle],
  );

  // Consume any pending canvas additions queued from external pages or query params
  useEffect(() => {
    if (!canModifyCanvas) return;
    const peeked = peekPendingCanvasAddition();
    if (peeked?.target === 'ideas') {
      // Intended for Idea Board, do not consume on canvas stage
      return;
    }
    let pending = consumePendingCanvasAddition();
    if (!pending && typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      // On a problem page `item` is the page's own address, not a card to add: the
      // problem board replaced that card, and the focus zoom flew to empty canvas.
      const urlItem = (standalone && sp.get('item')) || sp.get('addProblem');
      if (urlItem) {
        pending = { kind: 'problem', id: urlItem };
        if (standalone) sp.delete('item');
        sp.delete('addProblem');
        const nextQuery = sp.toString();
        replaceAppUrl(
          window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash,
        );
      }
    }
    if (!pending) return;
    if (pending.kind === 'problem') {
      addProblem(pending.id, pending.position ?? undefined);
    } else if (pending.kind === 'scene') {
      addScene(pending.id, pending.position ?? undefined);
    } else if (pending.kind === 'animation') {
      addAnimation(pending.id, pending.position ?? undefined);
    } else if (pending.kind === 'article') {
      addArticle(pending.id, pending.position ?? undefined);
    } else if (pending.kind === 'bundle') {
      addUnifiedTopicBundle(pending.id, pending.position ?? undefined);
    }
  }, [
    standalone,
    canModifyCanvas,
    addProblem,
    addScene,
    addAnimation,
    addArticle,
    addUnifiedTopicBundle,
  ]);

  return {
    addAssetModalOpen,
    setAddAssetModalOpen,
    addAssetModalPosition,
    openAddAssetModal,
    addProblem,
    addScene,
    addAnimation,
    addArticle,
    addUnifiedTopicBundle,
    applyStarterTemplate,
    onProblemDrop,
    onSceneDrop,
    onAnimationDrop,
    onArticleDrop,
    onBundleDrop,
  };
}
