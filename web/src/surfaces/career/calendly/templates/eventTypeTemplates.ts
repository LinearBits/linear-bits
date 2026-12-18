import type { CalendlyEventKind, CalendlyEventTypeInput } from '@/platform';

export type TemplateCategory =
  | 'all'
  | 'technical'
  | 'system-design'
  | 'culture'
  | 'mentorship'
  | 'quick-sync'
  | 'custom';

export interface EventTypeTemplate {
  id: string;
  category: Exclude<TemplateCategory, 'all'>;
  title: string;
  headline: string;
  kind: CalendlyEventKind;
  durationMinutes: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  minNoticeMin: number;
  maxAdvanceDays: number;
  color: string;
  description: string;
  features: string[];
  recommendedFor: string;
  prepTips?: string[];
}

export const EVENT_TYPE_TEMPLATES: readonly EventTypeTemplate[] = [
  {
    id: 'tech-screen',
    category: 'technical',
    title: 'Technical Screen — DSA & Live Code',
    headline: 'Live coding evaluation in LinearBits collaborative studio',
    kind: 'interview',
    durationMinutes: 45,
    bufferBeforeMin: 10,
    bufferAfterMin: 15,
    minNoticeMin: 240, // 4 hours
    maxAdvanceDays: 30,
    color: '#3b82f6',
    description:
      'Live technical evaluation covering algorithmic problem solving, data structure optimization, time/space complexity analysis, and clean code hygiene in the LinearBits interactive interview studio.',
    features: [
      'Auto-provisions collaborative live interview room',
      'Interactive code canvas with multi-language runner',
      'Integrated problem catalog & test cases',
      'Built-in rubric scorecard with hiring debrief export',
    ],
    recommendedFor: 'Frontend, Backend, and Full-Stack Engineering technical screens',
    prepTips: [
      'Choose 1–2 target problems from the problem bank in advance',
      'Test your microphone and live code connection',
      'Have the evaluation rubric calibrated before candidate joins',
    ],
  },
  {
    id: 'system-design',
    category: 'system-design',
    title: 'System Design Architecture Loop',
    headline: 'Distributed systems, whiteboard diagramming, and scale trade-offs',
    kind: 'interview',
    durationMinutes: 60,
    bufferBeforeMin: 15,
    bufferAfterMin: 15,
    minNoticeMin: 360, // 6 hours
    maxAdvanceDays: 45,
    color: '#8b5cf6',
    description:
      'In-depth architecture session focused on scalable distributed systems, database schema trade-offs, caching topologies, API contracts, latency/throughput bottlenecks, and resilient failure modes.',
    features: [
      'Interactive architecture whiteboard & shapes canvas',
      'Capacity estimation scratchpad',
      'Real-time multi-evaluator collaboration',
      'System design rubric criteria pre-populated',
    ],
    recommendedFor: 'Senior, Staff, Infrastructure, and Tech Lead technical loops',
    prepTips: [
      'Sketch high-level scenario requirements beforehand',
      'Prepare load constraints (e.g. 100k QPS, 50ms p99 SLA)',
      'Review rubric criteria with co-interviewers',
    ],
  },
  {
    id: 'behavioral-culture',
    category: 'culture',
    title: 'Behavioral & Leadership Deep Dive',
    headline: 'Competency-based behavioral interview using the STAR method',
    kind: 'meeting',
    durationMinutes: 30,
    bufferBeforeMin: 5,
    bufferAfterMin: 10,
    minNoticeMin: 120, // 2 hours
    maxAdvanceDays: 60,
    color: '#10b981',
    description:
      'Structured behavioral interview assessing core values alignment, cross-functional collaboration, ownership, ambiguity navigation, and engineering leadership principles.',
    features: [
      'Calibrated STAR-method question framework',
      'Seamless Google Meet, Zoom, or Teams link support',
      'Debrief notes synced with hiring team',
    ],
    recommendedFor: 'Hiring managers, team leads, culture bar raisers, and founders',
    prepTips: [
      'Review candidate resume and career trajectory highlights',
      'Pick 3–4 situational questions across key leadership tenets',
    ],
  },
  {
    id: 'mentorship-portfolio',
    category: 'mentorship',
    title: 'Mentorship & Career Strategy',
    headline: '1-on-1 coaching, portfolio review, and interview readiness roadmap',
    kind: 'meeting',
    durationMinutes: 45,
    bufferBeforeMin: 5,
    bufferAfterMin: 15,
    minNoticeMin: 240, // 4 hours
    maxAdvanceDays: 30,
    color: '#f59e0b',
    description:
      'Personalized career advisory session covering GitHub portfolio teardown, resume enhancements, targeted algorithm study roadmaps, and mock interview debrief feedback.',
    features: [
      'Portfolio & resume review checklist',
      'Customized algorithm study recommendations',
      'Actionable follow-up milestones for mentees',
    ],
    recommendedFor: 'Engineering mentors, bootcamp advisors, and career coaches',
  },
  {
    id: 'quick-sync',
    category: 'quick-sync',
    title: '15-Min Quick Intro & Sync',
    headline: 'Fast, zero-friction discovery touchpoint',
    kind: 'meeting',
    durationMinutes: 15,
    bufferBeforeMin: 0,
    bufferAfterMin: 5,
    minNoticeMin: 60, // 1 hour
    maxAdvanceDays: 14,
    color: '#06b6d4',
    description:
      'Brief introductory call for recruiter screenings, preliminary project discovery, quick question catchups, or partner check-ins.',
    features: [
      'High-velocity 15-minute slot blocks',
      'Zero-hassle calendar sync',
      'Automated email confirmations with timezone conversion',
    ],
    recommendedFor: 'Recruiters, rapid intro calls, office hours, and exploratory chats',
  },
  {
    id: 'custom-blank',
    category: 'custom',
    title: 'Custom Event Type',
    headline: 'Start from scratch and configure every parameter',
    kind: 'meeting',
    durationMinutes: 30,
    bufferBeforeMin: 0,
    bufferAfterMin: 0,
    minNoticeMin: 240,
    maxAdvanceDays: 60,
    color: '#6366f1',
    description: '',
    features: [
      'Custom duration (15m to 90m+)',
      'Toggle between standard meeting link or live interview room',
      'Custom buffer times and booking advance windows',
    ],
    recommendedFor: 'Any custom meeting format, specialized review, or team workflow',
  },
];

export function templateToInput(
  template: EventTypeTemplate,
  userTimezone: string,
): CalendlyEventTypeInput {
  return {
    title: template.title,
    durationMinutes: template.durationMinutes,
    timezone: userTimezone,
    location: template.kind === 'interview' ? '' : 'Google Meet / Zoom',
    description: template.description,
    kind: template.kind,
    bufferBeforeMin: template.bufferBeforeMin,
    bufferAfterMin: template.bufferAfterMin,
    minNoticeMin: template.minNoticeMin,
    maxAdvanceDays: template.maxAdvanceDays,
    color: template.color,
  };
}
