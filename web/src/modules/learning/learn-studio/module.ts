import { Award, BarChart3, BookOpen, Code2, Compass, StickyNote } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-studio',
  suite: 'kernel',
  title: 'LinearBits Learn',
  description: 'Open Code Studio, browse courses and track your progress in My Learning.',
  icon: Code2,
  category: 'Learning',
  order: 10,
  scope: 'both',
  featureFlag: 'learn',
  backendModules: [],
  pages: [
    { path: '', href: '/learn/studio', title: 'Code Studio', icon: Code2 },
    { path: 'dashboard', href: '/learn', title: 'My Learning', icon: BookOpen },
    {
      path: 'map',
      href: '/learn/map',
      title: 'Courses',
      icon: Compass,
      featureFlag: 'learn',
    },
    {
      path: 'scratch',
      href: '/learn/scratch',
      title: 'My Scratch',
      icon: StickyNote,
      featureFlag: 'scratch',
    },
    {
      path: 'analytics',
      href: '/learn/analytics',
      title: 'Learning Analytics',
      icon: BarChart3,
      featureFlag: 'learning_analytics',
    },
    {
      path: 'certifications',
      href: '/learn/certifications',
      title: 'Certifications',
      icon: Award,
      featureFlag: 'certifications',
    },
  ],
});
