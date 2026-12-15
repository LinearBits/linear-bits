/**
 * Captured verbatim from a live `GET /api/admin/feedback` and
 * `/api/admin/feedback/stats` against the Go service, so the workbench is
 * asserted against the shape the server actually emits — not a hand-written
 * guess that can drift from it.
 *
 * Regenerate by replaying those two calls against a seeded backend.
 */
import type { AdminFeedbackRecord, AdminFeedbackStats } from '@linearbits/shared/feedback/types';

export const LIVE_FEEDBACK_ROWS = [
  {
    id: 'afab1f9a-758c-4e52-8b9b-46353187160f',
    reference: 'FB-TR5JDY',
    kind: 'question',
    subject: 'How do I export a prep plan to a calendar?',
    message: 'How do I export a prep plan to a calendar?',
    allowContact: false,
    status: 'new',
    priority: 'normal',
    app: 'pad',
    route: 'plans',
    path: '/plans',
    pageTitle: 'Plans',
    appVersion: 'build-42',
    context: {
      locale: 'en-GB',
      timezone: 'Europe/London',
      viewport: '1440\u00d7900',
    },
    userAgent: 'curl/8.7.1',
    clientIp: '[::1]',
    createdAt: '2026-07-29T00:08:39.594976-05:00',
    updatedAt: '2026-07-29T00:08:39.594976-05:00',
  },
  {
    id: '9adeff5e-a2cf-4de5-88b3-744196b76336',
    reference: 'FB-J4FJCJ',
    kind: 'praise',
    subject: 'The pricing table is hard to scan on a narrow laptop screen',
    message: 'The pricing table is hard to scan on a narrow laptop screen.',
    allowContact: false,
    status: 'new',
    priority: 'normal',
    app: 'company',
    route: 'pricing',
    path: '/pricing',
    pageTitle: 'Pricing',
    appVersion: 'build-42',
    context: {
      locale: 'en-GB',
      timezone: 'Europe/London',
      viewport: '1440\u00d7900',
    },
    userAgent: 'curl/8.7.1',
    clientIp: '[::1]',
    createdAt: '2026-07-29T00:08:39.567257-05:00',
    updatedAt: '2026-07-29T00:08:39.567257-05:00',
  },
  {
    id: '8a28c9a8-561f-4d4b-9aa3-eb5a84e598b8',
    reference: 'FB-DX6XQ7',
    kind: 'improvement',
    subject: 'Room chat scrolls to the top whenever a new player joins',
    message: 'Room chat scrolls to the top whenever a new player joins.',
    allowContact: false,
    status: 'new',
    priority: 'normal',
    app: 'games',
    route: 'games/room',
    path: '/games/room',
    pageTitle: 'Games/Room',
    appVersion: 'build-42',
    context: {
      locale: 'en-GB',
      timezone: 'Europe/London',
      viewport: '1440\u00d7900',
    },
    userAgent: 'curl/8.7.1',
    clientIp: '[::1]',
    createdAt: '2026-07-29T00:08:39.536602-05:00',
    updatedAt: '2026-07-29T00:08:39.536602-05:00',
  },
] as unknown as AdminFeedbackRecord[];

export const LIVE_FEEDBACK_TOTAL = 6;

export const LIVE_FEEDBACK_STATS = {
  total: 6,
  open: 6,
  last7Days: 6,
  byStatus: {
    new: 5,
    triaged: 1,
  },
  byKind: {
    bug: 2,
    idea: 1,
    improvement: 1,
    praise: 1,
    question: 1,
  },
  byApp: {
    company: 1,
    games: 1,
    jobs: 1,
    pad: 3,
  },
  byPriority: {
    high: 1,
    normal: 5,
  },
  daily: [
    {
      day: '2026-07-16',
      count: 0,
    },
    {
      day: '2026-07-17',
      count: 0,
    },
    {
      day: '2026-07-18',
      count: 0,
    },
    {
      day: '2026-07-19',
      count: 0,
    },
    {
      day: '2026-07-20',
      count: 0,
    },
    {
      day: '2026-07-21',
      count: 0,
    },
    {
      day: '2026-07-22',
      count: 0,
    },
    {
      day: '2026-07-23',
      count: 0,
    },
    {
      day: '2026-07-24',
      count: 0,
    },
    {
      day: '2026-07-25',
      count: 0,
    },
    {
      day: '2026-07-26',
      count: 0,
    },
    {
      day: '2026-07-27',
      count: 0,
    },
    {
      day: '2026-07-28',
      count: 0,
    },
    {
      day: '2026-07-29',
      count: 6,
    },
  ],
} as unknown as AdminFeedbackStats;
