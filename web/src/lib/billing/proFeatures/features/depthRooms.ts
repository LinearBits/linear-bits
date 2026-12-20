import { Layers } from 'lucide-react';
import { defineProFeature } from '../types';

export const depthRooms = defineProFeature({
  id: 'depth-rooms',
  group: 'practice',
  icon: Layers,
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
      body: 'Predict what breaks when a step changes, then check your reasoning.',
    },
    {
      title: 'Comparison solutions',
      body: 'Read a second complete solution and see when it is the better choice.',
    },
  ],
  steps: [
    'Open Memory Rooms and choose a problem.',
    'Walk the regular room first.',
    'Open its Depth Room for the code and the questions.',
  ],
  open: { page: 'learn-memory', to: '/rooms', label: 'Open Memory Rooms' },
});
