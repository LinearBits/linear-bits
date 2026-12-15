/**
 * Shared types for the block editor
 */
import React from 'react';

export interface Block {
  id: string;
  type: string;
  content: string;
  props?: Record<string, unknown>;
  [k: string]: unknown;
}

interface DragHandleProps extends React.HTMLAttributes<HTMLElement> {
  'data-rfd-drag-handle-draggable-id'?: string;
  'data-rfd-drag-handle-context-id'?: string;
  role?: string;
  tabIndex?: number;
  draggable?: boolean;
  onDragStart?: React.DragEventHandler;
}

export interface BlockComponentProps {
  block: Block;
  onUpdate: (updates: Partial<Block>) => void;
  onFocus?: () => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLElement>;
  onInput?: React.FormEventHandler<HTMLElement>;
  isActive?: boolean;
  isDark?: boolean;
  onImageUpload?: React.ChangeEventHandler<HTMLInputElement>;
}

export interface BlockProps extends BlockComponentProps {
  /** Every block in order, for its position and type: the content in it may be stale. */
  blocks?: Block[];
  blockIndex?: number;
  readOnly?: boolean;
  dragHandleProps?: DragHandleProps | null;
  onRemove?: () => void;
  onAdd?: (type?: string) => void;
  onDuplicate?: () => void;
  onAddComment?: () => void;
  /** Block types "Turn into" may offer; the host can't save the rest. */
  allowedTypes?: readonly string[] | undefined;
  /** The editor's scope: "Turn into" offers scoped plugins only in their own scope. */
  scope?: string | undefined;
}

export interface SlashMenuPosition {
  top: number;
  left: number;
}
