import type { ResponseSchema } from './schema';

/**
 * Boundary schemas for the highest-risk endpoints: the session (`/api/auth/me`
 * and the sign-in responses), billing, and the learner-sync reads.
 *
 * Each one is a *key check*, not a re-declaration of the wire type. It names the
 * keys a screen dereferences without a guard and fails the response when one is
 * missing or the wrong primitive. Everything else passes through untouched, and
 * the original body is what the caller receives, so an unlisted field is never
 * stripped and object identity is preserved for shared reads.
 *
 * Implemented with zero external dependencies rather than importing `zod` here
 * because `auth/me` and `billing/me` sit on the initial boot graph: pulling
 * `zod` into `shared-boot` added ~22 KiB gzip to first load. Callers on lazy
 * routes can still pass any `z.ZodType` directly wherever `ResponseSchema<T>`
 * is accepted.
 */

type PathSegment = string | number;
type Issue = { readonly path: readonly PathSegment[]; readonly code: string };
type Validator = (value: unknown, path: readonly PathSegment[], issues: Issue[]) => void;

class ResponseValidationError extends Error {
  readonly issues: readonly Issue[];
  constructor(issues: readonly Issue[]) {
    super('Invalid API response');
    this.name = 'ResponseValidationError';
    this.issues = issues;
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const str: Validator = (v, path, issues) => {
  if (typeof v !== 'string') issues.push({ path, code: 'invalid_type' });
};

const nonEmptyStr: Validator = (v, path, issues) => {
  if (typeof v !== 'string') {
    issues.push({ path, code: 'invalid_type' });
  } else if (v.length < 1) {
    issues.push({ path, code: 'too_small' });
  }
};

const bool: Validator = (v, path, issues) => {
  if (typeof v !== 'boolean') issues.push({ path, code: 'invalid_type' });
};

const num: Validator = (v, path, issues) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) issues.push({ path, code: 'invalid_type' });
};

const optional =
  (inner: Validator): Validator =>
  (v, path, issues) => {
    if (v !== undefined) inner(v, path, issues);
  };

const arrayOf =
  (inner: Validator): Validator =>
  (v, path, issues) => {
    if (!Array.isArray(v)) {
      issues.push({ path, code: 'invalid_type' });
      return;
    }
    for (let i = 0; i < v.length; i += 1) {
      inner(v[i], [...path, i], issues);
    }
  };

const recordOf =
  (inner: Validator): Validator =>
  (v, path, issues) => {
    if (!isPlainObject(v)) {
      issues.push({ path, code: 'invalid_type' });
      return;
    }
    for (const [k, val] of Object.entries(v)) {
      inner(val, [...path, k], issues);
    }
  };

const looseObject =
  (fields: Record<string, Validator>): Validator =>
  (v, path, issues) => {
    if (!isPlainObject(v)) {
      issues.push({ path, code: 'invalid_type' });
      return;
    }
    for (const [key, check] of Object.entries(fields)) {
      check(v[key], [...path, key], issues);
    }
  };

function keyCheck<T>(validate: Validator): ResponseSchema<T> {
  return {
    parse(input: unknown): T {
      const issues: Issue[] = [];
      validate(input, [], issues);
      if (issues.length > 0) throw new ResponseValidationError(issues);
      return input as T;
    },
  };
}

const profileShape = looseObject({
  id: nonEmptyStr,
  display_name: optional(str),
  is_admin: optional(bool),
  is_anonymous: optional(bool),
  plan_id: optional(str),
  subscription_status: optional(str),
  account_status: optional(str),
  xp: optional(num),
  level: optional(num),
});

/** `GET /api/auth/me` (and the profile inside every sign-in response). */
export const profileResponseSchema = <T>(): ResponseSchema<T> => keyCheck<T>(profileShape);

/** `POST /api/auth/otp/verify` and the other sign-in calls that mint a session. */
export const authSessionResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(looseObject({ profile_id: nonEmptyStr, profile: profileShape }));

const planShape = looseObject({
  id: str,
  name: str,
  price_cents: num,
  interval: str,
  features: arrayOf(str),
});

/** `GET /api/billing/catalog`. */
export const billingCatalogResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(looseObject({ plans: arrayOf(planShape), enabled: bool }));

/** `GET /api/billing/me`: the entitlement document every gate reads. */
export const billingMeResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(
    looseObject({
      plan_id: str,
      subscription_status: str,
      flags: recordOf(bool),
      limits: recordOf(num),
      balances: recordOf(num),
    }),
  );

const progressRowShape = looseObject({ problemId: str, updatedAt: str });
const reviewCardShape = looseObject({ problemId: str, due: str });

/** One page of `GET /api/progress`. */
export const progressPageResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(looseObject({ problems: arrayOf(progressRowShape) }));

/** `GET /api/reviews/due`. */
export const reviewsDueResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(looseObject({ cards: arrayOf(reviewCardShape) }));

/** `POST /api/auth/otp/start`. */
export const otpChallengeResponseSchema = <T>(): ResponseSchema<T> =>
  keyCheck<T>(looseObject({ challenge_id: nonEmptyStr, expires_in: num }));
