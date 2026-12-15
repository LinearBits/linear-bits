import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { PanelNodeChrome } from './panelNodeChrome';
import type { CanvasMode } from './types';

type PanelCategory =
  | 'Visualize'
  | 'Practice'
  | 'Progress'
  | 'Reference'
  | 'Code'
  | 'Workspace'
  | 'Problem'
  | 'Effects'
  | 'Other';

export type PanelExtensionNodeTier = 'narrow' | 'standard' | 'wide' | 'board';

export interface PanelConfigEntry {
  id: string;
  title: string;
  category: PanelCategory;
  /** Default modes this panel can appear in. */
  modes: CanvasMode[];
  /** Shown by default (not ＋-menu only). */
  builtin?: boolean;
  /** Optional-only — hidden until added from sidebar. */
  optional?: boolean;
  /** Per-mode default when builtin/optional differ across modes. */
  modeFlags?: Partial<Record<CanvasMode, 'builtin' | 'optional'>>;
  /** Sidebar-only in visualize — not spawned as canvas nodes. */
  sidebarOnly?: boolean;
  /** Optional extension feature flag key gating panel availability. */
  flag?: string;
}

/** A canvas panel contributed by a platform module, normalized for the panel registry. */
export interface PanelExtensionDef {
  id: string;
  title: string;
  category: PanelCategory;
  modes: readonly CanvasMode[];
  icon: LucideIcon;
  size: { w: number; estH: number; cap?: number };
  tier: PanelExtensionNodeTier;
  accent?: string;
  optional?: boolean;
  builtin?: boolean;
  sidebarOnly?: boolean;
  modeFlags?: Partial<Record<CanvasMode, 'builtin' | 'optional'>>;
  chrome?: PanelNodeChrome;
  /** Feature flag key; when set, hides the panel while the flag is off. */
  flag?: string;
  loadBody: () => Promise<{ default: ComponentType }>;
}
