/**
 * What the walkthrough says, and where it says it.
 *
 * Content only — no DOM, no React. Copy lives here so it can be read and edited
 * without opening the overlay, and so a step's anchor, route and prose sit on
 * one screen where a mismatch is obvious.
 *
 * Body copy is an array of plain strings, never markup: the overlay renders
 * paragraphs as text nodes, so there is no path from this file to
 * `dangerouslySetInnerHTML`.
 */

import { TOUR_ANCHORS, type TourAnchorId } from './tourAnchors';
import type { TourSide } from './tourPlacement';
import type { PageTourSurface, TourSurface } from './tourSurface';

/** The routes the walkthrough visits, in the order it visits them. */
export const TOUR_ROUTES = ['learn', 'memory-rooms'] as const;

export type TourRoute = (typeof TOUR_ROUTES)[number];

export function isTourRoute(route: TourSurface): route is TourRoute {
  return (TOUR_ROUTES as readonly string[]).includes(route);
}

export interface TourStep {
  /** Stable id — used as the React key and in any later analytics wiring. */
  readonly id: string;
  /** The screen the step is shown on — a route, or a studio hub screen. */
  readonly route: TourSurface;
  /** `null` centres the card with no spotlight: the opening and closing beats. */
  readonly anchor: TourAnchorId | null;
  /** Preferred side. `placeTourPopover` overrides it when it does not fit. */
  readonly side: TourSide;
  /** Small uppercase line above the title. */
  readonly kicker: string;
  readonly title: string;
  /** One entry per paragraph. */
  readonly body: readonly string[];
  /** Overrides the primary button's label when "Next" would undersell the step. */
  readonly primaryLabel?: string;
}

/**
 * A short tour of one screen, offered the first time a learner lands there and
 * on request from Help → Tour this page. Every step sits on `surface`, and the
 * opening step is anchored: an auto-start waits for that anchor before it dims
 * anything, so a screen still loading — or behind a wall — is never toured.
 */
export interface PageTour {
  readonly surface: PageTourSurface;
  /** What Help and the card call the screen: "Practice", "My Scratch". */
  readonly name: string;
  readonly steps: readonly TourStep[];
}

export const LEARN_FIRST_RUN_TOUR: readonly TourStep[] = [
  {
    id: 'welcome',
    route: 'learn',
    anchor: null,
    side: 'bottom',
    kicker: 'First login',
    title: 'Welcome to BigO City',
    body: [
      'You do not grind problems here. You build a room for each pattern, then walk it back from memory until the walk is faster than the recall.',
      'A short walk, about a minute. You can leave at any point and pick it up again from Help.',
    ],
    primaryLabel: 'Take the tour',
  },
  {
    id: 'identity',
    route: 'learn',
    anchor: TOUR_ANCHORS.learnIdentity,
    side: 'bottom',
    kicker: 'Your guide',
    title: 'One face walks with you',
    body: [
      'Your level, your standing, and the BigO City character guiding you live here. They change as districts light up.',
    ],
  },
  {
    id: 'readings',
    route: 'learn',
    anchor: TOUR_ANCHORS.learnReadings,
    side: 'bottom',
    kicker: 'Your numbers',
    title: 'Readiness, not streaks',
    body: [
      'Readiness is the number that matters — how much you can produce from memory without the prompt. The streak only keeps you honest about showing up.',
    ],
  },
  {
    id: 'today',
    route: 'learn',
    anchor: TOUR_ANCHORS.learnToday,
    side: 'top',
    kicker: 'Start here daily',
    title: 'Today answers "what now"',
    body: [
      'One ordered run, sized to the time you have. It picks itself from what is due, what is weak, and how close your interview is.',
    ],
  },
  {
    id: 'reviews',
    route: 'learn',
    anchor: TOUR_ANCHORS.learnReviews,
    side: 'top',
    kicker: 'What has faded',
    title: 'Rooms come back before you lose them',
    body: [
      'Every room you build is scheduled to resurface as its strength decays. This is the queue that decides when.',
      'Next opens one, so you can see what a room actually is.',
    ],
    primaryLabel: 'Open the house',
  },
  {
    id: 'foyer',
    route: 'memory-rooms',
    anchor: TOUR_ANCHORS.roomsFoyer,
    side: 'bottom',
    kicker: 'The Memory House',
    title: 'Start from the foyer',
    body: [
      'The house opens on tonight’s walk — what is due, what is shaky, and what you have not opened yet. The catalog waits downstairs.',
    ],
    primaryLabel: 'Open a room',
  },
  {
    id: 'stage',
    route: 'memory-rooms',
    anchor: TOUR_ANCHORS.roomsStage,
    side: 'right',
    kicker: 'The Memory House',
    title: 'One room, one pattern',
    body: [
      'The room is the pattern. Nothing in it is decoration — every object standing in the room is one moving part of the algorithm.',
    ],
  },
  {
    id: 'key',
    route: 'memory-rooms',
    anchor: TOUR_ANCHORS.roomsKey,
    side: 'top',
    kicker: 'The grammar',
    title: 'Objects carry the meaning',
    body: [
      'The signs under the painting name what each object stands for — the same signs repeat in every room, so the second room costs far less to learn than the first.',
    ],
  },
  {
    id: 'house',
    route: 'memory-rooms',
    anchor: TOUR_ANCHORS.roomsHouse,
    side: 'bottom',
    kicker: 'Where you are',
    title: 'Rooms sit on a floor plan',
    body: [
      'Position is part of the memory. Knowing which room is next door is what lets you find a pattern under pressure instead of searching for it.',
    ],
  },
  {
    id: 'walk',
    route: 'memory-rooms',
    anchor: TOUR_ANCHORS.roomsWalk,
    side: 'bottom',
    kicker: 'The loop',
    title: 'Walk it, then say it back',
    body: [
      'Move through the rooms, then answer from memory before you reveal. Getting it wrong and correcting yourself is what moves the strength bar; re-reading barely does.',
    ],
  },
  {
    id: 'done',
    route: 'memory-rooms',
    anchor: null,
    side: 'bottom',
    kicker: "That's the loop",
    title: "You're set",
    body: [
      'Build, walk, produce. Today on My Learning always has your next run waiting.',
      'Help → Replay walkthrough brings this back whenever you want it.',
    ],
    primaryLabel: 'Start learning',
  },
];

/**
 * A step opens a leg when it is the first on its screen — the step the run
 * navigates for. Its anchor is the one that has to wait for a route to paint;
 * the rest of the leg is already beside it once it lands.
 */
export function stepOpensLeg(steps: readonly TourStep[], index: number): boolean {
  const step = steps[index];
  if (step == null) return false;
  const previous = steps[index - 1];
  return previous == null || previous.route !== step.route;
}

/** First index after the leg `index` belongs to, so a leg can be skipped whole. */
export function nextLegIndex(steps: readonly TourStep[], index: number): number {
  const step = steps[index];
  if (step == null) return steps.length;
  let cursor = index + 1;
  while (cursor < steps.length && steps[cursor]?.route === step.route) cursor += 1;
  return cursor;
}
