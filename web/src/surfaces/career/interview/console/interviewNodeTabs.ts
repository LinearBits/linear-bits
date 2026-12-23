import {
  ClipboardCheckIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  DownloadIcon,
  FileSearchIcon,
  FileTextIcon,
  HelpCircleIcon,
  ListChecksIcon,
  StickyNoteIcon,
  TimerIcon,
  type LucideIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { channelColor } from '@/lib/canvas/consoleChannels';
import { useTimelineEventCount, useTimelineRecording } from './sessionTimeline';
import { useRecorderStatus } from './recording/audioRecorder';

export interface InterviewConsoleTab {
  id:
    | 'room'
    | 'brief'
    | 'resume'
    | 'questions'
    | 'notes'
    | 'export'
    | 'timeline'
    | 'scorecard'
    | 'coverage'
    | 'recap';
  kind:
    | 'interview-room'
    | 'interview-brief'
    | 'interview-resume'
    | 'interview-questions'
    | 'interview-notes'
    | 'interview-export'
    | 'interview-timeline'
    | 'interview-scorecard'
    | 'interview-coverage'
    | 'interview-recap';
  label: string;
  meta: string;
  color: string;
  Icon: LucideIcon;
}

const sessionColor = () => channelColor('interview-session') ?? 'var(--good)';
const reviewColor = () => channelColor('interview-evaluation') ?? 'var(--good)';
const notesColor = () => channelColor('notes') ?? 'var(--warn)';

export const INTERVIEW_SESSION_TABS: InterviewConsoleTab[] = [
  {
    id: 'room',
    kind: 'interview-room',
    label: 'Room',
    meta: 'Ready',
    color: sessionColor(),
    Icon: DoorOpenIcon,
  },
  {
    id: 'brief',
    kind: 'interview-brief',
    label: 'Brief',
    meta: 'Agenda',
    color: sessionColor(),
    Icon: ClipboardListIcon,
  },
  {
    id: 'resume',
    kind: 'interview-resume',
    label: 'Résumé',
    meta: 'Analyze',
    color: sessionColor(),
    Icon: FileSearchIcon,
  },
  {
    id: 'questions',
    kind: 'interview-questions',
    label: 'Questions',
    meta: 'Bank',
    color: sessionColor(),
    Icon: HelpCircleIcon,
  },
  {
    id: 'notes',
    kind: 'interview-notes',
    label: 'Notes',
    meta: 'Private',
    color: notesColor(),
    Icon: StickyNoteIcon,
  },
  {
    id: 'export',
    kind: 'interview-export',
    label: 'Export',
    meta: 'Handoff',
    color: 'var(--warn)',
    Icon: DownloadIcon,
  },
  {
    id: 'timeline',
    kind: 'interview-timeline',
    // Live meta (event count / Recording / ● Audio) always comes from
    // resolveInterviewTabMeta; this static is only a pre-resolve fallback.
    label: 'Timeline',
    meta: 'Log',
    color: 'var(--muted-foreground)',
    Icon: TimerIcon,
  },
];

export const INTERVIEW_EVALUATION_TABS: InterviewConsoleTab[] = [
  {
    id: 'scorecard',
    kind: 'interview-scorecard',
    label: 'Scorecard',
    meta: '5 criteria',
    color: reviewColor(),
    Icon: ClipboardCheckIcon,
  },
  {
    id: 'coverage',
    kind: 'interview-coverage',
    label: 'Coverage',
    meta: 'Track',
    color: reviewColor(),
    Icon: ListChecksIcon,
  },
  {
    id: 'recap',
    kind: 'interview-recap',
    label: 'Recap',
    meta: 'Draft',
    color: reviewColor(),
    Icon: FileTextIcon,
  },
];

export const INTERVIEW_GROUP_TABS: Record<string, InterviewConsoleTab[]> = {
  'interview-session': INTERVIEW_SESSION_TABS,
  'interview-evaluation': INTERVIEW_EVALUATION_TABS,
};

export interface InterviewTabMetaContext {
  readonly isCollaborating?: boolean;
  readonly isHost?: boolean;
  readonly eventCount: number;
  readonly recording: boolean;
  /** True while the microphone take is rolling (or paused). */
  readonly audioRecording?: boolean;
  readonly questionCount?: number;
}

export function resolveInterviewTabMeta(
  tab: InterviewConsoleTab,
  context: InterviewTabMetaContext,
): string {
  if (tab.id === 'room') {
    if (!context.isCollaborating) return 'Ready';
    return context.isHost ? 'Host live' : 'Guest live';
  }
  if (tab.id === 'questions') {
    const n = context.questionCount ?? 0;
    return n > 0 ? `${n} in bank` : 'Bank';
  }
  if (tab.id === 'timeline') {
    if (context.audioRecording) return '● Audio';
    if (context.recording) return 'Recording';
    return `${context.eventCount} ${context.eventCount === 1 ? 'event' : 'events'}`;
  }
  if (tab.id === 'recap' && context.eventCount > 0) return countLabel(context.eventCount, 'moment');
  return tab.meta;
}

export interface InterviewTabMetaInputs {
  readonly isCollaborating?: boolean;
  readonly isHost?: boolean;
  readonly questionCount?: number;
}

/**
 * The single source for grouped-tab meta context. Both grouped-tab shells (the
 * canvas node in PanelNodeBody and the sidebar-widget node in interviewWidgets)
 * call this so their tab sub-labels stay identical — '● Audio' while a take
 * rolls, 'N in bank', host/guest room state. It reads the beat timeline and the
 * audio recorder itself (both leaf module stores); collab role + question count
 * are passed in by the caller so this data module never has to import the heavy
 * collab/session providers (which would form an import cycle back through the
 * panel router).
 */
export function useInterviewTabMetaContext(
  inputs: InterviewTabMetaInputs = {},
): InterviewTabMetaContext {
  const eventCount = useTimelineEventCount();
  const recording = useTimelineRecording();
  // Status only: the recorder ticks once a second, and this runs in every tab header.
  const recorderStatus = useRecorderStatus();
  return {
    ...inputs,
    eventCount,
    recording,
    audioRecording: recorderStatus === 'recording' || recorderStatus === 'paused',
  };
}
