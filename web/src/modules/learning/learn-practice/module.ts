import {
  Building2Icon,
  CpuIcon,
  DumbbellIcon,
  ListChecksIcon,
  SmartphoneIcon,
  SwordsIcon,
} from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-practice',
  suite: 'kernel',
  title: 'Practice',
  description: 'Follow a practice plan, play Game Dojos or prepare for a company interview.',
  icon: ListChecksIcon,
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
      icon: ListChecksIcon,
      featureFlag: 'plans',
    },
    {
      path: 'dojo',
      href: '/learn/dojo',
      title: 'Game Dojos',
      icon: DumbbellIcon,
      featureFlag: 'dojo',
    },
    {
      path: 'mobile',
      href: '/learn/mobile',
      title: 'Mobile Swipe',
      icon: SmartphoneIcon,
      featureFlag: 'mobile',
    },
    {
      path: 'tech',
      href: '/learn/tech',
      title: 'Full-Stack Hub',
      icon: CpuIcon,
      featureFlag: 'tech',
    },
    {
      path: 'company-prep',
      href: '/learn/plans?practiceView=companies',
      title: 'Company Prep',
      icon: Building2Icon,
    },
    {
      path: 'duel',
      href: '/learn/dojo/duel',
      title: 'Dojo Duel',
      icon: SwordsIcon,
      featureFlag: 'dojo',
    },
  ],
});
