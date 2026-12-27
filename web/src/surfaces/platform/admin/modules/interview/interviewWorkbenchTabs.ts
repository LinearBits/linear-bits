import { chordHint } from '@/lib/utils/keyboard';
import {
  CalendarClockIcon,
  LockIcon,
  SaveIcon,
  UserRoundIcon,
  UsersIcon,
  VideoIcon,
} from 'lucide-react';
import type { ResourceRow } from '@admin/modules/data/resourceApi';
import type { AdminTabOption } from '@admin/shell/AdminTabs';
import type { SessionDetailTab } from './SessionDetailPanel';
import { cell } from './sessionFormat';

export const PAGE_SIZE = 50;
export const PARTICIPANT_PAGE = 50;

export const sessionKey = (row: ResourceRow) => cell(row, 'id');

/** A participant seen again between two roster pages moves pages: it is listed once. */
export function uniqueParticipants(rows: ResourceRow[]): ResourceRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const id = cell(row, 'profile_id');
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export type InterviewPageTab = 'sessions' | 'scheduling';

/** What an unsaved review is being asked to give way to. */
export type PendingDiscard = { kind: 'select'; id: string } | { kind: 'navigate'; to: string };

export type SessionFilterValues = { query: string; status: string };

export const PAGE_TABS: readonly AdminTabOption<InterviewPageTab>[] = [
  {
    id: 'sessions',
    label: 'Sessions',
    icon: VideoIcon,
    info: {
      summary:
        'Every durable interview whiteboard session, newest first, with the selected one open in the workspace beside the list.',
      points: [
        'Search by title or room code and filter by status.',
        'Open a row for its summary, join evidence, review and room controls; the open session is kept in the URL as ?open=.',
        'Check active rows and End selected to close several rooms at once (Interview manage).',
        'Export CSV writes an audit row first, then downloads up to 5,000 matching sessions.',
      ],
      note: 'Rows idle for INTERVIEW_IDLE_DAYS (7 by default) are ended by the pad API unless a confirmed booking still covers the room. The page counts cover the loaded page only.',
    },
  },
  {
    id: 'scheduling',
    label: 'Scheduling',
    icon: CalendarClockIcon,
    info: {
      summary:
        'The booking calendar behind interviews: reservations, the bookable event types, and each owner’s weekly availability.',
      points: [
        'Reschedule, complete, mark no-show or cancel a booking with an audited reason.',
        'Create, edit, archive or switch off the public link of an event type.',
        'Edit an owner’s weekly time blocks and date overrides.',
        'Jump from a booking to the interview session it opened.',
      ],
      note: 'Reads need Interview view. Every write needs Interview manage (or Site Config manage) and records before and after values in operation history.',
    },
  },
];

export const DETAIL_TABS: readonly AdminTabOption<SessionDetailTab>[] = [
  {
    id: 'summary',
    label: 'Summary',
    icon: UserRoundIcon,
    info: {
      summary:
        'The stored session record: owner, room code, brief, questions, rubric, timeline and lifecycle timestamps.',
      points: [
        'Read the duration from creation to end.',
        'Open the raw row in the Database explorer when you hold that grant.',
      ],
    },
  },
  {
    id: 'participants',
    label: 'Participants',
    icon: UsersIcon,
    info: {
      summary:
        'Join evidence from interview_participants: who was approved into the room, their role, admission state and when they were last seen.',
      points: [
        'Open a participant in Accounts (Users view).',
        'Load more when the roster is longer than one page — an audit never reads from a truncated list.',
      ],
      note: 'A failed roster read says join evidence is unknown rather than showing an empty room.',
    },
  },
  {
    id: 'review',
    label: 'Review',
    icon: SaveIcon,
    info: {
      summary: 'The operator’s decision on this session: a recommendation and free-text notes.',
      points: [
        'Pick a recommendation and write reviewer notes.',
        `Save review (${chordHint('⌘S')}). Only the fields you edited are sent, so another operator’s newer edit to the other field is kept.`,
      ],
      note: 'Writes go through PATCH /api/admin/interview/sessions/{id}, need Interview manage, and are audited.',
    },
  },
  {
    id: 'operations',
    label: 'Operations',
    icon: LockIcon,
    info: {
      summary:
        'Room controls for this session: the guest link, the canvas lock, and end or reopen.',
      points: [
        'Enable or disable the guest link (enabling asks to confirm — anyone with the link can join).',
        'Lock the canvas so nobody can edit the board.',
        'End the session for everyone, or reopen an ended one.',
      ],
      note: 'Each change needs Interview manage and is written to the audit log.',
    },
  },
];
