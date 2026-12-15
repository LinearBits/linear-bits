import { Building2, Cpu, Dumbbell, ListChecks, Smartphone, Swords } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-practice',
  suite: 'kernel',
  title: 'Practice & Dojo',
  description: 'Structured practice plans, Recall Dojo drills, mobile swipe, and tech guides.',
  icon: ListChecks,
  category: 'Learning',
  order: 20,
  scope: 'both',
  featureFlag: 'learn',
  backendModules: [],
  pages: [
    {
      path: '',
      href: '/learn/plans',
      title: 'Practice Plans',
      icon: ListChecks,
      featureFlag: 'plans',
    },
    {
      path: 'dojo',
      href: '/learn/dojo',
      title: 'Memory Dojo',
      icon: Dumbbell,
      featureFlag: 'dojo',
    },
    {
      path: 'mobile',
      href: '/learn/mobile',
      title: 'Mobile Swipe',
      icon: Smartphone,
      featureFlag: 'mobile',
    },
    {
      path: 'tech',
      href: '/learn/tech',
      title: 'Full-Stack Hub',
      icon: Cpu,
      featureFlag: 'tech',
    },
    { path: 'company-prep', href: '/company-prep', title: 'Company Prep', icon: Building2 },
    { path: 'duel', href: '/dojo/duel', title: 'Dojo Duel', icon: Swords, featureFlag: 'dojo' },
  ],
});
