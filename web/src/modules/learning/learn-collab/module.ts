import { CalendarClock, MonitorPlay, Video } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-collab',
  suite: 'kernel',
  title: 'Collaboration',
  description: 'Live collaborative interview rooms, shared boards, and scheduling links.',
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
      title: 'Interview Rooms',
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
