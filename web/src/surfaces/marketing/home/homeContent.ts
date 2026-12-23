/**
 * Learn Level 2 landing catalog: pure data mapping every Learn capability to its
 * route and feature flag so tiles only appear when their destination route is open.
 */
import type { LucideIcon } from 'lucide-react';
import {
  BookOpenTextIcon,
  BotIcon,
  Building2Icon,
  CalendarCheckIcon,
  ChartNoAxesColumnIcon,
  ClapperboardIcon,
  Code2Icon,
  DoorOpenIcon,
  FlaskConicalIcon,
  Gamepad2Icon,
  LibraryBigIcon,
  MedalIcon,
  NetworkIcon,
  NotebookPenIcon,
  RepeatIcon,
  SmartphoneIcon,
  UsersIcon,
} from 'lucide-react';
import { DOJO_HUB_LABEL } from '@/lib/seo/site';
import { pagePath } from '@/lib/navigation/appRoute';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import { ROUTE_FLAG_GATES, type GatedRoute } from '@/lib/navigation/routeDefs';
import { FREE_ROOM_HREF, FREE_ROOM_ITEM_ID } from '@/surfaces/account/onboarding/freeRoom';

export type HomeFlag =
  | 'learn'
  | 'plans'
  | 'rooms'
  | 'memoryLanguage'
  | 'dojo'
  | 'mobile'
  | 'maps'
  | 'certs'
  | 'interviews'
  | 'jobs'
  | 'coach'
  | 'tech'
  | 'scratch'
  | 'analytics'
  | 'experiments';

export type HomeFlags = Readonly<Record<HomeFlag, boolean>>;

const HOME_FLAG_ROUTES: Readonly<Record<Exclude<HomeFlag, 'experiments'>, GatedRoute>> = {
  learn: 'workspace',
  plans: 'plans',
  rooms: 'learn-memory',
  memoryLanguage: 'learn-memory',
  dojo: 'dojo',
  mobile: 'mobile',
  maps: 'learn-memory',
  certs: 'certifications',
  interviews: 'interviews',
  jobs: 'jobs',
  coach: 'workspace',
  tech: 'tech',
  scratch: 'scratch',
  analytics: 'analytics',
};

export function routeOpenWith(
  flagOn: (key: FeatureFlagKey) => boolean,
  route: GatedRoute,
): boolean {
  const keys: readonly FeatureFlagKey[] = ROUTE_FLAG_GATES[route].keys;
  return keys.every((key) => flagOn(key));
}

export function homeFlagsFor(
  flagOn: (key: FeatureFlagKey) => boolean,
  jobsAccess: boolean,
): HomeFlags {
  const flags = {} as Record<HomeFlag, boolean>;
  for (const flag of Object.keys(HOME_FLAG_ROUTES) as Array<Exclude<HomeFlag, 'experiments'>>) {
    flags[flag] = routeOpenWith(flagOn, HOME_FLAG_ROUTES[flag]);
  }
  flags.rooms = flagOn('learn') && flagOn('memory_rooms');
  flags.maps = flagOn('learn') && flagOn('mind_maps');
  flags.jobs = flags.jobs && jobsAccess;
  flags.coach = flags.coach && flagOn('ai_coach');
  flags.experiments = isExperimentsEnabled();
  return flags;
}

const FREE_ROOM_REPLAY_HREF = `${FREE_ROOM_HREF}&mode=visualize&focus=problem`;

export const HOME_HREFS = {
  library: pagePath('workspace'),
  learn: pagePath('learn'),
  courses: pagePath('course'),
  animations: FREE_ROOM_REPLAY_HREF,
  experiments: pagePath('experiments'),
  roomsStudio: memoryHubPath('worlds'),
  freeRoom: FREE_ROOM_HREF,
  replay: FREE_ROOM_REPLAY_HREF,
  rooms: memoryHubPath('rooms'),
  roomForFreeProblem: `${memoryHubPath('rooms')}#p/${FREE_ROOM_ITEM_ID}`,
  city: memoryHubPath('grammar'),
  plans: pagePath('plans'),
  dojo: pagePath('dojo'),
  mobile: pagePath('mobile'),
  maps: memoryHubPath('recall'),
  certs: pagePath('certifications'),
  interviews: pagePath('interviews'),
  analytics: pagePath('analytics'),
  scratch: pagePath('scratch'),
  tech: pagePath('tech'),
  jobs: pagePath('jobs'),
  pricing: pagePath('pricing'),
} as const;

interface FeatureTile {
  id: string;
  title: string;
  line: string;
  href: string;
  icon: LucideIcon;
  flag?: HomeFlag;
  badge?: string;
}

export interface FeatureGroup {
  id: 'remember' | 'learn' | 'prove';
  title: string;
  blurb: string;
  tier?: 'core' | 'secondary';
  tiles: readonly FeatureTile[];
}

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: 'remember',
    title: 'Memorize & visualize',
    blurb: 'Visual rooms, animations, and spaced recall that prevent forgetting.',
    tier: 'core',
    tiles: [
      {
        id: 'city',
        title: 'BigO City & Memory Language',
        line: 'Meet the guides and visual grammar for every coding topic.',
        href: HOME_HREFS.city,
        icon: Building2Icon,
        flag: 'memoryLanguage',
      },
      {
        id: 'rooms',
        title: 'Memory House & Rooms',
        line: 'Explore interactive scenes that encode each algorithm invariant.',
        href: HOME_HREFS.rooms,
        icon: DoorOpenIcon,
        flag: 'rooms',
      },
      {
        id: 'animations',
        title: 'Animation Hub',
        line: 'Step through interactive algorithm and data-structure replays.',
        href: HOME_HREFS.animations,
        icon: ClapperboardIcon,
        flag: 'learn',
      },
      {
        id: 'experiments',
        title: 'Labs & Experiments',
        line: 'Interactive DP mind maps, tokenizers, and memory labs.',
        href: HOME_HREFS.experiments,
        icon: FlaskConicalIcon,
        flag: 'experiments',
      },
      {
        id: 'reviews',
        title: 'Spaced reviews',
        line: 'See which patterns are due before they fade.',
        href: HOME_HREFS.learn,
        icon: RepeatIcon,
        flag: 'learn',
      },
      {
        id: 'swipe',
        title: 'Review deck',
        line: 'Quick mobile recall cards on the go.',
        href: HOME_HREFS.mobile,
        icon: SmartphoneIcon,
        flag: 'mobile',
      },
    ],
  },
  {
    id: 'learn',
    title: 'Courses & architecture',
    blurb: 'Structured paths from fundamentals to system design.',
    tier: 'core',
    tiles: [
      {
        id: 'courses',
        title: 'Courses',
        line: 'Algorithms, data structures, languages, and system design tracks.',
        href: HOME_HREFS.courses,
        icon: LibraryBigIcon,
        flag: 'learn',
      },
      {
        id: 'plans',
        title: 'Practice plans',
        line: 'Target a company, topic set, or timed session.',
        href: HOME_HREFS.plans,
        icon: CalendarCheckIcon,
        flag: 'plans',
      },
      {
        id: 'maps',
        title: 'Mind Maps',
        line: 'See how concepts and patterns connect across chapters.',
        href: HOME_HREFS.maps,
        icon: NetworkIcon,
        flag: 'maps',
      },
      {
        id: 'tech',
        title: 'Full-Stack Hub',
        line: 'Compare real-world tools and architecture trade-offs.',
        href: HOME_HREFS.tech,
        icon: BookOpenTextIcon,
        flag: 'tech',
      },
      {
        id: 'scratch',
        title: 'My Scratch',
        line: 'Notes and sketches tied directly to each problem.',
        href: HOME_HREFS.scratch,
        icon: NotebookPenIcon,
        flag: 'scratch',
      },
    ],
  },
  {
    id: 'prove',
    title: 'Code, coach & prove',
    blurb: 'Write solutions from memory and rehearse interviews.',
    tier: 'core',
    tiles: [
      {
        id: 'code',
        title: 'Code Studio',
        line: 'Rebuild solutions notes-away and run multi-language tests.',
        href: HOME_HREFS.freeRoom,
        icon: Code2Icon,
        flag: 'learn',
      },
      {
        id: 'coach',
        title: 'AI Coach',
        line: 'Ask for hints, edge cases, or complexity feedback.',
        href: HOME_HREFS.freeRoom,
        icon: BotIcon,
        flag: 'coach',
        badge: 'Pro',
      },
      {
        id: 'dojo',
        title: DOJO_HUB_LABEL,
        line: 'Practice pattern recognition in short arcade rounds.',
        href: HOME_HREFS.dojo,
        icon: Gamepad2Icon,
        flag: 'dojo',
      },
      {
        id: 'interviews',
        title: 'Mock interviews',
        line: 'Walk a partner through solutions on a shared board.',
        href: HOME_HREFS.interviews,
        icon: UsersIcon,
        flag: 'interviews',
      },
      {
        id: 'analytics',
        title: 'Analytics',
        line: 'Spot weak areas, mastery velocity, and recall trends.',
        href: HOME_HREFS.analytics,
        icon: ChartNoAxesColumnIcon,
        flag: 'analytics',
      },
      {
        id: 'certs',
        title: 'Certifications',
        line: 'Pass graded assessments to issue track credentials.',
        href: HOME_HREFS.certs,
        icon: MedalIcon,
        flag: 'certs',
      },
    ],
  },
];

export function visibleByFlag<T extends { flag?: HomeFlag }>(
  items: readonly T[],
  flags: HomeFlags,
): T[] {
  return items.filter((item) => !item.flag || flags[item.flag]);
}
