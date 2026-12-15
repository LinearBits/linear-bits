import type { ComponentType } from 'react';
import type { EditorState } from 'draft-js';
import type { EditorPlugin } from '@draft-js-plugins/editor';

/** Typed contract for the Draft.js plugins this editor builds itself. */

/** Props every Draft UI component receives from the host editor. */
export interface DraftUIProps {
  /** Always returns the *current* editor state (never a stale closure). */
  getEditorState: () => EditorState;
  setEditorState: (state: EditorState) => void;
}

/**
 * Where a plugin's UI renders:
 *  - `toolbar`  → inline in the top toolbar row (buttons, selectors)
 *  - `overlay`  → floating layer inside the editor body (popovers,
 *                 inline toolbar, alignment tool, suggestion lists)
 */
type DraftUISlot = 'toolbar' | 'overlay';

/** A single piece of plugin UI with a stable, predictable position. */
export interface DraftUIComponent {
  id: string;
  slot: DraftUISlot;
  /** Lower renders first within its slot. Fixes unstable toolbar order. */
  order: number;
  render: ComponentType<DraftUIProps>;
}

/** What a plugin factory returns once instantiated. */
export interface DraftPluginInstance {
  plugin: EditorPlugin;
  /** Block decorator (focus / alignment / resizeable / drag-n-drop). */
  decorator?: unknown;
  ui?: DraftUIComponent[];
}

/** A plugin this editor instantiates. Exactly one factory is set. */
export interface CoreDraftPlugin {
  id: string;
  /**
   * Lower runs earlier. Decorator order must stay
   * resizeable, alignment, focus, then drag-and-drop.
   */
  order: number;
  create?: () => DraftPluginInstance;
  createWithDecorator?: (decorator: unknown) => DraftPluginInstance;
}
