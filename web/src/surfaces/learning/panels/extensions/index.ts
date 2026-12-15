import type { ComponentType } from 'react';
import { packOwnerOf } from '@/lib/extensions/contributions';
import { framedExtensionComponent } from '@/shell/extensions';
import {
  buildPanelExtensionMetadata,
  PANEL_EXTENSION_IDS,
  PANEL_EXTENSIONS,
} from '@/core/panelExtensions';
import type { PanelExtensionDef } from '@/core/panelExtensionTypes';

export { PANEL_EXTENSION_IDS };

export function buildPanelExtensionMaps(extensions: readonly PanelExtensionDef[]) {
  const metadata = buildPanelExtensionMetadata(extensions);
  const bodies: Record<string, ComponentType> = {};
  for (const ext of extensions) {
    const id = ext.id.trim();
    bodies[id] = framedExtensionComponent(
      ext.loadBody,
      packOwnerOf('panels', id) ?? id,
      ext.title,
      ext.flag,
    );
  }
  return { ...metadata, bodies };
}

export const PANEL_EXTENSION_BODIES: Record<string, ComponentType> =
  buildPanelExtensionMaps(PANEL_EXTENSIONS).bodies;
