import { BoxIcon, ClapperboardIcon, FileEditIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-editorial',
  suite: 'kernel',
  title: 'Studios & Authoring',
  description: 'Create content in Articles Studio, 3D Rooms Studio and Animation Hub.',
  icon: FileEditIcon,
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
      icon: FileEditIcon,
      featureFlag: 'articles',
      access: 'adminTier',
    },
    {
      path: 'rooms-studio',
      href: '/learn/memory/worlds',
      title: '2D/3D Worlds',
      icon: BoxIcon,
      featureFlag: 'rooms_studio',
    },
    {
      path: 'animation-hub',
      href: '/learn/animation-hub',
      title: 'Animation Hub',
      icon: ClapperboardIcon,
      featureFlag: 'animation_hub',
      access: 'admin',
    },
  ],
});
