import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ChevronRightIcon,
  FileTextIcon,
  FolderClosedIcon,
  FolderOpenIcon,
  Loader2Icon,
} from 'lucide-react';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { focusRing } from './typography';

export interface TreeNode {
  readonly id: string;
  readonly name: string;
  readonly description?: string | undefined;
  readonly icon?: ReactNode | undefined;
  readonly children?: readonly TreeNode[] | undefined;
  readonly isLoading?: boolean | undefined;
  readonly actions?: ReactNode | undefined;
}

export interface FlattenedTreeNode {
  readonly node: TreeNode;
  readonly depth: number;
  readonly isBranch: boolean;
  readonly isExpanded: boolean;
}

export function flattenTreeNodes(
  nodes: readonly TreeNode[],
  expandedIds: ReadonlySet<string>,
): FlattenedTreeNode[] {
  const out: FlattenedTreeNode[] = [];
  const walk = (list: readonly TreeNode[], depth: number) => {
    for (const node of list) {
      const isBranch = Array.isArray(node.children);
      const isExpanded = isBranch && expandedIds.has(node.id);
      out.push({ node, depth, isBranch, isExpanded });
      if (isExpanded && node.children && node.children.length > 0) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(nodes, 0);
  return out;
}

export interface TreeViewProps {
  readonly data: readonly TreeNode[];
  readonly selectedId?: string | null | undefined;
  readonly onSelect?: ((node: TreeNode) => void) | undefined;
  readonly defaultExpandedIds?: readonly string[] | undefined;
  readonly editingId?: string | null | undefined;
  readonly onRenameSubmit?: ((id: string, nextName: string) => void) | undefined;
  readonly ariaLabel?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * TreeView — dependency-free accessible tree explorer with indent guide lines,
 * keyboard arrow navigation, expand/collapse, selection rail, and inline rename.
 *
 * Adapted from Supabase `packages/ui/src/components/TreeView/TreeView.tsx`
 * (Apache-2.0).
 */
export function TreeView({
  data,
  selectedId,
  onSelect,
  defaultExpandedIds = [],
  editingId,
  onRenameSubmit,
  ariaLabel = 'Hierarchy tree',
  className,
}: TreeViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(defaultExpandedIds));
  const [draftName, setDraftName] = useState('');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const editInputRef = useRef<HTMLInputElement>(null);
  /** Set once a rename is submitted or cancelled so the unmount blur cannot submit it again. */
  const renameSettledRef = useRef(false);

  const visible = flattenTreeNodes(data, expanded);

  /** Exactly one tab stop: the last focused row, else the selected row, else the first row. */
  const tabStopId =
    (focusedId && visible.some((item) => item.node.id === focusedId) ? focusedId : null) ??
    (selectedId && visible.some((item) => item.node.id === selectedId) ? selectedId : null) ??
    visible[0]?.node.id ??
    null;

  useEffect(() => {
    if (!editingId) return;
    renameSettledRef.current = false;
    const match = visible.find((item) => item.node.id === editingId)?.node;
    if (match) setDraftName(match.name);
    const timer = window.setTimeout(() => editInputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const settleRename = (id: string, nextName: string) => {
    if (renameSettledRef.current) return;
    renameSettledRef.current = true;
    onRenameSubmit?.(id, nextName);
  };

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const focusIndex = (idx: number) => {
    const entry = visible[idx];
    if (!entry) return;
    setFocusedId(entry.node.id);
    rowRefs.current.get(entry.node.id)?.focus();
  };

  const parentIndexOf = (idx: number): number => {
    const depth = visible[idx]?.depth ?? 0;
    for (let i = idx - 1; i >= 0; i -= 1) {
      if ((visible[i]?.depth ?? 0) < depth) return i;
    }
    return -1;
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    idx: number,
    item: FlattenedTreeNode,
  ) => {
    if (editingId === item.node.id || event.target !== event.currentTarget) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focusIndex(Math.min(visible.length - 1, idx + 1));
        return;
      case 'ArrowUp':
        event.preventDefault();
        focusIndex(Math.max(0, idx - 1));
        return;
      case 'Home':
        event.preventDefault();
        focusIndex(0);
        return;
      case 'End':
        event.preventDefault();
        focusIndex(visible.length - 1);
        return;
      case 'ArrowRight':
        if (!item.isBranch) return;
        event.preventDefault();
        if (!item.isExpanded) toggleExpand(item.node.id);
        else if ((item.node.children?.length ?? 0) > 0) focusIndex(idx + 1);
        return;
      case 'ArrowLeft': {
        event.preventDefault();
        if (item.isBranch && item.isExpanded) {
          toggleExpand(item.node.id);
          return;
        }
        const parentIdx = parentIndexOf(idx);
        if (parentIdx >= 0) focusIndex(parentIdx);
        return;
      }
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (item.isBranch) toggleExpand(item.node.id);
        onSelect?.(item.node);
        return;
      default:
    }
  };

  return (
    <div role="tree" aria-label={ariaLabel} className={cn('flex flex-col py-1', className)}>
      {visible.map((item, idx) => {
        const { node, depth, isBranch, isExpanded } = item;
        const isSelected = selectedId === node.id;
        const isEditing = editingId === node.id;

        return (
          <div
            key={node.id}
            ref={(el) => {
              if (el) rowRefs.current.set(node.id, el);
              else rowRefs.current.delete(node.id);
            }}
            role="treeitem"
            aria-level={depth + 1}
            aria-expanded={isBranch ? isExpanded : undefined}
            aria-selected={isSelected}
            aria-busy={node.isLoading || undefined}
            tabIndex={node.id === tabStopId ? 0 : -1}
            title={node.description ? `${node.name}\n${node.description}` : node.name}
            onFocus={(e) => {
              if (e.target === e.currentTarget) setFocusedId(node.id);
            }}
            onClick={() => {
              setFocusedId(node.id);
              if (isBranch) toggleExpand(node.id);
              onSelect?.(node);
            }}
            onKeyDown={(e) => handleKeyDown(e, idx, item)}
            style={{ paddingInlineStart: 12 + depth * 18 }}
            className={cn(
              focusRing,
              chromeText.sm,
              'group relative flex h-7 cursor-pointer items-center justify-between gap-2 pe-2 select-none transition-colors hover:bg-surface-100',
              isSelected ? 'bg-surface-200 font-medium text-ink' : 'text-ink2',
            )}
          >
            {Array.from({ length: depth }, (_, i) => (
              <span
                key={i}
                aria-hidden="true"
                style={{ insetInlineStart: 12 + i * 18 + 7 }}
                className="pointer-events-none absolute inset-y-0 w-px bg-border-default"
              />
            ))}
            {isSelected && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 start-0 w-0.5 bg-ink"
              />
            )}

            <div className="flex min-w-0 flex-1 items-center gap-2">
              {isBranch ? (
                <>
                  {node.isLoading ? (
                    <Loader2Icon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 animate-spin text-ink3"
                    />
                  ) : (
                    <ChevronRightIcon
                      aria-hidden="true"
                      className={cn(
                        'size-3.5 shrink-0 text-ink3 transition-transform duration-150 motion-reduce:transition-none',
                        isExpanded && 'rotate-90',
                      )}
                    />
                  )}
                  {isExpanded ? (
                    <FolderOpenIcon aria-hidden="true" className="size-4 shrink-0 text-ink3" />
                  ) : (
                    <FolderClosedIcon aria-hidden="true" className="size-4 shrink-0 text-ink3" />
                  )}
                </>
              ) : (
                <span className="inline-flex size-4 shrink-0 items-center justify-center text-ink3">
                  {node.icon ?? <FileTextIcon aria-hidden="true" className="size-3.5" />}
                </span>
              )}

              {isEditing ? (
                <form
                  className="min-w-0 flex-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    settleRename(node.id, draftName.trim() || node.name);
                  }}
                >
                  <input
                    ref={editInputRef}
                    tabIndex={0}
                    type="text"
                    aria-label={`Rename ${node.name}`}
                    value={draftName}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => settleRename(node.id, draftName.trim() || node.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        settleRename(node.id, node.name);
                      }
                    }}
                    className={cn(
                      chromeText.xs,
                      'h-5 w-full rounded-xs border border-border-control bg-field px-1.5 text-ink focus:outline-none',
                    )}
                  />
                </form>
              ) : (
                <span className="truncate">{node.name}</span>
              )}
            </div>

            {!isEditing && node.actions && (
              // Row actions are their own controls: clicks and keys must not select or toggle the row.
              <div
                className="shrink-0"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                {node.actions}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
