import {
  AwardIcon,
  BarChart3Icon,
  BookOpenIcon,
  Code2Icon,
  CompassIcon,
  StickyNoteIcon,
} from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-studio',
  suite: 'kernel',
  title: 'LinearBits Learn',
  description: 'Open Code Studio, browse courses and track your progress in My Learning.',
  icon: Code2Icon,
  category: 'Learning',
  order: 10,
  scope: 'both',
  featureFlag: 'learn',
  backendModules: [],
  pages: [
    { path: '', href: '/learn/studio', title: 'Code Studio', icon: Code2Icon },
    { path: 'dashboard', href: '/learn', title: 'My Learning', icon: BookOpenIcon },
    {
      path: 'map',
      href: '/learn/map',
      title: 'Courses',
      icon: CompassIcon,
      featureFlag: 'learn',
    },
    {
      path: 'scratch',
      href: '/learn/scratch',
      title: 'My Scratch',
      icon: StickyNoteIcon,
      featureFlag: 'scratch',
    },
    {
      path: 'analytics',
      href: '/learn/analytics',
      title: 'Learning Analytics',
      icon: BarChart3Icon,
      featureFlag: 'learning_analytics',
    },
    {
      path: 'certifications',
      href: '/learn/certifications',
      title: 'Certifications',
      icon: AwardIcon,
      featureFlag: 'certifications',
    },
  ],
});
