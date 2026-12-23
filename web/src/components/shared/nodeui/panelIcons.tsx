import type { ReactNode } from 'react';
import { FileQuestionIcon } from 'lucide-react';
import { resolvePanelKind } from '@/core/panelAliases';
import { PANEL_ICONS } from './panelIconMap';

const PANEL_ICON = 'panel-kind-icon size-[var(--node-icon,1.125rem)]';
const PANEL_FALLBACK_ICON =
  'panel-kind-icon panel-kind-icon--fallback size-[var(--node-icon,1.125rem)]';

export { panelAccent } from '@/core/panelAccent';

/** The per-kind glyph, for chrome that lists nodes (e.g. the Add-panel menu). */
export function nodeIcon(kind: string): ReactNode {
  const Comp = PANEL_ICONS[kind] ?? PANEL_ICONS[resolvePanelKind(kind)] ?? FileQuestionIcon;
  const fallback = !PANEL_ICONS[kind] && !PANEL_ICONS[resolvePanelKind(kind)];
  return <Comp className={fallback ? PANEL_FALLBACK_ICON : PANEL_ICON} />;
}

/** Panel kind icon map — used by PanelNodeHeader. */
export function panelKindIcon(kind: string): ReactNode {
  return nodeIcon(kind);
}
