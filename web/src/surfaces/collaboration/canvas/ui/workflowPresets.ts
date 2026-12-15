import type { LayoutPreset } from '@/lib/canvas/layoutPrefs';
import type { CanvasMode } from '@/core';
import { NAMED_LAYOUT_PRESET_META, type NamedLayoutPreset } from '../layout/layoutPresets';

/** Built-in workflow presets — layout + mode actions (no encoded blob required). */
export interface WorkflowPresetAction {
  id: string;
  label: string;
  description: string;
  mode: CanvasMode;
  layoutPreset: LayoutPreset;
  /** Optional panels to ensure visible (removed list cleared for these). */
  ensurePanels?: string[];
}

function named(
  id: NamedLayoutPreset,
  mode: CanvasMode,
  ensurePanels?: string[],
): WorkflowPresetAction {
  const meta = NAMED_LAYOUT_PRESET_META[id];
  return {
    id,
    label: meta.label,
    description: meta.description,
    mode,
    layoutPreset: meta.layoutPreset,
    ...(ensurePanels !== undefined ? { ensurePanels } : {}),
  };
}

export const WORKFLOW_PRESET_ACTIONS: WorkflowPresetAction[] = [
  // Replay merged into the Inspector (diff) panel — ensure that instead.
  named('study', 'visualize', ['diff']),
  named('exam', 'visualize'),
  {
    id: 'compare',
    label: 'Compare',
    description: 'Visualizer with frame diff panel',
    mode: 'visualize',
    layoutPreset: 'Full',
    ensurePanels: ['diff'],
  },
  named('demo', 'visualize'),
  {
    id: 'reference',
    label: 'Reference',
    description: 'Reference panel (pattern · cheat sheet · hints) + glossary',
    mode: 'visualize',
    layoutPreset: 'TraceFocus',
    ensurePanels: ['pattern', 'glossary'],
  },
  {
    id: 'interview',
    label: 'Interview',
    description: 'Host shares a problem; candidate works in the workbench',
    mode: 'visualize',
    layoutPreset: 'Minimal',
    ensurePanels: ['workbench'],
  },
];
