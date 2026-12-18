import { BookOpen, Box, BrainCircuit, DoorOpen, Sparkles } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-memory',
  suite: 'kernel',
  title: 'Memory System',
  description:
    'Consolidated visual learning workspace: Grammar & Cipher, Memory House & Scenes, 2D/3D Worlds, Mind Maps & Alphabet.',
  icon: DoorOpen,
  category: 'Learning',
  order: 30,
  scope: 'both',
  featureFlag: 'learn',
  backendModules: [],
  pages: [
    {
      path: '',
      href: '/learn/memory',
      title: 'Grammar & Cast',
      icon: BookOpen,
      featureFlag: 'memory_language',
    },
    {
      path: 'rooms',
      href: '/learn/memory/rooms',
      title: 'Rooms & Scenes',
      icon: DoorOpen,
      featureFlag: 'memory_rooms',
    },
    {
      path: 'worlds',
      href: '/learn/memory/worlds',
      title: '2D/3D Worlds',
      icon: Box,
      featureFlag: 'rooms_studio',
    },
    {
      path: 'recall',
      href: '/learn/memory/recall',
      title: 'Mind Maps',
      icon: BrainCircuit,
      featureFlag: 'mind_maps',
    },
    {
      path: 'alphabet',
      href: '/learn/memory/recall?view=alphabet',
      title: 'Memory Alphabet',
      icon: Sparkles,
      featureFlag: 'memory_alphabet',
    },
  ],
});
