import { Box } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

/**
 * 3D Rooms Studio: interactive Three.js diorama memory rooms for spatial
 * recall across algorithms and system design problems.
 */
export default defineModule({
  id: 'rooms-studio',
  suite: 'kernel',
  title: '3D Rooms Studio',
  description:
    'Explore and author 3D miniature diorama memory rooms with spatial anchors and recall cues.',
  icon: Box,
  category: 'Learning',
  order: 86,
  scope: 'personal',
  featureFlag: 'rooms_studio',
  basePath: '/learn/rooms-studio',
  backendModules: [],
  requires: ['learn'],
  commands: [
    {
      id: 'learning-rooms-studio-open',
      title: 'Open 3D Rooms Studio',
      subtitle: 'Explore interactive 3D memory rooms and diorama scenes',
      keywords: ['rooms', '3d', 'studio', 'memory', 'diorama', 'palace'],
      icon: Box,
      run: (host) => host.navigate('/learn/rooms-studio'),
    },
  ],
});
