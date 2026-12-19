/**
 * Compile-time permission-grant helper modeled on Supabase Studio's `guarded-fetch.ts`.
 * Guarded endpoints require either a typed `Grant<K>` issued by a permission check
 * or an explicit `unguarded` escape hatch (`migrating` or `byDesign(reason)`).
 */
declare const grantBrand: unique symbol;
declare const unguardedBrand: unique symbol;

export type RouteGrant<Endpoint extends string> = {
  readonly endpoint: Endpoint;
  readonly [grantBrand]: true;
};

export type Unguarded = (
  | { readonly unguarded: 'migrating' }
  | { readonly unguarded: 'byDesign'; readonly reason: string }
) & { readonly [unguardedBrand]: true };

export const unguarded = {
  /** Temporary escape hatch for legacy call sites; keep shrinking. */
  migrating: Object.freeze({ unguarded: 'migrating' }) as Unguarded,
  /** Intentionally delegates authorization to the server for this call. */
  byDesign: (reason: string): Unguarded =>
    Object.freeze({ unguarded: 'byDesign', reason }) as Unguarded,
};

export function issueRouteGrant<Endpoint extends string>(endpoint: Endpoint): RouteGrant<Endpoint> {
  return Object.freeze({ endpoint }) as RouteGrant<Endpoint>;
}

export interface RouteRequirement {
  readonly access: 'public' | 'authenticated' | 'staff';
  readonly entitlement?: string;
}

export function createGuardedCaller<
  const Requirements extends Readonly<Record<string, RouteRequirement>>,
>(
  requirements: Requirements,
  executor: (endpoint: string, init?: RequestInit) => Promise<Response>,
) {
  return function guardedCall<Endpoint extends Extract<keyof Requirements, string>>(
    endpoint: Endpoint,
    options: {
      readonly grant: RouteGrant<Endpoint> | Unguarded;
      readonly init?: RequestInit;
    },
  ): Promise<Response> {
    if (!requirements[endpoint]) {
      throw new Error(`Unknown guarded route: ${endpoint}`);
    }
    if (!options?.grant) {
      throw new Error(`Missing route grant for ${endpoint}`);
    }
    return executor(endpoint, options.init);
  };
}
