import { CalendarClock, MonitorPlay, Video } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-collab',
  suite: 'kernel',
  title: 'Collaboration',
  description:
    'Unified collaboration hub for study boards, interview rooms, scheduling, and live sessions.',
  icon: Video,
  category: 'Learning',
  order: 40,
  scope: 'both',
  featureFlag: 'interview',
  backendModules: [],
  pages: [
    {
      path: '',
      href: '/interviews',
      title: 'Collaboration Hub',
      icon: Video,
      featureFlag: 'interview',
    },
    {
      path: 'board',
      href: '/interview',
      title: 'Live Board',
      icon: MonitorPlay,
      featureFlag: 'interview_canvas',
    },
    {
      path: 'scheduling',
      href: '/interviews/scheduling',
      title: 'Scheduling',
      icon: CalendarClock,
      featureFlag: 'interview',
    },
  ],
});
