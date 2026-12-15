import type { DesignLabStep } from './designLabLevels';
import { choose } from './designLabSimpleTraces';

export function meetingRoomsTrace(
  count: number,
  meetings: readonly (readonly [number, number])[],
): { steps: DesignLabStep[]; result: number; bookings: number[] } {
  if (count < 1) throw new Error('meeting rooms need a room');
  const free = Array.from({ length: count }, (_, at) => at);
  const busy: { room: number; until: number }[] = [];
  const bookings = Array.from({ length: count }, () => 0);
  const steps: DesignLabStep[] = [];
  for (const [start, end] of [...meetings].sort((a, b) => a[0] - b[0])) {
    const state = (): DesignLabStep['state'] => [
      { label: 'Available rooms', value: `[${[...free].sort((a, b) => a - b)}]` },
      {
        label: 'Busy rooms',
        value:
          [...busy]
            .sort((a, b) => a.until - b.until || a.room - b.room)
            .map(({ room, until }) => `${room}@${until}`)
            .join('  ') || 'none',
      },
      { label: 'Booking counts', value: `[${bookings}]` },
    ];
    const released = busy
      .filter(({ until }) => until <= start)
      .map(({ room }) => room)
      .sort((a, b) => a - b);
    choose(
      steps,
      `meeting [${start}, ${end}) arrives`,
      `Which rooms have finished by start time ${start}?`,
      state(),
      released.length ? `Release rooms ${released.join(', ')}` : 'Release none',
      ['Keep a finished room busy', 'Release every busy room regardless of end time'],
      released.length
        ? `Rooms ${released.join(', ')} are free for this start time.`
        : 'No busy room finishes by this start time.',
      'Free meetings ending at or before the new start, including an exact boundary.',
    );
    for (const room of released) {
      busy.splice(
        busy.findIndex((entry) => entry.room === room),
        1,
      );
      free.push(room);
    }
    free.sort((a, b) => a - b);
    const beforeAssignment = state();
    const hadFreeRoom = free.length > 0;
    let room: number;
    let actualStart: number;
    if (free.length) {
      room = free.shift()!;
      actualStart = start;
    } else {
      busy.sort((a, b) => a.until - b.until || a.room - b.room);
      const earliest = busy.shift()!;
      room = earliest.room;
      actualStart = earliest.until;
    }
    const actualEnd = actualStart + (end - start);
    choose(
      steps,
      `schedule [${start}, ${end})`,
      hadFreeRoom
        ? 'Which smallest available room receives this meeting?'
        : 'No room was free at arrival. Which room frees earliest, and how is duration preserved?',
      beforeAssignment,
      `Room ${room} runs [${actualStart}, ${actualEnd})`,
      ['Use the largest room ID', 'Drop this meeting instead of delaying it'],
      `Room ${room} receives one booking and runs for ${end - start} time units.`,
      'Choose the smallest free room; otherwise take earliest finish, tie by room ID, and keep duration.',
    );
    busy.push({ room, until: actualEnd });
    bookings[room]! += 1;
  }
  const max = Math.max(...bookings);
  const result = bookings.findIndex((value) => value === max);
  choose(
    steps,
    'report most booked room',
    'Which smallest room ID has the largest booking count?',
    [
      { label: 'Booking counts', value: `[${bookings}]` },
      { label: 'Tie rule', value: 'smallest room ID' },
    ],
    `Return room ${result}`,
    ['Return the last room that finished', 'Return the largest ID on a tie'],
    `Room ${result} has ${max} booking${max === 1 ? '' : 's'} and wins the tie rule.`,
    'Count assigned meetings, including delayed ones; break booking ties by smallest ID.',
  );
  return { steps, result, bookings };
}

export function calendarTrace(intervals: readonly (readonly [number, number])[]): {
  steps: DesignLabStep[];
  results: boolean[];
} {
  const booked: [number, number][] = [];
  const steps: DesignLabStep[] = [];
  const results: boolean[] = [];
  for (const [start, end] of intervals) {
    if (start >= end) throw new Error('empty calendar interval');
    const conflict = booked.find(([left, right]) => start < right && left < end);
    const accept = !conflict;
    choose(
      steps,
      `book([${start}, ${end}))`,
      'Does this half-open interval overlap any accepted booking?',
      [
        {
          label: 'Accepted bookings',
          value: booked.map(([a, b]) => `[${a},${b})`).join('  ') || 'none',
        },
        { label: 'Requested interval', value: `[${start},${end})` },
        { label: 'Overlap rule', value: 'a.start < b.end AND b.start < a.end' },
      ],
      accept
        ? 'Accept true; store this interval'
        : `Reject false; conflicts with [${conflict![0]},${conflict![1]})`,
      accept
        ? ['Reject because endpoints touch', 'Replace an earlier accepted booking']
        : ['Accept two overlapping bookings', 'Erase the older booking and accept'],
      accept
        ? `No accepted booking overlaps [${start},${end}); touching endpoints are allowed.`
        : `The request intersects [${conflict![0]},${conflict![1]}); the calendar stays unchanged.`,
      'Only accepted intervals enter the calendar; half-open endpoints can touch without overlap.',
    );
    if (accept) booked.push([start, end]);
    results.push(accept);
  }
  return { steps, results };
}

export type PhoneOp =
  | { kind: 'add'; number: string; name: string }
  | { kind: 'lookup'; number: string }
  | { kind: 'suggest'; prefix: string };

interface PhoneNode {
  children: Map<string, PhoneNode>;
  contacts: string[];
}

export function phoneDirectoryTrace(ops: readonly PhoneOp[]): {
  steps: DesignLabStep[];
  results: (string | null | string[])[];
} {
  const root: PhoneNode = { children: new Map(), contacts: [] };
  const byNumber = new Map<string, string>();
  const steps: DesignLabStep[] = [];
  const results: (string | null | string[])[] = [];
  const walk = (digits: string, create: boolean): PhoneNode | null => {
    let node = root;
    for (const digit of digits) {
      let child = node.children.get(digit);
      if (!child) {
        if (!create) return null;
        child = { children: new Map(), contacts: [] };
        node.children.set(digit, child);
      }
      node = child;
    }
    return node;
  };
  for (const op of ops) {
    const state: DesignLabStep['state'] = [
      {
        label: 'Number → contact',
        value: [...byNumber].map(([number, name]) => `${number}:${name}`).join('  ') || 'empty',
      },
      { label: 'Trie root digits', value: [...root.children.keys()].sort().join(', ') || 'none' },
      {
        label: 'Lookup rule',
        value: 'Walk one digit per edge; prefix nodes collect descendant contacts.',
      },
    ];
    if (op.kind === 'add') {
      if (byNumber.has(op.number)) throw new Error('duplicate phone number');
      choose(
        steps,
        `add(${op.number}, ${op.name})`,
        'How are this number’s digit prefixes indexed?',
        state,
        `Walk ${op.number}; attach ${op.name} under each prefix`,
        ['Store only the first digit', 'Replace all other contacts with this name'],
        `The exact map and each visited digit-prefix node now include ${op.name}.`,
        'Reuse shared digit nodes and preserve the exact-number contact map.',
      );
      byNumber.set(op.number, op.name);
      root.contacts.push(op.name);
      let prefix = '';
      for (const digit of op.number) {
        prefix += digit;
        const node = walk(prefix, true)!;
        node.contacts.push(op.name);
      }
    } else if (op.kind === 'lookup') {
      const name = byNumber.get(op.number) ?? null;
      choose(
        steps,
        `lookup(${op.number})`,
        'What does exact-number lookup return?',
        state,
        name === null ? 'Return null' : `Return ${name}`,
        ['Return every matching prefix contact', 'Return a name from a different exact number'],
        name === null
          ? `${op.number} has no exact record.`
          : `${op.number} maps exactly to ${name}.`,
        'An exact lookup cannot borrow a nearby number with the same prefix.',
      );
      results.push(name);
    } else {
      const contacts = [...(walk(op.prefix, false)?.contacts ?? [])];
      choose(
        steps,
        `suggest(${op.prefix})`,
        'Which names sit below this full digit prefix, in their add order?',
        [...state, { label: 'Prefix', value: op.prefix }],
        `Return ${JSON.stringify(contacts)}`,
        ['Return names under only the first digit', 'Sort names alphabetically before returning'],
        `Walking ${op.prefix} reaches exactly ${contacts.length} descendant contact${contacts.length === 1 ? '' : 's'}.`,
        'Suggestions come from the complete prefix node in the order contacts were added.',
      );
      results.push(contacts);
    }
  }
  return { steps, results };
}

export function randomPickIndexTrace(
  nums: readonly number[],
  target: number,
  draws: readonly number[],
): { steps: DesignLabStep[]; result: number } {
  const steps: DesignLabStep[] = [];
  let seen = 0;
  let selected = -1;
  for (const [index, value] of nums.entries()) {
    const match = value === target;
    const currentSeen = match ? seen + 1 : seen;
    const draw = match ? draws[seen] : undefined;
    if (match && (draw === undefined || draw < 0 || draw >= currentSeen))
      throw new Error('invalid reservoir draw');
    const replace = match && draw === 0;
    choose(
      steps,
      `scan index ${index} · value ${value}`,
      match
        ? `This is target occurrence ${currentSeen}. Does draw ${draw} replace the reservoir?`
        : 'This value does not match the target. What happens to the reservoir?',
      [
        { label: 'Input', value: `[${nums}] · target ${target}` },
        { label: 'Matching values seen', value: String(seen) },
        { label: 'Selected index', value: selected < 0 ? 'none yet' : String(selected) },
      ],
      !match
        ? `Skip index ${index}`
        : replace
          ? `Replace selected index with ${index}`
          : `Keep selected index ${selected}`,
      !match
        ? ['Count this non-target as a match', 'Replace the reservoir with this index']
        : replace
          ? ['Keep the old selection despite draw zero', 'Treat the draw as an array index']
          : [`Replace with ${index} despite nonzero draw`, 'Reset the occurrence count'],
      !match
        ? 'Only equal values enter the reservoir.'
        : replace
          ? `Draw zero among ${currentSeen} choices replaces the pick with ${index}.`
          : `A nonzero draw keeps ${selected}.`,
      'At the jth target occurrence, draw uniformly from 0..j−1; replace only on zero.',
    );
    if (match) {
      seen = currentSeen;
      if (replace) selected = index;
    }
  }
  if (selected < 0 || seen !== draws.length) throw new Error('target/draw count mismatch');
  return { steps, result: selected };
}

export interface PickIndexCall {
  target: number;
  draws: readonly number[];
}

export function randomPickIndexCallsTrace(
  nums: readonly number[],
  calls: readonly PickIndexCall[],
): { steps: DesignLabStep[]; results: number[] } {
  const steps: DesignLabStep[] = [];
  const results: number[] = [];
  for (const [call, { target, draws }] of calls.entries()) {
    const run = randomPickIndexTrace(nums, target, draws);
    steps.push(
      ...run.steps.map((step) => ({
        ...step,
        call: `pick(${target}) #${call + 1} · ${step.call}`,
      })),
    );
    results.push(run.result);
  }
  return { steps, results };
}
