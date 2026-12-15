import { createHash } from 'node:crypto';

export const EXPECTED_ANIMATION_COUNT = 381;
export const EXPECTED_ANIMATION_ID_DIGEST =
  'd4504524112bdb5cfd73d73faba6fb947bb488a32ffc31eb5c0d11286031abbe';

export function assertAnimationInventory(ids) {
  if (!Array.isArray(ids)) throw new Error('animation inventory ids must be an array');
  const normalized = ids.map((id) => (typeof id === 'string' ? id.trim() : '')).sort();
  if (normalized.some((id) => !id)) throw new Error('animation inventory contains an empty id');
  if (new Set(normalized).size !== normalized.length) {
    throw new Error('animation inventory contains duplicate ids');
  }
  if (normalized.length !== EXPECTED_ANIMATION_COUNT) {
    throw new Error(
      `animation inventory count ${normalized.length} does not match ${EXPECTED_ANIMATION_COUNT}`,
    );
  }
  const digest = createHash('sha256').update(normalized.join('\n')).digest('hex');
  if (digest !== EXPECTED_ANIMATION_ID_DIGEST) {
    throw new Error(`animation inventory id digest ${digest} does not match the reviewed contract`);
  }
  return { count: normalized.length, digest };
}
