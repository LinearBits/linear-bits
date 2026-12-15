/**
 * Live polls — host creates, everyone votes, results fold on the host.
 * Votes are keyed by peer id so a re-vote replaces rather than stacks.
 */
import { anonKey, cleanText, isFiniteNumber, isId, isObj, isStringArray } from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';

export type PollKind = 'custom' | 'yesno' | 'fist' | 'confidence' | 'thumbs' | 'hire';

export interface PollOption {
  id: string;
  label: string;
}

export interface Poll {
  id: string;
  kind: PollKind;
  question: string;
  options: PollOption[];
  multi: boolean;
  anonymous: boolean;
  status: 'open' | 'closed';
  votes: Record<string, string[]>;
  names: Record<string, string>;
  createdAt: number;
  closedAt: number | null;
  /**
   * An anonymous poll this host took over from the room's projection: its
   * votes are keyed by stand-ins that cannot be matched to voters, so a voter
   * casting again would count twice. Its count is final (closed, no reopen).
   */
  carried?: boolean;
}

export interface PollsState {
  polls: Poll[];
  activeId: string | null;
}

export interface PollTemplate {
  kind: PollKind;
  label: string;
  question: string;
  options: string[];
  multi?: boolean;
}

export const POLL_TEMPLATES: PollTemplate[] = [
  {
    kind: 'yesno',
    label: 'Yes / No',
    question: 'Are we ready to move on?',
    options: ['Yes', 'No', 'Unsure'],
  },
  {
    kind: 'fist',
    label: 'Fist of five',
    question: 'How confident are you in this plan?',
    options: ['1', '2', '3', '4', '5'],
  },
  {
    kind: 'thumbs',
    label: 'Thumbs',
    question: 'Thumbs on the proposal?',
    options: ['👍 Up', '👎 Down', '🤷 Neutral'],
  },
  {
    kind: 'confidence',
    label: 'Confidence',
    question: 'How confident are we in the estimate?',
    options: ['Low', 'Medium', 'High'],
  },
  {
    kind: 'hire',
    label: 'Hire call',
    question: 'Initial hire call for this candidate?',
    options: ['Strong hire', 'Hire', 'No hire', 'Strong no hire'],
  },
  { kind: 'custom', label: 'Custom', question: '', options: ['Option A', 'Option B'] },
];

const MAX_POLLS = 24;
const MAX_OPTIONS = 10;
const MAX_QUESTION = 200;
const MAX_OPTION = 60;

export function initialPollsState(): PollsState {
  return { polls: [], activeId: null };
}

function isOption(value: unknown): value is PollOption {
  return isObj(value) && isId(value.id) && typeof value.label === 'string';
}

function isPoll(value: unknown): value is Poll {
  return (
    isObj(value) &&
    isId(value.id) &&
    typeof value.kind === 'string' &&
    typeof value.question === 'string' &&
    Array.isArray(value.options) &&
    value.options.every(isOption) &&
    typeof value.multi === 'boolean' &&
    typeof value.anonymous === 'boolean' &&
    (value.status === 'open' || value.status === 'closed') &&
    isObj(value.votes) &&
    Object.values(value.votes).every(isStringArray) &&
    isObj(value.names) &&
    isFiniteNumber(value.createdAt)
  );
}

function isPollsState(value: unknown): value is PollsState {
  return (
    isObj(value) &&
    Array.isArray(value.polls) &&
    value.polls.every(isPoll) &&
    (value.activeId === null || typeof value.activeId === 'string')
  );
}

export type PollsAction =
  | {
      type: 'create';
      id: string;
      kind: PollKind;
      question: string;
      options: string[];
      multi: boolean;
      anonymous: boolean;
    }
  | { type: 'vote'; pollId: string; optionIds: string[] }
  | { type: 'retract'; pollId: string }
  | { type: 'close'; pollId: string }
  | { type: 'reopen'; pollId: string }
  | { type: 'remove'; pollId: string }
  | { type: 'setActive'; pollId: string | null }
  | { type: 'clearAll' };

const KINDS: PollKind[] = ['custom', 'yesno', 'fist', 'confidence', 'thumbs', 'hire'];

export function isPollsAction(value: unknown): value is PollsAction {
  if (!isObj(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'create':
      return (
        isId(value.id) &&
        KINDS.includes(value.kind as PollKind) &&
        typeof value.question === 'string' &&
        isStringArray(value.options) &&
        typeof value.multi === 'boolean' &&
        typeof value.anonymous === 'boolean'
      );
    case 'vote':
      return isId(value.pollId) && isStringArray(value.optionIds);
    case 'retract':
    case 'close':
    case 'reopen':
    case 'remove':
      return isId(value.pollId);
    case 'setActive':
      return value.pollId === null || isId(value.pollId);
    case 'clearAll':
      return true;
    default:
      return false;
  }
}

function patchPoll(state: PollsState, pollId: string, patch: (poll: Poll) => Poll): PollsState {
  let changed = false;
  const polls = state.polls.map((poll) => {
    if (poll.id !== pollId) return poll;
    const next = patch(poll);
    if (next !== poll) changed = true;
    return next;
  });
  return changed ? { ...state, polls } : state;
}

export function reducePolls(state: PollsState, action: PollsAction, ctx: ToolContext): PollsState {
  const host = ctx.role === 'host';
  switch (action.type) {
    case 'create': {
      if (!host) return state;
      if (state.polls.some((poll) => poll.id === action.id)) return state;
      const options = action.options
        .map((label, index) => ({
          id: `${action.id}-${index}`,
          label: cleanText(label, MAX_OPTION) ?? '',
        }))
        .filter((option) => option.label.length > 0)
        .slice(0, MAX_OPTIONS);
      if (options.length < 2) return state;
      const question = cleanText(action.question, MAX_QUESTION) ?? 'Quick poll';
      const poll: Poll = {
        id: action.id,
        kind: action.kind,
        question,
        options,
        multi: action.multi,
        anonymous: action.anonymous,
        status: 'open',
        votes: {},
        names: {},
        createdAt: ctx.now,
        closedAt: null,
      };
      const polls = [poll, ...state.polls].slice(0, MAX_POLLS);
      return { polls, activeId: poll.id };
    }
    case 'vote':
      return patchPoll(state, action.pollId, (poll) => {
        if (poll.status !== 'open') return poll;
        const valid = action.optionIds.filter((id) =>
          poll.options.some((option) => option.id === id),
        );
        const picks = poll.multi ? [...new Set(valid)] : valid.slice(0, 1);
        if (picks.length === 0) return poll;
        const current = poll.votes[ctx.fromId];
        if (current && current.length === picks.length && current.every((id, i) => id === picks[i]))
          return poll;
        // Anonymous polls never carry names on the wire — the published
        // tree reaches every guest, so hiding them in the UI would not do.
        return {
          ...poll,
          votes: { ...poll.votes, [ctx.fromId]: picks },
          names: poll.anonymous ? poll.names : { ...poll.names, [ctx.fromId]: ctx.fromName },
        };
      });
    case 'retract':
      return patchPoll(state, action.pollId, (poll) => {
        if (poll.status !== 'open' || !(ctx.fromId in poll.votes)) return poll;
        const votes = { ...poll.votes };
        delete votes[ctx.fromId];
        const names = { ...poll.names };
        delete names[ctx.fromId];
        return { ...poll, votes, names };
      });
    case 'close':
      if (!host) return state;
      return patchPoll(state, action.pollId, (poll) =>
        poll.status === 'closed' ? poll : { ...poll, status: 'closed', closedAt: ctx.now },
      );
    case 'reopen':
      if (!host) return state;
      return patchPoll(state, action.pollId, (poll) =>
        poll.status === 'open' || poll.carried ? poll : { ...poll, status: 'open', closedAt: null },
      );
    case 'remove': {
      if (!host) return state;
      const polls = state.polls.filter((poll) => poll.id !== action.pollId);
      if (polls.length === state.polls.length) return state;
      return {
        polls,
        activeId: state.activeId === action.pollId ? (polls[0]?.id ?? null) : state.activeId,
      };
    }
    case 'setActive':
      if (!host) return state;
      if (action.pollId !== null && !state.polls.some((poll) => poll.id === action.pollId))
        return state;
      return state.activeId === action.pollId ? state : { ...state, activeId: action.pollId };
    case 'clearAll':
      if (!host) return state;
      return state.polls.length === 0 ? state : initialPollsState();
    default:
      return state;
  }
}

export interface PollTally {
  option: PollOption;
  count: number;
  pct: number;
  voters: string[];
}

export function tallyPoll(poll: Poll): {
  rows: PollTally[];
  voterCount: number;
  leader: PollOption | null;
} {
  const voteEntries = Object.entries(poll.votes);
  const voterCount = voteEntries.length;
  const votersByOption = new Map<string, string[]>();
  for (const [peerId, picks] of voteEntries) {
    const name = poll.names[peerId] ?? 'Someone';
    const seen = picks.length > 1 ? new Set<string>() : null;
    for (const optionId of picks) {
      if (seen) {
        if (seen.has(optionId)) continue;
        seen.add(optionId);
      }
      const list = votersByOption.get(optionId);
      if (list) list.push(name);
      else votersByOption.set(optionId, [name]);
    }
  }
  const rows = poll.options.map((option) => {
    const voters = votersByOption.get(option.id) ?? [];
    const count = voters.length;
    return {
      option,
      count,
      pct: voterCount === 0 ? 0 : Math.round((count / voterCount) * 100),
      voters,
    };
  });
  const top = rows.reduce<PollTally | null>(
    (best, row) => (row.count > 0 && (!best || row.count > best.count) ? row : best),
    null,
  );
  const tie = top ? rows.filter((row) => row.count === top.count).length > 1 : false;
  return { rows, voterCount, leader: top && !tie ? top.option : null };
}

export function pollsToMarkdown(state: PollsState): string {
  if (state.polls.length === 0) return '_No polls yet._';
  const lines: string[] = ['# Live polls', ''];
  for (const poll of [...state.polls].reverse()) {
    const { rows, voterCount } = tallyPoll(poll);
    lines.push(`## ${poll.question}`);
    lines.push(
      `_${poll.status === 'open' ? 'Open' : 'Closed'} · ${voterCount} voted${poll.anonymous ? ' · anonymous' : ''}_`,
    );
    for (const row of rows) {
      const who = !poll.anonymous && row.voters.length ? ` — ${row.voters.join(', ')}` : '';
      lines.push(`- ${row.option.label}: **${row.count}** (${row.pct}%)${who}`);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

/**
 * The room sees an anonymous poll's counts, never who picked what: voters are
 * re-keyed to stand-ins guests cannot map back to peer ids.
 */
function publishPolls(state: PollsState): PollsState {
  if (!state.polls.some((poll) => poll.anonymous)) return state;
  return {
    ...state,
    polls: state.polls.map((poll) => {
      if (!poll.anonymous) return poll;
      const votes: Record<string, string[]> = {};
      for (const [peerId, picks] of Object.entries(poll.votes))
        votes[anonKey(poll.id, peerId)] = picks;
      return { ...poll, votes, names: {} };
    }),
  };
}

/** Peer-keyed votes belong to the room they were cast in. */
function adoptPolls(state: PollsState): PollsState {
  if (!state.polls.some((poll) => Object.keys(poll.votes).length > 0)) return state;
  return {
    ...state,
    polls: state.polls.map((poll) =>
      Object.keys(poll.votes).length === 0
        ? poll
        : { ...poll, status: 'closed', closedAt: poll.closedAt ?? Date.now() },
    ),
  };
}

/**
 * A host taking the room over holds anonymous polls as `publishPolls` left
 * them: votes under stand-in keys it cannot map back to voters. Left open, a
 * voter changing their pick would be counted a second time, so each such poll
 * keeps its count and closes for good. Named polls carry real peer ids and
 * stay as they were.
 */
export function reclaimPolls(state: PollsState, now: number): PollsState {
  if (!state.polls.some((poll) => poll.anonymous && Object.keys(poll.votes).length > 0)) {
    return state;
  }
  return {
    ...state,
    polls: state.polls.map((poll) =>
      poll.anonymous && Object.keys(poll.votes).length > 0
        ? { ...poll, status: 'closed', closedAt: poll.closedAt ?? now, carried: true }
        : poll,
    ),
  };
}

export const POLLS_TOOL: ToolDef<PollsState, PollsAction> = {
  slot: 'polls',
  initial: initialPollsState,
  isState: isPollsState,
  isAction: isPollsAction,
  reduce: reducePolls,
  publish: publishPolls,
  adopt: adoptPolls,
  reclaim: reclaimPolls,
};
