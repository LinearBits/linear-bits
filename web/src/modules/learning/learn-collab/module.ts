import { CalendarClockIcon, MonitorPlayIcon, VideoIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: 'learn-collab',
  suite: 'kernel',
  title: 'Collaboration',
  description:
    'Unified collaboration hub for study boards, interview rooms, scheduling, and live sessions.',
  icon: VideoIcon,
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
      icon: VideoIcon,
      featureFlag: 'interview',
    },
    {
      path: 'board',
      href: '/interview',
      title: 'Live Board',
      icon: MonitorPlayIcon,
      featureFlag: 'interview_canvas',
    },
    {
      path: 'scheduling',
      href: '/interviews/scheduling',
      title: 'Scheduling',
      icon: CalendarClockIcon,
      featureFlag: 'interview',
    },
  ],
});
