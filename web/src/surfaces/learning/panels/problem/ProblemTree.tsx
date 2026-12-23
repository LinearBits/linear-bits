import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ChevronRightIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { nodeTextWrap } from '@/surfaces/collaboration/canvas';

type OpenMap = ReadonlySet<string>;

interface ProblemTreeContextValue {
  open: OpenMap;
  isOpen: (id: string) => boolean;
  toggle: (id: string) => void;
  setOpen: (id: string, next: boolean) => void;
  focusedId: string | null;
  setFocusedId: (id: string | null) => void;
  registerRow: (id: string, el: HTMLElement | null) => void;
  orderedIds: () => string[];
  treeId: string;
}

const ProblemTreeContext = createContext<ProblemTreeContextValue | null>(null);

function useProblemTree() {
  const ctx = useContext(ProblemTreeContext);
  if (!ctx) throw new Error('ProblemTreeNode must be used within ProblemTree');
  return ctx;
}

export function ProblemTree({
  children,
  defaultOpen,
  className,
  'aria-label': ariaLabel = 'Problem outline',
}: {
  children: ReactNode;
  defaultOpen?: Iterable<string>;
  className?: string;
  'aria-label'?: string;
}) {
  const treeId = useId();
  const [open, setOpenState] = useState<OpenMap>(() => new Set(defaultOpen ?? []));
  const focusedIdRef = useRef<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const orderRef = useRef<string[]>([]);
  const idIndexMap = useRef(new Map<string, number>());

  const isOpen = useCallback((id: string) => open.has(id), [open]);

  const setOpen = useCallback((id: string, next: boolean) => {
    setOpenState((prev) => {
      const has = prev.has(id);
      if (has === next) return prev;
      const copy = new Set(prev);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  }, []);

  const toggle = useCallback((id: string) => {
    setOpenState((prev) => {
      const copy = new Set(prev);
      if (copy.has(id)) copy.delete(id);
      else copy.add(id);
      return copy;
    });
  }, []);

  const setFocusedId = useCallback((id: string | null) => {
    focusedIdRef.current = id;
  }, []);

  const rebuildIndices = () => {
    idIndexMap.current.clear();
    for (let i = 0; i < orderRef.current.length; i++) {
      idIndexMap.current.set(orderRef.current[i]!, i);
    }
  };

  const registerRow = useCallback((id: string, el: HTMLElement | null) => {
    if (el) {
      rowRefs.current.set(id, el);
      if (!idIndexMap.current.has(id)) {
        orderRef.current.push(id);
        idIndexMap.current.set(id, orderRef.current.length - 1);
      }
    } else {
      rowRefs.current.delete(id);
      const idx = idIndexMap.current.get(id);
      if (idx !== undefined) {
        orderRef.current.splice(idx, 1);
        rebuildIndices();
      }
    }
  }, []);

  const orderedIds = useCallback(() => orderRef.current, []);

  const value = useMemo<ProblemTreeContextValue>(
    () => ({
      open,
      isOpen,
      toggle,
      setOpen,
      focusedId: focusedIdRef.current,
      setFocusedId,
      registerRow,
      orderedIds,
      treeId,
    }),
    [open, isOpen, toggle, setOpen, setFocusedId, registerRow, orderedIds, treeId],
  );

  const onKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
    // Leaf content (case tabs, guided words, inputs) owns its own arrow keys;
    // only a row or the tree itself moves between rows.
    const target = e.target as Element;
    if (
      e.defaultPrevented ||
      (target !== e.currentTarget && target.getAttribute('role') !== 'treeitem')
    ) {
      return;
    }
    const ids = orderRef.current;
    if (ids.length === 0) return;
    const currentId = focusedIdRef.current;
    const currentIdx = currentId != null ? (idIndexMap.current.get(currentId) ?? 0) : 0;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = Math.min(currentIdx + 1, ids.length - 1);
      const next = ids[nextIdx]!;
      focusedIdRef.current = next;
      rowRefs.current.get(next)?.focus();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIdx = Math.max(currentIdx - 1, 0);
      const next = ids[nextIdx]!;
      focusedIdRef.current = next;
      rowRefs.current.get(next)?.focus();
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      const next = ids[0]!;
      focusedIdRef.current = next;
      rowRefs.current.get(next)?.focus();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      const next = ids[ids.length - 1]!;
      focusedIdRef.current = next;
      rowRefs.current.get(next)?.focus();
    }
  }, []);

  return (
    <ProblemTreeContext.Provider value={value}>
      <div
        role="tree"
        aria-label={ariaLabel}
        id={treeId}
        className={cn('problem-tree', className)}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
    </ProblemTreeContext.Provider>
  );
}

export const ProblemTreeNode = memo(function ProblemTreeNode({
  id,
  label,
  depth = 0,
  last = false,
  activePath = false,
  icon: Icon,
  badge,
  meta,
  children,
  leaf,
  defaultOpen,
  forceOpen,
  onSelect,
  selected = false,
  muted = false,
  expandable,
  className,
}: {
  id: string;
  label: ReactNode;
  depth?: number;
  last?: boolean;
  activePath?: boolean;
  icon?: LucideIcon;
  badge?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
  leaf?: ReactNode;
  defaultOpen?: boolean;
  /** When true, keep this node expanded (e.g. selected example). */
  forceOpen?: boolean;
  onSelect?: () => void;
  selected?: boolean;
  muted?: boolean;
  /** Force expand/collapse chrome even when children are not yet mounted. */
  expandable?: boolean;
  className?: string;
}) {
  const { isOpen, toggle, setOpen, focusedId, setFocusedId, registerRow } = useProblemTree();
  const hasBody = children != null || leaf != null;
  const canExpand = expandable ?? hasBody;
  const expanded = canExpand && (forceOpen || isOpen(id));
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (defaultOpen || forceOpen) setOpen(id, true);
  }, [defaultOpen, forceOpen, id, setOpen]);

  useEffect(() => {
    registerRow(id, rowRef.current);
    return () => registerRow(id, null);
  }, [id, registerRow]);

  const onRowActivate = () => {
    onSelect?.();
    if (canExpand && !forceOpen) toggle(id);
    else if (canExpand && forceOpen && !isOpen(id)) setOpen(id, true);
    setFocusedId(id);
  };

  const onRowKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowActivate();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (canExpand && !expanded) setOpen(id, true);
      else onSelect?.();
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (canExpand && expanded && !forceOpen) setOpen(id, false);
    }
  };

  return (
    <div
      className={cn(
        'problem-tree-node',
        depth === 0 && 'problem-tree-node--root',
        last && 'problem-tree-node--last',
        activePath && 'problem-tree-node--active-path',
        selected && 'problem-tree-node--selected',
        muted && 'problem-tree-node--muted',
        className,
      )}
      style={{ '--pt-depth': depth } as CSSProperties}
      role="none"
    >
      <div
        ref={rowRef}
        role="treeitem"
        aria-expanded={canExpand ? expanded : undefined}
        aria-selected={selected || focusedId === id}
        tabIndex={focusedId === id || (focusedId == null && depth === 0) ? 0 : -1}
        className={cn(
          'problem-tree-row nodrag',
          selected && 'problem-tree-row--selected',
          activePath && 'problem-tree-row--active-path',
        )}
        onClick={onRowActivate}
        onFocus={() => setFocusedId(id)}
        onKeyDown={onRowKeyDown}
      >
        <span className="problem-tree-rail" aria-hidden />
        {canExpand ? (
          <span
            className={cn('problem-tree-chevron', expanded && 'problem-tree-chevron--open')}
            aria-hidden
          >
            <ChevronRightIcon className="h-3 w-3" strokeWidth={2.75} />
          </span>
        ) : (
          <span className="problem-tree-chevron problem-tree-chevron--spacer" aria-hidden />
        )}
        {Icon ? (
          <Icon className="problem-tree-icon h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
        ) : null}
        <span className={cn('problem-tree-label min-w-0 flex-1', nodeTextWrap)}>{label}</span>
        {badge}
        {meta}
      </div>
      {expanded && leaf != null && (
        <div className="problem-tree-leaf" role="group">
          {leaf}
        </div>
      )}
      {expanded && children != null && (
        <div className="problem-tree-group" role="group">
          {children}
        </div>
      )}
    </div>
  );
});

export function ProblemTreeBadge({ children }: { children: ReactNode }) {
  return <span className="problem-tree-badge">{children}</span>;
}
