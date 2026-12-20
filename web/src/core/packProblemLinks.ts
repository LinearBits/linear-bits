import { PACK_PROBLEM_LINKS, type PackProblemLinks } from '@/lib/_generated/packProblemLinks';
import { hasOwn } from '@/lib/runtime/hasOwn';

/**
 * A pack problem's authored neighbours and whether it has a doodle explainer.
 * Every problem page asks, so this reads the generated table instead of
 * `packAnimations`, which holds every pack problem's content.
 */
export function getPackProblemLinks(id: string): PackProblemLinks | undefined {
  return hasOwn(PACK_PROBLEM_LINKS, id) ? PACK_PROBLEM_LINKS[id] : undefined;
}
