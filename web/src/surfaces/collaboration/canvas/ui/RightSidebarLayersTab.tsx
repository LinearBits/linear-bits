import { useMemo, useState } from 'react';
import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignEndHorizontalIcon,
  AlignEndVerticalIcon,
  AlignHorizontalDistributeCenterIcon,
  AlignStartHorizontalIcon,
  AlignStartVerticalIcon,
  AlignVerticalDistributeCenterIcon,
  CrosshairIcon,
  GitBranchIcon,
  LockIcon,
  SearchIcon,
  Trash2Icon,
  UnlockIcon,
} from 'lucide-react';
import { useBoard, useBoardStore } from '@/surfaces/collaboration/board';
import { useWorkspaceCanvasHud } from '@/store/workspace';
import { useCanModifyCanvas } from '@/lib/canvas/canvasActions';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { PanelNodeData } from '@/lib/canvas/panelFlowTypes';
import { nodeIcon } from '@/components/shared/nodeui/panelIcons';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { AlignKind } from '../layout/align';

interface LayerNodeSummary {
  id: string;
  label: string;
  kind: string;
  selected: boolean;
  locked: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

const ALIGN_ACTIONS: { kind: AlignKind; label: string; icon: typeof AlignStartVerticalIcon }[] = [
  { kind: 'left', label: 'Align left', icon: AlignStartVerticalIcon },
  { kind: 'hcenter', label: 'Align center', icon: AlignCenterVerticalIcon },
  { kind: 'right', label: 'Align right', icon: AlignEndVerticalIcon },
  { kind: 'top', label: 'Align top', icon: AlignStartHorizontalIcon },
  { kind: 'vmiddle', label: 'Align middle', icon: AlignCenterHorizontalIcon },
  { kind: 'bottom', label: 'Align bottom', icon: AlignEndHorizontalIcon },
];

export function RightSidebarLayersTab() {
  const [query, setQuery] = useState('');
  const board = useBoard();
  const hud = useWorkspaceCanvasHud();
  const canModify = useCanModifyCanvas();
  const collab = useCanvasCollabOptional();
  const canToggleLock = canModify && (!collab?.isCollaborating || collab.isHost);

  const nodes = useBoardStore((s) =>
    s.nodes.map((node): LayerNodeSummary => {
      const data = (node.data ?? {}) as PanelNodeData;
      const kind = typeof data.kind === 'string' ? data.kind : (node.type ?? 'panel');
      const label =
        (typeof data.title === 'string' && data.title.trim()) ||
        (typeof (data as { label?: unknown }).label === 'string' &&
          ((data as { label?: string }).label ?? '').trim()) ||
        kind;
      const abs = (node as { internals?: { positionAbsolute?: { x: number; y: number } } })
        .internals?.positionAbsolute;
      return {
        id: node.id,
        label,
        kind,
        selected: Boolean(node.selected),
        locked: Boolean(data.locked),
        x: abs?.x ?? node.position.x,
        y: abs?.y ?? node.position.y,
        w: node.measured?.width ?? node.width ?? 220,
        h: node.measured?.height ?? node.height ?? 140,
      };
    }),
  );

  const edgeCount = useBoardStore((s) => s.edges.length);
  const selectedIds = useMemo(() => nodes.filter((n) => n.selected).map((n) => n.id), [nodes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return nodes;
    return nodes.filter(
      (n) => n.label.toLowerCase().includes(q) || n.kind.toLowerCase().includes(q),
    );
  }, [nodes, query]);

  const jumpToNode = (node: LayerNodeSummary) => {
    board.setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
    void board.setCenter(node.x + node.w / 2, node.y + node.h / 2, { zoom: 1, duration: 220 });
  };

  const toggleLockNode = (id: string) => {
    if (!canToggleLock) return;
    board.setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== id) return n;
        const d = (n.data ?? {}) as PanelNodeData;
        return { ...n, data: { ...d, locked: !d.locked } };
      }),
    );
  };

  const deleteNode = (id: string) => {
    if (!canModify) return;
    const target = board.getNodes().find((n) => n.id === id);
    if ((target?.data as PanelNodeData)?.locked) return;
    board.setNodes((nds) => nds.filter((n) => n.id !== id));
    board.setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
  };

  const deleteSelected = () => {
    if (!canModify || !selectedIds.length) return;
    const drop = new Set(
      board
        .getNodes()
        .filter((n) => n.selected && !(n.data as PanelNodeData)?.locked)
        .map((n) => n.id),
    );
    if (!drop.size) return;
    board.setNodes((nds) => nds.filter((n) => !drop.has(n.id)));
    board.setEdges((eds) => eds.filter((e) => !drop.has(e.source) && !drop.has(e.target)));
  };

  return (
    <div className="flex flex-col gap-2 px-[var(--hpad)]">
      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-ink3"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search panels…"
          aria-label="Search canvas layers"
          className={cn(
            'h-7 w-full border border-edge bg-panel pl-7 pr-2 text-ink outline-none placeholder:text-ink3 focus:border-accent',
            RADIUS_CTRL,
            chromeText.xs,
          )}
        />
      </div>

      <div className={cn('flex items-center justify-between text-ink3', chromeText.tight)}>
        <span className="tabular-nums">
          {nodes.length} {nodes.length === 1 ? 'panel' : 'panels'} · {edgeCount}{' '}
          {edgeCount === 1 ? 'link' : 'links'}
        </span>
        {selectedIds.length > 0 ? (
          <span className="font-medium text-accent tabular-nums">
            {selectedIds.length} selected
          </span>
        ) : null}
      </div>

      {selectedIds.length >= 2 && hud?.tools ? (
        <div
          className="rounded-md border border-edge bg-panel2/60 p-1.5"
          role="group"
          aria-label="Bulk selection actions"
        >
          <div className="mb-1 flex items-center justify-between">
            <span className={cn('font-medium text-ink2', chromeText.tight)}>
              Align &amp; distribute
            </span>
            {canModify ? (
              <button
                tabIndex={0}
                type="button"
                onClick={deleteSelected}
                aria-label="Delete selected panels"
                className={cn(
                  'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-ink3 transition-colors hover:bg-panel hover:text-bad',
                  chromeText.tight,
                )}
              >
                <Trash2Icon className="h-3 w-3" />
                Delete
              </button>
            ) : null}
          </div>
          <div className="grid grid-cols-6 gap-0.5">
            {ALIGN_ACTIONS.map((a) => {
              const Icon = a.icon;
              return (
                <button
                  tabIndex={0}
                  key={a.kind}
                  type="button"
                  title={a.label}
                  aria-label={a.label}
                  onClick={() => hud.tools.onAlign(a.kind)}
                  className={cn(
                    'grid h-6 place-items-center text-ink2 transition-colors hover:bg-panel hover:text-ink',
                    RADIUS_CTRL,
                  )}
                >
                  <Icon className="h-3 w-3" />
                </button>
              );
            })}
          </div>
          {selectedIds.length >= 3 ? (
            <div className="mt-1 grid grid-cols-2 gap-0.5">
              <button
                tabIndex={0}
                type="button"
                onClick={() => hud.tools.onDistribute('h')}
                className={cn(
                  'inline-flex h-6 items-center justify-center gap-1 text-ink2 transition-colors hover:bg-panel hover:text-ink',
                  RADIUS_CTRL,
                  chromeText.tight,
                )}
              >
                <AlignHorizontalDistributeCenterIcon className="h-3 w-3" />
                Distribute H
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => hud.tools.onDistribute('v')}
                className={cn(
                  'inline-flex h-6 items-center justify-center gap-1 text-ink2 transition-colors hover:bg-panel hover:text-ink',
                  RADIUS_CTRL,
                  chromeText.tight,
                )}
              >
                <AlignVerticalDistributeCenterIcon className="h-3 w-3" />
                Distribute V
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <p className={cn('py-3 text-center text-ink3', chromeText.xs)}>
          {nodes.length === 0 ? 'No panels on this canvas yet.' : 'No matching panels.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5" aria-label="Canvas layers">
          {filtered.map((node) => (
            <li
              key={node.id}
              className={cn(
                'group flex items-center gap-1 border px-1.5 py-1 transition-colors',
                RADIUS_CTRL,
                node.selected
                  ? 'border-accent/60 bg-accentbg text-ink'
                  : 'border-transparent hover:border-edge hover:bg-panel2/60 text-ink2',
              )}
            >
              <button
                tabIndex={0}
                type="button"
                onClick={() => jumpToNode(node)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                <span className="grid h-4 w-4 shrink-0 place-items-center text-ink3">
                  {nodeIcon(node.kind) ?? <GitBranchIcon className="h-3 w-3" />}
                </span>
                <span className={cn('min-w-0 flex-1 truncate font-medium', chromeText.xs)}>
                  {node.label}
                </span>
              </button>
              <button
                tabIndex={0}
                type="button"
                title="Focus panel"
                aria-label={`Focus ${node.label}`}
                onClick={() => jumpToNode(node)}
                className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink3 opacity-70 transition-opacity hover:bg-panel hover:text-ink group-hover:opacity-100"
              >
                <CrosshairIcon className="h-3 w-3" />
              </button>
              {canToggleLock ? (
                <button
                  tabIndex={0}
                  type="button"
                  title={node.locked ? 'Unlock panel' : 'Lock panel'}
                  aria-label={node.locked ? `Unlock ${node.label}` : `Lock ${node.label}`}
                  onClick={() => toggleLockNode(node.id)}
                  className={cn(
                    'grid h-5 w-5 shrink-0 place-items-center rounded transition-colors hover:bg-panel',
                    node.locked
                      ? 'text-accent'
                      : 'text-ink3 opacity-70 hover:text-ink group-hover:opacity-100',
                  )}
                >
                  {node.locked ? (
                    <LockIcon className="h-3 w-3" />
                  ) : (
                    <UnlockIcon className="h-3 w-3" />
                  )}
                </button>
              ) : null}
              {canModify && !node.locked ? (
                <button
                  tabIndex={0}
                  type="button"
                  title="Remove panel"
                  aria-label={`Remove ${node.label}`}
                  onClick={() => deleteNode(node.id)}
                  className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink3 opacity-60 transition-opacity hover:bg-panel hover:text-bad group-hover:opacity-100"
                >
                  <Trash2Icon className="h-3 w-3" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
