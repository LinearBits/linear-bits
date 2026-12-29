import { ROUTE_ANALYTICS_SURFACES } from '@/lib/navigation/routeManifest.generated';

export const ANALYTICS_SURFACES = [
  'about',
  'admin',
  'animation_hub',
  'articles',
  'billing',
  'booking',
  'certifications',
  'dojo',
  'enterprise',
  'enterprise_join',
  'enterprise_manage',
  'experiments',
  // Pages contributed by installed extensions; never replay-safe.
  'extension',
  'guide',
  'interview_canvas',
  'interview_hub',
  'jobs',
  'erp',
  'landing',
  'learning_dashboard',
  'learning_analytics',
  'learning_gallery',
  'learning_lesson',
  'learning_map',
  'learning_plans',
  'learning_problem',
  'learning_quiz',
  'mcp',
  'memory_alphabet',
  'memory_language',
  'memory_rooms',
  'memory_scenes',
  'mobile_practice',
  'my_scratch',
  'not_found',
  'onboarding',
  'pattern_verse',
  'pricing',
  'pro_features',
  'profile',
  'published_page',
  'question_sets',
  'reset_password',
  'rooms_studio',
  'account_activation',
  'gift_redemption',
  'store',
  'subscribed',
  'tech',
  'verification',
  'workspace',
] as const;

export type AnalyticsSurface = (typeof ANALYTICS_SURFACES)[number];

const SAFE_REPLAY_SURFACES = new Set<AnalyticsSurface>([
  'about',
  'articles',
  'guide',
  'certifications',
  'landing',
  'learning_dashboard',
  'learning_gallery',
  'learning_plans',
  'mcp',
  'memory_alphabet',
  'memory_language',
  'not_found',
  'onboarding',
  'pricing',
  'published_page',
  'tech',
]);

const HUB_SURFACES = {
  dashboard: 'learning_dashboard',
  gallery: 'learning_gallery',
  lesson: 'learning_lesson',
  plans: 'learning_plans',
  problem: 'learning_problem',
  quiz: 'learning_quiz',
} as const satisfies Record<string, AnalyticsSurface>;

/** Each page's `analytics` surface from its `*.route.ts`, plus the built-in not-found page. */
const ROUTE_SURFACES = {
  ...ROUTE_ANALYTICS_SURFACES,
  'not-found': 'not_found',
} as const satisfies Record<string, AnalyticsSurface>;

export function getAnalyticsSurface(
  route: keyof typeof ROUTE_SURFACES,
  hubPage: keyof typeof HUB_SURFACES,
  hasCmsPage: boolean,
): AnalyticsSurface {
  if (hasCmsPage) return 'published_page';
  if (route === 'learn' || route === 'workspace') return HUB_SURFACES[hubPage];
  return ROUTE_SURFACES[route];
}

export function isReplaySafeSurface(surface: AnalyticsSurface): boolean {
  return SAFE_REPLAY_SURFACES.has(surface);
}
