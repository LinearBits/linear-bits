import type { DesignLabStep } from './designLabLevels';
import { choose } from './designLabSimpleTraces';

export function busiestServersTrace(
  k: number,
  arrival: readonly number[],
  load: readonly number[],
): { steps: DesignLabStep[]; result: number[] } {
  if (k <= 0 || arrival.length !== load.length) throw new Error('invalid server requests');
  const busy = new Map<number, number>();
  const counts = Array.from({ length: k }, () => 0);
  const steps: DesignLabStep[] = [];
  const state = (at: number): DesignLabStep['state'] => [
    {
      label: 'Available servers',
      value:
        Array.from({ length: k }, (_, server) => server)
          .filter((server) => !busy.has(server))
          .join(', ') || 'none',
    },
    {
      label: 'Busy until',
      value:
        [...busy]
          .sort(([a], [b]) => a - b)
          .map(([server, until]) => `${server}@${until}`)
          .join('  ') || 'none',
    },
    {
      label: 'Request and counts',
      value: `#${at} · t=${arrival[at]} · load=${load[at]} · preferred=${at % k} · counts [${counts}]`,
    },
  ];
  for (let at = 0; at < arrival.length; at += 1) {
    const time = arrival[at]!;
    const duration = load[at]!;
    if (!Number.isInteger(time) || !Number.isInteger(duration) || duration <= 0) {
      throw new Error('invalid server time or load');
    }
    const released = [...busy]
      .filter(([, until]) => until <= time)
      .map(([server]) => server)
      .sort((a, b) => a - b);
    choose(
      steps,
      `request ${at} arrives at ${time}`,
      `Which busy servers finish by time ${time} before assignment?`,
      state(at),
      released.length ? `Release ${released.join(', ')}` : 'Release none yet',
      released.length
        ? ['Keep finished servers busy', 'Release every server regardless of finish time']
        : ['Release the earliest busy server too soon', 'Clear the whole busy heap'],
      released.length
        ? `Servers ${released.join(', ')} rejoin the available set before this request is placed.`
        : 'No finish time has arrived; the available set stays as it was.',
      'Release every busy server with finish time at or before this arrival.',
    );
    for (const server of released) busy.delete(server);
    const preferred = at % k;
    let assigned: number | null = null;
    for (let offset = 0; offset < k; offset += 1) {
      const candidate = (preferred + offset) % k;
      if (!busy.has(candidate)) {
        assigned = candidate;
        break;
      }
    }
    choose(
      steps,
      `place request ${at} · preferred ${preferred}`,
      assigned === null
        ? 'Every server is busy. What happens to this request?'
        : `From ${preferred}, scan available servers with wraparound. Who receives the request?`,
      state(at),
      assigned === null
        ? 'Drop this request'
        : `Assign server ${assigned} until ${time + duration}`,
      assigned === null
        ? ['Queue the request for later', 'Preempt a busy server']
        : [`Drop while server ${assigned} is free`, 'Delay instead of assigning now'],
      assigned === null
        ? `Request ${at} is dropped; no server count changes.`
        : `Server ${assigned} handles request ${at}; its count becomes ${counts[assigned]! + 1}.`,
      'Choose the first available server from i mod k, wrapping around; drop only when none are free.',
    );
    if (assigned !== null) {
      busy.set(assigned, time + duration);
      counts[assigned]! += 1;
    }
  }
  const max = Math.max(...counts);
  const result = counts.flatMap((count, server) => (count === max ? [server] : []));
  choose(
    steps,
    'report busiest servers',
    'Which server IDs handled the maximum number of requests?',
    [
      { label: 'Handled counts', value: `[${counts}]` },
      { label: 'Maximum count', value: String(max) },
      { label: 'Rule', value: 'Return all tied server IDs in ascending order.' },
    ],
    JSON.stringify(result),
    ['Return [] without comparing counts', 'Return only the final assigned server'],
    `The busiest server IDs are ${JSON.stringify(result)}.`,
    'Count assignments, not arrivals or time spent busy; include every tie.',
  );
  return { steps, result };
}
