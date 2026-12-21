import type { LucideIcon } from 'lucide-react';
import {
  FocusIcon,
  Grid3x3Icon,
  MagnetIcon,
  MapIcon,
  Rows2Icon,
  Rows3Icon,
  TagsIcon,
} from 'lucide-react';
import type { ToolkitToolId } from '../../toolkit/toolkitCatalog';
import {
  DEFAULT_BOARD_APPEARANCE,
  type BoardAppearance,
  type BoardBackground,
  type BoardDensity,
} from '../ideaBoardAppearance';
import type {
  IdeaKind,
  IdeaLinkColor,
  IdeaLinkDash,
  IdeaLinkMarker,
  IdeaStatus,
} from '../ideaBoardDocument';
import type { IdeaLinkPath } from '../ideaBoardGeometry';
import { IDEA_COLOR_OPTIONS } from '../IdeaNodeTopPanel';
import { IDEA_CATALOG } from '../ideaNodeCatalog';

export type BoardSettingsTab =
  | 'canvas'
  | 'links'
  | 'pages'
  | 'shortcuts'
  | 'card'
  | 'section'
  | `kind:${IdeaKind}`
  | `tool:${ToolkitToolId}`;

export interface TabEntry {
  id: BoardSettingsTab;
  label: string;
  icon: LucideIcon;
  group: string;
  hint?: string | undefined;
}

/** Where `?` is a character, not the shortcut-map key. */
export const TEXT_ENTRY = 'input, textarea, select, [contenteditable="true"]';

export const BACKGROUNDS: { value: BoardBackground; label: string }[] = [
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'lines', label: 'Lines' },
  { value: 'space', label: 'Space' },
  { value: 'none', label: 'Plain' },
];

export const DENSITIES: { value: BoardDensity; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'comfortable', label: 'Comfortable', hint: 'Full cards', icon: Rows2Icon },
  { value: 'compact', label: 'Compact', hint: 'Header and a short body', icon: Rows3Icon },
  { value: 'mini', label: 'Mini', hint: 'Icon tile and label', icon: Grid3x3Icon },
];

export type CanvasToggleKey = keyof Pick<
  BoardAppearance,
  'snap' | 'minimap' | 'edgeLabels' | 'focusLinks'
>;

export const CANVAS_TOGGLES: {
  key: CanvasToggleKey;
  label: string;
  hint: string;
  icon: LucideIcon;
}[] = [
  {
    key: 'snap',
    label: 'Snap to grid',
    hint: 'Moves and resizes land on the grid',
    icon: MagnetIcon,
  },
  { key: 'minimap', label: 'Minimap', hint: 'Overview in the corner', icon: MapIcon },
  {
    key: 'edgeLabels',
    label: 'Link labels',
    hint: 'Names and weight badges on links',
    icon: TagsIcon,
  },
  {
    key: 'focusLinks',
    label: 'Focus links',
    hint: 'Dim cards not linked to the selection',
    icon: FocusIcon,
  },
];

export const DEFAULT_CANVAS_APPEARANCE: Pick<
  BoardAppearance,
  'background' | 'density' | CanvasToggleKey
> = {
  background: DEFAULT_BOARD_APPEARANCE.background,
  density: DEFAULT_BOARD_APPEARANCE.density,
  snap: DEFAULT_BOARD_APPEARANCE.snap,
  minimap: DEFAULT_BOARD_APPEARANCE.minimap,
  edgeLabels: DEFAULT_BOARD_APPEARANCE.edgeLabels,
  focusLinks: DEFAULT_BOARD_APPEARANCE.focusLinks,
};

export const CANVAS_DEFAULT_KEYS = Object.keys(
  DEFAULT_CANVAS_APPEARANCE,
) as (keyof typeof DEFAULT_CANVAS_APPEARANCE)[];

export const PATH_LABEL: Record<IdeaLinkPath, string> = {
  bezier: 'Curved',
  smoothstep: 'Rounded',
  step: 'Elbow',
  straight: 'Straight',
};

export const LINK_COLORS: { id: IdeaLinkColor; label: string; hex: string }[] = [
  { id: 'accent', label: 'Accent', hex: 'var(--accent)' },
  { id: 'ink', label: 'Ink', hex: 'var(--text-2)' },
  ...IDEA_COLOR_OPTIONS,
];

export const DASHES: { value: IdeaLinkDash; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
];

export const MARKERS: { value: IdeaLinkMarker; label: string }[] = [
  { value: 'end', label: 'One arrow' },
  { value: 'both', label: 'Both ends' },
  { value: 'none', label: 'No arrows' },
];

export const STATUSES: { value: IdeaStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'working', label: 'Working' },
  { value: 'done', label: 'Done' },
];

export const EDIT_HINT = {
  inline: 'Double-click or Enter edits it in place.',
  none: 'The card handles its own clicks.',
} as const;

/** Kinds whose content is the card's text, so one turns into another without loss. */
export const TEXT_KINDS: readonly IdeaKind[] = ['idea', 'question', 'decision', 'code'];

/** The catalog's one-line description for a kind (its first entry that makes one). */
export function kindDescription(kind: IdeaKind): string {
  return (
    IDEA_CATALOG.find((item) => item.action.type === 'note' && item.action.preset.kind === kind)
      ?.description ?? ''
  );
}
