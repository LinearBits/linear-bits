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
    title: 'Pick a problem',
    body: 'A library of interview problems sorted by pattern. Each opens as a short brief with worked test cases.',
    note: 'start here',
    art: 'read',
    link: { label: 'Open the library', href: HOME_HREFS.library },
    flag: 'learn',
  },
  {
    id: 'watch',
    verb: 'Watch',
    title: 'See the solution move',
    body: 'Animate plays the answer one step at a time beside its code — pointers slide, the map fills, the result lights up.',
    note: 'watch before you write',
    art: 'watch',
    link: { label: 'Watch Two Sum', href: HOME_HREFS.replay },
    flag: 'learn',
  },
  {
    id: 'remember',
    verb: 'Remember',
    title: 'Picture it once',
    body: 'Every problem gets a memory scene: the trick drawn as one small room you can walk through in your head.',
    note: 'the part most prep skips',
    memory: true,
    art: 'scene',
    link: { label: 'See a memory room', href: HOME_HREFS.rooms },
    flag: 'rooms',
  },
  {
    id: 'rebuild',
    verb: 'Rebuild',
    title: 'Write it from memory',
    body: 'Code Studio gives you a blank editor in your language and runs real tests where the problem has them.',
    note: 'notes away!',
    art: 'code',
    link: { label: 'Open Code Studio', href: HOME_HREFS.freeRoom },
    flag: 'learn',
  },
  {
    id: 'recall',
    verb: 'Recall',
    title: 'Come back before you forget',
    body: 'Short recall checks return on a schedule — at your desk or as a swipe deck on your phone.',
    note: 'loop back until it sticks',
    memory: true,
    art: 'recall',
    link: { label: 'How reviews work', href: HOME_HREFS.whyYouForget },
    flag: 'learn',
  },
  {
    id: 'play',
    verb: 'Play',
    title: 'Drill it as a game',
    body: 'The Game Dojo turns a pattern into quick arcade levels, so the move turns into reflex.',
    note: 'yes, games',
    art: 'play',
    link: { label: 'Enter the Dojo', href: HOME_HREFS.dojo },
    flag: 'dojo',
  },
  {
    id: 'rehearse',
    verb: 'Rehearse',
    title: 'Say it out loud',
    body: 'Practise explaining on a shared canvas and code board, the way the real interview runs.',
    note: 'then prove it',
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
    title: 'Learn & Visualize',
    blurb: 'See how each pattern moves.',
    tier: 'core',
    tiles: [
      {
        id: 'library',
        title: 'Problem library',
        line: 'Interview problems by pattern and difficulty.',
        href: HOME_HREFS.library,
        icon: LibraryBig,
        flag: 'learn',
      },
      {
        id: 'replays',
        title: 'Step-by-step replays',
        line: 'Watch any solution run beside its code.',
        href: HOME_HREFS.replay,
        icon: Clapperboard,
        flag: 'learn',
      },
      {
        id: 'plans',
        title: 'Practice plans',
        line: 'Day-by-day plans for your interview date.',
        href: HOME_HREFS.plans,
        icon: CalendarCheck,
        flag: 'plans',
      },
      {
        id: 'maps',
        title: 'Mind maps',
        line: 'Each topic on one map you can scan.',
        href: HOME_HREFS.maps,
        icon: Network,
        flag: 'maps',
      },
      {
        id: 'tech',
        title: 'Tech encyclopedia',
        line: 'Plain-English entries for tools and terms.',
        href: HOME_HREFS.tech,
        icon: BookOpenText,
        flag: 'tech',
      },
    ],
  },
  {
    id: 'remember',
    title: 'Remember & Anchor',
    blurb: 'Build a memory scene that lasts.',
    memory: true,
    tier: 'core',
    tiles: [
      {
        id: 'rooms',
        title: 'Memory rooms',
        line: 'A painted scene for every problem.',
        href: HOME_HREFS.rooms,
        icon: DoorOpen,
        flag: 'rooms',
      },
      {
        id: 'city',
        title: 'BigO City',
        line: 'A cast of characters, one per pattern.',
        href: HOME_HREFS.city,
        icon: Building2,
        flag: 'memoryLanguage',
      },
      {
        id: 'reviews',
        title: 'Spaced reviews',
        line: 'Recall checks that return before you forget.',
        href: HOME_HREFS.learn,
        icon: Repeat,
        flag: 'learn',
      },
      {
        id: 'swipe',
        title: 'Swipe deck',
        line: 'Review patterns on your phone.',
        href: HOME_HREFS.mobile,
        icon: Smartphone,
        flag: 'mobile',
      },
      {
        id: 'scratch',
        title: 'Scratch pad',
        line: 'Notes and sketches tied to each problem.',
        href: HOME_HREFS.scratch,
        icon: NotebookPen,
        flag: 'scratch',
      },
    ],
  },
  {
    id: 'prove',
    title: 'Rebuild & Prove',
    blurb: 'Code from recall under interview pressure.',
    tier: 'core',
    tiles: [
      {
        id: 'code',
        title: 'Code Studio',
        line: 'A blank editor and real tests where they exist.',
        href: HOME_HREFS.freeRoom,
        icon: Code2,
        flag: 'learn',
      },
      {
        id: 'coach',
        title: 'AI Coach',
        line: 'Hints and code reviews when you are stuck.',
        href: HOME_HREFS.freeRoom,
        icon: Bot,
        flag: 'learn',
        badge: 'Pro',
      },
      {
        id: 'dojo',
        title: 'Game Dojo',
        line: 'Arcade levels that drill one pattern.',
        href: HOME_HREFS.dojo,
        icon: Gamepad2,
        flag: 'dojo',
      },
      {
        id: 'analytics',
        title: 'Progress analytics',
        line: 'See which patterns are solid and which slip.',
        href: HOME_HREFS.analytics,
        icon: ChartNoAxesColumn,
        flag: 'analytics',
      },
      {
        id: 'interviews',
        title: 'Mock interviews',
        line: 'A shared canvas to practise out loud.',
        href: HOME_HREFS.interviews,
        icon: Users,
        flag: 'interviews',
      },
      {
        id: 'certs',
        title: 'Certifications',
        line: 'Pass a topic assessment, earn its certificate.',
        href: HOME_HREFS.certs,
        icon: Medal,
        flag: 'certs',
      },
    ],
  },
  {
    id: 'land',
    title: 'Optional Career & Jobs Suite',
    blurb: 'Secondary career tools alongside your prep whenever you are ready to apply.',
    tier: 'secondary',
    tiles: [
      {
        id: 'job-search',
        title: 'Job search',
        line: 'Tech roles from many boards, one search.',
        href: HOME_HREFS.jobSearch,
        icon: Search,
        flag: 'jobs',
      },
      {
        id: 'resumes',
        title: 'Résumé studio',
        line: 'Tailor a résumé to each posting.',
        href: HOME_HREFS.jobResumes,
        icon: FileText,
        flag: 'jobs',
      },
      {
        id: 'pipeline',
        title: 'Application tracker',
        line: 'Every application, applied to offer.',
        href: HOME_HREFS.jobPipeline,
        icon: KanbanSquare,
        flag: 'jobs',
      },
      {
        id: 'ai-apply',
        title: 'AI Apply',
        line: 'Fills application forms for you to check.',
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
    title: 'The shared cabinet',
    pattern: 'Two Sum · hash map',
    image: '/assets/landing/two-sum-cabinet-720.webp',
  },
  {
    id: 'bfs',
    title: 'Gigabyte’s ripples',
    pattern: 'BFS · level by level',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    video: '/assets/landing/hero-bfs-gigabyte.mp4',
  },
  {
    id: 'two-sum-sorted',
    title: 'The caliper bench',
    pattern: 'Two Sum II · two pointers',
    image: '/assets/landing/two-sum-sorted-room-800.webp',
  },
  {
    id: 'backtracking',
    title: 'The branching quest',
    pattern: 'Backtracking · choose, explore, undo',
    image: '/assets/landing/hero-backtracking-quest.webp',
    video: '/assets/landing/hero-backtracking-quest.mp4',
  },
  {
    id: 'dfs',
    title: 'The professor’s descent',
    pattern: 'DFS · go deep, come back',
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
