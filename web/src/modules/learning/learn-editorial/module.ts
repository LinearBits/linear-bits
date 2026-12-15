import { Box, Clapperboard, FileEdit } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-editorial',
  suite: 'kernel',
  title: 'Studios & Authoring',
  description: 'Articles studio, 3D Rooms studio, and Animation Hub for platform staff.',
  icon: FileEdit,
  category: 'Learning',
  order: 80,
  scope: 'both',
  access: 'adminTier',
  backendModules: [],
  pages: [
    {
      path: '',
      href: '/learn/articles',
      title: 'Articles Studio',
      icon: FileEdit,
      featureFlag: 'articles',
      access: 'adminTier',
    },
    {
      path: 'rooms-studio',
      href: '/learn/rooms-studio',
      title: '3D Rooms Studio',
      icon: Box,
      featureFlag: 'rooms_studio',
    },
    {
      path: 'animation-hub',
      href: '/learn/animation-hub',
      title: 'Animation Hub',
      icon: Clapperboard,
      featureFlag: 'animation_hub',
      access: 'admin',
    },
  ],
});
