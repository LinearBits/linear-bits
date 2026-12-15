import { isOrbitReaction, type OrbitReaction } from '@/lib/orbit/reactions';

/** Read the shell under the pointer. Rings are inert; faces and picker keys carry `data-shell`. */
export function orbitShellFromTarget(target: EventTarget | null): OrbitReaction | null {
  if (!(target instanceof Element)) return null;
  const shell = target.closest('[data-shell]')?.getAttribute('data-shell');
  return isOrbitReaction(shell) ? shell : null;
}
