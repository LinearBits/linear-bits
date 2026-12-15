import type { ProblemPlugin } from '@linear-anim/runtime';
import { invalidateAlternativeSimulators, loadAlternativeSimulator } from './alternativeSimulators';
import { splitAlternativeAnimationId } from './imported/prepAlternativeIds';
import { invalidateSimulator, loadSimulator } from './imported/simulators/runtime';
import { simulatorPlugin, type PublicAnimationMeta } from './publicPlugin';

const loaded = new Map<string, Promise<ProblemPlugin<any, any>>>();

export function loadPublicImportedAnimation(
  meta: PublicAnimationMeta,
): Promise<ProblemPlugin<any, any>> {
  const cached = loaded.get(meta.id);
  if (cached) return cached;

  const alternative = meta.problemId ? splitAlternativeAnimationId(meta.id) : null;
  const pending = (
    alternative
      ? Promise.all([
          loadAlternativeSimulator(alternative.problemId, alternative.approachId),
          loadSimulator(alternative.problemId, meta.title, meta.category ?? ''),
        ]).then(([alt, sim]) =>
          simulatorPlugin(meta, alt && { ...alt, inputs: alt.inputs ?? sim?.inputs ?? [] }),
        )
      : loadSimulator(meta.id, meta.title, meta.category ?? '').then((simulator) =>
          simulatorPlugin(meta, simulator),
        )
  ).finally(() => {
    if (loaded.get(meta.id) === pending) loaded.delete(meta.id);
  });
  loaded.set(meta.id, pending);
  return pending;
}

export function invalidatePublicImportedAnimation(id?: string): void {
  if (id) loaded.delete(id);
  else loaded.clear();
  invalidateSimulator(id);
  invalidateAlternativeSimulators();
}
