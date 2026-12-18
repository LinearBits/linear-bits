/**
 * Daily coding riddle: a Discord & Slack webhook payload template.
 * LinearBits never sends it — a study group pastes it into a webhook it schedules itself.
 * Districts, guides and room objects come from the memory-language registry, so the
 * riddle describes the room the link opens.
 */
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import {
  problemRoom,
  problemRoomLine,
  requireMemoryTopic,
  topicGuideLine,
} from '@/lib/memory/memoryLanguage';

export interface DailyRiddle {
  id: string;
  dayNumber: number;
  problemTitle: string;
  problemSlug: string;
  /** `problemSlug` names a pattern lesson, not a problem with a Memory House room. */
  problemIsLesson?: boolean;
  /** Registry topic the riddle drills. */
  topicId: string;
  paradoxQuote: string;
  question: string;
  hint: string;
}

export const DAILY_RIDDLES: readonly DailyRiddle[] = [
  {
    id: 'riddle-1',
    dayNumber: 1,
    problemTitle: 'Two Sum II',
    problemSlug: 'two-sum-sorted',
    topicId: 'two-pointers',
    paradoxQuote:
      'A rack of sorted rods: 2, 7, 11, 15. The brass caliper spans 2 + 15 = 17, far longer than the box of 9.',
    question: 'Which end of the caliper must move, and why can the left rod stay pegged?',
    hint: 'The rack is sorted, so every other left rod is at least as long as 2. Only sliding the right caliper inward can shorten the sum.',
  },
  {
    id: 'riddle-2',
    dayNumber: 2,
    problemTitle: 'Daily Temperatures',
    problemSlug: 'pattern-monotonic-stack',
    problemIsLesson: true,
    topicId: 'monotonic-stack',
    paradoxQuote:
      'A stack of day blocks. Each warmer day knocks every cooler block off the top before it is stacked.',
    question:
      'How does a monotonic decreasing stack achieve O(N) amortized time instead of quadratic scan?',
    hint: 'Every day index is pushed exactly once and popped at most once.',
  },
  {
    id: 'riddle-3',
    dayNumber: 3,
    problemTitle: 'Course Schedule',
    problemSlug: 'course-schedule',
    topicId: 'topological-sort',
    paradoxQuote:
      'Four prerequisite cards hang in the bicycle workshop. The release tray runs empty while courses 0, 1 and 2 are still locked.',
    question: 'What does an empty release tray with locked courses prove?',
    hint: 'Only a course with no unfinished prerequisite is released. A cycle (0 → 1 → 2 → 0) never reaches zero, so fewer than all courses finish.',
  },
];

/** Where the riddle lives in BigO City, and who draws it. */
export function riddlePlace(riddle: DailyRiddle): { title: string; guideLine: string } {
  const topic = requireMemoryTopic(riddle.topicId);
  const room = riddle.problemIsLesson ? null : problemRoom(riddle.problemSlug);
  return room
    ? { title: `${room.title} room · ${topic.district}`, guideLine: problemRoomLine(room) }
    : {
        title: `${topic.hall ?? topic.label} · ${topic.district}`,
        guideLine: topicGuideLine(topic),
      };
}

/** Square brand mark shipped in `public/assets`; the old diorama avatar path never existed. */
export const DAILY_POST_AVATAR_PATH = '/assets/logo-icon.png';
export const DAILY_POST_ICON_PATH = '/assets/favicon-192.png';
export const DAILY_POST_USERNAME = 'BigO City Daily Paradox';

/** The riddle's own page: the problem's Memory House room, or the pattern lesson in the studio. */
export function riddleSolvePath(riddle: DailyRiddle, search = ''): string {
  const id = encodeURIComponent(riddle.problemSlug);
  if (riddle.problemIsLesson) {
    return buildAppUrl('workspace', '', search ? `item=${id}&${search}` : `item=${id}`);
  }
  const cleanSearch = search.replace(/^\?/, '');
  return `${memoryHubPath('rooms')}${cleanSearch ? `?${cleanSearch}` : ''}#p/${id}`;
}

function riddleCampaign(riddle: DailyRiddle, source: 'discord' | 'slack'): string {
  return `utm_source=${source}&utm_medium=daily_bot&utm_campaign=day_${riddle.dayNumber}`;
}

function defaultWebhookBaseUrl(): string {
  const configured = import.meta.env.VITE_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return 'https://linearbits.com';
}

export function buildDiscordWebhookPayload(riddle: DailyRiddle, baseUrl = defaultWebhookBaseUrl()) {
  const solveUrl = `${baseUrl}${riddleSolvePath(riddle, riddleCampaign(riddle, 'discord'))}`;
  const place = riddlePlace(riddle);

  return {
    username: DAILY_POST_USERNAME,
    avatar_url: `${baseUrl}${DAILY_POST_AVATAR_PATH}`,
    content: `🌅 **${DAILY_POST_USERNAME} — Day #${riddle.dayNumber}: ${riddle.problemTitle}**`,
    embeds: [
      {
        title: `🏛️ ${place.title}`,
        description: `*"${riddle.paradoxQuote}"*\n\n**Challenge Question:**\n${riddle.question}`,
        url: solveUrl,
        color: 0x3b82f6, // LinearBits blue
        fields: [
          {
            name: '💡 Hint',
            value: `||${riddle.hint}||`, // Discord spoiler tags
            inline: false,
          },
          {
            name: '🧭 In the room',
            value: place.guideLine,
            inline: true,
          },
        ],
        footer: {
          text: 'LinearBits • Spatial Algorithm Learning & Spaced Retrieval',
          icon_url: `${baseUrl}${DAILY_POST_ICON_PATH}`,
        },
      },
    ],
  };
}

export function buildSlackWebhookPayload(riddle: DailyRiddle, baseUrl = defaultWebhookBaseUrl()) {
  const solveUrl = `${baseUrl}${riddleSolvePath(riddle, riddleCampaign(riddle, 'slack'))}`;

  return {
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `🌅 ${DAILY_POST_USERNAME} #${riddle.dayNumber}: ${riddle.problemTitle}`,
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${riddlePlace(riddle).title}*\n>${riddle.paradoxQuote}\n\n*Question:* ${riddle.question}\n*Hint:* _${riddle.hint}_`,
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: riddle.problemIsLesson ? 'Open the lesson ↗' : 'Open the memory room ↗',
            },
            url: solveUrl,
            style: 'primary',
          },
        ],
      },
    ],
  };
}
