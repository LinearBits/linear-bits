import { leadingChars } from '@/lib/utils/codePoints';
import type { InterviewSummary } from '@/platform/api/interviewApi';

export type Phase = 'live' | 'ended' | 'draft';
export type Filter = 'all' | Phase;
export type BoardFilter = 'all' | 'study' | 'interview';

export function phaseOf(session: InterviewSummary): Phase {
  if (session.status === 'ended') return 'ended';
  return session.roomCode ? 'live' : 'draft';
}

export const PHASE_LABEL: Record<Phase, string> = {
  live: 'Live',
  ended: 'Completed',
  draft: 'Draft',
};

// Token tints only: this app's Tailwind config maps colors to bare `var(--x)`, so
// slash-opacity utilities (`bg-good/10`) generate nothing.
export const PHASE_CHIP: Record<Phase, string> = {
  live: 'bg-goodbg text-good',
  ended: 'bg-panel2 text-ink3',
  draft: 'bg-warnbg text-warn',
};

export const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'ended', label: 'Completed' },
  { id: 'draft', label: 'Drafts' },
];

export const INTERVIEWS_PER_PAGE = 8;

/**
 * Rows fetched per server window — the server's page ceiling. Pages of
 * {@link INTERVIEWS_PER_PAGE} are cut from the loaded window; stepping past it
 * fetches the next one at its offset, so the list is no longer capped at the
 * first fetch. Filters and search are client-side and run over the first
 * window; the page says so when the account holds more rows than that.
 */
export const SESSION_WINDOW = 200;

export function searchText(session: InterviewSummary): string {
  return [session.brief?.candidate, session.brief?.role, session.brief?.company, session.title]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function candidateInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      // "Interview — Tom" is a title, not a name: skip bare punctuation.
      .filter((part) => /^[\p{L}\p{N}]/u.test(part))
      .slice(0, 2)
      .map((part) => leadingChars(part, 1).toUpperCase())
      .join('') || 'IN'
  );
}

export function windowOffsetFor(page: number): number {
  return Math.floor((page * INTERVIEWS_PER_PAGE) / SESSION_WINDOW) * SESSION_WINDOW;
}

/** What the empty filter state names. A query wins; otherwise the active chips. */
export function emptyRoomsTitle(input: {
  query: string;
  boardFilter: BoardFilter;
  filter: Filter;
}): string {
  const query = input.query.trim();
  if (query) return `No rooms match “${query}”.`;
  const status =
    input.filter === 'all'
      ? null
      : input.boardFilter === 'study' && input.filter === 'ended'
        ? 'Closed'
        : PHASE_LABEL[input.filter];
  const kind =
    input.boardFilter === 'study'
      ? 'study boards'
      : input.boardFilter === 'interview'
        ? 'interviews'
        : null;
  const detail = [status, kind].filter(Boolean).join(' ');
  if (!detail) return 'No rooms match this view.';
  return `No rooms match “${detail}”.`;
}

export function rowAction(
  phase: Phase,
  study: boolean,
  title: string,
): { label: string; ariaLabel: string } {
  if (study) {
    const verb = phase === 'ended' ? 'Reopen' : 'Open';
    return { label: `${verb} board`, ariaLabel: `${verb} study board ${title}` };
  }
  if (phase === 'ended') return { label: 'Review', ariaLabel: `Review ${title}` };
  // A draft has no room yet: its prep opens, and launching it opens this board.
  if (phase === 'draft') return { label: 'Open prep', ariaLabel: `Open prep for ${title}` };
  return { label: 'Open room', ariaLabel: `Open room for ${title}` };
}
