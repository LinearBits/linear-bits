import { leadingChars } from '@/lib/utils/codePoints';

/** Small deterministic text helpers shared by the analysis modules. */

const STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'you',
  'your',
  'our',
  'are',
  'will',
  'have',
  'has',
  'this',
  'that',
  'from',
  'they',
  'their',
  'them',
  'who',
  'what',
  'when',
  'work',
  'team',
  'role',
  'about',
  'into',
  'across',
  'using',
  'able',
  'strong',
  'years',
  'year',
  'plus',
  'etc',
  'including',
  'experience',
  'skills',
  'ability',
  'we',
  'a',
  'an',
  'to',
  'of',
  'in',
  'on',
  'or',
  'as',
  'is',
  'be',
  'at',
  'by',
]);

export function slug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'x'
  );
}

export function clip(text: string, max = 120): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > max ? `${leadingChars(t, max - 1)}…` : t;
}

/** Top-N distinct content words from free text (job descriptions), most frequent first. */
export function jdKeywords(description: string, limit: number): string[] {
  const counts = new Map<string, number>();
  for (const raw of description.toLowerCase().split(/[^a-z0-9+#.]+/)) {
    const word = raw.replace(/^[.]+|[.]+$/g, '');
    if (word.length < 3 || STOP.has(word) || /^\d+$/.test(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

const SYSTEM_DESIGN_HINTS = [
  'system',
  'design',
  'architect',
  'architecture',
  'scale',
  'scaling',
  'distributed',
  'infrastructure',
  'platform',
  'reliability',
  'latency',
  'throughput',
  'kafka',
  'queue',
];

/** Best-guess interview category for a skill/keyword. */
export function categoryForSkill(skill: string): 'system-design' | 'technical' {
  const low = skill.toLowerCase();
  return SYSTEM_DESIGN_HINTS.some((hint) => low.includes(hint)) ? 'system-design' : 'technical';
}
