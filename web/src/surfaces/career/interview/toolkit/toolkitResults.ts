/**
 * A Session Toolkit tool's results as board cards: poll tallies, retro action
 * items and top cards, decisions and action items with owners, the timer's
 * planned-vs-actual log, a pulse round, the picker's order, a revealed panel
 * calibration. Pure: reads the state tree the viewer has (a guest's is the
 * published projection, so nothing hidden can leak onto the board).
 */
import type { PushNoteDetail } from '../board/boardPushEvents';
import type { IdeaColor } from '../board/ideaBoardDocument';
import { calibrationSpread, type CalibrationState } from './calibration/calibrationLogic';
import type { NotesList, NotesState } from './notes/notesLogic';
import type { PickerState } from './picker/pickerLogic';
import { tallyPoll, type Poll, type PollsState } from './polls/pollsLogic';
import { icebreakerById } from './pulse/icebreakers';
import {
  MOOD_META,
  energyLabel,
  pulseAverage,
  type Mood,
  type PulseState,
} from './pulse/pulseLogic';
import { cardVotes, retroMasked, type RetroState } from './retro/retroLogic';
import type { TimerState } from './timer/timerLogic';
import type { ToolkitToolId } from './toolkitCatalog';

interface ToolResultCard {
  title: string;
  body: string;
  color: IdeaColor;
  tags: string[];
}

export interface ToolResults {
  cards: ToolResultCard[];
  /** Why there is nothing to drop (shown instead). */
  empty: string | null;
}

/** Tags of results only the interview panel may see: panel scores and a hire call. */
const INTERVIEWER_RESULT_TAGS: readonly string[] = ['calibration', 'hire-call'];

/** A result card a board with a candidate on it never takes. */
export function isInterviewerResult(tags: readonly string[] | undefined): boolean {
  return !!tags?.some((tag) => INTERVIEWER_RESULT_TAGS.includes(tag));
}

const MAX_LINES = 14;

function lines(items: string[]): string {
  const shown = items.slice(0, MAX_LINES);
  if (items.length > MAX_LINES) shown.push(`…and ${items.length - MAX_LINES} more`);
  return shown.join('\n');
}

function minutes(ms: number): string {
  const total = Math.round(ms / 60_000);
  return `${total} min`;
}

const isObj = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object';

/** One poll's tally as a card: the same card from the poll's own button and from the whole tool. */
export function pollResultCard(poll: Poll): ToolResultCard {
  const { rows, voterCount, leader } = tallyPoll(poll);
  const body = rows.map((row) => {
    const who = !poll.anonymous && row.voters.length ? ` — ${row.voters.join(', ')}` : '';
    return `• ${row.option.label}: ${row.count} (${row.pct}%)${who}`;
  });
  body.push(
    '',
    `${voterCount} voted · ${poll.status === 'open' ? 'still open' : 'closed'}${
      poll.anonymous ? ' · anonymous' : ''
    }`,
  );
  if (leader) body.push(`Leading: ${leader.label}`);
  return {
    title: `Poll: ${poll.question}`,
    body: body.join('\n'),
    color: 'sky',
    tags: poll.kind === 'hire' ? ['poll', 'results', 'hire-call'] : ['poll', 'results'],
  };
}

function pollResults(state: PollsState): ToolResults {
  const polls = state.polls.filter((poll) => Object.keys(poll.votes).length > 0);
  if (!polls.length) return { cards: [], empty: 'No poll has votes yet.' };
  // The active poll first, then the most recent ones.
  const ordered = [
    ...polls.filter((poll) => poll.id === state.activeId),
    ...polls.filter((poll) => poll.id !== state.activeId),
  ].slice(0, 3);
  return { cards: ordered.map(pollResultCard), empty: null };
}

function retroResults(state: RetroState): ToolResults {
  if (retroMasked(state))
    return {
      cards: [],
      empty: 'Cards are hidden while writing is blind — move on to voting first.',
    };
  const cards: ToolResultCard[] = [];
  if (state.actions.length)
    cards.push({
      title: `${state.title}: action items`,
      body: lines(
        state.actions.map(
          (item) =>
            `${item.done ? '☑' : '☐'} ${item.text}${item.ownerName ? ` — @${item.ownerName}` : ''}`,
        ),
      ),
      color: 'rose',
      tags: ['retro', 'actions'],
    });
  const top = state.cards
    .map((card) => ({ card, votes: cardVotes(state, card.id) }))
    .filter((item) => item.votes > 0)
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 8);
  if (top.length) {
    const column = (id: string) => state.columns.find((item) => item.id === id)?.title ?? '';
    cards.push({
      title: `${state.title}: top voted`,
      body: lines(
        top.map(
          ({ card, votes }) =>
            // An empty card's blind words never reached the host that took the room over.
            `• ${card.text || '(hidden)'} (${votes} ${votes === 1 ? 'vote' : 'votes'} · ${column(card.columnId)})`,
        ),
      ),
      color: 'amber',
      tags: ['retro', 'votes'],
    });
  }
  return cards.length
    ? { cards, empty: null }
    : { cards, empty: 'No action items or voted cards yet.' };
}

/** One colour per notes list, for a list's results card and for one item sent on its own. */
export const NOTES_LIST_COLOR: Record<NotesList, IdeaColor> = {
  agenda: 'sun',
  decisions: 'mint',
  actions: 'rose',
  parking: 'amber',
};

function notesResults(state: NotesState): ToolResults {
  const cards: ToolResultCard[] = [];
  if (state.decisions.length)
    cards.push({
      title: 'Decisions',
      body: lines(state.decisions.map((item) => `• ${item.text}`)),
      color: NOTES_LIST_COLOR.decisions,
      tags: ['notes', 'decisions'],
    });
  if (state.actions.length)
    cards.push({
      title: 'Action items',
      body: lines(
        state.actions.map(
          (item) =>
            `${item.done ? '☑' : '☐'} ${item.text}${item.ownerName ? ` — @${item.ownerName}` : ''}`,
        ),
      ),
      color: NOTES_LIST_COLOR.actions,
      tags: ['notes', 'actions'],
    });
  if (state.parking.length)
    cards.push({
      title: 'Parking lot',
      body: lines(state.parking.map((item) => `• ${item.text}`)),
      color: NOTES_LIST_COLOR.parking,
      tags: ['notes', 'parking'],
    });
  if (state.asked.length)
    cards.push({
      title: 'Questions asked',
      body: lines(
        state.asked.map((item) => `• ${item.text}${item.byName ? ` — ${item.byName}` : ''}`),
      ),
      color: 'lavender',
      tags: ['notes', 'questions'],
    });
  return cards.length
    ? { cards, empty: null }
    : { cards, empty: 'No decisions, actions or questions yet.' };
}

function timerResults(state: TimerState): ToolResults {
  if (state.log.length) {
    let planned = 0;
    let actual = 0;
    const rows = state.log.map((entry) => {
      planned += entry.plannedMs;
      actual += entry.actualMs;
      const delta = Math.round((entry.actualMs - entry.plannedMs) / 60_000);
      const drift = delta === 0 ? 'on time' : delta > 0 ? `+${delta} min` : `${delta} min`;
      return `• ${entry.name}: ${minutes(entry.actualMs)} of ${minutes(entry.plannedMs)} (${drift})`;
    });
    rows.push('', `Total: ${minutes(actual)} of ${minutes(planned)} planned`);
    return {
      cards: [
        { title: 'Session timing', body: rows.join('\n'), color: 'mint', tags: ['timer', 'log'] },
      ],
      empty: null,
    };
  }
  if (!state.stages.length) return { cards: [], empty: 'No stages planned.' };
  return {
    cards: [
      {
        title: 'Session plan',
        body: lines(
          state.stages.map((stage, index) => `${index + 1}. ${stage.name} — ${stage.minutes} min`),
        ),
        color: 'mint',
        tags: ['timer', 'plan'],
      },
    ],
    empty: null,
  };
}

function pulseResults(state: PulseState): ToolResults {
  const { avg, count } = pulseAverage(state.checkins);
  if (!count && !state.history.length) return { cards: [], empty: 'Nobody has checked in yet.' };
  const body: string[] = [];
  const prompt = icebreakerById(state.promptId);
  if (prompt) body.push(`Prompt: ${prompt.text}`, '');
  if (count) {
    body.push(`Round ${state.round}: ${avg.toFixed(1)} / 5 from ${count} · ${energyLabel(avg)}`);
    const moods = ([5, 4, 3, 2, 1] as Mood[])
      .map((mood) => {
        const n = Object.values(state.checkins).filter((item) => item.mood === mood).length;
        return n ? `${MOOD_META[mood].emoji}×${n}` : '';
      })
      .filter(Boolean);
    body.push(moods.join('  '));
    const words = Object.values(state.checkins)
      .map((item) => item.word)
      .filter(Boolean);
    if (words.length) body.push(`Words: ${words.join(', ')}`);
  }
  if (state.history.length)
    body.push(
      '',
      ...state.history
        .slice(-4)
        .map((round) => `Round ${round.round}: ${round.avg.toFixed(1)} from ${round.count}`),
    );
  return {
    cards: [{ title: 'Team pulse', body: body.join('\n'), color: 'rose', tags: ['pulse'] }],
    empty: null,
  };
}

function pickerResults(state: PickerState): ToolResults {
  if (state.order?.length)
    return {
      cards: [
        {
          title: 'Speaking order',
          body: lines(state.order.map((entry, index) => `${index + 1}. ${entry.name}`)),
          color: 'amber',
          tags: ['picker'],
        },
      ],
      empty: null,
    };
  if (state.picked.length)
    return {
      cards: [
        {
          title: 'Picked so far',
          body: lines(state.picked.map((entry, index) => `${index + 1}. ${entry.name}`)),
          color: 'amber',
          tags: ['picker'],
        },
      ],
      empty: null,
    };
  return { cards: [], empty: 'Nobody has been picked yet.' };
}

function calibrationResults(state: CalibrationState): ToolResults {
  if (!state.revealed) return { cards: [], empty: 'Reveal the panel’s scores first.' };
  const spread = calibrationSpread(state);
  if (!spread) return { cards: [], empty: 'No scores submitted yet.' };
  const body = [
    `Average ${spread.avg}% · range ${spread.min}–${spread.max}% (${spread.spread} pts) · ${spread.agreement}`,
    '',
    // A withheld score never reached this host: it is unknown, never a 0%.
    ...Object.values(state.entries).map((entry) =>
      entry.withheld
        ? `• ${entry.name}: score not received`
        : `• ${entry.name}: ${entry.pct}% — ${entry.label}`,
    ),
  ];
  return {
    cards: [
      { title: 'Panel calibration', body: body.join('\n'), color: 'mint', tags: ['calibration'] },
    ],
    empty: null,
  };
}

/** The results card(s) a tool can drop on the board from the state tree. */
/** A tool's results as the cards "Results to board" adds (clicked or dragged), tagged with the tool. */
export function resultNotes(tool: ToolkitToolId, results: ToolResults): PushNoteDetail[] {
  return results.cards.slice(0, 8).map((card) => ({
    kind: 'idea',
    title: card.title,
    body: card.body,
    color: card.color,
    tags: [...new Set([...card.tags, tool])],
  }));
}

export function toolResults(tool: ToolkitToolId, states: Record<string, unknown>): ToolResults {
  const slot = states[tool === 'rubric' ? 'calibration' : tool];
  if (!isObj(slot)) return { cards: [], empty: 'Nothing to share yet.' };
  switch (tool) {
    case 'polls':
      return pollResults(slot as unknown as PollsState);
    case 'retro':
      return retroResults(slot as unknown as RetroState);
    case 'notes':
      return notesResults(slot as unknown as NotesState);
    case 'timer':
      return timerResults(slot as unknown as TimerState);
    case 'pulse':
      return pulseResults(slot as unknown as PulseState);
    case 'picker':
      return pickerResults(slot as unknown as PickerState);
    case 'rubric':
      return calibrationResults(slot as unknown as CalibrationState);
    default:
      return { cards: [], empty: 'This tool keeps its results in its own view.' };
  }
}
