import { createContext, useContext, useMemo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

type SortableHandle = Pick<
  ReturnType<typeof useSortable>,
  'attributes' | 'listeners' | 'setActivatorNodeRef'
>;

const SortableHandleContext = createContext<SortableHandle | null>(null);

export function SortableRow({
  id,
  className,
  children,
  handle = false,
}: {
  id: string;
  className?: string;
  children: ReactNode;
  /**
   * When true, drag activation moves off the row onto a nested SortableGrip.
   * Without a dedicated activator node, dnd-kit's KeyboardSensor claims every
   * Enter/Space that bubbles from child controls (buttons inside the row go dead).
   */
  handle?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : undefined,
  };
  const rowClassName = cn('nodrag nopan', className, isDragging && 'z-10');

  const handleValue = useMemo(
    () => ({ attributes, listeners, setActivatorNodeRef }),
    [attributes, listeners, setActivatorNodeRef],
  );

  // The drag transform stays on the outer shell. The puzzle scales the inner
  // box, so a CSS zoom never multiplies the translate the pointer is tracking.
  const body = <div className="sortable-fit">{children}</div>;

  if (handle) {
    return (
      <SortableHandleContext.Provider value={handleValue}>
        <div ref={setNodeRef} style={style} className={rowClassName}>
          {body}
        </div>
      </SortableHandleContext.Provider>
    );
  }

  return (
    <div ref={setNodeRef} style={style} className={rowClassName} {...attributes} {...listeners}>
      {body}
    </div>
  );
}

/** Drag handle for a SortableRow rendered with `handle`; receives the dnd-kit activator. */
export function SortableGrip({ className, children }: { className?: string; children: ReactNode }) {
  const handle = useContext(SortableHandleContext);
  return (
    <div
      ref={handle?.setActivatorNodeRef}
      className={className}
      {...handle?.attributes}
      {...handle?.listeners}
    >
      {children}
    </div>
  );
}
