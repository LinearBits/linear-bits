import { z } from 'zod';
import type { ResponseSchema } from './schema';

/**
 * Boundary schemas for the highest-risk endpoints: the session (`/api/auth/me`
 * and the sign-in responses), billing, and the learner-sync reads.
 *
 * Each one is a *key check*, not a re-declaration of the wire type. It names the
 * keys a screen dereferences without a guard and fails the response when one is
 * missing or the wrong primitive. Everything else passes through untouched, and
 * the original body (not Zod's copy) is what the caller receives, so an unlisted
 * field is never stripped and object identity is preserved for shared reads.
 * Keep them that loose: a schema stricter than the server's real contract turns
 * a harmless addition into an outage.
 */
function keyCheck<T>(shape: z.ZodType): ResponseSchema<T> {
  return {
    parse(input: unknown): T {
      shape.parse(input);
      return input as T;
    },
  };
}

const profileShape = z.looseObject({
  id: z.string().min(1),
  display_name: z.string().optional(),
  is_admin: z.boolean().optional(),
  is_anonymous: z.boolean().optional(),
  plan_id: z.string().optional(),
  subscription_status: z.string().optional(),
  account_status: z.string().optional(),
  xp: z.number().optional(),
  level: z.number().optional(),
});

/** `GET /api/auth/me` (and the profile inside every sign-in response). */
export const profileResponseSchema = <T>(): ResponseSchema<T> => keyCheck<T>(profileShape);

/** `POST /api/auth/otp/verify` and the other sign-in calls that mint a session. */
export const authSessionResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(z.looseObject({ profile_id: z.string().min(1), profile: profileShape }));

const planShape = z.looseObject({
  id: z.string(),
  name: z.string(),
  price_cents: z.number(),
  interval: z.string(),
  features: z.array(z.string()),
});

/** `GET /api/billing/catalog`. */
export const billingCatalogResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(z.looseObject({ plans: z.array(planShape), enabled: z.boolean() }));

/** `GET /api/billing/me`: the entitlement document every gate reads. */
export const billingMeResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(
    z.looseObject({
      plan_id: z.string(),
      subscription_status: z.string(),
      flags: z.record(z.string(), z.boolean()),
      limits: z.record(z.string(), z.number()),
      balances: z.record(z.string(), z.number()),
    }),
  );

const progressRowShape = z.looseObject({ problemId: z.string(), updatedAt: z.string() });
const reviewCardShape = z.looseObject({ problemId: z.string(), due: z.string() });

/** One page of `GET /api/progress`. */
export const progressPageResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(z.looseObject({ problems: z.array(progressRowShape) }));

/** `GET /api/reviews/due`. */
export const reviewsDueResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(z.looseObject({ cards: z.array(reviewCardShape) }));

/** `POST /api/auth/otp/start`. */
export const otpChallengeResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(z.looseObject({ challenge_id: z.string().min(1), expires_in: z.number() }));
