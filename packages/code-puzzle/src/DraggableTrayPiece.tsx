import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@linearbits/design/ui/cn';

interface DraggableTrayPieceProps {
  id: string;
  className?: string;
  children: ReactNode;
}

export function DraggableTrayPiece({ id, className, children }: DraggableTrayPieceProps) {
  // dnd-kit defaults `attributes` to role="button" / tabIndex=0, which would add a
  // second tab stop per block above the inner role="option" that owns selection.
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    attributes: { role: 'presentation', tabIndex: -1 },
  });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.45 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      aria-grabbed={isDragging}
      className={cn('draggable-tray-piece', className, isDragging && 'tray-piece-dragging')}
      {...listeners}
      {...attributes}
    >
      {children}
    </div>
  );
}
