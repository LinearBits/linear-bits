import { CompassIcon, CpuIcon } from 'lucide-react';
import { defineModule, moduleHomePath } from '@linearbits/sdk';

const COURSE_WORKBENCH_FLAG = 'ext_course_workbench_enabled';

export default defineModule({
  id: 'course-workbench',
  suite: 'kernel',
  title: 'Course Workbench',
  description:
    'Study kits from every installed course pack: interactive tools, spaced-repetition flashcards, a glossary, and a cheatsheet.',
  icon: CpuIcon,
  category: 'Learning',
  order: 76,
  scope: 'both',
  backendModules: [],
  requires: ['learn'],
  featureFlag: COURSE_WORKBENCH_FLAG,
  featureFlags: [
    {
      key: COURSE_WORKBENCH_FLAG,
      label: 'Course Workbench',
      description:
        'Enable the course pack study kits across Studio drawers, Canvas panels, and the Course Workbench page.',
      defaultOn: true,
      group: 'external',
    },
  ],
  pages: [
    {
      path: '',
      title: 'Course Workbench',
      icon: CpuIcon,
      featureFlag: COURSE_WORKBENCH_FLAG,
      load: () => import('./WorkbenchView'),
    },
  ],
  commands: [
    {
      id: 'ext-course-workbench-open',
      title: 'Open Course Workbench',
      subtitle: 'Course tools, flashcards, glossary, and cheatsheets',
      keywords: [
        'workbench',
        'toolkit',
        'decision tree',
        'calculator',
        'flashcards',
        'spaced repetition',
        'glossary',
        'cheatsheet',
        'encyclopedia',
      ],
      icon: CompassIcon,
      featureFlag: COURSE_WORKBENCH_FLAG,
      run: (host) =>
        host.navigate(moduleHomePath('course-workbench', { workspaceMode: host.workspace.mode })),
    },
  ],
  studioActions: [
    {
      id: 'ext-course-workbench-studio',
      label: 'Workbench',
      surfaces: ['problem', 'lesson'],
      icon: CpuIcon,
      featureFlag: COURSE_WORKBENCH_FLAG,
      load: () => import('./WorkbenchView'),
    },
  ],
  panels: [
    {
      id: 'ext-course-workbench-panel',
      title: 'Course Workbench',
      category: 'Practice',
      modes: ['learn'],
      icon: CpuIcon,
      size: { w: 460, estH: 420 },
      tier: 'standard',
      featureFlag: COURSE_WORKBENCH_FLAG,
      loadBody: () => import('./WorkbenchView'),
    },
  ],
});
