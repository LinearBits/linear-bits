import type { DesignLabStep } from './designLabLevels';
import { choose } from './designLabSimpleTraces';

function matches(a: string, b: string): number {
  return [...a].filter((letter, at) => letter === b[at]).length;
}

function worstBucket(guess: string, candidates: readonly string[]): number {
  const counts = new Map<number, number>();
  for (const word of candidates) {
    const score = matches(guess, word);
    counts.set(score, (counts.get(score) ?? 0) + 1);
  }
  return Math.max(...counts.values());
}

export function guessWordTrace(
  words: readonly string[],
  secret: string,
): { steps: DesignLabStep[]; result: { word: string; guesses: number } } {
  if (!words.includes(secret) || !words.every((word) => word.length === secret.length)) {
    throw new Error('invalid word game');
  }
  let candidates = [...words];
  let guesses = 0;
  const steps: DesignLabStep[] = [];
  while (candidates.length > 0) {
    const ranked = candidates
      .map((word) => ({ word, worst: worstBucket(word, candidates) }))
      .sort((a, b) => a.worst - b.worst || words.indexOf(a.word) - words.indexOf(b.word));
    const guess = ranked[0]!.word;
    choose(
      steps,
      `guess ${guesses + 1} · ${candidates.length} candidates`,
      'Which guess minimizes the largest feedback group? Break ties by the original word order.',
      [
        { label: 'Candidates', value: candidates.join(', ') },
        {
          label: 'Worst group by guess',
          value: ranked.map(({ word, worst }) => `${word}:${worst}`).join('  '),
        },
        { label: 'Allowed guesses', value: words.join(', ') },
      ],
      `Guess ${guess} · largest group ${ranked[0]!.worst}`,
      [
        'Guess an eliminated word without checking partitions',
        'Guess a word with a larger worst group',
      ],
      `${guess} has the smallest worst feedback group; ties use the listed word order.`,
      'A minimax guess compares the largest feedback partition for every remaining candidate.',
    );
    guesses += 1;
    const reply = matches(guess, secret);
    const survivors = candidates.filter((word) => matches(guess, word) === reply);
    choose(
      steps,
      `oracle replies ${reply} for ${guess}`,
      'Which words remain after the exact position-match feedback?',
      [
        { label: 'Before feedback', value: candidates.join(', ') },
        { label: 'Oracle feedback', value: `${reply} matching positions for ${guess}` },
        { label: 'Partition rule', value: 'Keep words with exactly this match count.' },
      ],
      `Keep ${survivors.join(', ')}`,
      ['Keep every old candidate', 'Keep words with a different match count'],
      `Only ${survivors.join(', ')} agree with the oracle reply.`,
      'Filter by exactly the same number of positions, not by shared letters anywhere.',
    );
    candidates = survivors;
    if (reply === secret.length) {
      choose(
        steps,
        `solved in ${guesses} guess${guesses === 1 ? '' : 'es'}`,
        'What does a full-length oracle match mean?',
        [
          { label: 'Last guess', value: guess },
          { label: 'Reply', value: `${reply} of ${secret.length}` },
          { label: 'Survivors', value: candidates.join(', ') },
        ],
        `Return ${guess} after ${guesses} guess${guesses === 1 ? '' : 'es'}`,
        ['Continue querying despite an exact match', 'Return a different surviving word'],
        `Every position matched, so ${guess} is the secret.`,
        'A full-length reply identifies the guessed word exactly.',
      );
      return { steps, result: { word: guess, guesses } };
    }
  }
  throw new Error('secret removed by its own feedback');
}

export type RandomSetOp =
  | { kind: 'insert'; value: number }
  | { kind: 'remove'; value: number }
  | { kind: 'getRandom'; draw: number };

export function randomSetTrace(ops: readonly RandomSetOp[]): {
  steps: DesignLabStep[];
  results: (boolean | number)[];
} {
  const values: number[] = [];
  const indexOf = new Map<number, number>();
  const steps: DesignLabStep[] = [];
  const results: (boolean | number)[] = [];
  for (const op of ops) {
    const state: DesignLabStep['state'] = [
      { label: 'Dense array', value: `[${values}]` },
      {
        label: 'Value to index',
        value: [...indexOf].map(([value, at]) => `${value}→${at}`).join('  ') || 'empty',
      },
      { label: 'Invariant', value: 'Every stored index points to its value in the dense array.' },
    ];
    if (op.kind === 'insert') {
      const exists = indexOf.has(op.value);
      choose(
        steps,
        `insert(${op.value})`,
        'How does insertion use the array and map?',
        state,
        exists
          ? 'Already present · return false'
          : `Append ${op.value} at index ${values.length} · return true`,
        ['Append a duplicate value', 'Search every array slot instead of the map'],
        exists
          ? `${op.value} already exists; no state changes.`
          : `${op.value} enters at array index ${values.length}.`,
        'The map detects duplicates; new values append to the dense array.',
      );
      if (!exists) {
        indexOf.set(op.value, values.length);
        values.push(op.value);
      }
      results.push(!exists);
    } else if (op.kind === 'remove') {
      const at = indexOf.get(op.value);
      const tail = values.at(-1);
      choose(
        steps,
        `remove(${op.value})`,
        'How can removal keep every array position filled?',
        state,
        at === undefined
          ? 'Value absent · return false'
          : `Move tail ${tail} into slot ${at}; pop tail · return true`,
        ['Leave a hole at the removed index', 'Shift all following array values'],
        at === undefined
          ? `${op.value} is absent; the set stays unchanged.`
          : `Swap the tail into slot ${at}, repair its map entry, then pop.`,
        'Removal replaces the deleted slot with the tail and updates that tail’s index.',
      );
      if (at !== undefined) {
        values[at] = tail!;
        indexOf.set(tail!, at);
        values.pop();
        indexOf.delete(op.value);
      }
      results.push(at !== undefined);
    } else {
      if (values.length === 0 || op.draw < 0 || op.draw >= values.length)
        throw new Error('invalid random draw');
      choose(
        steps,
        `getRandom() · draw ${op.draw}`,
        'Which stored value occupies the sampled uniform array index?',
        [...state, { label: 'Random index', value: String(op.draw) }],
        `Return ${values[op.draw]}`,
        [
          `Return array length ${values.length}`,
          `Return map index ${indexOf.get(values[op.draw]!)}`,
        ],
        `Index ${op.draw} holds ${values[op.draw]}; every active index has equal selection probability.`,
        'Sample the dense array, never the map’s keys or a stale removed slot.',
      );
      results.push(values[op.draw]!);
    }
  }
  return { steps, results };
}

export type BalancerOp = { kind: 'next' } | { kind: 'add' | 'remove'; server: string };

export function loadBalancerTrace(
  initial: readonly string[],
  ops: readonly BalancerOp[],
): { steps: DesignLabStep[]; results: (string | null)[] } {
  const servers = [...initial];
  let cursor = 0;
  const steps: DesignLabStep[] = [];
  const results: (string | null)[] = [];
  for (const op of ops) {
    const state: DesignLabStep['state'] = [
      { label: 'Ring', value: `[${servers.join(', ')}]` },
      { label: 'Next index', value: String(cursor) },
      { label: 'Rule', value: 'Next returns the cursor server, then advances modulo ring length.' },
    ];
    if (op.kind === 'next') {
      const selected = servers[cursor];
      if (!selected) {
        choose(
          steps,
          'next() · empty pool',
          'No server is registered. What can nextServer return?',
          state,
          'Return nothing; keep cursor at 0',
          ['Invent a server', 'Advance through an empty ring'],
          'An empty pool hands out no server and keeps its cursor ready for the next add.',
          'Do not index or take modulo an empty server list.',
        );
        results.push(null);
        continue;
      }
      choose(
        steps,
        'next()',
        'Which server handles this request, and where does the cursor go?',
        state,
        `Return ${selected}; cursor → ${(cursor + 1) % servers.length}`,
        [`Return ${servers[(cursor + 1) % servers.length]}; skip current`, 'Keep cursor unchanged'],
        `${selected} handles this request; the next request starts at ${(cursor + 1) % servers.length}.`,
        'Use the current cursor before advancing it with wraparound.',
      );
      results.push(selected);
      cursor = (cursor + 1) % servers.length;
    } else if (op.kind === 'add') {
      if (servers.includes(op.server)) throw new Error('duplicate server');
      choose(
        steps,
        `add(${op.server})`,
        'Where does the new server enter the round-robin ring?',
        state,
        `Append ${op.server}; next cursor remains ${cursor}`,
        ['Replace the current server', 'Reset the cursor to zero'],
        `${op.server} enters at the end; the next scheduled server stays the same.`,
        'Adding a server must not skip the server already due next.',
      );
      servers.push(op.server);
    } else {
      const at = servers.indexOf(op.server);
      if (at < 0) {
        choose(
          steps,
          `remove(${op.server}) · absent`,
          'This server is not in the ring. Which other server keeps its turn?',
          state,
          `Keep ring and cursor ${cursor} unchanged`,
          ['Remove the current server instead', 'Reset the cursor to zero'],
          `${op.server} is absent; no surviving server loses a turn.`,
          'A missing removal cannot change the ring or cursor.',
        );
        continue;
      }
      const next =
        servers.length === 1
          ? 0
          : at < cursor
            ? cursor - 1
            : at === cursor
              ? cursor % (servers.length - 1)
              : cursor;
      choose(
        steps,
        `remove(${op.server})`,
        'What cursor preserves the next scheduled surviving server?',
        state,
        `Remove slot ${at}; cursor → ${next}`,
        ['Advance an extra slot and skip a server', 'Always reset to zero'],
        `The ring closes the removed slot; cursor ${next} still points to the next surviving server.`,
        'Adjust for a removed slot before the cursor, and wrap if the current slot was removed.',
      );
      servers.splice(at, 1);
      cursor = next;
    }
  }
  return { steps, results };
}

export function logAnalyzerTrace(lines: readonly string[]): {
  steps: DesignLabStep[];
  result: Record<string, number>;
} {
  const counts: Record<string, number> = { TOTAL: 0 };
  const steps: DesignLabStep[] = [];
  for (const line of lines) {
    const token = line.trim().split(/\s+/)[0] ?? '';
    const level = token.replace(/:$/, '').toUpperCase();
    choose(
      steps,
      `parse ${line}`,
      'Which bucket receives the first token, and how does TOTAL change?',
      [
        { label: 'Line', value: JSON.stringify(line) },
        { label: 'Counts so far', value: JSON.stringify(counts) },
        { label: 'Parse rule', value: 'First whitespace token; uppercase; strip one final colon.' },
      ],
      level
        ? `TOTAL → ${counts.TOTAL! + 1}; ${level} → ${(counts[level] ?? 0) + 1}`
        : `TOTAL → ${counts.TOTAL! + 1}; no level bucket`,
      ['Take a level word from the message body', 'Leave TOTAL unchanged for this ingested line'],
      level
        ? `The first token yields ${level}; TOTAL and ${level} each rise by one.`
        : 'The blank line still increments TOTAL, but it has no level token.',
      'Every ingested line increments TOTAL; only a nonblank first token names a level bucket.',
    );
    counts.TOTAL! += 1;
    if (level) counts[level] = (counts[level] ?? 0) + 1;
  }
  choose(
    steps,
    'report()',
    'Which complete report follows from every ingested line?',
    [
      { label: 'Counts', value: JSON.stringify(counts) },
      { label: 'Input size', value: String(lines.length) },
    ],
    `Return ${JSON.stringify(counts)}`,
    ['Drop blank lines from TOTAL', 'Report only fixed INFO/WARN/ERROR buckets'],
    'The report includes TOTAL and every level name actually observed.',
    'Do not limit the report to three hardcoded level names.',
  );
  return { steps, result: counts };
}

export function loggerRateTrace(calls: readonly (readonly [number, string])[]): {
  steps: DesignLabStep[];
  results: boolean[];
} {
  const last = new Map<string, number>();
  const steps: DesignLabStep[] = [];
  const results: boolean[] = [];
  for (const [time, message] of calls) {
    const previous = last.get(message);
    const allowed = previous === undefined || time - previous >= 10;
    choose(
      steps,
      `shouldPrintMessage(${time}, ${message})`,
      'Can this message print under the ten-second accepted-time rule?',
      [
        {
          label: 'Last accepted times',
          value: [...last].map(([key, at]) => `${key}:${at}`).join('  ') || 'none',
        },
        { label: 'This call', value: `${message} at second ${time}` },
        {
          label: 'Boundary',
          value:
            previous === undefined
              ? 'never accepted'
              : `${time} − ${previous} = ${time - previous}`,
        },
      ],
      allowed
        ? `Print true; record ${message} at ${time}`
        : 'Suppress false; keep last accepted time',
      allowed
        ? ['Suppress even though the window is open', 'Print but never record this acceptance']
        : ['Print too early', `Suppress and reset the timer to ${time}`],
      allowed
        ? `${message} is eligible and its accepted timestamp becomes ${time}.`
        : `The last accepted ${message} remains at ${previous}; rejection cannot extend the cooldown.`,
      'Compare with the last accepted print for this exact message; a rejected call never resets the timer.',
    );
    if (allowed) last.set(message, time);
    results.push(allowed);
  }
  return { steps, results };
}
