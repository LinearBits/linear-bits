import { LayersIcon } from 'lucide-react';
import { defineProFeature } from '../types';

export const depthRooms = defineProFeature({
  id: 'depth-rooms',
  group: 'practice',
  icon: LayersIcon,
  title: 'Depth Rooms',
  tagline: 'Go past the picture: see which line of code each part of a room stands for.',
  entitlement: { kind: 'flag', key: 'depth_rooms' },
  free: 'Every regular Memory Room and the Scene Book.',
  pro: 'Code overlays, facts, cause-and-effect questions and comparison solutions inside the rooms.',
  details: [
    {
      title: 'Code overlays',
      body: 'Layer the solution over the scene to connect each object to the line it explains.',
    },
    {
      title: 'Cause-and-effect questions',
      body: 'See what breaks when a step changes, and hide the answers with Try it first.',
    },
    {
      title: 'Comparison solutions',
      body: 'Some rooms show a second way to solve the problem and when it is the better choice.',
    },
  ],
  steps: [
    'Open Memory Rooms and choose a problem.',
    'Walk the regular room first.',
    'Open the Depth tab for the rule, the questions and the code.',
  ],
  open: { page: 'learn-memory', to: '/rooms', label: 'Open Memory Rooms' },
  release: ['memory_rooms'],
});
