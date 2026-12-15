import { expect, it } from 'vitest';
import { castsShadow, SHADOW_CASTER_MIN } from './primitives';

it('lets only room-scale pieces cast shadows by default', () => {
  // A teacup, a book spine, a drawer pull: a few texels of the shadow map each.
  expect(castsShadow(0.08, 0.1, 0.08)).toBe(false);
  expect(castsShadow(0.02, 0.25, 0.18)).toBe(false);
  // A table top, a cabinet, a standee.
  expect(castsShadow(1.2, 0.04, 0.7)).toBe(true);
  expect(castsShadow(SHADOW_CASTER_MIN, 0, 0)).toBe(true);
  expect(castsShadow(-0.6, 0.1, 0.1)).toBe(true);
});
