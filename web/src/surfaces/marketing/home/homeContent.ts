/**
 * Learn landing links and feature-flag helpers mapping Learn capabilities to
 * their canonical routes and feature flags.
 */
import { pagePath } from '@/lib/navigation/appRoute';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import { ROUTE_FLAG_GATES, type GatedRoute } from '@/lib/navigation/routeDefs';
import { FREE_ROOM_HREF, FREE_ROOM_ITEM_ID } from '@/surfaces/account/onboarding/freeRoom';

type HomeFlag =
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
