import { useCallback, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import type { Node } from '@xyflow/react';
import { PANEL_EXTENSION_IDS } from '@/core/panelExtensions';
import { getPanelConfig } from '@/core/panelRegistry';
import {
  isExtensionEnabled,
  packOwnerOf,
  type ExtensionFlagReader,
} from '@/lib/extensions/contributions';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { useSiteConfig } from '@/platform/config/siteConfigContext';

const EXTENSION_PANEL_IDS: ReadonlySet<string> = new Set(PANEL_EXTENSION_IDS);

/**
 * What a panel of a switched-off module carries in the board's view: invisible,
 * and out of reach of selection, Delete, dragging and keyboard focus. Hidden
 * alone was not enough: select-all marked it selected and Delete removed it.
 */
const SWITCHED_OFF = {
  hidden: true,
  selected: false,
  selectable: false,
  deletable: false,
  draggable: false,
  focusable: false,
} as const;

const SWITCHED_OFF_KEYS = Object.keys(SWITCHED_OFF) as (keyof typeof SWITCHED_OFF)[];

function isSwitchedOffPanel(node: Node, flags: ExtensionFlagReader): boolean {
  const kind = (node.data as { kind?: unknown } | undefined)?.kind;
  const config = getPanelConfig(typeof kind === 'string' && kind ? kind : node.id);
  if (!config || !EXTENSION_PANEL_IDS.has(config.id)) return false;
  return !isExtensionEnabled(packOwnerOf('panels', config.id), config.flag, flags);
}

function carriesSwitchedOff(node: Node): boolean {
  return SWITCHED_OFF_KEYS.every((key) => node[key] === SWITCHED_OFF[key]);
}

/**
 * Marks extension panel nodes hidden and inert while their flag or module is
 * off, so a default layout or a saved one never shows an empty panel. The
 * nodes stay in the layout and reappear when the module is switched back on.
 */
export function hideSwitchedOffExtensionPanels<T extends Node>(
  nodes: T[],
  flags: ExtensionFlagReader,
): T[] {
  if (!EXTENSION_PANEL_IDS.size) return nodes;
  let changed = false;
  const out = nodes.map((node) => {
    if (!isSwitchedOffPanel(node, flags) || carriesSwitchedOff(node)) return node;
    changed = true;
    return { ...node, ...SWITCHED_OFF };
  });
  return changed ? out : nodes;
}

/**
 * The inverse, for nodes headed back into graph state: a switched-off panel
 * keeps its stored node, so the view's flags never reach history, collab or a
 * saved layout, and an edit that reached it anyway (a re-tile) is dropped.
 */
function restoreSwitchedOffExtensionPanels<T extends Node>(
  next: T[],
  stored: readonly T[],
  flags: ExtensionFlagReader,
): T[] {
  if (!EXTENSION_PANEL_IDS.size) return next;
  let byId: Map<string, T> | undefined;
  let changed = false;
  const out = next.map((node) => {
    if (!node.hidden || !isSwitchedOffPanel(node, flags)) return node;
    changed = true;
    byId ??= new Map(stored.map((n) => [n.id, n]));
    const original = byId.get(node.id);
    if (original) return original;
    const copy: Partial<T> = { ...node };
    for (const key of SWITCHED_OFF_KEYS) delete copy[key];
    return copy as T;
  });
  return changed ? out : next;
}

/**
 * The board's nodes as every consumer but the stored layout sees them: panels
 * of a switched-off module hidden and inert. Reads go through the gate and
 * writes come back through its inverse, so layout helpers (guides, tile,
 * align, select-all) skip those panels and the gate is never stored. The
 * setter keeps one identity: effects that depend on it must not re-run when
 * the site config does.
 */
export function useGatedExtensionPanels<T extends Node>(
  stored: T[],
  setStored: Dispatch<SetStateAction<T[]>>,
): [T[], Dispatch<SetStateAction<T[]>>] {
  const { config, configTrusted } = useSiteConfig();
  const flags = useMemo<ExtensionFlagReader>(
    () => ({
      isFlagEnabled: (key) => isExtendedFeatureFlagEnabled(config, key, { configTrusted }),
    }),
    [config, configTrusted],
  );
  const flagsRef = useRef(flags);
  flagsRef.current = flags;
  const nodes = useMemo(() => hideSwitchedOffExtensionPanels(stored, flags), [stored, flags]);
  const setNodes = useCallback<Dispatch<SetStateAction<T[]>>>(
    (update) =>
      setStored((current) => {
        const gate = flagsRef.current;
        if (typeof update !== 'function') {
          return restoreSwitchedOffExtensionPanels(update, current, gate);
        }
        const view = hideSwitchedOffExtensionPanels(current, gate);
        const next = update(view);
        return next === view ? current : restoreSwitchedOffExtensionPanels(next, current, gate);
      }),
    [setStored],
  );
  return [nodes, setNodes];
}
