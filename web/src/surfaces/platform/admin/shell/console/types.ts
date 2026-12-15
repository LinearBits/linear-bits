import type { LucideIcon } from 'lucide-react';
import type { AdminInfo } from '@admin/shell/InfoPopover';

type AdminConsolePresetId = string;

export type AdminPanelData = {
  kind: string;
  title: string;
  accent: string;
};

export type AdminPanelNode = {
  id: string;
  data: AdminPanelData;
};

export type AdminChannelDef = {
  kind: string;
  label: string;
  icon: LucideIcon;
  accent: string;
  /**
   * Share of a column's leftover height, split between the panels that fill
   * (default 1). Ignored by a panel that sizes to its content.
   */
  weight?: number;
  /**
   * Whether the panel absorbs the column's leftover height. Set it on panels
   * that own a scrolling list, table, or tree; leave it off for forms and stat
   * stacks so they keep their natural height instead of being sliced to fit.
   */
  fill?: boolean;
};

type AdminColumnSpec = {
  kinds: string[];
  weight: number;
};

export type AdminLayoutPreset = {
  id: AdminConsolePresetId;
  label: string;
  columns: AdminColumnSpec[];
  /** What this layout is for, behind the eye button beside the view tabs. */
  info?: Omit<AdminInfo, 'related'>;
};
