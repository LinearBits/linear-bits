/**
 * Revenue reads its customer list and account names from `/api/admin/users`,
 * which is the Accounts module's (the Users grant), not Revenue's. Those routes
 * are deliberately not widened to billing-only admins — they list every account
 * with its email — so an operator holding Revenue alone gets a refusal there.
 * This turns the server's bare "forbidden" into what to ask for.
 */
export const USERS_GRANT_NOTICE =
  'This needs the Users grant (Accounts, view) as well as Revenue. Ask an owner to add it under Admin Access.';

/** The exact body `adminProfileWith` writes when a module grant is missing. */
function isGrantRefusal(err: unknown): boolean {
  return err instanceof Error && /^forbidden$/i.test(err.message.trim());
}

export function describeUserLookupError(err: unknown, fallback: string): string {
  if (isGrantRefusal(err)) return USERS_GRANT_NOTICE;
  return err instanceof Error && err.message ? err.message : fallback;
}
