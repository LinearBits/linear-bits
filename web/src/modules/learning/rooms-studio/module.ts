import { BoxIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

/**
 * 3D Rooms Studio: interactive Three.js diorama memory rooms for spatial
 * recall across algorithms and system design problems.
 */
export default defineModule({
  id: 'rooms-studio',
  suite: 'kernel',
  title: '3D Rooms Studio',
  description: 'Build interactive 3D rooms that illustrate how an algorithm works.',
  icon: BoxIcon,
  category: 'Learning',
  order: 86,
  scope: 'personal',
  access: 'adminTier',
  featureFlag: 'rooms_studio',
  backendModules: [],
  requires: ['learn'],
  commands: [
    {
      id: 'learning-rooms-studio-open',
      title: 'Open 2D/3D Worlds',
      subtitle: 'Explore interactive 3D memory rooms and diorama scenes',
      keywords: ['rooms', '3d', 'studio', 'memory', 'diorama', 'palace'],
      icon: BoxIcon,
      run: (host) => host.navigate('/learn/memory/worlds'),
    },
  ],
});
