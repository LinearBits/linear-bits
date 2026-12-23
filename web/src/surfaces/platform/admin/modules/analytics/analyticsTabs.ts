import {
  ActivityIcon,
  BracesIcon,
  CalendarClockIcon,
  CloudIcon,
  DoorOpenIcon,
  HandshakeIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  ListChecksIcon,
  MailIcon,
  MessageSquareTextIcon,
  RouteIcon,
  ShapesIcon,
  TrendingUpIcon,
  UsersIcon,
  VideoIcon,
} from 'lucide-react';
import type { AdminTabOption } from '@admin/shell/AdminTabs';

export type AnalyticsTab =
  | 'overview'
  | 'users'
  | 'coding'
  | 'rooms'
  | 'plans'
  | 'features'
  | 'content'
  | 'collaboration'
  | 'interviews'
  | 'scheduling'
  | 'journeys'
  | 'monetization'
  | 'integrations'
  | 'feedback'
  | 'clouds'
  | 'email';

/**
 * The Analytics views and what each one's numbers mean — the methodology from
 * this folder's README.md, kept one click away instead of under every table.
 */
export const ANALYTICS_TABS: readonly AdminTabOption<AnalyticsTab>[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboardIcon,
    info: {
      summary:
        'The period at a glance: accounts, active and returning learners, sessions, code runs, verified solves and room visits, each against the period before.',
      points: [
        'Read the daily series for active learners, registrations, solves and feedback.',
        'Click an action in Activity by action for its uses per learner and per session.',
      ],
      note: 'Active users combine consented engagement events with server-recorded learning activity; sessions and logins come only from consented events. Session minutes span first to last event, not time on page.',
    },
  },
  {
    id: 'users',
    label: 'Users',
    icon: UsersIcon,
    info: {
      summary:
        'Retention and habit: who came back from the previous period, who went quiet, and how weekly signup cohorts activated.',
      points: [
        'Click a cohort for its seven-day run and solve activation and its return curve.',
        'Cohorts still inside their window read “Pending”, not zero.',
      ],
      note: 'Account totals, active users, DAU/WAU/MAU and cohorts stay global even when a content filter is set.',
    },
  },
  {
    id: 'coding',
    label: 'Coding',
    icon: BracesIcon,
    info: {
      summary:
        'What learners did in the editor: run and execution outcomes, reported submissions, verified solves, and how each problem converts opens into solves.',
      points: [
        'Sort the problem table by any column; click a row for its rates.',
        'Click a problem id, or Filter to this problem in the sidebar, to narrow the whole report to it.',
      ],
      note: 'Run verdicts and submissions are client-observed. Only verified solves come from consumed judge challenges.',
    },
  },
  {
    id: 'rooms',
    label: 'Rooms',
    icon: DoorOpenIcon,
    info: {
      summary:
        'Memory room reach: the highest- and least-visited published problem rooms, and whether learners coded or solved afterwards.',
      points: [
        'Rank by visitors, visits, repeat visits, interactions or later solves.',
        'Click a room for its rates, or its id to filter the report to that problem.',
      ],
      note: 'Zero-visit published rooms are included. Room-to-code and room-to-solve use a seven-day same-problem window. Average open time is intentionally not reported.',
    },
  },
  {
    id: 'plans',
    label: 'Plans',
    icon: ListChecksIcon,
    info: {
      summary:
        'Published learning templates: impressions, followers, progress, marked completions, verified solves on plan problems and runner use.',
      points: ['Click a template for its funnel, or its title to filter the report to that plan.'],
      note: 'Impressions and runs are consented events; followers and progress are server-saved and include learners without consent, so their ratio is not shown as conversion.',
    },
  },
  {
    id: 'features',
    label: 'Features',
    icon: ShapesIcon,
    info: {
      summary:
        'Learning feature adoption among eligible learners, what learners did next, and the resources they used most.',
      points: [
        'Click a feature for its follow-up, or focus the tab on it from the sidebar.',
        'A word in the Learning features cloud opens this tab focused on that feature.',
      ],
      note: 'Share divides eligible adopters by consented active learners whose plan includes the feature. Plan catalog changes are not versioned, so older rates are estimates.',
    },
  },
  {
    id: 'content',
    label: 'Content',
    icon: LibraryIcon,
    info: {
      summary:
        'Library tracks and lessons, Big O panels and city rooms, alphabet tools, 3D rooms and problem patterns, with what learners did within the hour.',
      points: ['Click a resource for its follow-up rates.'],
      note: 'Later problem and run users acted in the same session within one hour; the association does not prove the resource caused it.',
    },
  },
  {
    id: 'collaboration',
    label: 'Collaboration',
    icon: HandshakeIcon,
    info: {
      summary:
        'Collaborative study boards: sessions created and ended, who joined, and how long ended sessions lasted.',
      note: 'Sessions and approved participants are server records. Ending a session records closure, not a finished study task.',
    },
  },
  {
    id: 'interviews',
    label: 'Interviews',
    icon: VideoIcon,
    info: {
      summary:
        'Interview whiteboard sessions: created and ended, joins, unique and repeat participants, and average ended duration.',
      note: 'Server-backed sessions and approved participants. Manage the sessions themselves in Interview ops.',
    },
  },
  {
    id: 'scheduling',
    label: 'Scheduling',
    icon: CalendarClockIcon,
    info: {
      summary:
        'Personal availability and booking links: page views, bookings created, completed, canceled and no-shows, and returning bookers.',
      note: 'Views are consented events; booking figures come from the booking table. Due excludes future end times. Statuses are current snapshots, so older periods can change. There is no saved study-schedule completion to report.',
    },
  },
  {
    id: 'journeys',
    label: 'Journeys',
    icon: RouteIcon,
    info: {
      summary:
        'How learners move: the onboarding funnel, common section-to-section moves, section entrances and exits, and three-section paths.',
      points: ['Click a section or a path for its details.'],
      note: 'Observational and consent-based. Guests count in the funnel; last-observed screens include normal exits.',
    },
  },
  {
    id: 'feedback',
    label: 'Feedback',
    icon: MessageSquareTextIcon,
    info: {
      summary:
        'Feedback grouped by kind, severity, duplicate link and normalized topic, with repeated issues and a suggested action plan.',
      points: [
        'Click a topic, issue or action for its evidence; references open the report in Feedback.',
        'Owners can turn on weekly and monthly digest mail and queue a product update email here.',
      ],
      note: 'Related topics are triage groups, not confirmed duplicates, and root causes are unverified. Content filters apply through target ids and tags.',
    },
  },
  {
    id: 'clouds',
    label: 'Word clouds',
    icon: CloudIcon,
    info: {
      summary:
        'Patterns, problems, learning features and feedback themes sized by unique users or interactions.',
      points: [
        'Click a pattern or problem to filter the Coding tab to it.',
        'Click a feature to open Features focused on it, or a theme to open Feedback filtered to it.',
      ],
    },
  },
  {
    id: 'email',
    label: 'Email',
    icon: MailIcon,
    info: {
      summary:
        'Optional email: subscribers, opt-in and opt-out transitions, unsubscribe actions, and delivered, failed and suppressed messages per category.',
      points: ['Click a category for its net change and failure rate.'],
      note: 'Covers product updates, weekly progress summaries and learning reminders. Reminder transitions are recorded from migration 317; earlier ones cannot be reconstructed.',
    },
  },
  {
    id: 'monetization',
    label: 'Monetization',
    icon: TrendingUpIcon,
    info: {
      summary:
        'Conversion funnel across paywalls, content locks, upgrade dialogs, Stripe checkout starts, and confirmed purchases.',
      points: [
        'Inspect which features and lock reasons push learners toward upgrading.',
        'Monitor Free quota wall frequency alongside billing portal visits.',
      ],
    },
  },
  {
    id: 'integrations',
    label: 'Integrations & Logging',
    icon: ActivityIcon,
    info: {
      summary:
        'Live pipeline health for GTM, GA4, PostHog, first-party engagement collection, funnel alert rules, and structured telemetry logs.',
      points: [
        'Toggle provider sampling and debug mode cleanly with audit trails.',
        'Inspect client consent-mode telemetry events in real time without PII.',
      ],
    },
  },
];
