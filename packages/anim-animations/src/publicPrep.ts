import { PUBLIC_ANIMATION_META } from './publicMeta';
import { createPublicPrepPlugin } from './publicPrepPlugin';

export const publicPrepPlugins = PUBLIC_ANIMATION_META.filter((meta) => meta.group === 'prep').map(
  createPublicPrepPlugin,
);
