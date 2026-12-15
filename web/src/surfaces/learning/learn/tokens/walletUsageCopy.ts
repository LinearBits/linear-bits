import type { TokenUsage } from '@/platform/api/tokensApi';

/**
 * This period's spending, as a sentence a learner recognises.
 *
 * "You have 40 tokens left" is a number about the product. "You opened 212
 * problems and ran your code 530 times this month" is a number about THEM, and
 * it is the honest case for a subscription: it is only ever said when it is
 * true, and someone who barely used the wallet is never told otherwise.
 *
 * Counts, not tokens — nobody thinks in tokens about work they have done.
 */
const PHRASES: Record<string, (count: number) => string> = {
  problem_unlock: (n) => `opened ${n.toLocaleString()} ${n === 1 ? 'problem' : 'problems'}`,
  code_run: (n) => `ran your code ${n.toLocaleString()} ${n === 1 ? 'time' : 'times'}`,
  dojo_session: (n) => `played ${n.toLocaleString()} Recall ${n === 1 ? 'Dojo' : 'Dojos'}`,
  debug_trace: (n) =>
    `stepped through ${n.toLocaleString()} debug ${n === 1 ? 'session' : 'sessions'}`,
  timed_assessment: (n) =>
    `took ${n.toLocaleString()} timed ${n === 1 ? 'assessment' : 'assessments'}`,
};

/** Reading order: what was opened, then what was done with it. */
const ORDER = ['problem_unlock', 'code_run', 'dojo_session', 'debug_trace', 'timed_assessment'];

/** Below this the recap is trivia, and saying it reads as padding. */
const MIN_ACTIONS_WORTH_SAYING = 5;

function joinClauses(clauses: string[]): string {
  if (clauses.length <= 1) return clauses[0] ?? '';
  return `${clauses.slice(0, -1).join(', ')} and ${clauses[clauses.length - 1]}`;
}

/**
 * "opened 12 problems and ran your code 48 times", or null when there is not
 * enough activity to be worth a sentence. The caller supplies the frame
 * ("This month you …") so the clause can sit in a lede or a widget.
 */
export function walletUsageRecap(usage: TokenUsage | null | undefined): string | null {
  if (!usage?.actions?.length) return null;
  const counts = new Map<string, number>();
  for (const action of usage.actions) {
    if (action.count > 0) counts.set(action.action_key, action.count);
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  if (total < MIN_ACTIONS_WORTH_SAYING) return null;
  const clauses = ORDER.flatMap((key) => {
    const count = counts.get(key);
    const phrase = PHRASES[key];
    return count && phrase ? [phrase(count)] : [];
  });
  // Three is a sentence; five is a receipt.
  return clauses.length ? joinClauses(clauses.slice(0, 3)) : null;
}

/** "Oct 1" — the one date format every wallet surface uses for the refill. */
export function walletDateLabel(at: Date | null): string | null {
  if (!at) return null;
  return at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
