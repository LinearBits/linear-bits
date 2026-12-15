import type { ProblemPlugin } from '@linear-anim/runtime';
import { splitAlternativeAnimationId } from './imported/prepAlternativeIds';
import {
  invalidatePrepAlternativeSimulator,
  loadPrepAlternativeSimulatorById,
} from './imported/prepSimulators/alternativeRuntime';
import { invalidatePrepSimulator, loadPrepSimulatorById } from './imported/prepSimulators/runtime';
import { simulatorPlugin, type PublicAnimationMeta } from './publicPlugin';

const MAX_LOADED_PREP_ANIMATIONS = 8;
const loaded = new Map<string, Promise<ProblemPlugin<any, any>>>();

export function loadPublicPrepAnimation(
  meta: PublicAnimationMeta,
): Promise<ProblemPlugin<any, any>> {
  const cached = loaded.get(meta.id);
  if (cached) {
    loaded.delete(meta.id);
    loaded.set(meta.id, cached);
    return cached;
  }

  const alternative = meta.problemId ? splitAlternativeAnimationId(meta.id) : null;
  const pending = (
    alternative
      ? Promise.all([
          loadPrepAlternativeSimulatorById(alternative.problemId, alternative.approachId),
          loadPrepSimulatorById(alternative.problemId),
        ]).then(([alt, sim]) =>
          simulatorPlugin(meta, alt && { ...alt, inputs: alt.inputs ?? sim?.inputs ?? [] }),
        )
      : loadPrepSimulatorById(meta.id).then((simulator) => simulatorPlugin(meta, simulator))
  ).catch((err) => {
    if (loaded.get(meta.id) === pending) loaded.delete(meta.id);
    throw err;
  });
  if (loaded.size >= MAX_LOADED_PREP_ANIMATIONS) {
    const oldestKey = loaded.keys().next().value;
    if (oldestKey !== undefined) loaded.delete(oldestKey);
  }
  loaded.set(meta.id, pending);
  return pending;
}

export function invalidatePublicPrepAnimation(id?: string): void {
  if (id) loaded.delete(id);
  else loaded.clear();
  invalidatePrepSimulator(id);
  invalidatePrepAlternativeSimulator();
}
