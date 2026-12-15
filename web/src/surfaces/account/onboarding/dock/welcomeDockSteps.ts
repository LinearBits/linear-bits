/**
 * What the welcome dock says on each step, and what it points at. Content only.
 *
 * The anchors are the problem page tour's own `data-tour` attributes: the dock
 * rings the real element without dimming the page. An anchor that is not on
 * screen (a problem parked on Run, a narrow layout) just means no ring — every
 * step reads on its own.
 */
import type { AnalyticsParams } from '@/lib/analytics/track';
import { TOUR_ANCHORS, type TourAnchorId } from '@/surfaces/learning/learn/tour/tourAnchors';
import type { WelcomeDockStep } from './welcomeDockState';

export interface WelcomeDockCopy {
  readonly kicker: string;
  readonly title: string;
  readonly body: readonly string[];
  readonly anchor: TourAnchorId | null;
}

export const WELCOME_DOCK_COPY: Readonly<Record<WelcomeDockStep, WelcomeDockCopy>> = {
  welcome: {
    kicker: 'Your free room',
    title: 'Your free room: Two Sum',
    body: [
      'Read it, watch it, remember it: a one-minute tour of this page.',
      'The page stays yours the whole time. Close this whenever you like.',
    ],
    anchor: null,
  },
  read: {
    kicker: 'Read',
    title: 'Start with the brief',
    body: [
      'The left page is the problem in a few plain points, then its test cases: each input with the output it should give.',
    ],
    anchor: TOUR_ANCHORS.problemBrief,
  },
  watch: {
    kicker: 'Watch',
    title: 'Press Animate to watch it move',
    body: [
      'Animate plays the solution step by step beside its code. Memory Room opens this problem’s room, and Games opens its game levels.',
    ],
    anchor: TOUR_ANCHORS.problemStudy,
  },
  remember: {
    kicker: 'Remember',
    title: 'Keep it as a picture',
    body: [
      'The Scene Book on the right page draws Two Sum as one scene: a key cabinet where every number you pass hangs on a hook with its index.',
      'A scene gives the idea a place to live, so picturing it later is quicker than re-reading the code.',
    ],
    anchor: TOUR_ANCHORS.problemAside,
  },
  recall: {
    kicker: 'Recall check',
    title: 'Notes away: one question',
    body: [],
    anchor: null,
  },
  pace: {
    kicker: 'Your pace',
    title: 'When is your interview?',
    body: ['Optional. It sets your daily study budget, and you can change it any time.'],
    anchor: null,
  },
  finish: {
    kicker: 'That’s the room',
    title: 'Keep what you just did',
    body: [
      'Sign in free and what you did here as a guest moves into your account. Or keep exploring: the library has the rest.',
    ],
    anchor: null,
  },
};

/** Finish copy for a learner who is already signed in. */
export const WELCOME_DOCK_FINISH_MEMBER: Pick<WelcomeDockCopy, 'title' | 'body'> = {
  title: 'You’re set',
  body: ['My Learning picks up from here: what to work on today and what is due for review.'],
};

/** Finish copy while accounts are settling or unreachable: no sign-in to offer. */
export const WELCOME_DOCK_FINISH_NO_ACCOUNT: Pick<WelcomeDockCopy, 'title' | 'body'> = {
  title: 'That’s the tour',
  body: ['Keep exploring: the library has the rest.'],
};

/** The scene the remember step shows beside its copy. */
/** The landing's 720px cut of the Scene Book plate (42 KB, not the 335 KB original). */
export const WELCOME_DOCK_SCENE = {
  src: '/assets/landing/two-sum-cabinet-720.webp',
  alt: 'Scene Book picture for Two Sum: a key cabinet of numbered hooks.',
  width: 720,
  height: 402,
} as const;

export const WELCOME_DOCK_RECALL = {
  prompt: 'Walking the array, what does the map store for each number you pass?',
  options: ['How many times it has appeared', 'Its index', 'The running sum so far'],
  answer: 1,
  right:
    'Right. When target − x is already a key, its stored index and the current one are the answer.',
  wrong:
    'Not quite: it stores each number’s index. When target − x is already a key, that index and the current one are the answer.',
} as const;

type OnboardingAnalyticsStep = NonNullable<AnalyticsParams['step']>;

/** The dock reports in the `/start` funnel's step vocabulary. */
export const WELCOME_DOCK_ANALYTICS_STEP: Readonly<
  Record<WelcomeDockStep, OnboardingAnalyticsStep>
> = {
  welcome: 'room',
  read: 'room',
  watch: 'room',
  remember: 'room',
  recall: 'room',
  pace: 'when',
  finish: 'done',
};
