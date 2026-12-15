import { PUBLIC_ANIMATION_META } from './publicMeta';
import { createPublicImportedPlugin } from './publicImportedPlugin';

export const publicImportedPlugins = PUBLIC_ANIMATION_META.filter(
  (meta) => meta.group === 'imported',
).map(createPublicImportedPlugin);
