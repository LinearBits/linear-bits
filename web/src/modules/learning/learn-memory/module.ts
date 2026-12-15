import { BookOpen, BrainCircuit, DoorOpen, Film, Sparkles, Users } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-memory',
  suite: 'kernel',
  title: 'Memory House',
  description:
    'Explore Memory Rooms, review illustrated solutions in Scene Book and connect patterns with Mind Maps.',
  icon: DoorOpen,
  category: 'Learning',
  order: 30,
  scope: 'both',
  featureFlag: 'learn',
  backendModules: [],
  pages: [
    {
      path: '',
      href: '/learn/memory-rooms',
      title: 'Memory House',
      icon: DoorOpen,
      featureFlag: 'memory_rooms',
    },
    {
      path: 'scenes',
      href: '/learn/scenes',
      title: 'Scene Book',
      icon: Film,
      featureFlag: 'scenes',
    },
    {
      path: 'alphabet',
      href: '/learn/memory-alphabet',
      title: 'Memory Alphabet',
      icon: Sparkles,
      featureFlag: 'memory_alphabet',
    },
    {
      path: 'mind-maps',
      href: '/learn/mind-maps',
      title: 'Mind Maps',
      icon: BrainCircuit,
      featureFlag: 'mind_maps',
    },
    {
      path: 'city-cast',
      href: '/learn/pattern-verse',
      title: 'City Cast',
      icon: Users,
      featureFlag: 'pattern_verse',
    },
    {
      path: 'memory-language',
      href: '/learn/memory-language',
      title: 'BigO City',
      icon: BookOpen,
      featureFlag: 'memory_language',
    },
  ],
});
