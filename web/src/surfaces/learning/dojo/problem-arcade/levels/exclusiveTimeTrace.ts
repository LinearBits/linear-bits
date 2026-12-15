import type { DesignLabStep } from './designLabLevels';
import { choose } from './designLabSimpleTraces';

export function exclusiveTimeTrace(
  n: number,
  logs: readonly string[],
): {
  steps: DesignLabStep[];
  result: number[];
} {
  const totals = Array.from({ length: n }, () => 0);
  const stack: number[] = [];
  const steps: DesignLabStep[] = [];
  let previous = 0;
  const state = (log: string): DesignLabStep['state'] => [
    { label: 'Active call stack', value: stack.length ? stack.join(' → ') : 'empty' },
    { label: 'Exclusive totals', value: `[${totals.join(', ')}]` },
    { label: 'Next log and clock', value: `${log} · previous ${previous}` },
  ];
  for (const log of logs) {
    const match = /^(\d+):(start|end):(\d+)$/.exec(log);
    if (!match) throw new Error(`invalid function log ${log}`);
    const id = Number(match[1]);
    const kind = match[2]!;
    const time = Number(match[3]);
    if (id < 0 || id >= n || time < previous) throw new Error(`invalid time or id in ${log}`);
    if (kind === 'start') {
      const parent = stack.at(-1);
      const elapsed = time - previous;
      choose(
        steps,
        log,
        parent === undefined
          ? `Function ${id} starts with no parent. How does the stack change?`
          : `Function ${id} interrupts ${parent}. Who owns the time from ${previous} to ${time}?`,
        state(log),
        parent === undefined
          ? `Push ${id}; set previous to ${time}`
          : `Credit ${parent} with ${elapsed}; push ${id}`,
        parent === undefined
          ? [`Credit ${id} with ${time} before it runs`, 'Ignore this start']
          : [
              `Credit child ${id} with ${elapsed} before it runs`,
              `Leave ${parent} active while ${id} runs`,
            ],
        parent === undefined
          ? `Function ${id} now owns the clock from ${time}.`
          : `Parent ${parent} gets ${elapsed} exclusive time before ${id} begins.`,
        'On start, credit the current top until this timestamp, then push the new function.',
      );
      if (parent !== undefined) totals[parent]! += elapsed;
      stack.push(id);
      previous = time;
    } else {
      if (stack.at(-1) !== id)
        throw new Error(`end log does not match the active function: ${log}`);
      const elapsed = time - previous + 1;
      choose(
        steps,
        log,
        `Function ${id} ends at inclusive timestamp ${time}. How much time belongs to it?`,
        state(log),
        `Credit ${id} with ${elapsed}; pop; previous becomes ${time + 1}`,
        [
          `Credit only ${elapsed - 1}; omit the end tick`,
          'Credit the caller instead of the active function',
        ],
        `Function ${id} receives ${elapsed} ticks, including the end tick; the clock resumes at ${time + 1}.`,
        'An end timestamp is inclusive: credit end−previous+1, then resume at end+1.',
      );
      totals[id]! += elapsed;
      stack.pop();
      previous = time + 1;
    }
  }
  if (stack.length) throw new Error('unfinished function stack');
  choose(
    steps,
    'return exclusive times',
    'All logs have settled. What does the per-function exclusive-time array contain?',
    state('done'),
    JSON.stringify(totals),
    [
      JSON.stringify(totals.map((total) => total + 1)),
      JSON.stringify(totals.map((total) => Math.max(0, total - 1))),
    ],
    `The final exclusive totals are ${JSON.stringify(totals)}.`,
    'Parent time pauses while a child is active, and end timestamps count once.',
  );
  return { steps, result: totals };
}
