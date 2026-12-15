import type { ProblemPlugin } from '@linear-anim/runtime';
import { simulatorPlugin, type PublicAnimationMeta } from './publicPlugin';

export function createPublicPrepPlugin(meta: PublicAnimationMeta): ProblemPlugin<any, any> {
  return simulatorPlugin(meta);
}
