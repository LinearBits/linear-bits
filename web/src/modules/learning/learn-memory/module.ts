import { BookOpenIcon, BoxIcon, BrainCircuitIcon, DoorOpenIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-memory',
  suite: 'kernel',
  title: 'Memory System',
  description:
    'Consolidated visual learning workspace: Grammar & Cipher, Memory House & Scenes, 2D/3D Worlds, Mind Maps & Alphabet.',
  icon: DoorOpenIcon,
  category: 'Learning',
  order: 30,
  scope: 'both',
  basePath: '/learn/memory',
  featureFlag: 'learn',
  backendModules: [],
  pages: [
    {
      path: '',
      href: '/learn/memory',
      title: 'Grammar',
      icon: BookOpenIcon,
      featureFlag: 'memory_language',
    },
    {
      path: 'rooms',
      href: '/learn/memory/rooms',
      title: 'Rooms & Scenes',
      icon: DoorOpenIcon,
      featureFlag: 'memory_rooms',
    },
    {
      path: 'worlds',
      href: '/learn/memory/worlds',
      title: '2D/3D Worlds',
      icon: BoxIcon,
      featureFlag: 'rooms_studio',
    },
    {
      path: 'recall',
      href: '/learn/memory/recall',
      title: 'Mind Maps & Alphabet',
      icon: BrainCircuitIcon,
      featureFlag: 'mind_maps',
    },
  ],
});
