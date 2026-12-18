/**
 * All authored problems across Easy, Medium, and Hard are in the open library
 * by default; only an explicit live catalog override (`accessTier: 'pro'`) from
 * Admin → Content Access marks a problem as Pro.
 */
export function isProProblemId(_problemId: string | null | undefined): boolean {
  return false;
}
