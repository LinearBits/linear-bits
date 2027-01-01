/**
 * Block Component
 * Renders individual blocks with drag handle and action menu
 */

import React, { memo, Suspense, Component, useState } from 'react';
import {
  PlusIcon,
  GripVerticalIcon,
  Trash2Icon,
  LayoutIcon,
  AlertTriangleIcon,
  CopyIcon,
  MessageSquareIcon,
  TerminalIcon,
  ChevronRightIcon,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from './ui/dropdown-menu';
import { BLOCK_TYPES } from './constants';
import type { BlockProps } from './types';
import { blockRegistry } from './blockRegistry';
import { isBlockLoadFailure, type LazyBlockRenderer } from './lazyBlockRenderer';

// ---------------------------------------------------------------------------
// Error boundary for individual block plugins — prevents a single broken plugin
// from crashing the whole editor.
// ---------------------------------------------------------------------------
interface PluginErrorBoundaryState {
  hasError: boolean;
  error?: Error | undefined;
}

type PluginErrorBoundaryProps = {
  blockType: string;
  children: React.ReactNode;
  onReset?: (error: Error | undefined) => void;
};

class PluginErrorBoundary extends Component<PluginErrorBoundaryProps, PluginErrorBoundaryState> {
  constructor(props: PluginErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): PluginErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[BlockEditor] Plugin "${this.props.blockType}" threw an error:`, error, info);
  }

  handleReset = () => {
    this.props.onReset?.(this.state.error);
    this.setState({ hasError: false, error: undefined });
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div className="my-2 px-4 py-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center justify-between gap-3 text-red-700 dark:text-red-300 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangleIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Block <code className="font-mono text-xs">{this.props.blockType}</code> failed to
              render.
            </span>
          </div>
          {this.props.onReset && (
            <button
              tabIndex={0}
              type="button"
              onClick={this.handleReset}
              className="shrink-0 px-2 py-1 rounded-md bg-red-100 dark:bg-red-800/40 hover:bg-red-200 dark:hover:bg-red-800/70 text-xs font-medium transition-colors"
            >
              Reset block
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Block Component - Renders a single block with controls
 */
const Block = ({
  block,
  blocks = [],
  blockIndex = 0,
  readOnly = false,
  isDark,
  isActive,
  dragHandleProps,
  onFocus,
  onKeyDown,
  onInput,
  onUpdate,
  onRemove,
  onDuplicate,
  onAdd,
  onAddComment,
  onImageUpload,
  allowedTypes,
  scope,
}: BlockProps) => {
  const plugin = blockRegistry.get(block.type);
  const [menuOpen, setMenuOpen] = useState(false);

  const renderContent = (): React.ReactNode => {
    if (plugin && plugin.Renderer) {
      const Component = plugin.Renderer;
      return (
        // Keyed by type so "Turn into" also recovers a crashed block. Reset after a
        // chunk that failed to load loads it again and leaves the block's data
        // alone; after the renderer itself threw, it keeps the text and puts the
        // plugin's own data back to its starting state.
        <PluginErrorBoundary
          key={block.type}
          blockType={block.type}
          onReset={(error) => {
            if (isBlockLoadFailure(error)) {
              (Component as Partial<LazyBlockRenderer<object>>).retryLoad?.();
              return;
            }
            onUpdate({
              props: plugin.createInitialData
                ? plugin.createInitialData()
                : { ...(plugin.props || {}) },
            });
          }}
        >
          <Suspense fallback={<div className="animate-pulse bg-muted rounded h-8 w-full" />}>
            <Component
              block={block}
              blocks={blocks}
              blockIndex={blockIndex}
              onUpdate={onUpdate}
              onFocus={onFocus}
              onKeyDown={onKeyDown}
              onInput={onInput}
              isActive={isActive}
              isDark={isDark}
              onImageUpload={onImageUpload}
            />
          </Suspense>
        </PluginErrorBoundary>
      );
    }

    return (
      <div className="py-2 px-3 text-red-500 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-md">
        Unknown block type: {block.type}
      </div>
    );
  };

  return (
    <div className="group/block flex items-start gap-1 relative rounded-md px-1 py-0.5 transition-colors duration-100">
      {/* Side controls */}
      {!readOnly && (
        <div
          className="block-side-controls absolute -left-[30px] top-[3px] opacity-0 group-hover/block:opacity-100 transition-all duration-100 flex items-center gap-px select-none"
          contentEditable={false}
        >
          <button
            tabIndex={0}
            type="button"
            className="p-0.5 text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 rounded transition-all"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onAdd?.(BLOCK_TYPES.PARAGRAPH)}
            aria-label="Add new block below"
            title="Add block (click or press Enter)"
          >
            <PlusIcon className="w-3 h-3" aria-hidden="true" />
          </button>
          <div
            {...(dragHandleProps ?? {})}
            // The menu trigger cancels pointerdown to open at once, and with it
            // the mousedown a drag starts from: it opens on click instead.
            onPointerDownCapture={(e) => e.stopPropagation()}
          >
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  tabIndex={0}
                  type="button"
                  className="p-0.5 text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 rounded cursor-grab active:cursor-grabbing transition-all"
                  onMouseDown={(e) => e.preventDefault()}
                  // A drag ends in a click the drag library cancels.
                  onClick={(e) => {
                    if (!e.defaultPrevented) setMenuOpen(true);
                  }}
                  aria-label="Drag to reorder or click for options"
                  title="⋮⋮ Drag or click for options"
                >
                  <GripVerticalIcon className="w-3 h-3" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              {menuOpen ? (
                <DropdownMenuContent
                  align="start"
                  className="w-52 p-1.5 block-editor-root block-editor-context-menu"
                >
                  <DropdownMenuLabel className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider px-2 py-1">
                    Actions
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => onDuplicate?.()} className="cursor-pointer">
                    <CopyIcon className="w-3.5 h-3.5 me-2" /> Duplicate block
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAddComment?.()} className="cursor-pointer">
                    <MessageSquareIcon className="w-3.5 h-3.5 me-2" /> Add Comment
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => onRemove?.()}
                    className="text-red-600 cursor-pointer"
                  >
                    <Trash2Icon className="w-3.5 h-3.5 me-2" /> Delete block
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-700/50 my-1 h-px" />
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="cursor-pointer flex items-center justify-between gap-2">
                      <div className="flex items-center">
                        <LayoutIcon className="w-3.5 h-3.5 me-2" /> Turn into
                      </div>
                      <ChevronRightIcon
                        className="w-3.5 h-3.5 ms-auto opacity-60 shrink-0"
                        aria-hidden="true"
                      />
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-48 max-h-72 overflow-y-auto p-1 block-editor-root block-editor-context-menu">
                      {blockRegistry
                        .getAll()
                        .filter(
                          (p) =>
                            p.canTurnInto !== false &&
                            p.offered !== false &&
                            (!p.scope || p.scope === scope) &&
                            (!allowedTypes || allowedTypes.includes(p.type)),
                        )
                        .map((plugin) => {
                          const hasValidIcon =
                            plugin.icon &&
                            (typeof plugin.icon === 'function' ||
                              (typeof plugin.icon === 'object' && 'render' in plugin.icon));
                          return (
                            <DropdownMenuItem
                              key={plugin.type}
                              onClick={() => {
                                const nextProps = plugin.createInitialData
                                  ? plugin.createInitialData()
                                  : { ...(plugin.props || {}) };
                                if (
                                  typeof block.props?.indent === 'number' &&
                                  block.props.indent > 0 &&
                                  !('indent' in nextProps)
                                ) {
                                  nextProps.indent = block.props.indent;
                                }
                                onUpdate({
                                  type: plugin.type,
                                  props: nextProps,
                                });
                              }}
                              className="cursor-pointer flex items-center"
                            >
                              {hasValidIcon ? (
                                <plugin.icon className="w-3.5 h-3.5 me-2 shrink-0" />
                              ) : React.isValidElement(plugin.icon) ? (
                                <span className="me-2 shrink-0">{plugin.icon}</span>
                              ) : (
                                <TerminalIcon className="w-3.5 h-3.5 me-2 shrink-0" />
                              )}
                              <span className="truncate">{plugin.label}</span>
                            </DropdownMenuItem>
                          );
                        })}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                </DropdownMenuContent>
              ) : null}
            </DropdownMenu>
          </div>
        </div>
      )}
      <div
        className="flex-1 min-w-0 relative"
        style={{
          marginLeft: `${(typeof block.props?.indent === 'number' ? block.props.indent : 0) * 24}px`,
        }}
      >
        {renderContent() as React.ReactNode}
      </div>
      {Array.isArray(block.props?.comments) && block.props!.comments.length > 0 && (
        <div className="absolute inset-y-0 -end-8 flex items-center pr-2">
          <button
            tabIndex={0}
            className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 transition-colors shadow-sm"
            onClick={() => onAddComment?.()}
            title="View Comments"
          >
            <MessageSquareIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default memo(Block);
