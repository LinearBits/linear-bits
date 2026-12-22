import type { LucideIcon } from 'lucide-react';

export const RUN_COMMAND_GROUPS = [
  'Run',
  'Testcases',
  'Editor',
  'Assist',
  'View',
  'Workspace',
  'Language',
] as const;
export type RunCommandGroup = (typeof RUN_COMMAND_GROUPS)[number];

export interface RunCommand {
  id: string;
  group: RunCommandGroup;
  label: string;
  /** Extra words a learner might search by. */
  keywords?: string;
  keys?: readonly string[];
  icon: LucideIcon;
  /** Held by the viewer's plan: wears the lock, and running it opens the upgrade prompt. */
  locked?: boolean;
  disabled?: boolean;
  /** For switches: whether it is on now. */
  on?: boolean;
  run: () => void;
}

export interface RunCommandSection {
  name: RunCommandGroup;
  commands: RunCommand[];
}

/** 0 is best; null is no match. Every typed word must appear somewhere. */
function score(command: RunCommand, words: readonly string[]): number | null {
  const label = command.label.toLowerCase();
  const rest = `${command.group} ${command.keywords ?? ''}`.toLowerCase();
  let total = 0;
  for (const word of words) {
    const at = label.indexOf(word);
    if (at === 0) continue;
    if (at > 0) total += label[at - 1] === ' ' ? 1 : 3;
    else if (rest.includes(word)) total += 5;
    else return null;
  }
  return total;
}

/** Commands matching `query`, best first inside each group, groups by their best match. */
export function searchRunCommands(
  commands: readonly RunCommand[],
  query: string,
): RunCommandSection[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = commands
    .map((command) => ({ command, score: score(command, words) }))
    .filter((entry): entry is { command: RunCommand; score: number } => entry.score !== null);
  const sections = RUN_COMMAND_GROUPS.map((name) => {
    const entries = scored.filter((entry) => entry.command.group === name);
    if (words.length > 0) entries.sort((a, b) => a.score - b.score);
    return { name, best: entries[0]?.score ?? 0, commands: entries.map((entry) => entry.command) };
  }).filter((section) => section.commands.length > 0);
  if (words.length > 0) sections.sort((a, b) => a.best - b.best);
  return sections.map(({ name, commands: matched }) => ({ name, commands: matched }));
}
