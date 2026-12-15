import { BackgroundVariant } from '@xyflow/react';
import type { ProblemPlugin } from '../../../core/types';
import type { Item } from '../../../content';
import type { BgVariant } from './layout/layout';

/**
 * Placeholder plugin for the standalone canvas, which has no algorithm behind it.
 *
 * This used to be cast through `unknown`, which hid the fact that it was missing
 * required members — so any shell code reaching for `plugin.View` or
 * `plugin.meta.difficulty` on a standalone canvas got `undefined` with the type
 * system asserting otherwise. Satisfying the contract for real keeps that honest.
 */
export const STUB_PLUGIN: ProblemPlugin<unknown, unknown> = {
  meta: {
    id: 'standalone',
    title: 'Canvas',
    difficulty: 'Easy',
    tags: [],
    summary: 'Freeform canvas with no problem attached.',
  },
  tabs: [],
  wires: {},
  inputs: [],
  record: () => [],
  View: () => null,
};

export const STUB_ITEM: Item = {
  id: 'canvas',
  kind: 'problem',
  title: 'Canvas',
  tags: [],
  status: 'todo',
  prereqs: [],
  courseId: '',
  topicId: '',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: ['canvas'],
  learningObjectives: ['Explore the canvas.'],
  contentVersion: 'v1',
};

/** React Flow background pattern for a saved canvas background pref ('none' renders no layer). */
export function backgroundVariantFor(bg: BgVariant): BackgroundVariant {
  return bg === 'lines'
    ? BackgroundVariant.Lines
    : bg === 'cross'
      ? BackgroundVariant.Cross
      : BackgroundVariant.Dots;
}

type BrowseRect = Pick<DOMRect, 'left' | 'top' | 'right' | 'width' | 'height'>;
type BrowseAnchor = { x: number; y: number; w?: number; h?: number };

// Where the command menu opens when a browse request has no trigger element
// (keyboard shortcut, or a caller that passed no rect), relative to the stage.
const BROWSE_FALLBACK = {
  consoleBar: (r: BrowseRect) => ({ x: r.right - 160, y: r.top + 8 }),
  studioSidebar: (r: BrowseRect) => ({ x: r.left + 12, y: r.top + 12 }),
  keyboard: (r: BrowseRect) => ({ x: r.left + r.width / 2 - 160, y: r.top + 8 }),
} satisfies Record<string, (r: BrowseRect) => BrowseAnchor>;

/**
 * Command-menu anchor for a "browse" request: the trigger's rect when there is
 * one, else the source's fallback spot on the stage (null when unmounted). The
 * stage rect is read lazily so a trigger-anchored open forces no extra layout.
 */
export function browseMenuAnchor(
  source: keyof typeof BROWSE_FALLBACK,
  trigger: BrowseRect | undefined,
  stageRect: () => BrowseRect | undefined,
): BrowseAnchor | null {
  if (trigger) return { x: trigger.left, y: trigger.top, w: trigger.width, h: trigger.height };
  const r = stageRect();
  return r ? BROWSE_FALLBACK[source](r) : null;
}
