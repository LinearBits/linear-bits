/**
 * Landing content: the journey map's stations and the "everything in one
 * place" atlas. Pure data — the components only lay it out — so the copy can
 * be read (and audited for honest claims) in one file.
 *
 * Counts never appear here as literals: anything numeric the page quotes comes
 * from `useSiteStats` (see landingCopyCounts.test.ts).
 */
import type { LucideIcon } from 'lucide-react';
import {
  BookOpenText,
  Bot,
  Building2,
  FileText,
  KanbanSquare,
  Search,
  WandSparkles,
  CalendarCheck,
  ChartNoAxesColumn,
  Clapperboard,
  Code2,
  DoorOpen,
  Gamepad2,
  LibraryBig,
  Medal,
  Network,
  NotebookPen,
  Repeat,
  Smartphone,
  Users,
} from 'lucide-react';
import { DOJO_HUB_LABEL } from '@/lib/seo/site';
import { pagePath } from '@/lib/navigation/appRoute';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import { ROUTE_FLAG_GATES, type GatedRoute } from '@/lib/navigation/routeDefs';
import { FREE_ROOM_HREF, FREE_ROOM_ITEM_ID } from '@/surfaces/account/onboarding/freeRoom';

/** Flags the landing reads; a tile or station with a flag hides when it is off. */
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
  | 'analytics';

export type HomeFlags = Readonly<Record<HomeFlag, boolean>>;

/**
 * The route each landing flag stands for. A tile, station or door opens that
 * route, so it shows exactly when the route itself would let the visitor in.
 * Flags picked by hand drifted: the atlas showed Tech, Scratch and Analytics
 * on `learn` alone, and BigO City without `learn`, and each one then opened
 * "… is unavailable".
 */
const HOME_FLAG_ROUTES: Readonly<Record<HomeFlag, GatedRoute>> = {
  learn: 'workspace',
  plans: 'plans',
  rooms: 'memory-rooms',
  memoryLanguage: 'memory-language',
  dojo: 'dojo',
  mobile: 'mobile',
  maps: 'mind-maps',
  certs: 'certifications',
  interviews: 'interviews',
  jobs: 'jobs',
  coach: 'workspace',
  tech: 'tech',
  scratch: 'scratch',
  analytics: 'analytics',
};

/** Whether `route` is open under `flagOn`, by the route guard's own flag list. */
export function routeOpenWith(
  flagOn: (key: FeatureFlagKey) => boolean,
  route: GatedRoute,
): boolean {
  const keys: readonly FeatureFlagKey[] = ROUTE_FLAG_GATES[route].keys;
  return keys.every((key) => flagOn(key));
}

/** Every landing flag, from the routes they open. Jobs also needs the viewer's access. */
export function homeFlagsFor(
  flagOn: (key: FeatureFlagKey) => boolean,
  jobsAccess: boolean,
): HomeFlags {
  const flags = {} as Record<HomeFlag, boolean>;
  for (const flag of Object.keys(HOME_FLAG_ROUTES) as HomeFlag[]) {
    flags[flag] = routeOpenWith(flagOn, HOME_FLAG_ROUTES[flag]);
  }
  flags.jobs = flags.jobs && jobsAccess;
  flags.coach = flags.coach && flagOn('ai_coach');
  return flags;
}

const FREE_ROOM_REPLAY_HREF = `${FREE_ROOM_HREF}&mode=visualize&focus=problem`;

export const HOME_HREFS = {
  library: pagePath('workspace'),
  learn: pagePath('learn'),
  freeRoom: FREE_ROOM_HREF,
  replay: FREE_ROOM_REPLAY_HREF,
  rooms: pagePath('memory-rooms'),
  roomForFreeProblem: `${pagePath('memory-rooms')}#p/${FREE_ROOM_ITEM_ID}`,
  city: pagePath('memory-language'),
  plans: pagePath('plans'),
  dojo: pagePath('dojo'),
  mobile: pagePath('mobile'),
  maps: pagePath('mind-maps'),
  certs: pagePath('certifications'),
  interviews: pagePath('interviews'),
  analytics: pagePath('analytics'),
  scratch: pagePath('scratch'),
  tech: pagePath('tech'),
  jobs: pagePath('jobs'),
  // Jobs sub-pages, spelled out: the landing may not import the sealed Jobs module.
  jobSearch: `${pagePath('jobs')}/search`,
  jobPipeline: `${pagePath('jobs')}/pipeline`,
  jobResumes: `${pagePath('jobs')}/resumes`,
  jobApplyAI: `${pagePath('jobs')}/apply/ai`,
  pricing: pagePath('pricing'),
  whyYouForget: pagePath('why-you-forget'),
} as const;

export type StationArt = 'read' | 'watch' | 'scene' | 'code' | 'recall' | 'play' | 'talk';

export interface JourneyStation {
  id: string;
  /** Short verb on the station's tab. */
  verb: string;
  title: string;
  body: string;
  /** Hand-written note beside the path. */
  note: string;
  /** Memorization stations get the highlight and the review loop. */
  memory?: boolean;
  art: StationArt;
  link: { label: string; href: string };
  flag?: HomeFlag;
}

export const JOURNEY: readonly JourneyStation[] = [
  {
    id: 'read',
    verb: 'Read',
    title: 'Read the problem',
    body: 'In Two Sum, find two numbers that add up to a target and return their indices. Start with the examples.',
    note: 'start here',
    art: 'read',
    link: { label: 'Browse problems', href: HOME_HREFS.library },
    flag: 'learn',
  },
  {
    id: 'watch',
    verb: 'Watch',
    title: 'Trace the solution',
    body: 'Follow the code as the hash map fills. Watch what happens when the next number completes the pair.',
    note: 'watch the map',
    art: 'watch',
    link: { label: 'Watch Two Sum', href: HOME_HREFS.replay },
    flag: 'learn',
  },
  {
    id: 'remember',
    verb: 'Remember',
    title: 'Picture the cabinet',
    body: 'Imagine looking for the missing number in a drawer before filing the one in your hand.',
    note: 'check before you store',
    memory: true,
    art: 'scene',
    link: { label: 'Open the Two Sum room', href: HOME_HREFS.roomForFreeProblem },
    flag: 'rooms',
  },
  {
    id: 'rebuild',
    verb: 'Rebuild',
    title: 'Write it from memory',
    body: 'Choose a language in Code Studio, write the solution without notes and run the tests.',
    note: 'try it without hints',
    art: 'code',
    link: { label: 'Open Code Studio', href: HOME_HREFS.freeRoom },
    flag: 'learn',
  },
  {
    id: 'recall',
    verb: 'Recall',
    title: 'Review the pattern',
    body: 'Come back for a scheduled review. Can you remember why you checked the map before adding the next number?',
    note: 'picture the cabinet again',
    memory: true,
    art: 'recall',
    link: { label: 'How reviews work', href: HOME_HREFS.whyYouForget },
    flag: 'learn',
  },
  {
    id: 'play',
    verb: 'Play',
    title: 'Try a quick game',
    body: 'Practice spotting patterns in short arcade games. Each round gives you another example to solve.',
    note: 'try another round',
    art: 'play',
    link: { label: `Open ${DOJO_HUB_LABEL}`, href: HOME_HREFS.dojo },
    flag: 'dojo',
  },
  {
    id: 'rehearse',
    verb: 'Rehearse',
    title: 'Explain your approach',
    body: 'Use a shared board to walk a partner through Two Sum. Explain why the hash map lets you solve it in one pass.',
    note: 'say it out loud',
    art: 'talk',
    link: { label: 'Try a mock interview', href: HOME_HREFS.interviews },
    flag: 'interviews',
  },
];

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
  id: 'learn' | 'remember' | 'prove' | 'land';
  title: string;
  blurb: string;
  memory?: boolean;
  tier?: 'core' | 'secondary';
  tiles: readonly FeatureTile[];
}

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: 'learn',
    title: 'Study the code',
    blurb: 'See how the code works.',
    tier: 'core',
    tiles: [
      {
        id: 'library',
        title: 'Studio',
        line: 'Interview problems by pattern and difficulty.',
        href: HOME_HREFS.library,
        icon: LibraryBig,
        flag: 'learn',
      },
      {
        id: 'replays',
        title: 'Step-by-step replays',
        line: 'Follow Two Sum alongside the code.',
        href: HOME_HREFS.replay,
        icon: Clapperboard,
        flag: 'learn',
      },
      {
        id: 'plans',
        title: 'Practice',
        line: 'Choose a company, problem set or session.',
        href: HOME_HREFS.plans,
        icon: CalendarCheck,
        flag: 'plans',
      },
      {
        id: 'maps',
        title: 'Mind Maps',
        line: 'See how the ideas in a topic connect.',
        href: HOME_HREFS.maps,
        icon: Network,
        flag: 'maps',
      },
      {
        id: 'tech',
        title: 'Full-Stack Hub',
        line: 'Look up tools in the Tech Encyclopedia.',
        href: HOME_HREFS.tech,
        icon: BookOpenText,
        flag: 'tech',
      },
    ],
  },
  {
    id: 'remember',
    title: 'Picture a pattern',
    blurb: 'Use a visual cue to recall the steps.',
    memory: true,
    tier: 'core',
    tiles: [
      {
        id: 'rooms',
        title: 'Memory Rooms',
        line: 'Explore a scene that illustrates a solution.',
        href: HOME_HREFS.rooms,
        icon: DoorOpen,
        flag: 'rooms',
      },
      {
        id: 'city',
        title: 'BigO City',
        line: 'Meet the guide for each coding topic.',
        href: HOME_HREFS.city,
        icon: Building2,
        flag: 'memoryLanguage',
      },
      {
        id: 'reviews',
        title: 'Spaced reviews',
        line: 'See which problems are due for review.',
        href: HOME_HREFS.learn,
        icon: Repeat,
        flag: 'learn',
      },
      {
        id: 'swipe',
        title: 'Review deck',
        line: 'Review patterns on your phone.',
        href: HOME_HREFS.mobile,
        icon: Smartphone,
        flag: 'mobile',
      },
      {
        id: 'scratch',
        title: 'My Scratch',
        line: 'Notes and sketches tied to each problem.',
        href: HOME_HREFS.scratch,
        icon: NotebookPen,
        flag: 'scratch',
      },
    ],
  },
  {
    id: 'prove',
    title: 'Test your skills',
    blurb: 'Write code and explain your reasoning.',
    tier: 'core',
    tiles: [
      {
        id: 'code',
        title: 'Code Studio',
        line: 'Write and test your Two Sum solution.',
        href: HOME_HREFS.freeRoom,
        icon: Code2,
        flag: 'learn',
      },
      {
        id: 'coach',
        title: 'AI Coach',
        line: 'Ask for a hint or help with an edge case.',
        href: HOME_HREFS.freeRoom,
        icon: Bot,
        flag: 'coach',
        badge: 'Pro',
      },
      {
        id: 'dojo',
        title: DOJO_HUB_LABEL,
        line: 'Practice patterns in short arcade games.',
        href: HOME_HREFS.dojo,
        icon: Gamepad2,
        flag: 'dojo',
      },
      {
        id: 'analytics',
        title: 'Analytics',
        line: 'Find patterns that need more practice.',
        href: HOME_HREFS.analytics,
        icon: ChartNoAxesColumn,
        flag: 'analytics',
      },
      {
        id: 'interviews',
        title: 'Mock interviews',
        line: 'Explain a solution on a shared board.',
        href: HOME_HREFS.interviews,
        icon: Users,
        flag: 'interviews',
      },
      {
        id: 'certs',
        title: 'Certifications',
        line: 'Pass an assessment to earn a certificate.',
        href: HOME_HREFS.certs,
        icon: Medal,
        flag: 'certs',
      },
    ],
  },
  {
    id: 'land',
    title: 'Job search and applications',
    blurb: 'From the first saved role to the final interview.',
    tier: 'secondary',
    tiles: [
      {
        id: 'job-search',
        title: 'Find Jobs',
        line: 'Search engineering roles across job boards.',
        href: HOME_HREFS.jobSearch,
        icon: Search,
        flag: 'jobs',
      },
      {
        id: 'resumes',
        title: 'Résumés',
        line: 'Tailor a résumé to each posting.',
        href: HOME_HREFS.jobResumes,
        icon: FileText,
        flag: 'jobs',
      },
      {
        id: 'pipeline',
        title: 'Pipeline',
        line: 'Track each application and interview.',
        href: HOME_HREFS.jobPipeline,
        icon: KanbanSquare,
        flag: 'jobs',
      },
      {
        id: 'ai-apply',
        title: 'AI Apply',
        line: 'Review matches or apply automatically.',
        badge: 'Pro',
        href: HOME_HREFS.jobApplyAI,
        icon: WandSparkles,
        flag: 'jobs',
      },
    ],
  },
];

export interface SceneShot {
  id: string;
  title: string;
  pattern: string;
  image: string;
  /** Short muted loop; the image is its poster. */
  video?: string;
}

/** Real memory scenes shipped under `public/assets`. */
export const SCENE_SHOTS: readonly SceneShot[] = [
  {
    id: 'two-sum',
    title: 'The Shared Cabinet',
    pattern: 'Two Sum · hash map',
    image: '/assets/landing/two-sum-cabinet-720.webp',
  },
  {
    id: 'bfs',
    title: 'Gigabyte’s Ripples',
    pattern: 'Breadth-first search · level by level',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    video: '/assets/landing/hero-bfs-gigabyte.mp4',
  },
  {
    id: 'two-sum-sorted',
    title: 'The Caliper Bench',
    pattern: 'Two Sum II · two pointers',
    image: '/assets/landing/two-sum-sorted-room-800.webp',
  },
  {
    id: 'backtracking',
    title: 'The Branching Quest',
    pattern: 'Backtracking · choose, explore, undo',
    image: '/assets/landing/hero-backtracking-quest.webp',
    video: '/assets/landing/hero-backtracking-quest.mp4',
  },
  {
    id: 'dfs',
    title: 'The Professor’s Descent',
    pattern: 'Depth-first search · explore one path',
    image: '/assets/landing/hero-dfs-professor-quest.jpg',
    video: '/assets/landing/hero-dfs-professor-quest.mp4',
  },
  {
    id: 'two-pointers',
    title: 'Two Pointers Hall',
    pattern: 'Two pointers · close in',
    image: '/assets/landing/hero-two-pointers-hall.webp',
  },
];

export function visibleByFlag<T extends { flag?: HomeFlag }>(
  items: readonly T[],
  flags: HomeFlags,
): T[] {
  return items.filter((item) => !item.flag || flags[item.flag]);
}
