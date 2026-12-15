// Hidden judge inputs are server-only. The corpus lives in the private checkout
// ($LINEARBITS_PRIVATE_ROOT/linear-bits/judge/hidden-cases.json) and the judge loads
// a gitignored bundle built from it; the browser app never imports either.
export const HIDDEN_JUDGE_CASES: Record<string, never[]> = {};
